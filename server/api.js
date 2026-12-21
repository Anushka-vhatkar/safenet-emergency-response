import express from 'express';
import { all, get, run, exec } from './db.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  publicUser,
  authMiddleware,
  requireAuth,
  requireRole,
  requireVerifiedCoordinator,
  rateLimit,
} from './auth.js';
import { truthguardReport, riskAnalysis, matchResources, shortageConflict, communityImpact, runFollowUps } from './agents.js';
import { getEnvironment } from './live.js';
import { askAssistant, llmConfig } from './assistant.js';
import { CITIES, RESOURCE_TYPES, PROVIDER_ROLES } from '../shared/cities.js';

export const api = express.Router();

const nowIso = () => new Date().toISOString();
const S = (v, max = 2000) => (v == null ? '' : String(v).trim().slice(0, max));
const N = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const parseJson = (v, fb) => {
  try {
    return v ? JSON.parse(v) : fb;
  } catch {
    return fb;
  }
};
const VALID_ROLES = ['citizen', 'volunteer', 'ngo', 'hospital', 'shelter', 'coordinator'];
const SEVERITIES = ['low', 'moderate', 'high', 'critical'];
const URGENCIES = ['low', 'medium', 'high', 'critical'];
const REPORT_CATEGORIES = ['flood', 'fire', 'earthquake', 'heatwave', 'drought', 'medical', 'infrastructure', 'other'];
const ALERT_TYPES = ['flood', 'fire', 'earthquake', 'heatwave', 'drought', 'medical', 'other'];
const AVAIL_STATUS = ['available', 'limited', 'unavailable'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const bad = (res, code, message, extra = {}) => res.status(code).json({ error: message, message, ...extra });

function notify(userId, title, body, kind = 'info', link = null) {
  if (!userId) return;
  run('INSERT INTO notifications(user_id, title, body, kind, link, read, created_at) VALUES(?,?,?,?,?,0,?)', [userId, title, body, kind, link, nowIso()]);
}
function notifyCoordinators(title, body, kind = 'info', link = 'dashboard') {
  for (const c of all("SELECT id FROM users WHERE role = 'coordinator' AND verified = 1")) notify(c.id, title, body, kind, link);
}
function logEvent(entityType, entityId, actor, event, detail = null) {
  run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', [
    entityType, entityId, actor?.id ?? null, actor?.name || 'SAFENET agent', event, detail, nowIso(),
  ]);
}
function timelineFor(entityType, entityId) {
  return all('SELECT id, actor_id, actor_name, event, detail, created_at FROM timeline WHERE entity_type = ? AND entity_id = ? ORDER BY id ASC', [entityType, entityId]);
}

// ─────────────────────────── auth ───────────────────────────
api.get('/health', (_req, res) => {
  res.json({ ok: true, time: nowIso(), db: 'sqlite (sql.js)', llm_configured: !!llmConfig(), demo_mode: process.env.DEMO_MODE !== '0' });
});

const authLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 60 });

api.post('/auth/register', authLimiter, (req, res) => {
  const name = S(req.body?.name, 80);
  const email = S(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');
  const role = S(req.body?.role, 20) || 'citizen';
  if (!name || name.length < 2) return bad(res, 400, 'Enter your name.');
  if (!EMAIL_RE.test(email)) return bad(res, 400, 'Enter a valid email address.');
  if (password.length < 8) return bad(res, 400, 'Password must be at least 8 characters.');
  if (!VALID_ROLES.includes(role)) return bad(res, 400, 'Unknown role.');
  if (get('SELECT id FROM users WHERE email = ?', [email])) return bad(res, 409, 'An account with this email already exists.');
  if (role === 'coordinator' && req.body?.invite_code) {
    const expected = process.env.COORDINATOR_INVITE_CODE || '';
    if (!expected || S(req.body.invite_code, 128) !== expected) return bad(res, 403, 'Invalid coordinator invite code.');
  }
  const orgName = S(req.body?.org_name, 120) || null;
  const phone = S(req.body?.phone, 30) || null;
  const region = S(req.body?.region, 80) || null;
  if (PROVIDER_ROLES.includes(role) && !orgName) return bad(res, 400, 'Organisation name is required for provider accounts.');

  let verified = 1;
  let verificationNote = null;
  let inviteOk = false;
  if (role === 'coordinator') {
    const invite = S(req.body?.invite_code, 128);
    const configured = process.env.COORDINATOR_INVITE_CODE || '';
    if (invite && configured && invite === configured) inviteOk = true;
    const anyCoordinator = get("SELECT id FROM users WHERE role = 'coordinator'") !== null;
    if (inviteOk) {
      verified = 1;
      verificationNote = 'Invite code';
    } else if (!anyCoordinator) {
      verified = 1;
      verificationNote = 'Founding coordinator (first coordinator on this workspace)';
    } else {
      verified = 0;
      verificationNote = 'Pending verification by an existing coordinator';
    }
  } else if (PROVIDER_ROLES.includes(role)) {
    verified = 0;
    verificationNote = 'Pending verification by a coordinator — availability management unlocks after verification.';
  }

  const { id } = run(
    'INSERT INTO users(name, email, password_hash, role, phone, org_name, region, verified, verification_note, simulated, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    [name, email, hashPassword(password), role, phone, orgName, region, verified, verificationNote, 0, nowIso()]
  );
  run('INSERT INTO profiles(user_id, language, updated_at) VALUES(?,?,?)', [id, 'en', nowIso()]);
  const user = publicUser(get('SELECT * FROM users WHERE id = ?', [id]));
  res.status(201).json({ token: signToken(user), user });
});

api.post('/auth/login', authLimiter, (req, res) => {
  const email = S(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');
  const u = get('SELECT * FROM users WHERE email = ?', [email]);
  if (!u || !verifyPassword(password, u.password_hash)) return bad(res, 401, 'Incorrect email or password.');
  res.json({ token: signToken(u), user: publicUser(u) });
});

api.use(authMiddleware);

api.get('/me', requireAuth, (req, res) => {
  const profile = get('SELECT * FROM profiles WHERE user_id = ?', [req.user.id]) || {};
  const unread = get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0', [req.user.id]).n;
  res.json({ user: req.user, profile, unread });
});

api.put('/me/profile', requireAuth, (req, res) => {
  const b = req.body || {};
  const existing = get('SELECT * FROM profiles WHERE user_id = ?', [req.user.id]) || {};
  const lang = ['en', 'hi', 'ta', 'bn'].includes(b.language) ? b.language : existing.language || 'en';
  run(
    `INSERT INTO profiles(user_id, language, health_notes, accessibility_needs, blood_group, emergency_contact_name, emergency_contact_phone, updated_at)
     VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET language=excluded.language, health_notes=excluded.health_notes, accessibility_needs=excluded.accessibility_needs,
       blood_group=excluded.blood_group, emergency_contact_name=excluded.emergency_contact_name, emergency_contact_phone=excluded.emergency_contact_phone, updated_at=excluded.updated_at`,
    [
      req.user.id, lang,
      S(b.health_notes ?? existing.health_notes, 500) || null,
      S(b.accessibility_needs ?? existing.accessibility_needs, 300) || null,
      S(b.blood_group ?? existing.blood_group, 8) || null,
      S(b.emergency_contact_name ?? existing.emergency_contact_name, 80) || null,
      S(b.emergency_contact_phone ?? existing.emergency_contact_phone, 30) || null,
      nowIso(),
    ]
  );
  // Optional account fields (region / phone / coordinates)
  const fields = [];
  const params = [];
  for (const k of ['region', 'phone', 'address']) {
    if (b[k] !== undefined) {
      fields.push(`${k} = ?`);
      params.push(S(b[k], k === 'address' ? 200 : 80) || null);
    }
  }
  if (b.lat !== undefined && b.lng !== undefined) {
    const lat = N(b.lat), lng = N(b.lng);
    if (lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      fields.push('lat = ?', 'lng = ?');
      params.push(lat, lng);
    }
  }
  if (fields.length) {
    params.push(req.user.id);
    run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  }
  const user = publicUser(get('SELECT * FROM users WHERE id = ?', [req.user.id]));
  const profile = get('SELECT * FROM profiles WHERE user_id = ?', [req.user.id]);
  res.json({ user, profile });
});

// ─────────────────────────── alerts ───────────────────────────
api.get('/alerts', (req, res) => {
  const includeInactive = req.query.include_inactive === '1' && req.user?.role === 'coordinator';
  const region = S(req.query.region, 80);
  let sql = 'SELECT a.*, u.name AS verified_by_name FROM alerts a LEFT JOIN users u ON u.id = a.verified_by WHERE a.verified = 1';
  const params = [];
  if (!includeInactive) sql += ' AND a.active = 1';
  if (region && region !== 'all') {
    sql += ' AND a.region = ?';
    params.push(region);
  }
  sql += ' ORDER BY a.created_at DESC LIMIT 100';
  const rows = all(sql, params);
  res.json({ alerts: rows.map((a) => ({ ...a, verified: !!a.verified, active: !!a.active, simulated: !!a.simulated })), scope: region || 'all' });
});

function createAlert(actor, body) {
  const title = S(body.title, 140);
  const type = S(body.type, 24);
  const severity = S(body.severity, 16);
  const region = S(body.region, 80);
  if (title.length < 4) return { error: 'Alert title is required.' };
  if (!ALERT_TYPES.includes(type)) return { error: 'Alert type is invalid.' };
  if (!SEVERITIES.includes(severity)) return { error: 'Alert severity is invalid.' };
  if (!region) return { error: 'Alert region is required.' };
  const { id } = run(
    `INSERT INTO alerts(title, type, severity, region, description, guidance, source, source_url, verified, verified_by, report_id, simulated, issued_at, expires_at, active, created_at)
     VALUES(?,?,?,?,?,?,?,?,1,?,?,0,?,?,1,?)`,
    [
      title, type, severity, region, S(body.description, 1500) || null, S(body.guidance, 1500) || null,
      S(body.source, 120) || `Published by coordinator ${actor.name}`, S(body.source_url, 300) || null,
      actor.id, N(body.report_id), nowIso(), S(body.expires_at, 40) || null, nowIso(),
    ]
  );
  return { id, title, severity, region, type };
}

api.post('/alerts', requireVerifiedCoordinator, (req, res) => {
  const result = createAlert(req.user, req.body || {});
  if (result.error) return bad(res, 400, result.error);
  logEvent('alert', result.id, req.user, 'alert_published', `${result.severity} ${result.type} alert for ${result.region}`);
  if (req.body?.report_id) {
    const rep = get('SELECT * FROM reports WHERE id = ?', [N(req.body.report_id)]);
    if (rep && rep.status !== 'verified') {
      run("UPDATE reports SET status = 'verified', verified_by = ?, verification_note = ?, verified_at = ? WHERE id = ?", [req.user.id, 'Verified and published as alert', nowIso(), rep.id]);
      logEvent('report', rep.id, req.user, 'report_verified', `Verified and published as alert #${result.id}`);
      notify(rep.user_id, 'Your report was verified', `Report #${rep.id} "${rep.title}" was verified by a coordinator and published as an alert.`, 'success', 'community');
    } else if (rep) {
      run('UPDATE alerts SET report_id = ? WHERE id = ?', [rep.id, result.id]);
    }
  }
  for (const u of all('SELECT id FROM users WHERE region = ? AND id != ?', [result.region, req.user.id])) {
    notify(u.id, `New ${result.severity} alert: ${result.title}`, `${result.region} — open SAFENET for guidance.`, 'alert', 'home');
  }
  const alert = get('SELECT a.*, u.name AS verified_by_name FROM alerts a LEFT JOIN users u ON u.id = a.verified_by WHERE a.id = ?', [result.id]);
  res.status(201).json({ alert: { ...alert, verified: true, active: true, simulated: false } });
});

api.post('/alerts/:id/close', requireVerifiedCoordinator, (req, res) => {
  const id = N(req.params.id);
  const alert = get('SELECT * FROM alerts WHERE id = ?', [id]);
  if (!alert) return bad(res, 404, 'Alert not found.');
  run('UPDATE alerts SET active = 0 WHERE id = ?', [id]);
  logEvent('alert', id, req.user, 'alert_closed', S(req.body?.note, 300) || 'Closed by coordinator');
  res.json({ ok: true });
});

api.delete('/alerts/:id', requireVerifiedCoordinator, (req, res) => {
  const id = N(req.params.id);
  const alert = get('SELECT * FROM alerts WHERE id = ?', [id]);
  if (!alert) return bad(res, 404, 'Alert not found.');
  if (!alert.simulated) return bad(res, 409, 'Real alerts cannot be deleted — close them instead to keep the audit trail.');
  run('DELETE FROM alerts WHERE id = ?', [id]);
  res.json({ ok: true });
});

// ─────────────────────────── live environment ───────────────────────────
api.get('/environment', requireAuth, async (req, res) => {
  const data = await getEnvironment({ region: S(req.query.region, 80), lat: N(req.query.lat), lng: N(req.query.lng) });
  res.json(data);
});

// ─────────────────────────── reports + TruthGuard ───────────────────────────
function enrichReport(r, viewer) {
  if (!r) return null;
  const reporter = get('SELECT name, role, simulated FROM users WHERE id = ?', [r.user_id]);
  return {
    ...r,
    simulated: !!r.simulated,
    truthguard: {
      score: r.truthguard_score,
      verdict: r.truthguard_verdict,
      reasons: parseJson(r.truthguard_reasons, []),
    },
    reporter_name: reporter?.name || 'Unknown',
    reporter_role: reporter?.role || null,
    reporter_simulated: !!reporter?.simulated,
    timeline: timelineFor('report', r.id),
    linked_requests: all('SELECT id, type, title, status FROM requests WHERE report_id = ?', [r.id]),
  };
}

api.post('/reports', requireAuth, (req, res) => {
  const b = req.body || {};
  const clientId = S(b.client_id, 80) || null;
  if (clientId) {
    const dup = get('SELECT id FROM reports WHERE client_id = ? AND user_id = ?', [clientId, req.user.id]);
    if (dup) return res.json({ report: enrichReport(get('SELECT * FROM reports WHERE id = ?', [dup.id]), req.user), duplicate: true });
  }
  const title = S(b.title, 140);
  const category = S(b.category, 24);
  const description = S(b.description, 2000);
  const region = S(b.region, 80);
  if (title.length < 4) return bad(res, 400, 'Give the incident a short title (at least 4 characters).');
  if (!REPORT_CATEGORIES.includes(category)) return bad(res, 400, 'Choose a valid incident category.');
  if (description.length < 10) return bad(res, 400, 'Describe what happened (at least 10 characters).');
  if (!region) return bad(res, 400, 'Select the region of the incident.');
  const lat = N(b.lat), lng = N(b.lng);
  const people = Math.max(1, Math.min(100000, Math.round(N(b.people_affected) || 1)));
  const input = { title, category, description, region, address: S(b.address, 200), lat, lng };
  const tg = truthguardReport(input, req.user.id);
  const { id } = run(
    `INSERT INTO reports(user_id, client_id, title, category, description, region, address, lat, lng, people_affected, severity_hint, alert_id, status,
       truthguard_score, truthguard_verdict, truthguard_reasons, simulated, created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'submitted',?,?,?,0,?)`,
    [
      req.user.id, clientId, title, category, description, region, input.address || null,
      lat != null && Math.abs(lat) <= 90 ? lat : null, lng != null && Math.abs(lng) <= 180 ? lng : null,
      people, S(b.severity_hint, 16) || null, N(b.alert_id),
      tg.score, tg.verdict, JSON.stringify(tg.reasons), nowIso(),
    ]
  );
  logEvent('report', id, req.user, 'report_created', `${category} report in ${region}`);
  logEvent('report', id, { name: 'TruthGuard agent' }, 'truthguard_scored', `Score ${tg.score}/100 — ${tg.verdict.replace('_', ' ')}`);
  notifyCoordinators('New incident report needs verification', `Report #${id} "${title}" (${region}) — TruthGuard score ${tg.score}/100 (${tg.verdict.replace('_', ' ')}).`, 'action', 'dashboard');
  res.status(201).json({ report: enrichReport(get('SELECT * FROM reports WHERE id = ?', [id]), req.user), truthguard: tg });
});

api.get('/reports', requireAuth, (req, res) => {
  const status = S(req.query.status, 24);
  const region = S(req.query.region, 80);
  const category = S(req.query.category, 24);
  let sql = 'SELECT * FROM reports WHERE 1=1';
  const params = [];
  if (status && status !== 'all') { sql += ' AND status = ?'; params.push(status); }
  if (region && region !== 'all') { sql += ' AND region = ?'; params.push(region); }
  if (category && category !== 'all') { sql += ' AND category = ?'; params.push(category); }
  if (req.query.mine === '1') { sql += ' AND user_id = ?'; params.push(req.user.id); }
  sql += ' ORDER BY created_at DESC LIMIT 100';
  res.json({ reports: all(sql, params).map((r) => enrichReport(r, req.user)) });
});

api.get('/reports/:id', requireAuth, (req, res) => {
  const r = get('SELECT * FROM reports WHERE id = ?', [N(req.params.id)]);
  if (!r) return bad(res, 404, 'Report not found.');
  res.json({ report: enrichReport(r, req.user) });
});

api.post('/reports/:id/verify', requireVerifiedCoordinator, (req, res) => {
  const id = N(req.params.id);
  const r = get('SELECT * FROM reports WHERE id = ?', [id]);
  if (!r) return bad(res, 404, 'Report not found.');
  if (r.status !== 'submitted') return bad(res, 409, `Report is already ${r.status}.`);
  const decision = req.body?.decision;
  if (!['verified', 'rejected'].includes(decision)) return bad(res, 400, 'decision must be "verified" or "rejected".');
  const note = S(req.body?.note, 400) || null;
  run('UPDATE reports SET status = ?, verified_by = ?, verification_note = ?, verified_at = ? WHERE id = ?', [decision, req.user.id, note, nowIso(), id]);
  logEvent('report', id, req.user, decision === 'verified' ? 'report_verified' : 'report_rejected', note || `Marked ${decision} by coordinator`);
  notify(r.user_id, decision === 'verified' ? 'Your report was verified' : 'Your report needs more detail',
    decision === 'verified' ? `Report #${id} "${r.title}" was verified by coordinator ${req.user.name}.` : `Report #${id} "${r.title}" was not verified: ${note || 'see coordinator note.'}`,
    decision === 'verified' ? 'success' : 'warning', 'community');
  let alert = null;
  if (decision === 'verified' && req.body?.publish_alert) {
    const pa = req.body.publish_alert;
    const created = createAlert(req.user, { ...pa, type: pa.type || r.category, region: pa.region || r.region, report_id: id });
    if (created.error) return bad(res, 400, created.error);
    run('UPDATE alerts SET report_id = ? WHERE id = ?', [id, created.id]);
    logEvent('alert', created.id, req.user, 'alert_published', `Published from verified report #${id}`);
    for (const u of all('SELECT id FROM users WHERE region = ? AND id != ?', [created.region, req.user.id])) {
      notify(u.id, `New ${created.severity} alert: ${created.title}`, `${created.region} — open SAFENET for guidance.`, 'alert', 'home');
    }
    alert = get('SELECT * FROM alerts WHERE id = ?', [created.id]);
  }
  res.json({ report: enrichReport(get('SELECT * FROM reports WHERE id = ?', [id]), req.user), alert });
});

api.post('/reports/:id/recheck', requireRole('coordinator'), (req, res) => {
  const id = N(req.params.id);
  const r = get('SELECT * FROM reports WHERE id = ?', [id]);
  if (!r) return bad(res, 404, 'Report not found.');
  const tg = truthguardReport(r, r.user_id);
  run('UPDATE reports SET truthguard_score = ?, truthguard_verdict = ?, truthguard_reasons = ? WHERE id = ?', [tg.score, tg.verdict, JSON.stringify(tg.reasons), id]);
  logEvent('report', id, { name: 'TruthGuard agent' }, 'truthguard_rescored', `Score ${tg.score}/100 — ${tg.verdict}`);
  res.json({ report: enrichReport(get('SELECT * FROM reports WHERE id = ?', [id]), req.user) });
});

// ─────────────────────────── requests + matching ───────────────────────────
function proposedQty(type, people, unit) {
  const u = String(unit || '').toLowerCase();
  if (type === 'water') return /lit|लिटर|லிட்டர்|লিটার/.test(u) ? people * 4 : people;
  if (type === 'rescue') return 1;
  return people;
}

function insertAgentMatches(request) {
  const result = matchResources(request);
  const created = [];
  for (const s of result.suggestions) {
    const qty = Math.min(s.quantity_available, proposedQty(request.type, request.people_count, s.unit));
    const { id } = run(
      `INSERT INTO matches(request_id, kind, provider_id, availability_id, quantity, unit, eta, status, source, score, reasons, simulated, created_at)
       VALUES(?,?,?,?,?,?,?, 'suggested', 'agent', ?, ?, ?, ?)`,
      [
        request.id, 'provider', s.provider_id, s.availability_id, qty, s.unit || 'units',
        s.distance_km != null ? `~${s.distance_km} km away` : 'Same region', s.score, JSON.stringify(s.reasons),
        request.simulated ? 1 : 0, nowIso(),
      ]
    );
    created.push(id);
    notify(s.provider_id, `New ${request.type} request in ${request.region}`, `Resource-matching agent suggested your declared availability for request #${request.id}. Confirm or decline in your dashboard.`, 'action', 'dashboard');
  }
  if (created.length) {
    logEvent('request', request.id, { name: 'Resource matching agent' }, 'agent_matched', `${created.length} verified provider(s) suggested (match #${created.join(', #')})`);
  }
  return { ...result, created_match_ids: created };
}

function recomputeRequestStatus(requestId) {
  const rq = get('SELECT * FROM requests WHERE id = ?', [requestId]);
  if (!rq || ['resolved', 'cancelled'].includes(rq.status)) return rq;
  const ms = all('SELECT status FROM matches WHERE request_id = ?', [requestId]);
  let status = 'open';
  if (ms.some((m) => m.status === 'approved')) status = 'approved';
  else if (rq.status === 'fulfilled') status = 'fulfilled';
  else if (ms.some((m) => m.status === 'fulfilled')) status = 'fulfilled';
  else if (ms.some((m) => m.status === 'confirmed')) status = 'provider_confirmed';
  if (status !== rq.status) {
    run('UPDATE requests SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), requestId]);
  } else {
    run('UPDATE requests SET updated_at = ? WHERE id = ?', [nowIso(), requestId]);
  }
  return get('SELECT * FROM requests WHERE id = ?', [requestId]);
}

function enrichRequest(rq, viewer) {
  if (!rq) return null;
  const requester = get('SELECT id, name, phone, role, simulated FROM users WHERE id = ?', [rq.user_id]);
  const matches = all(
    `SELECT m.*, p.name AS provider_name, p.org_name AS provider_org, p.role AS provider_role, p.phone AS provider_phone,
            p.verified AS provider_verified, p.simulated AS provider_simulated,
            v.name AS volunteer_name, v.phone AS volunteer_phone, c.name AS approved_by_name
     FROM matches m
     LEFT JOIN users p ON p.id = m.provider_id
     LEFT JOIN users v ON v.id = m.user_id
     LEFT JOIN users c ON c.id = m.approved_by
     WHERE m.request_id = ? ORDER BY m.id`,
    [rq.id]
  );
  const viewerIsCoord = viewer?.role === 'coordinator' && viewer.verified;
  const viewerIsOwner = viewer?.id === rq.user_id;
  const viewerIsResponder = matches.some((m) => m.status !== 'declined' && ((m.provider_id && m.provider_id === viewer?.id) || (m.user_id && m.user_id === viewer?.id)));
  const contactVisible = !!(viewer && (viewerIsCoord || viewerIsOwner || viewerIsResponder));
  return {
    ...rq,
    simulated: !!rq.simulated,
    requester_name: requester?.name || 'Unknown',
    requester_simulated: !!requester?.simulated,
    requester_phone: contactVisible ? requester?.phone : null,
    address: contactVisible ? rq.address : null,
    contact_visible: contactVisible,
    matches: matches.map((m) => ({
      ...m,
      provider_phone: viewerIsCoord || (m.provider_id && m.provider_id === viewer?.id) ? m.provider_phone : null,
      volunteer_phone: viewerIsCoord || (m.user_id && m.user_id === viewer?.id) ? m.volunteer_phone : null,
      reasons: parseJson(m.reasons, []),
      simulated: !!m.simulated || !!m.provider_simulated,
    })),
    timeline: timelineFor('request', rq.id),
  };
}

api.post('/requests', requireAuth, (req, res) => {
  const b = req.body || {};
  const clientId = S(b.client_id, 80) || null;
  if (clientId) {
    const dup = get('SELECT id FROM requests WHERE client_id = ? AND user_id = ?', [clientId, req.user.id]);
    if (dup) return res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [dup.id]), req.user), duplicate: true, match_summary: { suggestions: [], gaps: [], excluded_unverified: 0 } });
  }
  const type = S(b.type, 24);
  const title = S(b.title, 140);
  const description = S(b.description, 1500);
  const urgency = URGENCIES.includes(S(b.urgency, 16)) ? S(b.urgency, 16) : 'high';
  const region = S(b.region, 80);
  if (!RESOURCE_TYPES.includes(type)) return bad(res, 400, 'Choose a valid request type.');
  if (title.length < 4) return bad(res, 400, 'Give your request a short title.');
  if (!region) return bad(res, 400, 'Select your region.');
  const people = Math.max(1, Math.min(100000, Math.round(N(b.people_count) || 1)));
  const lat = N(b.lat), lng = N(b.lng);
  const reportId = N(b.report_id);
  if (reportId && !get('SELECT id FROM reports WHERE id = ?', [reportId])) return bad(res, 400, 'Linked report does not exist.');
  const stamp = nowIso();
  const { id } = run(
    `INSERT INTO requests(user_id, client_id, report_id, type, title, description, urgency, people_count, region, address, lat, lng, items_needed, status, simulated, created_at, updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?, 'open', 0, ?, ?)`,
    [req.user.id, clientId, reportId, type, title, description || null, urgency, people, region, S(b.address, 200) || null,
      lat != null && Math.abs(lat) <= 90 ? lat : null, lng != null && Math.abs(lng) <= 180 ? lng : null, S(b.items_needed, 300) || null, stamp, stamp]
  );
  const request = get('SELECT * FROM requests WHERE id = ?', [id]);
  logEvent('request', id, req.user, 'request_created', `${type} request for ${people} people in ${region} (${urgency})`);
  notifyCoordinators('New help request', `Request #${id} "${title}" (${type}, ${region}, ${people} people). Resource-matching agent is finding verified providers.`, 'action', 'dashboard');
  const summary = insertAgentMatches(request);
  res.status(201).json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [id]), req.user), match_summary: { suggestions: summary.suggestions, gaps: summary.gaps, excluded_unverified: summary.excluded_unverified, note: summary.note, created_match_ids: summary.created_match_ids } });
});

api.get('/requests', requireAuth, (req, res) => {
  let sql = 'SELECT * FROM requests WHERE 1=1';
  const params = [];
  const status = S(req.query.status, 40);
  if (status && status !== 'all') {
    const arr = status.split(',').filter((s) => ['open', 'provider_confirmed', 'approved', 'fulfilled', 'resolved', 'cancelled'].includes(s));
    if (arr.length) { sql += ` AND status IN (${arr.map(() => '?').join(',')})`; params.push(...arr); }
  }
  const region = S(req.query.region, 80);
  if (region && region !== 'all') { sql += ' AND region = ?'; params.push(region); }
  const type = S(req.query.type, 24);
  if (type && type !== 'all') { sql += ' AND type = ?'; params.push(type); }
  if (req.query.mine === '1') { sql += ' AND user_id = ?'; params.push(req.user.id); }
  sql += ' ORDER BY created_at DESC LIMIT 100';
  res.json({ requests: all(sql, params).map((r) => enrichRequest(r, req.user)) });
});

api.get('/requests/:id', requireAuth, (req, res) => {
  const r = get('SELECT * FROM requests WHERE id = ?', [N(req.params.id)]);
  if (!r) return bad(res, 404, 'Request not found.');
  res.json({ request: enrichRequest(r, req.user), followups: all("SELECT * FROM followups WHERE request_id = ? AND status = 'open'", [r.id]) });
});

api.post('/requests/:id/rematch', requireVerifiedCoordinator, (req, res) => {
  const rq = get('SELECT * FROM requests WHERE id = ?', [N(req.params.id)]);
  if (!rq) return bad(res, 404, 'Request not found.');
  if (['resolved', 'cancelled'].includes(rq.status)) return bad(res, 409, `Request is already ${rq.status}.`);
  run("DELETE FROM matches WHERE request_id = ? AND status = 'suggested' AND source = 'agent'", [rq.id]);
  const summary = insertAgentMatches(rq);
  logEvent('request', rq.id, req.user, 'rematch_run', `${summary.suggestions.length} suggestion(s) regenerated by resource-matching agent`);
  recomputeRequestStatus(rq.id);
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user), match_summary: { suggestions: summary.suggestions, gaps: summary.gaps, excluded_unverified: summary.excluded_unverified, note: summary.note } });
});

api.post('/requests/:id/offers', requireAuth, (req, res) => {
  if (req.user.role !== 'volunteer') return bad(res, 403, 'Only volunteer accounts can offer volunteer help.');
  const rq = get('SELECT * FROM requests WHERE id = ?', [N(req.params.id)]);
  if (!rq) return bad(res, 404, 'Request not found.');
  if (['resolved', 'cancelled', 'fulfilled'].includes(rq.status)) return bad(res, 409, `Request is already ${rq.status}.`);
  const dup = get("SELECT id FROM matches WHERE request_id = ? AND user_id = ? AND status IN ('confirmed','approved')", [rq.id, req.user.id]);
  if (dup) return bad(res, 409, 'You have already offered help on this request.');
  const vol = get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]);
  if (!vol) return bad(res, 400, 'Register your volunteer skills and availability first.');
  const { id } = run(
    `INSERT INTO matches(request_id, kind, user_id, quantity, unit, note, eta, status, source, reasons, simulated, created_at, confirmed_at)
     VALUES(?, 'volunteer', ?, 1, 'volunteer', ?, ?, 'confirmed', 'volunteer', ?, 0, ?, ?)`,
    [rq.id, req.user.id, S(req.body?.note, 300) || `Skills: ${vol.skills || 'general assistance'}`, S(req.body?.eta, 80) || null, JSON.stringify([`Volunteer offer: ${vol.skills || 'general assistance'}`, `Travel radius ${vol.can_travel_km || 0} km`]), nowIso(), nowIso()]
  );
  logEvent('request', rq.id, req.user, 'volunteer_offered', `Volunteer ${req.user.name} offered help (match #${id})`);
  recomputeRequestStatus(rq.id);
  notify(rq.user_id, 'A volunteer offered help', `Volunteer ${req.user.name} offered help for request #${rq.id} "${rq.title}". A coordinator must approve before it is confirmed.`, 'info', 'sos');
  notifyCoordinators('Volunteer offer pending approval', `Volunteer ${req.user.name} offered help for request #${rq.id} "${rq.title}". Approve in the dashboard.`, 'action', 'dashboard');
  res.status(201).json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

api.post('/requests/:id/cancel', requireAuth, (req, res) => {
  const rq = get('SELECT * FROM requests WHERE id = ?', [N(req.params.id)]);
  if (!rq) return bad(res, 404, 'Request not found.');
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  if (rq.user_id !== req.user.id && !isCoord) return bad(res, 403, 'Only the requester or a verified coordinator can cancel this request.');
  if (['resolved', 'cancelled'].includes(rq.status)) return bad(res, 409, `Request is already ${rq.status}.`);
  run("UPDATE requests SET status = 'cancelled', updated_at = ? WHERE id = ?", [nowIso(), rq.id]);
  run("UPDATE matches SET status = 'declined', declined_reason = 'Request cancelled' WHERE request_id = ? AND status IN ('suggested','confirmed')", [rq.id]);
  logEvent('request', rq.id, req.user, 'cancelled', S(req.body?.reason, 300) || 'Cancelled');
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

// ─────────────────────────── match transitions ───────────────────────────
function loadMatch(req, res) {
  const m = get('SELECT * FROM matches WHERE id = ?', [N(req.params.id)]);
  if (!m) { bad(res, 404, 'Match not found.'); return null; }
  return { m, rq: get('SELECT * FROM requests WHERE id = ?', [m.request_id]) };
}

api.post('/matches/:id/confirm', requireAuth, (req, res) => {
  const ctx = loadMatch(req, res);
  if (!ctx) return;
  const { m, rq } = ctx;
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  const isProvider = m.provider_id && m.provider_id === req.user.id;
  if (!isProvider && !isCoord) return bad(res, 403, 'Only the matched provider or a verified coordinator can confirm this match.');
  if (m.kind !== 'provider') return bad(res, 409, 'Volunteer offers need no provider confirmation.');
  if (m.status !== 'suggested') return bad(res, 409, `Match is already ${m.status}.`);
  const provider = get('SELECT * FROM users WHERE id = ?', [m.provider_id]);
  if (!provider?.verified) return bad(res, 403, 'Provider account is not verified by a coordinator yet.');
  const avail = m.availability_id ? get('SELECT * FROM availability WHERE id = ?', [m.availability_id]) : null;
  if (!avail || avail.status === 'unavailable') {
    return bad(res, 409, 'Your declared availability changed — update availability, then ask the coordinator to re-match.', { code: 'availability_changed' });
  }
  if (['resolved', 'cancelled'].includes(rq.status)) return bad(res, 409, `Request is already ${rq.status}.`);
  const qty = N(req.body?.quantity);
  const quantity = qty != null && qty > 0 ? Math.min(qty, avail.quantity_available) : m.quantity;
  const eta = S(req.body?.eta, 80) || m.eta;
  const note = S(req.body?.note, 300) || m.note;
  run("UPDATE matches SET status = 'confirmed', confirmed_at = ?, quantity = ?, eta = ?, note = ? WHERE id = ?", [nowIso(), quantity, eta, note, m.id]);
  const label = provider.org_name || provider.name;
  logEvent('request', rq.id, req.user, 'provider_confirmed', `${label} confirmed ${quantity} ${m.unit || 'units'} for match #${m.id}${eta ? ` (ETA: ${eta})` : ''}`);
  recomputeRequestStatus(rq.id);
  notify(rq.user_id, 'Provider confirmed availability', `${label} confirmed ${quantity} ${m.unit || 'units'} for request #${rq.id} "${rq.title}". Waiting for coordinator approval — this is not a guarantee yet.`, 'info', 'sos');
  notifyCoordinators('Human approval needed', `${label} confirmed match #${m.id} for request #${rq.id} "${rq.title}". Approve or decline in the dashboard.`, 'action', 'dashboard');
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

api.post('/matches/:id/decline', requireAuth, (req, res) => {
  const ctx = loadMatch(req, res);
  if (!ctx) return;
  const { m, rq } = ctx;
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  const isProvider = (m.provider_id && m.provider_id === req.user.id) || (m.user_id && m.user_id === req.user.id);
  if (!isProvider && !isCoord) return bad(res, 403, 'Only the matched responder or a verified coordinator can decline.');
  if (!['suggested', 'confirmed'].includes(m.status)) return bad(res, 409, `Match is already ${m.status}.`);
  const reason = S(req.body?.reason, 300) || 'Not available';
  run("UPDATE matches SET status = 'declined', declined_reason = ? WHERE id = ?", [reason, m.id]);
  logEvent('request', rq.id, req.user, 'declined', `${req.user.name} declined match #${m.id}: ${reason}`);
  recomputeRequestStatus(rq.id);
  notifyCoordinators('Match declined', `${req.user.name} declined match #${m.id} for request #${rq.id} "${rq.title}": ${reason}. Consider re-matching.`, 'warning', 'dashboard');
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

api.post('/matches/:id/approve', requireVerifiedCoordinator, (req, res) => {
  const ctx = loadMatch(req, res);
  if (!ctx) return;
  const { m, rq } = ctx;
  if (m.status !== 'confirmed') return bad(res, 409, `Only a confirmed match can be approved (match is ${m.status}).`);
  if (['resolved', 'cancelled'].includes(rq.status)) return bad(res, 409, `Request is already ${rq.status}.`);
  run("UPDATE matches SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?", [req.user.id, nowIso(), m.id]);
  const responder = m.provider_id ? get('SELECT id, name, org_name FROM users WHERE id = ?', [m.provider_id]) : get('SELECT id, name FROM users WHERE id = ?', [m.user_id]);
  const responderName = responder?.org_name || responder?.name || 'Responder';
  const note = S(req.body?.note, 300);
  logEvent('request', rq.id, req.user, 'human_approved', `Coordinator ${req.user.name} approved match #${m.id} (${responderName}, ${m.quantity} ${m.unit || 'units'})${note ? ` — ${note}` : ''}`);
  recomputeRequestStatus(rq.id);
  notify(rq.user_id, 'Help approved by coordinator', `Coordinator ${req.user.name} approved ${responderName} to provide ${m.quantity} ${m.unit || 'units'} for request #${rq.id} "${rq.title}". Track delivery in SOS.`, 'success', 'sos');
  if (responder?.id) notify(responder.id, 'Approved — please deliver', `Match #${m.id} for request #${rq.id} "${rq.title}" was approved. Deliver and mark it fulfilled with a note.`, 'action', 'dashboard');
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

api.post('/matches/:id/fulfill', requireAuth, (req, res) => {
  const ctx = loadMatch(req, res);
  if (!ctx) return;
  const { m, rq } = ctx;
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  const isResponder = (m.provider_id && m.provider_id === req.user.id) || (m.user_id && m.user_id === req.user.id);
  if (!isResponder && !isCoord) return bad(res, 403, 'Only the assigned responder or a verified coordinator can mark this fulfilled.');
  if (m.status !== 'approved') return bad(res, 409, 'Only an approved match can be marked fulfilled.');
  const note = S(req.body?.note, 400);
  if (note.length < 4) return bad(res, 400, 'Add a short delivery note (what was delivered, to whom).');
  run("UPDATE matches SET status = 'fulfilled', fulfilled_at = ?, fulfillment_note = ? WHERE id = ?", [nowIso(), note, m.id]);
  logEvent('request', rq.id, req.user, 'fulfilled', `Match #${m.id} marked fulfilled: ${note}`);
  recomputeRequestStatus(rq.id);
  notify(rq.user_id, 'Help marked as delivered', `Request #${rq.id} "${rq.title}" was marked delivered. Please confirm you received it in SOS.`, 'info', 'sos');
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

api.post('/requests/:id/confirm-receipt', requireAuth, (req, res) => {
  const rq = get('SELECT * FROM requests WHERE id = ?', [N(req.params.id)]);
  if (!rq) return bad(res, 404, 'Request not found.');
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  if (rq.user_id !== req.user.id && !isCoord) return bad(res, 403, 'Only the requester or a verified coordinator can confirm receipt.');
  if (rq.status !== 'fulfilled') return bad(res, 409, `Request must be fulfilled first (currently ${rq.status}).`);
  run("UPDATE requests SET status = 'resolved', resolved_at = ?, updated_at = ? WHERE id = ?", [nowIso(), nowIso(), rq.id]);
  logEvent('request', rq.id, req.user, 'resolved', `Receipt confirmed by ${req.user.name} — request resolved`);
  notifyCoordinators('Request resolved', `Request #${rq.id} "${rq.title}" (${rq.region}) was confirmed received and is now resolved.`, 'success', 'dashboard');
  for (const m of all("SELECT DISTINCT provider_id, user_id FROM matches WHERE request_id = ? AND status = 'fulfilled'", [rq.id])) {
    notify(m.provider_id || m.user_id, 'Delivery confirmed by requester', `Request #${rq.id} "${rq.title}" is now resolved. Thank you!`, 'success', 'dashboard');
  }
  res.json({ request: enrichRequest(get('SELECT * FROM requests WHERE id = ?', [rq.id]), req.user) });
});

// ─────────────────────────── providers & availability ───────────────────────────
api.get('/providers', requireAuth, (req, res) => {
  const includeUnverified = req.query.all === '1' && req.user.role === 'coordinator';
  let sql = "SELECT * FROM users WHERE role IN ('ngo','hospital','shelter')";
  const params = [];
  if (!includeUnverified) sql += ' AND verified = 1';
  if (req.query.region) { sql += ' AND region = ?'; params.push(S(req.query.region, 80)); }
  sql += ' ORDER BY verified DESC, name ASC';
  const rows = all(sql, params).map((u) => ({
    ...publicUser(u),
    availability: all('SELECT * FROM availability WHERE provider_id = ? ORDER BY updated_at DESC', [u.id]).map((a) => ({ ...a, simulated: !!a.simulated })),
  }));
  res.json({ providers: rows });
});

api.get('/providers/pending', requireRole('coordinator'), (req, res) => {
  const rows = all("SELECT * FROM users WHERE verified = 0 AND role IN ('ngo','hospital','shelter','coordinator') ORDER BY created_at ASC").map(publicUser);
  res.json({ providers: rows });
});

api.post('/providers/:id/verify', requireVerifiedCoordinator, (req, res) => {
  const id = N(req.params.id);
  const target = get('SELECT * FROM users WHERE id = ?', [id]);
  if (!target) return bad(res, 404, 'Account not found.');
  if (!['ngo', 'hospital', 'shelter', 'coordinator'].includes(target.role)) return bad(res, 400, 'Only provider or coordinator accounts need verification.');
  if (target.id === req.user.id) return bad(res, 400, 'You cannot verify your own account.');
  const decision = req.body?.decision;
  if (!['verified', 'rejected'].includes(decision)) return bad(res, 400, 'decision must be "verified" or "rejected".');
  const note = S(req.body?.note, 300) || null;
  run('UPDATE users SET verified = ?, verification_note = ? WHERE id = ?', [decision === 'verified' ? 1 : 0, note || `${decision} by ${req.user.name}`, id]);
  notify(target.id, decision === 'verified' ? 'Account verified' : 'Verification declined', decision === 'verified' ? 'A coordinator verified your account. Provider tools are now available.' : `Your verification was declined: ${note || 'contact the coordinator cell.'}`, decision === 'verified' ? 'success' : 'warning', 'dashboard');
  res.json({ provider: publicUser(get('SELECT * FROM users WHERE id = ?', [id])) });
});

api.get('/availability', requireAuth, (req, res) => {
  let sql = `SELECT a.*, u.name AS provider_name, u.org_name, u.role AS provider_role, u.phone AS provider_phone, u.verified AS provider_verified
             FROM availability a JOIN users u ON u.id = a.provider_id WHERE u.verified = 1`;
  const params = [];
  if (req.query.mine === '1') { sql += ' AND a.provider_id = ?'; params.push(req.user.id); }
  if (req.query.region && req.query.region !== 'all') { sql += ' AND a.region = ?'; params.push(S(req.query.region, 80)); }
  if (req.query.type && req.query.type !== 'all') { sql += ' AND a.resource_type = ?'; params.push(S(req.query.type, 24)); }
  sql += ' ORDER BY a.updated_at DESC LIMIT 200';
  res.json({ availability: all(sql, params).map((a) => ({ ...a, simulated: !!a.simulated, contact_public: !!a.contact_public })) });
});

api.post('/availability', requireAuth, (req, res) => {
  const b = req.body || {};
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  const providerId = isCoord && b.provider_id ? N(b.provider_id) : req.user.id;
  const provider = get('SELECT * FROM users WHERE id = ?', [providerId]);
  if (!provider) return bad(res, 404, 'Provider account not found.');
  if (!PROVIDER_ROLES.includes(provider.role)) return bad(res, 403, 'Only NGO, hospital or shelter accounts can declare availability.');
  if (!provider.verified) return bad(res, 403, 'Provider verification is pending. Availability management unlocks after a coordinator verifies this account.');
  const resource_type = S(b.resource_type, 24);
  const item = S(b.item, 120);
  const status = AVAIL_STATUS.includes(S(b.status, 16)) ? S(b.status, 16) : 'available';
  const quantity = Math.max(0, N(b.quantity_available) ?? 0);
  const region = S(b.region, 80) || provider.region;
  if (!RESOURCE_TYPES.includes(resource_type)) return bad(res, 400, 'Choose a valid resource type.');
  if (item.length < 2) return bad(res, 400, 'Describe the item or service you can provide.');
  if (!region) return bad(res, 400, 'Region is required.');
  const lat = N(b.lat) ?? provider.lat, lng = N(b.lng) ?? provider.lng;
  const stamp = nowIso();
  const { id } = run(
    `INSERT INTO availability(provider_id, resource_type, item, quantity_available, unit, status, region, address, lat, lng, note, contact_public, simulated, created_at, updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`,
    [providerId, resource_type, item, quantity, S(b.unit, 24) || 'units', status, region, S(b.address, 200) || provider.address || null, lat, lng, S(b.note, 300) || null, b.contact_public ? 1 : 0, stamp, stamp]
  );
  res.status(201).json({ availability: { ...get('SELECT * FROM availability WHERE id = ?', [id]), simulated: false } });
});

api.put('/availability/:id', requireAuth, (req, res) => {
  const id = N(req.params.id);
  const a = get('SELECT * FROM availability WHERE id = ?', [id]);
  if (!a) return bad(res, 404, 'Availability entry not found.');
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  if (a.provider_id !== req.user.id && !isCoord) return bad(res, 403, 'Not allowed to edit this availability entry.');
  const b = req.body || {};
  const status = AVAIL_STATUS.includes(S(b.status, 16)) ? S(b.status, 16) : a.status;
  run(
    'UPDATE availability SET resource_type = ?, item = ?, quantity_available = ?, unit = ?, status = ?, region = ?, note = ?, updated_at = ? WHERE id = ?',
    [
      RESOURCE_TYPES.includes(S(b.resource_type, 24)) ? S(b.resource_type, 24) : a.resource_type,
      S(b.item, 120) || a.item,
      b.quantity_available !== undefined ? Math.max(0, N(b.quantity_available) ?? 0) : a.quantity_available,
      S(b.unit, 24) || a.unit,
      status, S(b.region, 80) || a.region, b.note !== undefined ? S(b.note, 300) || null : a.note, nowIso(), id,
    ]
  );
  res.json({ availability: { ...get('SELECT * FROM availability WHERE id = ?', [id]), simulated: !!a.simulated } });
});

api.delete('/availability/:id', requireAuth, (req, res) => {
  const id = N(req.params.id);
  const a = get('SELECT * FROM availability WHERE id = ?', [id]);
  if (!a) return bad(res, 404, 'Availability entry not found.');
  const isCoord = req.user.role === 'coordinator' && req.user.verified;
  if (a.provider_id !== req.user.id && !isCoord) return bad(res, 403, 'Not allowed to delete this availability entry.');
  run('DELETE FROM availability WHERE id = ?', [id]);
  res.json({ ok: true });
});

// ─────────────────────────── inventories ───────────────────────────
api.get('/inventory', requireAuth, (req, res) => {
  const scope = req.query.scope === 'community' ? 'community' : 'personal';
  let sql = 'SELECT i.*, u.name AS owner_name, u.org_name AS owner_org, u.simulated AS owner_simulated FROM inventory i JOIN users u ON u.id = i.owner_id WHERE i.scope = ?';
  const params = [scope];
  if (scope === 'personal' || req.query.mine === '1') { sql += ' AND i.owner_id = ?'; params.push(req.user.id); }
  if (req.query.region && req.query.region !== 'all') { sql += ' AND (i.region = ? OR i.region IS NULL)'; params.push(S(req.query.region, 80)); }
  sql += ' ORDER BY i.updated_at DESC LIMIT 200';
  res.json({ scope, items: all(sql, params).map((i) => ({ ...i, simulated: !!i.simulated || !!i.owner_simulated })) });
});

api.post('/inventory', requireAuth, (req, res) => {
  const b = req.body || {};
  const scope = b.scope === 'community' ? 'community' : 'personal';
  const item = S(b.item, 120);
  const quantity = N(b.quantity);
  if (item.length < 2) return bad(res, 400, 'Item name is required.');
  if (quantity == null || quantity < 0) return bad(res, 400, 'Enter a quantity of 0 or more.');
  const stamp = nowIso();
  const { id } = run(
    'INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,0,?,?)',
    [req.user.id, scope, item, S(b.category, 40) || null, quantity, S(b.unit, 24) || 'units', S(b.notes, 200) || null, S(b.region, 80) || req.user.region || null, stamp, stamp]
  );
  res.status(201).json({ item: get('SELECT * FROM inventory WHERE id = ?', [id]) });
});

api.put('/inventory/:id', requireAuth, (req, res) => {
  const id = N(req.params.id);
  const row = get('SELECT * FROM inventory WHERE id = ?', [id]);
  if (!row) return bad(res, 404, 'Inventory item not found.');
  if (row.owner_id !== req.user.id) return bad(res, 403, 'You can only edit your own inventory entries.');
  const b = req.body || {};
  const q = b.quantity !== undefined ? N(b.quantity) : row.quantity;
  if (q == null || q < 0) return bad(res, 400, 'Enter a quantity of 0 or more.');
  run('UPDATE inventory SET item = ?, category = ?, quantity = ?, unit = ?, notes = ?, updated_at = ? WHERE id = ?', [
    S(b.item, 120) || row.item, b.category !== undefined ? S(b.category, 40) || null : row.category, q,
    S(b.unit, 24) || row.unit, b.notes !== undefined ? S(b.notes, 200) || null : row.notes, nowIso(), id,
  ]);
  res.json({ item: get('SELECT * FROM inventory WHERE id = ?', [id]) });
});

api.delete('/inventory/:id', requireAuth, (req, res) => {
  const id = N(req.params.id);
  const row = get('SELECT * FROM inventory WHERE id = ?', [id]);
  if (!row) return bad(res, 404, 'Inventory item not found.');
  if (row.owner_id !== req.user.id) return bad(res, 403, 'You can only remove your own inventory entries.');
  run('DELETE FROM inventory WHERE id = ?', [id]);
  res.json({ ok: true });
});

api.get('/inventory/summary', requireAuth, (req, res) => {
  const region = S(req.query.region, 80);
  let sql = "SELECT category, item, unit, SUM(quantity) AS quantity, COUNT(DISTINCT owner_id) AS contributors FROM inventory WHERE scope = 'community'";
  const params = [];
  if (region && region !== 'all') { sql += ' AND (region = ? OR region IS NULL)'; params.push(region); }
  sql += ' GROUP BY category, item, unit ORDER BY quantity DESC LIMIT 100';
  res.json({ summary: all(sql, params) });
});

// ─────────────────────────── volunteers ───────────────────────────
api.get('/volunteers', requireAuth, (req, res) => {
  let sql = 'SELECT v.*, u.name, u.phone, u.simulated AS user_simulated FROM volunteers v JOIN users u ON u.id = v.user_id WHERE 1=1';
  const params = [];
  if (req.query.region && req.query.region !== 'all') { sql += ' AND v.region = ?'; params.push(S(req.query.region, 80)); }
  if (req.query.skill) { sql += ' AND v.skills LIKE ?'; params.push(`%${S(req.query.skill, 40)}%`); }
  sql += ' ORDER BY v.updated_at DESC LIMIT 100';
  res.json({ volunteers: all(sql, params).map((v) => ({ ...v, simulated: !!v.simulated || !!v.user_simulated })) });
});

api.get('/volunteers/me', requireAuth, (req, res) => {
  res.json({ volunteer: get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]) || null });
});

api.put('/volunteers/me', requireAuth, (req, res) => {
  if (req.user.role !== 'volunteer') return bad(res, 403, 'Only volunteer accounts can register volunteer availability.');
  const b = req.body || {};
  const skills = S(b.skills, 200);
  const region = S(b.region, 80) || req.user.region;
  if (skills.length < 2) return bad(res, 400, 'List your skills (e.g. first aid, driving, cooking).');
  if (!region) return bad(res, 400, 'Region is required.');
  const km = Math.max(0, Math.min(500, Math.round(N(b.can_travel_km) || 5)));
  run(
    `INSERT INTO volunteers(user_id, skills, region, availability, transport, can_travel_km, simulated, updated_at) VALUES(?,?,?,?,?,?,0,?)
     ON CONFLICT(user_id) DO UPDATE SET skills=excluded.skills, region=excluded.region, availability=excluded.availability, transport=excluded.transport, can_travel_km=excluded.can_travel_km, updated_at=excluded.updated_at`,
    [req.user.id, skills, region, S(b.availability, 120) || null, S(b.transport, 80) || null, km, nowIso()]
  );
  res.json({ volunteer: get('SELECT * FROM volunteers WHERE user_id = ?', [req.user.id]) });
});

api.delete('/volunteers/me', requireAuth, (req, res) => {
  run('DELETE FROM volunteers WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
});

// ─────────────────────────── community map ───────────────────────────
api.get('/map', requireAuth, (req, res) => {
  const region = S(req.query.region, 80);
  const filter = region && region !== 'all';
  const cityFallback = (row) => {
    if (row.lat != null && row.lng != null) return { lat: row.lat, lng: row.lng };
    const c = CITIES.find((x) => x.region === row.region);
    return c ? { lat: c.lat, lng: c.lng } : null;
  };
  const providers = all("SELECT id, name, org_name, role, region, lat, lng, address, simulated FROM users WHERE verified = 1 AND role IN ('ngo','hospital','shelter')" + (filter ? ' AND region = ?' : ''), filter ? [region] : [])
    .map((p) => ({ ...p, ...cityFallback(p), availability: all("SELECT resource_type, item, quantity_available, unit, status FROM availability WHERE provider_id = ? AND status != 'unavailable'", [p.id]) }))
    .filter((p) => p.lat != null && p.lng != null);
  const requests = all("SELECT id, type, title, urgency, people_count, region, lat, lng, status, simulated, created_at FROM requests WHERE status IN ('open','provider_confirmed','approved')" + (filter ? ' AND region = ?' : ''), filter ? [region] : [])
    .map((r) => ({ ...r, ...cityFallback(r) }))
    .filter((r) => r.lat != null && r.lng != null);
  const reports = all("SELECT id, title, category, region, lat, lng, status, simulated, created_at FROM reports WHERE status = 'verified' AND created_at >= ?" + (filter ? ' AND region = ?' : ''), filter ? [new Date(Date.now() - 7 * 864e5).toISOString(), region] : [new Date(Date.now() - 7 * 864e5).toISOString()])
    .map((r) => ({ ...r, ...cityFallback(r) }))
    .filter((r) => r.lat != null && r.lng != null);
  const alerts = all('SELECT id, title, type, severity, region, simulated, created_at FROM alerts WHERE active = 1 AND verified = 1' + (filter ? ' AND region = ?' : ''), filter ? [region] : [])
    .map((a) => ({ ...a, ...cityFallback(a) }))
    .filter((a) => a.lat != null && a.lng != null);
  res.json({ region: region || 'all', providers, requests, reports, alerts, note: 'Schematic map: verified providers, active requests, verified reports (7 days) and active alerts only. Simulated demo entries are labelled.' });
});

// ─────────────────────────── agents ───────────────────────────
api.get('/agents/risk', requireAuth, async (req, res) => {
  const region = S(req.query.region, 80) || req.user.region || 'Mumbai, Maharashtra';
  const env = await getEnvironment({ region });
  res.json(riskAnalysis(region, env));
});

api.get('/agents/impact', requireAuth, (req, res) => {
  res.json(communityImpact(S(req.query.region, 80) || null));
});

api.get('/agents/shortage', requireAuth, (req, res) => {
  res.json(shortageConflict(S(req.query.region, 80) || null));
});

api.post('/agents/followups/run', requireVerifiedCoordinator, (req, res) => {
  const created = runFollowUps();
  for (const f of created) {
    notifyCoordinators('Follow-up needed', f.message, f.priority === 'high' ? 'action' : 'info', 'dashboard');
  }
  logEvent('system', 0, { name: 'Follow-up agent' }, 'followups_run', `${created.length} new follow-up(s) created`);
  res.json({ created, created_count: created.length });
});

api.get('/followups', requireRole('coordinator'), (req, res) => {
  const status = req.query.status === 'done' ? 'done' : req.query.status === 'all' ? null : 'open';
  const rows = all(
    `SELECT f.*, r.title AS request_title, r.type AS request_type, r.region AS request_region, d.title AS report_title, d.region AS report_region
     FROM followups f LEFT JOIN requests r ON r.id = f.request_id LEFT JOIN reports d ON d.id = f.report_id
     ${status ? 'WHERE f.status = ?' : ''} ORDER BY f.created_at DESC LIMIT 100`,
    status ? [status] : []
  );
  res.json({ followups: rows });
});

api.post('/followups/:id/done', requireVerifiedCoordinator, (req, res) => {
  const id = N(req.params.id);
  const f = get('SELECT * FROM followups WHERE id = ?', [id]);
  if (!f) return bad(res, 404, 'Follow-up not found.');
  run("UPDATE followups SET status = 'done', done_by = ?, done_at = ? WHERE id = ?", [req.user.id, nowIso(), id]);
  res.json({ ok: true });
});

// ─────────────────────────── notifications ───────────────────────────
api.get('/notifications', requireAuth, (req, res) => {
  res.json({
    notifications: all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60', [req.user.id]).map((n) => ({ ...n, read: !!n.read })),
  });
});

api.post('/notifications/read-all', requireAuth, (req, res) => {
  run('UPDATE notifications SET read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
});

api.post('/notifications/:id/read', requireAuth, (req, res) => {
  run('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?', [N(req.params.id), req.user.id]);
  res.json({ ok: true });
});

// ─────────────────────────── AI assistant ───────────────────────────
const chatLimiter = rateLimit({ windowMs: 60 * 1000, max: 40 });
api.post('/assistant/chat', chatLimiter, async (req, res) => {
  const message = S(req.body?.message, 1000);
  if (!message) return bad(res, 400, 'Type a question for the assistant.');
  const language = S(req.body?.language, 8) || 'en';
  const region = S(req.body?.region, 80) || req.user?.region || null;
  const result = await askAssistant({ message, language, region });
  res.json(result);
});

// ─────────────────────────── demo workspace reset ───────────────────────────
api.post('/admin/demo/reset', requireVerifiedCoordinator, (req, res) => {
  exec(`
    DELETE FROM matches WHERE simulated = 1 OR request_id IN (SELECT id FROM requests WHERE simulated = 1);
    DELETE FROM followups WHERE request_id IN (SELECT id FROM requests WHERE simulated = 1) OR report_id IN (SELECT id FROM reports WHERE simulated = 1);
    DELETE FROM timeline WHERE (entity_type = 'request' AND entity_id IN (SELECT id FROM requests WHERE simulated = 1))
      OR (entity_type = 'report' AND entity_id IN (SELECT id FROM reports WHERE simulated = 1))
      OR (entity_type = 'alert' AND entity_id IN (SELECT id FROM alerts WHERE simulated = 1));
    DELETE FROM availability WHERE simulated = 1;
    DELETE FROM inventory WHERE simulated = 1;
    DELETE FROM volunteers WHERE simulated = 1;
    DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE simulated = 1);
    DELETE FROM requests WHERE simulated = 1;
    DELETE FROM reports WHERE simulated = 1;
    DELETE FROM alerts WHERE simulated = 1;
    DELETE FROM profiles WHERE user_id IN (SELECT id FROM users WHERE simulated = 1);
    DELETE FROM users WHERE simulated = 1;
  `);
  res.json({ ok: true, message: 'Simulated demo data removed. Real records were not touched.' });
});

api.use((req, res) => bad(res, 404, 'Endpoint not found.'));
