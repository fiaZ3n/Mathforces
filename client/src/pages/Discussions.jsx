import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquareText, Send, ThumbsUp, Plus, ChevronDown, ChevronUp } from 'lucide-react';
import api from '../api/client';
import { Avatar, Badge, EmptyState, PageHeading, Panel, useNotice } from '../components/UI';

export default function Discussions() {
  const [searchParams] = useSearchParams();
  const questionId = searchParams.get('question');
  const [discussions, setDiscussions] = useState([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [active, setActive] = useState(null);
  const [reply, setReply] = useState('');
  const [form, setForm] = useState({ title: '', body: '', topic: 'General' });
  const [busy, setBusy] = useState(false);
  const { notice, fail, succeed, view } = useNotice();
  const load = () => api.get('/discussions').then(({ data }) => setDiscussions(data.discussions)).catch(fail);
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!questionId) return; api.get(`/questions/${questionId}`).then(({ data }) => { const q = data.question; setForm({ title: `Discussion: ${q.title}`, body: `Problem:\n${q.statement}\n\nMy approach / question:\n`, topic: q.topic || 'General' }); setComposerOpen(true); }).catch(fail); }, [questionId]);
  const create = async (e) => { e.preventDefault(); setBusy(true); try { await api.post('/discussions', { ...form, question: questionId || undefined }); setForm({ title: '', body: '', topic: 'General' }); setComposerOpen(false); succeed('Your discussion has been posted.'); await load(); } catch (e2) { fail(e2); } finally { setBusy(false); } };
  const comment = async (id) => { if (!reply.trim()) return; try { await api.post(`/discussions/${id}/comments`, { body: reply }); setReply(''); succeed('Reply added.'); await load(); } catch (e) { fail(e); } };
  const vote = async (id) => { try { await api.post(`/discussions/${id}/vote`); await load(); } catch (e) { fail(e); } };
  return <div className="page-stack"><PageHeading eyebrow="ASK · SHARE · THINK TOGETHER" title="Discussion forum" subtitle="Ask for a hint, compare approaches, or share a proof with the community." action={<button className="button button-primary" onClick={() => setComposerOpen((v) => !v)}><Plus size={16} /> Start discussion</button>} />
    {view}
    {composerOpen && <Panel title="Start a discussion" subtitle="Be specific, respectful, and constructive"><form className="form-stack" onSubmit={create}><label className="field"><span>Discussion title</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="What are you thinking about?" /></label><label className="field"><span>Topic</span><select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>{['General', 'Geometry', 'Number Theory', 'Algebra', 'Combinatorics', 'Inequalities', 'Problem Solving'].map((x) => <option key={x}>{x}</option>)}</select></label><label className="field"><span>Your post</span><textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} rows={5} required placeholder="Describe the problem, your attempt, or the idea you want to discuss…" /></label><div className="form-end"><button className="button button-primary" disabled={busy}>{busy ? 'Posting…' : 'Publish discussion'} <Send size={15} /></button></div></form></Panel>}
    <div className="forum-filter-row"><div className="tabs-row"><span className="tab-pill active">All threads</span><span className="tab-pill">Questions</span><span className="tab-pill">Hints & proofs</span></div><span className="subtle-label">{discussions.length} conversations</span></div>
    {discussions.length ? <div className="discussion-list">{discussions.map((item) => <article className="discussion-card" key={item._id}><div className="discussion-author"><Avatar user={item.author} /><div>{item.author?.username !== 'private_learner' ? <Link to={`/app/profile/${item.author?.username}`}><strong>{item.author?.username || 'learner'}</strong></Link> : <strong>Private learner</strong>}<span>{new Date(item.createdAt).toLocaleDateString()}</span></div></div><div className="discussion-body"><div className="discussion-title-row"><div><Badge tone="violet">{item.topic}</Badge><h3>{item.title}</h3></div><button className="icon-button" onClick={() => setActive(active === item._id ? null : item._id)}>{active === item._id ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</button></div><p>{item.body}</p><div className="discussion-actions"><button className="text-action" onClick={() => vote(item._id)}><ThumbsUp size={15} /> {item.voteCount || 0} helpful</button><button className="text-action" onClick={() => setActive(active === item._id ? null : item._id)}><MessageSquareText size={15} /> {item.comments?.length || 0} replies</button></div>
      {active === item._id && <div className="discussion-expanded"><div className="reply-list">{item.comments?.length ? item.comments.map((c, i) => <div className="reply-item" key={i}><Avatar user={c.author} size="sm" /><div>{c.author?.username !== 'private_learner' ? <Link to={`/app/profile/${c.author?.username}`}><strong>{c.author?.username || 'learner'}</strong></Link> : <strong>Private learner</strong>}<p>{c.body}</p><small>{new Date(c.createdAt).toLocaleString()}</small></div></div>) : <p className="muted-copy">No replies yet. Be the first to contribute.</p>}</div><div className="reply-composer"><input value={active === item._id ? reply : ''} onChange={(e) => setReply(e.target.value)} placeholder={`Reply to ${item.author?.username || 'this discussion'}…`} /><button className="button button-primary button-small" onClick={() => comment(item._id)}><Send size={14} /></button></div></div>}
    </div></article>)}</div> : <Panel><EmptyState title="Start the first conversation" text="Ask a question, share an idea, or request a hint from other learners." /></Panel>}
  </div>;
}
