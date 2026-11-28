import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, FileText, XCircle, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { Badge, EmptyState, PageHeading, Panel } from '../components/UI';

const statusTone = (status) => status === 'graded' ? 'success' : status === 'submitted' ? 'warning' : 'default';
export default function Submissions() {
  const [submissions, setSubmissions] = useState([]);
  useEffect(() => { api.get('/submissions/me').then(({ data }) => setSubmissions(data.submissions)).catch(() => {}); }, []);
  return <div className="page-stack"><PageHeading eyebrow="YOUR WORK · YOUR PROGRESS" title="My submissions" subtitle="Review submitted answer sheets, assessment status, and published results." />
    <Panel title="Submission history" subtitle={`${submissions.length} submitted assessments`}>
      {submissions.length ? <div className="submission-history">{submissions.map((s) => <div className="submission-history-row" key={s._id}><div className="submission-result-icon">{s.contest?.resultsStatus === 'published' ? <CheckCircle2 size={19} /> : <Clock3 size={19} />}</div><div className="submission-history-main"><strong>{s.contest?.title || 'Mathforces assessment'}</strong><span>{s.contest?.kind || 'Event'} · submitted {new Date(s.submittedAt).toLocaleString()}</span><div className="submission-chips"><Badge tone={statusTone(s.status)}>{s.status}</Badge><Badge tone={s.contest?.resultsStatus === 'published' ? 'success' : 'warning'}>{s.contest?.resultsStatus === 'published' ? 'Results published' : 'In review'}</Badge></div></div><div className="submission-score">{s.contest?.resultsStatus === 'published' ? <><strong>{s.totalMarks}/{s.maxMarks}</strong><span>{s.rank ? `Rank #${s.rank}` : 'Marks'}</span></> : <><strong>Pending</strong><span>Awaiting publication</span></>}</div><Link className="icon-button" to={`/app/contests/${s.contest?._id}`}><ArrowUpRight size={17} /></Link></div>)}</div> : <EmptyState title="No submissions yet" text="Register for an event and submit your answers to see your work here." />}
    </Panel>
    <div className="info-strip"><FileText size={18} /><span>Marks, feedback, and public standings are hidden until an administrator publishes the results.</span></div>
  </div>;
}
