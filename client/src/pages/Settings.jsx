import { useRef, useState } from 'react';
import { Camera, RefreshCw, Save, ShieldCheck, Mail, LockKeyhole } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, ErrorNotice, PageHeading, Panel, SuccessNotice } from '../components/UI';

export default function Settings() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', username: user?.username || '', email: user?.email || '', institution: user?.institution || '', phone: user?.phone || '', gender: user?.gender || 'Prefer not to say', department: user?.department || '', bio: user?.bio || '', profileVisibility: user?.profileVisibility || 'public' });
  const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const [newEmail, setNewEmail] = useState(''); const [emailBusy, setEmailBusy] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' }); const [passwordBusy, setPasswordBusy] = useState(false);
  const fileRef = useRef(null);
  const change = (e) => setForm((v) => ({ ...v, [e.target.name]: e.target.value }));
  const save = async (e) => { e.preventDefault(); setError(''); setSuccess(''); setBusy(true); try { const { data } = await api.patch('/users/me/profile', form); setUser(data.user); setSuccess('Your profile settings have been saved.'); } catch (e2) { setError(e2.message); } finally { setBusy(false); } };
  const upload = async (file) => { if (!file) return; setError(''); setSuccess(''); const formData = new FormData(); formData.append('avatar', file); try { const { data } = await api.post('/users/me/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } }); setUser(data.user); setSuccess('Profile picture updated and stored in Cloudinary.'); } catch (e) { setError(e.message); } };
  const randomize = async () => { try { const { data } = await api.post('/users/me/avatar/random'); setUser(data.user); setSuccess('A new random avatar has been assigned.'); } catch (e) { setError(e.message); } };
  const requestEmailChange = async (e) => { e.preventDefault(); setError(''); setSuccess(''); setEmailBusy(true); try { const { data } = await api.post('/auth/request-email-change', { email: newEmail }); setSuccess(data.message); setNewEmail(''); } catch (e2) { setError(e2.message); } finally { setEmailBusy(false); } };
  const changePassword = async (e) => { e.preventDefault(); setError(''); setSuccess(''); if (passwordForm.newPassword !== passwordForm.confirmPassword) return setError('The new passwords do not match.'); setPasswordBusy(true); try { const { data } = await api.post('/auth/change-password', { currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword }); setSuccess(data.message); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); } catch (e2) { setError(e2.message); } finally { setPasswordBusy(false); } };
  return <div className="page-stack"><PageHeading eyebrow="YOUR ACCOUNT" title="Settings" subtitle="Manage your profile information, privacy, and appearance." />
    <ErrorNotice message={error} /><SuccessNotice message={success} />
    <Panel title="Profile picture" subtitle="Upload a photo or generate a new avatar"><div className="avatar-settings"><Avatar user={user} size="xl" /><div><strong>{user?.username}</strong><p>Uploaded images are stored securely in Cloudinary. Generated avatars use a random illustration.</p><div className="button-row"><button className="button button-primary" onClick={() => fileRef.current?.click()}><Camera size={16} /> Upload photo</button><input ref={fileRef} type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0])} /><button className="button button-ghost" onClick={randomize}><RefreshCw size={15} /> Random avatar</button></div></div></div></Panel>
    <Panel title="Personal information" subtitle="Your public profile details and account contact information"><form onSubmit={save} className="form-grid">
      <label className="field"><span>Full name</span><input name="name" value={form.name} onChange={change} required /></label>
      <label className="field"><span>Username</span><input name="username" value={form.username} onChange={change} required /></label>
      <label className="field"><span>Email address</span><input type="email" name="email" value={form.email} readOnly aria-readonly="true" /><small>Change your email using the secure confirmation process below.</small></label>
      <label className="field"><span>Phone number</span><input name="phone" value={form.phone} onChange={change} /></label>
      <label className="field"><span>Institution</span><input name="institution" value={form.institution} onChange={change} /></label>
      <label className="field"><span>Department</span><input name="department" value={form.department} onChange={change} /></label>
      <label className="field"><span>Gender</span><select name="gender" value={form.gender} onChange={change}><option>Prefer not to say</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Other</option></select></label>
      <label className="field"><span>Profile visibility</span><select name="profileVisibility" value={form.profileVisibility} onChange={change}><option value="public">Public — visible to the community</option><option value="private">Private — only visible to you</option></select></label>
      <label className="field form-span"><span>Bio</span><textarea name="bio" value={form.bio} onChange={change} maxLength={300} rows={3} placeholder="A sentence about your mathematical interests…" /></label>
      <div className="form-span form-end"><span className="privacy-note"><ShieldCheck size={15} /> Your phone number and email are never shown on public profiles.</span><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'} <Save size={15} /></button></div>
    </form></Panel>
    <Panel title="Change email address" subtitle="We will send a secure confirmation link to your new address. Your current email stays active until you confirm.">
      <form onSubmit={requestEmailChange} className="form-grid">
        <label className="field form-span"><span>New email address</span><input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>
        <div className="form-span form-end"><span className="privacy-note"><Mail size={15} /> Confirmation link expires after the configured time.</span><button className="button button-primary" disabled={emailBusy || !newEmail.trim()}>{emailBusy ? 'Sending…' : 'Send confirmation'} <Mail size={15} /></button></div>
      </form>
    </Panel>
    <Panel title="Change password" subtitle="Use a unique password you do not use on other websites.">
      <form onSubmit={changePassword} className="form-grid">
        <label className="field"><span>Current password</span><input type="password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm((v) => ({ ...v, currentPassword: e.target.value }))} autoComplete="current-password" required /></label>
        <label className="field"><span>New password</span><input type="password" minLength={8} maxLength={72} value={passwordForm.newPassword} onChange={(e) => setPasswordForm((v) => ({ ...v, newPassword: e.target.value }))} autoComplete="new-password" required /></label>
        <label className="field"><span>Confirm new password</span><input type="password" minLength={8} maxLength={72} value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm((v) => ({ ...v, confirmPassword: e.target.value }))} autoComplete="new-password" required /></label>
        <div className="form-span form-end"><span className="privacy-note"><LockKeyhole size={15} /> Your password is hashed before it is stored.</span><button className="button button-primary" disabled={passwordBusy}>{passwordBusy ? 'Updating…' : 'Update password'} <Save size={15} /></button></div>
      </form>
    </Panel>
  </div>;
}
