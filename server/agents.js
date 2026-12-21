// SAFENET AI agents. Every agent is deterministic and explainable: it returns
// the signals and weights behind its output and never performs an irreversible
// action — coordinators give human approval before anything is promised.
import { all, get, run } from './db.js';
import { haversineKm } from '../shared/cities.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();
const nowIso = () => new Date().toISOString();

function tokenSet(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}
function similarity(a, b) {
  const A = tokenSet(a);
  const B = tokenSet(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter += 1;
  return inter / (A.size + B.size - inter);
}

const CATEGORY_HINTS = {
  flood: ['flood', 'water', 'rain', 'बाढ़', 'बाढ', 'पानी', 'வெள்ளம்', 'বন্যা', 'जल'],
  fire: ['fire', 'smoke', 'burn', 'आग', 'धुआं', 'தீ', 'புகை', 'আগুন', 'ধোঁয়া'],
  earthquake: ['earthquake', 'quake', 'tremor', 'shock', 'भूकंप', 'நிலநடுக்கம்', 'ভূমিকম্প'],
  heatwave: ['heat', 'hot', 'sunstroke', 'loo', 'गर्मी', 'लू', 'वெயில்', 'வெப்பம்', 'তাপ', 'গরম'],
  drought: ['drought', 'dry', 'scarcity', 'well', 'सूखा', 'वறட்சி', 'खরা', 'पानी की कमी'],
};

// ───────────────────────── TruthGuard ─────────────────────────
export function truthguardReport(input, userId) {
  const reasons = [];
  let score = 50;
  const add = (signal, weight, detail) => {
    score += weight;
    reasons.push({ signal, weight, detail });
  };

  const text = `${input.title || ''} ${input.description || ''}`;
  const desc = String(input.description || '').trim();

  const recent = all(
    'SELECT id, title, description, status FROM reports WHERE region = ? AND category = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 40',
    [input.region, input.category, hoursAgo(48)]
  );
  let duplicate = null;
  let verifiedNearby = 0;
  for (const r of recent) {
    const sim = similarity(desc, `${r.title} ${r.description}`);
    if (sim >= 0.55 && (!duplicate || sim > duplicate.sim)) duplicate = { ...r, sim };
    if (r.status === 'verified') verifiedNearby += 1;
  }
  if (duplicate) {
    add('duplicate_report', -22, `Similar report #${duplicate.id} already filed in the last 48h (${Math.round(duplicate.sim * 100)}% text overlap). Coordinator should merge instead of double-counting.`);
  }
  if (verifiedNearby > 0) {
    add('corroborated_by_verified_report', Math.min(12 + verifiedNearby * 3, 18), `${verifiedNearby} coordinator-verified report(s) of the same category in ${input.region} within 24h.`);
  }
  const alertMatch = get(
    'SELECT id, title FROM alerts WHERE region = ? AND verified = 1 AND active = 1 AND (type = ? OR type = ?) ORDER BY created_at DESC LIMIT 1',
    [input.region, input.category, 'other']
  );
  if (alertMatch && alertMatch.type) {
    add('matches_verified_alert', 20, `Active coordinator-verified alert #${alertMatch.id} covers this hazard in ${input.region}.`);
  }
  if (desc.length >= 80) add('detail_level', 10, 'Description includes enough detail for responders.');
  else if (desc.length < 25) add('low_detail', -12, 'Description is very short; add location, time and what help is needed.');
  if (input.address || (input.lat != null && input.lng != null)) add('location_provided', 5, 'Location details provided.');

  const hints = CATEGORY_HINTS[input.category];
  if (hints && !hints.some((k) => text.toLowerCase().includes(k))) {
    add('category_keyword_mismatch', -8, `Text does not mention typical "${input.category}" keywords; check the category.`);
  }

  if (userId) {
    const history = all("SELECT status FROM reports WHERE user_id = ? AND status IN ('verified','rejected')", [userId]);
    const ok = history.filter((h) => h.status === 'verified').length;
    const bad = history.filter((h) => h.status === 'rejected').length;
    if (ok) add('reporter_history', Math.min(ok * 4, 12), `${ok} earlier report(s) from this reporter were verified.`);
    if (bad) add('reporter_rejections', -Math.min(bad * 8, 24), `${bad} earlier report(s) from this reporter were rejected.`);
  }

  score = clamp(Math.round(score), 0, 100);
  const verdict = score >= 75 ? 'likely_genuine' : score >= 45 ? 'needs_review' : 'suspicious';
  return {
    score,
    verdict,
    reasons,
    requires_human_verification: true,
    disclaimer: 'TruthGuard is decision support only. A verified coordinator must confirm or reject this report.',
  };
}

// ───────────────────────── Risk analysis ─────────────────────────
export function riskAnalysis(region, env) {
  const factors = [];
  let score = 0;
  let evidenceWeight = 0;
  const add = (label, weight, source) => {
    score += weight;
    factors.push({ label, weight, source });
  };
  const missing = [];
  const w = env?.weather;
  const a = env?.aqi;
  if (env?.live && w) {
    evidenceWeight += 30;
    if (w.daily_max_temp_c >= 40) add('Forecast max temperature ≥ 40°C', 25, 'Open-Meteo');
    else if (w.daily_max_temp_c >= 37) add('Forecast max temperature ≥ 37°C', 15, 'Open-Meteo');
    if (w.daily_precip_mm >= 100) add('Forecast rainfall ≥ 100 mm', 22, 'Open-Meteo');
    else if (w.daily_precip_mm >= 50) add('Forecast rainfall ≥ 50 mm', 12, 'Open-Meteo');
    if (w.daily_gust_kmh >= 60) add('Forecast wind gusts ≥ 60 km/h', 8, 'Open-Meteo');
  } else {
    missing.push('weather');
  }
  if (env?.live && a && a.us_aqi != null) {
    evidenceWeight += 15;
    if (a.us_aqi >= 300) add('AQI ≥ 300 (hazardous)', 20, 'Open-Meteo air quality');
    else if (a.us_aqi >= 200) add('AQI ≥ 200 (very unhealthy)', 12, 'Open-Meteo air quality');
    else if (a.us_aqi >= 150) add('AQI ≥ 150 (unhealthy)', 8, 'Open-Meteo air quality');
  } else {
    missing.push('aqi');
  }

  const alerts = all('SELECT id, title, type, severity FROM alerts WHERE region = ? AND active = 1 AND verified = 1', [region]);
  evidenceWeight += alerts.length ? 30 : 10;
  const sevWeight = { critical: 25, high: 18, moderate: 10, low: 5 };
  const byType = {};
  for (const al of alerts) {
    const wt = sevWeight[al.severity] || 5;
    if (!byType[al.type] || wt > byType[al.type].weight) byType[al.type] = { weight: wt, alert: al };
  }
  Object.values(byType).forEach(({ weight, alert }) => {
    add(`${alert.severity[0].toUpperCase() + alert.severity.slice(1)} verified alert: ${alert.title}`, weight, `alert #${alert.id}`);
  });

  const verifiedReports = get("SELECT COUNT(*) AS n FROM reports WHERE region = ? AND status = 'verified' AND created_at >= ?", [region, hoursAgo(24)]).n;
  const unverifiedReports = get("SELECT COUNT(*) AS n FROM reports WHERE region = ? AND status = 'submitted' AND created_at >= ?", [region, hoursAgo(24)]).n;
  if (verifiedReports) add(`${verifiedReports} verified incident report(s) in 24h`, Math.min(verifiedReports * 5, 15), 'verified reports');
  if (unverifiedReports) add(`${unverifiedReports} unverified report(s) awaiting verification`, Math.min(unverifiedReports * 2, 6), 'unverified reports (low weight)');
  evidenceWeight += 20;

  score = clamp(score, 0, 100);
  const level = score >= 70 ? 'critical' : score >= 45 ? 'high' : score >= 22 ? 'moderate' : 'low';
  const confidence = evidenceWeight >= 85 && missing.length === 0 ? 'high' : missing.length === 0 ? 'medium' : 'low';

  const actions = [];
  const labels = factors.map((f) => f.label).join(' ').toLowerCase();
  if (/rain|flood/.test(labels)) actions.push('Pre-position shelters and check drainage in low-lying areas.');
  if (/temperature|heat/.test(labels)) actions.push('Open cooling spaces and push heat-safety guidance to vulnerable citizens.');
  if (/aqi|air quality/.test(labels)) actions.push('Advise masks and indoor activity; flag respiratory-risk citizens.');
  if (/wind|gust/.test(labels)) actions.push('Alert residents about loose structures and power lines.');
  if (alerts.length || verifiedReports) actions.push('Review verification queues and follow-ups from the agents dashboard.');
  if (!actions.length) actions.push('No elevated hazard signals. Keep monitoring and verify incoming reports.');

  return {
    region,
    level,
    score,
    confidence,
    factors,
    missing_inputs: missing,
    live_data: !!(env && env.live),
    recommended_actions: actions,
    disclaimer: 'Risk score is computed from live weather/AQI (Open-Meteo when reachable), verified alerts and reports. It is planning support, not an official warning.',
  };
}

// ───────────────────────── Resource matching ─────────────────────────
const TYPE_KEYWORDS = {
  food: ['food', 'ration', 'meal', 'grain', 'rice', 'kitchen', 'bread', 'milk', 'भोजन', 'खाना', 'राशन', 'உணவு', 'খাবার'],
  water: ['water', 'drinking', 'tanker', 'bottle', 'पानी', 'जल', 'தண்ணீர்', 'நீர்', 'জল'],
  shelter: ['shelter', 'camp', 'bed', 'tent', 'room', 'आश्रय', 'शिविर', 'தங்குமிடம்', 'मுகாம்', 'আশ্রয়'],
  medical: ['medical', 'medicine', 'first aid', 'doctor', 'oxygen', 'bed', 'ambulance', 'health', 'दवा', 'चिकित्सा', 'மருத்துவ', 'ওষুধ'],
  supplies: ['supplies', 'kit', 'blanket', 'tarpaulin', 'tent', 'hygiene', 'clothes', 'light', 'सामग्री', 'कंबल', 'पொருட்கள்', 'সামগ্রী'],
  rescue: ['rescue', 'boat', 'evacuation', 'team', 'बचाव', 'मल्लाह', 'மீட்பு', 'উদ্ধার'],
};

export function matchResources(request) {
  const rows = all(
    `SELECT a.*, u.name AS provider_name, u.org_name, u.role AS provider_role, u.verified AS provider_verified,
            u.phone AS provider_phone, u.simulated AS provider_simulated
     FROM availability a JOIN users u ON u.id = a.provider_id
     WHERE a.provider_id != ? AND a.status != 'unavailable' AND a.quantity_available > 0
       AND u.role IN ('ngo','hospital','shelter') AND u.verified = 1`,
    [request.user_id || 0]
  );
  const needText = `${request.title || ''} ${request.description || ''} ${request.items_needed || ''}`.toLowerCase();
  const suggestions = [];
  for (const row of rows) {
    let score = 0;
    const reasons = [];
    if (row.resource_type === request.type) {
      score += 40;
      reasons.push(`Declares ${request.type} availability`);
    } else if (TYPE_KEYWORDS[request.type]?.some((k) => `${row.item} ${row.note || ''}`.toLowerCase().includes(k))) {
      score += 22;
      reasons.push(`Item "${row.item}" matches a ${request.type} need`);
    } else {
      continue;
    }
    const people = Math.max(1, Number(request.people_count) || 1);
    let distance = null;
    if (row.region === request.region) {
      score += 30;
      reasons.push('Same region');
    } else if (row.lat != null && request.lat != null && row.lng != null && request.lng != null) {
      distance = Math.round(haversineKm({ lat: request.lat, lng: request.lng }, { lat: row.lat, lng: row.lng }));
      if (distance <= 200) {
        score += 15;
        reasons.push(`~${distance} km away`);
      } else continue;
    } else continue;
    if (row.status === 'available') {
      score += 10;
      reasons.push('Provider marked available');
    } else {
      score += 4;
      reasons.push('Provider marked limited capacity');
    }
    if (row.quantity_available >= people) {
      score += 15;
      reasons.push(`Quantity ${row.quantity_available} ${row.unit} covers ${people} people`);
    } else {
      score += 6;
      reasons.push(`Partial quantity ${row.quantity_available} ${row.unit} for ${people} people`);
    }
    if (request.items_needed && TYPE_KEYWORDS[request.type]?.some((k) => `${row.item} ${needText}`.toLowerCase().includes(k))) {
      score += 5;
    }
    suggestions.push({
      provider_id: row.provider_id,
      provider_name: row.provider_name,
      org_name: row.org_name,
      provider_role: row.provider_role,
      provider_verified: true,
      provider_phone: row.provider_phone,
      provider_simulated: !!row.provider_simulated || !!row.simulated,
      availability_id: row.id,
      resource_type: row.resource_type,
      item: row.item,
      quantity_available: row.quantity_available,
      unit: row.unit,
      status: row.status,
      region: row.region,
      distance_km: distance,
      score: clamp(score, 0, 100),
      reasons,
      disclaimer: 'Availability is provider-declared. The provider must confirm, and a coordinator must approve, before help is promised.',
    });
  }
  suggestions.sort((a, b) => b.score - a.score);
  const unverifiedCount = get(
    "SELECT COUNT(*) AS n FROM availability a JOIN users u ON u.id = a.provider_id WHERE u.verified = 0 AND a.region = ? AND a.resource_type = ? AND a.status != 'unavailable'",
    [request.region, request.type]
  ).n;
  return {
    suggestions: suggestions.slice(0, 6),
    gaps: suggestions.length ? [] : [`No verified provider has currently declared ${request.type} availability for ${request.region}.`],
    excluded_unverified: unverifiedCount,
    note: unverifiedCount ? `${unverifiedCount} unverified provider listing(s) were excluded until a coordinator verifies them.` : null,
  };
}

// ───────────────────────── Shortage & conflict detection ─────────────────────────
export function shortageConflict(region) {
  const activeRequests = all("SELECT * FROM requests WHERE status IN ('open','provider_confirmed','approved')" + (region ? ' AND region = ?' : ''), region ? [region] : []);
  const supply = all(
    `SELECT a.* FROM availability a JOIN users u ON u.id = a.provider_id
     WHERE u.verified = 1 AND u.role IN ('ngo','hospital','shelter') AND a.status != 'unavailable'` + (region ? ' AND a.region = ?' : ''),
    region ? [region] : []
  );
  const demandByType = {};
  for (const r of activeRequests) {
    const d = demandByType[r.type] || (demandByType[r.type] = { requests: 0, people: 0, oldest: r.created_at });
    d.requests += 1;
    d.people += Number(r.people_count) || 0;
    if (r.created_at < d.oldest) d.oldest = r.created_at;
  }
  const supplyByType = {};
  for (const s of supply) {
    const d = supplyByType[s.resource_type] || (supplyByType[s.resource_type] = { providers: new Set(), quantity: 0, units: new Set() });
    d.providers.add(s.provider_id);
    d.quantity += Number(s.quantity_available) || 0;
    d.units.add(s.unit);
  }
  const shortages = [];
  for (const [type, d] of Object.entries(demandByType)) {
    const s = supplyByType[type];
    if (!s) {
      shortages.push({ type, severity: 'high', demand_people: d.people, demand_requests: d.requests, supply_quantity: 0, detail: `No verified provider has declared ${type} availability${region ? ` in ${region}` : ''} while ${d.requests} request(s) for ${d.people} people are active.` });
    } else if (d.people > s.quantity) {
      const ratio = d.people / Math.max(s.quantity, 0.0001);
      shortages.push({
        type,
        severity: ratio > 2 ? 'high' : 'medium',
        demand_people: d.people,
        demand_requests: d.requests,
        supply_quantity: s.quantity,
        unit: [...s.units].join('/'),
        detail: `Demand for ${d.people} people exceeds declared ${type} availability of ${s.quantity} ${[...s.units].join('/')} from ${s.providers.size} verified provider(s). Units are compared as declared and not normalised.`,
      });
    }
  }
  const conflicts = [];
  const staleOpen = all(
    "SELECT r.id, r.title, r.type, r.region, r.created_at FROM requests r WHERE r.status = 'open' AND r.created_at <= ?" + (region ? ' AND r.region = ?' : '') +
      " AND NOT EXISTS (SELECT 1 FROM matches m WHERE m.request_id = r.id AND m.status = 'confirmed')",
    region ? [hoursAgo(12), region] : [hoursAgo(12)]
  );
  for (const r of staleOpen) {
    conflicts.push({ kind: 'no_provider_confirmation', severity: 'high', request_id: r.id, detail: `Request #${r.id} (${r.type}, ${r.region}) has been open for over 12h with no provider confirmation.` });
  }
  const pendingApproval = all(
    "SELECT m.id AS match_id, m.request_id, r.title FROM matches m JOIN requests r ON r.id = m.request_id WHERE m.status = 'confirmed' AND m.confirmed_at <= ?",
    [hoursAgo(4)]
  );
  for (const m of pendingApproval) {
    conflicts.push({ kind: 'awaiting_human_approval', severity: 'medium', request_id: m.request_id, match_id: m.match_id, detail: `Match #${m.match_id} for request #${m.request_id} has been confirmed by the provider but not approved by a coordinator for over 4h.` });
  }
  const overcommitted = all(
    `SELECT a.provider_id, a.resource_type, u.name AS provider_name,
            (SELECT COALESCE(SUM(quantity_available),0) FROM availability a2 WHERE a2.provider_id = a.provider_id AND a2.resource_type = a.resource_type AND a2.status != 'unavailable') AS declared,
            (SELECT COALESCE(SUM(m.quantity),0) FROM matches m JOIN requests r ON r.id = m.request_id WHERE m.provider_id = a.provider_id AND m.status IN ('confirmed','approved','fulfilled') AND r.type = a.resource_type) AS committed
     FROM availability a JOIN users u ON u.id = a.provider_id
     WHERE u.verified = 1 GROUP BY a.provider_id, a.resource_type
     HAVING committed > declared AND committed > 0` + (region ? ' AND a.region = ?' : ''),
    region ? [region] : []
  );
  for (const o of overcommitted) {
    conflicts.push({ kind: 'provider_overcommitted', severity: 'high', provider_id: o.provider_id, detail: `${o.provider_name} has committed ${o.committed} against ${o.declared} declared ${o.resource_type} units. Reconfirm capacity before new matches.` });
  }
  const staleReports = get("SELECT COUNT(*) AS n FROM reports WHERE status = 'submitted' AND created_at <= ?" + (region ? ' AND region = ?' : ''), region ? [hoursAgo(6), region] : [hoursAgo(6)]).n;
  if (staleReports > 0) {
    conflicts.push({ kind: 'unverified_reports', severity: 'medium', detail: `${staleReports} report(s) have waited more than 6h for coordinator verification.` });
  }
  return { generated_at: nowIso(), region: region || 'all', shortages, conflicts };
}

// ───────────────────────── Community impact analysis ─────────────────────────
export function communityImpact(region) {
  const reqs = all('SELECT * FROM requests' + (region ? ' WHERE region = ?' : ''), region ? [region] : []);
  const reports = all('SELECT * FROM reports' + (region ? ' WHERE region = ?' : ''), region ? [region] : []);
  const alerts = all('SELECT * FROM alerts WHERE active = 1 AND verified = 1' + (region ? ' AND region = ?' : ''), region ? [region] : []);
  const providers = get("SELECT COUNT(*) AS n FROM users WHERE role IN ('ngo','hospital','shelter') AND verified = 1" + (region ? ' AND region = ?' : ''), region ? [region] : []).n;
  const volunteers = get("SELECT COUNT(*) AS n FROM volunteers v JOIN users u ON u.id = v.user_id WHERE 1=1" + (region ? ' AND v.region = ?' : ''), region ? [region] : []).n;

  const byType = {};
  const byStatus = {};
  let peopleAffected = 0;
  let peopleServed = 0;
  for (const r of reqs) {
    const t = byType[r.type] || (byType[r.type] = { requests: 0, people: 0, resolved: 0 });
    t.requests += 1;
    t.people += Number(r.people_count) || 0;
    const s = byStatus[r.status] || (byStatus[r.status] = 0);
    byStatus[r.status] = s + 1;
    if (!['resolved', 'cancelled'].includes(r.status)) peopleAffected += Number(r.people_count) || 0;
    if (r.status === 'resolved') {
      t.resolved += 1;
      peopleServed += Number(r.people_count) || 0;
    }
  }
  const resolved = reqs.filter((r) => r.status === 'resolved');
  const durations = resolved.filter((r) => r.resolved_at).map((r) => (new Date(r.resolved_at) - new Date(r.created_at)) / 3600000);
  const avgResolutionH = durations.length ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10 : null;
  const decided = reqs.filter((r) => r.status !== 'cancelled');
  const fulfillmentRate = decided.length ? Math.round((resolved.length / decided.length) * 100) : 0;

  const vulnerableUsers = all(
    "SELECT p.user_id FROM profiles p JOIN requests r ON r.user_id = p.user_id WHERE (COALESCE(p.health_notes,'') != '' OR COALESCE(p.accessibility_needs,'') != '')" + (region ? ' AND r.region = ?' : ''),
    region ? [region] : []
  ).length;
  const largeGroups = reqs.filter((r) => (Number(r.people_count) || 0) >= 10).length;

  const verifiedReports = reports.filter((r) => r.status === 'verified').length;
  const pendingReports = reports.filter((r) => r.status === 'submitted').length;

  const insights = [];
  if (byStatus.open) insights.push(`${byStatus.open} help request(s) still need a provider confirmation.`);
  if (byStatus.provider_confirmed) insights.push(`${byStatus.provider_confirmed} request(s) are waiting on human approval.`);
  if (byStatus.approved) insights.push(`${byStatus.approved} approved request(s) are in delivery — track resolution.`);
  if (pendingReports) insights.push(`${pendingReports} incident report(s) await coordinator verification (TruthGuard already scored them).`);
  if (vulnerableUsers) insights.push(`${vulnerableUsers} active request(s) come from people with health or accessibility needs — prioritise them.`);
  if (largeGroups) insights.push(`${largeGroups} request(s) involve groups of 10+ people.`);
  if (avgResolutionH != null) insights.push(`Average request→resolution time is ${avgResolutionH}h across ${resolved.length} resolved request(s).`);
  if (!reqs.length) insights.push('No help requests recorded for this region yet.');
  const topType = Object.entries(byType).sort((a, b) => b[1].people - a[1].people)[0];
  if (topType) insights.push(`Largest need: ${topType[0]} (${topType[1].people} people across ${topType[1].requests} request(s)).`);

  return {
    region: region || 'all',
    generated_at: nowIso(),
    totals: {
      requests: reqs.length,
      people_affected: peopleAffected,
      people_served: peopleServed,
      resolved_requests: resolved.length,
      fulfillment_rate_pct: fulfillmentRate,
      avg_resolution_hours: avgResolutionH,
      reports: reports.length,
      verified_reports: verifiedReports,
      pending_reports: pendingReports,
      active_alerts: alerts.length,
      verified_providers: providers,
      volunteers,
      vulnerable_requests: vulnerableUsers,
    },
    by_type: byType,
    by_status: byStatus,
    insights,
  };
}

// ───────────────────────── Follow-up agent ─────────────────────────
export function runFollowUps() {
  const created = [];
  const push = (requestId, reportId, kind, message, priority) => {
    const existing = get(
      "SELECT id FROM followups WHERE status = 'open' AND kind = ? AND COALESCE(request_id,0) = ? AND COALESCE(report_id,0) = ?",
      [kind, requestId || 0, reportId || 0]
    );
    if (existing) return;
    const { id } = run(
      'INSERT INTO followups(request_id, report_id, kind, message, priority, status, created_by, created_at) VALUES(?,?,?,?,?,?,?,?)',
      [requestId, reportId, kind, message, priority, 'open', 'agent', nowIso()]
    );
    created.push({ id, request_id: requestId, report_id: reportId, kind, message, priority });
  };

  for (const r of all("SELECT id, title, region FROM reports WHERE status = 'submitted' AND created_at <= ?", [hoursAgo(6)])) {
    push(null, r.id, 'verify_report', `Report #${r.id} "${r.title}" (${r.region}) has waited over 6h for verification.`, 'medium');
  }
  for (const r of all("SELECT id, type, region FROM requests WHERE status = 'open' AND created_at <= ?", [hoursAgo(12)])) {
    push(r.id, null, 'no_provider_confirmed', `Request #${r.id} (${r.type}, ${r.region}) has no provider confirmation after 12h. Re-run matching or contact volunteers.`, 'high');
  }
  for (const m of all(
    "SELECT m.id AS match_id, m.request_id, r.region FROM matches m JOIN requests r ON r.id = m.request_id WHERE m.status = 'confirmed' AND m.confirmed_at <= ?",
    [hoursAgo(4)]
  )) {
    push(m.request_id, null, 'awaiting_approval', `Match #${m.match_id} for request #${m.request_id} awaits coordinator approval for over 4h.`, 'high');
  }
  for (const r of all("SELECT id, type, region FROM requests WHERE status = 'approved' AND updated_at <= ?", [hoursAgo(24)])) {
    push(r.id, null, 'fulfilment_overdue', `Approved request #${r.id} (${r.type}, ${r.region}) is not marked fulfilled after 24h. Check with the provider.`, 'high');
  }
  for (const r of all("SELECT id, type FROM requests WHERE status = 'fulfilled' AND updated_at <= ?", [hoursAgo(48)])) {
    push(r.id, null, 'resolution_pending', `Request #${r.id} was fulfilled 48h ago but not yet confirmed as resolved.`, 'low');
  }
  return created;
}
