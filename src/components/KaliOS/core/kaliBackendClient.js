// Centralized Shared API Client for Kali Backend (Java Runner, Terminal WebSocket PTY & Remote DB)
// Never embeds permanent tokens or secrets in frontend code.
// Uses short-lived backend-issued session tokens (sessionStorage) and single-use WS tickets.

const BACKEND_URL_KEY = 'kali_backend_url_v1';
const SESSION_STORAGE_KEY = 'kali_backend_session_v1';

const subscribers = new Set();

export function subscribeBackendClient(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

function emitChange(type = 'session') {
  const event = {
    type,
    url: loadBackendUrl(),
    session: loadBackendSession(),
  };
  subscribers.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore
    }
  });
}

export function validateBackendUrl(raw = '') {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, url: '', reason: 'Backend URL is not configured.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, url: trimmed, reason: 'Backend URL must start with http:// or https://.' };
    }
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      parsed.protocol === 'http:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return {
        valid: false,
        url: trimmed,
        reason: 'HTTPS frontend requires an https:// (and wss://) backend URL to avoid mixed-content blocking.',
      };
    }
    return { valid: true, url: `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`, reason: '' };
  } catch {
    return { valid: false, url: trimmed, reason: 'Invalid URL format (expected e.g. http://127.0.0.1:8080).' };
  }
}

export function getDefaultBackendUrl() {
  const envUrl =
    process.env.REACT_APP_KALI_BACKEND_URL ||
    process.env.VITE_KALI_BACKEND_URL ||
    (process.env.REACT_APP_JAVA_API_URL
      ? process.env.REACT_APP_JAVA_API_URL.replace(/\/api\/java\/run\/?$/i, '')
      : '');

  if (envUrl && envUrl.trim()) {
    const checked = validateBackendUrl(envUrl);
    if (checked.valid) return checked.url;
  }

  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://127.0.0.1:8080';
  }
  return 'https://krishna-patil-rajput-portfolio.onrender.com';
}

export function loadBackendUrl() {
  try {
    const saved = localStorage.getItem(BACKEND_URL_KEY);
    if (saved) {
      const checked = validateBackendUrl(saved);
      if (checked.valid) return checked.url;
    }
  } catch {
    // ignore
  }
  return getDefaultBackendUrl();
}

export function saveBackendUrl(rawUrl) {
  const prevUrl = loadBackendUrl();
  const checked = validateBackendUrl(rawUrl);
  try {
    if (!checked.url) localStorage.removeItem(BACKEND_URL_KEY);
    else if (checked.valid) localStorage.setItem(BACKEND_URL_KEY, checked.url);
    if (checked.valid && checked.url !== prevUrl) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  emitChange('url');
  return checked;
}

export function resetBackendUrlToDefault() {
  try {
    localStorage.removeItem(BACKEND_URL_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  const defUrl = getDefaultBackendUrl();
  emitChange('url');
  return defUrl;
}

export function getSeparateJavaUrl() {
  const raw = process.env.REACT_APP_JAVA_RUNNER_URL || process.env.VITE_JAVA_RUNNER_URL || '';
  if (!raw.trim()) return '';
  const checked = validateBackendUrl(raw);
  return checked.valid ? checked.url : '';
}

export function loadBackendSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token) return null;
    if (parsed.expiresAt && Date.now() >= parsed.expiresAt) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    const activeUrl = loadBackendUrl();
    if (parsed.backendUrl && activeUrl && parsed.backendUrl !== activeUrl) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveBackendSession(session) {
  try {
    if (!session) sessionStorage.removeItem(SESSION_STORAGE_KEY);
    else sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
  emitChange('session');
}

export async function authorizedFetch(path, options = {}, overrideBaseUrl = '') {
  const baseUrl = (overrideBaseUrl || loadBackendUrl()).replace(/\/+$/, '');
  const validation = validateBackendUrl(baseUrl);
  if (!validation.valid) {
    throw new Error(validation.reason || 'Kali backend URL is not configured.');
  }

  const session = loadBackendSession();
  const headers = {
    ...(options.headers || {}),
  };
  if (session?.token && !headers.Authorization) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  return fetch(`${validation.url}${path}`, {
    ...options,
    headers,
  });
}

/**
 * Exchange backend username & password for a short-lived signed session token.
 * Credentials are verified solely on the backend and never embedded in frontend code.
 */
export async function loginBackendSession(username, password, overrideBaseUrl = '') {
  const baseUrl = (overrideBaseUrl || loadBackendUrl()).replace(/\/+$/, '');
  const validation = validateBackendUrl(baseUrl);
  if (!validation.valid) {
    return { ok: false, error: validation.reason };
  }

  try {
    const resp = await fetch(`${validation.url}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: String(username || '').trim(), password: String(password || '') }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        status: resp.status,
        error: data.error || `Authentication failed (HTTP ${resp.status})`,
      };
    }
    const sessionObj = {
      token: data.token,
      username: data.username || username,
      expiresAt: data.expiresAt || Date.now() + 60 * 60 * 1000,
      backendUrl: validation.url,
    };
    saveBackendSession(sessionObj);
    return { ok: true, session: sessionObj };
  } catch (err) {
    return {
      ok: false,
      error: `Cannot reach backend at ${validation.url}: ${err?.message || String(err)}`,
    };
  }
}

/**
 * Silently attempt to establish a backend session during Kali desktop greeter sign-in.
 * Returns { ok, reachable, ... } without faking success if the backend is stopped or rejects auth.
 */
export async function syncGreeterSession(username, password) {
  const baseUrl = loadBackendUrl();
  if (!baseUrl) {
    return { ok: false, reachable: false };
  }
  const res = await loginBackendSession(username, password, baseUrl);
  if (res.ok) {
    return { ok: true, reachable: true, session: res.session };
  }
  if (res.status === 401) {
    return { ok: false, reachable: true, status: 401, error: res.error };
  }
  return { ok: false, reachable: false, error: res.error };
}

export async function logoutBackendSession() {
  const session = loadBackendSession();
  const baseUrl = loadBackendUrl();
  if (session?.token && baseUrl) {
    try {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
    } catch {
      // ignore network error on logout
    }
  }
  saveBackendSession(null);
}

/**
 * Obtain a short-lived, single-use WebSocket ticket for opening a PTY terminal shell.
 */
export async function requestWsTicket(shellId = 'bash') {
  const baseUrl = loadBackendUrl();
  const validation = validateBackendUrl(baseUrl);
  if (!validation.valid) {
    return { ok: false, error: validation.reason };
  }
  const session = loadBackendSession();
  if (!session?.token) {
    return { ok: false, status: 401, error: 'Authentication required. Please sign in to the Kali backend first.' };
  }

  try {
    const resp = await fetch(`${validation.url}/api/auth/ws-ticket`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ shell: shellId }),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.status === 401) {
      saveBackendSession(null);
      return { ok: false, status: 401, error: data.error || 'Session expired or invalid. Please sign in again.' };
    }
    if (!resp.ok || !data.ok || !data.ticket) {
      return { ok: false, status: resp.status, error: data.error || `Failed to obtain WS ticket (HTTP ${resp.status})` };
    }
    const wsProtocol = validation.url.startsWith('https://') ? 'wss://' : 'ws://';
    const wsBase = validation.url.replace(/^https?:\/\//i, wsProtocol);
    return {
      ok: true,
      ticket: data.ticket,
      wsUrl: `${wsBase}/ws/terminal?ticket=${encodeURIComponent(data.ticket)}&shell=${encodeURIComponent(shellId)}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: `Cannot reach backend at ${validation.url}: ${err?.message || String(err)}`,
    };
  }
}

/**
 * Check GET /api/java/health for genuine backend availability, JDK status, auth state, and available shells.
 */
export async function checkBackendHealth(overrideUrl = '') {
  const baseUrl = (overrideUrl || loadBackendUrl()).replace(/\/+$/, '');
  const validation = validateBackendUrl(baseUrl);
  if (!validation.valid) {
    return {
      ok: false,
      reachability: 'unconfigured',
      backendUrl: baseUrl,
      error: validation.reason,
      authenticated: false,
      javaAvailable: false,
      javacAvailable: false,
      shells: [],
    };
  }

  try {
    const session = loadBackendSession();
    const resp = await fetch(`${validation.url}/api/java/health`, {
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        reachability: resp.status === 401 ? 'auth_required' : 'error',
        backendUrl: validation.url,
        authenticated: false,
        javaAvailable: false,
        javacAvailable: false,
        error: data.error || `Health check returned HTTP ${resp.status}`,
        shells: [],
      };
    }

    if (session?.token && data.authRequired && !data.authenticated) {
      saveBackendSession(null);
    }

    return {
      ok: Boolean(data.ok),
      reachability: data.authRequired && !data.authenticated ? 'auth_required' : 'connected',
      backendUrl: validation.url,
      authenticated: Boolean(data.authenticated),
      authRequired: Boolean(data.authRequired),
      username: data.username || session?.username || '',
      osPlatform: data.osPlatform || '',
      javaHome: data.javaHome || '',
      javaAvailable: Boolean(data.javaAvailable),
      javacAvailable: Boolean(data.javacAvailable),
      jshellAvailable: Boolean(data.jshellAvailable),
      javaVersion: data.javaVersion || '',
      javacVersion: data.javacVersion || '',
      javaPath: data.javaPath || '',
      javacPath: data.javacPath || '',
      shells: Array.isArray(data.shells) ? data.shells : [],
      error: data.authRequired && !data.authenticated ? 'Backend reachable — sign in to establish an authenticated session.' : '',
    };
  } catch (err) {
    return {
      ok: false,
      reachability: 'unreachable',
      backendUrl: validation.url,
      authenticated: false,
      javaAvailable: false,
      javacAvailable: false,
      shells: [],
      error: `Backend unreachable at ${validation.url}: ${err?.message || String(err)}`,
    };
  }
}
