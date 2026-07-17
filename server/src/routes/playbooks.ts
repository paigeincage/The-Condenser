import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { HOME_BUILD_PLAYBOOK } from '../data/home-build-playbook.js';
import { prisma } from '../lib/prisma.js';
import {
  declaredMimeMatches,
  detectImageMime,
  MAX_WALK_PHOTO_BYTES,
  removeUploadedFile,
  walkPhotoUpload,
} from '../middleware/walk-photo-upload.js';
import {
  blockersForTask,
  filterTasksByOptions,
  formatIsoDate,
  parseIsoDate,
  plannedDateForDay,
  PlaybookValidationError,
  resolvePlaybookOptions,
  validateScheduleMode,
} from '../services/playbook-schedule.js';

export const playbooksRouter = Router();

const TEMPLATE_KEY = 'home-build-89';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TASK_STATUSES = new Set(['pending', 'in_progress', 'complete', 'skipped']);
const EVIDENCE_SOURCES = new Set(['manual', 'camera', 'voice']);
const MAX_NOTES_LENGTH = 20_000;
const MAX_EVIDENCE_NOTE_LENGTH = 10_000;

class PlaybookAlreadyAppliedError extends Error {}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function sendValidationError(res: Response, error: unknown): boolean {
  if (!(error instanceof PlaybookValidationError)) return false;
  res.status(400).json({ error: error.message });
  return true;
}

function receiveEvidencePhoto(req: Request, res: Response, next: NextFunction): void {
  walkPhotoUpload.single('photo')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    void removeUploadedFile(req.file?.path)
      .catch((cleanupError) => console.error('[playbooks] Failed to clean rejected upload', cleanupError))
      .finally(() => {
        const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
        res.status(tooLarge ? 413 : 400).json({
          error: tooLarge
            ? `Photo exceeds the ${MAX_WALK_PHOTO_BYTES / (1024 * 1024)} MB limit`
            : 'Upload one supported image in the photo field',
        });
      });
  });
}

async function requireOwnedTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!isUuid(req.params.projectId) || !isUuid(req.params.taskId)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  try {
    const task = await prisma.projectPlaybookTask.findFirst({
      where: {
        id: req.params.taskId,
        playbook: { projectId: req.params.projectId, project: { userId: req.user!.userId } },
      },
      select: { id: true },
    });
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.locals.playbookTaskId = task.id;
    next();
  } catch (error) {
    next(error);
  }
}

async function loadOwnedPlaybook(projectId: string, userId: string) {
  return prisma.projectPlaybook.findFirst({
    where: { projectId, project: { userId } },
    include: {
      tasks: {
        orderBy: [{ day: 'asc' }, { createdAt: 'asc' }],
        include: { evidence: { orderBy: { createdAt: 'asc' } } },
      },
    },
  });
}

type LoadedPlaybook = NonNullable<Awaited<ReturnType<typeof loadOwnedPlaybook>>>;
type LoadedTask = LoadedPlaybook['tasks'][number];
type LoadedEvidence = LoadedTask['evidence'][number];

function evidenceResponse(evidence: LoadedEvidence, projectId: string, taskId: string) {
  return {
    id: evidence.id,
    note: evidence.note ?? '',
    source: evidence.source,
    originalName: evidence.originalName,
    mimeType: evidence.mimeType,
    sizeBytes: evidence.sizeBytes,
    createdAt: evidence.createdAt,
    contentUrl: evidence.storagePath
      ? `/api/playbooks/projects/${projectId}/tasks/${taskId}/evidence/${evidence.id}/content`
      : null,
  };
}

function taskResponse(task: LoadedTask, allTasks: LoadedTask[], projectId: string) {
  const byKey = new Map(allTasks.map((candidate) => [candidate.templateTaskKey, candidate]));
  const prerequisiteTasks = task.prerequisites.flatMap((key) => {
    const prerequisite = byKey.get(key);
    return prerequisite
      ? [{ key: prerequisite.templateTaskKey, title: prerequisite.title, status: prerequisite.status }]
      : [];
  });
  const blockedBy = blockersForTask(task, allTasks).map((prerequisite) => ({
    key: prerequisite.templateTaskKey,
    title: prerequisite.title,
    status: prerequisite.status,
  }));
  return {
    id: task.id,
    templateTaskKey: task.templateTaskKey,
    day: task.day,
    plannedDate: formatIsoDate(task.plannedDate),
    phaseKey: task.phaseKey,
    phaseName: task.phaseName,
    title: task.title,
    description: task.description,
    trade: task.trade,
    taskType: task.taskType,
    status: task.status,
    critical: task.critical,
    requiresEvidence: task.requiresEvidence,
    prerequisites: task.prerequisites,
    prerequisiteTasks,
    isBlocked: blockedBy.length > 0,
    blockedBy,
    notes: task.notes,
    completedAt: task.completedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    evidence: task.evidence.map((evidence) => evidenceResponse(evidence, projectId, task.id)),
  };
}

function playbookResponse(playbook: LoadedPlaybook) {
  const tasks = playbook.tasks.map((task) => taskResponse(task, playbook.tasks, playbook.projectId));
  const today = new Date().toISOString().slice(0, 10);
  const complete = tasks.filter((task) => task.status === 'complete').length;
  const skipped = tasks.filter((task) => task.status === 'skipped').length;
  const inProgress = tasks.filter((task) => task.status === 'in_progress').length;
  const blocked = tasks.filter((task) => task.isBlocked).length;
  const overdue = tasks.filter((task) =>
    task.plannedDate < today && task.status !== 'complete' && task.status !== 'skipped'
  ).length;
  return {
    id: playbook.id,
    projectId: playbook.projectId,
    templateKey: playbook.templateKey,
    templateVersion: playbook.templateVersion,
    scheduleMode: playbook.scheduleMode,
    startDate: formatIsoDate(playbook.startDate),
    options: playbook.options,
    createdAt: playbook.createdAt,
    updatedAt: playbook.updatedAt,
    tasks,
    summary: {
      total: tasks.length,
      complete,
      inProgress,
      blocked,
      overdue,
      percent: tasks.length ? Math.round(((complete + skipped) / tasks.length) * 100) : 0,
    },
  };
}

function targetDateForTasks(startDate: Date, scheduleMode: 'calendar' | 'weekdays', tasks: readonly { day: number }[]) {
  if (!tasks.length) throw new PlaybookValidationError('The selected options do not contain any tasks');
  const lastDay = Math.max(...tasks.map((task) => task.day));
  return plannedDateForDay(startDate, lastDay, scheduleMode);
}

// Available playbook catalog summaries.
playbooksRouter.get('/', (_req, res) => {
  res.json({
    playbooks: [{
      key: HOME_BUILD_PLAYBOOK.key,
      version: HOME_BUILD_PLAYBOOK.version,
      name: HOME_BUILD_PLAYBOOK.name,
      description: HOME_BUILD_PLAYBOOK.description,
      maxDay: HOME_BUILD_PLAYBOOK.maxDay,
      taskCount: HOME_BUILD_PLAYBOOK.tasks.length,
      phaseCount: HOME_BUILD_PLAYBOOK.phases.length,
    }],
  });
});

// Full neutral catalog with phase and option definitions.
playbooksRouter.get(`/${TEMPLATE_KEY}`, (_req, res) => {
  res.json({ playbook: HOME_BUILD_PLAYBOOK });
});

// Apply a catalog snapshot to an owned project.
playbooksRouter.post('/projects/:projectId/apply', async (req, res) => {
  if (!isUuid(req.params.projectId)) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (body.templateKey !== TEMPLATE_KEY) {
    res.status(400).json({ error: 'Unsupported playbook template' });
    return;
  }

  let startDate: Date;
  let scheduleMode: 'calendar' | 'weekdays';
  let options: ReturnType<typeof resolvePlaybookOptions>;
  try {
    startDate = parseIsoDate(body.startDate);
    scheduleMode = validateScheduleMode(body.scheduleMode);
    options = resolvePlaybookOptions(HOME_BUILD_PLAYBOOK.options, body.options);
  } catch (error) {
    if (sendValidationError(res, error)) return;
    throw error;
  }

  const project = await prisma.project.findFirst({
    where: { id: req.params.projectId, userId: req.user!.userId },
    select: { id: true },
  });
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  let selectedTasks: ReturnType<typeof filterTasksByOptions<(typeof HOME_BUILD_PLAYBOOK.tasks)[number]>>;
  let targetDate: Date;
  try {
    selectedTasks = filterTasksByOptions(HOME_BUILD_PLAYBOOK.tasks, options);
    targetDate = targetDateForTasks(startDate, scheduleMode, selectedTasks);
  } catch (error) {
    if (sendValidationError(res, error)) return;
    throw error;
  }
  const selectedKeys = new Set(selectedTasks.map((task) => task.key));
  const phaseNames = new Map(HOME_BUILD_PLAYBOOK.phases.map((phase) => [phase.key, phase.name]));
  if (selectedTasks.some((task) => !phaseNames.has(task.phaseKey))) {
    res.status(500).json({ error: 'Playbook template is unavailable' });
    return;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.projectPlaybook.findUnique({
        where: { projectId: project.id },
        select: { id: true },
      });
      if (existing) throw new PlaybookAlreadyAppliedError();

      await tx.projectPlaybook.create({
        data: {
          projectId: project.id,
          templateKey: HOME_BUILD_PLAYBOOK.key,
          templateVersion: HOME_BUILD_PLAYBOOK.version,
          scheduleMode,
          startDate,
          targetDate,
          options: options as Prisma.InputJsonObject,
          tasks: {
            create: selectedTasks.map((task) => ({
              templateTaskKey: task.key,
              day: task.day,
              plannedDate: plannedDateForDay(startDate, task.day, scheduleMode),
              phaseKey: task.phaseKey,
              phaseName: phaseNames.get(task.phaseKey)!,
              title: task.title,
              description: task.description,
              trade: task.trade,
              taskType: task.taskType,
              critical: task.critical ?? false,
              requiresEvidence: task.requiresEvidence ?? false,
              prerequisites: task.prerequisites.filter((key) => selectedKeys.has(key)),
            })),
          },
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: { startDate: formatIsoDate(startDate), targetDate: formatIsoDate(targetDate) },
      });
    });
  } catch (error) {
    if (error instanceof PlaybookAlreadyAppliedError ||
        (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
      res.status(409).json({ error: 'A playbook is already applied to this project' });
      return;
    }
    throw error;
  }

  const applied = await loadOwnedPlaybook(project.id, req.user!.userId);
  if (!applied) {
    res.status(500).json({ error: 'Playbook could not be loaded' });
    return;
  }
  res.status(201).json({ playbook: playbookResponse(applied) });
});

// Persisted schedule with live dependency metadata.
playbooksRouter.get('/projects/:projectId', async (req, res) => {
  if (!isUuid(req.params.projectId)) {
    res.status(404).json({ error: 'Playbook not found' });
    return;
  }
  const playbook = await loadOwnedPlaybook(req.params.projectId, req.user!.userId);
  if (!playbook) {
    res.status(404).json({ error: 'Playbook not found' });
    return;
  }
  res.json({ playbook: playbookResponse(playbook) });
});

// Recalculate every persisted task date without altering status or evidence.
playbooksRouter.patch('/projects/:projectId/schedule', async (req, res) => {
  if (!isUuid(req.params.projectId)) {
    res.status(404).json({ error: 'Playbook not found' });
    return;
  }
  let startDate: Date;
  let scheduleMode: 'calendar' | 'weekdays';
  try {
    startDate = parseIsoDate(req.body?.startDate);
    scheduleMode = validateScheduleMode(req.body?.scheduleMode);
  } catch (error) {
    if (sendValidationError(res, error)) return;
    throw error;
  }
  const existing = await loadOwnedPlaybook(req.params.projectId, req.user!.userId);
  if (!existing) {
    res.status(404).json({ error: 'Playbook not found' });
    return;
  }
  const targetDate = targetDateForTasks(startDate, scheduleMode, existing.tasks);

  await prisma.$transaction(async (tx) => {
    await Promise.all(existing.tasks.map((task) => tx.projectPlaybookTask.update({
      where: { id: task.id },
      data: { plannedDate: plannedDateForDay(startDate, task.day, scheduleMode) },
    })));
    await tx.projectPlaybook.update({
      where: { id: existing.id },
      data: { startDate, targetDate, scheduleMode },
    });
    await tx.project.update({
      where: { id: existing.projectId },
      data: { startDate: formatIsoDate(startDate), targetDate: formatIsoDate(targetDate) },
    });
  });

  const updated = await loadOwnedPlaybook(existing.projectId, req.user!.userId);
  if (!updated) {
    res.status(404).json({ error: 'Playbook not found' });
    return;
  }
  res.json({ playbook: playbookResponse(updated) });
});

// Human task confirmation. Prerequisites and evidence requirements remain explicit gates.
playbooksRouter.patch('/projects/:projectId/tasks/:taskId', async (req, res) => {
  if (!isUuid(req.params.projectId) || !isUuid(req.params.taskId)) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const status = body.status;
  const notes = body.notes;
  if (status === undefined && notes === undefined) {
    res.status(400).json({ error: 'Provide status or notes' });
    return;
  }
  if (status !== undefined && (typeof status !== 'string' || !TASK_STATUSES.has(status))) {
    res.status(400).json({ error: 'status must be pending, in_progress, complete, or skipped' });
    return;
  }
  if (notes !== undefined && (typeof notes !== 'string' || notes.length > MAX_NOTES_LENGTH)) {
    res.status(400).json({ error: `notes must be a string of ${MAX_NOTES_LENGTH} characters or fewer` });
    return;
  }

  const existing = await loadOwnedPlaybook(req.params.projectId, req.user!.userId);
  const task = existing?.tasks.find((candidate) => candidate.id === req.params.taskId);
  if (!existing || !task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  if (status === 'complete') {
    const blockedBy = blockersForTask(task, existing.tasks);
    if (blockedBy.length) {
      res.status(409).json({
        error: 'Prerequisite tasks must be complete or skipped first',
        blockedBy: blockedBy.map((item) => ({ key: item.templateTaskKey, title: item.title, status: item.status })),
      });
      return;
    }
    if (task.requiresEvidence && task.evidence.length === 0) {
      res.status(409).json({ error: 'Evidence is required before this task can be completed' });
      return;
    }
  }

  await prisma.projectPlaybookTask.update({
    where: { id: task.id },
    data: {
      ...(typeof status === 'string' && {
        status,
        completedAt: status === 'complete' ? (task.completedAt ?? new Date()) : null,
      }),
      ...(typeof notes === 'string' && { notes }),
    },
  });
  const updated = await loadOwnedPlaybook(existing.projectId, req.user!.userId);
  const updatedTask = updated?.tasks.find((candidate) => candidate.id === task.id);
  if (!updated || !updatedTask) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  res.json({ task: taskResponse(updatedTask, updated.tasks, updated.projectId) });
});

// Add note and/or securely validated photo evidence.
playbooksRouter.post(
  '/projects/:projectId/tasks/:taskId/evidence',
  requireOwnedTask,
  receiveEvidencePhoto,
  async (req, res) => {
    const uploaded = req.file;
    const fail = async (status: number, error: string) => {
      try {
        await removeUploadedFile(uploaded?.path);
      } catch (cleanupError) {
        console.error('[playbooks] Failed to clean rejected evidence', cleanupError);
      }
      res.status(status).json({ error });
    };

    if (req.body.note !== undefined && typeof req.body.note !== 'string') {
      await fail(400, 'note must be text');
      return;
    }
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (note.length > MAX_EVIDENCE_NOTE_LENGTH) {
      await fail(400, `note must be ${MAX_EVIDENCE_NOTE_LENGTH} characters or fewer`);
      return;
    }
    const source = req.body.source === undefined ? 'manual' : req.body.source;
    if (typeof source !== 'string' || !EVIDENCE_SOURCES.has(source)) {
      await fail(400, 'source must be manual, camera, or voice');
      return;
    }
    if (!note && !uploaded) {
      res.status(400).json({ error: 'Evidence requires a note or photo' });
      return;
    }

    let detectedMime: string | null = null;
    if (uploaded) {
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
    }

    try {
      const evidence = await prisma.playbookTaskEvidence.create({
        data: {
          taskId: res.locals.playbookTaskId as string,
          source,
          note: note || null,
          ...(uploaded && {
            originalName: path.basename(uploaded.originalname).slice(0, 255) || uploaded.filename,
            mimeType: detectedMime!,
            storagePath: uploaded.path,
            sizeBytes: uploaded.size,
          }),
        },
      });
      res.status(201).json({
        evidence: evidenceResponse(
          evidence,
          req.params.projectId as string,
          res.locals.playbookTaskId as string,
        ),
      });
    } catch (error) {
      await removeUploadedFile(uploaded?.path).catch((cleanupError) =>
        console.error('[playbooks] Failed to clean evidence after database error', cleanupError)
      );
      throw error;
    }
  },
);

// Stream evidence only after task, project, and user ownership checks.
playbooksRouter.get(
  '/projects/:projectId/tasks/:taskId/evidence/:evidenceId/content',
  async (req, res) => {
    if (!isUuid(req.params.projectId) || !isUuid(req.params.taskId) || !isUuid(req.params.evidenceId)) {
      res.status(404).json({ error: 'Evidence not found' });
      return;
    }
    const evidence = await prisma.playbookTaskEvidence.findFirst({
      where: {
        id: req.params.evidenceId,
        taskId: req.params.taskId,
        task: {
          playbook: { projectId: req.params.projectId, project: { userId: req.user!.userId } },
        },
      },
    });
    if (!evidence?.storagePath || !evidence.mimeType || evidence.sizeBytes === null) {
      res.status(404).json({ error: 'Evidence photo not found' });
      return;
    }
    try {
      await fs.promises.access(evidence.storagePath, fs.constants.R_OK);
    } catch {
      res.status(404).json({ error: 'Evidence photo not found' });
      return;
    }
    res.setHeader('Content-Type', evidence.mimeType);
    res.setHeader('Content-Length', evidence.sizeBytes.toString());
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(path.resolve(evidence.storagePath), (error) => {
      if (!error) return;
      console.error('[playbooks] Failed to stream evidence', error);
      if (!res.headersSent) res.status(500).json({ error: 'Could not read evidence photo' });
      else res.end();
    });
  },
);

// Delete the record and its optional physical photo using a reversible staging rename.
playbooksRouter.delete(
  '/projects/:projectId/tasks/:taskId/evidence/:evidenceId',
  async (req, res) => {
    if (!isUuid(req.params.projectId) || !isUuid(req.params.taskId) || !isUuid(req.params.evidenceId)) {
      res.status(404).json({ error: 'Evidence not found' });
      return;
    }
    const evidence = await prisma.playbookTaskEvidence.findFirst({
      where: {
        id: req.params.evidenceId,
        taskId: req.params.taskId,
        task: {
          playbook: { projectId: req.params.projectId, project: { userId: req.user!.userId } },
        },
      },
    });
    if (!evidence) {
      res.status(404).json({ error: 'Evidence not found' });
      return;
    }

    const stagedPath = evidence.storagePath
      ? `${evidence.storagePath}.deleting-${randomUUID()}`
      : null;
    let staged = false;
    if (evidence.storagePath && stagedPath) {
      try {
        await fs.promises.rename(evidence.storagePath, stagedPath);
        staged = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          res.status(500).json({ error: 'Could not delete evidence photo' });
          return;
        }
      }
    }

    try {
      await prisma.playbookTaskEvidence.delete({ where: { id: evidence.id } });
    } catch (error) {
      if (staged && stagedPath && evidence.storagePath) {
        await fs.promises.rename(stagedPath, evidence.storagePath).catch((restoreError) =>
          console.error('[playbooks] Failed to restore evidence after database error', restoreError)
        );
      }
      throw error;
    }
    if (staged && stagedPath) {
      try {
        await removeUploadedFile(stagedPath);
      } catch (error) {
        console.error('[playbooks] Failed to remove staged evidence photo', error);
        res.status(500).json({ error: 'Evidence was removed but file cleanup failed' });
        return;
      }
    }
    res.json({ ok: true });
  },
);
