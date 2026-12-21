// SQLite storage via sql.js (WASM) so the same code runs on any Node LTS and
// on Alpine with no native build step. The database is persisted to a file
// after every write.
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';

let db = null;
let dbFile = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL, phone TEXT, org_name TEXT, region TEXT, address TEXT,
  lat REAL, lng REAL, verified INTEGER NOT NULL DEFAULT 0, verification_note TEXT,
  simulated INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY, language TEXT DEFAULT 'en', health_notes TEXT,
  accessibility_needs TEXT, blood_group TEXT, emergency_contact_name TEXT,
  emergency_contact_phone TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, type TEXT NOT NULL,
  severity TEXT NOT NULL, region TEXT NOT NULL, description TEXT, guidance TEXT,
  source TEXT, source_url TEXT, verified INTEGER NOT NULL DEFAULT 1, verified_by INTEGER,
  report_id INTEGER, simulated INTEGER NOT NULL DEFAULT 0, issued_at TEXT, expires_at TEXT,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, client_id TEXT,
  title TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, region TEXT NOT NULL,
  address TEXT, lat REAL, lng REAL, people_affected INTEGER DEFAULT 1, severity_hint TEXT,
  alert_id INTEGER, status TEXT NOT NULL DEFAULT 'submitted',
  truthguard_score INTEGER, truthguard_verdict TEXT, truthguard_reasons TEXT,
  verified_by INTEGER, verification_note TEXT, verified_at TEXT,
  simulated INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_client ON reports(client_id);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, client_id TEXT,
  report_id INTEGER, type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
  urgency TEXT NOT NULL DEFAULT 'medium', people_count INTEGER NOT NULL DEFAULT 1,
  region TEXT NOT NULL, address TEXT, lat REAL, lng REAL, items_needed TEXT,
  status TEXT NOT NULL DEFAULT 'open', simulated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_client ON requests(client_id);
CREATE TABLE IF NOT EXISTS availability (
  id INTEGER PRIMARY KEY AUTOINCREMENT, provider_id INTEGER NOT NULL, resource_type TEXT NOT NULL,
  item TEXT NOT NULL, quantity_available REAL NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT 'units',
  status TEXT NOT NULL DEFAULT 'available', region TEXT NOT NULL, address TEXT, lat REAL, lng REAL,
  note TEXT, contact_public INTEGER NOT NULL DEFAULT 0, simulated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'provider', provider_id INTEGER, user_id INTEGER,
  availability_id INTEGER, quantity REAL, unit TEXT, note TEXT, eta TEXT,
  status TEXT NOT NULL DEFAULT 'suggested', source TEXT NOT NULL DEFAULT 'agent',
  score INTEGER, reasons TEXT, created_at TEXT NOT NULL, confirmed_at TEXT,
  approved_by INTEGER, approved_at TEXT, declined_reason TEXT, fulfilled_at TEXT,
  fulfillment_note TEXT, simulated INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL,
  scope TEXT NOT NULL DEFAULT 'personal', item TEXT NOT NULL, category TEXT,
  quantity REAL NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT 'units', notes TEXT,
  region TEXT, simulated INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS volunteers (
  user_id INTEGER PRIMARY KEY, skills TEXT, region TEXT, availability TEXT,
  transport TEXT, can_travel_km INTEGER DEFAULT 5, simulated INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, title TEXT NOT NULL,
  body TEXT, kind TEXT DEFAULT 'info', link TEXT, read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS timeline (
  id INTEGER PRIMARY KEY AUTOINCREMENT, entity_type TEXT NOT NULL, entity_id INTEGER NOT NULL,
  actor_id INTEGER, actor_name TEXT, event TEXT NOT NULL, detail TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER, report_id INTEGER,
  kind TEXT NOT NULL, message TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open', created_by TEXT NOT NULL DEFAULT 'agent',
  created_at TEXT NOT NULL, done_by INTEGER, done_at TEXT
);
CREATE TABLE IF NOT EXISTS live_cache (
  cache_key TEXT PRIMARY KEY, payload TEXT NOT NULL, fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_timeline_entity ON timeline(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
`;

function clean(params) {
  return (params || []).map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

export async function initDb(file = null) {
  const SQL = await initSqlJs();
  dbFile = file;
  let data = null;
  if (file && file !== ':memory:') {
    const dir = path.dirname(file);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(file)) data = new Uint8Array(fs.readFileSync(file));
  }
  db = data ? new SQL.Database(data) : new SQL.Database();
  db.exec(SCHEMA);
  if (file !== ':memory:') persist();
  return db;
}

export function persist() {
  if (!dbFile || dbFile === ':memory:' || !db) return;
  const bytes = Buffer.from(db.export());
  const tmp = `${dbFile}.tmp`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, dbFile);
}

export function all(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(clean(params));
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

export function get(sql, params = []) {
  return all(sql, params)[0] || null;
}

export function run(sql, params = []) {
  db.run(sql, clean(params));
  const row = get('SELECT last_insert_rowid() AS id');
  const changes = db.getRowsModified();
  persist();
  return { id: row ? Number(row.id) : null, changes };
}

export function exec(sql) {
  db.exec(sql);
  persist();
}

export function closeDb() {
  if (db) {
    persist();
    db.close();
    db = null;
  }
}

export function getSetting(key) {
  const row = get('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : null;
}

export function setSetting(key, value) {
  run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}
