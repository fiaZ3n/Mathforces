import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock3, Users, Trophy, ArrowRight, Radio, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import { Badge, EmptyState, PageHeading, Panel } from '../components/UI';

const tabs = ['All events', 'Upcoming', 'Live now', 'Past events'];

export default function Contests() {
  const [contests, setContests] = useState([]);
  const [tab, setTab] = useState('All events');
  const [kind, setKind] = useState('all');
  useEffect(() => { api.get('/contests').then(({ data }) => setContests(data.contests)).catch(() => {}); }, []);
  const filtered = useMemo(() => contests.filter((c) => {
    const matchTab = tab === 'All events' || (tab === 'Upcoming' && c.status === 'scheduled') || (tab === 'Live now' && c.status === 'live') || (tab === 'Past events' && c.status === 'ended');
    return matchTab && (kind === 'all' || c.kind === kind);
  }), [contests, tab, kind]);
  return <div className="page-stack"><PageHeading eyebrow="COMPETE · LEARN · GROW" title="Contests & exams" subtitle="Join a live challenge, sit an assessment, or revisit a finished event." action={<div className="header-stat"><Trophy size={18} /><div><strong>{contests.length}</strong><span>events hosted</span></div></div>} />
    <div className="contest-hero-strip"><div><span className="eyebrow">A HIGHER ORBIT AWAITS</span><h2>Test your thinking.<br /><em>Make your mark.</em></h2></div><div className="orbit-mark">Σ</div></div>
    <Panel className="filter-panel"><div className="filter-row"><div className="tabs-row">{tabs.map((t) => <button key={t} className={`tab-pill ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div><select className="select-control" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All types</option><option value="contest">Contests</option><option value="exam">Exams</option><option value="event">Events</option></select></div></Panel>
    {filtered.length ? <div className="contest-list">{filtered.map((contest) => <Link to={`/app/contests/${contest._id}`} key={contest._id} className="contest-card"><div className="contest-date"><strong>{new Date(contest.startAt).toLocaleDateString('en', { day: '2-digit' })}</strong><span>{new Date(contest.startAt).toLocaleDateString('en', { month: 'short', year: 'numeric' })}</span></div><div className="contest-main"><div className="contest-badges"><Badge tone={contest.kind === 'exam' ? 'blue' : 'violet'}>{contest.kind}</Badge><Badge tone={contest.status === 'live' ? 'success' : contest.status === 'ended' ? 'default' : 'warning'}>{contest.status === 'live' ? 'Live now' : contest.status}</Badge></div><h3>{contest.title}</h3><p>{contest.description || 'A Mathforces community event. Open the event to view its details and participation rules.'}</p><div className="contest-meta"><span><Clock3 size={14} /> {contest.durationMinutes} minutes</span><span><Users size={14} /> {contest.participantCount || 0} registered</span><span><CalendarDays size={14} /> {new Date(contest.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div></div><div className="contest-card-tail"><span>{contest.questions?.length || '—'} questions</span><ArrowRight size={18} /></div></Link>)}</div> : <Panel><EmptyState title="No events in this view" text="Try another tab or check back when an administrator schedules an event." /></Panel>}
    <Panel title="Contest archive & rankings" subtitle="Revisit completed events and open their published standings">
      {contests.filter((event) => event.status === 'ended').length ? <div className="event-list">{contests.filter((event) => event.status === 'ended').slice(0, 8).map((event) => <Link className="event-row" to={`/app/contests/${event._id}`} key={`archive-${event._id}`}><div className="event-date"><strong>{new Date(event.startAt).toLocaleDateString('en', { day: '2-digit' })}</strong><small>{new Date(event.startAt).toLocaleDateString('en', { month: 'short' })}</small></div><div className="event-info"><strong>{event.title}</strong><span>{event.kind} · {event.participantCount || 0} participants</span></div><Badge tone={event.resultsStatus === 'published' ? 'success' : 'warning'}>{event.resultsStatus === 'published' ? 'Rankings available' : 'Results in review'}</Badge><ArrowRight size={16}/></Link>)}</div> : <EmptyState title="No completed contests yet" text="Finished contests and their published rankings will appear here." />}
    </Panel>
    <div className="info-strip"><Radio size={18} /><span>Submissions close automatically when the server-side timer reaches the event deadline.</span><CheckCircle2 size={17} /></div>
  </div>;
}
