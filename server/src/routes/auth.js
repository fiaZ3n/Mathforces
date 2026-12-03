import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { issueToken, setAuthCookie } from '../utils/token.js';
import { randomAvatar } from '../utils/avatars.js';
import { isProfileComplete } from '../utils/profile.js';
import { getAllowedClientOrigins } from '../config/origins.js';
import { createHash, randomBytes } from 'node:crypto';
import { sendVerificationEmail, sendVerificationCompletedEmail, sendLoginAlert, sendPasswordChangedEmail, sendEmailChangeConfirmation, sendEmailChangedNotice, sendPasswordResetEmail } from '../utils/email.js';

const router = express.Router();
const getGoogleClient = () => new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
);
const publicUser = (user) => { const obj = user.toObject(); obj.profileCompleted = isProfileComplete(user); delete obj.password; delete obj.emailVerificationTokenHash; delete obj.emailVerificationExpiresAt; delete obj.googleId; delete obj.avatarPublicId; delete obj.termsAcceptedAt; return obj; };

router.post('/register', asyncHandler(async (req, res) => {
  const { name, username, email, password, institution, phone, gender, department, acceptedTerms } = req.body;
  if (![name, username, email, password, institution, phone, gender, department].every((v) => typeof v === 'string' && v.trim())) {
    return res.status(400).json({ message: 'Please complete every required field.' });
  }
  if (acceptedTerms !== true) return res.status(400).json({ message: 'Please accept the Terms of Service and Privacy Policy to create an account.' });
  if (!['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'].includes(gender)) return res.status(400).json({ message: 'Choose a valid gender option.' });
  if (String(password).length < 8 || Buffer.byteLength(String(password), 'utf8') > 72) return res.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.' });
  const normalizedUsername = String(username).trim().toLowerCase();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return res.status(400).json({ message: 'Enter a valid email address (maximum 254 characters).' });
  if (String(name).trim().length < 2 || String(name).trim().length > 80 || String(institution).trim().length > 120 || String(department).trim().length > 100) return res.status(400).json({ message: 'Name, institution, or department exceeds the allowed length.' });
  const normalizedPhone = String(phone).trim();
  if (!/^[+0-9().\-\s]{6,30}$/.test(normalizedPhone) || normalizedPhone.replace(/\D/g, '').length < 6) return res.status(400).json({ message: 'Enter a valid phone number with at least 6 digits.' });
  if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) return res.status(400).json({ message: 'Username must be 3–24 characters using letters, numbers, or underscores.' });
  if (await User.findOne({ $or: [{ username: normalizedUsername }, { email: normalizedEmail }] })) {
    return res.status(409).json({ message: 'That username or email is already registered.' });
  }
  const user = await User.create({
    name: String(name).trim(), username: normalizedUsername, email: normalizedEmail, password,
    institution: String(institution).trim(), phone: normalizedPhone, gender,
    department: String(department).trim(), avatarUrl: randomAvatar(normalizedUsername), profileCompleted: true,
    emailVerified: false, termsAcceptedAt: new Date(),
  });
  const rawToken = randomBytes(32).toString('hex');
  user.emailVerificationTokenHash = createHash('sha256').update(rawToken).digest('hex');
  user.emailVerificationExpiresAt = new Date(Date.now() + Number(process.env.EMAIL_VERIFICATION_HOURS || 24) * 60 * 60 * 1000);
  await user.save();
  try { await sendVerificationEmail(user, rawToken); }
  catch (error) {
    await User.deleteOne({ _id: user._id });
    console.error('Verification email delivery failed:', error.message);
    return res.status(503).json({ message: 'Your account could not be activated because the verification email could not be sent. Please check the email service configuration and try again.' });
  }
  res.status(201).json({ message: 'Account created. Check your inbox for the verification link before signing in.', verificationRequired: true });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) return res.status(400).json({ message: 'Enter your username/email and password.' });
  const user = await User.findOne({ $or: [{ email: String(identifier).toLowerCase() }, { username: String(identifier).toLowerCase() }] }).select('+password');
  if (!user || !(await user.comparePassword(password))) return res.status(401).json({ message: 'Incorrect username/email or password.' });
  if (user.accountStatus === 'suspended' || user.accountStatus === 'deleted') return res.status(403).json({ message: 'This account is not currently available. Contact Mathforces support.' });
  user.lastActiveAt = new Date();
  user.profileCompleted = isProfileComplete(user);
  await user.save();
  setAuthCookie(res, issueToken(user._id, user.tokenVersion || 0));
  sendLoginAlert(user, { ip: req.ip, userAgent: req.get('user-agent'), method: 'Password' }).catch((error) => console.error('Login alert email failed:', error.message));
  res.json({ user: publicUser(user) });
}));

router.post('/google', asyncHandler(async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(503).json({
      message: 'Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server .env, and use the same client ID for the browser Google Identity Services integration.',
    });
  }

  // GIS popup authorization-code flow posts the one-time code from the browser.
  // Enforce an allow-listed frontend origin and the documented custom header to reduce CSRF risk.
  const origin = req.get('origin');
  const allowedOrigins = getAllowedClientOrigins();
  if (!origin || !allowedOrigins.includes(origin)) {
    return res.status(403).json({ message: 'Google sign-in came from an unapproved frontend origin. Check CLIENT_URL and Google Console authorized JavaScript origins.' });
  }
  if (req.get('x-requested-with') !== 'XmlHttpRequest') {
    return res.status(400).json({ message: 'Google sign-in request failed its CSRF check. Please reload the page and try again.' });
  }

  const { code, credential } = req.body;
  if (!code && !credential) return res.status(400).json({ message: 'Google authorization code is required.' });

  const googleClient = getGoogleClient();
  let idToken = credential;
  if (code) {
    try {
      // For GIS popup UX, redirect_uri is the exact origin where the login popup was opened.
      const { tokens } = await googleClient.getToken({ code, redirect_uri: origin });
      idToken = tokens.id_token;
    } catch (error) {
      const googleError = error.response?.data?.error_description || error.response?.data?.error || error.message;
      console.error('Google OAuth code exchange failed:', googleError);
      return res.status(401).json({
        message: 'Google could not exchange the sign-in code. Check that this frontend origin is listed in Google Cloud Console and that GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET belong to the same Web application OAuth client.',
      });
    }
  }

  if (!idToken) return res.status(401).json({ message: 'Google did not return an ID token. Please try signing in again.' });

  let profile;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
    profile = ticket.getPayload();
  } catch (error) {
    console.error('Google ID token verification failed:', error.message);
    return res.status(401).json({ message: 'Google returned an invalid or expired sign-in token. Please try again.' });
  }

  if (!profile?.sub || !profile?.email || !profile.email_verified) {
    return res.status(401).json({ message: 'A verified Google email is required.' });
  }

  const email = profile.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    const base = (profile.name || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18) || 'learner';
    let username = base;
    let suffix = 1;
    while (await User.exists({ username })) username = `${base.slice(0, 18)}${suffix++}`;
    user = await User.create({
      name: profile.name || 'Mathforces Learner', username, email, googleId: profile.sub,
      institution: '', phone: '', gender: 'Prefer not to say', department: '',
      avatarUrl: randomAvatar(username), profileCompleted: false, emailVerified: true,
    });
  } else {
    if (user.googleId && user.googleId !== profile.sub) {
      return res.status(409).json({ message: 'This Mathforces account is already linked to a different Google account.' });
    }
    if (!user.googleId) user.googleId = profile.sub;
    user.emailVerified = true;
    if (!user.avatarUrl) user.avatarUrl = randomAvatar(user.username);
    user.lastActiveAt = new Date();
  }
  if (user.accountStatus === 'suspended' || user.accountStatus === 'deleted') return res.status(403).json({ message: 'This account is not currently available. Contact Mathforces support.' });
  user.profileCompleted = isProfileComplete(user);
  await user.save();

  setAuthCookie(res, issueToken(user._id, user.tokenVersion || 0));
  sendLoginAlert(user, { ip: req.ip, userAgent: req.get('user-agent'), method: 'Google' }).catch((error) => console.error('Login alert email failed:', error.message));
  res.json({ user: publicUser(user) });
}));


router.get('/verify-email', asyncHandler(async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ message: 'This verification link is invalid.' });
  const hash = createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ emailVerificationTokenHash: hash, emailVerificationExpiresAt: { $gt: new Date() } }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
  if (!user) return res.status(400).json({ message: 'This verification link has expired or already been used. Request a new one.' });
  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = null;
  await user.save();
  sendVerificationCompletedEmail(user).catch((error) => console.error('Verification-complete email failed:', error.message));
  res.json({ message: 'Your email has been verified. You can now sign in.' });
}));

router.post('/resend-verification', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
  const user = await User.findOne({ email, emailVerified: false }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
  // Do not disclose whether an email is registered.
  if (!user) return res.json({ message: 'If an unverified account exists for that address, a new verification email has been sent.' });
  const rawToken = randomBytes(32).toString('hex');
  user.emailVerificationTokenHash = createHash('sha256').update(rawToken).digest('hex');
  user.emailVerificationExpiresAt = new Date(Date.now() + Number(process.env.EMAIL_VERIFICATION_HOURS || 24) * 60 * 60 * 1000);
  await user.save();
  await sendVerificationEmail(user, rawToken);
  res.json({ message: 'If an unverified account exists for that address, a new verification email has been sent.' });
}));

router.post('/request-password-reset', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
  const user = await User.findOne({ email, accountStatus: 'active' }).select('+passwordResetTokenHash +passwordResetExpiresAt');
  if (user) {
    const raw = randomBytes(32).toString('hex');
    user.passwordResetTokenHash = createHash('sha256').update(raw).digest('hex');
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    try { await sendPasswordResetEmail(user, raw); } catch (error) { console.error('Password reset email failed:', error.message); }
  }
  res.json({ message: 'If an active account exists for that email, a password reset link has been sent.' });
}));

router.post('/reset-password', asyncHandler(async (req, res) => {
  const token = String(req.body.token || '');
  const password = req.body.password;
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ message: 'This password reset link is invalid or expired.' });
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.' });
  const hash = createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ passwordResetTokenHash: hash, passwordResetExpiresAt: { $gt: new Date() }, accountStatus: 'active' }).select('+password +passwordResetTokenHash +passwordResetExpiresAt');
  if (!user) return res.status(400).json({ message: 'This password reset link is invalid or expired. Request a new one.' });
  user.password = password; user.passwordResetTokenHash = undefined; user.passwordResetExpiresAt = null; user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  sendPasswordChangedEmail(user).catch(error => console.error('Password reset notice failed:', error.message));
  res.json({ message: 'Password reset successfully. Sign in with your new password.' });
}));

router.post('/change-password', protect, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') return res.status(400).json({ message: 'Enter your current and new password.' });
  if (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) return res.status(400).json({ message: 'New password must be at least 8 characters and no more than 72 UTF-8 bytes.' });
  const user = await User.findById(req.user._id).select('+password');
  if (!user.password) return res.status(400).json({ message: 'This account uses Google sign-in and does not have a password yet.' });
  if (!(await user.comparePassword(currentPassword))) return res.status(401).json({ message: 'Your current password is incorrect.' });
  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  setAuthCookie(res, issueToken(user._id, user.tokenVersion));
  sendPasswordChangedEmail(user).catch((error) => console.error('Password-change email failed:', error.message));
  res.json({ message: 'Password changed successfully. A security notification has been sent to your email.' });
}));

router.post('/request-email-change', protect, asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (email === req.user.email) return res.status(400).json({ message: 'That is already your current email address.' });
  if (await User.exists({ email })) return res.status(409).json({ message: 'That email address is already in use.' });
  const user = await User.findById(req.user._id).select('+pendingEmail +pendingEmailTokenHash +pendingEmailExpiresAt');
  const rawToken = randomBytes(32).toString('hex');
  user.pendingEmail = email;
  user.pendingEmailTokenHash = createHash('sha256').update(rawToken).digest('hex');
  user.pendingEmailExpiresAt = new Date(Date.now() + Number(process.env.EMAIL_CHANGE_HOURS || 1) * 60 * 60 * 1000);
  await user.save();
  try {
    await sendEmailChangeConfirmation(user, email, rawToken);
  } catch (error) {
    user.pendingEmail = '';
    user.pendingEmailTokenHash = undefined;
    user.pendingEmailExpiresAt = null;
    await user.save();
    throw error;
  }
  res.json({ message: `A confirmation link has been sent to ${email}. Your current email remains active until you confirm.` });
}));

router.get('/confirm-email-change', asyncHandler(async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ message: 'This email-change link is invalid.' });
  const hash = createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ pendingEmailTokenHash: hash, pendingEmailExpiresAt: { $gt: new Date() } }).select('+pendingEmail +pendingEmailTokenHash +pendingEmailExpiresAt');
  if (!user || !user.pendingEmail) return res.status(400).json({ message: 'This email-change link has expired or already been used.' });
  const oldEmail = user.email;
  if (await User.exists({ email: user.pendingEmail, _id: { $ne: user._id } })) return res.status(409).json({ message: 'That email address is no longer available. Request another change.' });
  user.email = user.pendingEmail;
  user.emailVerified = true;
  user.pendingEmail = '';
  user.pendingEmailTokenHash = undefined;
  user.pendingEmailExpiresAt = null;
  await user.save();
  sendEmailChangedNotice(user, oldEmail, user.email).catch((error) => console.error('Email-change notice failed:', error.message));
  res.json({ message: 'Your email address has been changed successfully.' });
}));

router.get('/me', protect, (req, res) => res.json({ user: publicUser(req.user) }));
router.post('/logout', (_req, res) => {
  res.clearCookie('mf_token', { httpOnly: true, sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.json({ message: 'Signed out.' });
});

export default router;
