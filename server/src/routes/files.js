import express from 'express';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import Contribution from '../models/Contribution.js';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import { resolveStoredPdf, resolveStoredImage } from '../utils/localFiles.js';
import { getAllowedClientOrigins } from '../config/origins.js';
import asyncHandler from '../middleware/asyncHandler.js';

const router = express.Router();
const mimeByExtension = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
};
const isAdmin = (user) => user?.role === 'admin';
const canReviewSubmissions = (user) => isAdmin(user) || user?.permissions?.includes('submissions.grade') || user?.permissions?.includes('contests.manage');
const canManageContestFiles = (user) => isAdmin(user) || user?.permissions?.includes('contests.manage') || user?.permissions?.includes('submissions.grade');
const sameId = (a, b) => String(a?._id || a || '') === String(b?._id || b || '');

function privateInlineHeaders(res, record, filePath) {
  const mimeType = record?.mimeType || mimeByExtension[path.extname(filePath).slice(1).toLowerCase()] || 'application/octet-stream';
  const filename = String(record?.name || 'attachment').replace(/[\r\n"\\]/g, '_').slice(0, 180);
  const frameOrigins = getAllowedClientOrigins();
  res.removeHeader('X-Frame-Options');
  res.set({
    'Content-Type': mimeType,
    'Content-Disposition': `inline; filename="${filename.replace(/[^\x20-\x7E]/g, '_')}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': `default-src 'none'; frame-ancestors 'self' ${frameOrigins.join(' ')}`,
  });
}

function streamRecord(res, record) {
  if (record?.storage !== 'local') return res.status(404).json({ message: 'File not found.' });
  const filePath = record.format === 'pdf' ? resolveStoredPdf(record.storageKey) : resolveStoredImage(record.storageKey);
  if (!filePath) return res.status(404).json({ message: 'File not found.' });
  privateInlineHeaders(res, record, filePath);
  createReadStream(filePath).on('error', () => { if (!res.headersSent) res.status(404).end(); }).pipe(res);
}

router.get('/contest-questions/:questionId/:index', protect, asyncHandler(async (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index > 11) return res.status(400).json({ message: 'Invalid file index.' });
  const question = await Question.findById(req.params.questionId).select('attachments');
  if (!question) return res.status(404).json({ message: 'File not found.' });
  const contest = await Contest.findOne({ questions: question._id }).select('createdBy participants startAt durationMinutes status');
  if (!contest) return res.status(404).json({ message: 'File not found.' });
  const isHost = sameId(contest.createdBy, req.user._id);
  const isParticipant = contest.participants.some((id) => sameId(id, req.user._id));
  const hasStarted = Date.now() >= new Date(contest.startAt).getTime();
  const hasEnded = Date.now() >= new Date(contest.startAt).getTime() + Number(contest.durationMinutes) * 60_000;
  if (!canManageContestFiles(req.user) && !isHost && !(isParticipant && (hasStarted || hasEnded))) return res.status(404).json({ message: 'File not found.' });
  const record = question.attachments[index];
  if (!record) return res.status(404).json({ message: 'File not found.' });
  return streamRecord(res, record);
}));


router.get('/contest-solutions/:contestId/:index', asyncHandler(async (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index > 11) return res.status(400).json({ message: 'Invalid file index.' });
  const contest = await Contest.findById(req.params.contestId).select('status solutionPublishedAt officialSolutionAttachments');
  if (!contest || contest.status !== 'ended' || !contest.solutionPublishedAt) return res.status(404).json({ message: 'File not found.' });
  const record = contest.officialSolutionAttachments?.[index];
  if (!record) return res.status(404).json({ message: 'File not found.' });
  return streamRecord(res, record);
}));

router.get('/:kind/:id/:index', protect, asyncHandler(async (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index > 11) return res.status(400).json({ message: 'Invalid file index.' });
  let record;
  if (req.params.kind === 'contributions') {
    const doc = await Contribution.findById(req.params.id);
    if (!doc || (doc.status !== 'published' && !sameId(doc.contributor, req.user._id) && !isAdmin(req.user))) return res.status(404).json({ message: 'File not found.' });
    record = doc.files[index];
  } else if (req.params.kind === 'submissions') {
    const doc = await Submission.findById(req.params.id).populate('contest', 'createdBy');
    const isOwner = doc && sameId(doc.participant, req.user._id);
    const isHost = doc?.contest && sameId(doc.contest.createdBy, req.user._id);
    if (!doc || (!isOwner && !isHost && !canReviewSubmissions(req.user))) return res.status(404).json({ message: 'File not found.' });
    record = doc.attachments[index];
  } else return res.status(404).json({ message: 'File not found.' });
  return streamRecord(res, record);
}));

export default router;
