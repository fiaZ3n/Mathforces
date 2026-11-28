import jwt from 'jsonwebtoken';

export function issueToken(userId) {
  return jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

export function setAuthCookie(res, token) {
  const production = process.env.NODE_ENV === 'production';
  res.cookie('mf_token', token, {
    httpOnly: true,
    secure: production,
    sameSite: production ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}
