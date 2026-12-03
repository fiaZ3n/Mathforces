import { Resend } from 'resend';

let client;
function getClient() {
  if (!process.env.RESEND_API_KEY) throw new Error('Email delivery is not configured. Add RESEND_API_KEY to the backend environment.');
  if (!client) client = new Resend(process.env.RESEND_API_KEY);
  return client;
}
const from = () => process.env.RESEND_FROM_EMAIL || 'Mathforces <onboarding@resend.dev>';
const brand = '#c9c0e8';
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baseUrl = () => (process.env.EMAIL_VERIFICATION_URL || String(process.env.CLIENT_URL || 'http://localhost:8080').split(',')[0]).trim().replace(/\/$/, '');
function shell({ eyebrow = 'ACCOUNT SECURITY', title, intro, body, footer = 'If you did not make this change, secure your account immediately.' }) {
  return `<!doctype html><html><body style="margin:0;background:#0c0d10;padding:32px 12px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#f3f2ef"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#17191f;border:1px solid #343740;border-radius:18px;overflow:hidden"><tr><td style="padding:28px 34px;border-bottom:1px solid #343740"><div style="font-size:13px;letter-spacing:3px;font-weight:800;color:${brand}">Σ MATHFORCES</div><div style="font-size:10px;letter-spacing:2px;color:#8f96a3;margin-top:8px">${eyebrow}</div></td></tr><tr><td style="padding:36px 34px 24px"><h1 style="font-size:27px;line-height:1.25;margin:0 0 14px;color:#fff">${title}</h1><p style="font-size:15px;line-height:1.75;color:#c4c8d0;margin:0 0 22px">${intro}</p>${body}<p style="font-size:12px;line-height:1.7;color:#8f96a3;margin:28px 0 0">${footer}</p></td></tr><tr><td style="padding:20px 34px;border-top:1px solid #343740;color:#818895;font-size:11px;line-height:1.6">Mathforces · Solve · Compete · Improve · Beyond Boundaries<br>This is an automated security message. Please do not reply.</td></tr></table></td></tr></table></body></html>`;
}
const button = (url, label) => `<p style="margin:28px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#f3f2ef;color:#17191f;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:9px">${escapeHtml(label)}</a></p>`;
async function send({ to, subject, html, text }) {
  const { data, error } = await getClient().emails.send({ from: from(), to: Array.isArray(to) ? to : [to], subject, html, text });
  if (error) throw new Error(error.message || 'Resend could not send the email.');
  return data;
}
export async function sendVerificationEmail(user, token) {
  const link = `${baseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  const hours = Number(process.env.EMAIL_VERIFICATION_HOURS || 24);
  return send({ to: user.email, subject: 'Verify your Mathforces email address', html: shell({ eyebrow: 'WELCOME TO THE COMMUNITY', title: `Welcome, ${escapeHtml(user.name)}.`, intro: 'One quick step before you start solving, competing and sharing mathematical ideas: verify that this email address belongs to you.', body: button(link, 'Verify email address'), footer: `This secure link expires in ${hours} hours. If you did not create a Mathforces account, you can safely ignore this message.` }), text: `Welcome to Mathforces. Verify your email: ${link}\nThis link expires in ${hours} hours.` });
}
export async function sendVerificationCompletedEmail(user) {
  const link = `${baseUrl()}/login`;
  return send({ to: user.email, subject: 'Your Mathforces email is verified', html: shell({ eyebrow: 'VERIFICATION COMPLETE', title: 'You are all set.', intro: `Hi ${escapeHtml(user.name)}, your email address has been successfully verified. Your Mathforces account is ready to use.`, body: button(link, 'Continue to Mathforces'), footer: 'If you did not verify this address, contact the Mathforces team.' }), text: `Your Mathforces email is verified. Sign in: ${link}` });
}
export async function sendLoginAlert(user, details = {}) {
  const when = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  const rows = [['Time', when], ['Device / browser', details.userAgent || 'Not available'], ['IP address', details.ip || 'Not available'], ['Sign-in method', details.method || 'Password']];
  const detailHtml = `<table role="presentation" style="width:100%;border-collapse:collapse;background:#20232b;border-radius:10px">${rows.map(([k,v]) => `<tr><td style="padding:11px 14px;color:#969daa;font-size:12px;border-bottom:1px solid #343740">${escapeHtml(k)}</td><td style="padding:11px 14px;color:#f3f2ef;font-size:12px;border-bottom:1px solid #343740;word-break:break-word">${escapeHtml(v)}</td></tr>`).join('')}</table>`;
  return send({ to: user.email, subject: 'New sign-in to your Mathforces account', html: shell({ eyebrow: 'NEW SIGN-IN DETECTED', title: 'A new sign-in was detected.', intro: `Hi ${escapeHtml(user.name)}, your Mathforces account was just accessed. If this was you, no action is needed.`, body: detailHtml, footer: 'If this was not you, change your password immediately and contact the Mathforces team.' }), text: `New Mathforces sign-in. Time: ${when}. Device: ${details.userAgent || 'Unknown'}. IP: ${details.ip || 'Unknown'}. If this was not you, change your password.` });
}
export async function sendPasswordChangedEmail(user) {
  return send({ to: user.email, subject: 'Your Mathforces password was changed', html: shell({ eyebrow: 'PASSWORD UPDATED', title: 'Your password has been changed.', intro: `Hi ${escapeHtml(user.name)}, the password for your Mathforces account was successfully updated.`, body: '<div style="padding:16px;background:#20232b;border:1px solid #343740;border-radius:10px;color:#c4c8d0;font-size:13px;line-height:1.7">For your security, you may need to sign in again on other devices.</div>', footer: 'If you did not make this change, reset your password and contact support immediately.' }), text: 'Your Mathforces password was changed. If this was not you, secure your account immediately.' });
}
export async function sendEmailChangeConfirmation(user, newEmail, token) {
  const link = `${baseUrl()}/confirm-email-change?token=${encodeURIComponent(token)}`;
  const hours = Number(process.env.EMAIL_CHANGE_HOURS || 1);
  return send({ to: newEmail, subject: 'Confirm your new Mathforces email address', html: shell({ eyebrow: 'EMAIL CHANGE REQUEST', title: 'Confirm this email address.', intro: `Hi ${escapeHtml(user.name)}, a request was made to change the email on your Mathforces account to <strong style="color:#fff">${escapeHtml(newEmail)}</strong>. Confirm the address to complete the change.`, body: button(link, 'Confirm new email'), footer: `This link expires in ${hours} hour(s). Your current email remains unchanged until confirmation.` }), text: `Confirm your new Mathforces email address: ${link}. Expires in ${hours} hour(s).` });
}
export async function sendEmailChangedNotice(user, oldEmail, newEmail) {
  return send({ to: oldEmail, subject: 'Your Mathforces account email was changed', html: shell({ eyebrow: 'ACCOUNT EMAIL UPDATED', title: 'Your account email was changed.', intro: `The email address on your Mathforces account was changed from ${escapeHtml(oldEmail)} to ${escapeHtml(newEmail)}.`, body: '<p style="color:#c4c8d0;font-size:13px;line-height:1.7">If you requested this change, no further action is needed. If not, contact the Mathforces team immediately.</p>' }), text: `Your Mathforces account email was changed from ${oldEmail} to ${newEmail}. If this was not you, contact support.` });
}

export async function sendPasswordResetEmail(user, token) {
  const link = `${baseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return send({ to: user.email, subject: 'Reset your Mathforces password', html: shell({ eyebrow: 'PASSWORD RECOVERY', title: 'Reset your password.', intro: `Hi ${escapeHtml(user.name)}, we received a request to reset the password for your Mathforces account.`, body: button(link, 'Choose a new password'), footer: 'This one-time link expires in 30 minutes. If you did not request a reset, ignore this email; your password will remain unchanged.' }), text: `Reset your Mathforces password: ${link} (expires in 30 minutes). If you did not request this, ignore this email.` });
}
