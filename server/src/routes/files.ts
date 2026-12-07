import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import {
  UPLOADS_DIR,
  buildSafeFileName,
  isAllowedExtension,
  resolveSafeUploadDir,
  uploadChunk,
  uploadSourceFiles,
} from '../middleware/upload.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';
import { resolveExtractedPhotoPath } from '../services/pdf-images.js';

export const filesRouter = Router();

const CHUNK_STAGING_ROOT = path.join(UPLOADS_DIR, '.chunks');
const CLIENT_CHUNK_SIZE_BYTES = 8 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ChunkSessionMeta {
  uploadId: string;
  userId: string;
  projectId: string;
  projectFolder: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  totalChunks: number;
  createdAt: string;
}

function cleanupMulterFiles(files: Express.Multer.File[] | undefined): void {
  if (!files?.length) return;
  for (const file of files) {
    if (file.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }
  }
}

function chunkSessionDir(uploadId: string): string | null {
  if (!UUID_PATTERN.test(uploadId)) return null;
  const dir = path.resolve(CHUNK_STAGING_ROOT, uploadId);
  const rel = path.relative(CHUNK_STAGING_ROOT, dir);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return dir;
}

function readChunkMeta(dir: string): ChunkSessionMeta | null {
  const metaPath = path.join(dir, 'meta.json');
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as ChunkSessionMeta;
  } catch {
    return null;
  }
}

async function assembleChunkFiles(
  stagingDir: string,
  totalChunks: number,
  targetPath: string,
): Promise<number> {
  const output = fs.createWriteStream(targetPath);
  let totalBytes = 0;

  try {
    for (let index = 0; index < totalChunks; index++) {
      const partPath = path.join(stagingDir, `chunk_${String(index).padStart(6, '0')}`);
      if (!fs.existsSync(partPath)) {
        throw new Error(`Missing upload chunk ${index + 1} of ${totalChunks}`);
      }
      totalBytes += fs.statSync(partPath).size;
      await new Promise<void>((resolve, reject) => {
        const input = fs.createReadStream(partPath);
        input.on('error', reject);
        output.on('error', reject);
        input.on('end', resolve);
        input.pipe(output, { end: false });
      });
    }

    await new Promise<void>((resolve, reject) => {
      output.on('error', reject);
      output.end(resolve);
    });
    return totalBytes;
  } catch (error) {
    output.destroy();
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
    throw error;
  }
}

// Initialize a chunked upload session for large files (no single-request size ceiling)
filesRouter.post('/upload/init', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const { projectId, projectFolder, fileName, mimeType, sizeBytes, totalChunks } = req.body ?? {};

  if (!projectId || typeof projectId !== 'string') {
    res.status(400).json({ error: 'projectId is required' });
    return;
  }
  if (!fileName || typeof fileName !== 'string') {
    res.status(400).json({ error: 'fileName is required' });
    return;
  }
  if (!isAllowedExtension(fileName)) {
    const ext = path.extname(fileName).toLowerCase();
    res.status(415).json({
      error: `Unsupported file type (${ext}). Supported: PDF, DOCX, XLSX, CSV, TXT, HTML, ZIP, and images.`,
      code: 'UNSUPPORTED_FILE_TYPE',
    });
    return;
  }

  const parsedChunks = Number(totalChunks);
  if (!Number.isInteger(parsedChunks) || parsedChunks < 1 || parsedChunks > 5_000) {
    res.status(400).json({ error: 'totalChunks must be a positive integer' });
    return;
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, ...tenantScopeWhere(ctx) },
  });
  if (!project) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  const uploadId = randomUUID();
  const dir = chunkSessionDir(uploadId)!;
  fs.mkdirSync(dir, { recursive: true });

  const meta: ChunkSessionMeta = {
    uploadId,
    userId: ctx.userId,
    projectId,
    projectFolder: typeof projectFolder === 'string' ? projectFolder : '',
    fileName,
    mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'application/octet-stream',
    sizeBytes: Number.isFinite(Number(sizeBytes)) ? Math.max(0, Number(sizeBytes)) : 0,
    totalChunks: parsedChunks,
    createdAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
  res.json({ uploadId, chunkSizeBytes: CLIENT_CHUNK_SIZE_BYTES });
});

// Receive an individual upload chunk
filesRouter.post('/upload/chunk', uploadChunk.single('chunk'), async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId : '';
  const chunkIndex = Number(req.body?.chunkIndex);
  const chunkFile = req.file;

  const dir = chunkSessionDir(uploadId);
  if (!dir) {
    res.status(400).json({ error: 'Invalid uploadId' });
    return;
  }
  const meta = readChunkMeta(dir);
  if (!meta || meta.userId !== ctx.userId) {
    res.status(404).json({ error: 'Upload session not found' });
    return;
  }
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
    res.status(400).json({ error: 'Invalid chunkIndex' });
    return;
  }
  if (!chunkFile?.buffer) {
    res.status(400).json({ error: 'Chunk payload is required' });
    return;
  }

  const partPath = path.join(dir, `chunk_${String(chunkIndex).padStart(6, '0')}`);
  fs.writeFileSync(partPath, chunkFile.buffer);
  res.json({ ok: true, chunkIndex });
});

// Stream-assemble all chunks into persistent storage and register SourceFile
filesRouter.post('/upload/complete', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId : '';

  const dir = chunkSessionDir(uploadId);
  if (!dir) {
    res.status(400).json({ error: 'Invalid uploadId' });
    return;
  }
  const meta = readChunkMeta(dir);
  if (!meta || meta.userId !== ctx.userId) {
    res.status(404).json({ error: 'Upload session not found' });
    return;
  }

  const project = await prisma.project.findFirst({
    where: { id: meta.projectId, ...tenantScopeWhere(ctx) },
  });
  if (!project) {
    fs.rmSync(dir, { recursive: true, force: true });
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  const destDir = resolveSafeUploadDir(meta.projectFolder, ctx.userId);
  fs.mkdirSync(destDir, { recursive: true });
  const targetPath = path.join(destDir, buildSafeFileName(meta.fileName));

  try {
    const assembledBytes = await assembleChunkFiles(dir, meta.totalChunks, targetPath);
    const record = await prisma.sourceFile.create({
      data: {
        projectId: meta.projectId,
        originalName: meta.fileName,
        mimeType: meta.mimeType,
        storagePath: targetPath,
        sizeBytes: assembledBytes,
      },
    });
    res.json({ file: record });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to assemble uploaded file chunks',
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Upload one or more files to a site (verifies tenant ownership; cleans up disk on rejection)
filesRouter.post('/upload', uploadSourceFiles, async (req, res) => {
  const { projectId } = req.body ?? {};
  const files = req.files as Express.Multer.File[] | undefined;
  const ctx = await getUserOrgContext(req.user!.userId);

  if (!projectId || typeof projectId !== 'string') {
    cleanupMulterFiles(files);
    res.status(400).json({ error: 'projectId is required' });
    return;
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, ...tenantScopeWhere(ctx) },
  });
  if (!project) {
    cleanupMulterFiles(files);
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  if (!files || files.length === 0) {
    res.status(400).json({ error: 'No files uploaded' });
    return;
  }

  const records = await Promise.all(
    files.map((f) =>
      prisma.sourceFile.create({
        data: {
          projectId,
          originalName: f.originalname,
          mimeType: f.mimetype,
          storagePath: f.path,
          sizeBytes: f.size,
        },
      }),
    ),
  );

  res.json({ files: records });
});

// Serve an embedded photo extracted from a source PDF (tenant-scoped)
filesRouter.get('/:fileId/extracted-photos/:photoName', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const file = await prisma.sourceFile.findFirst({
    where: { id: req.params.fileId, project: tenantScopeWhere(ctx) },
    select: { id: true },
  });
  if (!file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  const photoPath = resolveExtractedPhotoPath(file.id, req.params.photoName);
  if (!photoPath || !fs.existsSync(photoPath)) {
    res.status(404).json({ error: 'Extracted photo not found' });
    return;
  }

  const mimeType = photoPath.toLowerCase().endsWith('.jpg') ? 'image/jpeg' : 'image/png';
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(photoPath);
});

// Download / serve a file (only if it belongs to one of the tenant's sites)
filesRouter.get('/:fileId/download', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const file = await prisma.sourceFile.findFirst({
    where: { id: req.params.fileId, project: tenantScopeWhere(ctx) },
  });
  if (!file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!fs.existsSync(file.storagePath)) {
    res.status(404).json({ error: 'File missing from disk' });
    return;
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.download(file.storagePath, file.originalName);
});

// Delete a file (only if it belongs to one of the tenant's sites)
filesRouter.delete('/:fileId', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const file = await prisma.sourceFile.findFirst({
    where: { id: req.params.fileId, project: tenantScopeWhere(ctx) },
  });
  if (!file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  await prisma.sourceFile.delete({ where: { id: file.id } });
  await removeUploadedFile(file.storagePath).catch(() => {});
  res.json({ ok: true });
});

// List files for a site (only if the site belongs to the tenant)
filesRouter.get('/project/:projectId', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const project = await prisma.project.findFirst({
    where: { id: req.params.projectId, ...tenantScopeWhere(ctx) },
  });
  if (!project) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  const files = await prisma.sourceFile.findMany({
    where: { projectId: req.params.projectId },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ files });
});
