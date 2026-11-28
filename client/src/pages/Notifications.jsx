import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock3, MessageSquareText, Trophy, FileText, ShieldCheck, Star } from 'lucide-react';
import api from '../api/client';
import { EmptyState, PageHeading, Panel } from '../components/UI';

const icons = { contest: Trophy, submission: FileText, contribution: Star, discussion: MessageSquareText, system: ShieldCheck };
export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const load = () => api.get('/notifications').then(({ data }) => { setItems(data.notifications); setUnread(data.unreadCount); }).catch(() => {});
  useEffect(() => { load(); }, []);
  const markAll = async () => { await api.patch('/notifications/read-all'); load(); };
  const markRead = async (item) => { if (!item.readAt) await api.patch(`/notifications/${item._id}/read`); load(); if (item.href) navigate(item.href); };
  return <div className="page-stack"><PageHeading eyebrow="STAY IN THE LOOP" title="Notifications" subtitle="Contest updates, submission results, replies, and contribution reviews." action={<button className="button button-ghost" onClick={markAll}><CheckCheck size={16} /> Mark all read</button>} />
    <Panel title="Recent activity" subtitle={`${unread} unread notifications`}>
      {items.length ? <div className="notification-list">{items.map((item) => { const Icon = icons[item.type] || Bell; return <button className={`notification-row ${item.readAt ? '' : 'unread'}`} key={item._id} onClick={() => markRead(item)}><div className={`notification-type-icon ${item.type}`}><Icon size={20} /></div><div className="notification-copy"><strong>{item.title}</strong><p>{item.message}</p><small><Clock3 size={12} /> {new Date(item.createdAt).toLocaleString()}</small></div>{!item.readAt && <i className="unread-dot" />}</button>; })}</div> : <EmptyState title="You're all caught up" text="New activity from contests, discussions, and contributions will appear here." />}
    </Panel>
  </div>;
}
