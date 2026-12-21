import { useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { request } from '../api.js';
import { CITIES, ROLES } from '../../shared/cities.js';
import { LANGUAGES } from '../../shared/kb.js';
import { Field, ErrorBox, InfoBox, SimChip } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const roleLabel = (r) => (ROLES.find((x) => x.key === r) || {}).label || r;

export default function Profile() {
  const { user, profile, region, setRegion, toast, loadMe, bump } = useApp();
  const [form, setForm] = useState({
    language: 'en', health_notes: '', accessibility_needs: '', blood_group: '',
    emergency_contact_name: '', emergency_contact_phone: '',
  });
  const [optional, setOptional] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        language: profile.language || 'en', health_notes: profile.health_notes || '', accessibility_needs: profile.accessibility_needs || '',
        blood_group: profile.blood_group || '', emergency_contact_name: profile.emergency_contact_name || '', emergency_contact_phone: profile.emergency_contact_phone || '',
      });
      setOptional(!!(profile.health_notes || profile.accessibility_needs || profile.blood_group));
    }
  }, [profile]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true); setSaved(false);
    try {
      const body = optional ? form : { ...form, health_notes: '', accessibility_needs: '', blood_group: '' };
      await request('/me/profile', { method: 'PUT', body });
      toast('Profile saved', 'success');
      setSaved(true);
      await loadMe();
      bump();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Profile</h1><p className="muted">Account, language and optional emergency health details.</p></div></div>
      <section className="card">
        <div className="card-head"><h2>Account</h2><span className="chip blue">{roleLabel(user?.role)}</span></div>
        <div className="stack small">
          <div><strong>{user?.name}</strong> <SimChip show={!!user?.simulated} /></div>
          <div className="muted">{user?.email}{user?.phone ? ` · ${user?.phone}` : ''}</div>
          {user?.org_name ? <div className="muted">Organisation: {user.org_name}</div> : null}
          <div className="row wrap">
            <span className={`chip ${user?.verified ? 'green' : ['ngo', 'hospital', 'shelter', 'coordinator'].includes(user?.role) ? 'amber' : 'outline'}`}>
              {['ngo', 'hospital', 'shelter', 'coordinator'].includes(user?.role) ? (user?.verified ? 'Verified by coordinator' : 'Verification pending') : 'Citizen account'}
            </span>
            {user?.verification_note ? <span className="tiny muted">Note: {user.verification_note}</span> : null}
          </div>
        </div>
      </section>

      <form className="card stack" onSubmit={save}>
        <h2>Preferences</h2>
        <div className="row wrap">
          <Field label="Assistant & Safety Centre language" hint="Answers in this language when you chat.">
            <select value={form.language} onChange={set('language')}>
              {(LANGUAGES || []).map((l) => { const k = typeof l === 'string' ? l : l.key; const lab = typeof l === 'string' ? l : l.label; return <option key={k} value={k}>{lab}</option>; })}
            </select>
          </Field>
          <Field label="My region (used for Home, alerts and map)" hint="Stored on this device.">
            <select value={region || ''} onChange={(e) => { setRegion(e.target.value); toast(`Region set to ${e.target.value}`, 'info'); bump(); }}>
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
        </div>
        <div>
          <strong>Emergency contact</strong>
          <div className="row wrap" style={{ marginTop: 8 }}>
            <Field label="Name"><input value={form.emergency_contact_name} onChange={set('emergency_contact_name')} /></Field>
            <Field label="Phone"><input value={form.emergency_contact_phone} onChange={set('emergency_contact_phone')} inputMode="tel" /></Field>
          </div>
        </div>
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={optional} onChange={(e) => setOptional(e.target.checked)} style={{ width: 'auto' }} />
          <span><strong>Optional health & accessibility profile</strong> <span className="tiny muted">— shared only with the provider a coordinator approves to help you.</span></span>
        </label>
        {optional ? (
          <>
            <InfoBox>These details are optional. Leaving them blank is fine. They are never shown publicly.</InfoBox>
            <div className="row wrap">
              <Field label="Blood group"><input value={form.blood_group} onChange={set('blood_group')} placeholder="e.g. O+, unknown" /></Field>
              <Field label="Health notes"><input value={form.health_notes} onChange={set('health_notes')} placeholder="e.g. insulin-dependent diabetes, pregnancy, mobility" /></Field>
              <Field label="Accessibility needs"><input value={form.accessibility_needs} onChange={set('accessibility_needs')} placeholder="e.g. wheelchair user, hearing impaired" /></Field>
            </div>
          </>
        ) : null}
        <ErrorBox>{err}</ErrorBox>
        <div className="row wrap">
          <button className="btn teal" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
          <button className="btn outline" type="button" onClick={() => navigate('/more')}>Back</button>
          {saved ? <span className="chip green">Saved ✓</span> : null}
        </div>
      </form>
    </div>
  );
}
