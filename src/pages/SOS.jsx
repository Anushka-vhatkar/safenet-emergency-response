import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { useRoute, navigate } from '../router.js';
import { request } from '../api.js';
import { CITIES, REQUEST_TYPES } from '../../shared/cities.js';
import { HELPLINES } from '../../shared/kb.js';
import { Field, ErrorBox, InfoBox, StatusChip, timeAgo, Loading, Empty, SimChip } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const types = (REQUEST_TYPES || []).map((c) => (typeof c === 'string' ? { key: c, label: c } : c));
const TYPE_ICONS = { food: '🍚', water: '💧', shelter: '🏠', medical: '⚕', supplies: '📦', rescue: '🚤' };

export default function SOS() {
  const route = useRoute();
  const { user, profile, region: appRegion, toast, bump, tick, isCoordinator, isProvider } = useApp();
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [showForm, setShowForm] = useState(route.query.get('new') === '1');
  const [result, setResult] = useState(null);

  const load = useCallback(() => {
    request('/requests?mine=1')
      .then((d) => setMine(d.requests || []))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load, tick]);

  const preType = types.find((t) => t.key === route.query.get('type'))?.key || 'supplies';
  const preRegion = route.query.get('region') || appRegion || REGIONS[0];
  const reportId = route.query.get('report_id') || '';
  const [form, setForm] = useState({
    type: preType, title: '', description: '', urgency: 'high', people_count: 1, region: preRegion, address: '', items_needed: '',
  });
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (reportId) { setForm((f) => ({ ...f, type: preType, region: preRegion })); setShowForm(true); }
  }, [reportId]);

  const submit = async (e) => {
    e.preventDefault();
    setFormErr('');
    if (form.title.trim().length < 4) return setFormErr('Add a short title so providers understand the need (e.g. “Drinking water for 12 families”).');
    setBusy(true);
    try {
      const client_id = `req-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const body = {
        ...form, people_count: Math.max(1, Number(form.people_count) || 1),
        report_id: reportId || undefined, client_id,
      };
      const res = await request('/requests', { method: 'POST', body, queue: true });
      if (res.__queued) {
        toast('You are offline — your help request is stored on this device and will sync automatically.', 'warning');
        setResult({ queued: true });
      } else {
        toast('Help request created — providers are being matched by the resource agent.', 'success');
        setResult(res);
        if (res.request?.id) bump();
      }
      bump();
    } catch (e2) { setFormErr(e2.message); } finally { setBusy(false); }
  };

  const active = mine.filter((r) => !['resolved', 'cancelled'].includes(r.status));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>SOS — request help</h1>
          <p className="muted">Food, water, shelter, medical help or supplies. Verified providers confirm their help; a coordinator gives the final human approval.</p>
        </div>
        <button className="btn red" onClick={() => { setShowForm(true); setResult(null); navigate('/sos?new=1'); }}>＋ New SOS request</button>
      </div>

      <ErrorBox>{err}</ErrorBox>

      <section className="card">
        <div className="card-head"><h2>Emergency numbers (offline ready)</h2></div>
        <div className="row wrap">
          <a className="btn red" href="tel:112">📞 National emergency — 112</a>
          {HELPLINES.slice(0, 6).map((h) => (
            <a key={h.number || h.tel || h.label} className="btn outline small" href={`tel:${h.number || h.tel}`}>
              {h.label || h.name}: {h.number || h.tel}
            </a>
          ))}
        </div>
        {profile?.emergency_contact_phone ? (
          <p className="small" style={{ marginTop: 10 }}>Your emergency contact: <strong>{profile.emergency_contact_name || 'Contact'}</strong> — <a href={`tel:${profile.emergency_contact_phone}`}>{profile.emergency_contact_phone}</a></p>
        ) : (
          <p className="small muted" style={{ marginTop: 10 }}>No personal emergency contact saved yet. You can add one in <button className="btn small outline" onClick={() => navigate('/profile')}>Profile</button></p>
        )}
        <p className="tiny muted" style={{ marginTop: 8 }}>These numbers are static public helplines. For life-threatening emergencies call 112 directly; SAFENET requests reach volunteer providers who may take time to respond.</p>
      </section>

      {showForm ? (
        <section className="card">
          <div className="card-head"><h2>New help request</h2><button className="btn small outline" onClick={() => { setShowForm(false); setResult(null); }}>Close</button></div>
          {reportId ? <InfoBox>This request will be linked to incident report #{reportId}.</InfoBox> : null}
          <form className="stack" onSubmit={submit}>
            <div className="row wrap">
              {types.map((t) => (
                <button key={t.key} type="button" className={`btn small ${form.type === t.key ? 'teal' : 'outline'}`} onClick={() => setForm({ ...form, type: t.key })}>
                  {TYPE_ICONS[t.key] || '•'} {t.label || t.key}
                </button>
              ))}
            </div>
            <Field label="What do you need? (title)"><input value={form.title} onChange={set('title')} placeholder="e.g. Drinking water for 12 families near the bus stand" maxLength={140} /></Field>
            <Field label="Details (optional)"><textarea rows="3" value={form.description} onChange={set('description')} placeholder="Any specific need, medicines, number of children/elderly, access constraints…" maxLength={1500} /></Field>
            <div className="row wrap">
              <Field label="Urgency">
                <select value={form.urgency} onChange={set('urgency')}>
                  {[['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['critical', 'Critical — life-threatening']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="People needing help"><input type="number" min="1" value={form.people_count} onChange={set('people_count')} /></Field>
              <Field label="Region"><select value={form.region} onChange={set('region')}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
            </div>
            <Field label="Address / landmark"><input value={form.address} onChange={set('address')} placeholder="Where should help reach?" /></Field>
            <Field label="Items needed (optional)"><input value={form.items_needed} onChange={set('items_needed')} placeholder="e.g. 3 water cans, 5 blankets, ORS, insulin" /></Field>
            <InfoBox>Your name and phone are shared with providers only after a coordinator approves a confirmed match. This app never confirms help automatically.</InfoBox>
            <ErrorBox>{formErr}</ErrorBox>
            <div className="row wrap">
              <button className="btn red" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Submit SOS request'}</button>
              <button className="btn outline" type="button" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </section>
      ) : null}

      {result ? (
        <section className="card">
          <div className="card-head"><h2>Request created</h2></div>
          {result.queued ? (
            <InfoBox kind="warn">Saved on this device while offline. It will sync automatically when the connection returns — you will see it in your list after sync.</InfoBox>
          ) : (
            <>
              <InfoBox kind="success">
                Request #{result.request?.id} is now <strong>{String(result.request?.status || '').replace(/_/g, ' ')}</strong>. {result.match_summary?.suggestions?.length ? `${result.match_summary.suggestions.length} provider match(es) suggested by the resource agent — waiting for the provider to confirm.` : 'No available provider matched yet; a coordinator or the follow-up agent will review it.'}
                {result.match_summary?.gaps?.length ? ` Gaps: ${result.match_summary.gaps.join('; ')}` : ''}
              </InfoBox>
              <div className="row wrap" style={{ marginTop: 8 }}>
                <button className="btn teal" onClick={() => navigate(`/request/${result.request.id}`)}>Track request #{result.request.id}</button>
              </div>
            </>
          )}
        </section>
      ) : null}

      <section className="card">
        <div className="card-head">
          <h2>My requests</h2>
          <span className="tiny muted">{active.length} active</span>
        </div>
        {loading ? <Loading /> : mine.length === 0 ? <Empty>You have not made any help requests yet.</Empty> : (
          <div className="stack">
            {mine.map((r) => (
              <button key={r.id} className="link-card" onClick={() => navigate(`/request/${r.id}`)}>
                <span className="link-ico" aria-hidden="true">{TYPE_ICONS[r.type] || '◈'}</span>
                <span className="grow" style={{ textAlign: 'left' }}>
                  <span className="strong">{r.title || `${String(r.type).replace(/^\w/, (c) => c.toUpperCase())} request`}</span>
                  <span className="tiny muted" style={{ display: 'block' }}>#{r.id} · {r.region} · {r.people_count} {r.people_count === 1 ? 'person' : 'people'} · {timeAgo(r.created_at)}</span>
                  <span className="row wrap" style={{ marginTop: 4 }}><StatusChip status={r.status} /><SimChip show={!!r.simulated} /><span className="tiny muted">{r.urgency} urgency</span></span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {isCoordinator || isProvider ? (
        <section className="card">
          <div className="card-head"><h2>{isCoordinator ? 'Triage queue' : 'Incoming requests'}</h2><button className="btn small outline" onClick={() => navigate(isCoordinator ? '/dashboard?tab=approvals' : '/dashboard?tab=requests')}>Open dashboard</button></div>
          <p className="small muted">Confirmed matches need {isCoordinator ? 'your human approval' : 'your confirmation'} before help is delivered. Open the dashboard to act on them.</p>
        </section>
      ) : null}
    </div>
  );
}
