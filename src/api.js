// SAFENET API client: auth token, offline response cache and auto-syncing
// mutation queue. GET responses are cached in localStorage; mutations that the
// caller marks `queue: true` are stored when the network is unreachable and
// replayed in order (with idempotency client_id) once back online.
const TOKEN_KEY = 'safenet.token';
const QUEUE_KEY = 'safenet.offline_queue';
const CACHE_PREFIX = 'safenet.cache.';

let token = null;
try {
  token = localStorage.getItem(TOKEN_KEY) || null;
} catch {
  token = null;
}

const subs = new Set();
export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
function emit(ev) {
  for (const fn of subs) {
    try {
      fn(ev);
    } catch {
      /* listener errors must not break requests */
    }
  }
}

export function setToken(t) {
  token = t || null;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage may be unavailable in private mode */
  }
}
export function getToken() {
  return token;
}
export function clearCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
function readQueue() {
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(q) ? q : [];
  } catch {
    return [];
  }
}
function writeQueue(q) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch {
    /* ignore */
  }
}
export function getQueue() {
  return readQueue();
}
function readCache(path) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + path);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.data ? v.data : null;
  } catch {
    return null;
  }
}
function writeCache(path, data) {
  try {
    const s = JSON.stringify({ at: Date.now(), data });
    if (s.length < 400000) localStorage.setItem(CACHE_PREFIX + path, s);
  } catch {
    /* quota exceeded: keep going without cache */
  }
}
const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export async function request(path, opts = {}) {
  const { method = 'GET', body, queue = false, timeoutMs = 20000 } = opts;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    clearTimeout(timer);
    // Network-level failure (offline, DNS, abort).
    if (method === 'GET') {
      const cached = readCache(path);
      if (cached && typeof cached === 'object' && !Array.isArray(cached)) return { ...cached, __offline: true };
      const e = new Error('You are offline and this page is not saved for offline use yet.');
      e.offline = true;
      throw e;
    }
    if (queue) {
      const q = readQueue();
      const item = { id: uid(), path, method, body, at: Date.now() };
      if (body && typeof body === 'object' && !Array.isArray(body)) {
        item.body = { ...body, client_id: body.client_id || item.id };
      }
      q.push(item);
      writeQueue(q);
      emit({ type: 'queued', count: q.length, item });
      return { __queued: true, queued: true };
    }
    const e = new Error('Network unavailable. Check your connection and try again.');
    e.offline = true;
    throw e;
  }
  clearTimeout(timer);

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && token) emit({ type: 'unauthorized' });
    const err = new Error(data?.message || data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  if (method === 'GET') writeCache(path, data);
  else emit({ type: 'mutation', path });
  return data;
}

let syncing = false;
export async function syncQueue() {
  const pendingNow = () => getQueue().length;
  if (syncing || !token) return { synced: 0, failed: 0, pending: pendingNow() };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: 0, failed: 0, pending: pendingNow() };
  const q = readQueue();
  if (!q.length) return { synced: 0, failed: 0, pending: 0 };
  syncing = true;
  let synced = 0;
  let failed = 0;
  const remaining = [];
  let authLost = false;
  for (let i = 0; i < q.length; i += 1) {
    const item = q[i];
    if (authLost) {
      remaining.push(item);
      continue;
    }
    try {
      const res = await fetch('/api' + item.path, {
        method: item.method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
        body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
      });
      if (res.ok) {
        synced += 1;
      } else if (res.status === 401) {
        authLost = true;
        remaining.push(item);
      } else if (res.status === 429 || res.status >= 500) {
        remaining.push(item); // retry later
      } else {
        failed += 1; // permanent validation/permission failure: discard
      }
    } catch {
      remaining.push(item); // network dropped again: keep for next try
    }
  }
  writeQueue(remaining);
  syncing = false;
  const result = { synced, failed, pending: remaining.length };
  emit({ type: 'synced', ...result });
  return result;
}
