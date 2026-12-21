// End-to-end API workflow test for SAFENET:
// Report → TruthGuard → Verification → Alert → Help Request → Resource matching →
// Provider confirmation → Human approval → Fulfilment → Receipt → Resolution,
// plus role-based access checks. Runs against an in-memory database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/index.js';

let server;
let base;

test.before(async () => {
  process.env.DEMO_MODE = '0';
  const app = await createApp({ dbFile: ':memory:', seed: false });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});
test.after(() => { server?.close(); });

async function call(method, path, token, body) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, body: json };
}

const REGION = 'Mumbai, Maharashtra';

test('SAFENET full assistance workflow with roles and approvals', async () => {
  // health
  const health = await call('GET', '/health');
  assert.equal(health.status, 200);

  // register citizen
  const cit = await call('POST', '/auth/register', null, { name: 'Asha Citizen', email: 'asha@test.in', password: 'password123', role: 'citizen', region: REGION });
  assert.equal(cit.status, 201);
  const citizen = cit.body.token;

  // register NGO provider → unverified by default
  const ngo = await call('POST', '/auth/register', null, { name: 'Ravi NGO', email: 'ngo@test.in', password: 'password123', role: 'ngo', org_name: 'Helping Hands Trust', region: REGION, phone: '9000000001' });
  assert.equal(ngo.status, 201);
  assert.equal(ngo.body.user.verified, false);
  const ngotok = ngo.body.token;
  const ngoId = ngo.body.user.id;

  // register first coordinator → founding coordinator, auto-verified
  const co = await call('POST', '/auth/register', null, { name: 'Meera Coordinator', email: 'co@test.in', password: 'password123', role: 'coordinator', region: REGION, phone: '9000000002' });
  assert.equal(co.status, 201);
  assert.equal(co.body.user.verified, true);
  const coord = co.body.token;

  // second coordinator is unverified until verified by an existing coordinator (no self-verification)
  const co2 = await call('POST', '/auth/register', null, { name: 'Second Coord', email: 'co2@test.in', password: 'password123', role: 'coordinator', region: REGION });
  assert.equal(co2.body.user.verified, false);
  const selfVerify = await call('POST', `/providers/${co2.body.user.id}/verify`, co2.body.token, { decision: 'verified' });
  assert.equal(selfVerify.status, 403);
  const verifyCo2 = await call('POST', `/providers/${co2.body.user.id}/verify`, coord, { decision: 'verified', note: 'ID checked' });
  assert.equal(verifyCo2.status, 200);

  // unverified provider cannot declare availability
  const availEarly = await call('POST', '/availability', ngotok, { resource_type: 'food', item: 'Food packets', quantity_available: 200, unit: 'packets', status: 'available', region: REGION });
  assert.equal(availEarly.status, 403);

  // coordinator verifies NGO
  const pending = await call('GET', '/providers/pending', coord);
  assert.equal(pending.status, 200);
  assert.ok(pending.body.providers.some((p) => p.id === ngoId));
  const verifyNgo = await call('POST', `/providers/${ngoId}/verify`, coord, { decision: 'verified', note: 'Registration papers checked' });
  assert.equal(verifyNgo.status, 200);
  assert.equal(verifyNgo.body.provider.verified, true);

  // verified NGO declares stock
  const avail = await call('POST', '/availability', ngotok, { resource_type: 'food', item: 'Food packets', quantity_available: 200, unit: 'packets', status: 'available', region: REGION, note: 'Ready for pickup' });
  assert.equal(avail.status, 201);
  assert.equal(avail.body.availability.simulated, false);

  // citizen files incident report → TruthGuard scores it, status submitted
  const rep = await call('POST', '/reports', citizen, { title: 'Flooding in Kurla low-lying lanes', category: 'flood', description: 'Water entered homes near the pipeline road after overnight rain. Around 40 families need food and drinking water.', region: REGION, address: 'Pipeline Road, Kurla', people_affected: 40 });
  assert.equal(rep.status, 201);
  assert.equal(rep.body.report.status, 'submitted');
  assert.equal(typeof rep.body.truthguard.score, 'number');
  const reportId = rep.body.report.id;

  // citizen cannot verify report (role-based access)
  const badVerify = await call('POST', `/reports/${reportId}/verify`, citizen, { decision: 'verified' });
  assert.equal(badVerify.status, 403);

  // coordinator verifies report and publishes a verified alert from it
  const ver = await call('POST', `/reports/${reportId}/verify`, coord, { decision: 'verified', note: 'Confirmed with local control room', publish_alert: { title: `Flood alert — ${REGION}`, severity: 'high', type: 'flood', description: 'Flooding reported in low-lying lanes.', guidance: 'Move to higher ground; avoid waterlogged roads.' } });
  assert.equal(ver.status, 200);
  assert.equal(ver.body.report.status, 'verified');
  assert.ok(ver.body.alert && ver.body.alert.id);
  assert.ok(ver.body.alert.verified);

  const alerts = await call('GET', `/alerts?include_inactive=1&region=all`, citizen);
  assert.equal(alerts.status, 200);
  assert.ok(alerts.body.alerts.some((a) => a.id === ver.body.alert.id && a.verified));

  // citizen creates help request linked to report → resource-matching agent suggests the verified NGO
  const reqRes = await call('POST', '/requests', citizen, { type: 'food', title: 'Food for 40 families', description: 'Need food packets for families affected by flooding.', urgency: 'high', people_count: 40, region: REGION, report_id: reportId, items_needed: 'Food packets, drinking water' });
  assert.equal(reqRes.status, 201);
  const requestId = reqRes.body.request.id;
  const matches = reqRes.body.request.matches;
  const match = matches.find((m) => m.provider_id === ngoId && m.status === 'suggested');
  assert.ok(match, 'resource-matching agent should suggest the verified NGO with matching stock');
  assert.ok(match.score > 0);
  assert.equal(reqRes.body.request.contact_visible, true);

  // citizen cannot approve a match
  const badApprove = await call('POST', `/matches/${match.id}/approve`, citizen, {});
  assert.equal(badApprove.status, 403);
  // cannot approve before provider confirmation
  const earlyApprove = await call('POST', `/matches/${match.id}/approve`, coord, {});
  assert.equal(earlyApprove.status, 409);

  // provider confirms availability
  const conf = await call('POST', `/matches/${match.id}/confirm`, ngotok, { quantity: 150, eta: '3 hours', note: 'Pickup from our warehouse' });
  assert.equal(conf.status, 200);
  assert.equal(conf.body.request.status, 'provider_confirmed');
  assert.equal(conf.body.request.matches.find((m) => m.id === match.id).status, 'confirmed');
  assert.equal(conf.body.request.matches.find((m) => m.id === match.id).quantity, 150);

  // request is confirmed but NOT yet approved; citizen sees it publicly without approval
  const detail = await call('GET', `/requests/${requestId}`, citizen);
  assert.equal(detail.status, 200);
  const events = detail.body.request.timeline.map((t) => t.event);
  assert.ok(events.includes('request_created'));
  assert.ok(events.includes('provider_confirmed'));

  // coordinator human approval
  const approve = await call('POST', `/matches/${match.id}/approve`, coord, { note: 'Verified stock and route' });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.request.status, 'approved');
  assert.ok(approve.body.request.matches.find((m) => m.id === match.id).approved_by_name);

  // fulfilment requires a delivery note
  const noNote = await call('POST', `/matches/${match.id}/fulfill`, ngotok, { note: '' });
  assert.equal(noNote.status, 400);
  const ful = await call('POST', `/matches/${match.id}/fulfill`, ngotok, { note: '150 food packets delivered to community hall' });
  assert.equal(ful.status, 200);
  assert.equal(ful.body.request.status, 'fulfilled');

  // resolution: requester confirms receipt
  const resolve = await call('POST', `/requests/${requestId}/confirm-receipt`, citizen, {});
  assert.equal(resolve.status, 200);
  assert.equal(resolve.body.request.status, 'resolved');

  const final = await call('GET', `/requests/${requestId}`, coord);
  const evs = final.body.request.timeline.map((t) => t.event);
  for (const expected of ['request_created', 'agent_matched', 'provider_confirmed', 'human_approved', 'fulfilled', 'resolved']) {
    assert.ok(evs.includes(expected), `timeline should include ${expected}`);
  }

  // unread notifications were generated for the citizen (report verified, approval, delivery)
  const me = await call('GET', '/me', citizen);
  assert.equal(me.status, 200);
  assert.ok(me.body.unread > 0);

  // inventory: personal item add + list
  const inv = await call('POST', '/inventory', citizen, { scope: 'personal', item: 'Raincoat', category: 'gear', quantity: 2, unit: 'pieces' });
  assert.ok([200, 201].includes(inv.status));
  const invList = await call('GET', '/inventory', citizen);
  assert.equal(invList.status, 200);
});

test('volunteer offer needs human approval and access control holds', async () => {
  const vol = await call('POST', '/auth/register', null, { name: 'Vikram Volunteer', email: 'vol@test.in', password: 'password123', role: 'volunteer', region: REGION });
  assert.equal(vol.status, 201);
  const vtok = vol.body.token;
  const cit = await call('POST', '/auth/register', null, { name: 'Neha Citizen', email: 'neha@test.in', password: 'password123', role: 'citizen', region: REGION });
  const ctok = cit.body.token;
  const co = await call('POST', '/auth/login', null, { email: 'co@test.in', password: 'password123' });
  const coord = co.body.token;

  // volunteer registers skills/availability first
  const vprof = await call('PUT', '/volunteers/me', vtok, { skills: 'driving, carrying supplies', region: REGION, availability: 'Evenings and weekends', transport: 'Bike' });
  assert.equal(vprof.status, 200);

  const reqRes = await call('POST', '/requests', ctok, { type: 'supplies', title: 'Need blankets for 5 people', region: REGION, urgency: 'medium', people_count: 5 });
  assert.equal(reqRes.status, 201);
  const requestId = reqRes.body.request.id;

  // volunteer offers help
  const offer = await call('POST', `/requests/${requestId}/offers`, vtok, { note: 'Can carry blankets in my vehicle', eta: '1 hour' });
  assert.ok([200, 201].includes(offer.status));
  const vmatch = (offer.body.request?.matches || []).find((m) => m.kind === 'volunteer');
  assert.ok(vmatch, 'volunteer offer should appear as a match');
  assert.equal(vmatch.status, 'confirmed');

  // offer is confirmed by the volunteer but NOT yet approved by a coordinator
  const before = await call('GET', `/requests/${requestId}`, coord);
  assert.equal(before.body.request.status, 'provider_confirmed');
  assert.notEqual(before.body.request.status, 'approved');

  // citizen unrelated to the request cannot approve
  const otherCit = await call('POST', '/auth/register', null, { name: 'Other Citizen', email: 'other@test.in', password: 'password123', role: 'citizen', region: REGION });
  const bad = await call('POST', `/matches/${vmatch.id}/approve`, otherCit.body.token, {});
  assert.equal(bad.status, 403);

  // coordinator approves
  const appr = await call('POST', `/matches/${vmatch.id}/approve`, coord, { note: 'Local volunteer near site' });
  assert.equal(appr.status, 200);
  assert.equal(appr.body.request.status, 'approved');

  // volunteer fulfils with note
  const ful = await call('POST', `/matches/${vmatch.id}/fulfill`, vtok, { note: 'Delivered 6 blankets to family shelter' });
  assert.equal(ful.status, 200);
  assert.equal(ful.body.request.status, 'fulfilled');
  const done = await call('POST', `/requests/${requestId}/confirm-receipt`, ctok, {});
  assert.equal(done.body.request.status, 'resolved');
});

test('agents and assistant endpoints respond', async () => {
  const co = await call('POST', '/auth/login', null, { email: 'co@test.in', password: 'password123' });
  const coord = co.body.token;

  const impact = await call('GET', '/agents/impact', coord);
  assert.equal(impact.status, 200);
  assert.ok(impact.body.totals);
  assert.ok(impact.body.totals.requests >= 1);

  const shortage = await call('GET', `/agents/shortage?region=${encodeURIComponent(REGION)}`, coord);
  assert.equal(shortage.status, 200);
  assert.ok(Array.isArray(shortage.body.shortages));

  const run = await call('POST', '/agents/followups/run', coord, {});
  assert.equal(run.status, 200);
  assert.equal(typeof run.body.created_count, 'number');

  const followups = await call('GET', '/followups?status=open', coord);
  assert.equal(followups.status, 200);
  assert.ok(Array.isArray(followups.body.followups));

  const chat = await call('POST', '/assistant/chat', coord, { message: 'What should I do during a flood?', language: 'en' });
  assert.equal(chat.status, 200);
  assert.ok(chat.body.reply && chat.body.reply.length > 20);

  // risk analysis may run without live network: must respond with a score and disclaimer
  const risk = await call('GET', `/agents/risk?region=${encodeURIComponent(REGION)}`, coord);
  assert.equal(risk.status, 200);
  assert.equal(typeof risk.body.score, 'number');
  assert.ok(risk.body.disclaimer);
});
