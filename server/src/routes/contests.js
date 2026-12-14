import express from 'express';
import { rateLimit } from 'express-rate-limit';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';
import Submission from '../models/Submission.js';
import Notification from '../models/Notification.js';
import { protect } from '../middleware/auth.js';
import { contestUpload, submissionUpload, solutionUpload } from '../middleware/upload.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { storeContestAttachment, cleanupContestAttachments } from '../utils/contestAttachments.js';
import { detectUploadedFile } from '../utils/localFiles.js';
import { submissionWindowStatus } from '../utils/deadline.js';
import { recalculateLeaderboard, contestPoints } from '../utils/leaderboard.js';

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


function isContestManager(user, contest) {
  return user?.role === 'admin' || user?.permissions?.includes('submissions.grade') || user?.permissions?.includes('contests.manage') || String(contest?.createdBy?._id || contest?.createdBy || '') === String(user?._id || '');
}

async function syncContestState(contest) {
  if (!contest || contest.status === 'cancelled' || contest.status === 'ended') return contest;
  const now = Date.now();
  const startsAt = new Date(contest.startAt).getTime();
  const endsAt = startsAt + Number(contest.durationMinutes) * 60_000;
  if (endsAt <= now) {
    contest.status = 'ended';
    if (contest.resultsStatus === 'not_started') contest.resultsStatus = 'in_review';
    await contest.save();
  } else if (startsAt <= now && contest.status === 'scheduled') {
    contest.status = 'live';
    await contest.save();
  }
  return contest;
}

async function requireEndedContest(contest) {
  if (contest.status === 'cancelled') return false;
  const endsAt = new Date(new Date(contest.startAt).getTime() + Number(contest.durationMinutes) * 60_000);
  if (endsAt > new Date()) return false;
  if (contest.status !== 'ended') {
    contest.status = 'ended';
    if (contest.resultsStatus === 'not_started') contest.resultsStatus = 'in_review';
    await contest.save();
  }
  return true;
}

async function publishContestResults(contest) {
  if (contest.status !== 'ended') throw Object.assign(new Error('Results can only be published after the event ends.'), { status: 400 });
  if (contest.resultsStatus === 'published') throw Object.assign(new Error('Results have already been published.'), { status: 400 });
  const submissions = await Submission.find({ contest: contest._id }).sort({ totalMarks: -1, submittedAt: 1 });
  const ungradedCount = submissions.filter((submission) => submission.status !== 'graded').length;
  if (ungradedCount > 0) throw Object.assign(new Error(`Grade all submissions before publishing results. ${ungradedCount} remain ungraded.`), { status: 400 });
  let rank = 0;
  let previousMarks = null;
  for (let index = 0; index < submissions.length; index += 1) {
    const submission = submissions[index];
    if (previousMarks === null || submission.totalMarks < previousMarks) rank = index + 1;
    submission.rank = rank;
    submission.leaderboardPoints = contest.isRated ? contestPoints({ score: submission.totalMarks, maxMarks: contest.maxMarks, rank }) : 0;
    previousMarks = submission.totalMarks;
    await submission.save();
  }
  contest.resultsStatus = 'published';
  contest.resultsPublishedAt = new Date();
  await contest.save();
  await recalculateLeaderboard();
  if (contest.participants?.length) {
    await Notification.insertMany(contest.participants.map((recipient) => ({ recipient, title: 'Results published', message: `Results for ${contest.title} are now available.`, type: 'submission', href: `/app/contests/${contest._id}` })));
  }
  return submissions.length;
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
  if (req.query.status && ['scheduled', 'live', 'ended', 'cancelled'].includes(req.query.status)) filter.status = req.query.status;
  const contests = await Contest.find(filter).populate('createdBy', 'name username avatarUrl').sort({ startAt: -1 }).limit(100).lean();
  res.json({ contests: contests.map(({ participants = [], ...contest }) => ({ ...contest, participantCount: participants.length })) });
}));

router.get('/archive', asyncHandler(async (_req, res) => {
  // Promote any contest whose scheduled end time has passed. This keeps the
  // archive complete even if the periodic lifecycle worker runs late.
  const candidates = await Contest.find({ status: { $in: ['scheduled', 'live'] } }).select('_id startAt durationMinutes resultsStatus').lean();
  const endedIds = candidates
    .filter((item) => new Date(item.startAt).getTime() + Number(item.durationMinutes) * 60_000 <= Date.now())
    .map((item) => item._id);
  if (endedIds.length) {
    await Contest.updateMany(
      { _id: { $in: endedIds }, status: { $in: ['scheduled', 'live'] } },
      [{ $set: { status: 'ended', resultsStatus: { $cond: [{ $eq: ['$resultsStatus', 'not_started'] }, 'in_review', '$resultsStatus'] } } }],
    );
  }
  const contests = await Contest.find({ status: 'ended' }).populate('createdBy', 'name username avatarUrl').sort({ startAt: -1 }).limit(200).lean();
  if (!contests.length) return res.json({ contests: [] });
  const ids = contests.map((contest) => contest._id);
  const counts = await Submission.aggregate([
    { $match: { contest: { $in: ids } } },
    { $group: { _id: '$contest', submissions: { $sum: 1 }, graded: { $sum: { $cond: [{ $eq: ['$status', 'graded'] }, 1, 0] } }, topMarks: { $max: '$totalMarks' } } },
  ]);
  const countById = new Map(counts.map((item) => [String(item._id), item]));
  res.json({ contests: contests.map((contest) => {
    const summary = countById.get(String(contest._id)) || {};
    const { participants = [], officialSolutionAttachments, officialSolutionText, solutionPublishedBy, ...publicContest } = contest;
    return { ...publicContest, participantCount: participants.length, submissionCount: summary.submissions || 0, gradedCount: summary.graded || 0, hasOfficialSolution: Boolean(contest.solutionPublishedAt) };
  }) });
}));

// Public, SEO-safe contest details. Never exposes participant lists, questions or submissions.
router.get('/public/:id', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id).populate('createdBy', 'name username avatarUrl');
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  await syncContestState(contest);
  res.json({ contest: {
    _id: contest._id, title: contest.title, description: contest.description, kind: contest.kind,
    startAt: contest.startAt, durationMinutes: contest.durationMinutes, status: contest.status,
    rules: contest.rules, isRated: contest.isRated, resultsStatus: contest.resultsStatus,
    participantCount: contest.participants.length, questionCount: contest.questions.length,
    maxMarks: contest.maxMarks, createdBy: contest.createdBy,
    officialSolution: contest.status === 'ended' && contest.solutionPublishedAt ? { text: contest.officialSolutionText || '', publishedAt: contest.solutionPublishedAt, attachments: (contest.officialSolutionAttachments || []).map((file, index) => ({ url: file.url, name: file.name, format: file.format, mimeType: file.mimeType, bytes: file.bytes, index })) } : null,
  } });
}));


router.get('/:id/review', protect, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id).populate('questions', 'title points type').populate('createdBy', 'name username');
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (!isContestManager(req.user, contest)) return res.status(403).json({ message: 'Only this contest host or an administrator can review submissions.' });
  if (!(await requireEndedContest(contest))) return res.status(400).json({ message: 'Submissions become available for review after the contest ends.' });
  const submissions = await Submission.find({ contest: contest._id })
    .populate('participant', 'name username email avatarUrl')
    .populate('answers.question', 'title points')
    .populate('attachments.question', 'title points')
    .sort({ submittedAt: 1 });
  res.json({ contest, submissions });
}));

router.patch('/:id/review/:submissionId', protect, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (!isContestManager(req.user, contest)) return res.status(403).json({ message: 'Only this contest host or an administrator can grade submissions.' });
  if (!(await requireEndedContest(contest))) return res.status(400).json({ message: 'Submissions can only be graded after the contest ends.' });
  if (contest.resultsStatus === 'published') return res.status(400).json({ message: 'Published results are locked.' });
  const submission = await Submission.findOne({ _id: req.params.submissionId, contest: contest._id });
  if (!submission) return res.status(404).json({ message: 'Submission not found for this contest.' });
  const marksByQuestion = req.body?.marksByQuestion || {};
  const feedbackByQuestion = req.body?.feedbackByQuestion || {};
  const questions = await Question.find({ _id: { $in: contest.questions } }).select('_id points');
  const questionById = new Map(questions.map((question) => [String(question._id), question]));
  const answerByQuestion = new Map((submission.answers || []).map((answer) => [String(answer.question), answer]));
  let total = 0;
  for (const questionId of contest.questions) {
    const key = String(questionId);
    const question = questionById.get(key);
    if (!question) continue;
    let answer = answerByQuestion.get(key);
    if (!answer) {
      submission.answers.push({ question: question._id, text: '', selectedOption: '', marksAwarded: 0, feedback: '' });
      answer = submission.answers[submission.answers.length - 1];
    }
    if (Object.prototype.hasOwnProperty.call(marksByQuestion, key)) {
      const mark = Number(marksByQuestion[key]);
      if (!Number.isFinite(mark) || mark < 0 || mark > Number(question.points || 0)) return res.status(400).json({ message: `Marks for a problem must be between 0 and ${question.points}.` });
      answer.marksAwarded = mark;
    }
    answer.feedback = String(feedbackByQuestion[key] || '').slice(0, 3000);
    total += Number(answer.marksAwarded || 0);
  }
  submission.totalMarks = total;
  submission.maxMarks = contest.maxMarks;
  submission.overallFeedback = String(req.body?.overallFeedback || '').slice(0, 5000);
  submission.status = 'graded';
  submission.gradedBy = req.user._id;
  submission.gradedAt = new Date();
  await submission.save();
  await Notification.create({ recipient: submission.participant, title: 'Your assessment has been graded', message: `Your answers for ${contest.title} have been reviewed. Marks will be visible when results are published.`, type: 'submission', href: '/app/submissions' });
  res.json({ message: 'Grade saved.', totalMarks: submission.totalMarks, maxMarks: submission.maxMarks, status: submission.status });
}));

router.post('/:id/review/publish-results', protect, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (!isContestManager(req.user, contest)) return res.status(403).json({ message: 'Only this contest host or an administrator can publish results.' });
  if (!(await requireEndedContest(contest))) return res.status(400).json({ message: 'Results can only be published after the contest ends.' });
  const publishedCount = await publishContestResults(contest);
  res.json({ message: 'Results published and rankings calculated.', publishedCount });
}));

router.put('/:id/solution', protect, solutionUpload, asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  if (!isContestManager(req.user, contest)) return res.status(403).json({ message: 'Only this contest host or an administrator can publish the official solution.' });
  if (!(await requireEndedContest(contest))) return res.status(400).json({ message: 'The official solution can be published after the contest ends.' });
  const files = req.files?.solutionAttachments || [];
  const totalBytes = files.reduce((sum, file) => sum + Number(file.size || 0), 0);
  if (totalBytes > 48 * 1024 * 1024) return res.status(413).json({ message: 'Solution attachments exceed the 48 MB total upload limit.' });
  for (const file of files) detectUploadedFile(file);
  const text = String(req.body?.text || '').trim().slice(0, 25000);
  const previousFiles = (contest.officialSolutionAttachments || []).map((file) => file.toObject?.() || file);
  if (!text && !files.length && !previousFiles.length) return res.status(400).json({ message: 'Add a written solution or attach at least one PDF/image.' });
  if (previousFiles.length + files.length > 12) return res.status(413).json({ message: 'An official solution can contain at most 12 attachments. Remove older files before adding more.' });
  const nextFiles = [];
  try {
    for (let index = 0; index < files.length; index += 1) {
      nextFiles.push(await storeContestAttachment(files[index], 'contest-solutions', contest._id, previousFiles.length + index));
    }
    contest.officialSolutionText = text;
    // Updating the written explanation must not silently discard previously published files.
    contest.officialSolutionAttachments = [...previousFiles, ...nextFiles];
    contest.solutionPublishedAt = new Date();
    contest.solutionPublishedBy = req.user._id;
    await contest.save();
  } catch (error) {
    await cleanupContestAttachments(nextFiles);
    throw error;
  }
  res.json({ message: 'Official solution published.', solutionPublishedAt: contest.solutionPublishedAt });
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
  await syncContestState(contest);
  const safeContest = contest.toObject({ virtuals: true });
  delete safeContest.officialSolutionText;
  delete safeContest.officialSolutionAttachments;
  delete safeContest.solutionPublishedAt;
  delete safeContest.solutionPublishedBy;
  safeContest.participantCount = contest.participants.length;
  delete safeContest.participants;
  const hasStarted = Date.now() >= new Date(contest.startAt).getTime();
  const isParticipant = contest.participants.some((id) => id.toString() === req.user._id.toString());
  const hasEnded = Date.now() >= new Date(contest.startAt).getTime() + contest.durationMinutes * 60_000;
  const isHost = String(contest.createdBy?._id || contest.createdBy) === String(req.user._id);
  const isAdmin = req.user.role === 'admin';
  const canReview = isHost || isAdmin || req.user.permissions?.includes('submissions.grade') || req.user.permissions?.includes('contests.manage');
  const canViewQuestions = canReview || hasEnded || (hasStarted && isParticipant);
  safeContest.questionCount = contest.questions.length;
  safeContest.isHost = isHost;
  safeContest.isRegistered = isParticipant;
  safeContest.canReview = Boolean(canReview);
  safeContest.canSubmit = Boolean(!isHost && isParticipant && hasStarted && !hasEnded && contest.status !== 'cancelled');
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
  await syncContestState(contest);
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
  await syncContestState(contest);
  if (contest.status === 'cancelled') return res.status(400).json({ message: 'This contest was cancelled. Submissions are closed.' });
  const windowStatus = submissionWindowStatus({ startAt: contest.startAt, durationMinutes: contest.durationMinutes });
  if (windowStatus === 'not_started') return res.status(400).json({ message: 'This assessment has not started yet.' });
  if (windowStatus === 'closed' || contest.status === 'ended') return res.status(400).json({ message: 'The submission deadline has passed. Answers are no longer accepted.' });
  if (windowStatus === 'invalid') return res.status(400).json({ message: 'This assessment has an invalid schedule.' });
  if (!contest.participants.some((id) => id.toString() === req.user._id.toString())) return res.status(403).json({ message: 'Register for this event before submitting answers.' });
  let answers;
  try { answers = JSON.parse(req.body.answers || '[]'); } catch { return res.status(400).json({ message: 'Answers must be valid JSON.' }); }
  if (!Array.isArray(answers)) return res.status(400).json({ message: 'Answers must be a list.' });
  const allowedQuestions = new Set(contest.questions.map((questionId) => questionId.toString()));
  const answerMap = new Map(answers.filter((answer) => allowedQuestions.has(String(answer.questionId))).map((answer) => [String(answer.questionId), answer]));
  // Keep an answer row for every contest problem, including file-only answers.
  // This gives graders a stable per-question row even when the participant writes no text.
  const normalizedAnswers = contest.questions.map((questionId) => {
    const answer = answerMap.get(String(questionId)) || {};
    return { question: questionId, text: String(answer.text || '').slice(0, 20000), selectedOption: String(answer.selectedOption || '').slice(0, 200) };
  });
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
  if (fileToQuestion.size !== files.length) return res.status(400).json({ message: 'Select a problem for every uploaded file, then try submitting again.' });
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
    const oldAttachments = (submission.attachments || []).map((file) => file.toObject?.() || file);
    submission.answers = normalizedAnswers;
    submission.attachments = storedAttachments;
    submission.status = 'submitted';
    submission.submittedAt = new Date();
    submission.maxMarks = contest.maxMarks;
    submission.totalMarks = 0;
    submission.overallFeedback = '';
    submission.gradedBy = null;
    submission.gradedAt = null;
    submission.rank = null;
    submission.leaderboardPoints = 0;
    await submission.save();
    await cleanupContestAttachments(oldAttachments);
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
