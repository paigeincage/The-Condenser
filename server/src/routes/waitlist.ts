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
    email.length === 0 ||
    email.length > WAITLIST_LIMITS.email ||
    !EMAIL_PATTERN.test(email)
  ) {
    return null;
  }

  const rawSource = candidate.source ?? 'founding_user_cta';
  if (typeof rawSource !== 'string') return null;

  const source = rawSource.trim() || 'founding_user_cta';
  if (source.length > WAITLIST_LIMITS.source || !SOURCE_PATTERN.test(source)) {
    return null;
  }

  return { email, source };
}

/**
 * Optional Beehiiv subscriber sync when BEEHIIV_API_KEY and
 * BEEHIIV_PUBLICATION_ID are configured in environment variables.
 * Never blocks Postgres waitlist persistence if Beehiiv is unreachable.
 */
async function syncToBeehiiv(email: string, source: string): Promise<boolean> {
  const apiKey = process.env.BEEHIIV_API_KEY?.trim();
  const pubId = process.env.BEEHIIV_PUBLICATION_ID?.trim();
  if (!apiKey || !pubId) return false;

  try {
    const resp = await fetch(
      `https://api.beehiiv.com/v2/publications/${encodeURIComponent(pubId)}/subscriptions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          reactivate_existing: false,
          send_welcome_email: true,
          utm_source: source,
        }),
      },
    );
    return resp.ok;
  } catch (err) {
    console.warn('[Waitlist] Beehiiv sync skipped due to network error:', err);
    return false;
  }
}

// POST /api/waitlist — collect email for founding user waitlist (PUBLIC)
waitlistRouter.post('/', async (req, res) => {
  const submission = normalizeWaitlistSubmission(req.body);
  if (!submission) {
    res.status(400).json({ error: 'A valid email and source are required' });
    return;
  }

  try {
    const entry = await prisma.waitlistEntry.upsert({
      where: { email: submission.email },
      update: {},
      create: submission,
    });
    const beehiivSynced = await syncToBeehiiv(submission.email, submission.source);
    res.json({ ok: true, id: entry.id, beehiivSynced });
  } catch (err) {
    console.error('[Waitlist] Error:', err);
    res.status(500).json({ error: 'Failed to save email' });
  }
});

// POST /api/waitlist/contact — marketing site contact form submission (PUBLIC)
waitlistRouter.post('/contact', async (req, res) => {
  const { email: rawEmail, name, message } = req.body ?? {};
  const submission = normalizeWaitlistSubmission({
    email: rawEmail,
    source: 'website_contact',
  });
  if (!submission || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'A valid email and message are required' });
    return;
  }

  try {
    const entry = await prisma.waitlistEntry.upsert({
      where: { email: submission.email },
      update: {},
      create: submission,
    });
    console.log(
      `[Contact Inquiry] id=${entry.id} name=${typeof name === 'string' ? name.trim().slice(0, 80) : 'anonymous'} len=${message.trim().length}`,
    );
    res.json({ ok: true, id: entry.id });
  } catch (err) {
    console.error('[Contact Inquiry] Error:', err);
    res.status(500).json({ error: 'Failed to submit inquiry' });
  }
});

// GET /api/waitlist/count — public count
waitlistRouter.get('/count', async (_req, res) => {
  const count = await prisma.waitlistEntry.count();
  res.json({ count });
});
