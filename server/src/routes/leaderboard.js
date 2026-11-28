import express from 'express';
import User from '../models/User.js';
import { badgeFor } from '../utils/leaderboard.js';
import asyncHandler from '../middleware/asyncHandler.js';

const router = express.Router();
const escapeRegex = (value) => String(value).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
router.get('/', asyncHandler(async (req, res) => {
  const filter = { profileVisibility: 'public', role: 'user' };
  if (req.query.search) { const term = escapeRegex(req.query.search); filter.$or = [{ username: { $regex: term, $options: 'i' } }, { name: { $regex: term, $options: 'i' } }]; }
  const users = await User.find(filter).select('name username avatarUrl institution points solvedProblems contestsParticipated').sort({ points: -1, solvedProblems: -1 }).limit(100).lean();
  res.json({ leaderboard: users.map((user, index) => ({ ...user, rank: index + 1, badge: badgeFor(user.points) })) });
}));
export default router;
