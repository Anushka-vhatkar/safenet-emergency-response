import { useEffect } from 'react';

export function SimChip({ show, label = 'SIMULATED DEMO' }) {
  if (!show) return null;
  return (
    <span className="chip sim" title="This record was created by the simulated demo seed, not by a real person or provider.">
      {label}
    </span>
  );
}

const STATUS_LABELS = {
  submitted: ['Awaiting verification', 'amber'],
  verified: ['Verified', 'green'],
  rejected: ['Rejected', 'red'],
  open: ['Open — matching', 'amber'],
  provider_confirmed: ['Provider confirmed — awaiting approval', 'blue'],
  approved: ['Approved — delivery in progress', 'teal'],
  fulfilled: ['Delivered — confirm receipt', 'green'],
  resolved: ['Resolved', 'green'],
  cancelled: ['Cancelled', 'outline'],
  proposed: ['Proposed', 'amber'],
  confirmed: ['Provider confirmed', 'blue'],
  declined: ['Declined', 'outline'],
  available: ['Available', 'green'],
  limited: ['Limited', 'amber'],
  unavailable: ['Unavailable', 'outline'],
};
export function StatusChip({ status }) {
  const [label, color] = STATUS_LABELS[status] || [String(status || '').replace(/_/g, ' '), 'outline'];
  return <span className={`chip ${color}`}>{label}</span>;
}

const SEV_COLORS = { low: 'blue', moderate: 'amber', high: 'red', critical: 'red' };
export function SeveChip({ severity }) {
  const s = String(severity || 'low').toLowerCase();
  return <span className={`chip ${SEV_COLORS[s] || 'outline'}`}>{s.toUpperCase()}</span>;
}
export { SeveChip as SeverityChip };

export function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const diff = Date.now() - d.getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function Field({ label, hint, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="x-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
export function Loading({ label = 'Loading…' }) {
  return <div className="loading">{label}</div>;
}
export function ErrorBox({ children }) {
  if (!children) return null;
  return <div className="err-box" role="alert">{children}</div>;
}
export function InfoBox({ children, kind = 'info' }) {
  if (!children) return null;
  return <div className={kind === 'warn' ? 'warn-box' : kind === 'ok' ? 'ok-box' : 'info-box'}>{children}</div>;
}

export function Metric({ value, label, tone = '' }) {
  return (
    <div className={`metric ${tone}`}>
      <div className="mv">{value}</div>
      <div className="ml">{label}</div>
    </div>
  );
}

const STEPS = [
  ['open', 'Request'],
  ['provider_confirmed', 'Provider confirmed'],
  ['approved', 'Human approved'],
  ['fulfilled', 'Delivered'],
  ['resolved', 'Resolved'],
];
export function WorkflowStepper({ status }) {
  if (status === 'cancelled') return <span className="chip outline">Cancelled</span>;
  const idx = STEPS.findIndex(([k]) => k === status);
  return (
    <div className="stepper" aria-label={`Request stage: ${status}`}>
      {STEPS.map(([key, label], i) => (
        <span key={key} style={{ display: 'inline-flex', alignItems: 'center', flex: i === STEPS.length - 1 ? '0 0 auto' : 1 }}>
          <span className={`step ${i < idx ? 'done' : i === idx ? 'active' : ''}`}>
            <span className="sc">{i < idx ? '✓' : i + 1}</span>
            {label}
          </span>
          {i < STEPS.length - 1 ? <span className={`step-line ${i < idx ? 'done' : ''}`} /> : null}
        </span>
      ))}
    </div>
  );
}

export function TabBar({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab ${value === t.key ? 'active' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
