import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, BookOpen, CalendarDays, Edit3, Medal, Trophy, UserRound, Sparkles } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, EmptyState, PageHeading, Panel, StatCard } from '../components/UI';

export default function Profile() {
  const { username: paramUsername } = useParams();
  const { user: me } = useAuth();
  const username = paramUsername || me?.username;
  const isMine = username === me?.username;
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!username) return;
    api.get(isMine ? '/users/me' : `/users/${username}`).then(({ data }) => setProfile(data.user)).catch((e) => setError(e.message));
    if (isMine) api.get('/users/me/stats').then(({ data }) => setStats(data.stats)).catch(() => {});
  }, [username, isMine]);
  if (error) return <Panel><EmptyState title="Profile unavailable" text={error} /></Panel>;
  if (!profile) return <Panel><EmptyState title="Loading profile" /></Panel>;
  const points = profile.points || 0;
  const badge = points >= 2500 ? 'Epic' : points >= 1200 ? 'Elite' : points >= 500 ? 'Rising' : points >= 100 ? 'Newbie' : 'Rookie';
  return <div className="page-stack"><div className="profile-banner"><div className="profile-identity"><Avatar user={profile} size="xl" /><div><div className="profile-name-row"><h1>{profile.name}</h1>{isMine && <Link to="/app/settings" className="icon-button"><Edit3 size={16} /></Link>}</div><strong>@{profile.username}</strong><p>{profile.bio || 'Aspiring problem solver · Mathematics learner · Community member'}</p><div className="profile-tags"><Badge tone="violet">{badge}</Badge>{profile.institution && <span>{profile.institution}</span>}{profile.department && <span>{profile.department}</span>}</div></div></div><div className="profile-banner-quote">“Small progress<br />is still progress.”</div></div>
    <div className="stats-grid"><StatCard icon={BookOpen} label="Problems solved" value={profile.solvedProblems || 0} tint="blue" /><StatCard icon={Trophy} label="Contests joined" value={profile.contestsParticipated || 0} tint="pink" /><StatCard icon={Medal} label="Mathforces points" value={points.toLocaleString()} detail={`${badge} badge`} tint="lavender" /><StatCard icon={CalendarDays} label="Member since" value={new Date(profile.createdAt).toLocaleDateString('en', { month: 'short', year: 'numeric' })} tint="mint" /></div>
    <div className="dashboard-columns"><Panel title="About" subtitle="A little about this learner"><div className="about-list"><div><UserRound size={17} /><span>{profile.institution || 'Institution not added'}</span></div><div><Sparkles size={17} /><span>{profile.department || 'Department not added'}</span></div><div><Medal size={17} /><span>{stats?.contributionCount ?? profile.contributionPoints ?? 0} contribution points</span></div></div></Panel><Panel title="Progress snapshot" subtitle="Mathforces community standing"><div className="profile-points"><strong>{points.toLocaleString()}</strong><span>Total points</span><div className="progress-track"><span style={{ width: `${Math.min(100, (points % 500) / 5)}%` }} /></div><small>{500 - (points % 500)} points to the next 500-point milestone</small></div>{isMine && <Link to="/app/submissions" className="button button-ghost button-wide">View my submissions <ArrowUpRight size={15} /></Link>}</Panel></div>
  </div>;
}
