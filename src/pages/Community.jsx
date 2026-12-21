import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { useRoute, navigate } from '../router.js';
import { request } from '../api.js';
import { CITIES, INCIDENT_CATEGORIES, REQUEST_TYPES } from '../../shared/cities.js';
import { Loading, ErrorBox, InfoBox, Empty, Modal, Field, StatusChip, SimChip, timeAgo, TabBar, SeveChip } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const cats = (INCIDENT_CATEGORIES || []).map((c) => (typeof c === 'string' ? { key: c, label: c } : c));
const reqTypes = (REQUEST_TYPES || []).map((c) => (typeof c === 'string' ? { key: c, label: c } : c));
const VERDICT_TONE = { likely_true: 'green', needs_review: 'amber', suspicious: 'amber', likely_false: 'red', unverified: 'outline' };

function proj(lat, lng) {
  // Simple schematic equirectangular projection over India's bounding box.
  const x = ((lng - 67) / (98 - 67)) * 100;
  const y = ((37 - lat) / (37 - 5)) * 100;
  return { x: Math.max(1, Math.min(99, x)), y: Math.max(1, Math.min(99, y)) };
}

// ─────────────────────────── Reports tab ───────────────────────────
function ReportsTab({ initialNew }) {
  const { user, isVerifiedCoordinator, region: appRegion, toast, bump, tick } = useApp();
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState('all');
  const [scope, setScope] = useState('all');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [showForm, setShowForm] = useState(!!initialNew);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(() => {
    setErr('');
    const q = new URLSearchParams();
    if (status !== 'all') q.set('status', status);
    if (scope === 'mine') q.set('mine', '1');
    else if (scope === 'region' && appRegion) q.set('region', appRegion);
    request(`/reports?${q.toString()}`)
      .then((d) => setReports(d.reports || []))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [status, scope, appRegion]);

  useEffect(() => { setLoading(true); load(); }, [load, tick]);
  useEffect(() => { if (initialNew) setShowForm(true); }, [initialNew]);

  return (
    <div className="stack">
      <div className="row space wrap">
        <div className="row wrap">
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by verification status">
            <option value="all">All statuses</option>
            <option value="submitted">Awaiting verification</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
          <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Filter by scope">
            <option value="all">All regions</option>
            <option value="region">My region ({appRegion || '—'})</option>
            <option value="mine">Reported by me</option>
          </select>
        </div>
        <button className="btn teal" onClick={() => setShowForm(true)}>＋ New incident report</button>
      </div>
      <InfoBox>Reports are screened by the <strong>TruthGuard</strong> agent and only become “Verified” after a verified coordinator reviews them. Unverified reports are never shown as alerts.</InfoBox>
      <ErrorBox>{err}</ErrorBox>
      {loading ? <Loading /> : reports.length === 0 ? <Empty>No incident reports match this filter yet.</Empty> : (
        <div className="stack">
          {reports.map((r) => {
            const tg = r.truthguard || {};
            const verdictKey = String(tg.verdict || '').toLowerCase().replace(/\s+/g, '_');
            return (
              <article key={r.id} className="card">
                <div className="row space wrap">
                  <div className="row wrap">
                    <StatusChip status={r.status} />
                    <span className="chip blue">{String(r.category || '').replace(/_/g, ' ')}</span>
                    <span className={`chip ${VERDICT_TONE[verdictKey] || 'outline'}`} title="TruthGuard verification agent verdict">TruthGuard {tg.score != null ? `${tg.score}/100` : '—'} · {String(tg.verdict || 'n/a').replace(/_/g, ' ')}</span>
                    <SimChip show={!!r.simulated} />
                  </div>
                  <span className="tiny muted">{timeAgo(r.created_at)}</span>
                </div>
                <h3>{r.title}</h3>
                <p className="small">{r.description}</p>
                <div className="tiny muted">
                  {r.region}{r.address ? ` · ${r.address}` : ''} · Reported by {r.reporter_name || 'a citizen'} · {r.people_affected || 1} affected
                </div>
                {tg.reasons?.length ? (
                  <details style={{ marginTop: 8 }}>
                    <summary className="small strong">TruthGuard reasoning ({tg.reasons.length})</summary>
                    <ul className="plain-list small">{tg.reasons.map((x, i) => <li key={i}>{typeof x === 'string' ? x : x.detail || x.label || JSON.stringify(x)}</li>)}</ul>
                  </details>
                ) : null}
                {r.verification_note ? <p className="small" style={{ marginTop: 6 }}><strong>Coordinator note:</strong> {r.verification_note}</p> : null}
                {openId === r.id && r.timeline?.length ? (
                  <div className="info-box" style={{ marginTop: 8 }}>
                    <strong>Audit trail</strong>
                    <ul className="plain-list small">
                      {r.timeline.map((t, i) => <li key={i}>{t.created_at ? `${new Date(t.created_at).toLocaleString('en-IN')} — ` : ''}{t.actor_name || 'system'}: {t.event || t.detail || t.action} {t.detail && t.event ? `— ${t.detail}` : ''}</li>)}
                    </ul>
                  </div>
                ) : null}
                {r.linked_requests?.length ? (
                  <div className="row wrap" style={{ marginTop: 8 }}>
                    <span className="tiny muted">Linked help requests:</span>
                    {r.linked_requests.map((lr) => (
                      <button key={lr.id} className="btn small outline" onClick={() => navigate(`/request/${lr.id}`)}>#{lr.id} {lr.type} · {lr.status}</button>
                    ))}
                  </div>
                ) : null}
                <div className="row wrap" style={{ marginTop: 10 }}>
                  <button className="btn small outline" onClick={() => navigate(`/sos?report_id=${r.id}&type=${encodeURIComponent(r.category === 'medical' ? 'medical' : r.category === 'food' ? 'food' : r.category === 'water' ? 'water' : 'supplies')}&region=${encodeURIComponent(r.region || '')}`)}>Request help linked to this report</button>
                  {r.timeline?.length ? <button className="btn small outline" onClick={() => setOpenId(openId === r.id ? null : r.id)}>{openId === r.id ? 'Hide audit trail' : 'View audit trail'}</button> : null}
                </div>
                {isVerifiedCoordinator && r.status === 'submitted' ? <VerifyBox report={r} onDone={() => { toast('Report reviewed', 'success'); bump(); }} /> : null}
              </article>
            );
          })}
        </div>
      )}
      {showForm ? <NewReportModal onClose={() => { setShowForm(false); navigate('/community?tab=reports'); }} onDone={(rep) => { setShowForm(false); toast(rep?.__queued ? 'Saved offline — will sync automatically' : 'Report submitted for verification', 'success'); bump(); load(); }} /> : null}
    </div>
  );
}

function VerifyBox({ report, onDone }) {
  const { toast, bump } = useApp();
  const [note, setNote] = useState('');
  const [publish, setPublish] = useState(false);
  const [severity, setSeverity] = useState(report.severity_hint || 'moderate');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const act = async (decision) => {
    setBusy(true); setErr('');
    try {
      const body = { decision, note };
      if (decision === 'verified' && publish) {
        body.publish_alert = {
          title: report.title,
          severity,
          type: ['flood', 'fire', 'earthquake', 'heatwave', 'drought', 'medical'].includes(report.category) ? report.category : 'other',
          description: report.description,
          guidance: 'Follow the Safety Centre guidance in SAFENET and instructions from local authorities.',
          source: `Verified citizen report #${report.id}`,
        };
      }
      await request(`/reports/${report.id}/verify`, { method: 'POST', body });
      onDone();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="info-box" style={{ marginTop: 10 }}>
      <strong>Coordinator verification</strong>
      <div className="row wrap" style={{ marginTop: 6 }}>
        <input placeholder="Verification note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: '1 1 220px' }} />
        <button className="btn small teal" disabled={busy} onClick={() => act('verified')}>✓ Verify report</button>
        <button className="btn small outline" disabled={busy} onClick={() => act('rejected')}>✕ Reject</button>
      </div>
      <label className="row small" style={{ marginTop: 6, gap: 6 }}>
        <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} style={{ width: 'auto' }} />
        Also issue a verified public alert from this report
        {publish ? (
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} style={{ width: 'auto' }}>
            {['low', 'moderate', 'high', 'critical'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : null}
      </label>
      <ErrorBox>{err}</ErrorBox>
    </div>
  );
}

function NewReportModal({ onClose, onDone }) {
  const { region, toast } = useApp();
  const [form, setForm] = useState({
    title: '', category: cats[0]?.key || 'other', description: '', region: region || REGIONS[0] || '',
    address: '', people_affected: 1, severity_hint: 'moderate', alert_id: '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (form.title.trim().length < 4) return setErr('Give the incident a short descriptive title.');
    if (form.description.trim().length < 10) return setErr('Describe what happened (at least 10 characters) so TruthGuard can screen it.');
    setBusy(true);
    try {
      const client_id = `rep-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const body = { ...form, people_affected: Number(form.people_affected) || 1, alert_id: form.alert_id || undefined, client_id };
      const res = await request('/reports', { method: 'POST', body, queue: true });
      if (res.__queued) toast('You are offline — the report is stored on this device and will sync automatically.', 'warning');
      onDone(res);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Report an incident" onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <Field label="Title"><input value={form.title} onChange={set('title')} placeholder="e.g. Waterlogging on Main Road near school" maxLength={140} /></Field>
        <div className="row wrap">
          <Field label="Category">
            <select value={form.category} onChange={set('category')}>{cats.map((c) => <option key={c.key} value={c.key}>{c.label || c.key}</option>)}</select>
          </Field>
          <Field label="Severity (your estimate)">
            <select value={form.severity_hint} onChange={set('severity_hint')}>{['low', 'moderate', 'high', 'critical'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
          </Field>
          <Field label="People affected"><input type="number" min="1" value={form.people_affected} onChange={set('people_affected')} /></Field>
        </div>
        <Field label="Description" hint="What do you see? Location details, water level / fire / damage, whether anyone is trapped. TruthGuard checks for specificity and urgency keywords.">
          <textarea rows="4" value={form.description} onChange={set('description')} maxLength={2000} />
        </Field>
        <div className="row wrap">
          <Field label="Region">
            <select value={form.region} onChange={set('region')}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select>
          </Field>
          <Field label="Address / landmark"><input value={form.address} onChange={set('address')} placeholder="Street, colony, landmark" /></Field>
        </div>
        <ErrorBox>{err}</ErrorBox>
        <div className="row wrap">
          <button className="btn teal" disabled={busy} type="submit">{busy ? 'Sending…' : 'Submit for TruthGuard verification'}</button>
          <button className="btn outline" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// ─────────────────────────── Requests tab ───────────────────────────
function RequestsTab() {
  const { tick } = useApp();
  const [list, setList] = useState([]);
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    setErr('');
    const q = status === 'active' ? 'status=open,provider_confirmed,approved' : status === 'all' ? '' : `status=${status}`;
    request(`/requests?${q}`)
      .then((d) => { if (alive) setList(d.requests || []); })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [status, tick]);
  return (
    <div className="stack">
      <div className="row space wrap">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter requests" style={{ maxWidth: 220 }}>
          <option value="active">Active requests</option>
          <option value="all">All requests</option>
          <option value="open">Awaiting provider</option>
          <option value="provider_confirmed">Provider confirmed</option>
          <option value="approved">Approved</option>
          <option value="fulfilled">Delivered</option>
          <option value="resolved">Resolved</option>
        </select>
        <button className="btn teal" onClick={() => navigate('/sos?new=1')}>＋ Request help</button>
      </div>
      <ErrorBox>{err}</ErrorBox>
      {loading ? <Loading /> : list.length === 0 ? <Empty>No help requests match this filter.</Empty> : (
        <div className="stack">
          {list.map((r) => (
            <button key={r.id} className="link-card" onClick={() => navigate(`/request/${r.id}`)}>
              <span className="link-ico" aria-hidden="true">◈</span>
              <span className="grow" style={{ textAlign: 'left' }}>
                <span className="strong">{String(r.type).replace(/^\w/, (c) => c.toUpperCase())} · {r.title || `${r.people_count} people`}</span>
                <span className="tiny muted" style={{ display: 'block' }}>{r.region} · {r.urgency} urgency · {timeAgo(r.created_at)} · requester {r.requester_name || '—'}</span>
                <span className="row wrap" style={{ marginTop: 4 }}>
                  <StatusChip status={r.status} />
                  <SimChip show={!!r.simulated} />
                  <span className="tiny muted">{(r.matches || []).filter((m) => !['declined'].includes(m.status)).length} provider match(es)</span>
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────── Volunteers tab ───────────────────────────
function VolunteersTab() {
  const { user, isVolunteer, region: appRegion, tick, toast, bump } = useApp();
  const [list, setList] = useState([]);
  const [mine, setMine] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ skills: '', region: appRegion || REGIONS[0], availability: 'available', transport: '', can_travel_km: 10 });
  useEffect(() => {
    let alive = true;
    const q = appRegion ? `?region=${encodeURIComponent(appRegion)}` : '';
    Promise.allSettled([request(`/volunteers${q}`)])
      .then(([v]) => {
        if (!alive) return;
        if (v.status === 'fulfilled') {
          const all = v.value.volunteers || [];
          setList(all);
          const myRec = all.find((x) => x.user_id === user?.id);
          if (myRec) setMine(myRec);
        } else setErr(v.reason?.message || '');
        setLoading(false);
      });
    return () => { alive = false; };
  }, [appRegion, tick, user?.id]);
  useEffect(() => { if (mine) setForm({ skills: mine.skills || '', region: mine.region || appRegion, availability: mine.availability || 'available', transport: mine.transport || '', can_travel_km: mine.can_travel_km || 10 }); }, [mine, appRegion]);
  const save = async (e) => {
    e.preventDefault();
    try {
      await request('/volunteers/me', { method: 'PUT', body: { ...form, can_travel_km: Number(form.can_travel_km) || 0 } });
      toast('Volunteer availability saved', 'success'); bump();
    } catch (e2) { setErr(e2.message); }
  };
  const leave = async () => {
    try { await request('/volunteers/me', { method: 'DELETE' }); toast('You are no longer listed as a volunteer', 'info'); setMine(null); bump(); } catch (e2) { setErr(e2.message); }
  };
  return (
    <div className="stack">
      <ErrorBox>{err}</ErrorBox>
      {(isVolunteer || mine) ? (
        <form className="card stack" onSubmit={save}>
          <h2>My volunteer profile</h2>
          <div className="row wrap">
            <Field label="Skills (comma separated)"><input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="first aid, cooking, driving, translation" /></Field>
            <Field label="Region"><select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
            <Field label="Availability"><select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })}>{['available', 'busy', 'on_call', 'unavailable'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></Field>
            <Field label="Transport"><input value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })} placeholder="bike, car, none, on foot" /></Field>
            <Field label="Can travel (km)"><input type="number" min="0" value={form.can_travel_km} onChange={(e) => setForm({ ...form, can_travel_km: e.target.value })} /></Field>
          </div>
          <div className="row wrap">
            <button className="btn teal" type="submit">Save my availability</button>
            {mine ? <button className="btn outline" type="button" onClick={leave}>Remove me from volunteers</button> : null}
          </div>
          <p className="tiny muted">Volunteer sign-up is available to accounts with the Volunteer role. Providers and volunteers can receive requests when the matching agent finds a fit.</p>
        </form>
      ) : (
        <InfoBox>Sign in with a <strong>Volunteer</strong> account to register your skills and availability. Below are volunteers near {appRegion || 'all regions'}.</InfoBox>
      )}
      {loading ? <Loading /> : list.length === 0 ? <Empty>No volunteers registered for this region yet.</Empty> : (
        <div className="grid">
          {list.map((v) => (
            <article key={v.id} className="card">
              <div className="row space wrap">
                <strong>{v.name}</strong>
                <span className="row wrap"><StatusChip status={v.availability} /><SimChip show={!!v.simulated} /></span>
              </div>
              <div className="small muted">{v.region} · can travel {v.can_travel_km ?? '—'} km</div>
              {v.skills ? <div className="small" style={{ marginTop: 6 }}>Skills: {v.skills}</div> : null}
              {v.transport ? <div className="small muted">Transport: {v.transport}</div> : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────── Map tab ───────────────────────────
function MapTab() {
  const { region: appRegion, tick } = useApp();
  const [scope, setScope] = useState(appRegion || 'all');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const q = scope && scope !== 'all' ? `?region=${encodeURIComponent(scope)}` : '';
    request(`/map${q}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [scope, tick]);
  const legend = [
    ['provider', 'Verified providers', '#0f9d8f', 'square'],
    ['request', 'Active help requests', '#d62828', 'circle'],
    ['report', 'Verified reports (7d)', '#b96e00', 'circle'],
    ['alert', 'Active alerts', '#0b2545', 'ring'],
  ];
  return (
    <div className="stack">
      <div className="row space wrap">
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Map region" style={{ maxWidth: 260 }}>
          <option value="all">All regions</option>
          {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <div className="row wrap small">
          {legend.map(([k, label, color, shape]) => (
            <span key={k} className="row small" style={{ gap: 5 }}>
              <span style={{ display: 'inline-block', width: 10, height: 10, background: color, borderRadius: shape === 'circle' ? '50%' : shape === 'ring' ? '50%' : 2, border: shape === 'ring' ? '2px solid #0b2545' : 'none', boxSizing: 'border-box' }} />
              {label}
            </span>
          ))}
        </div>
      </div>
      <ErrorBox>{err}</ErrorBox>
      {loading && !data ? <Loading /> : data ? (
        <div className="card">
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: 'auto', maxHeight: 480, background: '#eef4fa', borderRadius: 12 }} role="img" aria-label="Schematic resource map">
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#dbe3ee" strokeWidth="0.3" />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="url(#grid)" />
            {(data.alerts || []).map((a) => { const p = proj(a.lat, a.lng); return <circle key={`al${a.id}`} cx={p.x} cy={p.y} r="3.2" fill="none" stroke="#0b2545" strokeWidth="1" opacity="0.75"><title>{`Alert: ${a.title} (${a.region})`}</title></circle>; })}
            {(data.providers || []).map((pr) => { const p = proj(pr.lat, pr.lng); return <rect key={`p${pr.id}`} x={p.x - 1.6} y={p.y - 1.6} width="3.2" height="3.2" rx="0.6" fill="#0f9d8f" stroke="#fff" strokeWidth="0.4"><title>{`${pr.org_name || pr.name} (${pr.role}) — ${pr.region}: ${(pr.availability || []).map((x) => `${x.item} ${x.quantity_available}${x.unit}`).join(', ') || 'no declared stock'}`}</title></rect>; })}
            {(data.reports || []).map((rp) => { const p = proj(rp.lat, rp.lng); return <circle key={`r${rp.id}`} cx={p.x} cy={p.y} r="1.2" fill="#b96e00" opacity="0.85"><title>{`Verified report: ${rp.title} (${rp.region})`}</title></circle>; })}
            {(data.requests || []).map((rq) => { const p = proj(rq.lat, rq.lng); return <circle key={`q${rq.id}`} cx={p.x} cy={p.y} r="1.9" fill="#d62828" stroke="#fff" strokeWidth="0.4"><title>{`Request #${rq.id}: ${rq.type} for ${rq.people_count} people (${rq.region}) — ${rq.status}`}</title></circle>; })}
          </svg>
          <p className="tiny muted" style={{ marginTop: 8 }}>{data.note} Positions for records without GPS coordinates are plotted at their city centre. Hover/tap markers for details. {data.providers?.length || 0} providers · {data.requests?.length || 0} requests · {data.reports?.length || 0} reports · {data.alerts?.length || 0} alerts.</p>
          {(data.providers || []).length ? (
            <details style={{ marginTop: 6 }}>
              <summary className="small strong">Provider stock on map ({data.providers.length})</summary>
              <ul className="plain-list small">
                {data.providers.map((pr) => <li key={pr.id}><strong>{pr.org_name || pr.name}</strong> ({pr.region}) — {(pr.availability || []).map((x) => `${x.item} × ${x.quantity_available} ${x.unit} [${x.status}]`).join('; ') || 'no stock declared'} <SimChip show={!!pr.simulated} /></li>)}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function Community() {
  const route = useRoute();
  const tab = route.query.get('tab') || 'reports';
  const isNew = route.query.get('new') === '1';
  const tabs = useMemo(() => [
    { key: 'reports', label: 'Incident reports' },
    { key: 'requests', label: 'Help requests' },
    { key: 'volunteers', label: 'Volunteers' },
    { key: 'map', label: 'Resource map' },
  ], []);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Community</h1><p className="muted">Report incidents, see help requests, find volunteers and the live resource map.</p></div></div>
      <TabBar tabs={tabs} value={tab} onChange={(k) => navigate(`/community?tab=${k}`)} />
      {tab === 'reports' ? <ReportsTab initialNew={isNew} /> : null}
      {tab === 'requests' ? <RequestsTab /> : null}
      {tab === 'volunteers' ? <VolunteersTab /> : null}
      {tab === 'map' ? <MapTab /> : null}
    </div>
  );
}
