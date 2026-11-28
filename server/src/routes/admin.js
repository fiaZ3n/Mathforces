import express from 'express';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';
import Submission from '../models/Submission.js';
import Contribution from '../models/Contribution.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { protect, requireAdmin } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { publishContribution } from '../utils/contestLifecycle.js';
import { contestPoints, recalculateLeaderboard } from '../utils/leaderboard.js';

const router = express.Router();
router.use(protect, requireAdmin);

router.get('/overview', asyncHandler(async (_req, res) => {
  const [users, contests, pendingContributions, pendingGrading, submissions] = await Promise.all([
    User.countDocuments({ role: 'user' }), Contest.countDocuments(), Contribution.countDocuments({ status: 'pending' }),
    Submission.countDocuments({ status: 'submitted' }), Submission.countDocuments(),
  ]);
  res.json({ overview: { users, contests, pendingContributions, pendingGrading, submissions } });
}));

router.post('/contests', asyncHandler(async (req, res) => {
  const { title, description, kind, startAt, durationMinutes, rules, isRated, questions = [] } = req.body;
  if (!title?.trim() || !startAt || !Number.isFinite(Number(durationMinutes)) || Number(durationMinutes) < 1) {
    return res.status(400).json({ message: 'Title, start date/time, and a positive duration are required.' });
  }
  if (!Array.isArray(questions) || questions.length === 0) return res.status(400).json({ message: 'Add at least one question to the event.' });
  for (const [index, question] of questions.entries()) {
    if (!question.title?.trim() || !question.statement?.trim()) {
      return res.status(400).json({ message: `Question ${index + 1} needs a title and statement.` });
    }
    if (question.type === 'mcq' && (!Array.isArray(question.options) || question.options.filter((option) => option?.label?.trim() && option?.text?.trim()).length < 2)) {
      return res.status(400).json({ message: `MCQ ${index + 1} needs at least two complete options.` });
    }
  }
  const startDate = new Date(startAt);
  if (Number.isNaN(startDate.getTime())) return res.status(400).json({ message: 'The start date/time is invalid.' });
  const contest = await Contest.create({
    title: title.trim(), description: description || '', kind: ['contest', 'exam', 'event'].includes(kind) ? kind : 'contest',
    startAt: startDate, durationMinutes: Number(durationMinutes), rules: Array.isArray(rules) ? rules : [], isRated: Boolean(isRated),
    createdBy: req.user._id, status: startDate <= new Date() ? 'live' : 'scheduled', resultsStatus: 'not_started',
  });
  const createdQuestions = [];
  for (const q of questions) {
    const question = await Question.create({
      title: q.title.trim(), statement: q.statement.trim(), type: q.type === 'mcq' ? 'mcq' : 'written',
      options: Array.isArray(q.options) ? q.options : [], topic: q.topic || 'General', difficulty: q.difficulty || 'Medium',
      points: Math.max(0, Number(q.points) || 10), source: contest.title, sourceContest: contest._id, createdBy: req.user._id,
    });
    createdQuestions.push(question._id);
  }
  contest.questions = createdQuestions;
  contest.maxMarks = await Question.aggregate([{ $match: { _id: { $in: createdQuestions } } }, { $group: { _id: null, total: { $sum: '$points' } } }]).then((r) => r[0]?.total || 0);
  await contest.save();
  res.status(201).json({ contest });
}));

router.patch('/contests/:id', asyncHandler(async (req, res) => {
  const allowed = ['title', 'description', 'startAt', 'durationMinutes', 'rules', 'isRated'];
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Event not found.' });
  if (contest.status !== 'scheduled') return res.status(400).json({ message: 'Only scheduled events can be edited.' });
  for (const field of allowed) if (req.body[field] !== undefined) contest[field] = req.body[field];
  await contest.save();
  res.json({ contest });
}));

router.get('/contests/:id/submissions', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id).populate('questions', 'title points');
  if (!contest) return res.status(404).json({ message: 'Event not found.' });
  const submissions = await Submission.find({ contest: contest._id }).populate('participant', 'name username email avatarUrl').populate('answers.question', 'title points').sort({ submittedAt: 1 });
  res.json({ contest, submissions });
}));

router.patch('/submissions/:id/grade', asyncHandler(async (req, res) => {
  const submission = await Submission.findById(req.params.id).populate('contest');
  if (!submission) return res.status(404).json({ message: 'Submission not found.' });
  if (submission.contest.status !== 'ended') return res.status(400).json({ message: 'Submissions can be graded after the event has ended.' });
  if (submission.contest.resultsStatus === 'published') return res.status(400).json({ message: 'Published results are locked. Reopen the results workflow before changing marks.' });
  const marksByQuestion = req.body.marksByQuestion || {};
  const questionIds = submission.answers.map((a) => a.question.toString());
  const questions = await Question.find({ _id: { $in: questionIds } }).select('_id points');
  const maxById = new Map(questions.map((q) => [q._id.toString(), q.points]));
  let total = 0;
  for (const answer of submission.answers) {
    const id = answer.question.toString();
    if (marksByQuestion[id] !== undefined) answer.marksAwarded = Math.max(0, Math.min(Number(marksByQuestion[id]) || 0, maxById.get(id) || 0));
    answer.feedback = String(req.body.feedbackByQuestion?.[id] || '').slice(0, 3000);
    total += answer.marksAwarded;
  }
  submission.totalMarks = total;
  submission.maxMarks = submission.contest.maxMarks;
  submission.overallFeedback = String(req.body.overallFeedback || '').slice(0, 5000);
  submission.status = 'graded';
  submission.gradedBy = req.user._id;
  submission.gradedAt = new Date();
  await submission.save();
  await Notification.create({ recipient: submission.participant, title: 'Your assessment has been graded', message: `Marks for ${submission.contest.title} have been reviewed. They will be visible when results are published.`, type: 'submission', href: `/submissions` });
  res.json({ submission });
}));

router.post('/contests/:id/publish-results', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Event not found.' });
  if (contest.status !== 'ended') return res.status(400).json({ message: 'Results can only be published after the event ends.' });
  if (contest.resultsStatus === 'published') return res.status(400).json({ message: 'Results have already been published.' });
  const submissions = await Submission.find({ contest: contest._id }).sort({ totalMarks: -1, submittedAt: 1 });
  const ungradedCount = submissions.filter((submission) => submission.status !== 'graded').length;
  if (ungradedCount > 0) return res.status(400).json({ message: `Grade all submissions before publishing results. ${ungradedCount} remain ungraded.` });
  let rank = 0;
  let previousMarks = null;
  for (let i = 0; i < submissions.length; i += 1) {
    const submission = submissions[i];
    if (previousMarks === null || submission.totalMarks < previousMarks) rank = i + 1;
    submission.rank = rank;
    submission.leaderboardPoints = contest.isRated ? contestPoints({ score: submission.totalMarks, maxMarks: contest.maxMarks, rank }) : 0;
    previousMarks = submission.totalMarks;
    await submission.save();
  }
  contest.resultsStatus = 'published';
  contest.resultsPublishedAt = new Date();
  await contest.save();
  await recalculateLeaderboard();
  await Notification.insertMany(contest.participants.map((recipient) => ({ recipient, title: 'Results published', message: `Results for ${contest.title} are now available.`, type: 'submission', href: `/contests/${contest._id}` })));
  res.json({ message: 'Results published and leaderboard recalculated.', publishedCount: submissions.length });
}));

router.get('/contributions', asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : { status: 'pending' };
  const contributions = await Contribution.find(filter).populate('contributor', 'name username avatarUrl').sort({ createdAt: 1 }).limit(200);
  res.json({ contributions });
}));

router.patch('/contributions/:id/review', asyncHandler(async (req, res) => {
  const { action, note } = req.body;
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Choose approve or reject.' });
  const contribution = await Contribution.findById(req.params.id);
  if (!contribution) return res.status(404).json({ message: 'Contribution not found.' });
  if (contribution.status !== 'pending') return res.status(400).json({ message: 'This contribution has already been reviewed or published.' });
  contribution.reviewedBy = req.user._id;
  contribution.reviewedAt = new Date();
  contribution.reviewNote = String(note || '').slice(0, 2000);
  if (action === 'reject') {
    contribution.status = 'rejected';
    contribution.pointsAwarded = 0;
    await contribution.save();
  } else {
    await publishContribution(contribution);
    await recalculateLeaderboard();
  }
  await Notification.create({ recipient: contribution.contributor, title: action === 'approve' ? 'Contribution approved' : 'Contribution rejected', message: action === 'approve' ? `“${contribution.title}” is now published.` : `“${contribution.title}” was not approved.${note ? ` Note: ${note}` : ''}`, type: 'contribution', href: '/contributions' });
  res.json({ contribution });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const users = await User.find({ role: 'user' }).select('name username email institution points profileVisibility createdAt').sort({ createdAt: -1 }).limit(200);
  res.json({ users });
}));

export default router;
