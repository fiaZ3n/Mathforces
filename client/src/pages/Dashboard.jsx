import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Flame, Medal, Trophy, Sparkles, Target, MessageSquareText, CalendarClock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, EmptyState, PageHeading, Panel, StatCard } from '../components/UI';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [contests, setContests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [leaders, setLeaders] = useState([]);
  useEffect(() => {
    Promise.all([
      api.get('/users/me/stats'), api.get('/contests'), api.get('/questions'), api.get('/leaderboard'),
    ]).then(([s, c, q, l]) => {
      setStats(s.data.stats); setContests(c.data.contests.filter((x) => x.status !== 'ended').slice(0, 3));
      setQuestions(q.data.questions.slice(0, 3)); setLeaders(l.data.leaderboard.slice(0, 5));
    }).catch(() => {});
  }, []);
  return <div className="page-stack">
    <section className="hero-panel">
      <div className="hero-copy"><div className="eyebrow">SOLVE · COMPETE · IMPROVE · BEYOND BOUNDARIES</div><h2>The only way to learn Mathematics<br /><em>Is to do Mathematics</em></h2><p>Welcome back, {user?.name?.split(' ')[0] || user?.username}. Find your next challenge, share an idea, and make progress one problem at a time.</p><div className="hero-actions"><Link to="/app/questions" className="button button-primary">Start solving <ArrowRight size={17} /></Link><Link to="/app/contests" className="button button-ghost"><Trophy size={17} /> Explore contests</Link></div></div>
      <div className="hero-equation">∫<sub>Ω</sub> f(x) dx <span>Σ a<sub>n</sub> = 1</span></div>
      <div className="hero-meta"><div><BookOpen size={17} /><strong>Problem library</strong><span>Ideas worth exploring</span></div><div><Medal size={17} /><strong>Community</strong><span>Think together</span></div></div>
    </section>
    <div className="stats-grid">
      <StatCard icon={BookOpen} label="Problems solved" value={stats?.solvedProblems ?? user?.solvedProblems ?? 0} detail="Across published assessments" tint="blue" />
      <StatCard icon={Target} label="Mathforces points" value={(stats?.points ?? user?.points ?? 0).toLocaleString()} detail={stats?.badge || 'Rookie'} tint="lavender" />
      <StatCard icon={Flame} label="Contests joined" value={stats?.contestsParticipated ?? user?.contestsParticipated ?? 0} detail="Your competition history" tint="pink" />
      <StatCard icon={Sparkles} label="Contributions" value={stats?.contributionCount ?? 0} detail="Published community work" tint="mint" />
    </div>
    <Panel title="Your weekly activity" subtitle="Foreground time in Mathforces and problems solved over the last seven days">
      <div className="activity-legend"><span><i className="legend-active"/> Active minutes</span><span><i className="legend-solved"/> Problems solved</span></div><div className="activity-chart">{(stats?.weeklyActivity || []).map((day) => <div className="activity-day" key={day.date}><div className="activity-bars"><span style={{ height: `${Math.max(3, Math.min(100, day.activeMinutes / 2))}%` }} title={`${day.activeMinutes} active minutes`} /><i style={{ height: `${Math.max(3, Math.min(100, day.solved * 18))}%` }} title={`${day.solved} solved`} /></div><b>{new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })}</b><small>{day.solved} solved</small></div>)}</div>
      <div className="activity-summary"><span>Active time recorded</span><strong>{Math.floor((stats?.activeSecondsTotal || 0) / 3600)}h {Math.floor(((stats?.activeSecondsTotal || 0) % 3600) / 60)}m</strong></div>
    </Panel>
    <div className="dashboard-columns">
      <Panel title="Upcoming events" subtitle="Assessments and contests on the horizon" action={<Link to="/app/contests" className="link-arrow">View all <ArrowRight size={14} /></Link>}>
        {contests.length ? <div className="event-list">{contests.map((event) => <Link className="event-row" to={`/app/contests/${event._id}`} key={event._id}><div className="event-date"><strong>{new Date(event.startAt).toLocaleDateString('en', { day: '2-digit' })}</strong><small>{new Date(event.startAt).toLocaleDateString('en', { month: 'short' })}</small></div><div className="event-info"><strong>{event.title}</strong><span>{event.kind} · {event.durationMinutes} min</span></div><Badge tone={event.status === 'live' ? 'success' : 'violet'}>{event.status === 'live' ? 'Live now' : 'Upcoming'}</Badge><ArrowRight size={16} className="muted-icon" /></Link>)}</div> : <EmptyState title="No upcoming events" text="New contests and exams will appear here." />}
      </Panel>
      <Panel title="Your journey" subtitle="A little progress, consistently made.">
        <div className="journey-card"><div className="journey-icon"><Sparkles size={20} /></div><div><strong>{stats?.badge || 'Rookie'} badge</strong><p>Keep solving and contributing to reach the next milestone.</p><div className="progress-track"><span style={{ width: `${Math.min(100, ((stats?.points || 0) % 500) / 5)}%` }} /></div><small>{(stats?.points || 0).toLocaleString()} points earned</small></div></div>
        <Link to="/app/leaderboard" className="button button-ghost button-wide">See your community rank <ArrowRight size={15} /></Link>
      </Panel>
    </div>
    <div className="dashboard-columns">
      <Panel title="Recently added problems" subtitle="Explore problems from the community" action={<Link to="/app/questions" className="link-arrow">Problem library <ArrowRight size={14} /></Link>}>
        {questions.length ? <div className="question-mini-list">{questions.map((q, i) => <Link to="/app/questions" className="question-mini" key={q._id}><span className="problem-index">P{i + 1}</span><div><strong>{q.title}</strong><span>{q.topic} · {q.source || 'Community'}</span></div><Badge tone={q.difficulty === 'Hard' ? 'danger' : q.difficulty === 'Easy' ? 'success' : 'warning'}>{q.difficulty}</Badge></Link>)}</div> : <EmptyState title="The library is ready for its first problem" text="Approved community questions and completed contest questions will appear here." />}
      </Panel>
      <Panel title="Global leaders" subtitle="Learners making steady progress" action={<Link to="/app/leaderboard" className="link-arrow">Full ranking <ArrowRight size={14} /></Link>}>
        {leaders.length ? <div className="leader-mini-list">{leaders.slice(0, 4).map((leader) => <div className="leader-mini" key={leader._id}><span className="rank-number">{leader.rank}</span><Avatar user={leader} /><div><strong>{leader.username}</strong><span>{leader.badge} · {leader.solvedProblems} problems</span></div><b>{leader.points.toLocaleString()}</b></div>)}</div> : <EmptyState title="No leaderboard entries yet" />}
      </Panel>
    </div>
    <div className="bottom-prompt"><div><MessageSquareText size={19} /><div><strong>Have a different approach?</strong><span>Start a discussion and learn with the community.</span></div></div><Link to="/app/discussions" className="button button-ghost">Open discussion board <ArrowRight size={15} /></Link></div>
  </div>;
}
