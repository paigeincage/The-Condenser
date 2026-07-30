import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const waitlistRouter = Router();

export const WAITLIST_LIMITS = {
  email: 254,
  source: 64,
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SOURCE_PATTERN = /^[a-z0-9_-]+$/i;

export interface WaitlistSubmission {
  email: string;
  source: string;
}

export function normalizeWaitlistSubmission(body: unknown): WaitlistSubmission | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const candidate = body as Record<string, unknown>;
  if (typeof candidate.email !== 'string') return null;

  const email = candidate.email.trim().toLowerCase();
  if (
    email.length === 0
    || email.length > WAITLIST_LIMITS.email
    || !EMAIL_PATTERN.test(email)
  ) {
    return null;
  }

  const rawSource = candidate.source ?? 'founding_user_cta';
  if (typeof rawSource !== 'string') return null;

  const source = rawSource.trim() || 'founding_user_cta';
  if (
    source.length > WAITLIST_LIMITS.source
    || !SOURCE_PATTERN.test(source)
  ) {
    return null;
  }

  return { email, source };
}

// POST /api/waitlist — collect email for founding user waitlist
// This is a PUBLIC endpoint (no auth required)
waitlistRouter.post('/', async (req, res) => {
  const submission = normalizeWaitlistSubmission(req.body);
  if (!submission) {
    res.status(400).json({ error: 'A valid email and source are required' });
    return;
  }

  try {
    const entry = await prisma.waitlistEntry.upsert({
      where: { email: submission.email },
      update: {},  // If already exists, do nothing (idempotent)
      create: submission,
    });
    res.json({ ok: true, id: entry.id });
  } catch (err) {
    console.error('[Waitlist] Error:', err);
    res.status(500).json({ error: 'Failed to save email' });
  }
});

// GET /api/waitlist/count — public count for social proof (optional)
waitlistRouter.get('/count', async (_req, res) => {
  const count = await prisma.waitlistEntry.count();
  res.json({ count });
});
