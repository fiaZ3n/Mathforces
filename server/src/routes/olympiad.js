import express from 'express';
import asyncHandler from '../middleware/asyncHandler.js';

const router = express.Router();
const DATASET = process.env.OLYMPIAD_HF_DATASET || 'ShadenA/MathNet';
const BASE = 'https://datasets-server.huggingface.co';
const CONFIG = process.env.OLYMPIAD_HF_CONFIG || 'all';
const SPLIT = process.env.OLYMPIAD_HF_SPLIT || 'train';
const SOURCE_URL = 'https://mathnet.mit.edu/';

async function hf(endpoint, params) {
  const url = new URL(`${BASE}/${endpoint}`);
  url.searchParams.set('dataset', DATASET);
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value)); });
  let response;
  try { response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); }
  catch (error) { throw Object.assign(new Error('The public Olympiad archive could not be reached. Please try again shortly.'), { status: 502, cause: error }); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `Olympiad archive provider returned ${response.status}.`), { status: 502 });
  return data;
}

router.get('/meta', asyncHandler(async (_req, res) => {
  const data = await hf('splits', {});
  const selected = data.splits?.find((item) => item.config === CONFIG && item.split === SPLIT);
  res.json({ source: 'MathNet', sourceUrl: SOURCE_URL, dataset: DATASET, license: 'CC BY 4.0', config: CONFIG, split: SPLIT, totalRows: selected?.num_rows ?? null, available: Boolean(selected) });
}));

router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const length = 20;
  const query = String(req.query.search || '').trim().slice(0, 120);
  const country = String(req.query.country || '').trim().slice(0, 80);
  const competition = String(req.query.competition || '').trim().slice(0, 100);
  const topic = String(req.query.topic || '').trim().slice(0, 100);
  const params = { config: CONFIG, split: SPLIT, offset: (page - 1) * length, length };
  let endpoint = 'rows';
  if (query) { endpoint = 'search'; params.query = query; }
  else if (country || competition) {
    endpoint = 'filter';
    const predicates = [];
    if (country) predicates.push(`\"country\"='${country.replace(/'/g, "''")}'`);
    if (competition) predicates.push(`\"competition\"='${competition.replace(/'/g, "''")}'`);
    params.where = predicates.join(' AND ');
  }
  const data = await hf(endpoint, params);
  let rows = (data.rows || []).map((item) => item.row || item);
  // Dataset Viewer full-text search cannot be combined with /filter in one call;
  // when both are provided, the additional structured filters refine the fetched page.
  if (query && country) rows = rows.filter((row) => String(row.country || '').toLowerCase().includes(country.toLowerCase()));
  if (query && competition) rows = rows.filter((row) => String(row.competition || '').toLowerCase().includes(competition.toLowerCase()));
  if (topic) rows = rows.filter((row) => (row.topics_flat || []).some((value) => String(value).toLowerCase().includes(topic.toLowerCase())));
  const problems = rows.map((row) => ({
    id: row.id,
    statement: row.problem_markdown || '',
    solutions: Array.isArray(row.solutions_markdown) ? row.solutions_markdown : [],
    country: row.country || 'International',
    competition: row.competition || 'Olympiad archive',
    topics: Array.isArray(row.topics_flat) ? row.topics_flat : [],
    language: row.language || 'Unknown',
    problemType: row.problem_type || '',
    finalAnswer: row.final_answer || '',
    source: 'MathNet', sourceUrl: SOURCE_URL, license: 'CC BY 4.0',
  }));
  res.json({ problems, page, pageSize: length, total: data.num_rows_total ?? null, hasMore: (data.rows || []).length === length, source: 'MathNet', sourceUrl: SOURCE_URL, license: 'CC BY 4.0', note: 'Country and competition filters use exact-match dataset queries when used without text search. Topic filters, and structured filters combined with text search, refine the fetched page.' });
}));


// Second public source: NuminaMath CoT on Hugging Face. Only the olympiads
// source slice is exposed here; records retain dataset attribution and solutions
// are returned separately so the UI can keep them hidden until requested.
router.get('/numina', asyncHandler(async (req, res) => {
  const base = 'https://datasets-server.huggingface.co';
  const dataset = process.env.NUMINA_HF_DATASET || 'project-numina/NuminaMath-CoT';
  const page = Math.max(1, Math.min(43000, Number.parseInt(req.query.page, 10) || 1));
  const length = 20;
  const offset = Math.max(0, Math.min(859000, (page - 1) * length));
  const url = new URL(`${base}/filter`);
  url.searchParams.set('dataset', dataset);
  url.searchParams.set('config', process.env.NUMINA_HF_CONFIG || 'default');
  url.searchParams.set('split', process.env.NUMINA_HF_SPLIT || 'train');
  url.searchParams.set('where', "\"source\"='olympiads'");
  url.searchParams.set('offset', String(offset));
  url.searchParams.set('length', String(length));
  let response;
  try { response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }); }
  catch (error) { throw Object.assign(new Error('The NuminaMath public archive is temporarily unavailable.'), { status: 502, cause: error }); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `NuminaMath provider returned ${response.status}.`), { status: 502 });
  const rows = (data.rows || []).map((entry) => entry.row || {}).filter((row) => row.problem).slice(0, 20);
  const problems = rows.map((row, index) => ({
    id: `numina-${offset + index}`,
    competition: 'NuminaMath · Olympiad collection',
    country: 'International', language: 'English', problemType: 'Olympiad',
    topics: [], statement: row.problem,
    solutions: row.solution ? [row.solution] : [],
    attribution: 'NuminaMath CoT · Project Numina · Apache-2.0',
  }));
  res.json({ problems, total: data.num_rows_total || null, hasMore: offset + length < (data.num_rows_total || 859000), page, source: 'NuminaMath CoT' });
}));


// Official IMC archive. The organisers publish year-specific HTML archive pages
// and PDF documents; there is no documented public JSON API. Fetch only the
// official archive page and expose its own PDF links without mirroring content.
const IMC_ORIGIN = 'https://www.imc-math.org.uk';
const imcCache = new Map();
const stripHtml = (value) => String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();

router.get('/imc', asyncHandler(async (req, res) => {
  const year = Math.max(1994, Math.min(2026, Number.parseInt(req.query.year, 10) || new Date().getFullYear() - 1));
  const cacheKey = String(year);
  const cached = imcCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return res.json(cached.data);

  const archiveUrl = new URL('/?item=problems&year=' + year, IMC_ORIGIN);
  let html = '';
  let upstreamAvailable = true;
  try {
    const response = await fetch(archiveUrl, { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`IMC archive returned ${response.status}`);
    html = await response.text();
  } catch {
    upstreamAvailable = false;
  }

  const documents = [];
  const anchorPattern = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorPattern.exec(html))) {
    const href = match[1].replace(/&amp;/gi, '&');
    if (!/\.pdf(?:$|[?#])/i.test(href)) continue;
    let url;
    try { url = new URL(href, IMC_ORIGIN); } catch { continue; }
    if (url.origin !== IMC_ORIGIN) continue;
    const before = html.slice(Math.max(0, match.index - 1000), match.index);
    const headingMatches = [...before.matchAll(/<(?:h[1-6]|strong|b)[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong|b)>/gi)];
    const heading = stripHtml(headingMatches.at(-1)?.[1] || '');
    const fileName = url.pathname.split('/').pop();
    const fileLabel = fileName.replace(/^IMC[_-]?\d{4}[_-]?/i, '').replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    const anchorLabel = stripHtml(match[2]);
    const label = !anchorLabel || /^open pdf$/i.test(anchorLabel) ? (fileLabel || heading || `IMC ${year} PDF`) : anchorLabel;
    documents.push({ label, url: url.toString(), fileName });
  }

  // Verified direct-link fallbacks for editions whose old/new archive pages may
  // be temporarily unavailable to the server-side HTML reader.
  if (!documents.length && year === 2024) {
    for (const [label, fileName] of [
      ['Day 1 Questions', 'IMC_2024_Day_1_Questions.pdf'],
      ['Day 1 Solutions', 'IMC_2024_Day_1_Solutions.pdf'],
      ['Day 2 Questions', 'IMC_2024_Day_2_Questions.pdf'],
      ['Day 2 Solutions', 'IMC_2024_Day_2_Solutions.pdf'],
    ]) documents.push({ label, fileName, url: `${IMC_ORIGIN}/archive/problems/2024/${fileName}` });
  }
  if (!documents.length && year === 2026) {
    for (const [label, fileName] of [
      ['Day 1 Problems', 'IMC_2026_Day_1_Problems.pdf'],
      ['Day 2 Problems', 'IMC_2026_Day_2_Problems.pdf'],
    ]) documents.push({ label, fileName, url: `${IMC_ORIGIN}/archive/problems/2026/${fileName}` });
  }
  const uniqueDocuments = [...new Map(documents.map((doc) => [doc.url, doc])).values()];
  const data = {
    source: 'International Mathematics Competition for University Students',
    year,
    years: Array.from({ length: 2026 - 1994 + 1 }, (_, index) => 2026 - index),
    archiveUrl: archiveUrl.toString(),
    resultsUrl: new URL('/?item=results&year=' + year, IMC_ORIGIN).toString(),
    documents: uniqueDocuments,
    upstreamAvailable,
    note: 'The official IMC website publishes year-based PDF archives, not a documented public API. Mathforces links directly to official PDFs and results; topic-level search requires text extraction and is not claimed here.'
  };
  imcCache.set(cacheKey, { data, expiresAt: Date.now() + 30 * 60 * 1000 });
  res.json(data);
}));

export default router;
