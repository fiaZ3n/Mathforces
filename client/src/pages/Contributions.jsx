import { useEffect, useRef, useState } from 'react';
import { FilePlus2, UploadCloud, Send, Clock3, CheckCircle2, XCircle, FileText } from 'lucide-react';
import api from '../api/client';
import { Badge, EmptyState, ErrorNotice, PageHeading, Panel, SuccessNotice } from '../components/UI';

export default function Contributions() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ type: 'question', title: '', description: '', topic: 'General', difficulty: 'Medium', questionStatement: '', correctOption: '', options: [{ label: 'A', text: '' }, { label: 'B', text: '' }, { label: 'C', text: '' }, { label: 'D', text: '' }] });
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const fileRef = useRef(null);
  const load = () => api.get('/contributions/mine').then(({ data }) => setItems(data.contributions)).catch(() => {});
  useEffect(() => { load(); }, []);
  const addFiles = (incoming) => setFiles((current) => [...current, ...Array.from(incoming || [])].slice(0, 8));
  const updateOption = (index, text) => setForm((f) => ({ ...f, options: f.options.map((option, i) => i === index ? { ...option, text } : option) }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try {
      const payload = new FormData();
      ['type', 'title', 'description', 'topic', 'difficulty', 'questionStatement'].forEach((key) => payload.append(key, form[key]));
      if (form.type === 'mcq') { payload.append('options', JSON.stringify(form.options.filter((o) => o.text.trim()))); payload.append('correctOption', form.correctOption); }
      files.forEach((file) => payload.append('files', file));
      const { data } = await api.post('/contributions', payload, { headers: { 'Content-Type': 'multipart/form-data' } });
      setSuccess(data.message); setForm({ type: 'question', title: '', description: '', topic: 'General', difficulty: 'Medium', questionStatement: '', correctOption: '', options: [{ label: 'A', text: '' }, { label: 'B', text: '' }, { label: 'C', text: '' }, { label: 'D', text: '' }] }); setFiles([]); await load();
    } catch (e2) { setError(e2.message); }
    finally { setBusy(false); }
  };
  const statusTone = (status) => status === 'published' ? 'success' : status === 'rejected' ? 'danger' : 'warning';
  return <div className="page-stack"><PageHeading eyebrow="CONTRIBUTE · SHARE KNOWLEDGE" title="Community contributions" subtitle="Submit a question, MCQ, PDF, or learning resource for the Mathforces library." action={<div className="header-stat"><FilePlus2 size={19} /><div><strong>{items.length}</strong><span>your submissions</span></div></div>} />
    <div className="dashboard-columns contribute-columns"><Panel title="Submit a contribution" subtitle="New posts enter moderation, then publish when approved or after 6.5 hours if still pending."><ErrorNotice message={error} /><SuccessNotice message={success} /><form className="form-stack" onSubmit={submit}>
      <label className="field"><span>Contribution type</span><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="question">Written question</option><option value="mcq">Multiple-choice question</option><option value="pdf">PDF / past paper</option><option value="resource">Learning resource</option></select></label>
      <label className="field"><span>Title</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="Give your contribution a clear title" /></label>
      {['question', 'mcq'].includes(form.type) ? <label className="field"><span>Question statement</span><textarea value={form.questionStatement} onChange={(e) => setForm({ ...form, questionStatement: e.target.value })} rows={5} required placeholder="Write the complete question…" /></label> : <label className="field"><span>Description</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} placeholder="What does this resource contain?" /></label>}
      {form.type === 'mcq' && <div className="mcq-option-editor"><span className="field-label">Answer options</span>{form.options.map((option, i) => <label className="field" key={option.label}><span>Option {option.label}</span><input value={option.text} onChange={(e) => updateOption(i, e.target.value)} placeholder={`Enter option ${option.label}`} /></label>)}<label className="field"><span>Correct answer</span><select required value={form.correctOption} onChange={(e) => setForm({ ...form, correctOption: e.target.value })}><option value="">Choose correct option</option>{form.options.filter((option) => option.text.trim()).map((option) => <option key={option.label} value={option.label}>Option {option.label}</option>)}</select></label></div>}
      <div className="form-grid"><label className="field"><span>Topic</span><input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} /></label><label className="field"><span>Difficulty</span><select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></label></div>
      <div className={`file-picker ${dragging ? 'dragging' : ''}`} onClick={() => fileRef.current?.click()} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}><UploadCloud size={22} /><div><strong>Attach files</strong><span>Drop a PDF or image, or browse your device · up to 8 files.</span></div><input hidden ref={fileRef} type="file" multiple accept="image/*,application/pdf" onChange={(e) => addFiles(e.target.files)} /></div>
      {files.map((file, i) => <div className="selected-file" key={`${file.name}-${i}`}><span>{file.name}</span><small>{(file.size / 1024 / 1024).toFixed(2)} MB</small><button type="button" className="icon-button" onClick={() => setFiles((current) => current.filter((_, index) => index !== i))}>×</button></div>)}
      <div className="notice notice-info"><Clock3 size={16} /> If an admin does not review your contribution within 6.5 hours, it will be published automatically. Explicitly rejected posts are not published.</div>
      <button className="button button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'} <Send size={15} /></button>
    </form></Panel>
      <Panel title="Your contribution history" subtitle="Follow the status of your community submissions">{items.length ? <div className="contribution-history">{items.map((item) => <div className="contribution-row" key={item._id}><div className="contribution-type-icon"><FileText size={18} /></div><div className="contribution-main"><strong>{item.title}</strong><span>{item.type.toUpperCase()} · {new Date(item.createdAt).toLocaleDateString()}</span>{item.reviewNote && <small>{item.reviewNote}</small>}</div><div className="contribution-state"><Badge tone={statusTone(item.status)}>{item.status}</Badge><small>{item.status === 'pending' ? `Auto-publish ${new Date(item.autoPublishAt).toLocaleString()}` : `${item.pointsAwarded || 0} points`}</small></div></div>)}</div> : <EmptyState title="No contributions yet" text="Your submissions and their review status will appear here." />}</Panel>
    </div>
  </div>;
}
