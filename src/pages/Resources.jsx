import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { request } from '../api.js';
import { CITIES } from '../../shared/cities.js';
import { Loading, ErrorBox, InfoBox, Empty, Field, TabBar, SimChip, timeAgo } from '../ui.jsx';

const REGIONS = CITIES.map((c) => c.region);
const CATEGORIES = ['food', 'water', 'shelter', 'medical', 'supplies', 'rescue', 'other'];

export default function Resources() {
  const { user, region: appRegion, toast, bump, tick } = useApp();
  const [scope, setScope] = useState('community');
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('community');
  const [form, setForm] = useState({ item: '', category: 'food', quantity: 1, unit: 'units', notes: '', region: appRegion || REGIONS[0], scope: 'community' });
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  const load = useCallback(() => {
    setErr('');
    const q = scope === 'community' ? `?scope=community${appRegion ? `&region=${encodeURIComponent(appRegion)}` : ''}` : '?scope=personal';
    Promise.allSettled([request(`/inventory${q}`), request('/inventory/summary')]).then(([l, s]) => {
      if (l.status === 'fulfilled') {
        const d = l.value;
        const arr = Array.isArray(d) ? d : d.items || d.inventory || d.entries || [];
        setItems(arr);
      } else setErr(l.reason?.message || 'Could not load inventory.');
      if (s.status === 'fulfilled') setSummary(s.value);
      setLoading(false);
    });
  }, [scope, appRegion]);
  useEffect(() => { load(); }, [load, tick]);

  const submit = async (e) => {
    e.preventDefault(); setFormErr('');
    if (!form.item.trim()) return setFormErr('Item name is required.');
    setBusy(true);
    try {
      await request('/inventory', { method: 'POST', body: { ...form, scope: tab, quantity: Number(form.quantity) || 0 }, queue: true });
      toast('Inventory item added', 'success');
      setForm({ ...form, item: '', quantity: 1, notes: '' });
      bump();
    } catch (e2) { setFormErr(e2.message); } finally { setBusy(false); }
  };
  const remove = async (id) => {
    try { await request(`/inventory/${id}`, { method: 'DELETE' }); toast('Item removed', 'info'); bump(); } catch (e2) { setErr(e2.message); }
  };
  const adjust = async (it, delta) => {
    const qty = Math.max(0, (Number(it.quantity) || 0) + delta);
    try { await request(`/inventory/${it.id}`, { method: 'PUT', body: { quantity: qty } }); bump(); } catch (e2) { setErr(e2.message); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Resources</h1><p className="muted">Personal emergency kit and community-shared stock. Community stock is visible to neighbours in your region; providers manage their own declarable stock in the dashboard.</p></div></div>
      <TabBar
        tabs={[{ key: 'community', label: 'Community stock' }, { key: 'personal', label: 'My kit' }, { key: 'add', label: 'Add item' }]}
        value={tab}
        onChange={(k) => { setTab(k); if (k !== 'add') setScope(k); }}
      />
      <ErrorBox>{err}</ErrorBox>

      {summary ? (
        <div className="metrics card">
          {Object.entries(summary.totals || summary.by_type || summary).slice(0, 6).filter(([, v]) => typeof v === 'number' || typeof v === 'string').map(([k, v]) => (
            <div className="metric" key={k}><div className="mv">{typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(1) : v}</div><div className="ml">{String(k).replace(/_/g, ' ')}</div></div>
          ))}
        </div>
      ) : null}

      {tab === 'add' ? (
        <form className="card stack" onSubmit={submit}>
          <h2>Add to {form.scope === 'personal' ? 'my emergency kit' : 'community stock'}</h2>
          <div className="row wrap">
            <Field label="Item"><input value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} placeholder="e.g. Rice, ORS packets, tarpaulin, torch batteries" /></Field>
            <Field label="Category"><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
            <Field label="Quantity"><input type="number" min="0" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
            <Field label="Unit"><input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="kg, litres, packets, kits" /></Field>
          </div>
          <div className="row wrap">
            <Field label="Scope">
              <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
                <option value="personal">Personal / household kit (private)</option>
                <option value="community">Community shared stock (visible in region)</option>
              </select>
            </Field>
            <Field label="Region"><select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
          </div>
          <Field label="Notes"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Storage location, expiry, condition" /></Field>
          <ErrorBox>{formErr}</ErrorBox>
          <div className="row wrap">
            <button className="btn teal" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add item'}</button>
            <button className="btn outline" type="button" onClick={() => setTab(form.scope === 'personal' ? 'personal' : 'community')}>Back to list</button>
          </div>
          <InfoBox>Items you add while offline are stored on this device and synced automatically.</InfoBox>
        </form>
      ) : (
        <section className="card">
          <div className="card-head">
            <h2>{tab === 'personal' ? 'My emergency kit' : `Community stock · ${appRegion || 'my region'}`}</h2>
            <button className="btn small teal" onClick={() => { setForm({ ...form, scope: tab }); setTab('add'); }}>＋ Add item</button>
          </div>
          {loading ? <Loading /> : items.length === 0 ? (
            <Empty>{tab === 'personal' ? 'Your kit is empty. Add water, food, medicines, torch and documents so you are prepared.' : 'No community stock has been shared for this region yet. Add what your household or group can spare.'}</Empty>
          ) : (
            <div className="stack">
              {items.map((it) => (
                <div key={it.id} className="row space wrap" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <div className="grow">
                    <div className="strong">{it.item} <span className="muted">· {it.quantity} {it.unit}</span></div>
                    <div className="tiny muted">{it.category || 'other'} · {it.region || '—'} · updated {timeAgo(it.updated_at || it.created_at)} {it.notes ? `· ${it.notes}` : ''}</div>
                  </div>
                  <div className="row wrap">
                    {it.scope !== 'personal' ? <span className="chip outline">{it.scope}</span> : null}
                    <SimChip show={!!it.simulated} />
                    {it.owner_id === user?.id || it.scope === 'personal' ? (
                      <>
                        <button className="btn small outline" onClick={() => adjust(it, -1)} aria-label={`Decrease ${it.item}`}>−</button>
                        <button className="btn small outline" onClick={() => adjust(it, 1)} aria-label={`Increase ${it.item}`}>＋</button>
                        <button className="btn small outline" onClick={() => remove(it.id)}>Remove</button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab === 'community' ? <p className="tiny muted" style={{ marginTop: 10 }}>Community stock is self-reported by citizens. Providers’ verified availability is shown on the Resource map and managed in the provider dashboard.</p> : null}
        </section>
      )}
    </div>
  );
}
