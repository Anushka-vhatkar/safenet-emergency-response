import { useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { CITIES, ROLES } from '../../shared/cities.js';
import { ErrorBox, Field, InfoBox } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const DEMOS = [
  { email: 'citizen@safenet.demo', label: 'Citizen' },
  { email: 'volunteer@safenet.demo', label: 'Volunteer' },
  { email: 'ngo@safenet.demo', label: 'NGO' },
  { email: 'hospital@safenet.demo', label: 'Hospital' },
  { email: 'shelter@safenet.demo', label: 'Shelter' },
  { email: 'coordinator@safenet.demo', label: 'Coordinator' },
];

export default function Login() {
  const { login, register, toast } = useApp();
  const [mode, setMode] = useState('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'citizen',
    phone: '',
    org_name: '',
    region: 'Mumbai, Maharashtra',
    invite_code: '',
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const isProvider = ['ngo', 'hospital', 'shelter'].includes(form.role);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await login(form.email.trim(), form.password);
        toast('Signed in to SAFENET.', 'success');
      } else {
        await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          phone: form.phone.trim() || undefined,
          org_name: isProvider ? form.org_name.trim() : undefined,
          region: form.region,
          invite_code: form.role === 'coordinator' && form.invite_code.trim() ? form.invite_code.trim() : undefined,
        });
        toast('Account created.', 'success');
      }
      navigate('/home');
    } catch (err) {
      setError(err.message || 'Could not complete that request.');
    } finally {
      setBusy(false);
    }
  }

  async function demo(email) {
    setError('');
    setBusy(true);
    try {
      await login(email, 'Demo#1234');
      toast(`Signed in with the demo ${email.split('@')[0]} account.`, 'success');
      navigate('/home');
    } catch (err) {
      setError(err.message || 'Demo sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="logo-mark">S</span>
          <div>
            <h1>SAFENET</h1>
            <p className="muted">Agentic AI emergency &amp; community assistance for India</p>
          </div>
        </div>

        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'signin'} className={`tab ${mode === 'signin' ? 'active' : ''}`} onClick={() => setMode('signin')}>
            Sign in
          </button>
          <button role="tab" aria-selected={mode === 'signup'} className={`tab ${mode === 'signup' ? 'active' : ''}`} onClick={() => setMode('signup')}>
            Create account
          </button>
        </div>

        <ErrorBox>{error}</ErrorBox>

        <form onSubmit={submit} className="stack">
          {mode === 'signup' ? (
            <>
              <Field label="Full name">
                <input value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" placeholder="e.g. Asha Rao" />
              </Field>
              <Field label="I am a…">
                <select value={form.role} onChange={set('role')}>
                  {ROLES.map((r) => (
                    <option key={r.key} value={r.key}>{r.label}</option>
                  ))}
                </select>
              </Field>
              {isProvider ? (
                <Field label="Organisation name" hint="Provider accounts need coordinator verification before availability can be published.">
                  <input value={form.org_name} onChange={set('org_name')} required placeholder="e.g. Hope Relief Foundation" />
                </Field>
              ) : null}
              {form.role === 'coordinator' ? (
                <Field label="Coordinator invite code (optional)" hint="Without a code, a new coordinator account stays pending until an existing coordinator verifies it.">
                  <input value={form.invite_code} onChange={set('invite_code')} placeholder="Invite code" />
                </Field>
              ) : null}
              <Field label="Phone (optional)">
                <input value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="+91…" />
              </Field>
              <Field label="Region">
                <select value={form.region} onChange={set('region')}>
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </Field>
            </>
          ) : null}

          <Field label="Email">
            <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" placeholder="you@example.org" />
          </Field>
          <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
            <input type="password" value={form.password} onChange={set('password')} required minLength={8} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="••••••••" />
          </Field>

          <button className="btn teal block" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="demo-block">
          <div className="sep-line"><span>or explore the demo workspace</span></div>
          <div className="demo-grid">
            {DEMOS.map((d) => (
              <button key={d.email} className="btn outline small" disabled={busy} onClick={() => demo(d.email)}>
                {d.label}
              </button>
            ))}
          </div>
          <InfoBox kind="warn">
            Demo accounts share the password <code>Demo#1234</code>. The demo workspace is preloaded with <strong>clearly-labelled simulated</strong> alerts, reports and provider availability so the workflow can be explored. Coordinators can wipe it from the dashboard.
          </InfoBox>
        </div>
      </div>
    </div>
  );
}
