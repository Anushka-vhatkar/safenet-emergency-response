import { useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { request } from '../api.js';
import { Loading, ErrorBox, InfoBox, SeverityChip, SimChip, StatusChip, timeAgo, fmtTime, Metric } from '../ui.jsx';

const LEVEL_TONE = { low: 'green', moderate: 'amber', high: 'red', severe: 'red', critical: 'red' };

export default function Home() {
  const { region, tick, user, isVerifiedCoordinator, isCoordinator } = useApp();
  const [env, setEnv] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [risk, setRisk] = useState(null);
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    const q = `region=${encodeURIComponent(region || '')}`;
    Promise.allSettled([
      request(`/environment?${q}`),
      request(`/alerts?${q}`),
      request(`/agents/risk?${q}`),
      request('/requests?mine=1'),
    ]).then(([e, a, r, m]) => {
      if (!alive) return;
      if (e.status === 'fulfilled') setEnv(e.value);
      if (a.status === 'fulfilled') setAlerts(a.value.alerts || []);
      if (r.status === 'fulfilled') setRisk(r.value);
      if (m.status === 'fulfilled') setMine(m.value.requests || []);
      const firstFail = [e, a, r, m].find((x) => x.status === 'rejected');
      if (firstFail) setErr(firstFail.reason?.message || 'Some live data could not be loaded.');
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [region, tick]);

  const w = env?.live ? env.weather : null;
  const a = env?.live ? env.aqi : null;
  const level = risk?.level || 'unknown';
  const activeMine = mine.filter((r) => !['resolved', 'cancelled'].includes(r.status));
  const firstName = (user?.name || 'there').split(/\s+/)[0];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Namaste, {firstName}</h1>
          <p className="muted">{region || 'India'} · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </div>

      <ErrorBox>{err}</ErrorBox>

      <section className="quick-actions" aria-label="Quick actions">
        <button className="btn red" onClick={() => navigate('/sos')}>☎ SOS — request help</button>
        <button className="btn teal" onClick={() => navigate('/community?tab=reports&new=1')}>＋ Report an incident</button>
        <a className="btn navy" href="tel:112">Call 112</a>
        <button className="btn outline" onClick={() => navigate('/assistant')}>✦ Ask the assistant</button>
        <button className="btn outline" onClick={() => navigate('/safety')}>✚ Safety Centre</button>
      </section>

      {loading && !env ? <Loading label="Loading live conditions…" /> : null}

      <div className="grid home-grid">
        <section className="card">
          <div className="card-head">
            <h2>Weather</h2>
            <span className="tiny muted">{env?.live ? `Open-Meteo · ${fmtTime(env.fetched_at || w?.observed_at)}${env.cached || env.stale ? ' (cached)' : ''}` : ''}</span>
          </div>
          {w ? (
            <>
              <div className="temp-row">
                <span className="temp">{w.temperature_c != null ? `${Math.round(w.temperature_c)}°C` : '—'}</span>
                <div>
                  <div className="strong">{w.condition || 'Current conditions'}</div>
                  <div className="tiny muted">
                    Feels like {w.feels_like_c != null ? `${Math.round(w.feels_like_c)}°C` : '—'} · Humidity {w.humidity_pct != null ? `${Math.round(w.humidity_pct)}%` : '—'} · Wind {w.wind_kmh != null ? `${Math.round(w.wind_kmh)} km/h` : '—'}
                  </div>
                </div>
              </div>
              <div className="metrics">
                <Metric value={w.daily_max_temp_c != null ? `${Math.round(w.daily_max_temp_c)}°C` : '—'} label="Today's max" />
                <Metric value={w.daily_precip_mm != null ? `${w.daily_precip_mm} mm` : '—'} label="Rain forecast" />
                <Metric value={w.daily_gust_kmh != null ? `${Math.round(w.daily_gust_kmh)} km/h` : '—'} label="Max gusts" />
              </div>
            </>
          ) : (
            <InfoBox kind="warn">
              {env?.message || 'Live weather is not available right now, so no numbers are shown. Open-Meteo is queried by the server whenever this region is opened.'}
            </InfoBox>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Air quality (AQI)</h2>
            <span className="tiny muted">{a ? fmtTime(a.observed_at) : ''}</span>
          </div>
          {a && a.us_aqi != null ? (
            <>
              <div className="temp-row">
                <span className="temp">{Math.round(a.us_aqi)}</span>
                <div>
                  <span className={`chip ${a.category?.key === 'good' || a.category?.key === 'moderate' ? 'green' : a.category?.key === 'unhealthy' ? 'amber' : 'red'}`}>{a.category?.label || 'US AQI'}</span>
                  <div className="tiny muted" style={{ marginTop: 6 }}>PM2.5 {a.pm2_5 != null ? a.pm2_5 : '—'} µg/m³ · PM10 {a.pm10 != null ? a.pm10 : '—'} µg/m³</div>
                </div>
              </div>
              <p className="tiny muted">US AQI scale. Live from Open-Meteo air-quality API{a.observed_at ? `, observed ${fmtTime(a.observed_at)}` : ''}.</p>
            </>
          ) : (
            <InfoBox kind="warn">Live air quality is unavailable right now — no AQI value is shown rather than an estimate.</InfoBox>
          )}
        </section>

        <section className="card risk-card">
          <div className="card-head">
            <h2>Risk analysis agent</h2>
            {risk ? <span className={`chip ${LEVEL_TONE[level] || 'outline'}`}>{String(level).toUpperCase()}</span> : null}
          </div>
          {risk ? (
            <>
              <div className="risk-meter" aria-label={`Risk score ${risk.score} of 100`}>
                <div className="risk-bar"><span style={{ width: `${Math.max(4, Math.min(100, risk.score))}%` }} /></div>
                <div className="row space">
                  <span className="strong">Score {risk.score}/100</span>
                  <span className="tiny muted">Confidence {risk.confidence ?? '—'}% · {risk.live_data ? 'includes live weather/AQI' : 'no live weather data'}</span>
                </div>
              </div>
              {risk.factors?.length ? (
                <ul className="plain-list small">
                  {risk.factors.map((f, i) => (
                    <li key={i}>{f.label} <span className="tiny muted">(+{f.weight}, {f.source})</span></li>
                  ))}
                </ul>
              ) : (
                <p className="tiny muted">No elevated risk factors detected for {region}.</p>
              )}
              {risk.missing_inputs?.length ? <p className="tiny muted">Missing inputs: {risk.missing_inputs.join(', ')}</p> : null}
              {risk.recommended_actions?.length ? (
                <div className="info-box">
                  <strong>Suggested next steps</strong>
                  <ul className="plain-list small">{risk.recommended_actions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              ) : null}
              <p className="tiny muted">{risk.disclaimer}</p>
            </>
          ) : loading ? (
            <Loading />
          ) : (
            <InfoBox kind="warn">Risk analysis is unavailable offline right now.</InfoBox>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Verified alerts {region ? `· ${region}` : ''}</h2>
          {isCoordinator ? <button className="btn small outline" onClick={() => navigate('/dashboard?tab=alerts')}>{isVerifiedCoordinator ? 'Issue alert' : 'Alerts'}</button> : null}
        </div>
        {alerts.length === 0 ? (
          <div className="empty">
            No verified alerts for {region || 'this region'} right now. Alerts appear here only after a verified coordinator issues them.
          </div>
        ) : (
          <div className="stack">
            {alerts.map((al) => (
              <article key={al.id} className={`alert-item sev-${String(al.severity || 'info').toLowerCase()}`}>
                <div className="row space wrap">
                  <div className="row wrap">
                    <SeverityChip severity={al.severity} />
                    <span className="chip blue">{String(al.hazard || al.hazard_type || al.type || 'alert').toUpperCase()}</span>
                    <SimChip show={!!al.simulated} />
                  </div>
                  <span className="tiny muted">{timeAgo(al.created_at)}</span>
                </div>
                <h3>{al.title}</h3>
                {al.instruction || al.message || al.body ? <p>{al.instruction || al.message || al.body}</p> : null}
                <div className="tiny muted">
                  {al.region || 'All regions'} · Issued by {al.verified_by_name || al.issued_by_name || 'verified coordinator'}{al.source ? ` · Source: ${al.source}` : ''}
                </div>
                <div className="row wrap" style={{ marginTop: 8 }}>
                  <button className="btn small teal" onClick={() => navigate('/sos')}>Request help</button>
                  <button className="btn small outline" onClick={() => navigate('/community?tab=reports&new=1')}>Report related incident</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {activeMine.length ? (
        <section className="card">
          <div className="card-head">
            <h2>My active requests</h2>
            <button className="btn small outline" onClick={() => navigate('/sos')}>Track all</button>
          </div>
          <div className="stack">
            {activeMine.map((r) => (
              <button key={r.id} className="link-card" onClick={() => navigate(`/request/${r.id}`)}>
                <span className="link-ico" aria-hidden="true">◈</span>
                <span className="grow" style={{ textAlign: 'left' }}>
                  <span className="strong">{String(r.type).replace(/^\w/, (c) => c.toUpperCase())} · {r.people_count} {r.people_count === 1 ? 'person' : 'people'}</span>
                  <span className="tiny muted" style={{ display: 'block' }}>{r.region} · {timeAgo(r.created_at)}</span>
                </span>
                <StatusChip status={r.status} />
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
