import { Link } from 'react-router-dom';
import { ArrowLeft, Orbit } from 'lucide-react';
export default function NotFound() { return <div className="auth-page"><div className="auth-background" /><div className="not-found-card"><Orbit size={32} /><div className="eyebrow">404 · LOST IN THE ORBIT</div><h1>This page isn't here.</h1><p>The link may be broken, or the page may have moved.</p><Link to="/" className="button button-primary"><ArrowLeft size={16} /> Return to Mathforces</Link></div></div>; }
