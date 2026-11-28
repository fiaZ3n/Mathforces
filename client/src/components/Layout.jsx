import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  House, BookOpen, Trophy, MessageSquareText, Medal, FileText, UserRound, Settings,
  Bell, Search, ChevronDown, Menu, X, PlusCircle, Shield, Compass, LogOut, Sparkles, Globe2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './UI';
import api from '../api/client';

const mainLinks = [
  { to: '/app', label: 'Home', icon: House },
  { to: '/app/questions', label: 'Problems', icon: BookOpen },
  { to: '/app/contests', label: 'Contests & Exams', icon: Trophy },
  { to: '/app/leaderboard', label: 'Leaderboard', icon: Medal },
  { to: '/app/discussions', label: 'Discussion', icon: MessageSquareText },
  { to: '/app/resources', label: 'Explore & Learn', icon: Compass },
  { to: '/app/olympiad', label: 'Olympiad Archive', icon: Globe2 },
];
const accountLinks = [
  { to: '/app/submissions', label: 'My Submissions', icon: FileText },
  { to: '/app/contributions', label: 'Contributions', icon: PlusCircle },
  { to: '/app/profile', label: 'Profile', icon: UserRound },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/notifications').then(({ data }) => setUnread(data.unreadCount || 0)).catch(() => {});
    const heartbeat = window.setInterval(() => { if (document.visibilityState === 'visible') api.post('/users/me/activity', { seconds: 60 }).catch(() => {}); }, 60_000);
    return () => window.clearInterval(heartbeat);
  }, []);

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const navContent = (
    <>
      <NavLink to="/app" className="brand" onClick={() => setMobileOpen(false)}>
        <span className="brand-mark">Σ</span><span>Mathforces</span>
      </NavLink>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="side-nav">
        {mainLinks.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/app'} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
      </nav>
      <div className="nav-caption nav-caption-spaced">YOUR SPACE</div>
      <nav className="side-nav">
        {accountLinks.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
        {user?.role === 'admin' && <NavLink to="/app/admin" onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Shield size={18} /><span>Admin studio</span></NavLink>}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-promo"><div className="promo-orbit">Σ</div><p>Think clearly.<br />Prove boldly.<br />Learn together.<br />Go further.</p><Sparkles size={15} className="promo-spark" /></div>
        <div className="sidebar-footnote">A place for curious minds.</div>
      </div>
    </>
  );

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>{navContent}</aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="main-shell">
      <header className="topbar">
        <button className="mobile-menu icon-button" onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle navigation">{mobileOpen ? <X size={20} /> : <Menu size={20} />}</button>
        <div className="global-search"><Search size={17} /><input placeholder="Search problems, contests, topics…" onKeyDown={(e) => e.key === 'Enter' && navigate(`/app/questions?search=${encodeURIComponent(e.currentTarget.value)}`)} /><kbd>⌘ K</kbd></div>
        <div className="topbar-actions">
          <button className="icon-button notification-button" aria-label="Notifications" onClick={() => navigate('/app/notifications')}><Bell size={19} />{unread > 0 && <i />}</button>
          <div className="user-menu-wrap">
            <button className="user-menu" onClick={() => setMenuOpen((v) => !v)}><Avatar user={user} /><span>{user?.username}</span><ChevronDown size={15} /></button>
            {menuOpen && <div className="user-dropdown"><button onClick={() => { navigate('/app/profile'); setMenuOpen(false); }}><UserRound size={15} /> My profile</button><button onClick={() => { navigate('/app/settings'); setMenuOpen(false); }}><Settings size={15} /> Account settings</button><button onClick={handleLogout}><LogOut size={15} /> Sign out</button></div>}
          </div>
        </div>
      </header>
      <main className="main-content"><Outlet /></main>
      <footer className="site-footer"><span>© {new Date().getFullYear()} Mathforces</span><nav><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link><Link to="/community-guidelines">Guidelines</Link></nav><span>Think deeply. Go beyond.</span></footer>
    </div>
  </div>;
}
