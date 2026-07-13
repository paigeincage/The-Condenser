import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  declaredMimeMatches,
  detectImageMime,
  MAX_WALK_PHOTO_BYTES,
  removeUploadedFile,
  walkPhotoUpload,
} from '../middleware/walk-photo-upload.js';

export const walksRouter = Router();
export const itemPhotosRouter = Router();

const WALK_SOURCES = new Set(['phone', 'meta_simulation']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PhotoRecord {
  id: string;
  punchItemId: string;
  walkSessionId: string | null;
  originalName: string;
  mimeType: string;
  storagePath: string;
  sizeBytes: number;
  captureSource: string;
  confidence: number | null;
  createdAt: Date;
}

function photoResponse(photo: PhotoRecord) {
  return {
    id: photo.id,
    punchItemId: photo.punchItemId,
    walkSessionId: photo.walkSessionId,
    originalName: photo.originalName,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    captureSource: photo.captureSource,
    confidence: photo.confidence,
    createdAt: photo.createdAt,
    contentUrl: `/api/items/${photo.punchItemId}/photos/${photo.id}/content`,
  };
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function cleanOptionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

function receiveWalkPhoto(req: Request, res: Response, next: NextFunction): void {
  walkPhotoUpload.single('photo')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    void removeUploadedFile(req.file?.path)
      .catch((cleanupError) => console.error('[walks] Failed to clean rejected upload', cleanupError))
      .finally(() => {
        const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
        res.status(tooLarge ? 413 : 400).json({
          error: tooLarge
            ? `Photo exceeds the ${MAX_WALK_PHOTO_BYTES / (1024 * 1024)} MB limit`
            : 'Upload one supported image (JPEG, PNG, WebP, HEIC/HEIF, or AVIF) in the photo field',
        });
      });
  });
}

// Start a camera/Meta walk for an owned project.
walksRouter.post('/', async (req, res) => {
  const userId = req.user!.userId;
  const { projectId, source, dispatchEnabled = false } = req.body as Record<string, unknown>;

  if (!isUuid(projectId)) {
    res.status(400).json({ error: 'A valid projectId is required' });
    return;
  }
  if (typeof source !== 'string' || !WALK_SOURCES.has(source)) {
    res.status(400).json({ error: 'source must be phone or meta_simulation' });
    return;
  }
  if (typeof dispatchEnabled !== 'boolean') {
    res.status(400).json({ error: 'dispatchEnabled must be a boolean' });
    return;
  }

  const project = await prisma.project.findFirst({ where: { id: projectId, userId }, select: { id: true } });
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const walk = await prisma.walkSession.create({
    data: { projectId, source, dispatchEnabled },
  });
  res.status(201).json({ walk });
});

// Complete an owned walk. This is idempotent so a retried UI request is safe.
walksRouter.patch('/:id/complete', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.id)) {
    res.status(404).json({ error: 'Walk not found' });
    return;
  }

  const existing = await prisma.walkSession.findFirst({
    where: { id: req.params.id, project: { userId } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Walk not found' });
    return;
  }
  if (existing.status === 'abandoned') {
    res.status(409).json({ error: 'This walk was abandoned' });
    return;
  }

  if (existing.status === 'active') {
    await prisma.walkSession.updateMany({
      where: { id: existing.id, status: 'active' },
      data: { status: 'completed', completedAt: new Date() },
    });
  }
  const walk = await prisma.walkSession.findUnique({ where: { id: existing.id } });
  if (!walk || walk.status !== 'completed') {
    res.status(409).json({ error: 'This walk can no longer be completed' });
    return;
  }
  res.json({ walk });
});

// Mark a walk abandoned when the user leaves before completing review.
walksRouter.patch('/:id/abandon', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.id)) {
    res.status(404).json({ error: 'Walk not found' });
    return;
  }

  const existing = await prisma.walkSession.findFirst({
    where: { id: req.params.id, project: { userId } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Walk not found' });
    return;
  }

  if (existing.status === 'active') {
    await prisma.walkSession.updateMany({
      where: { id: existing.id, status: 'active' },
      data: { status: 'abandoned', completedAt: new Date() },
    });
  }
  const walk = await prisma.walkSession.findUnique({ where: { id: existing.id } });
  res.json({ walk });
});

// Commit one reviewed capture atomically as a punch item plus its persistent photo.
walksRouter.post('/:id/captures', receiveWalkPhoto, async (req, res) => {
  const uploaded = req.file;
  const fail = async (status: number, error: string) => {
    try {
      await removeUploadedFile(uploaded?.path);
    } catch (cleanupError) {
      console.error('[walks] Failed to clean upload after rejected capture', cleanupError);
    }
    res.status(status).json({ error });
  };

  if (!isUuid(req.params.id)) {
    await fail(404, 'Walk not found');
    return;
  }
  if (!uploaded) {
    res.status(400).json({ error: 'photo is required' });
    return;
  }

  const text = cleanOptionalString(req.body.text, 4000);
  const trade = cleanOptionalString(req.body.trade, 120);
  const priority = cleanOptionalString(req.body.priority, 40);
  const location = cleanOptionalString(req.body.location, 300);
  const captureSource = cleanOptionalString(req.body.captureSource, 40);
  const clientCaptureId = cleanOptionalString(req.body.clientCaptureId, 80);
  const confidenceRaw = req.body.confidence;
  const confidence = confidenceRaw === undefined || confidenceRaw === '' ? null : Number(confidenceRaw);

  if (!text) {
    await fail(400, 'text is required and must be 4000 characters or fewer');
    return;
  }
  if (trade === null || priority === null || location === null) {
    await fail(400, 'One or more capture fields exceed the allowed length');
    return;
  }
  if (!captureSource || !WALK_SOURCES.has(captureSource)) {
    await fail(400, 'captureSource must be phone or meta_simulation');
    return;
  }
  if (!isUuid(clientCaptureId)) {
    await fail(400, 'clientCaptureId must be a valid UUID');
    return;
  }
  if (confidence !== null && (!Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
    await fail(400, 'confidence must be a number from 0 to 1');
    return;
  }

  let detectedMime: string | null;
  try {
    detectedMime = await detectImageMime(uploaded.path);
  } catch {
    await fail(400, 'The uploaded photo could not be read');
    return;
  }
  if (!detectedMime || !declaredMimeMatches(uploaded.mimetype, detectedMime)) {
    await fail(400, 'The uploaded file content does not match a supported image type');
    return;
  }

  const userId = req.user!.userId;
  let walk;
  try {
    walk = await prisma.walkSession.findFirst({
      where: { id: req.params.id, project: { userId } },
      select: { id: true, projectId: true, status: true, source: true },
    });
  } catch (error) {
    console.error('[walks] Failed to load walk for capture', error);
    await fail(500, 'Could not validate this walk');
    return;
  }
  if (!walk) {
    await fail(404, 'Walk not found');
    return;
  }
  if (walk.status !== 'active') {
    await fail(409, 'This walk is already complete');
    return;
  }
  if (walk.source !== captureSource) {
    await fail(400, 'captureSource must match the walk source');
    return;
  }

  try {
    const existing = await prisma.itemPhoto.findFirst({
      where: {
        clientCaptureId,
        walkSessionId: walk.id,
        punchItem: { project: { userId } },
      },
      include: { punchItem: true },
    });
    if (existing) {
      await removeUploadedFile(uploaded.path);
      res.json({ item: existing.punchItem, photo: photoResponse(existing) });
      return;
    }
  } catch (error) {
    console.error('[walks] Failed to check capture idempotency', error);
    await fail(500, 'Could not validate this capture');
    return;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.punchItem.create({
        data: {
          projectId: walk.projectId,
          text,
          trade: trade || 'Uncategorized',
          priority: priority || 'normal',
          location: location || '',
          source: captureSource === 'meta_simulation' ? 'Meta Walk' : 'Camera Walk',
        },
      });
      const photo = await tx.itemPhoto.create({
        data: {
          punchItemId: item.id,
          walkSessionId: walk.id,
          clientCaptureId,
          originalName: path.basename(uploaded.originalname).slice(0, 255) || `capture${path.extname(uploaded.filename)}`,
          mimeType: detectedMime!,
          storagePath: uploaded.path,
          sizeBytes: uploaded.size,
          captureSource,
          confidence,
        },
      });
      return { item, photo };
    });

    res.status(201).json({ item: result.item, photo: photoResponse(result.photo) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.itemPhoto.findFirst({
        where: { clientCaptureId, punchItem: { project: { userId } } },
        include: { punchItem: true },
      }).catch(() => null);
      if (existing) {
        await removeUploadedFile(uploaded.path).catch(() => {});
        res.json({ item: existing.punchItem, photo: photoResponse(existing) });
        return;
      }
    }
    await fail(500, 'Could not save this capture');
    console.error('[walks] Failed to commit capture', error);
  }
});

// List walk history and capture metadata for an owned project.
walksRouter.get('/project/:projectId', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.projectId)) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const project = await prisma.project.findFirst({
    where: { id: req.params.projectId, userId },
    select: { id: true },
  });
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const walks = await prisma.walkSession.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: 'desc' },
    include: {
      photos: { orderBy: { createdAt: 'asc' } },
      _count: { select: { photos: true } },
    },
  });
  res.json({
    walks: walks.map(({ photos, _count, ...walk }) => ({
      ...walk,
      captureCount: _count.photos,
      photos: photos.map(photoResponse),
    })),
  });
});

// Upload a persistent photo for an item in one of the user's projects.
itemPhotosRouter.post('/:itemId/photos', receiveWalkPhoto, async (req, res) => {
  const uploaded = req.file;
  const fail = async (status: number, error: string) => {
    await removeUploadedFile(uploaded?.path).catch((cleanupError) => {
      console.error('[walks] Failed to clean rejected item photo', cleanupError);
    });
    res.status(status).json({ error });
  };

  if (!isUuid(req.params.itemId)) {
    await fail(404, 'Item not found');
    return;
  }
  if (!uploaded) {
    res.status(400).json({ error: 'photo is required' });
    return;
  }

  let detectedMime: string | null;
  try {
    detectedMime = await detectImageMime(uploaded.path);
  } catch {
    await fail(400, 'The uploaded photo could not be read');
    return;
  }
  if (!detectedMime || !declaredMimeMatches(uploaded.mimetype, detectedMime)) {
    await fail(400, 'The uploaded file content does not match a supported image type');
    return;
  }

  const userId = req.user!.userId;
  try {
    const item = await prisma.punchItem.findFirst({
      where: { id: req.params.itemId, project: { userId } },
      select: { id: true },
    });
    if (!item) {
      await fail(404, 'Item not found');
      return;
    }

    const photo = await prisma.itemPhoto.create({
      data: {
        punchItemId: item.id,
        originalName: path.basename(uploaded.originalname).slice(0, 255) || `photo${path.extname(uploaded.filename)}`,
        mimeType: detectedMime,
        storagePath: uploaded.path,
        sizeBytes: uploaded.size,
        captureSource: 'manual',
      },
    });
    res.status(201).json({ photo: photoResponse(photo) });
  } catch (error) {
    console.error('[walks] Failed to persist item photo', error);
    await fail(500, 'Could not save this photo');
  }
});

// List persistent photos for an item in one of the user's projects.
itemPhotosRouter.get('/:itemId/photos', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.itemId)) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  const item = await prisma.punchItem.findFirst({
    where: { id: req.params.itemId, project: { userId } },
    select: { id: true },
  });
  if (!item) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }
  const photos = await prisma.itemPhoto.findMany({
    where: { punchItemId: item.id },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ photos: photos.map(photoResponse) });
});

// Stream photo bytes only after checking both item and project ownership.
itemPhotosRouter.get('/:itemId/photos/:photoId/content', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.itemId) || !isUuid(req.params.photoId)) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  const photo = await prisma.itemPhoto.findFirst({
    where: {
      id: req.params.photoId,
      punchItemId: req.params.itemId,
      punchItem: { project: { userId } },
    },
  });
  if (!photo) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  try {
    await fs.promises.access(photo.storagePath, fs.constants.R_OK);
  } catch {
    res.status(404).json({ error: 'Photo file is missing' });
    return;
  }

  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('Content-Length', photo.sizeBytes.toString());
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(path.resolve(photo.storagePath), (error) => {
    if (!error) return;
    console.error('[walks] Failed to stream photo', error);
    if (!res.headersSent) res.status(500).json({ error: 'Could not read photo' });
    else res.end();
  });
});

// Delete a photo and its file, with a reversible staging rename around the DB delete.
itemPhotosRouter.delete('/:itemId/photos/:photoId', async (req, res) => {
  const userId = req.user!.userId;
  if (!isUuid(req.params.itemId) || !isUuid(req.params.photoId)) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  const photo = await prisma.itemPhoto.findFirst({
    where: {
      id: req.params.photoId,
      punchItemId: req.params.itemId,
      punchItem: { project: { userId } },
    },
  });
  if (!photo) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }

  const stagedPath = `${photo.storagePath}.deleting-${randomUUID()}`;
  let staged = false;
  try {
    await fs.promises.rename(photo.storagePath, stagedPath);
    staged = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      res.status(500).json({ error: 'Could not delete photo file' });
      return;
    }
  }

  try {
    await prisma.itemPhoto.delete({ where: { id: photo.id } });
  } catch (error) {
    if (staged) {
      try {
        await fs.promises.rename(stagedPath, photo.storagePath);
      } catch (restoreError) {
        console.error('[walks] Failed to restore photo after database error', restoreError);
      }
    }
    console.error('[walks] Failed to delete photo record', error);
    res.status(500).json({ error: 'Could not delete photo' });
    return;
  }

  if (staged) {
    try {
      await removeUploadedFile(stagedPath);
    } catch (error) {
      console.error('[walks] Failed to remove staged photo', error);
    }
  }
  res.json({ ok: true });
});
