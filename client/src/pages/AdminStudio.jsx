import { useEffect, useMemo, useState } from 'react';
import { Plus, ClipboardList, Users, FileCheck2, Clock3, Check, X, Save, Send, Eye, FileText, Trophy, CalendarClock } from 'lucide-react';
import api from '../api/client';
import { Avatar, Badge, EmptyState, ErrorNotice, PageHeading, Panel, SuccessNotice } from '../components/UI';

const localDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const emptyQuestion = () => ({ title: '', statement: '', topic: 'General', difficulty: 'Medium', type: 'written', points: 10, options: [] });

export default function AdminStudio() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [contests, setContests] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [selectedContest, setSelectedContest] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState('');
  const [marks, setMarks] = useState({});
  const [feedback, setFeedback] = useState('');
  const [form, setForm] = useState({ title: '', description: '', kind: 'contest', startAt: localDateTime(new Date(Date.now() + 60 * 60 * 1000)), durationMinutes: 120, isRated: true, rules: 'Individual participation only\nSubmit before the deadline\nNo plagiarism or unfair means' });
  const [questions, setQuestions] = useState([emptyQuestion()]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');

  const loadOverview = async () => {
    const [o, c, p] = await Promise.all([api.get('/admin/overview'), api.get('/contests'), api.get('/admin/contributions')]);
    setOverview(o.data.overview); setContests(c.data.contests); setContributions(p.data.contributions);
    if (!selectedContest && c.data.contests[0]) setSelectedContest(c.data.contests[0]._id);
  };
  useEffect(() => { loadOverview().catch((e) => setError(e.message)); }, []);
  useEffect(() => { if (selectedContest) api.get(`/admin/contests/${selectedContest}/submissions`).then(({ data }) => setSubmissions(data.submissions)).catch(() => setSubmissions([])); }, [selectedContest]);
  const activeSubmission = useMemo(() => submissions.find((s) => s._id === selectedSubmission), [submissions, selectedSubmission]);

  const addQuestion = () => setQuestions((q) => [...q, emptyQuestion()]);
  const patchQuestion = (index, patch) => setQuestions((items) => items.map((q, i) => i === index ? { ...q, ...patch } : q));
  const removeQuestion = (index) => setQuestions((items) => items.length === 1 ? items : items.filter((_, i) => i !== index));

  const createEvent = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try {
      const payload = { ...form, startAt: new Date(form.startAt).toISOString(), durationMinutes: Number(form.durationMinutes), rules: form.rules.split('\n').map((r) => r.trim()).filter(Boolean), questions: questions.map((q) => ({ ...q, points: Number(q.points) })) };
      const { data } = await api.post('/admin/contests', payload);
      setSuccess(`“${data.contest.title}” has been created.`); setTab('overview'); setForm({ ...form, title: '', description: '' }); setQuestions([emptyQuestion()]); await loadOverview(); setSelectedContest(data.contest._id);
    } catch (e2) { setError(e2.message); }
    finally { setBusy(false); }
  };

  const review = async (id, action) => {
    const note = action === 'reject' ? window.prompt('Optional rejection note:') || '' : '';
    try { await api.patch(`/admin/contributions/${id}/review`, { action, note }); setSuccess(action === 'approve' ? 'Contribution published.' : 'Contribution rejected.'); await loadOverview(); }
    catch (e) { setError(e.message); }
  };

  const loadGrade = async (id) => {
    setSelectedSubmission(id);
    const submission = submissions.find((s) => s._id === id);
    const initial = {};
    submission?.answers?.forEach((a) => { initial[a.question?._id || a.question] = a.marksAwarded || 0; });
    setMarks(initial); setFeedback(submission?.overallFeedback || '');
  };
  const saveGrade = async () => {
    if (!activeSubmission) return;
    setBusy(true); setError(''); setSuccess('');
    try { await api.patch(`/admin/submissions/${activeSubmission._id}/grade`, { marksByQuestion: marks, overallFeedback: feedback }); setSuccess('Marks saved. Students will see them when results are published.'); const { data } = await api.get(`/admin/contests/${selectedContest}/submissions`); setSubmissions(data.submissions); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const publishResults = async () => {
    if (!selectedContest || !window.confirm('Publish results for this event? Students will be able to see their marks and the leaderboard.')) return;
    try { const { data } = await api.post(`/admin/contests/${selectedContest}/publish-results`); setSuccess(data.message); await loadOverview(); }
    catch (e) { setError(e.message); }
  };

  return <div className="page-stack"><PageHeading eyebrow="ADMINISTRATION" title="Admin studio" subtitle="Create events, review community posts, grade submissions, and publish results." action={<Badge tone="violet">Administrator</Badge>} />
    <ErrorNotice message={error} /><SuccessNotice message={success} />
    <div className="tabs-row admin-tabs">{[['overview', 'Overview'], ['create', 'Create event'], ['review', 'Contribution review'], ['grading', 'Grading & results']].map(([key, label]) => <button key={key} className={`tab-pill ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button>)}</div>

    {tab === 'overview' && <>
      <div className="stats-grid admin-stats"><div className="stat-card"><div className="stat-icon blue"><Users size={20} /></div><div><span>Members</span><strong>{overview?.users ?? '—'}</strong><small>Registered learners</small></div></div><div className="stat-card"><div className="stat-icon lavender"><Trophy size={20} /></div><div><span>Events</span><strong>{overview?.contests ?? '—'}</strong><small>Created on Mathforces</small></div></div><div className="stat-card"><div className="stat-icon pink"><Clock3 size={20} /></div><div><span>Awaiting review</span><strong>{overview?.pendingContributions ?? '—'}</strong><small>Community posts</small></div></div><div className="stat-card"><div className="stat-icon mint"><FileCheck2 size={20} /></div><div><span>To grade</span><strong>{overview?.pendingGrading ?? '—'}</strong><small>Submitted assessments</small></div></div></div>
      <div className="dashboard-columns"><Panel title="Recent events" action={<button className="text-button" onClick={() => setTab('create')}>Create event <Plus size={14} /></button>}>{contests.length ? <div className="event-list">{contests.slice(0, 8).map((c) => <div className="event-row" key={c._id}><div className="event-date"><strong>{new Date(c.startAt).toLocaleDateString('en', { day: '2-digit' })}</strong><small>{new Date(c.startAt).toLocaleDateString('en', { month: 'short' })}</small></div><div className="event-info"><strong>{c.title}</strong><span>{c.kind} · {c.durationMinutes} minutes</span></div><Badge tone={c.resultsStatus === 'published' ? 'success' : 'warning'}>{c.resultsStatus.replace('_', ' ')}</Badge></div>)}</div> : <EmptyState title="No events created yet" />}</Panel>
        <Panel title="Moderation queue" subtitle="Posts awaiting approval">{contributions.length ? contributions.slice(0, 5).map((c) => <div className="review-row" key={c._id}><div><strong>{c.title}</strong><span>@{c.contributor?.username} · {c.type}</span></div><Badge tone="warning">Pending</Badge></div>) : <EmptyState title="Queue is clear" />}</Panel>
      </div>
    </>}

    {tab === 'create' && <Panel title="Create an event" subtitle="Set the schedule and add the questions. Event questions automatically enter the archive after the event ends."><form className="form-stack" onSubmit={createEvent}>
      <div className="form-grid"><label className="field"><span>Event title</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="e.g. Mathforces Weekly #01" /></label><label className="field"><span>Event type</span><select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="contest">Contest</option><option value="exam">Exam</option><option value="event">Event</option></select></label><label className="field"><span>Start date & time</span><input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} required /></label><label className="field"><span>Duration (minutes)</span><input type="number" min="1" max="1440" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} required /></label></div>
      <label className="field"><span>Description</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="What is this event about?" /></label>
      <label className="field"><span>Rules (one per line)</span><textarea value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} rows={3} /></label>
      <label className="check-row"><input type="checkbox" checked={form.isRated} onChange={(e) => setForm({ ...form, isRated: e.target.checked })} /><span>Rated event — award leaderboard points based on marks and rank</span></label>
      <div className="section-row"><div><h2>Questions</h2><p>Add at least one question. Total marks are calculated from question marks.</p></div><button type="button" className="button button-ghost button-small" onClick={addQuestion}><Plus size={14} /> Add question</button></div>
      {questions.map((q, i) => <div className="admin-question-editor" key={i}><div className="admin-question-heading"><strong>Question {i + 1}</strong>{questions.length > 1 && <button type="button" className="icon-button danger-icon" onClick={() => removeQuestion(i)}><X size={15} /></button>}</div><div className="form-grid"><label className="field"><span>Title</span><input value={q.title} onChange={(e) => patchQuestion(i, { title: e.target.value })} required /></label><label className="field"><span>Topic</span><input value={q.topic} onChange={(e) => patchQuestion(i, { topic: e.target.value })} /></label><label className="field"><span>Type</span><select value={q.type} onChange={(e) => patchQuestion(i, { type: e.target.value })}><option value="written">Written</option><option value="mcq">MCQ</option></select></label><label className="field"><span>Difficulty</span><select value={q.difficulty} onChange={(e) => patchQuestion(i, { difficulty: e.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label className="field"><span>Marks</span><input type="number" min="0" value={q.points} onChange={(e) => patchQuestion(i, { points: e.target.value })} /></label></div><label className="field"><span>Statement</span><textarea value={q.statement} onChange={(e) => patchQuestion(i, { statement: e.target.value })} rows={4} required /></label>{q.type === 'mcq' && <label className="field"><span>Options (JSON array: [{`"label":"A","text":"..."`}])</span><textarea value={JSON.stringify(q.options)} onChange={(e) => { try { patchQuestion(i, { options: JSON.parse(e.target.value) }); } catch { /* keep the last valid options until the JSON is complete */ } }} rows={2} placeholder='[{"label":"A","text":"First"},{"label":"B","text":"Second"}]' /></label>}</div>)}
      <div className="form-end"><button className="button button-primary" disabled={busy}>{busy ? 'Creating…' : 'Create event'} <Plus size={15} /></button></div>
    </form></Panel>}

    {tab === 'review' && <Panel title="Contribution review queue" subtitle="Approve to publish immediately, or reject with an optional note. Pending contributions auto-publish after 6.5 hours.">{contributions.length ? <div className="review-list">{contributions.map((c) => <div className="review-card" key={c._id}><div className="review-card-head"><div><Badge tone="blue">{c.type}</Badge><h3>{c.title}</h3><span>By @{c.contributor?.username} · submitted {new Date(c.createdAt).toLocaleString()}</span></div><Badge tone="warning">Pending</Badge></div><p>{c.questionStatement || c.description}</p>{c.files?.map((file, i) => <a className="file-link" key={i} href={file.url} target="_blank" rel="noreferrer"><FileText size={14} /> {file.name || `Attachment ${i + 1}`}</a>)}<div className="review-actions"><button className="button button-primary button-small" onClick={() => review(c._id, 'approve')}><Check size={14} /> Approve & publish</button><button className="button button-danger button-small" onClick={() => review(c._id, 'reject')}><X size={14} /> Reject</button></div></div>)}</div> : <EmptyState title="No pending contributions" text="The moderation queue is currently empty." />}</Panel>}

    {tab === 'grading' && <div className="page-stack compact-stack"><Panel title="Choose an event" subtitle="Review submissions after the deadline and publish results when grading is complete."><div className="form-grid"><label className="field form-span"><span>Event</span><select value={selectedContest} onChange={(e) => { setSelectedContest(e.target.value); setSelectedSubmission(''); }}><option value="">Select an event…</option>{contests.map((c) => <option key={c._id} value={c._id}>{c.title} — {c.status} — {c.resultsStatus.replace('_', ' ')}</option>)}</select></label></div>{selectedContest && <div className="grading-toolbar"><span>{submissions.length} submissions found</span><button className="button button-primary button-small" onClick={publishResults} disabled={contests.find((c) => c._id === selectedContest)?.status !== 'ended' || contests.find((c) => c._id === selectedContest)?.resultsStatus === 'published'}><Send size={14} /> Publish results</button></div>}</Panel>
      {selectedContest && <Panel title="Submitted work" subtitle="Select a learner to open their answers and uploaded sheets">{submissions.length ? <div className="grading-submissions">{submissions.map((s) => <button key={s._id} className={`grading-submission ${selectedSubmission === s._id ? 'selected' : ''}`} onClick={() => loadGrade(s._id)}><Avatar user={s.participant} /><span><strong>{s.participant?.username}</strong><small>{s.participant?.name} · {new Date(s.submittedAt).toLocaleString()}</small></span><Badge tone={s.status === 'graded' ? 'success' : 'warning'}>{s.status}</Badge><span className="grade-total">{s.status === 'graded' ? `${s.totalMarks}/${s.maxMarks}` : 'Ungraded'}</span></button>)}</div> : <EmptyState title="No submissions yet" />}</Panel>}
      {activeSubmission && <Panel title={`Grade @${activeSubmission.participant?.username}`} subtitle="Award marks question by question. Marks remain hidden until publication."><div className="page-stack compact-stack">{activeSubmission.answers.map((answer, i) => { const qid = answer.question?._id || answer.question; return <div className="grade-answer" key={qid}><div className="grade-answer-head"><div><strong>{answer.question?.title || `Question ${i + 1}`}</strong><span>Maximum {answer.question?.points ?? '—'} marks</span></div><label className="field grade-input"><span>Marks</span><input type="number" min="0" max={answer.question?.points || 100} value={marks[qid] ?? 0} onChange={(e) => setMarks((m) => ({ ...m, [qid]: e.target.value }))} /></label></div><p>{answer.text || 'No written response attached.'}</p>{answer.selectedOption && <div className="notice notice-info">Selected MCQ option: <strong>{answer.selectedOption}</strong></div>}</div>; })}{activeSubmission.attachments.length > 0 && <div className="attachment-review"><strong>Uploaded answer sheets</strong>{activeSubmission.attachments.map((file, ix) => <a className="file-link" href={file.url} key={ix} target="_blank" rel="noreferrer"><Eye size={14} /> {file.name || `Open attachment ${ix + 1}`}</a>)}</div>}<label className="field"><span>Overall feedback</span><textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback for the learner…" /></label><button className="button button-primary" onClick={saveGrade} disabled={busy}>{busy ? 'Saving…' : 'Save grading'} <Save size={15} /></button></div></Panel>}
    </div>}
  </div>;
}
