import { useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { request } from '../api.js';
import { Loading, Empty, ErrorBox, timeAgo } from '../ui.jsx';

export default function Notifications() {
  const { setUnread, toast, tick, bump } = useApp();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  useEffect(() => {
    request('/notifications')
      .then((d) => setList(d.notifications || []))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [tick]);
  const open = async (n) => {
    if (!n.read) {
      try { await request(`/notifications/${n.id}/read`, { method: 'POST', body: {} }); } catch { /* non-critical */ }
      setList((l) => l.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, (u || 1) - 1));
    }
    if (n.link) {
      const target = String(n.link).startsWith('/') ? n.link : `/${n.link}`;
      navigate(target);
    }
  };
  const all = async () => {
    try { await request('/notifications/read-all', { method: 'POST', body: {} }); setList((l) => l.map((x) => ({ ...x, read: true }))); setUnread(0); toast('All notifications marked read', 'info'); } catch (e) { setErr(e.message); }
  };
  const unread = list.filter((n) => !n.read).length;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Notifications</h1><p className="muted">Alerts, verification outcomes, provider confirmations and follow-ups.</p></div>
        {unread ? <button className="btn outline" onClick={all}>Mark all read</button> : null}
      </div>
      <ErrorBox>{err}</ErrorBox>
      {loading ? <Loading /> : list.length === 0 ? <Empty>No notifications yet. You will be notified when alerts are issued in your region or when something changes on your requests.</Empty> : (
        <div className="stack">
          {list.map((n) => (
            <button key={n.id} className={`link-card ${n.read ? '' : 'unread'}`} onClick={() => open(n)} style={{ fontWeight: n.read ? 'normal' : '600' }}>
              <span className="link-ico" aria-hidden="true">{n.kind === 'alert' ? '⚠' : n.kind === 'warning' ? '△' : n.kind === 'success' ? '✓' : 'ℹ'}</span>
              <span className="grow" style={{ textAlign: 'left' }}>
                <span className="strong">{n.title}</span>
                {n.body ? <span className="small muted" style={{ display: 'block', fontWeight: 'normal' }}>{n.body}</span> : null}
                <span className="tiny muted">{timeAgo(n.created_at)}{n.link ? ' · tap to open' : ''}</span>
              </span>
              {!n.read ? <span className="chip teal">New</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
