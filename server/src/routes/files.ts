import { Router } from 'express';
import fs from 'node:fs';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import { uploadSourceFiles } from '../middleware/upload.js';
import { removeUploadedFile } from '../middleware/walk-photo-upload.js';

export const filesRouter = Router();

function cleanupMulterFiles(files: Express.Multer.File[] | undefined): void {
  if (!files?.length) return;
  for (const file of files) {
    if (file.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }
  }
}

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
