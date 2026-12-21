import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { InfoBox } from '../ui.jsx';

export default function More() {
  const app = useApp();
  const canDashboard = app.isCoordinator || app.isProvider;
  const items = [
    { key: 'resources', title: 'Resources', desc: 'Personal & community inventories', icon: '▤' },
    { key: 'safety', title: 'Safety Centre', desc: 'Offline guidance for floods, fires, earthquakes, heatwaves, droughts', icon: '✚' },
    ...(canDashboard
      ? [{ key: 'dashboard', title: app.isCoordinator ? 'Coordinator dashboard' : 'Provider dashboard', desc: 'Availability, approvals, agents & impact', icon: '▦' }]
      : []),
    { key: 'notifications', title: 'Notifications', desc: app.unread ? `${app.unread} unread` : 'All caught up', icon: '🔔' },
    { key: 'profile', title: 'Profile & accessibility', desc: 'Region, health/accessibility profile, language', icon: '◑' },
  ];
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>More</h1>
          <p className="muted">Signed in as {app.user?.name} ({app.user?.role}{app.user?.verified ? ', verified' : ''})</p>
        </div>
      </div>
      <div className="stack">
        {items.map((it) => (
          <button key={it.key} className="link-card" onClick={() => navigate(`/${it.key}`)}>
            <span className="link-ico" aria-hidden="true">{it.icon}</span>
            <span className="grow" style={{ textAlign: 'left' }}>
              <span className="strong">{it.title}</span>
              <span className="tiny muted" style={{ display: 'block' }}>{it.desc}</span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <InfoBox>
        SAFENET is a coordination tool, not a replacement for emergency services. Weather and AQI come from Open-Meteo when reachable; alerts are created only by verified coordinators; provider availability only changes when a provider declares it. Nothing is promised until a provider confirms and a coordinator approves.
      </InfoBox>
      <button className="btn outline danger" onClick={() => app.logout()}>Sign out</button>
    </div>
  );
}
