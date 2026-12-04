import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { waitlistRouter } from './routes/waitlist.js';
import { filesRouter } from './routes/files.js';
import { projectsRouter } from './routes/projects.js';
import { dashboardRouter } from './routes/dashboard.js';
import { itemsRouter } from './routes/items.js';
import { contactsRouter } from './routes/contacts.js';
import { extractRouter } from './routes/extract.js';
import { feedbackRouter } from './routes/feedback.js';
import { contactImportRouter } from './routes/contact-import.js';
import { voiceRouter } from './routes/voice.js';
import { itemPhotosRouter, walksRouter } from './routes/walks.js';
import { playbooksRouter } from './routes/playbooks.js';
import { templatesRouter } from './routes/templates.js';
import { communicationsRouter } from './routes/communications.js';
import { organizationsRouter } from './routes/organizations.js';
import { requireAuth } from './middleware/auth.js';
import {
  createRateLimiter,
  globalErrorHandler,
  securityHeaders,
} from './middleware/security.js';
import { apiNotFoundHandler, getCorsOptions } from './http-config.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

app.disable('x-powered-by');
app.use(securityHeaders);
app.use(cors(getCorsOptions()));
app.use(express.json({ limit: '50mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});
const waitlistLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many submissions. Please wait a few minutes and try again.',
});
const aiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Extraction rate limit reached. Please wait a few minutes and try again.',
});

// Public routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/waitlist', waitlistLimiter, waitlistRouter);

// Protected routes — require valid JWT
app.use('/api/organizations', requireAuth, organizationsRouter);
app.use('/api/files', requireAuth, filesRouter);
app.use('/api/projects', requireAuth, projectsRouter);
app.use('/api/dashboard', requireAuth, dashboardRouter);
app.use('/api/items', requireAuth, itemsRouter);
app.use('/api/items', requireAuth, itemPhotosRouter);
app.use('/api/walks', requireAuth, walksRouter);
app.use('/api/playbooks', requireAuth, playbooksRouter);
// Mount specific /api/contacts/import BEFORE /api/contacts to avoid param collisions
app.use('/api/contacts/import', requireAuth, aiLimiter, contactImportRouter);
app.use('/api/contacts', requireAuth, contactsRouter);
app.use('/api/extract', requireAuth, aiLimiter, extractRouter);
app.use('/api/feedback', requireAuth, feedbackRouter);
app.use('/api/voice', requireAuth, aiLimiter, voiceRouter);
app.use('/api/templates', requireAuth, templatesRouter);
app.use('/api/communications', requireAuth, communicationsRouter);

// API requests must always receive an API response. Without this boundary,
// unknown endpoints fall through to the frontend shell with a misleading 200.
app.use('/api', apiNotFoundHandler);

// Serve frontend in production
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.join(__dirname, '../../dist');
app.use(express.static(frontendDist));
app.get('/{*path}', (_req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'));
});

app.use(globalErrorHandler);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Condenser API] Running on port ${PORT}`);
});
