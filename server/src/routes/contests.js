import express from 'express';
import { rateLimit } from 'express-rate-limit';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';
import Submission from '../models/Submission.js';
import Notification from '../models/Notification.js';
import { protect } from '../middleware/auth.js';
import { contestUpload, submissionUpload } from '../middleware/upload.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { storeContestAttachment, cleanupContestAttachments } from '../utils/contestAttachments.js';
import { detectUploadedFile } from '../utils/localFiles.js';
import { submissionWindowStatus } from '../utils/deadline.js';

const router = express.Router();

const hostContestLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 6, standardHeaders: true, legacyHeaders: false, message: { message: 'Contest creation limit reached. Please try again later.' } });

function parseJsonField(value, fallback, label) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { throw Object.assign(new Error(`${label} must be valid JSON.`), { status: 400 }); }
}

function truthy(value) {
  return value === true || value === 'true' || value === '1' || value === 1 || value === 'on';
}

function getQuestionAttachmentCounts(value, questions, fileCount) {
  const counts = parseJsonField(value, questions.map(() => 0), 'Question attachment map');
  if (!Array.isArray(counts) || counts.length !== questions.length || counts.some((count) => !Number.isInteger(Number(count)) || Number(count) < 0 || Number(count) > 12)) {
    throw Object.assign(new Error('Question attachment map is invalid.'), { status: 400 });
  }
  if (counts.reduce((sum, count) => sum + Number(count), 0) !== fileCount) {
    throw Object.assign(new Error('Some question attachments could not be matched to their problem. Please reselect the files and try again.'), { status: 400 });
  }
  return counts.map(Number);
}

router.post('/', hostContestLimit, protect, contestUpload, asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin' && req.user.emailVerified === false) return res.status(403).json({ message: 'Verify your email address before hosting a contest.' });
  const { title, description, kind, startAt, durationMinutes, isRated } = req.body || {};
  const questions = parseJsonField(req.body?.questions, [], 'Questions');
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 30) {
    return res.status(400).json({ message: 'A contest must contain between 1 and 30 problems.' });
  }
  const files = req.files?.questionAttachments || [];
  const totalBytes = files.reduce((sum, file) => sum + Number(file.size || 0), 0);
  if (totalBytes > 48 * 1024 * 1024) return res.status(413).json({ message: 'Question attachments exceed the 48 MB total upload limit.' });
  const attachmentCounts = getQuestionAttachmentCounts(req.body?.questionAttachmentCounts, questions, files.length);

  if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 160) {
    return res.status(400).json({ message: 'Contest title must be between 4 and 160 characters.' });
  }
  if (!startAt || !Number.isFinite(Number(durationMinutes)) || Number(durationMinutes) < 1 || Number(durationMinutes) > 1440) {
    return res.status(400).json({ message: 'Choose a valid start time and a duration between 1 and 1,440 minutes.' });
  }
  const startDate = new Date(startAt);
  if (Number.isNaN(startDate.getTime()) || startDate <= new Date()) {
    return res.status(400).json({ message: 'Contest start time must be in the future.' });
  }
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 30) {
    return res.status(400).json({ message: 'A contest must contain between 1 and 30 problems.' });
  }

  const normalized = [];
  for (const [index, raw] of questions.entries()) {
    const q = raw || {};
    const qTitle = String(q.title || '').trim();
    const statement = String(q.statement || '').trim();
    const type = q.type === 'mcq' ? 'mcq' : 'written';
    const points = Number(q.points ?? 100);
    if (!qTitle || qTitle.length > 180 || statement.length > 15000 || (!statement && attachmentCounts[index] === 0) || !Number.isFinite(points) || points < 1 || points > 100000) {
      return res.status(400).json({ message: `Problem ${index + 1} needs a title, valid points, and either written statement text or at least one PDF/image attachment.` });
    }
    const options = type === 'mcq' && Array.isArray(q.options) ? q.options.map((option) => ({ label: String(option?.label || '').trim().toUpperCase(), text: String(option?.text || '').trim() })).filter((option) => /^[A-H]$/.test(option.label) && option.text).slice(0, 8) : [];
    const correctOption = type === 'mcq' ? String(q.correctOption || '').trim().toUpperCase() : '';
    if (type === 'mcq' && (options.length < 2 || new Set(options.map((option) => option.label)).size !== options.length || !options.some((option) => option.label === correctOption))) {
      return res.status(400).json({ message: `MCQ ${index + 1} needs at least two unique options and a matching correct option.` });
    }
    normalized.push({ title: qTitle, statement, type, options, correctOption, topic: String(q.topic || 'General').trim().slice(0, 80) || 'General', difficulty: ['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : 'Medium', points });
  }

  // Inspect file signatures before creating any database records.
  for (const file of files) detectUploadedFile(file);

  const contest = await Contest.create({
    title: title.trim(), description: String(description || '').slice(0, 5000),
    kind: ['contest', 'exam', 'event'].includes(kind) ? kind : 'contest',
    startAt: startDate, durationMinutes: Number(durationMinutes), isRated: truthy(isRated),
    createdBy: req.user._id, status: 'scheduled', resultsStatus: 'not_started',
  });
  const persistedFiles = [];
  try {
    const created = await Question.insertMany(normalized.map((q) => ({ ...q, source: contest.title, sourceContest: contest._id, createdBy: req.user._id })));
    let fileCursor = 0;
    for (let questionIndex = 0; questionIndex < created.length; questionIndex += 1) {
      const question = created[questionIndex];
      const count = attachmentCounts[questionIndex];
      for (let fileIndex = 0; fileIndex < count; fileIndex += 1) {
        const file = files[fileCursor++];
        const record = await storeContestAttachment(file, 'contest-questions', question._id, fileIndex);
        persistedFiles.push(record);
        question.attachments.push(record);
      }
      if (count) await question.save();
    }
    contest.questions = created.map((question) => question._id);
    contest.maxMarks = created.reduce((sum, question) => sum + Number(question.points || 0), 0);
    await contest.save();
  } catch (error) {
    await cleanupContestAttachments(persistedFiles);
    await Promise.all([Question.deleteMany({ sourceContest: contest._id }), Contest.deleteOne({ _id: contest._id })]);
    throw error;
  }
  await contest.populate('createdBy', 'name username avatarUrl');
  res.status(201).json({ message: 'Your contest and question attachments have been published to the community.', contest });
}));
router.get('/', asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.kind && ['contest', 'exam', 'event'].includes(req.query.kind)) filter.kind = req.query.kind;
  if (req.query.status && ['scheduled', 'live', 'ended'].includes(req.query.status)) filter.status = req.query.status;
  const contests = await Contest.find(filter).populate('createdBy', 'name username avatarUrl').sort({ startAt: -1 }).limit(100).lean();
  res.json({ contests: contests.map(({ participants = [], ...contest }) => ({ ...contest, participantCount: participants.length })) });
}));

// Public, SEO-safe contest details. Never exposes participant lists, questions or submissions.
router.get('/public/:id', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id).populate('createdBy', 'name username avatarUrl');
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  res.json({ contest: {
    _id: contest._id, title: contest.title, description: contest.description, kind: contest.kind,
    startAt: contest.startAt, durationMinutes: contest.durationMinutes, status: contest.status,
    rules: contest.rules, isRated: contest.isRated, resultsStatus: contest.resultsStatus,
    participantCount: contest.participants.length, questionCount: contest.questions.length,
    maxMarks: contest.maxMarks, createdBy: contest.createdBy,
  } });
}));

router.get('/:id/my-submission', protect, asyncHandler(async (req, res) => {
  const submission = await Submission.findOne({ contest: req.params.id, participant: req.user._id }).populate('answers.question', 'title points');
  const contest = await Contest.findById(req.params.id).select('resultsStatus participants');
  if (submission && contest?.resultsStatus !== 'published') {
    const safe = submission.toObject();
    safe.totalMarks = null; safe.rank = null; safe.leaderboardPoints = null; safe.overallFeedback = '';
    safe.answers = safe.answers.map((answer) => ({ ...answer, marksAwarded: null, feedback: '' }));
    return res.json({ submission: safe, resultsVisible: false, isRegistered: Boolean(contest?.participants.some((id) => id.toString() === req.user._id.toString())) });
  }
  res.json({ submission, resultsVisible: contest?.resultsStatus === 'published', isRegistered: Boolean(contest?.participants.some((id) => id.toString() === req.user._id.toString())) });
}));

router.get('/:id', protect, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id)
    .populate('questions')
    .populate('createdBy', 'name username avatarUrl');
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  const safeContest = contest.toObject({ virtuals: true });
  safeContest.participantCount = contest.participants.length;
  delete safeContest.participants;
  const hasStarted = Date.now() >= new Date(contest.startAt).getTime();
  const isParticipant = contest.participants.some((id) => id.toString() === req.user._id.toString());
  const hasEnded = Date.now() >= new Date(contest.startAt).getTime() + contest.durationMinutes * 60_000;
  const isHost = String(contest.createdBy?._id || contest.createdBy) === String(req.user._id);
  const isAdmin = req.user.role === 'admin';
  const canViewQuestions = isHost || isAdmin || hasEnded || (hasStarted && isParticipant);
  safeContest.questionCount = contest.questions.length;
  safeContest.questionsLocked = !canViewQuestions;
  safeContest.questions = canViewQuestions ? contest.questions.map((q) => {
    let options = q.options || [];
    if (q.type === 'mcq') {
      options = [...options];
      for (let index = options.length - 1; index > 0; index -= 1) { const swap = Math.floor(Math.random() * (index + 1)); [options[index], options[swap]] = [options[swap], options[index]]; }
      options = options.map((option, index) => ({ key: String(option.label), label: String.fromCharCode(65 + index), text: option.text }));
    }
    return { _id: q._id, title: q.title, statement: q.statement, type: q.type, options, topic: q.topic, difficulty: q.difficulty, points: q.points, attachments: (q.attachments || []).map((file) => ({ url: file.url, name: file.name, format: file.format, mimeType: file.mimeType, bytes: file.bytes })) };
  }) : [];
  res.json({ contest: safeContest });
}));

router.post('/:id/join', protect, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (contest.status !== 'scheduled' || new Date(contest.startAt) <= new Date()) return res.status(400).json({ message: 'Registration is closed for this event.' });
  if (!contest.participants.some((id) => id.toString() === req.user._id.toString())) {
    contest.participants.push(req.user._id);
    await contest.save();
    await Notification.create({ recipient: req.user._id, title: `Registered for ${contest.title}`, message: 'Your registration is confirmed.', type: 'contest', href: `/contests/${contest._id}` });
  }
  res.json({ message: 'Registration confirmed.', contestId: contest._id });
}));

router.post('/:id/submit', protect, submissionUpload, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  const windowStatus = submissionWindowStatus({ startAt: contest.startAt, durationMinutes: contest.durationMinutes });
  if (windowStatus === 'not_started') return res.status(400).json({ message: 'This assessment has not started yet.' });
  if (windowStatus === 'closed' || contest.status === 'ended') return res.status(400).json({ message: 'The submission deadline has passed. Answers are no longer accepted.' });
  if (windowStatus === 'invalid') return res.status(400).json({ message: 'This assessment has an invalid schedule.' });
  if (!contest.participants.some((id) => id.toString() === req.user._id.toString())) return res.status(403).json({ message: 'Register for this event before submitting answers.' });
  let answers;
  try { answers = JSON.parse(req.body.answers || '[]'); } catch { return res.status(400).json({ message: 'Answers must be valid JSON.' }); }
  if (!Array.isArray(answers)) return res.status(400).json({ message: 'Answers must be a list.' });
  const allowedQuestions = new Set(contest.questions.map((id) => id.toString()));
  const normalizedAnswers = answers.filter((answer) => allowedQuestions.has(String(answer.questionId))).map((answer) => ({
    question: answer.questionId,
    text: String(answer.text || '').slice(0, 20000),
    selectedOption: String(answer.selectedOption || '').slice(0, 200),
  }));
  const files = req.files || [];
  const totalBytes = files.reduce((sum, file) => sum + Number(file.size || 0), 0);
  if (totalBytes > 48 * 1024 * 1024) return res.status(413).json({ message: 'Submission attachments exceed the 48 MB total upload limit.' });
  const answered = normalizedAnswers.some((answer) => answer.text.trim() || answer.selectedOption);
  if (!answered && files.length === 0) return res.status(400).json({ message: 'Write an answer or attach a photo/PDF before submitting.' });

  let attachmentMap = [];
  try { attachmentMap = parseJsonField(req.body.attachmentMap, [], 'Attachment map'); } catch (error) { return res.status(400).json({ message: error.message }); }
  if (!Array.isArray(attachmentMap)) return res.status(400).json({ message: 'Attachment map must be a list.' });
  const fileToQuestion = new Map();
  for (const entry of attachmentMap) {
    const fileIndex = Number(entry?.fileIndex);
    const questionId = String(entry?.questionId || '');
    if (!Number.isInteger(fileIndex) || fileIndex < 0 || fileIndex >= files.length || !allowedQuestions.has(questionId) || fileToQuestion.has(fileIndex)) {
      return res.status(400).json({ message: 'An uploaded file is linked to an invalid problem.' });
    }
    fileToQuestion.set(fileIndex, questionId);
  }
  for (const file of files) detectUploadedFile(file);

  const existing = await Submission.findOne({ contest: contest._id, participant: req.user._id });
  const submission = existing || new Submission({ contest: contest._id, participant: req.user._id });
  const storedAttachments = [];
  try {
    for (let index = 0; index < files.length; index += 1) {
      const record = await storeContestAttachment(files[index], 'submissions', submission._id, index);
      const questionId = fileToQuestion.get(index);
      storedAttachments.push({ ...record, question: questionId || null });
    }
    const finalWindowStatus = submissionWindowStatus({ startAt: contest.startAt, durationMinutes: contest.durationMinutes });
    if (finalWindowStatus !== 'open' || contest.status === 'ended') {
      await cleanupContestAttachments(storedAttachments);
      return res.status(400).json({ message: 'The deadline passed while your files were uploading. Your submission was not accepted.' });
    }
    const oldAttachments = files.length ? (submission.attachments || []).map((file) => file.toObject?.() || file) : [];
    submission.answers = normalizedAnswers;
    submission.status = 'submitted';
    submission.submittedAt = new Date();
    submission.maxMarks = contest.maxMarks;
    if (files.length) submission.attachments = storedAttachments;
    await submission.save();
    if (files.length) await cleanupContestAttachments(oldAttachments);
  } catch (error) {
    await cleanupContestAttachments(storedAttachments);
    throw error;
  }
  await Notification.create({ recipient: req.user._id, title: 'Submission received', message: `Your answers for ${contest.title} have been received.`, type: 'submission', href: '/submissions' });
  res.status(201).json({ message: 'Your written answers and attachments have been received.', submissionId: submission._id, submittedAt: submission.submittedAt });
}));
router.get('/:id/standings', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (contest.resultsStatus !== 'published') return res.status(403).json({ message: 'The results leaderboard will appear after the results are published.' });
  const submissions = await Submission.find({ contest: contest._id }).populate('participant', 'name username avatarUrl profileVisibility').sort({ totalMarks: -1, submittedAt: 1 });
  res.json({ standings: submissions.map((s, index) => ({ rank: s.rank || index + 1, username: s.participant?.profileVisibility === 'private' ? 'private_learner' : s.participant?.username, name: s.participant?.profileVisibility === 'private' ? 'Private learner' : s.participant?.name, avatarUrl: s.participant?.profileVisibility === 'private' ? '' : s.participant?.avatarUrl, totalMarks: s.totalMarks, maxMarks: s.maxMarks, points: s.leaderboardPoints })) });
}));

export default router;
