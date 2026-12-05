import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { noStore, errorHandler } from './middleware/security.js';
import { smsDemoMode } from './lib/sms.js';
import { llmEnabled } from './lib/llm.js';
import sessionRoutes from './routes/session.js';
import circleRoutes from './routes/circle.js';
import alertRoutes from './routes/alerts.js';
import reportRoutes from './routes/reports.js';
import evidenceRoutes from './routes/evidence.js';
import serviceRoutes from './routes/services.js';
import assistantRoutes from './routes/assistant.js';
import staffRoutes from './routes/staff.js';
import statsRoutes from './routes/stats.js';
import classifyRoutes from './routes/classify.js';

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct rate limiting
app.disable('x-powered-by');

app.use(helmet());
app.use(cors({ origin: config.frontendUrl, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] }));
app.use(noStore);
app.use(express.json({ limit: '50kb' }));

// Rate limits (in memory: fine for one server on the free tier)
const general = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false });
const strict = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const uploads = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false });

// Health check: open this URL a minute before the demo to wake the free Render server.
app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/session', strict, sessionRoutes);
app.use('/api/circle', general, circleRoutes);
app.use('/api/alerts', strict, alertRoutes);
app.use('/api/reports', strict, reportRoutes);
app.use('/api/evidence', uploads, evidenceRoutes);
app.use('/api/services', general, serviceRoutes);
app.use('/api/assistant', strict, assistantRoutes);
app.use('/api/classify', strict, classifyRoutes);
app.use('/api/staff/login', strict);
app.use('/api/staff', general, staffRoutes);
app.use('/api/stats', general, statsRoutes);

app.use((req, res) => res.status(404).json({ error: 'not_found' }));
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
  console.log(`SMS: ${smsDemoMode ? 'demo mode (not sent)' : 'Twilio'} · Assistant: ${llmEnabled ? 'AI on' : 'directory only'}`);
});
