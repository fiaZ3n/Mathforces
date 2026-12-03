import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// This runs after the public auth router. Unverified users may inspect their
// session and use verification endpoints, but every other API action is blocked.
export default async function emailVerificationGate(req, res, next) {
  // Public problem content remains readable even when a signed-in account has not verified its email.
  if (req.method === 'GET' && (req.path === '/questions' || req.path === '/questions/taxonomy/tags' || /^\/questions\/[a-f\d]{24}$/.test(req.path) || /^\/questions\/[a-f\d]{24}\/approaches$/.test(req.path))) return next();
  try {
    const token = req.cookies?.mf_token || req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) return next();
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('emailVerified email');
    if (user?.emailVerified === false) {
      return res.status(403).json({
        message: 'Verify your email address to unlock Mathforces.',
        emailVerificationRequired: true,
        email: user.email,
      });
    }
    return next();
  } catch {
    // Let the route-level auth middleware produce the normal invalid-session response.
    return next();
  }
}
