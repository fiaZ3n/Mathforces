import { useState } from 'react';
import { LoaderCircle, Search, X, CheckCircle2, AlertCircle } from 'lucide-react';

export function PageLoader() {
  return <div className="page-loader"><LoaderCircle className="spin" size={24} /><span>Preparing your workspace…</span></div>;
}

export function PageHeading({ eyebrow, title, subtitle, action }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

export function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={`panel ${className}`}><div className="panel-head">{title && <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>}{action}</div>{children}</section>;
}

export function StatCard({ icon: Icon, label, value, detail, tint = 'lavender' }) {
  return <div className="stat-card"><div className={`stat-icon ${tint}`}>{Icon && <Icon size={21} />}</div><div><span>{label}</span><strong>{value ?? '—'}</strong>{detail && <small>{detail}</small>}</div></div>;
}

export function Avatar({ user, size = 'md' }) {
  const src = user?.avatarUrl || `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(user?.username || 'mathforces')}`;
  return <img className={`avatar avatar-${size}`} src={src} alt={`${user?.username || 'Member'} avatar`} />;
}

export function Badge({ children, tone = 'default' }) { return <span className={`badge badge-${tone}`}>{children}</span>; }

export function EmptyState({ title = 'Nothing here yet', text = 'When something is added, it will appear here.' }) {
  return <div className="empty-state"><div className="empty-orbit">Σ</div><h3>{title}</h3><p>{text}</p></div>;
}

export function ErrorNotice({ message, onClose }) {
  if (!message) return null;
  return <div className="notice notice-error"><AlertCircle size={16} /><span>{message}</span>{onClose && <button className="icon-button" onClick={onClose}><X size={15} /></button>}</div>;
}

export function SuccessNotice({ message }) {
  if (!message) return null;
  return <div className="notice notice-success"><CheckCircle2 size={16} /><span>{message}</span></div>;
}

export function SearchBox({ value, onChange, placeholder = 'Search problems, contests, topics…' }) {
  return <label className="search-box"><Search size={17} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></label>;
}

export function useNotice() {
  const [notice, setNotice] = useState({ error: '', success: '' });
  return {
    notice,
    fail: (error) => setNotice({ error: error?.message || String(error), success: '' }),
    succeed: (success) => setNotice({ error: '', success }),
    clear: () => setNotice({ error: '', success: '' }),
    view: <>{notice.error && <ErrorNotice message={notice.error} onClose={() => setNotice({ error: '', success: '' })} />}{notice.success && <SuccessNotice message={notice.success} />}</>,
  };
}
