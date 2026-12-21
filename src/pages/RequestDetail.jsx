import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { request } from '../api.js';
import { Loading, ErrorBox, InfoBox, StatusChip, SeveChip, SimChip, WorkflowStepper, timeAgo, Empty } from '../ui.jsx';

const TYPE_ICONS = { food: '🍚', water: '💧', shelter: '🏠', medical: '⚕', supplies: '📦', rescue: '🚤' };
const MATCH_TONE = { suggested: 'outline', confirmed: 'amber', approved: 'teal', fulfilled: 'green', declined: 'red' };

export default function RequestDetail({ id }) {
  const { user, isCoordinator, isVerifiedCoordinator, isProvider, isVolunteer, tick, bump, toast } = useApp();
  const [rq, setRq] = useState(null);
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [actErr, setActErr] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    if (!id) return;
    request(`/requests/${id}`)
      .then((d) => { setRq(d.request); setFollowups(d.followups || []); })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [id]);
  useEffect(() => { setLoading(true); load(); }, [load, tick]);

  const act = async (path, body, okMsg) => {
    setActErr(''); setBusyId(path);
    try {
      const res = await request(path, { method: 'POST', body: body || {} });
      if (res?.request) setRq(res.request);
      if (okMsg) toast(okMsg, 'success');
      bump();
      load();
      return true;
    } catch (e) { setActErr(e.message); return false; } finally { setBusyId(null); }
  };

  if (loading && !rq) return <div className="page"><Loading label="Loading request…" /></div>;
  if (err && !rq) return <div className="page"><ErrorBox>{err}</ErrorBox><button className="btn outline" onClick={() => navigate('/community?tab=requests')}>← Back to community</button></div>;
  if (!rq) return null;

  const isOwner = rq.user_id === user?.id;
  const active = !['resolved', 'cancelled'].includes(rq.status);
  const isResponder = (rq.matches || []).some((m) => m.status !== 'declined' && ((m.provider_id && m.provider_id === user?.id) || (m.user_id && m.user_id === user?.id)));
  const canCancel = active && (isOwner || isVerifiedCoordinator) && rq.status !== 'fulfilled';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <button className="btn small outline" onClick={() => navigate('/sos')}>← SOS</button>
          <h1 style={{ marginTop: 8 }}>{TYPE_ICONS[rq.type] || '◈'} {rq.title}</h1>
          <p className="muted">Request #{rq.id} · {String(rq.type).replace(/^\w/, (c) => c.toUpperCase())} · {rq.people_count} {rq.people_count === 1 ? 'person' : 'people'} · {rq.region}</p>
        </div>
        <div className="row wrap"><StatusChip status={rq.status} /><SeveChip severity={rq.urgency} /><SimChip show={!!rq.simulated} /></div>
      </div>

      <section className="card">
        <WorkflowStepper status={rq.status} />
        <p className="tiny muted" style={{ marginTop: 8 }}>Track: request → provider confirmation → coordinator human approval → delivery → your receipt confirmation. Help is never treated as confirmed until a coordinator approves it.</p>
      </section>

      <section className="card stack">
        {rq.description ? <p style={{ margin: 0 }}>{rq.description}</p> : null}
        {rq.items_needed ? <p className="small" style={{ margin: 0 }}><strong>Items needed:</strong> {rq.items_needed}</p> : null}
        <div className="small muted">
          Requested by <strong>{rq.requester_name}</strong> · {timeAgo(rq.created_at)}{rq.report_id ? <> · linked to report #{rq.report_id}</> : null}
        </div>
        {rq.contact_visible ? (
          <div className="info-box" style={{ marginTop: 0 }}>
            <strong>Contact for this request:</strong> {rq.requester_phone || 'No phone on file'}{rq.address ? ` · ${rq.address}` : ''}
          </div>
        ) : (
          <p className="tiny muted">Exact address and phone are shared only with the requester, the coordinator, and responders once matched so your details stay private.</p>
        )}
        <ErrorBox>{actErr}</ErrorBox>
        <div className="row wrap">
          {isVerifiedCoordinator && active && rq.status !== 'fulfilled' ? (
            <button className="btn outline" disabled={busyId === `/requests/${rq.id}/rematch`} onClick={() => act(`/requests/${rq.id}/rematch`, {}, 'Resource agent re-ran matching')}>↻ Re-run matching agent</button>
          ) : null}
          {rq.status === 'fulfilled' && (isOwner || isVerifiedCoordinator) ? (
            <button className="btn teal" disabled={busyId === `/requests/${rq.id}/confirm-receipt`} onClick={() => act(`/requests/${rq.id}/confirm-receipt`, {}, 'Receipt confirmed — request resolved')}>✓ Confirm I received this help (resolve)</button>
          ) : null}
          {canCancel ? (
            <button className="btn outline" disabled={busyId === `/requests/${rq.id}/cancel`} onClick={() => act(`/requests/${rq.id}/cancel`, { reason: 'Cancelled from request page' }, 'Request cancelled')}>Cancel request</button>
          ) : null}
        </div>
      </section>

      {followups.length ? (
        <section className="card">
          <div className="card-head"><h2>Open follow-ups</h2><span className="chip amber">{followups.length}</span></div>
          <ul className="plain-list small">{followups.map((f) => <li key={f.id}><strong>[{f.priority || 'normal'}]</strong> {f.message} <span className="tiny muted">· {timeAgo(f.created_at)}</span></li>)}</ul>
        </section>
      ) : null}

      <section className="stack">
        <div className="card-head" style={{ marginBottom: 0 }}><h2>Responders & matches</h2><span className="tiny muted">{(rq.matches || []).length} total</span></div>
        {(rq.matches || []).length === 0 ? (
          <Empty>No provider has been matched yet. {isVerifiedCoordinator ? 'Use “Re-run matching agent” above to search verified providers, or wait for a volunteer to offer help.' : 'The resource-matching agent suggests verified providers automatically; a provider must confirm and a coordinator must approve before help is on the way.'}</Empty>
        ) : rq.matches.map((m) => {
          const isVol = m.kind === 'volunteer';
          const name = isVol ? (m.volunteer_name || m.provider_name || 'Volunteer') : (m.provider_org || m.provider_name || 'Provider');
          const myProvider = !isVol && m.provider_id === user?.id;
          const myVolunteer = isVol && m.user_id === user?.id;
          const myResponder = myProvider || myVolunteer;
          const tone = MATCH_TONE[m.status] || 'outline';
          const phone = isVol ? m.volunteer_phone : m.provider_phone;
          return (
            <article key={m.id} className="card" style={{ borderLeft: `4px solid ${m.status === 'declined' ? '#b9c4d2' : m.status === 'approved' || m.status === 'fulfilled' ? '#0f9d8f' : '#f0a13a'}` }}>
              <div className="row space wrap">
                <div className="strong">
                  {isVol ? '🙋 ' : '🏥 '}{name}
                  <span className="tiny muted" style={{ fontWeight: 400 }}> {isVol ? `· volunteer${m.provider_role ? '' : ''}` : m.provider_role ? `· ${m.provider_role}` : ''}{m.provider_verified ? ' · verified' : ''}</span>
                </div>
                <div className="row wrap"><span className={`chip ${tone}`}>{String(m.status).replace(/_/g, ' ')}</span><SimChip show={!!m.simulated} /></div>
              </div>
              <div className="small" style={{ marginTop: 6 }}>
                {isVol ? (m.note || 'Volunteer offer') : <>Offers <strong>{m.quantity} {m.unit || 'units'}</strong>{m.eta ? ` · ETA ${m.eta}` : ''}</>}
              </div>
              {m.note && !isVol ? <div className="small muted">Note: {m.note}</div> : null}
              {m.reasons?.length ? <div className="tiny muted" style={{ marginTop: 4 }}>Match reasons: {m.reasons.join(' · ')}</div> : null}
              {m.status === 'declined' && m.declined_reason ? <div className="small" style={{ color: 'var(--red)' }}>Declined: {m.declined_reason}</div> : null}
              {m.status === 'fulfilled' ? <div className="small" style={{ color: 'var(--teal-700, #0b6e66)' }}>Delivered{m.fulfillment_note ? `: ${m.fulfillment_note}` : ''}</div> : null}
              {m.approved_by_name ? <div className="tiny muted">Approved by coordinator {m.approved_by_name}</div> : null}
              {m.status === 'approved' && phone ? <div className="small" style={{ marginTop: 4 }}>Contact: <a href={`tel:${phone}`}>{phone}</a></div> : null}

              {/* Provider confirmation */}
              {myProvider && m.status === 'suggested' ? <ConfirmBox m={m} busy={busyId === `/matches/${m.id}/confirm`} onConfirm={(b) => act(`/matches/${m.id}/confirm`, b, 'Availability confirmed — waiting for coordinator approval')} onDecline={(b) => act(`/matches/${m.id}/decline`, b, 'Match declined')} /> : null}
              {isVerifiedCoordinator && m.status === 'suggested' ? (
                <div className="row wrap" style={{ marginTop: 8 }}>
                  {!isVol ? <button className="btn small outline" disabled={!!busyId} onClick={() => act(`/matches/${m.id}/confirm`, {}, 'Confirmed on behalf of provider')}>Confirm on behalf</button> : null}
                  <button className="btn small outline" disabled={!!busyId} onClick={() => act(`/matches/${m.id}/decline`, { reason: 'Declined by coordinator' }, 'Match declined')}>Decline</button>
                </div>
              ) : null}

              {/* Human approval */}
              {isVerifiedCoordinator && m.status === 'confirmed' ? <ApproveBox m={m} busy={!!busyId} onApprove={(b) => act(`/matches/${m.id}/approve`, b, 'Approved — responder can now deliver')} onDecline={(b) => act(`/matches/${m.id}/decline`, b, 'Match declined')} /> : null}

              {/* Decline by responder / owner */}
              {myResponder && ['suggested', 'confirmed'].includes(m.status) ? (
                <div className="row wrap" style={{ marginTop: 8 }}>
                  <button className="btn small outline" disabled={!!busyId} onClick={() => act(`/matches/${m.id}/decline`, { reason: 'Not able to help right now' }, 'Declined')}>✕ Can’t help</button>
                </div>
              ) : null}

              {/* Fulfilment */}
              {m.status === 'approved' && (myResponder || isVerifiedCoordinator) ? <FulfillBox m={m} busy={!!busyId} onFulfill={(b) => act(`/matches/${m.id}/fulfill`, b, 'Marked delivered — requester will confirm receipt')} /> : null}
            </article>
          );
        })}
      </section>

      {isVolunteer && active && rq.status !== 'fulfilled' && !isOwner ? (
        <VolunteerOffer requestId={rq.id} existing={(rq.matches || []).some((m) => m.user_id === user?.id && m.status !== 'declined')} onDone={(res) => { if (res?.request) setRq(res.request); bump(); }} />
      ) : null}

      <section className="card">
        <div className="card-head"><h2>Audit trail</h2><span className="tiny muted">{(rq.timeline || []).length} events</span></div>
        {(rq.timeline || []).length === 0 ? <Empty>No events recorded yet.</Empty> : (
          <ol className="plain-list small" style={{ listStyle: 'none', paddingLeft: 0 }}>
            {rq.timeline.map((t, i) => (
              <li key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                <span className="strong">{String(t.event || t.action || '').replace(/_/g, ' ')}</span> — {t.actor_name || 'system'}{t.detail ? `: ${t.detail}` : ''}
                <span className="tiny muted" style={{ display: 'block' }}>{t.created_at ? new Date(t.created_at).toLocaleString('en-IN') : ''}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {!isOwner && !isCoordinator && !isResponder ? <InfoBox>You are viewing this request as a community member. Only the requester, matched responders and coordinators can act on it or see contact details.</InfoBox> : null}
    </div>
  );
}

function ConfirmBox({ m, busy, onConfirm, onDecline }) {
  const [qty, setQty] = useState(m.quantity || 1);
  const [eta, setEta] = useState(m.eta || '');
  const [note, setNote] = useState(m.note || '');
  return (
    <div className="info-box" style={{ marginTop: 10 }}>
      <strong>Confirm you can provide this</strong>
      <div className="row wrap" style={{ marginTop: 6 }}>
        <label className="small">Quantity <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 90 }} /></label>
        <label className="small">ETA <input value={eta} onChange={(e) => setEta(e.target.value)} placeholder="e.g. within 3 hours" /></label>
        <label className="small">Note <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pickup point / conditions" /></label>
      </div>
      <div className="row wrap" style={{ marginTop: 8 }}>
        <button className="btn small teal" disabled={busy} onClick={() => onConfirm({ quantity: Number(qty) || undefined, eta, note })}>✓ Confirm availability</button>
        <button className="btn small outline" disabled={busy} onClick={() => onDecline({ reason: 'Unable to provide right now' })}>✕ Decline</button>
      </div>
      <p className="tiny muted" style={{ marginTop: 6 }}>Confirming is not a final commitment — a coordinator still approves before your organisation is assigned. Your current declared stock limits the quantity.</p>
    </div>
  );
}

function ApproveBox({ m, busy, onApprove, onDecline }) {
  const [note, setNote] = useState('');
  return (
    <div className="info-box" style={{ marginTop: 10 }}>
      <strong>Human approval required</strong>
      <p className="tiny muted">The responder confirmed availability{m.kind === 'provider' ? '' : ' as a volunteer'}. Approve to assign them and share contact details.</p>
      <div className="row wrap">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Approval note (optional)" style={{ flex: '1 1 200px' }} />
        <button className="btn small teal" disabled={busy} onClick={() => onApprove({ note })}>✓ Approve match</button>
        <button className="btn small outline" disabled={busy} onClick={() => onDecline({ reason: 'Not approved by coordinator' })}>✕ Decline</button>
      </div>
    </div>
  );
}

function FulfillBox({ m, busy, onFulfill }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  return (
    <div className="info-box" style={{ marginTop: 10 }}>
      <strong>Mark delivered</strong>
      <div className="row wrap" style={{ marginTop: 6 }}>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery note — what was delivered, to whom (required)" style={{ flex: '1 1 240px' }} />
        <button className="btn small teal" disabled={busy} onClick={() => { if (note.trim().length < 4) return setErr('Add a short delivery note.'); setErr(''); onFulfill({ note: note.trim() }); }}>✓ Mark fulfilled</button>
      </div>
      {err ? <div className="tiny" style={{ color: 'var(--red)' }}>{err}</div> : null}
    </div>
  );
}

function VolunteerOffer({ requestId, existing, onDone }) {
  const { toast } = useApp();
  const [note, setNote] = useState('');
  const [eta, setEta] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (existing) return <InfoBox>You have already offered help on this request. Track its status above.</InfoBox>;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const res = await request(`/requests/${requestId}/offers`, { method: 'POST', body: { note, eta } });
      toast('Offer sent — a coordinator must approve it', 'success');
      onDone(res);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Offer volunteer help</h2>
      <div className="row wrap">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What can you do? (e.g. can drive, first aid trained)" style={{ flex: '1 1 220px' }} />
        <input value={eta} onChange={(e) => setEta(e.target.value)} placeholder="When can you reach?" />
        <button className="btn teal" disabled={busy} type="submit">{busy ? 'Sending…' : '🙋 Offer help'}</button>
      </div>
      <ErrorBox>{err}</ErrorBox>
    </form>
  );
}
