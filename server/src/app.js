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
import seoRoutes from './seo/routes.js';
import { buildSeoHead, getSiteUrl } from './seo/metadata.js';
import { readFile } from 'node:fs/promises';
import Contest from './models/Contest.js';
import Question from './models/Question.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../../public');
app.set('trust proxy', 1);
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  // Google Identity Services opens a popup; same-origin would sever the opener relationship.
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://accounts.google.com/gsi/client', 'https://cdn.jsdelivr.net'], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdn.jsdelivr.net'], fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net', 'data:'], imgSrc: ["'self'", 'data:', 'blob:', 'https:'], connectSrc: ["'self'", 'https:'], frameSrc: ["'self'", 'https://accounts.google.com'], objectSrc: ["'none'"], frameAncestors: ["'self'"] } },
}));
const allowedOrigins = getAllowedClientOrigins();
app.use(cors({ origin: allowedOrigins, credentials: true }));
// Browser mutations using the session cookie must come from a configured frontend origin.
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !allowedOrigins.includes(origin)) {
    return res.status(403).json({ message: 'This request origin is not allowed.' });
  }
  next();
});
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/request-password-reset', rateLimit({ windowMs: 60 * 60 * 1000, limit: 4, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/reset-password', rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/resend-verification', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/request-email-change', rateLimit({ windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: true, legacyHeaders: false }));
app.use('/api/users/me/activity', rateLimit({ windowMs: 60 * 1000, limit: 2, standardHeaders: true, legacyHeaders: false }));
app.use('/api/olympiad', rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false }));
app.use('/api/questions/:id/quiz', rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use('/api/questions/:id/attempt', rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use('/api/questions/:id/approaches', rateLimit({ windowMs: 60 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'Mathforces API', timestamp: new Date().toISOString() }));
app.use('/', seoRoutes);
app.get('/app-config.js', (_req, res) => {
  res.type('application/javascript').set('Cache-Control', 'no-store').send(`window.MATHFORCES_CONFIG = Object.freeze(${JSON.stringify({ googleClientId: process.env.GOOGLE_CLIENT_ID || '' })});`);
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

// Serve the plain HTML/CSS/JavaScript frontend directly from Node in every environment.
// There is no frontend build output, Vite server, React runtime, or bundler.
app.use(express.static(publicDir, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  readFile(path.join(publicDir, 'index.html'), 'utf8')
    .then(async (html) => {
      let seoOverrides = {};
      let seoBody = '';
      let seoStatus = 200;
      const questionMatch = req.path.match(/^\/app\/questions\/([a-f\d]{24})$/i);
      if (questionMatch) {
        try {
          const question = await Question.findById(questionMatch[1]).populate('sourceContest', 'status').lean();
          if (!question || question.isArchived || (question.sourceContest && question.sourceContest.status !== 'ended')) {
            seoStatus = 404; seoOverrides = { index: false, title: 'Problem not found | Mathforces' };
            seoBody = '<div class="container"><h1>Problem not found</h1></div>';
          } else {
            const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
            const plain = String(question.statement || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            const description = plain.slice(0, 155) || 'A mathematics problem on Mathforces.';
            seoOverrides = { title: `${question.title} | Mathforces`, description, type: 'article', structuredData: { '@context':'https://schema.org', '@type':'LearningResource', name:question.title, description, learningResourceType:'Mathematics problem', educationalLevel:question.difficulty, inLanguage:'en', url:`${getSiteUrl()}${req.path}`, provider:{'@type':'Organization',name:'Mathforces'} } };
            seoBody = `<div class="container"><article class="section"><div class="eyebrow">MATHFORCES PROBLEM LIBRARY</div><h1>${safe(question.title)}</h1><p>${safe(description)}</p><p><strong>Topic:</strong> ${safe(question.topic || 'General')} · <strong>Difficulty:</strong> ${safe(question.difficulty || 'Medium')} · <strong>Points:</strong> ${safe(question.points || 0)}</p><div>${safe(question.statement).replace(/\n/g, '<br>')}</div><p><a href="/register">Create an account to practice and track your progress</a></p></article></div>`;
          }
        } catch (seoError) { console.warn('Problem SEO lookup skipped:', seoError.message); }
      }
      const contestMatch = req.path.match(/^\/app\/contests\/([a-f\d]{24})$/i);
      if (contestMatch) {
        try {
          const contest = await Contest.findById(contestMatch[1]).select('title description startAt durationMinutes status rules isRated').lean();
          if (contest) {
            const plainDescription = String(contest.description || 'A mathematics contest on Mathforces.').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 155);
            const endDate = new Date(new Date(contest.startAt).getTime() + contest.durationMinutes * 60_000);
            const safe = (value) => String(value ?? '').replace(/[&<>\"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[char]));
            seoOverrides = {
              title: `${contest.title} | Mathforces`,
              description: plainDescription || `Join ${contest.title}, a mathematics contest on Mathforces.`,
              type: 'website',
              structuredData: {
                '@context': 'https://schema.org', '@type': 'Event', name: contest.title,
                description: plainDescription, startDate: new Date(contest.startAt).toISOString(), endDate: endDate.toISOString(),
                eventStatus: contest.status === 'ended' ? 'https://schema.org/EventCompleted' : contest.status === 'live' ? 'https://schema.org/EventInProgress' : 'https://schema.org/EventScheduled',
                eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', url: `${getSiteUrl()}${req.path}`,
                organizer: { '@type': 'Organization', name: 'Mathforces' }
              }
            };
            seoBody = `<div class=\"container\"><section class=\"section\"><div class=\"eyebrow\">MATHFORCES CONTEST</div><h1>${safe(contest.title)}</h1><p>${safe(plainDescription)}</p><p><strong>Status:</strong> ${safe(contest.status)} · <strong>Starts:</strong> ${safe(new Date(contest.startAt).toISOString())} · <strong>Duration:</strong> ${safe(contest.durationMinutes)} minutes</p><a href=\"/login\">Sign in to register or participate</a></section></div>`;
          } else {
            seoStatus = 404; seoOverrides = { index: false };
            seoBody = '<div class=\"container\"><h1>Contest not found</h1></div>';
          }
        } catch (seoError) {
          console.warn('Contest SEO lookup skipped:', seoError.message);
        }
      } else if (req.path === '/app/questions') {
        const endedContestIds = await Contest.find({ status: 'ended' }).distinct('_id').catch(() => []);
        const problems = await Question.find({ isArchived: { $ne: true }, $or: [{ sourceContest: null }, { sourceContest: { $exists: false } }, { sourceContest: { $in: endedContestIds } }] }).select('title statement topic difficulty points _id').sort({ updatedAt: -1 }).limit(40).lean().catch(() => []);
        const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
        seoBody = `<div class="container"><section class="section"><h1>Mathematics Problem Library</h1><p>Browse mathematics problems by topic and difficulty, practice proofs, and build problem-solving skills.</p><div class="list">${problems.map(q => `<article class="list-item"><div><h2><a href="/app/questions/${q._id}">${safe(q.title)}</a></h2><p>${safe(String(q.statement || '').slice(0,180))}</p><small>${safe(q.topic)} · ${safe(q.difficulty)}</small></div></article>`).join('')}</div><a href="/register">Join Mathforces</a></section></div>`;
      } else if (req.path === '/app/contests') {
        seoBody = '<div class=\"container\"><section class=\"section\"><h1>Mathematics Contests &amp; Examinations</h1><p>Discover upcoming, running and completed mathematics contests. Sign in to register and participate.</p><a href=\"/register\">Create a free account</a></section></div>';
      } else if (req.path === '/app/olympiad') {
        seoBody = '<div class=\"container\"><section class=\"section\"><h1>Olympiad Problem Archive</h1><p>Explore mathematics Olympiad problems, public competition collections and archived examination resources.</p></section></div>';
      } else if (req.path === '/app/olympiad/numina') {
        seoBody = '<div class=\"container\"><section class=\"section\"><h1>NuminaMath Problem Collection</h1><p>Explore public competition-style mathematics problems from the NuminaMath collection.</p></section></div>';
      } else if (req.path === '/app/olympiad/imc') {
        seoBody = '<div class=\"container\"><section class=\"section\"><h1>IMC Past Papers Archive</h1><p>Browse International Mathematics Competition past papers and archived examination resources.</p></section></div>';
      }
      let responseHtml = html.replace('<!-- SEO_HEAD -->', buildSeoHead(req.path, seoOverrides));
      if (seoBody) responseHtml = responseHtml.replace(/<main id=\"app\">[\s\S]*?<\/main>/, `<main id=\"app\">${seoBody}</main>`);
      return res.status(seoStatus).type('html').send(responseHtml);
    })
    .catch(next);
});
app.use((req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => {
  console.error(error);
  const isDuplicate = error.code === 11000;
  const isValidation = error.name === 'ValidationError' || error.name === 'CastError';
  const status = error.status || (error.name === 'MulterError' || isValidation || isDuplicate ? 400 : 500);
  const message = isDuplicate ? 'That email or username is already in use.' : error.message;
  res.status(status).json({ message: status >= 500 ? (process.env.NODE_ENV === 'production' ? 'Something went wrong.' : message) : message });
});
export default app;
