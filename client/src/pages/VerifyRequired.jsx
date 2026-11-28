import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function VerifyRequired() {
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  if (loading) return <div className="auth-page">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.emailVerified !== false) return <Navigate to="/app" replace />;
  const resend = async () => { setBusy(true); setError(''); setMessage(''); try { const { data } = await api.post('/auth/resend-verification', { email: user.email }); setMessage(data.message); } catch (err) { setError(err.message); } finally { setBusy(false); } };
  const logout = async () => { try { await api.post('/auth/logout'); window.location.assign('/login'); } catch { window.location.assign('/login'); } };
  return <main className="auth-page"><div className="auth-background"/><Link to="/" className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</Link><section className="auth-card"><div className="auth-eyebrow"><MailCheck size={15}/> ONE LAST STEP</div><h1>Verify your email.</h1><p className="auth-subtitle">You're signed in, but Mathforces is locked until you confirm your email address.</p><div className="verification-address">{user.email}</div><p className="auth-note">Open the verification link we sent you. It expires after the configured verification period. Check your spam folder if you don't see it.</p>{error && <div className="notice notice-error">{error}</div>}{message && <div className="success-notice" role="status">{message}</div>}<button className="button button-primary button-wide" onClick={resend} disabled={busy}>{busy ? 'Sending…' : 'Resend verification email'} <RefreshCw size={15}/></button><button className="button button-ghost button-wide" onClick={logout}>Sign out</button></section></main>;
}
