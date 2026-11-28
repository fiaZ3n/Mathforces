import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, LoaderCircle } from 'lucide-react';
import api from '../api/client';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ loading: true, message: 'Verifying your email…', ok: false });
  useEffect(() => {
    const token = params.get('token');
    if (!token) { setState({ loading: false, message: 'The verification link is missing its token.', ok: false }); return; }
    api.get('/auth/verify-email', { params: { token } }).then(({ data }) => setState({ loading: false, message: data.message, ok: true })).catch((error) => setState({ loading: false, message: error.message || 'Verification failed.', ok: false }));
  }, [params]);
  const Icon = state.loading ? LoaderCircle : state.ok ? CheckCircle2 : AlertCircle;
  return <main className="auth-page"><div className="auth-background"/><Link to="/" className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</Link><section className="auth-card"><Icon size={34} className={state.ok ? 'success-icon' : ''}/><h1>{state.loading ? 'One moment…' : state.ok ? 'Email verified.' : 'Verification issue'}</h1><p className="auth-subtitle">{state.message}</p>{!state.loading && <Link className="button button-primary button-wide" to="/login">Continue to sign in</Link>}</section></main>;
}
