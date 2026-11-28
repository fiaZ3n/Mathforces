import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, Download, ImagePlus, Send, ShieldCheck, Trophy, UploadCloud, Users, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, EmptyState, ErrorNotice, PageHeading, Panel, SuccessNotice, useNotice } from '../components/UI';

function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!target) return '—';
  const ms = Math.max(0, new Date(target).getTime() - now);
  const seconds = Math.floor(ms / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return days ? `${days}d ${hours}h ${minutes}m` : `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ContestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [contest, setContest] = useState(null);
  const [mySubmission, setMySubmission] = useState(null);
  const [resultsVisible, setResultsVisible] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);
  const [standings, setStandings] = useState([]);
  const [answers, setAnswers] = useState({});
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const { notice, fail, succeed, view } = useNotice();
  const deadline = useMemo(() => contest ? new Date(new Date(contest.startAt).getTime() + contest.durationMinutes * 60000) : null, [contest]);
  const countdown = useCountdown(contest?.status === 'scheduled' ? contest.startAt : deadline);
  const now = Date.now();
  const isLive = Boolean(contest && now >= new Date(contest.startAt).getTime() && now < deadline.getTime() && contest.status !== 'ended');
  const isJoined = isRegistered;

  const load = async () => {
    try {
      const { data } = await api.get(`/contests/${id}`);
      setContest(data.contest);
      const mine = await api.get(`/contests/${id}/my-submission`).catch(() => ({ data: {} }));
      setMySubmission(mine.data.submission || null);
      if (mine.data.submission) setAnswers(Object.fromEntries((mine.data.submission.answers || []).map((answer) => [String(answer.question?._id || answer.question), { text: answer.text || '', selectedOption: answer.selectedOption || '' }])));
      setResultsVisible(Boolean(mine.data.resultsVisible));
      setIsRegistered(Boolean(mine.data.isRegistered));
      if (data.contest.resultsStatus === 'published') {
        const result = await api.get(`/contests/${id}/standings`).catch(() => ({ data: {} }));
        setStandings(result.data.standings || []);
      }
    } catch (e) { fail(e); }
  };
  useEffect(() => { load(); }, [id]);

  const join = async () => { try { await api.post(`/contests/${id}/join`); succeed('You are registered for this event.'); await load(); } catch (e) { fail(e); } };
  const addFiles = (incoming) => setFiles((current) => [...current, ...Array.from(incoming || [])].slice(0, 12));
  const removeFile = (index) => setFiles((current) => current.filter((_, i) => i !== index));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const form = new FormData();
      const answerPayload = (contest.questions || []).map((q) => ({ questionId: q._id, text: answers[q._id]?.text || '', selectedOption: answers[q._id]?.selectedOption || '' }));
      form.append('answers', JSON.stringify(answerPayload));
      files.forEach((file) => form.append('attachments', file));
      await api.post(`/contests/${id}/submit`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      succeed('Your submission has been received. You can update it until the deadline.');
      await load();
    } catch (e2) { fail(e2); }
    finally { setBusy(false); }
  };

  if (!contest) return <div className="page-stack">{view}<Panel><EmptyState title="Loading event" text="Fetching the event details from Mathforces." /></Panel></div>;
  const statusTone = contest.status === 'live' ? 'success' : contest.status === 'ended' ? 'default' : 'warning';
  const isUpcoming = Date.now() < new Date(contest.startAt).getTime() && contest.status !== 'ended';
  const isPast = contest.status === 'ended' || (deadline && Date.now() >= deadline.getTime());

  return <div className="page-stack">
    <Link to="/app/contests" className="back-link"><ArrowLeft size={15} /> All events</Link>
    <div className="contest-detail-heading"><div><div className="eyebrow">EVENTS / {contest.kind.toUpperCase()}</div><h1>{contest.title}</h1><p>{contest.description || 'A Mathforces community event.'}</p><div className="inline-meta"><Badge tone={statusTone}>{contest.status}</Badge><Badge tone="violet">{contest.kind}</Badge><span><CalendarDays size={14} /> {new Date(contest.startAt).toLocaleString()}</span><span><Clock3 size={14} /> {contest.durationMinutes} min</span><span><Users size={14} /> {contest.participantCount ?? 0} registered</span></div></div><div className="countdown-card"><span>{contest.status === 'scheduled' ? 'STARTS IN' : isPast ? 'EVENT ENDED' : 'TIME REMAINING'}</span><strong>{isPast ? 'Closed' : countdown}</strong><small>Server-verified deadline</small></div></div>
    {view}
    <div className="contest-content-grid">
      <div className="page-stack compact-stack">
        <Panel title="Assessment questions" subtitle={`${contest.questionCount ?? contest.questions?.length ?? 0} questions · ${contest.maxMarks || 0} total marks`}>
          {contest.questionsLocked ? <EmptyState title="Questions are locked" text={isUpcoming ? 'The questions will be revealed when the event begins.' : 'Only registered participants can view live assessment questions.'} /> : contest.questions?.length ? <div className="assessment-questions">{contest.questions.map((q, index) => <article className="assessment-question" key={q._id}><div className="assessment-q-head"><span className="problem-index">Q{index + 1}</span><div><strong>{q.title}</strong><span>{q.topic} · {q.points} marks</span></div><Badge tone={q.difficulty === 'Hard' ? 'danger' : q.difficulty === 'Easy' ? 'success' : 'warning'}>{q.difficulty}</Badge></div><p>{q.statement}</p>{q.type === 'mcq' && <div className="mcq-options">{q.options?.map((option) => <label key={option.label}><input type="radio" name={`mcq-${q._id}`} checked={answers[q._id]?.selectedOption === (option.key || option.label)} onChange={() => setAnswers((a) => ({ ...a, [q._id]: { ...a[q._id], selectedOption: option.key || option.label } }))} disabled={!isLive || !isJoined} /><span><b>{option.label}.</b> {option.text}</span></label>)}</div>}
            {isLive && isJoined && <label className="field answer-field"><span>Your written answer</span><textarea value={answers[q._id]?.text ?? mySubmission?.answers?.find((a) => String(a.question?._id || a.question) === String(q._id))?.text ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q._id]: { ...a[q._id], text: e.target.value } }))} placeholder="Write your proof, derivation, or answer here…" rows={5} /></label>}
          </article>)}</div> : <EmptyState title="No questions added" />}
        </Panel>
        {isLive && isJoined && <Panel title="Submit your work" subtitle="Write your solution above, or attach a photo/PDF of handwritten work.">
          <form onSubmit={submit} className="submission-form">
            <div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }} onClick={() => fileRef.current?.click()}>
              <UploadCloud size={26} /><strong>Drop your answer sheets here</strong><span>or click to browse · JPG, PNG, WEBP, HEIC, PDF · up to 12 files</span>
              <input ref={fileRef} hidden type="file" accept="image/*,application/pdf" multiple onChange={(e) => addFiles(e.target.files)} />
            </div>
            <div className="upload-actions"><button type="button" className="button button-ghost" onClick={() => cameraRef.current?.click()}><ImagePlus size={16} /> Take a photo</button><input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={(e) => addFiles(e.target.files)} /><span>Phone camera is available on supported devices.</span></div>
            {files.length > 0 && <div className="selected-files">{files.map((file, i) => <div className="selected-file" key={`${file.name}-${i}`}><span>{file.name}</span><small>{(file.size / 1024 / 1024).toFixed(2)} MB</small><button type="button" className="icon-button" onClick={() => removeFile(i)}><X size={14} /></button></div>)}</div>}
            {mySubmission && <div className="notice notice-info">A previous submission exists. Submitting again before the deadline replaces it.</div>}
            <button className="button button-primary" disabled={busy}>{busy ? 'Uploading…' : mySubmission ? 'Update submission' : 'Submit answers'} <Send size={16} /></button>
          </form>
        </Panel>}
      </div>
      <div className="page-stack compact-stack">
        <Panel title="Participation" subtitle="Event access and submission status">
          {isUpcoming && !isJoined && <><p className="panel-copy">Register before the event starts. You can submit your answers during the scheduled time window.</p><button className="button button-primary button-wide" onClick={join}>Register for event <ArrowRight size={16} /></button></>}
          {isUpcoming && isJoined && <div className="notice notice-success"><ShieldCheck size={16} /> You are registered. The answer box will open when the event starts.</div>}
          {isLive && !isJoined && <div className="notice notice-warning">Registration is closed. You need to be registered to submit answers.</div>}
          {isLive && isJoined && <div className="notice notice-success"><ShieldCheck size={16} /> You are registered and can submit until {deadline.toLocaleTimeString()}.</div>}
          {isPast && <div className="result-status"><Badge tone={contest.resultsStatus === 'published' ? 'success' : 'warning'}>{contest.resultsStatus === 'published' ? 'Results published' : 'Results in review'}</Badge><p>{contest.resultsStatus === 'published' ? 'Your marks and the event leaderboard are now available.' : 'The event is closed. Teachers are reviewing submissions; marks will appear after publication.'}</p></div>}
        </Panel>
        {resultsVisible && mySubmission && <Panel title="Your result"><div className="result-score"><strong>{mySubmission.totalMarks}</strong><span>/ {mySubmission.maxMarks} marks</span></div><p>Rank #{mySubmission.rank} · {mySubmission.leaderboardPoints} Mathforces points</p>{mySubmission.overallFeedback && <blockquote>{mySubmission.overallFeedback}</blockquote>}</Panel>}
        {contest.resultsStatus === 'published' && <Panel title="Event leaderboard" subtitle="Results are public after publication">{standings.length ? <div className="leader-mini-list">{standings.map((person) => <div className="leader-mini" key={person.rank}><span className="rank-number">{person.rank}</span><Avatar user={person} /><div><strong>{person.username}</strong><span>{person.totalMarks}/{person.maxMarks} marks</span></div><b>{person.points} pts</b></div>)}</div> : <EmptyState title="No graded submissions" />}</Panel>}
        <Panel title="Event rules"><ul className="rule-list"><li>Submit before the server deadline.</li><li>Only your latest submission before closing is kept.</li><li>Results remain private until an administrator publishes them.</li><li>Do not submit another participant’s work.</li></ul></Panel>
      </div>
    </div>
  </div>;
}
