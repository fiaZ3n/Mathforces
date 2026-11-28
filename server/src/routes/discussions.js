import express from 'express';
import Discussion from '../models/Discussion.js';
import Notification from '../models/Notification.js';
import { protect } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const filter = req.query.topic ? { topic: req.query.topic } : {};
  const discussions = await Discussion.find(filter).populate('author', 'username name avatarUrl profileVisibility').populate('comments.author', 'username name avatarUrl profileVisibility').sort({ isPinned: -1, createdAt: -1 }).limit(100);
  const safeUser = (person) => person && person.profileVisibility === 'private'
    ? { username: 'private_learner', name: 'Private learner', avatarUrl: '' }
    : person;
  const safeDiscussions = discussions.map((discussion) => {
    const item = discussion.toObject();
    item.author = safeUser(item.author);
    item.comments = item.comments.map((comment) => ({ ...comment, author: safeUser(comment.author) }));
    item.voteCount = item.votes.length;
    delete item.votes;
    return item;
  });
  res.json({ discussions: safeDiscussions });
}));

router.post('/', protect, asyncHandler(async (req, res) => {
  const { title, body, topic, question } = req.body;
  if (!title?.trim() || !body?.trim()) return res.status(400).json({ message: 'A title and discussion text are required.' });
  const discussion = await Discussion.create({ author: req.user._id, title: title.trim(), body: body.trim(), topic: topic || 'General', question: question || null });
  res.status(201).json({ discussion });
}));

router.post('/:id/comments', protect, asyncHandler(async (req, res) => {
  if (!req.body.body?.trim()) return res.status(400).json({ message: 'Write a reply first.' });
  const discussion = await Discussion.findById(req.params.id);
  if (!discussion) return res.status(404).json({ message: 'Discussion not found.' });
  discussion.comments.push({ author: req.user._id, body: req.body.body.trim() });
  await discussion.save();
  if (discussion.author.toString() !== req.user._id.toString()) {
    await Notification.create({ recipient: discussion.author, title: 'New discussion reply', message: `${req.user.username} replied to “${discussion.title}”.`, type: 'discussion', href: '/discussions' });
  }
  await discussion.populate('comments.author', 'username name avatarUrl profileVisibility');
  const comments = discussion.comments.map((comment) => {
    const item = comment.toObject();
    if (item.author?.profileVisibility === 'private') item.author = { username: 'private_learner', name: 'Private learner', avatarUrl: '' };
    else if (item.author) { delete item.author.profileVisibility; }
    return item;
  });
  res.status(201).json({ comments });
}));

router.post('/:id/vote', protect, asyncHandler(async (req, res) => {
  const discussion = await Discussion.findById(req.params.id);
  if (!discussion) return res.status(404).json({ message: 'Discussion not found.' });
  const uid = req.user._id.toString();
  const alreadyVoted = discussion.votes.some((id) => id.toString() === uid);
  discussion.votes = alreadyVoted ? discussion.votes.filter((id) => id.toString() !== uid) : [...discussion.votes, req.user._id];
  await discussion.save();
  res.json({ voted: !alreadyVoted, voteCount: discussion.votes.length });
}));

export default router;
