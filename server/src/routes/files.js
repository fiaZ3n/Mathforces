import express from 'express';
import { createReadStream } from 'node:fs';
import Contribution from '../models/Contribution.js';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import { resolveStoredPdf } from '../utils/localFiles.js';
import { getAllowedClientOrigins } from '../config/origins.js';
import asyncHandler from '../middleware/asyncHandler.js';
const router = express.Router();
router.get('/:kind/:id/:index', protect, asyncHandler(async (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index > 11) return res.status(400).json({ message: 'Invalid file index.' });
  let record;
  if (req.params.kind === 'contributions') {
    const doc = await Contribution.findById(req.params.id);
    if (!doc || (doc.status !== 'published' && String(doc.contributor) !== String(req.user._id) && req.user.role !== 'admin')) return res.status(404).json({ message: 'File not found.' });
    record = doc.files[index];
  } else if (req.params.kind === 'submissions') {
    const doc = await Submission.findById(req.params.id);
    if (!doc || (String(doc.participant) !== String(req.user._id) && req.user.role !== 'admin')) return res.status(404).json({ message: 'File not found.' });
    record = doc.attachments[index];
  } else return res.status(404).json({ message: 'File not found.' });
  const filePath = record?.storage === 'local' ? resolveStoredPdf(record.storageKey) : null;
  if (!filePath) return res.status(404).json({ message: 'PDF not found.' });
  res.removeHeader('X-Frame-Options');
  const frameOrigins = getAllowedClientOrigins();
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${String(record.name || 'document.pdf').replace(/[\"\r\n]/g, '')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Security-Policy': `default-src 'none'; frame-ancestors 'self' ${frameOrigins.join(' ')}` });
  createReadStream(filePath).on('error', () => { if (!res.headersSent) res.status(404).end(); }).pipe(res);
}));
export default router;
