import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Medal, TrendingUp, Crown } from 'lucide-react';
import api from '../api/client';
import { Avatar, Badge, EmptyState, PageHeading, Panel, SearchBox } from '../components/UI';

export default function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  const [search, setSearch] = useState('');
  useEffect(() => { api.get('/leaderboard').then(({ data }) => setLeaders(data.leaderboard)).catch(() => {}); }, []);
  const visible = leaders.filter((u) => `${u.username} ${u.name}`.toLowerCase().includes(search.toLowerCase()));
  const podium = visible.slice(0, 3);
  return <div className="page-stack"><PageHeading eyebrow="COMPETE · LEARN · GROW" title="Global leaderboard" subtitle="A shared space to celebrate effort, consistency, and mathematical achievement." action={<div className="header-stat"><Medal size={19} /><div><strong>{leaders.length}</strong><span>public learners</span></div></div>} />
    <div className="leaderboard-intro"><div><span className="eyebrow">SAME PROBLEMS. A BIGGER UNIVERSE.</span><h2>Every point tells<br /><em>a story of progress.</em></h2><p>Contest performance and published community contributions both count toward your Mathforces score.</p></div><div className="leaderboard-orbit"><Crown size={30} /></div></div>
    {podium.length > 0 && <div className="podium-grid">{podium.map((person, i) => <div className={`podium-card podium-${i + 1}`} key={person._id}><div className="podium-medal">{i === 0 ? <Crown size={21} /> : <Medal size={20} />}</div><Avatar user={person} size="lg" /><Link to={`/app/profile/${person.username}`}><strong>{person.username}</strong></Link><Badge tone={i === 0 ? 'warning' : 'violet'}>{person.badge}</Badge><b>{person.points.toLocaleString()} pts</b><small>Rank #{person.rank}</small></div>)}</div>}
    <Panel title="All-time ranking" subtitle="Sorted by total Mathforces points"><div className="leaderboard-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search usernames…" /><span>{visible.length} members</span></div>
      {visible.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Rank</th><th>Member</th><th>Institution</th><th>Badge</th><th>Problems solved</th><th>Contests</th><th className="align-right">Points</th></tr></thead><tbody>{visible.map((person) => <tr key={person._id}><td><span className={`rank-pill ${person.rank <= 3 ? 'top-rank' : ''}`}>#{person.rank}</span></td><td><div className="table-user"><Avatar user={person} /><div><Link to={`/app/profile/${person.username}`}><strong>{person.username}</strong></Link><small>{person.name}</small></div></div></td><td>{person.institution || '—'}</td><td><Badge tone="violet">{person.badge}</Badge></td><td>{person.solvedProblems}</td><td>{person.contestsParticipated}</td><td className="align-right points-cell">{person.points.toLocaleString()}</td></tr>)}</tbody></table></div> : <EmptyState title="No members match" text="Try another username." />}
    </Panel>
    <div className="info-strip"><TrendingUp size={18} /><span>Contest points are based on marks and rank. Contributions add points when published.</span></div>
  </div>;
}
