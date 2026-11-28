import User from '../models/User.js';
import { randomAvatar } from './avatars.js';

function readAdminConfig() {
  if (process.env.ADMIN_ACCOUNTS) {
    try {
      const parsed = JSON.parse(process.env.ADMIN_ACCOUNTS);
      if (!Array.isArray(parsed)) throw new Error('ADMIN_ACCOUNTS must be a JSON array.');
      return parsed;
    } catch (error) {
      throw new Error(`Could not parse ADMIN_ACCOUNTS: ${error.message}`);
    }
  }
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    return [{
      name: process.env.ADMIN_NAME || 'Mathforces Administrator',
      username: process.env.ADMIN_USERNAME || process.env.ADMIN_EMAIL.split('@')[0],
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      institution: process.env.ADMIN_INSTITUTION || 'Mathforces',
      phone: process.env.ADMIN_PHONE || '',
      gender: 'Prefer not to say',
      department: 'Administration',
    }];
  }
  return [];
}

export async function bootstrapAdmins() {
  const accounts = readAdminConfig();
  if (!accounts.length) {
    console.warn('No ADMIN_ACCOUNTS configured. Add admin credentials to the environment before production deployment.');
    return;
  }
  let created = 0;
  for (const account of accounts) {
    const email = String(account.email || '').trim().toLowerCase();
    const username = String(account.username || '').trim().toLowerCase();
    const password = String(account.password || '');
    if (!email || !username || !account.name || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error(`Invalid admin configuration for ${email || username || 'an unknown account'}; name, username, email and a password between 10 characters and 72 UTF-8 bytes are required.`);
    }
    const exists = await User.findOne({ $or: [{ email }, { username }] });
    if (exists) {
      if (exists.role !== 'admin') {
        console.warn(`Admin bootstrap skipped for ${email}: an account with that email/username already exists but is not an admin.`);
      }
      continue;
    }
    await User.create({
      name: account.name,
      username,
      email,
      password,
      institution: account.institution || 'Mathforces',
      phone: account.phone || '',
      gender: account.gender || 'Prefer not to say',
      department: account.department || 'Administration',
      role: 'admin',
      avatarUrl: randomAvatar(username),
      profileCompleted: true,
      emailVerified: true,
    });
    created += 1;
  }
  console.log(created ? `Bootstrapped ${created} administrator account(s).` : 'Administrator accounts already exist; no credentials were changed.');
}
