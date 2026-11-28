import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, UserRoundPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ErrorNotice } from '../components/UI';

const initial = { name: '', username: '', email: '', institution: '', phone: '', gender: 'Prefer not to say', department: '', password: '', acceptedTerms: false };

export default function Register() {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const { register } = useAuth();
  const change = (e) => setForm((current) => ({ ...current, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { const result = await register(form); setSuccess(result.message || 'Account created. Verify your email before signing in.'); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <div className="auth-page"><div className="auth-background" /><Link to="/" className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</Link>
    <div className="auth-card auth-card-wide"><div className="auth-eyebrow"><UserRoundPlus size={14} /> JOIN THE COMMUNITY</div><h1>Create your account.</h1><p className="auth-subtitle">A profile for your ideas, solutions, and progress.</p>
      <ErrorNotice message={error} />
      {success && <div className="success-notice" role="status"><strong>Check your inbox</strong><p>{success}</p><Link to="/login">Go to sign in</Link></div>}
      <form onSubmit={submit} className="form-grid" hidden={Boolean(success)}>
        <label className="field"><span>Full name *</span><input name="name" value={form.name} onChange={change} placeholder="Your name" required /></label>
        <label className="field"><span>Username *</span><input name="username" value={form.username} onChange={change} placeholder="e.g. infinity_math" pattern="[A-Za-z0-9_]{3,24}" required /></label>
        <label className="field"><span>Email *</span><input name="email" type="email" value={form.email} onChange={change} placeholder="you@example.com" required /></label>
        <label className="field"><span>Phone number *</span><input name="phone" value={form.phone} onChange={change} placeholder="+8801XXXXXXXXX" required /></label>
        <label className="field"><span>Institution *</span><input name="institution" value={form.institution} onChange={change} placeholder="University / school" required /></label>
        <label className="field"><span>Department *</span><input name="department" value={form.department} onChange={change} placeholder="e.g. CSE, Mathematics" required /></label>
        <label className="field"><span>Gender *</span><select name="gender" value={form.gender} onChange={change}><option>Prefer not to say</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Other</option></select></label>
        <label className="field"><span>Password *</span><input name="password" type="password" value={form.password} onChange={change} minLength={8} placeholder="At least 8 characters" required /></label>
        <label className="check-row form-span legal-consent"><input type="checkbox" name="acceptedTerms" checked={form.acceptedTerms} onChange={(e) => setForm((v) => ({ ...v, acceptedTerms: e.target.checked }))} required /><span>I agree to the <Link to="/terms">Terms of Service</Link> and have read the <Link to="/privacy">Privacy Policy</Link>.</span></label>
        <div className="form-span"><button className="button button-primary button-wide" disabled={busy || !form.acceptedTerms}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={17} /></button></div>
      </form>
      <p className="auth-note">A random profile picture is assigned automatically. You can change it any time in settings.</p>
      <div className="auth-bottom">Already have an account? <Link to="/login">Sign in</Link></div>
    </div><div className="auth-footnote">SOLVE · COMPETE · IMPROVE · BEYOND BOUNDARIES</div></div>;
}
