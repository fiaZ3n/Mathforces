import { useEffect, useState } from 'react';
import { BookOpen, FileText, ExternalLink, Download, Compass } from 'lucide-react';
import api from '../api/client';
import { Avatar, Badge, EmptyState, PageHeading, Panel } from '../components/UI';

export default function Resources() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get('/contributions/resources').then(({ data }) => setItems(data.contributions)).catch(() => {}); }, []);
  return <div className="page-stack"><PageHeading eyebrow="EXPLORE · LEARN · DISCOVER" title="Learning resources" subtitle="Past papers, notes, PDFs, and useful material contributed by the community." action={<a href="/contributions" className="button button-primary">Share a resource <ExternalLink size={15} /></a>} />
    <div className="resource-callout"><Compass size={25} /><div><strong>Knowledge grows when it is shared.</strong><p>Community submissions are reviewed before they appear here. Pending items automatically publish after 6.5 hours unless rejected.</p></div></div>
    <Panel title="Community library" subtitle={`${items.length} published resources`}>
      {items.length ? <div className="resource-grid">{items.map((item) => <article className="resource-card" key={item._id}><div className="resource-icon"><FileText size={22} /></div><Badge tone="blue">{item.type === 'pdf' ? 'PDF' : 'Resource'}</Badge><h3>{item.title}</h3><p>{item.description || 'A resource shared by a Mathforces contributor.'}</p><div className="resource-author"><Avatar user={item.contributor} size="sm" /><span>Shared by @{item.contributor?.username || 'member'}</span></div><div className="resource-files">{item.files?.map((file, i) => <a href={file.url} target="_blank" rel="noreferrer" key={i}><Download size={14} /> {file.name || `Open file ${i + 1}`}</a>)}</div></article>)}</div> : <EmptyState title="No resources published yet" text="Contribute a set of notes or a past paper to start building the library." />}
    </Panel>
  </div>;
}
