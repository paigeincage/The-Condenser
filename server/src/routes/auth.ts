import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext } from '../lib/org-access.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

// POST /api/auth/register
authRouter.post('/register', async (req, res) => {
  const { email: rawEmail, password, name, phone, company } = req.body ?? {};
  const email = normalizeEmail(rawEmail);
  const cleanName = typeof name === 'string' ? name.trim() : '';

  if (!email || !cleanName || typeof password !== 'string') {
    res.status(400).json({ error: 'A valid email, password, and name are required' });
    return;
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const cleanCompany = typeof company === 'string' ? company.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      name: cleanName,
      phone: cleanPhone,
      company: cleanCompany,
      signOff: cleanName.split(/\s+/)[0] || cleanName,
    },
  });

  // Ensure every new user has a default organization workspace
  const orgCtx = await getUserOrgContext(user.id);

  const token = signToken({ userId: user.id, email: user.email });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      company: user.company,
      signOff: user.signOff,
      organizationIds: orgCtx.organizationIds,
    },
  });
});

// POST /api/auth/login
authRouter.post('/login', async (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  const email = normalizeEmail(rawEmail);
  if (!email || typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  // Case-insensitive lookup handles any legacy mixed-case emails gracefully
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const orgCtx = await getUserOrgContext(user.id);

  const token = signToken({ userId: user.id, email: user.email });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      company: user.company,
      signOff: user.signOff,
      organizationIds: orgCtx.organizationIds,
    },
  });
});

// GET /api/auth/me — returns current user from token
authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      company: true,
      signOff: true,
      createdAt: true,
    },
  });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user });
});

// PATCH /api/auth/me — persist profile updates to Postgres across devices
authRouter.patch('/me', requireAuth, async (req, res) => {
  const { name, phone, company, signOff } = req.body ?? {};
  const data: Record<string, string> = {};
  if (typeof name === 'string' && name.trim()) data.name = name.trim().slice(0, 120);
  if (typeof phone === 'string') data.phone = phone.trim().slice(0, 40);
  if (typeof company === 'string') data.company = company.trim().slice(0, 120);
  if (typeof signOff === 'string') data.signOff = signOff.trim().slice(0, 120);

  const user = await prisma.user.update({
    where: { id: req.user!.userId },
    data,
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      company: true,
      signOff: true,
      createdAt: true,
    },
  });
  res.json({ user });
});

// POST /api/auth/change-password — rotate user password securely
authRouter.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'currentPassword and newPassword are required' });
    return;
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({
      error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });
  res.json({ ok: true });
});
