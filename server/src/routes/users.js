import express from 'express';
import User from '../models/User.js';
import Submission from '../models/Submission.js';
import Contribution from '../models/Contribution.js';
import Contest from '../models/Contest.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { uploadBuffer } from '../utils/cloudinaryUpload.js';
import cloudinary from '../config/cloudinary.js';
import { randomAvatar } from '../utils/avatars.js';
import { isProfileComplete } from '../utils/profile.js';
import MCQAttempt from '../models/MCQAttempt.js';

const router = express.Router();
const cleanUser = (user, includePrivate = false) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  const fields = ['_id', 'name', 'username', 'institution', 'department', 'avatarUrl', 'bio', 'profileVisibility', 'points', 'solvedProblems', 'contestsParticipated', 'contributionPoints', 'createdAt'];
  if (includePrivate) fields.push('email', 'phone', 'gender', 'role', 'permissions', 'accountStatus', 'profileCompleted');
  const result = Object.fromEntries(fields.filter((field) => obj[field] !== undefined).map((field) => [field, obj[field]]));
  if (includePrivate) result.profileCompleted = isProfileComplete(user);
  return result;
};

router.get('/me', protect, (req, res) => res.json({ user: cleanUser(req.user, true) }));

router.delete('/me', protect, asyncHandler(async (req, res) => {
  const password = String(req.body.password || '');
  const full = await User.findById(req.user._id).select('+password');
  if (full?.password && (!password || !(await full.comparePassword(password)))) return res.status(401).json({ message: 'Enter your current password to confirm account deletion.' });
  if (req.user.avatarPublicId) await cloudinary.uploader.destroy(req.user.avatarPublicId).catch(() => {});
  req.user.accountStatus = 'deleted'; req.user.deletedAt = new Date(); req.user.tokenVersion = (req.user.tokenVersion || 0) + 1; req.user.email = `deleted-${req.user._id}@deleted.mathforces.invalid`; req.user.username = `deleted_${String(req.user._id).slice(-12)}`; req.user.name = 'Deleted account'; req.user.bio = ''; req.user.phone = ''; req.user.institution = ''; req.user.department = ''; req.user.gender = 'Prefer not to say'; req.user.profileVisibility = 'private'; req.user.activityLog = []; req.user.avatarUrl = ''; req.user.avatarPublicId = ''; req.user.googleId = undefined; req.user.password = undefined; req.user.bookmarks = []; req.user.questionProgress = []; await req.user.save();
  res.clearCookie('mf_token', { httpOnly: true, sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.json({ message: 'Your account has been deactivated and personal profile details anonymized.' });
}));

router.patch('/me/profile', protect, asyncHandler(async (req, res) => {
  const allowed = ['name', 'username', 'institution', 'phone', 'gender', 'department', 'bio', 'profileVisibility'];
  const wasComplete = isProfileComplete(req.user);
  if (!wasComplete && !req.user.termsAcceptedAt && req.body.acceptedTerms !== true) {
    return res.status(400).json({ message: 'Please accept the Terms of Service and Privacy Policy before completing your profile.' });
  }
  for (const field of allowed) if (req.body[field] !== undefined) req.user[field] = typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field];
  if (req.body.email && req.body.email.toLowerCase() !== req.user.email) return res.status(400).json({ message: 'Use the secure email-change flow. We will send a confirmation link to your new address.' });
  if (req.body.profileVisibility !== undefined && !['public', 'private'].includes(req.body.profileVisibility)) return res.status(400).json({ message: 'Profile visibility must be public or private.' });
  if (req.body.gender !== undefined && !['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'].includes(req.body.gender)) return res.status(400).json({ message: 'Choose a valid gender option.' });
  if (req.body.username) {
    req.user.username = String(req.body.username).trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(req.user.username)) return res.status(400).json({ message: 'Username must be 3–24 characters using letters, numbers, or underscores.' });
    if (await User.exists({ username: req.user.username, _id: { $ne: req.user._id } })) return res.status(409).json({ message: 'That username is already taken.' });
  }
  if (req.body.acceptedTerms === true && !req.user.termsAcceptedAt) req.user.termsAcceptedAt = new Date();
  req.user.profileCompleted = isProfileComplete(req.user);
  if (!req.user.profileCompleted) return res.status(400).json({ message: 'Please provide your name, username, institution, phone number, department, and gender.' });
  await req.user.save();
  res.json({ user: cleanUser(req.user, true) });
}));

router.post('/me/avatar', protect, upload.single('avatar'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose an image first.' });
  if (!req.file.mimetype.startsWith('image/')) return res.status(400).json({ message: 'Profile photos must be images.' });
  const uploaded = await uploadBuffer(req.file, 'avatars');
  if (req.user.avatarPublicId) await cloudinary.uploader.destroy(req.user.avatarPublicId).catch(() => {});
  req.user.avatarUrl = uploaded.url;
  req.user.avatarPublicId = uploaded.publicId;
  await req.user.save();
  res.json({ user: cleanUser(req.user, true) });
}));

router.post('/me/avatar/random', protect, asyncHandler(async (req, res) => {
  if (req.user.avatarPublicId) await cloudinary.uploader.destroy(req.user.avatarPublicId).catch(() => {});
  req.user.avatarUrl = randomAvatar(`${req.user.username}-${Date.now()}`);
  req.user.avatarPublicId = '';
  await req.user.save();
  res.json({ user: cleanUser(req.user, true) });
}));

router.post('/me/activity', protect, asyncHandler(async (req, res) => {
  const seconds = Math.max(0, Math.min(90, Math.floor(Number(req.body.seconds) || 0)));
  if (!seconds) return res.status(400).json({ message: 'A valid active-time interval is required.' });
  const day = new Date().toISOString().slice(0, 10);
  const entry = req.user.activityLog.find((item) => item.date === day);
  if (entry) entry.activeSeconds += seconds;
  else req.user.activityLog.push({ date: day, activeSeconds: seconds });
  req.user.lastActiveAt = new Date();
  await req.user.save();
  res.json({ activeSeconds: entry?.activeSeconds || seconds });
}));

router.get('/me/stats', protect, asyncHandler(async (req, res) => {
  const [submissionCount, contributionCount, recentContests, mcqAttempts, gradedSubmissions] = await Promise.all([
    Submission.countDocuments({ participant: req.user._id }),
    Contribution.countDocuments({ contributor: req.user._id, status: 'published' }),
    Contest.find({ participants: req.user._id }).sort({ startAt: -1 }).limit(5).select('title kind startAt status resultsStatus'),
    MCQAttempt.find({ user: req.user._id, isCorrect: true }).select('createdAt question').populate('question', 'topic tags'),
    Submission.find({ participant: req.user._id, status: 'graded', totalMarks: { $gt: 0 } }).select('submittedAt answers').populate('answers.question', 'topic tags'),
  ]);
  const days = Array.from({ length: 84 }, (_, index) => { const date = new Date(); date.setUTCHours(0,0,0,0); date.setUTCDate(date.getUTCDate() - (83 - index)); return date.toISOString().slice(0,10); });
  const solvedByDay = new Map();
  const solvedKeys = new Set();
  const tagSolved = new Map();
  const tagKeys = new Set();
  for (const attempt of mcqAttempts) { const day = new Date(attempt.createdAt).toISOString().slice(0,10); const qid = String(attempt.question?._id || attempt.question); const key = `${day}:${qid}`; if (!solvedKeys.has(key)) { solvedKeys.add(key); solvedByDay.set(day, (solvedByDay.get(day) || 0) + 1); } const topics = attempt.question?.tags?.length ? attempt.question.tags : [attempt.question?.topic || 'General']; if (!tagKeys.has(qid)) { tagKeys.add(qid); for (const topic of topics) tagSolved.set(topic, (tagSolved.get(topic) || 0) + 1); } }
  for (const submission of gradedSubmissions) { const day = new Date(submission.submittedAt).toISOString().slice(0,10); const key = `${day}:contest-${submission._id}`; if (!solvedKeys.has(key)) { solvedKeys.add(key); solvedByDay.set(day, (solvedByDay.get(day) || 0) + 1); } for (const answer of submission.answers || []) { if (Number(answer.marksAwarded) > 0) { const qid = String(answer.question?._id || answer.question); const topics = answer.question?.tags?.length ? answer.question.tags : [answer.question?.topic || 'General']; const tagKey = `contest:${submission._id}:${qid}`; if (!tagKeys.has(tagKey)) { tagKeys.add(tagKey); for (const topic of topics) tagSolved.set(topic, (tagSolved.get(topic) || 0) + 1); } } } }
  const activityByDay = new Map(req.user.activityLog.map((item) => [item.date, item.activeSeconds]));
  const weeklyActivity = days.map((date) => ({ date, activeMinutes: Math.round((activityByDay.get(date) || 0) / 60), solved: solvedByDay.get(date) || 0 }));
  const activeSecondsTotal = req.user.activityLog.reduce((sum, item) => sum + item.activeSeconds, 0);
  res.json({ stats: { submissionCount, contributionCount, points: req.user.points, solvedProblems: req.user.solvedProblems, contestsParticipated: req.user.contestsParticipated, badge: badgeForSafe(req.user.points), recentContests, weeklyActivity, tagHeatmap: [...tagSolved.entries()].map(([topic, solved]) => ({ topic, solved })).sort((a, b) => b.solved - a.solved), activeSecondsTotal } });
}));

function badgeForSafe(points) {
  if (points >= 2500) return 'Epic';
  if (points >= 1200) return 'Elite';
  if (points >= 500) return 'Rising';
  if (points >= 100) return 'Newbie';
  return 'Rookie';
}

router.get('/:username', asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) return res.status(404).json({ message: 'Profile not found.' });
  const isOwner = req.user?._id?.toString() === user._id.toString();
  if (user.profileVisibility === 'private' && !isOwner) return res.status(403).json({ message: 'This profile is private.' });
  res.json({ user: cleanUser(user, isOwner) });
}));

export default router;
