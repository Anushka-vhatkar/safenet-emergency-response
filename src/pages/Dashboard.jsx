import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { useRoute, navigate } from '../router.js';
import { request } from '../api.js';
import { CITIES } from '../../shared/cities.js';
import { Loading, ErrorBox, InfoBox, Empty, Field, StatusChip, SeveChip, SimChip, TabBar, WorkflowStepper, timeAgo, Metric } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const RESOURCE_TYPES = ['food', 'water', 'shelter', 'medical', 'supplies', 'rescue'];
const AVAIL_STATUS = ['available', 'limited', 'unavailable'];
const ALERT_TYPES = ['flood', 'fire', 'earthquake', 'heatwave', 'drought', 'medical', 'other'];
const SEVERITIES = ['low', 'moderate', 'high', 'critical'];

function useApi(path, tick) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    if (!path) return;
    setErr('');
    request(path)
      .then((d) => { setData(d); })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [path]);
  useEffect(() => { setLoading(true); load(); }, [load, tick]);
  return { data, err, loading, reload: load, setData };
}

const kv = (obj) => Object.entries(obj || {}).filter(([, v]) => v != null && typeof v !== 'object').map(([k, v]) => `${String(k).replace(/_/g, ' ')}: ${v}`).join(' · ');

// ─────────────────────────── Provider: incoming requests ───────────────────────────
function ProviderRequests() {
  const { user, tick, bump, toast } = useApp();
  const { data, err, reload, loading } = useApi('/requests?status=open,provider_confirmed,approved,fulfilled', tick);
  const [actErr, setActErr] = useState('');
  const [busy, setBusy] = useState(null);
  const [forms, setForms] = useState({});
  const mine = (data?.requests || []).map((r) => ({ r, ms: (r.matches || []).filter((m) => m.provider_id === user?.id && m.kind === 'provider' && m.status !== 'declined') })).filter((x) => x.ms.length);
  const setF = (id, patch) => setForms((f) => ({ ...f, [id]: { ...(f[id] || {}), ...patch } }));
  const act = async (path, body, msg) => {
    setActErr(''); setBusy(path);
    try { await request(path, { method: 'POST', body: body || {} }); toast(msg, 'success'); bump(); reload(); } catch (e) { setActErr(e.message); } finally { setBusy(null); }
  };
  return (
    <div className="stack">
      {!user?.verified ? <InfoBox kind="warn">Your organisation account is <strong>pending coordinator verification</strong>. You cannot confirm matches or declare availability until a coordinator verifies you.</InfoBox> : null}
      <ErrorBox>{err || actErr}</ErrorBox>
      {loading && !data ? <Loading /> : mine.length === 0 ? <Empty>No requests currently matched to your organisation. The resource-matching agent will suggest your verified availability when it fits a nearby request.</Empty> : (
        mine.map(({ r, ms }) => (
          <article key={r.id} className="card">
            <div className="row space wrap">
              <div>
                <button className="btn small outline" onClick={() => navigate(`/request/${r.id}`)}>Request #{r.id} →</button>
                <h3 style={{ marginTop: 6 }}>{r.title}</h3>
                <div className="small muted">{String(r.type).replace(/^\w/, (c) => c.toUpperCase())} · {r.people_count} people · {r.region} · {r.urgency} urgency · {timeAgo(r.created_at)}</div>
              </div>
              <div className="row wrap"><StatusChip status={r.status} /></div>
            </div>
            {r.items_needed ? <p className="small">Needed: {r.items_needed}</p> : null}
            {ms.map((m) => {
              const f = forms[m.id] || {};
              return (
                <div key={m.id} className="info-box" style={{ marginTop: 8 }}>
                  <div className="row space wrap"><strong>Match #{m.id}</strong><span className="row wrap"><StatusChip status={m.status} /><SimChip show={!!m.simulated} /></span></div>
                  <div className="small">Suggested: <strong>{m.quantity} {m.unit || 'units'}</strong>{m.eta ? ` · ETA ${m.eta}` : ''}{m.note ? ` · ${m.note}` : ''}</div>
                  {m.reasons?.length ? <div className="tiny muted">{m.reasons.join(' · ')}</div> : null}
                  {m.status === 'suggested' ? (
                    <div className="row wrap" style={{ marginTop: 8 }}>
                      <input type="number" min="1" placeholder="Qty" value={f.qty ?? m.quantity} onChange={(e) => setF(m.id, { qty: e.target.value })} style={{ width: 80 }} aria-label={`Confirm quantity for match ${m.id}`} />
                      <input placeholder="ETA (e.g. 2 hours)" value={f.eta ?? m.eta ?? ''} onChange={(e) => setF(m.id, { eta: e.target.value })} aria-label={`ETA for match ${m.id}`} />
                      <input placeholder="Note (pickup, conditions)" value={f.note ?? m.note ?? ''} onChange={(e) => setF(m.id, { note: e.target.value })} aria-label={`Note for match ${m.id}`} />
                      <button className="btn small teal" disabled={!!busy} onClick={() => act(`/matches/${m.id}/confirm`, { quantity: Number(f.qty ?? m.quantity) || undefined, eta: f.eta ?? m.eta ?? '', note: f.note ?? m.note ?? '' }, 'Confirmed — waiting for coordinator approval')}>✓ Confirm availability</button>
                      <button className="btn small outline" disabled={!!busy} onClick={() => act(`/matches/${m.id}/decline`, { reason: f.reason || 'Unable to provide right now' }, 'Declined')}>✕ Decline</button>
                    </div>
                  ) : null}
                  {m.status === 'confirmed' ? <p className="tiny muted" style={{ marginTop: 6 }}>Waiting for a coordinator to give human approval. Help is not final until approved.</p> : null}
                  {m.status === 'approved' ? (
                    <div className="row wrap" style={{ marginTop: 8 }}>
                      <input placeholder="Delivery note — what was delivered, to whom (required)" value={f.delivery ?? ''} onChange={(e) => setF(m.id, { delivery: e.target.value })} style={{ flex: '1 1 240px' }} aria-label={`Delivery note for match ${m.id}`} />
                      <button className="btn small teal" disabled={!!busy} onClick={() => { if ((f.delivery || '').trim().length < 4) return setActErr('Add a short delivery note before marking fulfilled.'); act(`/matches/${m.id}/fulfill`, { note: f.delivery.trim() }, 'Marked delivered — requester will confirm receipt'); }}>✓ Mark delivered</button>
                      {r.contact_visible ? <span className="tiny muted">Requester: {r.requester_name} {r.requester_phone ? `· ${r.requester_phone}` : ''}{r.address ? `· ${r.address}` : ''}</span> : null}
                    </div>
                  ) : null}
                  {m.status === 'fulfilled' ? <p className="small">Delivered{m.fulfillment_note ? `: ${m.fulfillment_note}` : ''}. Waiting for the requester to confirm receipt.</p> : null}
                </div>
              );
            })}
          </article>
        ))
      )}
    </div>
  );
}

// ─────────────────────────── Availability management ───────────────────────────
function AvailabilityTab({ canPickProvider }) {
  const { user, region, tick, bump, toast } = useApp();
  const [path, setPath] = useState(canPickProvider ? '/availability' : '/availability?mine=1');
  const { data, err, reload, loading } = useApi(path, tick);
  const prov = useApi(canPickProvider ? '/providers?all=1' : null, tick);
  const [form, setForm] = useState({ provider_id: canPickProvider ? '' : user?.id, resource_type: 'food', item: '', quantity_available: 1, unit: 'units', status: 'available', region: region || REGIONS[0], note: '', contact_public: false });
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = data?.availability || [];
  const verifiedProviders = (prov.data?.providers || []).filter((p) => p.verified);

  const add = async (e) => {
    e.preventDefault(); setFormErr('');
    if (!form.item.trim()) return setFormErr('Describe the item or service.');
    setBusy(true);
    try {
      const body = { ...form, quantity_available: Number(form.quantity_available) || 0, provider_id: form.provider_id ? Number(form.provider_id) : undefined };
      await request('/availability', { method: 'POST', body });
      toast('Availability declared', 'success');
      setForm({ ...form, item: '', quantity_available: 1, note: '' });
      bump(); reload();
    } catch (e2) { setFormErr(e2.message); } finally { setBusy(false); }
  };
  const update = async (id, patch, ok = true) => {
    try { await request(`/availability/${id}`, { method: 'PUT', body: patch }); if (ok) toast('Availability updated', 'success'); bump(); reload(); } catch (e2) { setFormErr(e2.message); }
  };
  const del = async (id) => {
    try { await request(`/availability/${id}`, { method: 'DELETE' }); toast('Availability entry removed', 'info'); bump(); reload(); } catch (e2) { setFormErr(e2.message); }
  };

  return (
    <div className="stack">
      <InfoBox>Declared availability is what the resource-matching agent searches.{canPickProvider ? ' As coordinator you can also update stock on behalf of a verified provider.' : ' Keep quantities accurate — the matching agent only suggests verified, available stock, and the provider must still confirm.'}</InfoBox>
      {!canPickProvider && !user?.verified ? <InfoBox kind="warn">Availability management unlocks after a coordinator verifies your organisation.</InfoBox> : null}
      <form className="card stack" onSubmit={add}>
        <h2>Declare availability</h2>
        <div className="row wrap">
          {canPickProvider ? (
            <Field label="Provider">
              <select value={form.provider_id} onChange={(e) => setForm({ ...form, provider_id: e.target.value })}>
                <option value="">— your own account —</option>
                {verifiedProviders.map((p) => <option key={p.id} value={p.id}>{p.org_name || p.name} ({p.region})</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Resource type"><select value={form.resource_type} onChange={(e) => setForm({ ...form, resource_type: e.target.value })}>{RESOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
          <Field label="Item / service"><input value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} placeholder="e.g. Food packets, O-negative blood, Beds, Water tanker" /></Field>
          <Field label="Quantity"><input type="number" min="0" step="any" value={form.quantity_available} onChange={(e) => setForm({ ...form, quantity_available: e.target.value })} /></Field>
          <Field label="Unit"><input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="packets, beds, litres, kits" /></Field>
          <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{AVAIL_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
          <Field label="Region"><select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
        </div>
        <Field label="Note"><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Conditions, pickup hours, who it serves" /></Field>
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={form.contact_public} onChange={(e) => setForm({ ...form, contact_public: e.target.checked })} style={{ width: 'auto' }} /> Allow the helpline / contact number to be shown publicly with this stock</label>
        <ErrorBox>{formErr}</ErrorBox>
        <div><button className="btn teal" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add availability'}</button></div>
      </form>
      <section className="card">
        <div className="card-head"><h2>{canPickProvider ? `All declared availability (${rows.length})` : `My availability (${rows.length})`}</h2><button className="btn small outline" onClick={reload}>↻ Refresh</button></div>
        <ErrorBox>{err}</ErrorBox>
        {loading && !data ? <Loading /> : rows.length === 0 ? <Empty>No stock declared yet. Verified providers add what they can actually supply; nothing is assumed.</Empty> : (
          <div className="stack">
            {rows.map((a) => (
              <div key={a.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
                <div className="row space wrap">
                  <div>
                    <strong>{a.item}</strong> <span className="muted">· {a.quantity_available} {a.unit}</span>
                    <div className="tiny muted">{canPickProvider ? `${a.org_name || a.provider_name} (${a.provider_role || 'provider'}) · ` : ''}{a.resource_type} · {a.region} · updated {timeAgo(a.updated_at)}{a.note ? ` · ${a.note}` : ''}{a.contact_public ? ' · contact public' : ''}</div>
                  </div>
                  <div className="row wrap"><StatusChip status={a.status} /><SimChip show={!!a.simulated} /></div>
                </div>
                <div className="row wrap" style={{ marginTop: 6 }}>
                  <select value={a.status} onChange={(e) => update(a.id, { status: e.target.value })} aria-label={`Update status for ${a.item}`} style={{ width: 'auto' }}>{AVAIL_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                  <input type="number" min="0" defaultValue={a.quantity_available} onBlur={(e) => { const v = Number(e.target.value); if (v !== a.quantity_available) update(a.id, { quantity_available: Math.max(0, v || 0) }); }} style={{ width: 90 }} aria-label={`Update quantity for ${a.item}`} />
                  <button className="btn small outline" onClick={() => del(a.id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────── Coordinator: approvals queue ───────────────────────────
function ApprovalsTab() {
  const { tick, bump, toast } = useApp();
  const { data, err, reload, loading } = useApi('/requests?status=open,provider_confirmed,approved', tick);
  const [actErr, setActErr] = useState('');
  const [busy, setBusy] = useState(null);
  const [notes, setNotes] = useState({});
  const list = data?.requests || [];
  const needs = list.filter((r) => (r.matches || []).some((m) => ['confirmed', 'suggested'].includes(m.status)) || r.status === 'open');
  const act = async (path, body, msg) => {
    setActErr(''); setBusy(path);
    try { await request(path, { method: 'POST', body: body || {} }); toast(msg, 'success'); bump(); reload(); } catch (e) { setActErr(e.message); } finally { setBusy(null); }
  };
  return (
    <div className="stack">
      <InfoBox>Every provider confirmation or volunteer offer needs <strong>human approval</strong> from a verified coordinator before it is assigned. You can also decline, or re-run the matching agent.</InfoBox>
      <ErrorBox>{err || actErr}</ErrorBox>
      {loading && !data ? <Loading /> : needs.length === 0 ? <Empty>Nothing needs approval right now. New confirmations appear here automatically.</Empty> : needs.map((r) => {
        const pending = (r.matches || []).filter((m) => m.status === 'confirmed');
        const suggested = (r.matches || []).filter((m) => m.status === 'suggested');
        const approved = (r.matches || []).filter((m) => m.status === 'approved');
        return (
          <article key={r.id} className="card stack">
            <div className="row space wrap">
              <div>
                <button className="btn small outline" onClick={() => navigate(`/request/${r.id}`)}>Request #{r.id} →</button>
                <h3 style={{ marginTop: 6 }}>{r.title} <span className="muted" style={{ fontWeight: 400 }}>· {r.region} · {r.people_count} people · {r.urgency}</span></h3>
                <div className="tiny muted">{String(r.type).replace(/^\w/, (c) => c.toUpperCase())} · by {r.requester_name} · {timeAgo(r.created_at)}</div>
              </div>
              <div className="row wrap"><StatusChip status={r.status} /><SimChip show={!!r.simulated} /></div>
            </div>
            <WorkflowStepper status={r.status} />
            {pending.map((m) => {
              const name = m.kind === 'volunteer' ? (m.volunteer_name || m.provider_name || 'Volunteer') : (m.provider_org || m.provider_name || 'Provider');
              return (
                <div key={m.id} className="info-box" style={{ margin: '0' }}>
                  <div className="row space wrap">
                    <strong>{m.kind === 'volunteer' ? '🙋 ' : '🏥 '}{name}</strong>
                    <span className={`chip amber`}>awaiting approval · {m.kind === 'volunteer' ? 'volunteer offer' : `confirmed ${m.quantity} ${m.unit || 'units'}`}{m.eta ? ` · ETA ${m.eta}` : ''}</span>
                  </div>
                  {m.note ? <div className="small muted">Note: {m.note}</div> : null}
                  {m.reasons?.length ? <div className="tiny muted">{m.reasons.join(' · ')}</div> : null}
                  <div className="row wrap" style={{ marginTop: 8 }}>
                    <input placeholder="Approval note (optional)" value={notes[m.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [m.id]: e.target.value }))} style={{ flex: '1 1 200px' }} aria-label={`Approval note for match ${m.id}`} />
                    <button className="btn small teal" disabled={!!busy} onClick={() => act(`/matches/${m.id}/approve`, { note: notes[m.id] || '' }, 'Approved — responder notified')}>✓ Approve</button>
                    <button className="btn small outline" disabled={!!busy} onClick={() => act(`/matches/${m.id}/decline`, { reason: 'Not approved by coordinator' }, 'Declined')}>✕ Decline</button>
                  </div>
                </div>
              );
            })}
            {pending.length === 0 && suggested.length ? (
              <div className="small muted">{suggested.length} suggested match(es) awaiting provider confirmation: {suggested.map((m) => `${m.provider_org || m.provider_name} (${m.quantity} ${m.unit || 'units'})`).join(', ')}</div>
            ) : null}
            {approved.length ? <div className="small">In delivery: {approved.map((m) => `${m.provider_org || m.provider_name || m.volunteer_name} — ${m.quantity} ${m.unit || 'units'}`).join('; ')}</div> : null}
            <div className="row wrap">
              <button className="btn small outline" disabled={!!busy} onClick={() => act(`/requests/${r.id}/rematch`, {}, 'Matching agent re-run')}>↻ Re-run matching agent</button>
              <button className="btn small outline" disabled={!!busy} onClick={() => act(`/requests/${r.id}/cancel`, { reason: 'Cancelled by coordinator' }, 'Request cancelled')}>Cancel request</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

// ─────────────────────────── Coordinator: report verification queue ───────────────────────────
function ReportsQueue() {
  const { tick, bump, toast } = useApp();
  const { data, err, reload, loading } = useApi('/reports?status=submitted', tick);
  const [busy, setBusy] = useState(null);
  const [notes, setNotes] = useState({});
  const [pub, setPub] = useState({});
  const [actErr, setActErr] = useState('');
  const list = data?.reports || [];
  const act = async (r, decision) => {
    setActErr(''); setBusy(`${r.id}-${decision}`);
    try {
      const body = { decision, note: notes[r.id] || '' };
      if (decision === 'verified' && pub[r.id]) {
        body.publish_alert = {
          title: r.title, severity: r.severity_hint && SEVERITIES.includes(r.severity_hint) ? r.severity_hint : 'moderate',
          type: ALERT_TYPES.includes(r.category) ? r.category : 'other', description: r.description,
          guidance: 'Follow the Safety Centre guidance in SAFENET and instructions from local authorities.', source: `Verified citizen report #${r.id}`,
        };
      }
      await request(`/reports/${r.id}/verify`, { method: 'POST', body });
      toast(decision === 'verified' ? 'Report verified' : 'Report rejected', 'success'); bump(); reload();
    } catch (e) { setActErr(e.message); } finally { setBusy(null); }
  };
  return (
    <div className="stack">
      <InfoBox>TruthGuard scores every report. Only your verification makes it <strong>Verified</strong>, and optionally publishes a public alert. Never publish an alert without checking the facts.</InfoBox>
      <ErrorBox>{err || actErr}</ErrorBox>
      {loading && !data ? <Loading /> : list.length === 0 ? <Empty>No reports are awaiting verification.</Empty> : list.map((r) => {
        const tg = r.truthguard || {};
        return (
          <article key={r.id} className="card stack">
            <div className="row space wrap">
              <div>
                <h3>{r.title}</h3>
                <div className="tiny muted">{String(r.category || '').replace(/_/g, ' ')} · {r.region} · {r.people_affected || 1} affected · {r.reporter_name || 'citizen'} · {timeAgo(r.created_at)}</div>
              </div>
              <span className="chip blue">TruthGuard {tg.score != null ? `${tg.score}/100 · ${String(tg.verdict || '').replace(/_/g, ' ')}` : 'n/a'}</span>
            </div>
            <p className="small" style={{ margin: 0 }}>{r.description}</p>
            {r.address ? <div className="tiny muted">At: {r.address}</div> : null}
            {tg.reasons?.length ? <details><summary className="small strong">TruthGuard reasoning</summary><ul className="plain-list small">{tg.reasons.map((x, i) => <li key={i}>{typeof x === 'string' ? x : kv(x)}</li>)}</ul></details> : null}
            <div className="row wrap">
              <input placeholder="Verification note" value={notes[r.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} style={{ flex: '1 1 220px' }} />
              <button className="btn small teal" disabled={!!busy} onClick={() => act(r, 'verified')}>✓ Verify</button>
              <button className="btn small outline" disabled={!!busy} onClick={() => act(r, 'rejected')}>✕ Reject</button>
            </div>
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={!!pub[r.id]} onChange={(e) => setPub((p) => ({ ...p, [r.id]: e.target.checked }))} style={{ width: 'auto' }} /> Publish a verified public alert from this report</label>
          </article>
        );
      })}
    </div>
  );
}

// ─────────────────────────── Coordinator: alerts ───────────────────────────
function AlertsTab() {
  const { tick, bump, toast, region } = useApp();
  const { data, err, reload, loading } = useApi('/alerts?include_inactive=1&region=all', tick);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', type: 'flood', severity: 'moderate', region: region || REGIONS[0], description: '', guidance: '', source: '', expires_at: '' });
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [actErr, setActErr] = useState('');
  const list = data?.alerts || [];
  const issue = async (e) => {
    e.preventDefault(); setFormErr('');
    if (form.title.trim().length < 4) return setFormErr('Alert title is required.');
    setBusy(true);
    try {
      await request('/alerts', { method: 'POST', body: { ...form, source: form.source || undefined, expires_at: form.expires_at || undefined } });
      toast('Verified alert published — users in the region are notified', 'success'); bump();
      setForm({ ...form, title: '', description: '', guidance: '', source: '', expires_at: '' }); setShowForm(false); reload();
    } catch (e2) { setFormErr(e2.message); } finally { setBusy(false); }
  };
  const close = async (id) => { setActErr(''); try { await request(`/alerts/${id}/close`, { method: 'POST', body: { note: 'Closed by coordinator' } }); toast('Alert closed', 'info'); bump(); reload(); } catch (e) { setActErr(e.message); } };
  const del = async (id) => { setActErr(''); try { await request(`/alerts/${id}`, { method: 'DELETE' }); toast('Simulated alert deleted', 'info'); bump(); reload(); } catch (e) { setActErr(e.message); } };
  return (
    <div className="stack">
      <div className="row space wrap">
        <InfoBox>Only verified coordinators can publish alerts. Published alerts are clearly marked with the issuing coordinator and notify users in the affected region.</InfoBox>
        <button className="btn teal" onClick={() => setShowForm(!showForm)}>{showForm ? 'Close form' : '＋ Issue verified alert'}</button>
      </div>
      <ErrorBox>{err || actErr}</ErrorBox>
      {showForm ? (
        <form className="card stack" onSubmit={issue}>
          <h2>Publish verified alert</h2>
          <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Flood warning — Mithi river low-lying areas" /></Field>
          <div className="row wrap">
            <Field label="Type"><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{ALERT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
            <Field label="Severity"><select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
            <Field label="Region"><select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
            <Field label="Valid until (optional)"><input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></Field>
          </div>
          <Field label="Description"><textarea rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1500} /></Field>
          <Field label="Guidance (what people should do)"><textarea rows="3" value={form.guidance} onChange={(e) => setForm({ ...form, guidance: e.target.value })} maxLength={1500} /></Field>
          <Field label="Source (e.g. IMD, district control room)"><input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="Leave blank to show your coordinator name" /></Field>
          <ErrorBox>{formErr}</ErrorBox>
          <div className="row wrap"><button className="btn teal" type="submit" disabled={busy}>{busy ? 'Publishing…' : 'Publish alert'}</button><button className="btn outline" type="button" onClick={() => setShowForm(false)}>Cancel</button></div>
        </form>
      ) : null}
      <section className="card">
        <div className="card-head"><h2>Alerts ({list.length})</h2></div>
        {loading && !data ? <Loading /> : list.length === 0 ? <Empty>No alerts issued yet.</Empty> : (
          <div className="stack">
            {list.map((a) => (
              <div key={a.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
                <div className="row space wrap">
                  <div>
                    <strong>{a.title}</strong>
                    <div className="tiny muted">{a.type} · {a.region} · issued {timeAgo(a.created_at)} · by {a.verified_by_name || 'coordinator'}{a.source ? ` · source: ${a.source}` : ''}{a.expires_at ? ` · valid until ${new Date(a.expires_at).toLocaleString('en-IN')}` : ''}</div>
                  </div>
                  <div className="row wrap"><SeveChip severity={a.severity} /><span className={`chip ${a.active ? 'green' : 'outline'}`}>{a.active ? 'active' : 'closed'}</span><SimChip show={!!a.simulated} /></div>
                </div>
                {a.description ? <p className="small" style={{ margin: '6px 0 0' }}>{a.description}</p> : null}
                <div className="row wrap" style={{ marginTop: 6 }}>
                  {a.active ? <button className="btn small outline" onClick={() => close(a.id)}>Close alert</button> : null}
                  {a.simulated ? <button className="btn small outline" onClick={() => del(a.id)}>Delete simulated</button> : <span className="tiny muted">Real alerts are kept for the audit trail — close them instead of deleting.</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────── Coordinator: provider verification ───────────────────────────
function ProvidersTab() {
  const { tick, bump, toast } = useApp();
  const pending = useApi('/providers/pending', tick);
  const allProv = useApi('/providers?all=1', tick);
  const [notes, setNotes] = useState({});
  const [actErr, setActErr] = useState('');
  const [busy, setBusy] = useState(null);
  const act = async (id, decision) => {
    setActErr(''); setBusy(`${id}-${decision}`);
    try {
      await request(`/providers/${id}/verify`, { method: 'POST', body: { decision, note: notes[id] || '' } });
      toast(decision === 'verified' ? 'Account verified' : 'Verification declined', 'success'); bump(); pending.reload(); allProv.reload();
    } catch (e) { setActErr(e.message); } finally { setBusy(null); }
  };
  const pend = pending.data?.providers || [];
  const all = allProv.data?.providers || [];
  return (
    <div className="stack">
      <InfoBox>NGO, hospital, shelter and coordinator accounts need verification by a verified coordinator before they can declare availability, confirm matches or issue alerts. Unverified listings are excluded from matching.</InfoBox>
      <ErrorBox>{pending.err || allProv.err || actErr}</ErrorBox>
      <section className="card">
        <div className="card-head"><h2>Pending verification ({pend.length})</h2></div>
        {pending.loading && !pending.data ? <Loading /> : pend.length === 0 ? <Empty>No accounts are waiting for verification.</Empty> : (
          <div className="stack">
            {pend.map((u) => (
              <div key={u.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
                <div className="row space wrap">
                  <div><strong>{u.org_name || u.name}</strong> <span className="chip blue">{u.role}</span>{u.simulated ? <SimChip show /> : null}<div className="tiny muted">{u.name} · {u.email} · {u.phone || 'no phone'} · {u.region || '—'} · registered {timeAgo(u.created_at)}</div></div>
                </div>
                <div className="row wrap" style={{ marginTop: 6 }}>
                  <input placeholder="Verification note (documents checked, etc.)" value={notes[u.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [u.id]: e.target.value }))} style={{ flex: '1 1 220px' }} />
                  <button className="btn small teal" disabled={!!busy} onClick={() => act(u.id, 'verified')}>✓ Verify account</button>
                  <button className="btn small outline" disabled={!!busy} onClick={() => act(u.id, 'rejected')}>✕ Decline</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <div className="card-head"><h2>All provider accounts ({all.length})</h2></div>
        {allProv.loading && !allProv.data ? <Loading /> : all.length === 0 ? <Empty>No provider accounts yet.</Empty> : (
          <div className="stack">
            {all.map((p) => (
              <div key={p.id} className="row space wrap" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                <div>
                  <strong>{p.org_name || p.name}</strong> <span className="chip blue">{p.role}</span> <SimChip show={!!p.simulated} />
                  <div className="tiny muted">{p.region || '—'} · {p.email} · {p.phone || 'no phone'} · stock lines: {(p.availability || []).length}</div>
                </div>
                <div className="row wrap">
                  <span className={`chip ${p.verified ? 'green' : 'amber'}`}>{p.verified ? 'verified' : 'unverified'}</span>
                  {!p.verified ? <button className="btn small outline" disabled={!!busy} onClick={() => act(p.id, 'verified')}>Verify</button> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────── Coordinator: agents ───────────────────────────
function AgentsTab() {
  const { region: appRegion, tick, bump, toast } = useApp();
  const [region, setRegion] = useState(appRegion || REGIONS[0]);
  const risk = useApi(`/agents/risk?region=${encodeURIComponent(region)}`, tick);
  const shortage = useApi(`/agents/shortage?region=${encodeURIComponent(region)}`, tick);
  const [busy, setBusy] = useState(false);
  const [runInfo, setRunInfo] = useState(null);
  const r = risk.data; const s = shortage.data;
  const runFollowups = async () => {
    setBusy(true);
    try { const res = await request('/agents/followups/run', { method: 'POST', body: {} }); setRunInfo(res); toast(`Follow-up agent created ${res.created_count} follow-up(s)`, 'success'); bump(); } catch (e) { setRunInfo({ error: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="row space wrap">
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Agent region" style={{ maxWidth: 260 }}>{REGIONS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <button className="btn outline" onClick={() => { risk.reload(); shortage.reload(); }}>↻ Refresh agents</button>
      </div>
      <ErrorBox>{risk.err || shortage.err}</ErrorBox>
      <section className="card">
        <div className="card-head"><h2>Risk analysis agent · {region}</h2><span className={`chip ${risk.data?.live_data ? 'green' : 'amber'}`}>{risk.data ? (risk.data.live_data ? 'live weather/AQI' : 'no live data') : '…'}</span></div>
        {risk.loading && !r ? <Loading /> : r ? (
          <div className="stack">
            <div className="row wrap"><Metric value={`${r.score ?? '—'}/100`} label={`Risk level: ${r.level || 'unknown'}`} /><Metric value={r.confidence || '—'} label="Confidence" /></div>
            {(r.factors || []).length ? <ul className="plain-list small">{r.factors.map((f, i) => <li key={i}>{typeof f === 'string' ? f : `${f.label || f.name || 'factor'}: ${f.detail || f.value || ''}`}</li>)}</ul> : null}
            {(r.missing_inputs || []).length ? <InfoBox kind="warn">Missing inputs: {r.missing_inputs.join(', ')}</InfoBox> : null}
            {(r.recommended_actions || []).length ? <div><strong className="small">Recommended actions</strong><ul className="plain-list small">{(r.recommended_actions || []).map((a, i) => <li key={i}>{typeof a === 'string' ? a : kv(a)}</li>)}</ul></div> : null}
            <p className="tiny muted">{r.disclaimer}</p>
          </div>
        ) : null}
      </section>
      <section className="card">
        <div className="card-head"><h2>Shortage & conflict detection · {s?.region || region}</h2></div>
        {shortage.loading && !s ? <Loading /> : s ? (
          <div className="stack">
            <div><strong className="small">Shortages ({(s.shortages || []).length})</strong>{(s.shortages || []).length ? <ul className="plain-list small">{s.shortages.map((x, i) => <li key={i}>{typeof x === 'string' ? x : kv(x)}</li>)}</ul> : <p className="small muted">No shortages detected for this region.</p>}</div>
            <div><strong className="small">Possible conflicts ({(s.conflicts || []).length})</strong>{(s.conflicts || []).length ? <ul className="plain-list small">{s.conflicts.map((x, i) => <li key={i}>{typeof x === 'string' ? x : kv(x)}</li>)}</ul> : <p className="small muted">No competing claims detected.</p>}</div>
            <p className="tiny muted">Generated {s.generated_at ? new Date(s.generated_at).toLocaleString('en-IN') : ''} — planning support from current requests and declared stock only.</p>
          </div>
        ) : null}
      </section>
      <section className="card stack">
        <h2>Follow-up agent</h2>
        <p className="small muted">Scans open requests, stale reports and pending confirmations to create follow-ups for coordinators. It never sends messages to citizens directly.</p>
        <div><button className="btn teal" disabled={busy} onClick={runFollowups}>{busy ? 'Running…' : '▶ Run follow-up agent now'}</button></div>
        {runInfo ? (runInfo.error ? <ErrorBox>{runInfo.error}</ErrorBox> : <InfoBox kind="success">Created {runInfo.created_count} follow-up(s).{(runInfo.created || []).length ? ` ${runInfo.created.map((f) => f.message).join(' | ')}` : ''} Open the Follow-ups tab to action them.</InfoBox>) : null}
      </section>
    </div>
  );
}

// ─────────────────────────── Coordinator: follow-ups ───────────────────────────
function FollowupsTab() {
  const { tick, bump, toast } = useApp();
  const { data, err, reload, loading } = useApi('/followups?status=open', tick);
  const [busy, setBusy] = useState(false);
  const list = data?.followups || [];
  const done = async (id) => {
    setBusy(true);
    try { await request(`/followups/${id}/done`, { method: 'POST', body: {} }); toast('Follow-up marked done', 'success'); bump(); reload(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <ErrorBox>{err}</ErrorBox>
      {loading && !data ? <Loading /> : list.length === 0 ? <Empty>No open follow-ups. Run the follow-up agent from the Agents tab to scan for stalled requests and reports.</Empty> : (
        <div className="stack">
          {list.map((f) => (
            <article key={f.id} className="card">
              <div className="row space wrap">
                <div className="row wrap"><span className={`chip ${f.priority === 'high' ? 'red' : f.priority === 'low' ? 'outline' : 'amber'}`}>{f.priority || 'normal'} priority</span><span className="chip blue">{f.kind || f.type || 'follow-up'}</span></div>
                <span className="tiny muted">{timeAgo(f.created_at)}</span>
              </div>
              <p className="small" style={{ margin: '8px 0' }}>{f.message}</p>
              <div className="row wrap">
                {f.request_id ? <button className="btn small outline" onClick={() => navigate(`/request/${f.request_id}`)}>Open request #{f.request_id}</button> : null}
                {f.report_id ? <span className="tiny muted">Related report #{f.report_id} {f.report_title || ''}</span> : null}
                <button className="btn small teal" disabled={busy} onClick={() => done(f.id)}>✓ Mark done</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────── Coordinator: overview / impact ───────────────────────────
function OverviewTab() {
  const { tick, region: appRegion } = useApp();
  const [region, setRegion] = useState(appRegion || 'all');
  const q = region === 'all' ? '' : `?region=${encodeURIComponent(region)}`;
  const impact = useApi(`/agents/impact${q}`, tick);
  const followups = useApi('/followups?status=open', tick);
  const pendingProv = useApi('/providers/pending', tick);
  const pendingReports = useApi('/reports?status=submitted', tick);
  const d = impact.data; const t = d?.totals || {};
  return (
    <div className="stack">
      <div className="row space wrap">
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Impact region" style={{ maxWidth: 260 }}><option value="all">All regions</option>{REGIONS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
      </div>
      <ErrorBox>{impact.err}</ErrorBox>
      {impact.loading && !d ? <Loading /> : d ? (
        <>
          <div className="metrics card">
            <Metric value={t.requests ?? '—'} label="Help requests" />
            <Metric value={t.people_affected ?? '—'} label="People affected" />
            <Metric value={t.people_served ?? '—'} label="People served" />
            <Metric value={t.resolved_requests ?? '—'} label="Resolved" />
            <Metric value={t.fulfillment_rate_pct != null ? `${t.fulfillment_rate_pct}%` : '—'} label="Fulfilment rate" />
            <Metric value={t.avg_resolution_hours != null ? `${t.avg_resolution_hours}h` : '—'} label="Avg resolution" />
            <Metric value={t.active_alerts ?? '—'} label="Active alerts" />
            <Metric value={`${t.verified_reports ?? '—'}/${t.reports ?? '—'}`} label="Verified reports" />
            <Metric value={t.pending_reports ?? '—'} label="Reports pending" />
            <Metric value={t.verified_providers ?? '—'} label="Verified providers" />
            <Metric value={t.volunteers ?? '—'} label="Volunteers" />
            <Metric value={t.vulnerable_requests ?? '—'} label="Requests w/ vulnerable people" />
          </div>
          <section className="card">
            <div className="card-head"><h2>Community impact insights</h2></div>
            {(d.insights || []).length ? <ul className="plain-list small">{d.insights.map((x, i) => <li key={i}>{typeof x === 'string' ? x : kv(x)}</li>)}</ul> : <Empty>Not enough activity yet to generate insights.</Empty>}
            {d.by_type ? (
              <div style={{ marginTop: 10 }}>
                <strong className="small">By request type</strong>
                <div className="stack" style={{ marginTop: 6 }}>
                  {Object.entries(d.by_type).map(([k, v]) => (
                    <div key={k} className="row space small"><span>{k}</span><span className="muted">{typeof v === 'object' ? kv(v) : v}</span></div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
      <section className="card">
        <div className="card-head"><h2>Needs attention</h2></div>
        <div className="grid">
          <button className="link-card" onClick={() => navigate('/dashboard?tab=approvals')}><span className="link-ico">✓</span><span className="grow" style={{ textAlign: 'left' }}><span className="strong">Approvals queue</span><span className="tiny muted" style={{ display: 'block' }}>Provider confirmations awaiting human approval</span></span></button>
          <button className="link-card" onClick={() => navigate('/dashboard?tab=reports')}><span className="link-ico">🛡</span><span className="grow" style={{ textAlign: 'left' }}><span className="strong">{pendingReports.data?.reports?.length ?? 0} reports pending verification</span><span className="tiny muted" style={{ display: 'block' }}>TruthGuard-screened citizen reports</span></span></button>
          <button className="link-card" onClick={() => navigate('/dashboard?tab=followups')}><span className="link-ico">⏱</span><span className="grow" style={{ textAlign: 'left' }}><span className="strong">{followups.data?.followups?.length ?? 0} open follow-ups</span><span className="tiny muted" style={{ display: 'block' }}>Follow-up agent items</span></span></button>
          <button className="link-card" onClick={() => navigate('/dashboard?tab=providers')}><span className="link-ico">🏥</span><span className="grow" style={{ textAlign: 'left' }}><span className="strong">{pendingProv.data?.providers?.length ?? 0} accounts pending verification</span><span className="tiny muted" style={{ display: 'block' }}>Providers & coordinators</span></span></button>
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────── Coordinator: demo workspace reset ───────────────────────────
function DemoTab() {
  const { bump, toast } = useApp();
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const reset = async () => {
    if (confirmText.trim().toUpperCase() !== 'RESET') return setErr('Type RESET to confirm.');
    setErr(''); setBusy(true);
    try {
      const res = await request('/admin/demo/reset', { method: 'POST', body: {} });
      toast(`Demo data reset — ${res.removed != null ? `${res.removed} simulated records removed` : 'simulated records removed'}`, 'success');
      setConfirmText(''); bump();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <InfoBox>This removes only <strong>SIMULATED DEMO</strong> records (seeded requests, reports, providers, matches, stock). Real citizen reports, real requests and real accounts are never touched. Use this before a live demo or after testing with demo accounts.</InfoBox>
      <section className="card stack">
        <h2>Reset simulated demo data</h2>
        <div className="row wrap">
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder='Type RESET to confirm' style={{ maxWidth: 240 }} />
          <button className="btn red" disabled={busy} onClick={reset}>{busy ? 'Resetting…' : 'Reset demo data'}</button>
        </div>
        <ErrorBox>{err}</ErrorBox>
      </section>
    </div>
  );
}

export default function Dashboard() {
  const route = useRoute();
  const { isCoordinator, isProvider, user } = useApp();
  const providerTabs = [
    { key: 'requests', label: 'Incoming requests' },
    { key: 'availability', label: 'My availability' },
  ];
  const coordinatorTabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'approvals', label: 'Approvals' },
    { key: 'reports', label: 'Reports' },
    { key: 'alerts', label: 'Alerts' },
    { key: 'providers', label: 'Providers' },
    { key: 'availability', label: 'Availability' },
    { key: 'agents', label: 'Agents' },
    { key: 'followups', label: 'Follow-ups' },
    { key: 'demo', label: 'Demo data' },
  ];
  const tabs = isCoordinator ? coordinatorTabs : providerTabs;
  const requested = route.query.get('tab');
  const tab = tabs.some((t) => t.key === requested) ? requested : tabs[0].key;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{isCoordinator ? 'Coordinator dashboard' : 'Provider dashboard'}</h1>
          <p className="muted">{isCoordinator ? `Signed in as ${user?.name}${user?.verified ? '' : ' — verification pending, actions are locked until you are verified by another coordinator'}` : `${user?.org_name || user?.name} · ${String(user?.role || '').toUpperCase()}${user?.verified ? ' · verified' : ' · verification pending'}`}</p>
        </div>
      </div>
      <TabBar tabs={tabs} value={tab} onChange={(k) => navigate(`/dashboard?tab=${k}`)} />
      {isCoordinator ? (
        <>
          {!user?.verified ? <InfoBox kind="warn">Your coordinator account is not yet verified. Ask another verified coordinator to verify it from the Providers tab of their dashboard — approval, alert and verification actions remain locked until then.</InfoBox> : null}
          {tab === 'overview' ? <OverviewTab /> : null}
          {tab === 'approvals' ? <ApprovalsTab /> : null}
          {tab === 'reports' ? <ReportsQueue /> : null}
          {tab === 'alerts' ? <AlertsTab /> : null}
          {tab === 'providers' ? <ProvidersTab /> : null}
          {tab === 'availability' ? <AvailabilityTab canPickProvider /> : null}
          {tab === 'agents' ? <AgentsTab /> : null}
          {tab === 'followups' ? <FollowupsTab /> : null}
          {tab === 'demo' ? <DemoTab /> : null}
        </>
      ) : (
        <>
          {tab === 'requests' ? <ProviderRequests /> : null}
          {tab === 'availability' ? <AvailabilityTab /> : null}
        </>
      )}
    </div>
  );
}
