import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { request, setToken, getToken, clearCache, subscribe, syncQueue, getQueue } from './api.js';

const REGION_KEY = 'safenet.region';
const Ctx = createContext(null);
export function useApp() {
  return useContext(Ctx);
}

function readRegion() {
  try {
    return localStorage.getItem(REGION_KEY) || '';
  } catch {
    return '';
  }
}

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState({});
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  const [queue, setQueue] = useState(() => getQueue().length);
  const [region, setRegionState] = useState(readRegion);
  const [toasts, setToasts] = useState([]);
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);
  const regionRef = useRef(region);
  regionRef.current = region;

  const toast = useCallback((message, kind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 4200);
  }, []);

  const setRegion = useCallback((r) => {
    setRegionState(r);
    try {
      localStorage.setItem(REGION_KEY, r);
    } catch {
      /* ignore */
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    clearCache();
    setUser(null);
    setProfile({});
    setUnread(0);
    setQueue(0);
    try {
      window.location.hash = '#/login';
    } catch {
      /* ignore */
    }
  }, []);

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setReady(true);
      return null;
    }
    try {
      const d = await request('/me');
      setUser(d.user);
      setProfile(d.profile || {});
      setUnread(d.unread || 0);
      if (!regionRef.current && d.user?.region) setRegion(d.user.region);
      else if (!regionRef.current && !d.user?.region) setRegion('Mumbai, Maharashtra');
      return d;
    } catch (e) {
      if (e.status === 401 || e.status === 403) logout();
      else if (e.offline) {
        // offline: keep cached identity if present
        try {
          const raw = localStorage.getItem('safenet.cache./me');
          if (raw) {
            const d = JSON.parse(raw)?.data;
            if (d?.user) {
              setUser(d.user);
              setProfile(d.profile || {});
              setUnread(d.unread || 0);
            }
          }
        } catch {
          /* ignore */
        }
      }
      return null;
    } finally {
      setReady(true);
    }
  }, [logout, setRegion]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  // API events: offline queue, automatic sync, auth expiry, data mutations.
  useEffect(() => {
    const unsub = subscribe((ev) => {
      if (ev.type === 'queued') {
        setQueue(ev.count);
        toast('Saved offline — it will sync automatically when you are back online.', 'warning');
      } else if (ev.type === 'synced') {
        setQueue(ev.pending);
        if (ev.synced > 0) {
          toast(`Synced ${ev.synced} offline change${ev.synced > 1 ? 's' : ''} to SAFENET.`, 'success');
          bump();
          loadMe();
        }
        if (ev.failed > 0) toast(`${ev.failed} queued change${ev.failed > 1 ? 's' : ''} could not be accepted by the server.`, 'error');
      } else if (ev.type === 'unauthorized') {
        logout();
        toast('Your session expired. Please sign in again.', 'error');
      }
    });
    return unsub;
  }, [toast, bump, loadMe, logout]);

  // Connectivity listener + periodic queue replay while online.
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      setQueue(getQueue().length);
      syncQueue();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const iv = setInterval(() => {
      if (getQueue().length && navigator.onLine !== false && getToken()) syncQueue();
    }, 15000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(iv);
    };
  }, []);

  // Light polling for new notifications while signed in and online.
  useEffect(() => {
    if (!user || !online) return undefined;
    const iv = setInterval(async () => {
      try {
        const d = await request('/me');
        setUnread(d.unread || 0);
        setProfile((p) => ({ ...p, ...(d.profile || {}) }));
      } catch {
        /* ignore polling errors */
      }
    }, 45000);
    return () => clearInterval(iv);
  }, [user, online]);

  const login = useCallback(async (email, password) => {
    const d = await request('/auth/login', { method: 'POST', body: { email, password } });
    setToken(d.token);
    setUser(d.user);
    setUnread(0);
    const me = await loadMe();
    if (me?.user?.region) setRegion(me.user.region);
    return d;
  }, [loadMe, setRegion]);

  const register = useCallback(async (payload) => {
    const d = await request('/auth/register', { method: 'POST', body: payload });
    setToken(d.token);
    setUser(d.user);
    const me = await loadMe();
    if (me?.user?.region) setRegion(me.user.region);
    return d;
  }, [loadMe, setRegion]);

  const syncNow = useCallback(async () => syncQueue(), []);

  const value = useMemo(() => ({
    ready, user, setUser, profile, setProfile, unread, setUnread, online, queue,
    region, setRegion, toast, toasts, tick, bump, login, register, logout, loadMe, syncNow,
    isCoordinator: user?.role === 'coordinator',
    isVerifiedCoordinator: user?.role === 'coordinator' && !!user?.verified,
    isProvider: ['ngo', 'hospital', 'shelter'].includes(user?.role),
    isVolunteer: user?.role === 'volunteer',
  }), [ready, user, profile, unread, online, queue, region, setRegion, toast, toasts, tick, bump, login, register, logout, loadMe, syncNow]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
