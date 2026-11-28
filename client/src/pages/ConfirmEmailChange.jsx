import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, LoaderCircle } from 'lucide-react';
import api from '../api/client';

export default function ConfirmEmailChange() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ loading: true, message: 'Confirming your new email address…', ok: false });
  useEffect(() => {
    const token = params.get('token');
    if (!token) { setState({ loading: false, message: 'The email-change link is missing its token.', ok: false }); return; }
    api.get('/auth/confirm-email-change', { params: { token } })
      .then(({ data }) => setState({ loading: false, message: data.message, ok: true }))
      .catch((error) => setState({ loading: false, message: error.message || 'Email change could not be confirmed.', ok: false }));
  }, [params]);
  const Icon = state.loading ? LoaderCircle : state.ok ? CheckCircle2 : AlertCircle;
  return <main className="auth-page"><div className="auth-background"/><Link to="/" className="auth-brand"><span className="brand-mark">Σ</span> Mathforces</Link><section className="auth-card"><Icon size={34} className={state.ok ? 'success-icon' : ''}/><h1>{state.loading ? 'One moment…' : state.ok ? 'Email updated.' : 'Confirmation issue'}</h1><p className="auth-subtitle">{state.message}</p>{!state.loading && <Link className="button button-primary button-wide" to="/app/settings">Return to settings</Link>}</section></main>;
}
