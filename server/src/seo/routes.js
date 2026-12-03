import { Router } from 'express';
import { getSiteUrl } from './metadata.js';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';

const router = Router();
const xml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

router.get('/robots.txt', (_req, res) => {
  const site = getSiteUrl();
  res.type('text/plain').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    `Sitemap: ${site}/sitemap.xml`,
    ''
  ].join('\n'));
});

router.get('/sitemap.xml', async (_req, res) => {
  const site = getSiteUrl();
  const urls = [
    { path: '/', freq: 'weekly', priority: '1.0' },
    { path: '/app/contests', freq: 'daily', priority: '0.9' },
    { path: '/app/olympiad', freq: 'weekly', priority: '0.8' },
    { path: '/app/olympiad/numina', freq: 'weekly', priority: '0.7' },
    { path: '/app/olympiad/imc', freq: 'weekly', priority: '0.7' },
    { path: '/terms', freq: 'yearly', priority: '0.2' },
    { path: '/privacy', freq: 'yearly', priority: '0.2' },
    { path: '/community-guidelines', freq: 'yearly', priority: '0.2' }
  ];
  try {
    const contests = await Contest.find({}).select('_id updatedAt status').sort({ updatedAt: -1 }).limit(500).lean();
    for (const contest of contests) {
      // Contest detail pages are public; private workspaces and participant data are not included.
      urls.push({ path: `/app/contests/${contest._id}`, lastmod: contest.updatedAt, freq: 'weekly', priority: '0.7' });
    }
    const ended = await Contest.find({ status: 'ended' }).distinct('_id');
    const problems = await Question.find({ isArchived: { $ne: true }, $or: [{ sourceContest: null }, { sourceContest: { $exists: false } }, { sourceContest: { $in: ended } }] }).select('_id updatedAt').sort({ updatedAt: -1 }).limit(5000).lean();
    for (const problem of problems) urls.push({ path: `/app/questions/${problem._id}`, lastmod: problem.updatedAt, freq: 'monthly', priority: '0.6' });
  } catch (error) {
    // Keep the static sitemap available during database maintenance.
    console.warn('Sitemap contest lookup skipped:', error.message);
  }
  const body = urls.map(item => `<url><loc>${xml(site + item.path)}</loc>${item.lastmod ? `<lastmod>${new Date(item.lastmod).toISOString()}</lastmod>` : ''}<changefreq>${item.freq}</changefreq><priority>${item.priority}</priority></url>`).join('');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
});

export default router;
