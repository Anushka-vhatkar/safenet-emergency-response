import { useMemo, useState } from 'react';
import { LANGUAGES, HELPLINES, hazardsList } from '../../shared/kb.js';
import { useApp } from '../store.jsx';
import { InfoBox, TabBar } from '../ui.jsx';

export default function Safety() {
  const { profile, region } = useApp();
  const [lang, setLang] = useState(profile?.language || 'en');
  const hazards = useMemo(() => hazardsList(lang), [lang]);
  const [active, setActive] = useState(hazards[0]?.key || 'flood');

  // When language changes, hazard keys stay the same; labels re-render.
  const current = hazards.find((h) => h.key === active) || hazards[0];
  const langLabel = LANGUAGES.find((l) => l.code === lang)?.label || lang;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Safety Centre</h1>
          <p className="muted">Step-by-step emergency guidance for {region || 'your region'}. Bundled in the app, so it works without internet.</p>
        </div>
        <div className="head-actions">
          <label className="sr-only" htmlFor="safety-lang">Guidance language</label>
          <select id="safety-lang" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Guidance language">
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
      </div>

      <InfoBox kind="warn">
        For immediate danger call <a href="tel:112"><strong>112</strong></a> (ambulance 108, fire 101). This guidance follows India&apos;s NDMA safety advisories in {langLabel} and is available offline.
      </InfoBox>

      <div className="hazard-grid">
        {hazards.map((h) => (
          <button key={h.key} className={`hazard-card ${active === h.key ? 'active' : ''}`} onClick={() => setActive(h.key)} aria-pressed={active === h.key}>
            <span className="hazard-icon" aria-hidden="true">{h.icon}</span>
            <span>{h.title}</span>
          </button>
        ))}
      </div>

      {current ? (
        <section className="card hazard-detail">
          <h2><span aria-hidden="true">{current.icon}</span> {current.title}</h2>
          <p className="lead">{current.summary}</p>

          <div className="two-col">
            <div className="do-col">
              <h3 className="green-text">Do this</h3>
              <ul className="check-list">
                {current.do.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div className="dont-col">
              <h3 className="red-text">Avoid</h3>
              <ul className="cross-list">
                {current.dont.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="after-block">
            <h3>After the emergency</h3>
            <ul className="plain-list">
              {current.after.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="card">
        <h2>Emergency helplines (India)</h2>
        <div className="helpline-list">
          {current?.helplines?.map((h) => (
            <a key={h.number} href={`tel:${h.tel || h.number}`} className="helpline">
              <span className="helpline-num">{h.number}</span>
              <span>{h.label}</span>
            </a>
          ))}
        </div>
        <p className="tiny muted">Helpline numbers are bundled with the app. For a live emergency always dial 112 first.</p>
      </section>
    </div>
  );
}
