import express from 'express';
import Contribution from '../models/Contribution.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { uploadBuffer } from '../utils/cloudinaryUpload.js';
import { storePdf } from '../utils/localFiles.js';


const router = express.Router();

router.post('/', protect, upload.array('files', 8), asyncHandler(async (req, res) => {
  const { type, title, description, topic, difficulty, questionStatement, options, correctOption } = req.body;
  if (!['question', 'mcq', 'pdf', 'resource'].includes(type)) return res.status(400).json({ message: 'Choose a valid contribution type.' });
  if (!title?.trim()) return res.status(400).json({ message: 'A title is required.' });
  if (['question', 'mcq'].includes(type) && !String(questionStatement || description || '').trim()) return res.status(400).json({ message: 'Add the question statement.' });
  let parsedOptions = [];
  if (options) {
    try { parsedOptions = JSON.parse(options); } catch { return res.status(400).json({ message: 'MCQ options are invalid.' }); }
  }
  if (type === 'mcq' && !Array.isArray(parsedOptions)) return res.status(400).json({ message: 'MCQ options must be a JSON array.' });
  if (type === 'mcq' && (parsedOptions.length < 2 || parsedOptions.length > 8 || parsedOptions.some((option) => !String(option?.label || '').trim() || !String(option?.text || '').trim() || String(option.text).length > 500))) return res.status(400).json({ message: 'An MCQ needs 2–8 valid options, each with a label and text (maximum 500 characters).' });
  if (type === 'mcq' && new Set(parsedOptions.map((option) => String(option.label))).size !== parsedOptions.length) return res.status(400).json({ message: 'Each MCQ option must have a unique label.' });
  if (type === 'mcq' && !parsedOptions.some((option) => String(option.label) === String(correctOption))) return res.status(400).json({ message: 'Select the correct answer from the completed options.' });
  if (String(title).trim().length > 180 || String(description || '').length > 5000 || String(topic || '').length > 80 || String(questionStatement || '').length > 15000) return res.status(400).json({ message: 'One or more fields exceed the allowed length.' });
  const files = [];
  for (const file of req.files || []) if (file.mimetype === 'application/pdf' && file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') return res.status(400).json({ message: `${file.originalname} is not a valid PDF.` });
  if (type === 'pdf' && !(req.files || []).some((file) => file.mimetype === 'application/pdf')) return res.status(400).json({ message: 'Choose at least one valid PDF file for a PDF contribution.' });
  for (const file of req.files || []) {
    if (file.mimetype === 'application/pdf') files.push({ pendingLocalFile: file, name: file.originalname, format: 'pdf', resourceType: 'raw', storage: 'local', bytes: file.size });
    else files.push({ ...(await uploadBuffer(file, 'contributions')), storage: 'cloudinary' });
  }
  if ((type === 'pdf' || type === 'resource') && !files.length && !description?.trim()) return res.status(400).json({ message: 'Attach a file or add a description.' });
  const contribution = new Contribution({
    contributor: req.user._id, type, title: title.trim(), description: description || '', topic: topic || 'General',
    difficulty: difficulty || 'Medium', questionStatement: questionStatement || '', options: parsedOptions, correctOption: type === 'mcq' ? String(correctOption) : '',
    files: [], autoPublishAt: new Date(Date.now() + 6.5 * 60 * 60 * 1000),
  });
  const savedFiles = [];
  for (let index = 0; index < files.length; index += 1) {
    const entry = files[index];
    if (entry.pendingLocalFile) savedFiles.push(await storePdf(entry.pendingLocalFile, 'contributions', contribution._id, index));
    else savedFiles.push(entry);
  }
  contribution.files = savedFiles;
  await contribution.save();
  res.status(201).json({ message: 'Contribution submitted for review. It will publish automatically after 6.5 hours if it is not rejected.', contribution });
}));

router.get('/mine', protect, asyncHandler(async (req, res) => {
  const contributions = await Contribution.find({ contributor: req.user._id }).sort({ createdAt: -1 });
  res.json({ contributions });
}));

router.get('/resources', asyncHandler(async (_req, res) => {
  const contributions = await Contribution.find({ status: 'published', type: { $in: ['pdf', 'resource'] } }).populate('contributor', 'username avatarUrl profileVisibility').sort({ publishedAt: -1 }).limit(100);
  const safeContributions = contributions.map((contribution) => { const item = contribution.toObject(); if (item.contributor?.profileVisibility === 'private') item.contributor = { username: 'private_learner', avatarUrl: '' }; return item; });
  res.json({ contributions: safeContributions });
}));

export default router;
