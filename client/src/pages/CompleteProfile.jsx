import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorNotice } from '../components/UI';

export default function CompleteProfile() {
  const { user, setUser, signOut } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', username: user?.username || '', institution: user?.institution || '', phone: user?.phone || '', gender: user?.gender || 'Prefer not to say', department: user?.department || '', acceptedTerms: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { const { data } = await api.patch('/users/me/profile', form); setUser(data.user); navigate('/app'); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <div className="auth-page"><div className="auth-background" /><div className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</div><div className="auth-card auth-card-wide"><div className="auth-eyebrow"><CheckCircle2 size={14} /> ONE LAST STEP</div><h1>Complete your profile.</h1><p className="auth-subtitle">Your Google sign-in is complete. Add these required details before entering the Mathforces community.</p><div className="onboarding-note"><ShieldCheck size={16} /><span>Your Google email is already verified. We only need your academic profile and contact details.</span></div><ErrorNotice message={error} />
    <form onSubmit={submit} className="form-grid">
      <label className="field"><span>Full name</span><input name="name" value={form.name} onChange={change} required /></label>
      <label className="field"><span>Username</span><input name="username" value={form.username} onChange={change} pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" required /></label>
      <label className="field"><span>Verified Google email</span><input value={user?.email || ""} readOnly aria-readonly="true" /></label>
      <label className="field"><span>Institution</span><input name="institution" value={form.institution} onChange={change} placeholder="University / school" required /></label>
      <label className="field"><span>Phone number</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={change} placeholder="+8801XXXXXXXXX" required /></label>
      <label className="field"><span>Gender</span><select name="gender" value={form.gender} onChange={change}><option>Prefer not to say</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Other</option></select></label>
      <label className="field"><span>Department</span><input name="department" value={form.department} onChange={change} placeholder="e.g. CSE, Mathematics" required /></label>
      <label className="check-row form-span legal-consent"><input type="checkbox" name="acceptedTerms" checked={form.acceptedTerms} onChange={(e) => setForm((v) => ({ ...v, acceptedTerms: e.target.checked }))} required /><span>I agree to the <Link to="/terms">Terms of Service</Link> and have read the <Link to="/privacy">Privacy Policy</Link>.</span></label>
      <div className="form-span"><button className="button button-primary button-wide" disabled={busy || !form.acceptedTerms}>{busy ? 'Saving…' : 'Complete profile'} <ArrowRight size={17} /></button></div>
    </form><button className="text-button auth-bottom" onClick={async () => { await signOut(); navigate('/login'); }}>Sign out instead</button>
  </div></div>;
}
