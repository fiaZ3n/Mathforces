import { useEffect, useMemo, useState } from 'react';
import { Search, Bookmark, BookmarkCheck, MessageSquareText, SlidersHorizontal, BookOpen, ArrowUpRight, FileText, Timer, Trophy, CheckCircle2, XCircle, Lightbulb, Send, Check, Clock3 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { PageHeading, Panel, Badge, EmptyState, useNotice, Avatar } from '../components/UI';

function formatTime(seconds) { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }


function ProblemApproaches({ question, canSetReference }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState({ referenceApproach: '', referenceAuthor: null, approaches: [] });
  const [body, setBody] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const { fail, succeed, view } = useNotice();
  const load = async () => { try { const { data: result } = await api.get(`/questions/${question._id}/approaches`); setData(result); setReference(result.referenceApproach || ''); setLoaded(true); } catch (e) { fail(e); } };
  const toggle = async () => { const next = !open; setOpen(next); if (next && !loaded) await load(); };
  const postApproach = async (e) => { e.preventDefault(); if (!body.trim()) return; setBusy(true); try { await api.post(`/questions/${question._id}/approaches`, { body }); setBody(''); succeed('Your approach is now shared.'); await load(); } catch (e2) { fail(e2); } finally { setBusy(false); } };
  const saveReference = async (e) => { e.preventDefault(); setBusy(true); try { await api.post(`/questions/${question._id}/reference-approach`, { body: reference }); succeed('Reference approach saved.'); await load(); } catch (e2) { fail(e2); } finally { setBusy(false); } };
  return <div className="problem-approaches"><button type="button" className="text-action" onClick={toggle}><Lightbulb size={14}/>{open ? 'Hide approaches' : `View approaches${loaded ? ` (${data.approaches.length})` : ''}`}</button>{open && <div className="approach-panel">{view}
    {data.referenceApproach && <article className="reference-approach"><strong>Uploader’s reference approach</strong><p>{data.referenceApproach}</p></article>}
    {data.approaches.length ? data.approaches.map((item) => <article className="community-approach" key={item._id}><div><b>{item.author?.username || 'Learner'}</b><small>{new Date(item.createdAt).toLocaleDateString()}</small></div><p>{item.body}</p></article>) : <p className="muted-copy">No community approaches yet. Share the first one.</p>}
    <form className="form-stack" onSubmit={postApproach}><label className="field"><span>Share your approach</span><textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Explain your reasoning, proof, or an alternative method…" required/></label><button className="button button-secondary" disabled={busy || !body.trim()}><Send size={14}/> Share approach</button></form>
    {canSetReference && <form className="form-stack reference-editor" onSubmit={saveReference}><label className="field"><span>Uploader’s official reference</span><textarea rows={4} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Add the official reference solution…" /></label><button className="button button-primary" disabled={busy || !reference.trim()}>Save reference approach</button></form>}
  </div>}</div>;
}

export default function Questions() {
  const [questions, setQuestions] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [topic, setTopic] = useState('All topics');
  const [difficulty, setDifficulty] = useState('All levels');
  const [progressFilter, setProgressFilter] = useState('all');
  const [quiz, setQuiz] = useState(null);
  const [choice, setChoice] = useState('');
  const [remaining, setRemaining] = useState(180);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const { fail, succeed, view } = useNotice();
  useEffect(() => { api.get('/questions').then(({ data }) => setQuestions(data.questions)).catch(fail); }, []);
  useEffect(() => { setSearchParams(search ? { search } : {}, { replace: true }); }, [search]);
  useEffect(() => { if (!quiz || result) return; const id = setInterval(() => setRemaining((n) => Math.max(0, n - 1)), 1000); return () => clearInterval(id); }, [quiz, result]);
  useEffect(() => { if (quiz && remaining === 0 && !result) submitQuiz(); }, [remaining]);
  const topics = useMemo(() => ['All topics', ...new Set(questions.map((q) => q.topic).filter(Boolean))], [questions]);
  const filtered = questions.filter((q) => {
    const matchesSearch = !search || `${q.title} ${q.statement} ${q.topic}`.toLowerCase().includes(search.toLowerCase());
    const matchesProgress = progressFilter === 'all' || (progressFilter === 'done' ? q.progressStatus === 'done' : progressFilter === 'solve_later' ? q.progressStatus === 'solve_later' : q.progressStatus === 'none');
    return matchesSearch && matchesProgress && (topic === 'All topics' || q.topic === topic) && (difficulty === 'All levels' || q.difficulty === difficulty);
  });
  const bookmark = async (id) => { try { const { data } = await api.post(`/questions/${id}/bookmark`); setQuestions((items) => items.map((q) => q._id === id ? { ...q, isBookmarked: data.bookmarked } : q)); succeed(data.bookmarked ? 'Added to your bookmarks.' : 'Removed from bookmarks.'); } catch (e) { fail(e); } };
  const setProgress = async (id, status) => { try { const { data } = await api.post(`/questions/${id}/progress`, { status }); setQuestions((items) => items.map((q) => q._id === id ? { ...q, progressStatus: data.status } : q)); succeed(status === 'done' ? 'Marked as completed.' : status === 'solve_later' ? 'Added to Solve later.' : 'Progress status cleared.'); } catch (e) { fail(e); } };
  const startQuiz = async (question) => { try { const { data } = await api.get(`/questions/${question._id}/quiz`); setQuiz(data.quiz); setChoice(''); setRemaining(data.quiz.timeLimitSeconds); setResult(null); } catch (e) { fail(e); } };
  const submitQuiz = async () => {
    if (!quiz || busy || result) return;
    setBusy(true);
    try { const { data } = await api.post(`/questions/${quiz.questionId}/attempt`, { selectedOption: choice, sessionId: quiz.sessionId }); setResult(data.result); }
    catch (e) { fail(e); }
    finally { setBusy(false); }
  };
  const closeQuiz = () => { setQuiz(null); setChoice(''); setResult(null); setRemaining(180); };
  return <div className="page-stack"><PageHeading eyebrow="THINK · EXPLORE · SOLVE" title="Problem library" subtitle="A growing collection of mathematical questions from contests and the community." action={<Link to="/app/contributions" className="button button-primary">Contribute a problem <ArrowUpRight size={16} /></Link>} />
    {view}
    <Panel className="filter-panel"><div className="filter-row"><label className="search-box"><Search size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title, topic, or statement…" /></label><label className="select-filter"><SlidersHorizontal size={15} /><select value={topic} onChange={(e) => setTopic(e.target.value)}>{topics.map((t) => <option key={t}>{t}</option>)}</select></label><label className="select-filter"><select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option>All levels</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label></div>
      <div className="topic-pills">{['All topics', 'Geometry', 'Number Theory', 'Algebra', 'Combinatorics', 'Inequalities', 'Probability'].map((t) => <button key={t} className={`topic-pill ${topic === t ? 'selected' : ''}`} onClick={() => setTopic(t)}>{t}</button>)}</div><div className="topic-pills progress-filter-pills">{[{value:'all',label:'All problems'},{value:'solve_later',label:'Solve later'},{value:'done',label:'Completed'},{value:'none',label:'Not started'}].map((item) => <button key={item.value} className={`topic-pill ${progressFilter === item.value ? 'selected' : ''}`} onClick={() => setProgressFilter(item.value)}>{item.label}</button>)}</div>
    </Panel>
    <div className="section-row"><div><h2>{filtered.length} problems</h2><p>Completed contest questions are added to the archive automatically.</p></div><span className="subtle-label"><BookOpen size={14} /> Public library</span></div>
    {filtered.length ? <div className="problem-grid">{filtered.map((q, i) => <article className="problem-card" key={q._id}>
      <div className="problem-card-top"><span className="problem-index">P{String(i + 1).padStart(2, '0')}</span><div className="problem-card-actions"><Badge tone={q.difficulty === 'Hard' ? 'danger' : q.difficulty === 'Easy' ? 'success' : 'warning'}>{q.difficulty}</Badge><button className="icon-button" title={q.isBookmarked ? 'Remove bookmark' : 'Bookmark'} onClick={() => bookmark(q._id)}>{q.isBookmarked ? <BookmarkCheck size={16}/> : <Bookmark size={16}/>}</button></div></div>
      <div className="eyebrow">{q.topic || 'General'} · {q.source || 'Community'} · {q.type === 'mcq' ? 'MCQ' : 'Written'}</div><h3>{q.title}</h3><p className="problem-statement-preview">{q.statement}</p>
      {q.attachments?.length > 0 && <div className="problem-attachments">{q.attachments.map((file, index) => file.resourceType === 'raw' ? <details className="problem-pdf" key={`${file.name}-${index}`}><summary><FileText size={13}/>{file.name || `PDF attachment ${index + 1}`} · View PDF</summary><iframe src={file.url} title={file.name || 'Problem PDF'} loading="lazy" /></details> : <a key={`${file.name}-${index}`} href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt={file.name || 'Problem attachment'} loading="lazy"/><span>{file.name || `Image ${index + 1}`}</span></a>)}</div>}
      <div className="problem-progress-actions"><button className={`button ${q.progressStatus === 'done' ? 'button-primary' : 'button-secondary'}`} onClick={() => setProgress(q._id, q.progressStatus === 'done' ? 'none' : 'done')}><Check size={14}/>{q.progressStatus === 'done' ? 'Completed' : 'Mark as done'}</button><button className={`button ${q.progressStatus === 'solve_later' ? 'button-primary' : 'button-ghost'}`} onClick={() => setProgress(q._id, q.progressStatus === 'solve_later' ? 'none' : 'solve_later')}><Clock3 size={14}/>{q.progressStatus === 'solve_later' ? 'Saved for later' : 'Solve later'}</button></div>
      <ProblemApproaches question={q} canSetReference={q.canSetReference}/>
      <div className="problem-card-foot"><span>{q.points || 10} marks</span><span>By {q.createdBy?.username || 'Mathforces'}</span><Link to={`/app/discussions?question=${q._id}`}><MessageSquareText size={15} /> Discuss</Link></div>
      {q.type === 'mcq' && q.isGradedMcq && <button className="button button-secondary button-wide" onClick={() => startQuiz(q)}><Timer size={15}/> Take timed MCQ · 3 min</button>}
    </article>)}</div> : <Panel><EmptyState title="No matching problems" text="Try another topic or search term, or contribute the first problem in this category." /></Panel>}
    {quiz && <div className="quiz-overlay"><section className="quiz-modal"><div className="quiz-head"><div><span className="eyebrow">TIMED PRACTICE</span><h2>{quiz.title}</h2></div><div className="quiz-timer"><Timer size={16}/>{formatTime(remaining)}</div></div><p className="quiz-statement">{quiz.statement}</p>
      {!result ? <><div className="quiz-options">{quiz.options.map((option) => <label key={option.key} className={choice === option.key ? 'selected' : ''}><input type="radio" name="quiz-answer" value={option.key} checked={choice === option.key} onChange={() => setChoice(option.key)}/><b>{option.label}</b><span>{option.text}</span></label>)}</div><button className="button button-primary button-wide" disabled={!choice || busy} onClick={submitQuiz}>{busy ? 'Checking…' : 'Submit answer'}</button></> : <div className="quiz-result"><div className="quiz-result-status">{result.correct ? <CheckCircle2 size={22}/> : <XCircle size={22}/>}<strong>{result.correct ? 'Correct answer!' : 'Not quite — keep practising.'}</strong></div><p>Marks: <b>{result.marks}/{result.maxMarks}</b> · Your rank: <b>#{result.rank || '—'}</b> · Participants: {result.totalParticipants}</p><p>Correct answer: <b>{quiz.options.find((option) => option.key === result.correctOption)?.label || result.correctOption}. {result.correctAnswer}</b></p><h3><Trophy size={16}/> Problem leaderboard</h3>{result.leaderboard?.length ? result.leaderboard.map((person) => <div className="quiz-leader" key={person.username}><span>#{person.rank}</span><Avatar user={person}/><b>{person.username}</b><small>{person.correct ? 'Solved' : 'Not solved'} · {person.bestTime < 999999 ? `${person.bestTime}s` : '—'}</small></div>) : <p>No ranking entries yet.</p>}<button className="button button-primary button-wide" onClick={closeQuiz}>Back to problems</button></div>}
    </section></div>}
  </div>;
}
