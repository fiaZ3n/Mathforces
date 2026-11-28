import express from 'express';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';

const router = express.Router();
router.use(protect);

function hideUnpublishedMarks(submission) {
  const payload = submission.toObject();
  const visible = submission.contest?.resultsStatus === 'published';
  if (!visible) {
    payload.totalMarks = null;
    payload.rank = null;
    payload.leaderboardPoints = null;
    payload.overallFeedback = '';
    payload.answers = payload.answers.map((answer) => ({ ...answer, marksAwarded: null, feedback: '' }));
  }
  payload.resultsVisible = visible;
  return payload;
}

router.get('/me', asyncHandler(async (req, res) => {
  const submissions = await Submission.find({ participant: req.user._id })
    .populate('contest', 'title kind startAt durationMinutes status resultsStatus')
    .sort({ submittedAt: -1 }).limit(100);
  res.json({ submissions: submissions.map(hideUnpublishedMarks) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, participant: req.user._id })
    .populate('contest', 'title kind startAt durationMinutes resultsStatus')
    .populate('answers.question', 'title points');
  if (!submission) return res.status(404).json({ message: 'Submission not found.' });
  res.json({ submission: hideUnpublishedMarks(submission), resultsVisible: submission.contest.resultsStatus === 'published' });
}));

export default router;
