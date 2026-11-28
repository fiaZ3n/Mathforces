import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import contestRoutes from './routes/contests.js';
import questionRoutes from './routes/questions.js';
import contributionRoutes from './routes/contributions.js';
import discussionRoutes from './routes/discussions.js';
import leaderboardRoutes from './routes/leaderboard.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import submissionRoutes from './routes/submissions.js';
import fileRoutes from './routes/files.js';
import olympiadRoutes from './routes/olympiad.js';
import emailVerificationGate from './middleware/emailVerificationGate.js';
import { getAllowedClientOrigins } from './config/origins.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');

app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  // Google Identity Services opens a popup; same-origin would sever the opener relationship.
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));

const allowedOrigins = getAllowedClientOrigins();

app.use(cors({ origin: allowedOrigins, credentials: true }));

// Browser mutations using the session cookie must come from a configured frontend origin.
app.use((req, res, next) => {
  const origin = req.get('origin');

  if (
    origin &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !allowedOrigins.includes(origin)
  ) {
    return res.status(403).json({
      message: 'This request origin is not allowed.'
    });
  }

  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/auth/resend-verification', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/auth/request-email-change', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/users/me/activity', rateLimit({
  windowMs: 60 * 1000,
  limit: 2,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/olympiad', rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/questions/:id/quiz', rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/questions/:id/attempt', rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use('/api/questions/:id/approaches', rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Mathforces API',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', emailVerificationGate);
app.use('/api/users', userRoutes);
app.use('/api/contests', contestRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/olympiad', olympiadRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/contributions', contributionRoutes);
app.use('/api/discussions', discussionRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);

// Serve the Vite-built frontend from this same Express process in production.
// API routes stay above this block so /api requests are not swallowed by the SPA fallback.
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(clientDist, {
    index: false,
    maxAge: '1h'
  }));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }

    res.sendFile(
      path.join(clientDist, 'index.html'),
      (error) => {
        if (error) next(error);
      }
    );
  });
}

app.use((req, res) => {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.path}`
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);

  const isDuplicate = error.code === 11000;
  const isValidation =
    error.name === 'ValidationError' ||
    error.name === 'CastError';

  const status =
    error.status ||
    (error.name === 'MulterError' || isValidation || isDuplicate ? 400 : 500);

  const message = isDuplicate
    ? 'That email or username is already in use.'
    : error.message;

  res.status(status).json({
    message: status >= 500
      ? (process.env.NODE_ENV === 'production'
          ? 'Something went wrong.'
          : message)
      : message
  });
});

export default app;