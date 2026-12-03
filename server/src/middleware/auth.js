import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import asyncHandler from './asyncHandler.js';

export const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.mf_token || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
  const user = await User.findById(payload.sub);
  if (!user) return res.status(401).json({ message: 'Account not found.' });
  if (user.accountStatus === 'suspended') return res.status(403).json({ message: 'This account is suspended. Contact Mathforces support for assistance.' });
  if (user.accountStatus === 'deleted') return res.status(401).json({ message: 'This account is no longer available.' });
  if (Number(payload.ver || 0) !== Number(user.tokenVersion || 0)) return res.status(401).json({ message: 'Your session has been revoked. Please sign in again.' });
  req.user = user;
  next();
});


export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.mf_token || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (user && user.accountStatus === 'active' && Number(payload.ver || 0) === Number(user.tokenVersion || 0)) req.user = user;
  } catch { /* Public content remains available when an optional session is invalid. */ }
  next();
});

export function requireAdmin(req, res, next) {
  if (req.user?.role === 'admin') return next();
  const path = String(req.path || '');
  const required = path.startsWith('/questions') ? 'questions.manage'
    : (path.startsWith('/contests') && path.includes('/submissions')) ? 'submissions.grade'
    : path.startsWith('/tags') || path.startsWith('/tag-requests') ? 'tags.manage'
    : path.startsWith('/contests') ? 'contests.manage'
    : path.startsWith('/submissions') ? 'submissions.grade'
    : path.startsWith('/contributions') ? 'contributions.review'
    : path.startsWith('/users') ? 'users.manage' : null;
  if ((required && req.user?.permissions?.includes(required)) || (path === '/overview' && (req.user?.permissions || []).length > 0)) return next();
  return res.status(403).json({ message: 'Administrator access or the required scoped permission is needed.' });
}
