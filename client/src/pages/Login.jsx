import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { ArrowRight, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ErrorNotice } from '../components/UI';
import api from '../api/client';

function GoogleSignInButton({ onSuccess, onError, disabled }) {
  const beginGoogleLogin = useGoogleLogin({
    flow: 'auth-code',
    ux_mode: 'popup',
    scope: 'openid profile email',
    onSuccess,
    onError: (response) => onError(response.error_description || response.error || 'Google authorization failed.'),
    onNonOAuthError: (error) => onError(
      error.type === 'popup_closed' ? 'Google sign-in window was closed before completion.' :
      error.type === 'popup_failed_to_open' ? 'Your browser blocked the Google sign-in popup. Allow popups and try again.' :
      'Google sign-in could not open. Check your browser popup/privacy settings and try again.'
    ),
  });

  return <button type="button" className="google-oauth-button" onClick={() => beginGoogleLogin()} disabled={disabled}>
    <span className="google-g-mark" aria-hidden="true">G</span>
    Continue with Google
  </button>;
}

export default function Login() {
  const { signIn, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendEmail, setResendEmail] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const go = (user) => navigate(user.emailVerified === false ? '/verify-required' : user.profileCompleted ? (location.state?.from || '/app') : '/complete-profile', { replace: true });

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { const user = await signIn(form.identifier, form.password); go(user); }
    catch (err) { setError(err.message); if (err.emailVerificationRequired) setResendEmail(err.email || (form.identifier.includes('@') ? form.identifier : '')); }
    finally { setBusy(false); }
  };

  const google = async (response) => {
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/auth/google', { code: response.code }, {
        headers: { 'X-Requested-With': 'XmlHttpRequest' },
      });
      const user = data.user;
      setUser(user);
      go(user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return <div className="auth-page">
    <div className="auth-background" />
    <Link to="/" className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</Link>
    <div className="auth-card">
      <div className="auth-eyebrow"><Sparkles size={14} /> YOUR NEXT PROOF STARTS HERE</div>
      <h1>Welcome back.</h1><p className="auth-subtitle">Sign in to continue your mathematical journey.</p>
      <ErrorNotice message={error} />
      {error && error.toLowerCase().includes('verify your email') && <div className="verification-resend"><label className="field"><span>Email address for verification</span><input type="email" value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} placeholder="you@example.com" required /></label><button type="button" className="button button-secondary button-wide" disabled={busy || !resendEmail.includes('@')} onClick={async () => { setBusy(true); setResendMessage(''); try { const { data } = await api.post('/auth/resend-verification', { email: resendEmail }); setResendMessage(data.message); } catch (err) { setResendMessage(err.message); } finally { setBusy(false); } }}>Resend verification email</button>{resendMessage && <p role="status">{resendMessage}</p>}</div>}
      <form onSubmit={submit} className="form-stack">
        <label className="field"><span>Username or email</span><div className="input-wrap"><Mail size={17} /><input value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} autoComplete="username" placeholder="infinity_math or you@example.com" required /></div></label>
        <label className="field"><span>Password</span><div className="input-wrap"><LockKeyhole size={17} /><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" placeholder="Your password" required /></div></label>
        <button className="button button-primary button-wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button>
      </form>
      <div className="auth-divider"><span />or continue with<span /></div>
      <div className="google-wrap">{import.meta.env.VITE_GOOGLE_CLIENT_ID ? <GoogleSignInButton onSuccess={google} onError={setError} disabled={busy} /> : <span className="google-unavailable">Set VITE_GOOGLE_CLIENT_ID in the project-root .env to enable Google sign-in.</span>}</div>
      <div className="auth-bottom">New to Mathforces? <Link to="/register">Create an account</Link></div>
    </div>
    <div className="auth-footnote">SOLVE · COMPETE · IMPROVE · BEYOND BOUNDARIES</div>
  </div>;
}
