// Clearly-labelled SIMULATED demo workspace. Every row created here carries
// simulated = 1 and is badged "SIMULATED" in the UI. Coordinators can wipe it
// from the dashboard (POST /api/admin/demo/reset).
import { run, get } from './db.js';
import { hashPassword } from './auth.js';
import { truthguardReport } from './agents.js';

const ago = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();
const DEMO_PASSWORD = 'Demo#1234';

export const DEMO_ACCOUNTS = [
  { email: 'coordinator@safenet.demo', label: 'Coordinator', role: 'coordinator' },
  { email: 'ngo@safenet.demo', label: 'NGO provider', role: 'ngo' },
  { email: 'hospital@safenet.demo', label: 'Hospital provider', role: 'hospital' },
  { email: 'shelter@safenet.demo', label: 'Shelter provider', role: 'shelter' },
  { email: 'citizen@safenet.demo', label: 'Citizen', role: 'citizen' },
  { email: 'volunteer@safenet.demo', label: 'Volunteer', role: 'volunteer' },
];

export function seedDemo() {
  if (get('SELECT COUNT(*) AS n FROM users').n > 0) return false;
  const pw = hashPassword(DEMO_PASSWORD);
  const addUser = (name, email, role, extra = {}) => {
    const { id } = run(
      'INSERT INTO users(name, email, password_hash, role, phone, org_name, region, address, lat, lng, verified, verification_note, simulated, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?)',
      [
        name, email, pw, role, extra.phone || null, extra.org_name || null, extra.region || 'Mumbai, Maharashtra',
        extra.address || null, extra.lat ?? null, extra.lng ?? null, extra.verified ?? 1,
        extra.note || 'Simulated demo account', ago(72),
      ]
    );
    run('INSERT INTO profiles(user_id, language, updated_at) VALUES(?,?,?)', [id, 'en', ago(72)]);
    return id;
  };

  const coordinator = addUser('Meera Iyer (demo)', 'coordinator@safenet.demo', 'coordinator', {
    phone: '+91-90000-00001', org_name: 'Demo District Coordination Cell', address: 'BMC Ward Office, Fort',
    lat: 18.9338, lng: 72.8359, note: 'Simulated demo coordinator',
  });
  const ngo = addUser('Aarti Seva Trust (demo)', 'ngo@safenet.demo', 'ngo', {
    phone: '+91-90000-00002', org_name: 'Aarti Seva Trust (demo NGO)', address: 'Dharavi Community Hall',
    lat: 19.0430, lng: 72.8544,
  });
  const hospital = addUser('Sion Community Hospital (demo)', 'hospital@safenet.demo', 'hospital', {
    phone: '+91-90000-00003', org_name: 'Sion Community Hospital (demo)', address: 'Sion East',
    lat: 19.0400, lng: 72.8650,
  });
  const shelter = addUser('Matunga Relief Camp (demo)', 'shelter@safenet.demo', 'shelter', {
    phone: '+91-90000-00004', org_name: 'Matunga Relief Camp (demo)', address: 'Matunga East School',
    lat: 19.0270, lng: 72.8560,
  });
  addUser('New Hope Foundation (demo, pending)', 'pending@safenet.demo', 'ngo', {
    phone: '+91-90000-00005', org_name: 'New Hope Foundation (demo)', address: 'Kurla West',
    lat: 19.0700, lng: 72.8800, verified: 0, note: 'Awaiting coordinator verification (simulated)',
  });
  const citizen = addUser('Rohan Patil (demo)', 'citizen@safenet.demo', 'citizen', {
    phone: '+91-90000-00006', region: 'Mumbai, Maharashtra', address: 'Sion Koliwada', lat: 19.0470, lng: 72.8720,
  });
  const volunteer = addUser('Priya Sharma (demo)', 'volunteer@safenet.demo', 'volunteer', {
    phone: '+91-90000-00007', region: 'Mumbai, Maharashtra', address: 'Matunga', lat: 19.0280, lng: 72.8550,
  });
  run('UPDATE profiles SET health_notes = ?, accessibility_needs = ?, blood_group = ?, emergency_contact_name = ?, emergency_contact_phone = ? WHERE user_id = ?', [
    'Requires insulin (simulated profile note)', 'Uses wheelchair — needs step-free shelter access (simulated)', 'B+', 'Anita Patil (demo)', '+91-90000-00008', citizen,
  ]);

  // Simulated alerts (marked simulated=1, badged SIMULATED in UI)
  const { id: alert1 } = run(
    `INSERT INTO alerts(title, type, severity, region, description, guidance, source, source_url, verified, verified_by, simulated, issued_at, active, created_at)
     VALUES(?,?,?,?,?,?,?,?,1,?,1,?,1,?)`,
    ['SIMULATED: Heavy rainfall — flood watch for Mumbai', 'flood', 'high', 'Mumbai, Maharashtra',
      'Demo sample: low-lying areas near Sion and Dharavi may see waterlogging over the next 24 hours.',
      'Move valuables above ground level, avoid underpasses, follow the Safety Centre flood guide.', 'Simulated demo data', null, coordinator, ago(5), ago(5)]
  );
  run(
    `INSERT INTO alerts(title, type, severity, region, description, guidance, source, verified, verified_by, simulated, issued_at, active, created_at)
     VALUES(?,?,?,?,?,?,?,1,?,1,?,1,?)`,
    ['SIMULATED: Heat advisory for Chennai', 'heatwave', 'moderate', 'Chennai, Tamil Nadu',
      'Demo sample: daytime temperatures near 38–40°C expected.', 'Drink water regularly, avoid outdoor work 12–4 pm, check on elderly neighbours.', 'Simulated demo data', coordinator, ago(9), ago(9)]
  );

  // Simulated provider availability (provider-declared in demo)
  const avail = (provider, type, item, qty, unit, status, region, address, lat, lng, note) =>
    run(
      `INSERT INTO availability(provider_id, resource_type, item, quantity_available, unit, status, region, address, lat, lng, note, contact_public, simulated, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,1,1,?,?)`,
      [provider, type, item, qty, unit, status, region, address, lat, lng, note, ago(6), ago(2)]
    ).id;
  const avWater = avail(ngo, 'water', 'Drinking water tanker', 500, 'litres', 'available', 'Mumbai, Maharashtra', 'Dharavi Community Hall', 19.0430, 72.8544, 'Simulated demo availability');
  const avFood = avail(ngo, 'food', 'Cooked meal kits', 200, 'meal packs', 'available', 'Mumbai, Maharashtra', 'Dharavi Community Hall', 19.0430, 72.8544, 'Simulated demo availability');
  avail(hospital, 'medical', 'Emergency beds with oxygen', 30, 'beds', 'limited', 'Mumbai, Maharashtra', 'Sion East', 19.0400, 72.8650, 'Simulated demo availability');
  avail(shelter, 'shelter', 'Relief camp beds', 40, 'beds', 'available', 'Mumbai, Maharashtra', 'Matunga East School', 19.0270, 72.8560, 'Simulated demo availability');
  avail(ngo, 'water', 'Water pouches', 200, 'litres', 'limited', 'Chennai, Tamil Nadu', 'Demo field office', 13.0827, 80.2707, 'Simulated demo availability');

  // Simulated community inventories
  run("INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)", [citizen, 'personal', 'Drinking water (ro tank)', 'water', 15, 'litres', 'SIMULATED demo inventory', 'Mumbai, Maharashtra', ago(30), ago(4)]);
  run("INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)", [citizen, 'personal', 'Rice and pulses', 'food', 5, 'kg', 'SIMULATED demo inventory', 'Mumbai, Maharashtra', ago(30), ago(4)]);
  run("INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)", [ngo, 'community', 'Blankets', 'supplies', 60, 'units', 'SIMULATED demo community stock', 'Mumbai, Maharashtra', ago(40), ago(3)]);
  run("INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)", [ngo, 'community', 'Tarpaulin sheets', 'supplies', 25, 'units', 'SIMULATED demo community stock', 'Mumbai, Maharashtra', ago(40), ago(3)]);
  run("INSERT INTO inventory(owner_id, scope, item, category, quantity, unit, notes, region, simulated, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)", [shelter, 'community', 'Sanitary and hygiene kits', 'supplies', 80, 'kits', 'SIMULATED demo community stock', 'Mumbai, Maharashtra', ago(40), ago(3)]);

  // Simulated volunteer
  run('INSERT INTO volunteers(user_id, skills, region, availability, transport, can_travel_km, simulated, updated_at) VALUES(?,?,?,?,?,?,1,?)', [
    volunteer, 'First aid, boat rescue, Hindi/Marathi translation', 'Mumbai, Maharashtra', 'Weekends and evenings', 'Bicycle', 12, ago(20),
  ]);

  // Simulated reports with TruthGuard scoring
  const addReport = (status, hoursAgo, fields) => {
    const tg = truthguardReport(fields, fields.user_id);
    const { id } = run(
      `INSERT INTO reports(user_id, title, category, description, region, address, lat, lng, people_affected, severity_hint, status, truthguard_score, truthguard_verdict, truthguard_reasons, verified_by, verification_note, verified_at, simulated, created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
      [fields.user_id, fields.title, fields.category, fields.description, fields.region, fields.address, fields.lat, fields.lng,
        fields.people_affected, fields.severity_hint, status, tg.score, tg.verdict, JSON.stringify(tg.reasons),
        status === 'verified' ? coordinator : null, status === 'verified' ? 'Simulated verification by demo coordinator' : null,
        status === 'verified' ? ago(hoursAgo - 1) : null, ago(hoursAgo)]
    );
    run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', ['report', id, citizen, 'Rohan Patil (demo)', 'report_created', `${fields.category} report in ${fields.region} (simulated)`, ago(hoursAgo)]);
    run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', ['report', id, null, 'TruthGuard agent', 'truthguard_scored', `Score ${tg.score}/100 — ${tg.verdict.replace('_', ' ')}`, ago(hoursAgo)]);
    if (status === 'verified') {
      run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', ['report', id, coordinator, 'Meera Iyer (demo)', 'report_verified', 'Simulated verification by demo coordinator', ago(hoursAgo - 1)]);
    }
    return id;
  };
  const repPending = addReport('submitted', 3, {
    user_id: citizen, title: 'SIMULATED: Ground floor waterlogged near Sion station', category: 'flood',
    description: 'Demo sample report: ground floor homes near Sion station road are waterlogged knee-deep after overnight rain. Around 15 people including elderly need drinking water and mats. (Simulated demo data for testing the verification workflow.)',
    region: 'Mumbai, Maharashtra', address: 'Sion Station Road', lat: 19.0430, lng: 72.8630, people_affected: 15, severity_hint: 'high',
  });
  const repVerified = addReport('verified', 22, {
    user_id: citizen, title: 'SIMULATED: Transformer fire in Dharavi lane', category: 'fire',
    description: 'Demo sample report: a transformer caught fire in the lane behind the community hall in Dharavi. Fire brigade was informed and the lane is cordoned off. (Simulated demo data.)',
    region: 'Mumbai, Maharashtra', address: 'Dharavi Lane 4', lat: 19.0425, lng: 72.8530, people_affected: 30, severity_hint: 'moderate',
  });
  run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', ['alert', alert1, coordinator, 'Meera Iyer (demo)', 'alert_published', 'high flood alert for Mumbai, Maharashtra (simulated)', ago(5)]);

  // Simulated requests with matches at different workflow stages
  const addRequest = (hoursAgo, fields) => {
    const created = ago(hoursAgo);
    return run(
      `INSERT INTO requests(user_id, report_id, type, title, description, urgency, people_count, region, address, lat, lng, items_needed, status, simulated, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      [fields.user_id, fields.report_id || null, fields.type, fields.title, fields.description, fields.urgency, fields.people_count,
        fields.region, fields.address, fields.lat, fields.lng, fields.items_needed || null, fields.status, created, created]
    ).id;
  };
  const reqConfirmed = addRequest(5, {
    user_id: citizen, report_id: repPending, type: 'water', title: 'SIMULATED: Drinking water for 25 people', urgency: 'high', people_count: 25,
    description: 'Demo sample: drinking water needed for 25 residents of a waterlogged lane near Sion station.', region: 'Mumbai, Maharashtra',
    address: 'Sion Station Road', lat: 19.0430, lng: 72.8630, items_needed: 'drinking water', status: 'provider_confirmed',
  });
  const reqOpen = addRequest(8, {
    user_id: citizen, type: 'medical', title: 'SIMULATED: Insulin and medicines needed', urgency: 'critical', people_count: 3,
    description: 'Demo sample: insulin and BP medicines needed for three senior citizens (one uses a wheelchair).', region: 'Mumbai, Maharashtra',
    address: 'Sion Koliwada', lat: 19.0470, lng: 72.8720, items_needed: 'insulin, BP tablets', status: 'open',
  });
  const reqResolved = addRequest(52, {
    user_id: citizen, type: 'food', title: 'SIMULATED: Meals for families in Dharavi', urgency: 'high', people_count: 40,
    description: 'Demo sample: cooked meals needed for 40 people staying at a community hall.', region: 'Mumbai, Maharashtra',
    address: 'Dharavi Community Hall', lat: 19.0430, lng: 72.8544, items_needed: 'cooked meal kits', status: 'resolved',
  });
  run('UPDATE requests SET resolved_at = ?, updated_at = ? WHERE id = ?', [ago(44), ago(44), reqResolved]);

  const tl = (rid, actor, actorName, event, detail, h) =>
    run('INSERT INTO timeline(entity_type, entity_id, actor_id, actor_name, event, detail, created_at) VALUES(?,?,?,?,?,?,?)', ['request', rid, actor, actorName, event, detail, ago(h)]);
  tl(reqConfirmed, citizen, 'Rohan Patil (demo)', 'request_created', 'water request for 25 people in Mumbai, Maharashtra (high) — simulated', 5);
  const { id: mConfirmed } = run(
    `INSERT INTO matches(request_id, kind, provider_id, availability_id, quantity, unit, eta, status, source, score, reasons, simulated, created_at, confirmed_at)
     VALUES(?,?,?,?,?,?,?, 'confirmed', 'agent', ?, ?, 1, ?, ?)`,
    [reqConfirmed, 'provider', ngo, avWater, 100, 'litres', 'Within 3 hours', 95, JSON.stringify(['Declares water availability', 'Same region', 'Provider marked available', 'Quantity 500 litres covers 25 people (simulated)']), ago(5), ago(1)]
  );
  tl(reqConfirmed, null, 'Resource matching agent', 'agent_matched', '1 verified provider(s) suggested (match #' + mConfirmed + ') — simulated', 5);
  tl(reqConfirmed, ngo, 'Aarti Seva Trust (demo)', 'provider_confirmed', `Aarti Seva Trust (demo NGO) confirmed 100 litres for match #${mConfirmed} (ETA: Within 3 hours) — simulated`, 1);

  tl(reqOpen, citizen, 'Rohan Patil (demo)', 'request_created', 'medical request for 3 people in Mumbai, Maharashtra (critical) — simulated', 8);
  const { id: mHosp } = run(
    `INSERT INTO matches(request_id, kind, provider_id, availability_id, quantity, unit, eta, status, source, score, reasons, simulated, created_at)
     VALUES(?,?,?,?,?,?,?, 'suggested', 'agent', ?, ?, 1, ?)`,
    [reqOpen, 'provider', hospital, 3, 3, 'beds', 'Same region', 88, JSON.stringify(['Declares medical availability', 'Same region', 'Provider marked limited capacity', 'Quantity 30 beds covers 3 people (simulated)']), ago(8)]
  );
  tl(reqOpen, null, 'Resource matching agent', 'agent_matched', `1 verified provider(s) suggested (match #${mHosp}) — simulated`, 8);

  tl(reqResolved, citizen, 'Rohan Patil (demo)', 'request_created', 'food request for 40 people in Mumbai, Maharashtra (high) — simulated', 52);
  const { id: mFood } = run(
    `INSERT INTO matches(request_id, kind, provider_id, availability_id, quantity, unit, eta, status, source, score, reasons, simulated, created_at, confirmed_at, approved_by, approved_at, fulfilled_at, fulfillment_note)
     VALUES(?,?,?,?,?,?,?, 'fulfilled', 'agent', ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    [reqResolved, 'provider', ngo, avFood, 40, 'meal packs', 'Within 8 hours', 96, JSON.stringify(['Declares food availability', 'Same region', 'Provider marked available', 'Quantity 200 meal packs covers 40 people (simulated)']), ago(52), ago(50), coordinator, ago(49), ago(46), 'SIMULATED: 40 meal kits delivered to Dharavi Community Hall.']
  );
  tl(reqResolved, null, 'Resource matching agent', 'agent_matched', `1 verified provider(s) suggested (match #${mFood}) — simulated`, 52);
  tl(reqResolved, ngo, 'Aarti Seva Trust (demo)', 'provider_confirmed', `Aarti Seva Trust (demo NGO) confirmed 40 meal packs for match #${mFood} — simulated`, 50);
  tl(reqResolved, coordinator, 'Meera Iyer (demo)', 'human_approved', `Coordinator Meera Iyer (demo) approved match #${mFood} (Aarti Seva Trust (demo NGO), 40 meal packs) — simulated`, 49);
  tl(reqResolved, ngo, 'Aarti Seva Trust (demo)', 'fulfilled', `Match #${mFood} marked fulfilled: SIMULATED delivery of 40 meal kits — simulated`, 46);
  tl(reqResolved, citizen, 'Rohan Patil (demo)', 'resolved', 'Receipt confirmed by Rohan Patil (demo) — request resolved (simulated)', 44);

  // Simulated notifications
  run('INSERT INTO notifications(user_id, title, body, kind, link, read, created_at) VALUES(?,?,?,?,?,0,?)', [coordinator, 'Human approval needed', 'Aarti Seva Trust (demo NGO) confirmed match #' + mConfirmed + ' for request #' + reqConfirmed + '. (SIMULATED demo data)', 'action', 'dashboard', ago(1)]);
  run('INSERT INTO notifications(user_id, title, body, kind, link, read, created_at) VALUES(?,?,?,?,?,0,?)', [citizen, 'Provider confirmed availability', 'Aarti Seva Trust (demo NGO) confirmed 100 litres for request #' + reqConfirmed + '. Waiting for coordinator approval. (SIMULATED)', 'info', 'sos', ago(1)]);

  return true;
}
