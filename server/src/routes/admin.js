import express from 'express';
import Contest from '../models/Contest.js';
import Question from '../models/Question.js';
import Submission from '../models/Submission.js';
import Contribution from '../models/Contribution.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import Tag from '../models/Tag.js';
import TagRequest from '../models/TagRequest.js';
import AuditLog from '../models/AuditLog.js';
import { protect, requireAdmin } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { publishContribution } from '../utils/contestLifecycle.js';
import { contestPoints, recalculateLeaderboard } from '../utils/leaderboard.js';
import { cleanupContestAttachments } from '../utils/contestAttachments.js';

const router = express.Router();
router.use(protect, requireAdmin);
const audit = (req, action, targetType, targetId, summary, metadata = {}) => AuditLog.create({ actor: req.user._id, actorUsername: req.user.username, action, targetType, targetId: String(targetId || ''), summary, metadata, ip: req.ip || '' });

router.get('/overview', asyncHandler(async (_req, res) => {
  const [users, contests, pendingContributions, pendingGrading, submissions] = await Promise.all([
    User.countDocuments({ accountStatus: { $ne: 'deleted' } }), Contest.countDocuments(), Contribution.countDocuments({ status: 'pending' }),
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
    if (question.type === 'mcq' && (!Array.isArray(question.options) || question.options.filter((option) => option?.label?.trim() && option?.text?.trim()).length < 2 || !question.options.some(option => String(option?.label || '').toUpperCase() === String(question.correctOption || '').toUpperCase()))) {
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
      options: Array.isArray(q.options) ? q.options : [], correctOption: q.type === 'mcq' ? String(q.correctOption || '').toUpperCase() : '', topic: q.topic || 'General', difficulty: q.difficulty || 'Medium',
      points: Math.max(0, Number(q.points) || 10), source: contest.title, sourceContest: contest._id, createdBy: req.user._id,
    });
    createdQuestions.push(question._id);
  }
  contest.questions = createdQuestions;
  contest.maxMarks = await Question.aggregate([{ $match: { _id: { $in: createdQuestions } } }, { $group: { _id: null, total: { $sum: '$points' } } }]).then((r) => r[0]?.total || 0);
  await contest.save();
  await audit(req, 'contest.create', 'contest', contest._id, `Created ${contest.kind}: ${contest.title}`);
  res.status(201).json({ contest });
}));


router.post('/contests/:id/cancel', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  const endsAt = new Date(new Date(contest.startAt).getTime() + Number(contest.durationMinutes) * 60_000);
  if (endsAt <= new Date() && contest.status !== 'ended') {
    contest.status = 'ended';
    if (contest.resultsStatus === 'not_started') contest.resultsStatus = 'in_review';
    await contest.save();
  }
  if (contest.status === 'ended' || contest.resultsStatus === 'published') return res.status(400).json({ message: 'An ended or results-published contest cannot be cancelled.' });
  if (contest.status === 'cancelled') return res.status(400).json({ message: 'This contest is already cancelled.' });
  contest.status = 'cancelled';
  contest.cancelledAt = new Date();
  contest.cancelledBy = req.user._id;
  contest.cancellationReason = String(req.body?.reason || '').trim().slice(0, 500);
  await contest.save();
  await audit(req, 'contest.cancel', 'contest', contest._id, `Cancelled contest: ${contest.title}`, { reason: contest.cancellationReason });
  if (contest.participants?.length) await Notification.insertMany(contest.participants.map((recipient) => ({ recipient, title: 'Contest cancelled', message: `${contest.title} has been cancelled.${contest.cancellationReason ? ` Reason: ${contest.cancellationReason}` : ''}`, type: 'contest', href: `/app/contests/${contest._id}` })));
  res.json({ message: 'Contest cancelled.', contest });
}));

router.delete('/contests/:id', asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id);
  if (!contest) return res.status(404).json({ message: 'Contest not found.' });
  const [questions, submissions] = await Promise.all([
    Question.find({ _id: { $in: contest.questions } }).select('attachments'),
    Submission.find({ contest: contest._id }).select('attachments'),
  ]);
  const files = [
    ...(contest.officialSolutionAttachments || []).map((file) => file.toObject?.() || file),
    ...questions.flatMap((question) => (question.attachments || []).map((file) => file.toObject?.() || file)),
    ...submissions.flatMap((submission) => (submission.attachments || []).map((file) => file.toObject?.() || file)),
  ];
  await cleanupContestAttachments(files);
  await Promise.all([
    Submission.deleteMany({ contest: contest._id }),
    Question.deleteMany({ _id: { $in: contest.questions } }),
    Notification.deleteMany({ href: { $regex: String(contest._id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } }),
    Contest.deleteOne({ _id: contest._id }),
  ]);
  await audit(req, 'contest.delete', 'contest', contest._id, `Deleted contest and associated files: ${contest.title}`);
  res.json({ message: 'Contest and its associated submissions and attachments were deleted.' });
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
  const submissions = await Submission.find({ contest: contest._id }).populate('participant', 'name username email avatarUrl').populate('answers.question', 'title points').populate('attachments.question', 'title points').sort({ submittedAt: 1 });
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
  await audit(req, 'submission.grade', 'submission', submission._id, `Graded submission for @${submission.participant}`);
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
  await audit(req, 'contest.publish_results', 'contest', contest._id, `Published results for ${contest.title}`);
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
  await audit(req, `contribution.${action}`, 'contribution', contribution._id, `${action === 'approve' ? 'Approved' : 'Rejected'} contribution: ${contribution.title}`);
  await Notification.create({ recipient: contribution.contributor, title: action === 'approve' ? 'Contribution approved' : 'Contribution rejected', message: action === 'approve' ? `“${contribution.title}” is now published.` : `“${contribution.title}” was not approved.${note ? ` Note: ${note}` : ''}`, type: 'contribution', href: '/contributions' });
  res.json({ contribution });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const filter = req.query.status ? { accountStatus: req.query.status } : { accountStatus: { $ne: 'deleted' } };
  const users = await User.find(filter).select('name username email institution points profileVisibility createdAt role permissions accountStatus suspendedAt suspensionReason').sort({ createdAt: -1 }).limit(300);
  res.json({ users });
}));


// Question authoring and archive controls. Publication requires at least one approved tag.
router.get('/questions', asyncHandler(async (_req, res) => {
  const questions = await Question.find().populate('createdBy', 'username').sort({ updatedAt: -1 }).limit(300).lean();
  res.json({ questions });
}));
router.post('/questions', asyncHandler(async (req, res) => {
  const { title, statement, type = 'written', options = [], correctOption = '', topic = 'General', difficulty = 'Medium', points = 10, tags = [] } = req.body;
  if (!String(title || '').trim() || !String(statement || '').trim()) return res.status(400).json({ message: 'Question title and statement are required.' });
  if (!Array.isArray(tags) || !tags.length) return res.status(400).json({ message: 'Choose at least one approved tag before publishing.' });
  const approved = await Tag.find({ slug: { $in: tags.map((v) => String(v).toLowerCase()) }, isActive: true }).select('slug');
  if (approved.length !== new Set(tags).size) return res.status(400).json({ message: 'One or more selected tags are not approved.' });
  if (type === 'mcq' && (!Array.isArray(options) || options.length < 2 || !options.some((o) => o.label === correctOption))) return res.status(400).json({ message: 'MCQ questions need at least two options and a valid correct option.' });
  const question = await Question.create({ title: String(title).trim(), statement: String(statement).trim(), type: type === 'mcq' ? 'mcq' : 'written', options: type === 'mcq' ? options : [], correctOption: type === 'mcq' ? correctOption : '', topic, difficulty, points: Math.max(0, Number(points) || 0), tags: approved.map((t) => t.slug), source: 'Mathforces', createdBy: req.user._id });
  await audit(req, 'question.create', 'question', question._id, `Created question: ${question.title}`);
  res.status(201).json({ question });
}));
router.patch('/questions/:id', asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  const allowed = ['title', 'statement', 'topic', 'difficulty', 'points', 'tags', 'isArchived', 'referenceApproach'];
  for (const field of allowed) if (req.body[field] !== undefined) question[field] = req.body[field];
  if (!Array.isArray(question.tags) || !question.tags.length) return res.status(400).json({ message: 'A published question must have at least one approved tag.' });
  const approved = await Tag.find({ slug: { $in: question.tags }, isActive: true }).select('slug');
  if (approved.length !== new Set(question.tags).size) return res.status(400).json({ message: 'Question tags must all be approved and active.' });
  await question.save();
  await audit(req, 'question.update', 'question', question._id, `Updated question: ${question.title}`);
  res.json({ question });
}));
router.post('/questions/:id/archive', asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found.' });
  question.isArchived = !question.isArchived;
  await question.save();
  await audit(req, question.isArchived ? 'question.archive' : 'question.restore', 'question', question._id, `${question.isArchived ? 'Archived' : 'Restored'} question: ${question.title}`);
  res.json({ question, message: question.isArchived ? 'Question archived.' : 'Question restored.' });
}));
router.get('/tags', asyncHandler(async (_req, res) => {
  const [tags, requests] = await Promise.all([Tag.find().sort({ name: 1 }).lean(), TagRequest.find({ status: 'pending' }).populate('requestedBy', 'username').sort({ createdAt: 1 }).lean()]);
  res.json({ tags, requests });
}));
router.post('/tags', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 40) return res.status(400).json({ message: 'Tag name must be 2–40 characters.' });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) return res.status(400).json({ message: 'Enter a valid tag name.' });
  const tag = await Tag.create({ name, slug, description: String(req.body.description || '').slice(0, 240) });
  await audit(req, 'tag.create', 'tag', tag._id, `Created approved tag: ${tag.name}`);
  res.status(201).json({ tag });
}));
router.patch('/tags/:id', asyncHandler(async (req, res) => {
  const tag = await Tag.findById(req.params.id);
  if (!tag) return res.status(404).json({ message: 'Tag not found.' });
  if (req.body.isActive !== undefined) tag.isActive = Boolean(req.body.isActive);
  await tag.save();
  await audit(req, 'tag.update', 'tag', tag._id, `${tag.isActive ? 'Activated' : 'Archived'} tag: ${tag.name}`);
  res.json({ tag });
}));
router.patch('/tags/:id/rename', asyncHandler(async (req, res) => {
  const tag = await Tag.findById(req.params.id); if (!tag) return res.status(404).json({ message: 'Tag not found.' });
  const name = String(req.body.name || '').trim().replace(/\s+/g, ' '); if (name.length < 2 || name.length > 40) return res.status(400).json({ message: 'Tag name must be 2–40 characters.' });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (!slug) return res.status(400).json({ message: 'Use a tag name that produces a valid URL slug.' });
  if (await Tag.exists({ _id: { $ne: tag._id }, $or: [{ slug }, { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] })) return res.status(409).json({ message: 'Another tag already uses that name or slug. Use merge instead.' });
  const oldSlug = tag.slug; tag.name = name; tag.slug = slug; if (req.body.description !== undefined) tag.description = String(req.body.description).slice(0,240); await tag.save();
  const affected = await Question.find({ tags: oldSlug }).select('_id tags');
  for (const item of affected) { item.tags = item.tags.map(value => value === oldSlug ? slug : value); await item.save(); }
  await audit(req, 'tag.rename', 'tag', tag._id, `Renamed tag ${oldSlug} to ${slug}`, { oldSlug, slug }); res.json({ tag, message: 'Tag renamed and question references updated.' });
}));
router.post('/tags/:id/merge', asyncHandler(async (req, res) => {
  const source = await Tag.findById(req.params.id); const target = await Tag.findById(req.body.targetId);
  if (!source || !target) return res.status(404).json({ message: 'Source or destination tag not found.' });
  if (String(source._id) === String(target._id)) return res.status(400).json({ message: 'Choose a different destination tag.' });
  const questions = await Question.find({ tags: source.slug }).select('_id tags');
  for (const q of questions) { q.tags = [...new Set(q.tags.map(t => t === source.slug ? target.slug : t))]; await q.save(); }
  await TagRequest.updateMany({ normalized: source.name.toLowerCase(), status: 'pending' }, { $set: { status: 'rejected', reviewNote: `Merged into ${target.name}` } });
  await Tag.deleteOne({ _id: source._id }); await audit(req, 'tag.merge', 'tag', source._id, `Merged ${source.name} into ${target.name}`, { targetId: String(target._id), migratedQuestions: questions.length });
  res.json({ message: `Merged tag into ${target.name}; updated ${questions.length} questions.`, migratedQuestions: questions.length });
}));
router.patch('/tag-requests/:id/review', asyncHandler(async (req, res) => {
  const request = await TagRequest.findById(req.params.id);
  if (!request || request.status !== 'pending') return res.status(404).json({ message: 'Pending tag request not found.' });
  const action = req.body.action;
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Choose approve or reject.' });
  if (action === 'approve') {
    const slug = request.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await Tag.findOneAndUpdate({ slug }, { $setOnInsert: { name: request.name, slug, description: request.description } }, { upsert: true, new: true });
    request.status = 'approved';
  } else request.status = 'rejected';
  request.reviewedBy = req.user._id; request.reviewedAt = new Date(); request.reviewNote = String(req.body.note || '').slice(0, 1000);
  await request.save();
  await audit(req, `tag_request.${action}`, 'tag_request', request._id, `${action === 'approve' ? 'Approved' : 'Rejected'} tag request: ${request.name}`);
  res.json({ request, message: `Tag request ${action === 'approve' ? 'approved' : 'rejected'}.` });
}));
router.get('/audit-logs', asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.action) filter.action = String(req.query.action).slice(0, 80);
  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(Math.min(200, Math.max(1, Number(req.query.limit) || 100))).lean();
  res.json({ logs });
}));
router.patch('/users/:id/role', asyncHandler(async (req, res) => {
  const role = String(req.body.role || '');
  if (!['user', 'problem_setter', 'moderator', 'admin'].includes(role)) return res.status(400).json({ message: 'Invalid role.' });
  if (String(req.user._id) === String(req.params.id)) return res.status(400).json({ message: 'You cannot change your own role.' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found.' });
  if (req.user.role !== 'admin' && (role === 'admin' || user.role === 'admin')) return res.status(403).json({ message: 'Only a full administrator can grant or change administrator access.' });
  const previousRole = user.role; user.role = role; await user.save();
  await audit(req, 'user.role_change', 'user', user._id, `Changed @${user.username} role from ${previousRole} to ${role}`, { previousRole, role });
  res.json({ user: { id: user._id, username: user.username, role }, message: 'User role updated.' });
}));


router.patch('/users/:id/permissions', asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Only a full administrator can assign scoped permissions.' });
  const allowed = ['questions.manage','tags.manage','contests.manage','submissions.grade','contributions.review','users.manage'];
  if (!Array.isArray(req.body.permissions) || req.body.permissions.some(p => !allowed.includes(p))) return res.status(400).json({ message: 'Permissions must be an array of supported permission keys.' });
  if (String(req.user._id) === String(req.params.id)) return res.status(400).json({ message: 'You cannot change your own permissions.' });
  const user = await User.findById(req.params.id); if (!user) return res.status(404).json({ message: 'User not found.' });
  user.permissions = [...new Set(req.body.permissions)]; await user.save(); await audit(req, 'user.permissions', 'user', user._id, `Updated permissions for @${user.username}`, { permissions: user.permissions });
  res.json({ user: { id: user._id, username: user.username, role: user.role, permissions: user.permissions } });
}));
router.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const status = String(req.body.status || ''); if (!['active','suspended'].includes(status)) return res.status(400).json({ message: 'Status must be active or suspended.' });
  if (String(req.user._id) === String(req.params.id)) return res.status(400).json({ message: 'You cannot suspend your own account.' });
  const user = await User.findById(req.params.id); if (!user) return res.status(404).json({ message: 'User not found.' });
  if (req.user.role !== 'admin' && user.role === 'admin') return res.status(403).json({ message: 'Only a full administrator can change another administrator account.' });
  user.accountStatus = status; user.suspendedAt = status === 'suspended' ? new Date() : null; user.suspensionReason = status === 'suspended' ? String(req.body.reason || '').slice(0,500) : ''; user.tokenVersion = (user.tokenVersion || 0) + 1; await user.save();
  await audit(req, `user.${status}`, 'user', user._id, `${status === 'suspended' ? 'Suspended' : 'Reactivated'} @${user.username}`, { reason: user.suspensionReason });
  res.json({ message: `Account ${status}.`, user: { id: user._id, username: user.username, accountStatus: user.accountStatus } });
}));
router.delete('/users/:id', asyncHandler(async (req, res) => {
  if (String(req.user._id) === String(req.params.id)) return res.status(400).json({ message: 'You cannot delete your own administrator account.' });
  const user = await User.findById(req.params.id); if (!user) return res.status(404).json({ message: 'User not found.' });
  if (req.user.role !== 'admin' && user.role === 'admin') return res.status(403).json({ message: 'Only a full administrator can deactivate another administrator account.' });
  user.accountStatus = 'deleted'; user.deletedAt = new Date(); user.tokenVersion = (user.tokenVersion || 0) + 1; user.email = `deleted-${user._id}@deleted.mathforces.invalid`; user.username = `deleted_${String(user._id).slice(-12)}`; user.name = 'Deleted account'; user.phone = ''; user.bio = ''; user.institution = ''; user.department = ''; user.gender = 'Prefer not to say'; user.profileVisibility = 'private'; user.activityLog = []; user.avatarUrl = ''; user.avatarPublicId = '';  user.googleId = undefined; user.password = undefined; user.bookmarks = []; user.questionProgress = []; await user.save();
  await audit(req, 'user.delete', 'user', user._id, 'Anonymized and deactivated account', {}); res.json({ message: 'Account anonymized and deactivated.' });
}));

export default router;
