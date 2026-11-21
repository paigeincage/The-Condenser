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
import { requireAuth } from './middleware/auth.js';
import { apiNotFoundHandler, getCorsOptions } from './http-config.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3001');

app.use(cors(getCorsOptions()));
app.use(express.json({ limit: '50mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Public routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/waitlist', waitlistRouter);

// Protected routes — require valid JWT
app.use('/api/files', requireAuth, filesRouter);
app.use('/api/projects', requireAuth, projectsRouter);
app.use('/api/dashboard', requireAuth, dashboardRouter);
app.use('/api/items', requireAuth, itemsRouter);
app.use('/api/items', requireAuth, itemPhotosRouter);
app.use('/api/walks', requireAuth, walksRouter);
app.use('/api/playbooks', requireAuth, playbooksRouter);
app.use('/api/contacts', requireAuth, contactsRouter);
app.use('/api/extract', requireAuth, extractRouter);
app.use('/api/feedback', requireAuth, feedbackRouter);
app.use('/api/contacts/import', requireAuth, contactImportRouter);
app.use('/api/voice', requireAuth, voiceRouter);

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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Condenser API] Running on port ${PORT}`);
});
