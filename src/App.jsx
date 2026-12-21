import { useApp } from './store.jsx';
import { useRoute, navigate } from './router.js';
import { CITIES } from '../shared/cities.js';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Community from './pages/Community.jsx';
import Resources from './pages/Resources.jsx';
import Safety from './pages/Safety.jsx';
import Assistant from './pages/Assistant.jsx';
import SOS from './pages/SOS.jsx';
import RequestDetail from './pages/RequestDetail.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import More from './pages/More.jsx';

const REGIONS = CITIES.map((c) => c.region);

function NavButton({ item, active, badge }) {
  return (
    <button className={active ? 'active' : ''} onClick={() => navigate(`/${item.key}`)} aria-current={active ? 'page' : undefined}>
      <span className="ni" aria-hidden="true">{item.icon}</span>
      <span>{item.label}</span>
      {badge ? <span className="dot" style={{ position: 'static', marginLeft: 2 }}>{badge > 9 ? '9+' : badge}</span> : null}
    </button>
  );
}

export default function App() {
  const app = useApp();
  const route = useRoute();
  const { ready, user, unread, online, queue, region, setRegion, toasts, syncNow, isCoordinator, isProvider } = app;

  if (!ready) {
    return <div className="auth-wrap"><div className="auth-card"><div className="loading">Starting SAFENET…</div></div></div>;
  }

  if (!user || route.page === 'login') {
    return (
      <>
        <Login />
        <Toasts toasts={toasts} />
      </>
    );
  }

  const canDashboard = isCoordinator || isProvider;
  const page = route.page;
  const showRegion = ['home', 'community', 'resources', 'sos'].includes(page);

  let body = null;
  if (page === 'home') body = <Home />;
  else if (page === 'community') body = <Community />;
  else if (page === 'resources') body = <Resources />;
  else if (page === 'safety') body = <Safety />;
  else if (page === 'assistant') body = <Assistant />;
  else if (page === 'sos') body = <SOS />;
  else if (page === 'request') body = <RequestDetail id={route.param} />;
  else if (page === 'dashboard') body = canDashboard ? <Dashboard /> : <Home />;
  else if (page === 'notifications') body = <Notifications />;
  else if (page === 'profile') body = <Profile />;
  else if (page === 'more') body = <More />;
  else body = <Home />;

  const sideMain = [
    { key: 'home', label: 'Home', icon: '⌂' },
    { key: 'community', label: 'Community', icon: '◉' },
    { key: 'resources', label: 'Resources', icon: '▤' },
    { key: 'safety', label: 'Safety Centre', icon: '✚' },
    { key: 'assistant', label: 'AI Assistant', icon: '✦' },
    { key: 'sos', label: 'SOS', icon: '☎' },
  ];

  const initials = (user.name || 'U')
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand" onClick={() => navigate('/home')}>
          <span className="logo-mark">S</span>
          <span>SAFENET</span>
        </div>
        <nav className="side-nav" aria-label="Primary">
          {sideMain.map((it) => (
            <button key={it.key} className={page === it.key ? 'active' : ''} onClick={() => navigate(`/${it.key}`)}>
              <span aria-hidden="true">{it.icon}</span> {it.label}
            </button>
          ))}
          {canDashboard ? (
            <>
              <div className="sep">Manage</div>
              <button className={page === 'dashboard' ? 'active' : ''} onClick={() => navigate('/dashboard')}>
                <span aria-hidden="true">▦</span> {isCoordinator ? 'Coordinator dashboard' : 'Provider dashboard'}
              </button>
            </>
          ) : null}
          <div className="sep">Account</div>
          <button className={page === 'notifications' ? 'active' : ''} onClick={() => navigate('/notifications')}>
            <span aria-hidden="true">🔔</span> Notifications {unread ? <span className="chip red">{unread > 9 ? '9+' : unread}</span> : null}
          </button>
          <button className={page === 'profile' ? 'active' : ''} onClick={() => navigate('/profile')}>
            <span aria-hidden="true">◑</span> Profile & accessibility
          </button>
        </nav>
        <div className="side-foot">
          <div className="side-user">
            <span className="avatar">{initials}</span>
            <div style={{ minWidth: 0 }}>
              <div className="strong" style={{ fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.name}</div>
              <div className="tiny" style={{ color: '#9db8d8', textTransform: 'capitalize' }}>
                {user.role}{['ngo', 'hospital', 'shelter', 'coordinator'].includes(user.role) ? (user.verified ? ' · verified' : ' · pending verification') : ''}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="brand" onClick={() => navigate('/home')}>
            <span className="logo-mark">S</span>
            <span>SAFENET</span>
          </div>
          <div className="topbar-right">
            {showRegion ? (
              <select className="region-select" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            ) : null}
            <button className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => navigate('/notifications')}>
              🔔{unread ? <span className="dot">{unread > 9 ? '9+' : unread}</span> : null}
            </button>
            <button className="icon-btn" aria-label="Profile" onClick={() => navigate('/profile')}>
              {initials}
            </button>
          </div>
        </header>

        {!online ? (
          <div className="offline-banner" role="status">
            <span>You are offline. Cached pages and the on-device guidance pack still work; changes are saved and synced automatically.</span>
          </div>
        ) : null}
        {queue > 0 ? (
          <div className="sync-banner" role="status">
            <span>{queue} change{queue > 1 ? 's' : ''} waiting to sync{online ? '.' : ' — will send when you are back online.'}</span>
            {online ? <button className="btn small navy" onClick={() => syncNow()}>Sync now</button> : null}
          </div>
        ) : null}

        <main className="content">{body}</main>

        <nav className="bottom-nav" aria-label="Mobile navigation">
          <NavButton item={{ key: 'home', label: 'Home', icon: '⌂' }} active={page === 'home'} />
          <NavButton item={{ key: 'community', label: 'Community', icon: '◉' }} active={page === 'community'} />
          <button className="sos" onClick={() => navigate('/sos')} aria-label="SOS emergency">
            <span className="ni" aria-hidden="true">SOS</span>
            <span>Emergency</span>
          </button>
          <NavButton item={{ key: 'assistant', label: 'Assistant', icon: '✦' }} active={page === 'assistant'} />
          <NavButton item={{ key: 'more', label: 'More', icon: '⋯' }} active={['more', 'resources', 'safety', 'dashboard', 'profile', 'notifications'].includes(page)} badge={unread} />
        </nav>
      </div>

      <Toasts toasts={toasts} />
    </div>
  );
}

function Toasts({ toasts }) {
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>{t.message}</div>
      ))}
    </div>
  );
}
