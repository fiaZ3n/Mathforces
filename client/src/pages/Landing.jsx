import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, BrainCircuit, BarChart3, Menu, X, ShieldCheck, Sparkles, Trophy, UsersRound } from 'lucide-react';

const features = [
  { icon: BookOpen, title: 'A focused problem library', text: 'Explore curated questions across geometry, number theory, algebra, combinatorics, and more.' },
  { icon: Trophy, title: 'Contests & examinations', text: 'Join timed events, submit written work or answer sheets, and follow published results.' },
  { icon: BrainCircuit, title: 'A community that explains', text: 'Ask for hints, compare proofs, discuss mistakes, and learn from different approaches.' },
  { icon: BarChart3, title: 'Progress that means something', text: 'Build a record of solved problems, contest performance, contributions, and milestones.' },
];

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return <div className="landing-page">
    <header className="landing-nav"><Link to="/" className="brand" onClick={closeMenu}><span className="brand-mark">Σ</span><span>Mathforces</span></Link><button className="landing-menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="landing-main-navigation" onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button><nav id="landing-main-navigation" className={menuOpen ? 'is-open' : ''} aria-label="Main navigation"><Link to="/" onClick={closeMenu}>Home</Link><Link to="/app/contests" onClick={closeMenu}>Contests</Link><Link to="/app/questions" onClick={closeMenu}>Problems</Link><Link to="/app/olympiad" onClick={closeMenu}>Olympiad Archive</Link><a href="#features" onClick={closeMenu}>Explore</a><a href="#how-it-works" onClick={closeMenu}>How it works</a><Link to="/community-guidelines" onClick={closeMenu}>Community</Link></nav><div className="landing-nav-actions"><Link className="landing-signin" to="/login">Sign in</Link><Link className="button button-primary" to="/register">Join Mathforces <ArrowRight size={16} /></Link></div></header>
    <main>
      <section className="landing-hero"><div className="landing-hero-bg" /><div className="landing-hero-copy"><div className="eyebrow"><Sparkles size={13} /> SOLVE · COMPETE · IMPROVE · GO BEYOND</div><h1>The only way to learn<br /><em>mathematics is to do</em><br /><em>mathematics.</em></h1><p>Think through challenging problems, compete in meaningful events, and grow alongside a community that loves mathematics.</p><div className="landing-hero-actions"><Link className="button button-primary button-large" to="/register">Start your journey <ArrowRight size={17} /></Link><Link className="button button-ghost button-large" to="/login">I already have an account</Link></div><div className="landing-trust"><span><ShieldCheck size={15} /> Student-first learning</span><span><UsersRound size={15} /> Community powered</span></div></div><div className="landing-orbit-note"><span>Σ</span><p>Better problems.<br />Deeper thinking.<br />Further horizons.</p></div></section>
      <section className="landing-feature-intro" id="features"><div><div className="eyebrow">A PLACE TO THINK BIGGER</div><h2>Everything for your<br /><em>mathematical journey.</em></h2></div><p>From your first solution to your strongest proof, Mathforces brings practice, competition, and community into one focused space.</p></section>
      <section className="landing-feature-grid">{features.map(({ icon: Icon, title, text }, index) => <article className="landing-feature-card" key={title}><div className="landing-feature-icon"><Icon size={21} /></div><span className="landing-feature-index">0{index + 1}</span><h3>{title}</h3><p>{text}</p></article>)}</section>
      <section className="landing-cta" id="how-it-works"><div><div className="eyebrow">YOUR NEXT IDEA STARTS HERE</div><h2>Make every solution<br />count.</h2><p>Create your profile, find your next challenge, and keep moving forward—one problem at a time.</p></div><Link to="/register" className="button button-primary button-large">Create your free account <ArrowRight size={17} /></Link></section>
    </main>
    <footer className="landing-footer"><Link to="/" className="brand"><span className="brand-mark">Σ</span><span>Mathforces</span></Link><p>Think deeply. Go beyond.</p><nav><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link><Link to="/community-guidelines">Guidelines</Link></nav><small>© {new Date().getFullYear()} Mathforces. Built for curious minds.</small></footer>
  </div>;
}
