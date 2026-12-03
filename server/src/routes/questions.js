import express from 'express';
import Question from '../models/Question.js';
import Contest from '../models/Contest.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';
import MCQAttempt from '../models/MCQAttempt.js';
import MCQQuizSession from '../models/MCQQuizSession.js';
import QuestionApproach from '../models/QuestionApproach.js';
import Tag from '../models/Tag.js';
import TagRequest from '../models/TagRequest.js';
import User from '../models/User.js';

const router = express.Router();
const escapeRegex = (value) => String(value).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const endedContests = await Contest.find({ status: 'ended' }).distinct('_id');
  const filter = { isArchived: { $ne: true }, $or: [{ sourceContest: null }, { sourceContest: { $in: endedContests } }] };
  if (req.query.topic) filter.topic = req.query.topic;
  if (req.query.tag) filter.tags = String(req.query.tag).toLowerCase();
  if (req.query.difficulty) filter.difficulty = req.query.difficulty;
  if (req.query.search) { const term = escapeRegex(req.query.search); filter.$and = [{ $or: [{ title: { $regex: term, $options: 'i' } }, { statement: { $regex: term, $options: 'i' } }] }]; }
  const sortMap = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, points_desc: { points: -1, createdAt: -1 }, points_asc: { points: 1, createdAt: -1 } };
  const questions = await Question.find(filter).select('+correctOption').populate('createdBy', 'username avatarUrl profileVisibility').populate('sourceContest', 'title kind startAt').sort(sortMap[req.query.sort] || sortMap.newest).limit(100);
  const progressById = new Map((req.user?.questionProgress || []).map((entry) => [String(entry.question), entry.status]));
  const bookmarkedIds = new Set((req.user?.bookmarks || []).map((entry) => String(entry)));
  const filteredQuestions = req.query.status ? questions.filter((question) => (progressById.get(String(question._id)) || 'none') === String(req.query.status)) : questions;
  const safeQuestions = filteredQuestions.map((question) => { const item = question.toObject(); item.isGradedMcq = question.type === 'mcq' && Boolean(question.correctOption); item.canSetReference = Boolean(req.user && (String(question.createdBy?._id) === String(req.user._id) || req.user.role === 'admin')); item.progressStatus = progressById.get(String(question._id)) || 'none'; item.isBookmarked = bookmarkedIds.has(String(question._id)); delete item.correctOption; if (item.createdBy?.profileVisibility === 'private') item.createdBy = { username: 'private_learner', avatarUrl: '' }; return item; });
  res.json({ questions: safeQuestions });
}));

router.get('/taxonomy/tags', asyncHandler(async (_req, res) => { const tags = await Tag.find({ isActive: true }).sort({ name: 1 }).select('name slug description'); res.json({ tags }); }));
router.post('/taxonomy/tag-requests', protect, asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim().replace(/\s+/g, ' ');
  const normalized = name.toLowerCase();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{1,38}$/u.test(name)) return res.status(400).json({ message: 'Tag names must be 2–40 characters and use letters, numbers, spaces, _ or -.' });
  if (await Tag.exists({ name: new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) return res.status(409).json({ message: 'That tag is already approved.' });
  const request = await TagRequest.findOneAndUpdate({ normalized, requestedBy: req.user._id }, { $setOnInsert: { name, normalized, description: String(req.body.description || '').slice(0, 240), requestedBy: req.user._id, status: 'pending' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  res.status(201).json({ request, message: 'Tag request submitted for administrator review.' });
}));

router.post('/:id/progress', protect, asyncHandler(async (req, res) => {
  const status = String(req.body.status || '');
  if (!['done', 'solve_later', 'none'].includes(status)) return res.status(400).json({ message: 'Choose Done, Solve later, or remove the status.' });
  const question = await Question.findById(req.params.id).select('_id');
  if (!question) return res.status(404).json({ message: 'Problem not found.' });
  const user = req.user;
  user.questionProgress ||= [];
  const existing = user.questionProgress.find((entry) => String(entry.question) === String(question._id));
  if (status === 'none') {
    user.questionProgress = user.questionProgress.filter((entry) => String(entry.question) !== String(question._id));
  } else if (existing) {
    existing.status = status;
    existing.updatedAt = new Date();
  } else {
    user.questionProgress.push({ question: question._id, status, updatedAt: new Date() });
  }
  await user.save();
  res.json({ questionId: question._id, status });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id).populate('sourceContest', 'title status').populate('createdBy', 'username avatarUrl profileVisibility');
  if (!question || question.isArchived) return res.status(404).json({ message: 'Question not found.' });
  if (question.sourceContest && question.sourceContest.status !== 'ended') return res.status(404).json({ message: 'This question is not in the public archive yet.' });
  const safeQuestion = question.toObject();
  if (safeQuestion.createdBy?.profileVisibility === 'private') safeQuestion.createdBy = { username: 'private_learner', avatarUrl: '' };
  res.json({ question: safeQuestion });
}));

router.get('/:id/quiz', protect, asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id).select('+correctOption');
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  if (question.type !== 'mcq' || !question.correctOption) return res.status(400).json({ message: 'This problem is not configured as a graded MCQ yet.' });
  const shuffled = [...question.options];
  for (let index = shuffled.length - 1; index > 0; index -= 1) { const swap = Math.floor(Math.random() * (index + 1)); [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]]; }
  const options = shuffled.map((option, index) => ({ key: String(option.label), label: String.fromCharCode(65 + index), text: option.text }));
  const startedAt = new Date();
  const session = await MCQQuizSession.create({ question: question._id, user: req.user._id, startedAt, expiresAt: new Date(startedAt.getTime() + 180_000) });
  res.json({ quiz: { questionId: question._id, sessionId: session._id, title: question.title, statement: question.statement, options, timeLimitSeconds: 180, points: question.points } });
}));

router.post('/:id/attempt', protect, asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id).select('+correctOption');
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  if (question.type !== 'mcq' || !question.correctOption) return res.status(400).json({ message: 'This problem is not configured as a graded MCQ.' });
  const session = await MCQQuizSession.findOne({ _id: req.body.sessionId, question: question._id, user: req.user._id, completedAt: null });
  if (!session) return res.status(400).json({ message: 'This quiz session is invalid or has already been submitted. Start a new attempt.' });
  const serverElapsed = Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000);
  if (serverElapsed > 185) return res.status(410).json({ message: 'The quiz time expired. Start a new attempt to try again.' });
  const selected = String(req.body.selectedOption || '');
  const exists = !selected || question.options.some((option) => String(option.label) === selected);
  if (!exists) return res.status(400).json({ message: 'Choose one of the available answers before submitting.' });
  const elapsedSeconds = Math.max(0, Math.min(180, serverElapsed));
  session.completedAt = new Date();
  await session.save();
  const isCorrect = selected === String(question.correctOption);
  const wasSolved = await MCQAttempt.exists({ question: question._id, user: req.user._id, isCorrect: true });
  const attempt = await MCQAttempt.create({ question: question._id, user: req.user._id, selectedOption: selected, isCorrect, elapsedSeconds });
  if (isCorrect && !wasSolved) await User.updateOne({ _id: req.user._id }, { $inc: { solvedProblems: 1, points: Math.max(0, Number(question.points) || 0) } });
  const correct = question.options.find((option) => String(option.label) === String(question.correctOption));
  const leaderboardRows = await MCQAttempt.aggregate([
    { $match: { question: question._id } },
    { $group: { _id: '$user', correct: { $max: { $cond: ['$isCorrect', 1, 0] } }, attempts: { $sum: 1 }, bestTime: { $min: { $cond: ['$isCorrect', '$elapsedSeconds', 999999] } } } },
    { $sort: { correct: -1, bestTime: 1, attempts: 1 } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'person' } }, { $unwind: '$person' },
    { $project: { userId: '$_id', username: '$person.username', avatarUrl: '$person.avatarUrl', profileVisibility: '$person.profileVisibility', correct: 1, attempts: 1, bestTime: 1 } },
  ]);
  const solvedRows = leaderboardRows.filter((row) => row.correct > 0);
  const leaderboard = solvedRows.slice(0, 10).map((row, index) => ({ rank: index + 1, username: row.profileVisibility === 'private' ? 'Private learner' : row.username, avatarUrl: row.profileVisibility === 'private' ? '' : row.avatarUrl, correct: row.correct, attempts: row.attempts, bestTime: row.bestTime }));
  const rank = isCorrect ? solvedRows.findIndex((row) => String(row.userId) === String(req.user._id)) + 1 : null;
  res.status(201).json({ result: { attemptId: attempt._id, correct: isCorrect, marks: isCorrect ? question.points : 0, maxMarks: question.points, selectedOption: selected, correctOption: question.correctOption, correctAnswer: correct?.text || '', rank: rank || null, leaderboard, totalParticipants: await MCQAttempt.distinct('user', { question: question._id }).then((users) => users.length) } });
}));

router.get('/:id/approaches', asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id).select('referenceApproach createdBy').populate('createdBy', 'username avatarUrl profileVisibility');
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  const approaches = await QuestionApproach.find({ question: question._id }).populate('author', 'username avatarUrl profileVisibility').sort({ createdAt: -1 }).limit(100).lean();
  const safeApproaches = approaches.map((item) => ({ ...item, author: item.author?.profileVisibility === 'private' ? { username: 'Private learner', avatarUrl: '' } : item.author }));
  res.json({ referenceApproach: question.referenceApproach, referenceAuthor: question.createdBy?.profileVisibility === 'private' ? { username: 'Private learner', avatarUrl: '' } : question.createdBy, approaches: safeApproaches });
}));

router.post('/:id/approaches', protect, asyncHandler(async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (!body || body.length > 12000) return res.status(400).json({ message: 'Write an approach (up to 12,000 characters).' });
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  const approach = await QuestionApproach.create({ question: question._id, author: req.user._id, body });
  await approach.populate('author', 'username avatarUrl profileVisibility');
  const safe = approach.toObject();
  if (safe.author?.profileVisibility === 'private') safe.author = { username: 'Private learner', avatarUrl: '' };
  res.status(201).json({ message: 'Your approach has been shared.', approach: safe });
}));

router.post('/:id/reference-approach', protect, asyncHandler(async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (!body || body.length > 12000) return res.status(400).json({ message: 'Write a reference approach (up to 12,000 characters).' });
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  if (String(question.createdBy) !== String(req.user._id) && req.user.role !== 'admin') return res.status(403).json({ message: 'Only the problem uploader can publish the reference approach.' });
  question.referenceApproach = body;
  await question.save();
  res.json({ message: 'Reference approach saved.', referenceApproach: question.referenceApproach });
}));

router.post('/:id/bookmark', protect, asyncHandler(async (req, res) => {
  // Bookmarks are kept as a small user-owned list in a separate array on the user document.
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  const User = (await import('../models/User.js')).default;
  const user = await User.findById(req.user._id);
  user.bookmarks ||= [];
  const id = question._id.toString();
  const exists = user.bookmarks.some((bookmark) => bookmark.toString() === id);
  user.bookmarks = exists ? user.bookmarks.filter((bookmark) => bookmark.toString() !== id) : [...user.bookmarks, question._id];
  await user.save();
  res.json({ bookmarked: !exists });
}));

export default router;
