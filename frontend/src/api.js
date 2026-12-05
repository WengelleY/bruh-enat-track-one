// All calls to the backend. Her token lives in localStorage under a neutral key
// (it's an opaque random string). The staff token lives in sessionStorage only.

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const HER_KEY = 'weather_prefs';
const STAFF_KEY = 'staff_session';

export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function safeStorage(kind) {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null; // private mode or blocked storage
  }
}

async function request(path, { method = 'GET', body, token, raw, timeoutMs = 15000 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = 'application/octet-stream';

  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers,
      body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError('network_error', 0);
  }
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') || '';
  if (!res.ok) {
    const data = type.includes('json') ? await res.json().catch(() => ({})) : {};
    throw new ApiError(data.error || 'server_error', res.status);
  }
  return type.includes('json') ? res.json() : res.blob();
}

// ---------- her session ----------
let sessionPromise = null;

export function getHerToken() {
  return safeStorage('local')?.getItem(HER_KEY) || null;
}

async function createSession() {
  const { token } = await request('/api/session', { method: 'POST' });
  safeStorage('local')?.setItem(HER_KEY, token);
  return token;
}

export function ensureSession() {
  const existing = getHerToken();
  if (existing) return Promise.resolve(existing);
  if (!sessionPromise) sessionPromise = createSession().finally(() => { sessionPromise = null; });
  return sessionPromise;
}

// Calls that need her session. If the token is unknown to the server, make a new one once.
async function her(path, options = {}) {
  const token = await ensureSession();
  try {
    return await request(path, { ...options, token });
  } catch (err) {
    if (err.status === 401) {
      safeStorage('local')?.removeItem(HER_KEY);
      const fresh = await ensureSession();
      return request(path, { ...options, token: fresh });
    }
    throw err;
  }
}

export const api = {
  // profile + trusted people
  getProfile: () => her('/api/session/profile'),
  setProfile: (displayName) => her('/api/session/profile', { method: 'PUT', body: { displayName } }),
  listContacts: () => her('/api/circle'),
  addContact: (c) => her('/api/circle', { method: 'POST', body: c }),
  updateContact: (id, c) => her(`/api/circle/${id}`, { method: 'PATCH', body: c }),
  removeContact: (id) => her(`/api/circle/${id}`, { method: 'DELETE' }),
  deleteMyData: async () => {
    await her('/api/session', { method: 'DELETE' });
    safeStorage('local')?.removeItem(HER_KEY);
  },

  // alerts: type 'silent' (hold the weather icon) or one message for everyone
  sendAlert: (type, coords) => her('/api/alerts', { method: 'POST', body: { type, ...coords } }),

  // finding help
  classify: (text) => request('/api/classify', { method: 'POST', body: { text } }),
  services: ({ help, region }) => {
    const q = new URLSearchParams();
    if (help) q.set('help', help);
    if (region) q.set('region', region);
    return request(`/api/services?${q}`);
  },

  // reports
  sendReport: (report) => request('/api/reports', { method: 'POST', body: report }),
  reportStatus: (code) => request(`/api/reports/${encodeURIComponent(code)}`),
  // reads unread staff replies once (the server wipes them after)
  checkReply: (code) => request('/api/reports/check', { method: 'POST', body: { code } }),
  attachEvidence: (code, evidenceId) => her(`/api/reports/${code}/evidence`, { method: 'POST', body: { evidenceId } }),

  // evidence recording
  startEvidence: (mediaType, mimeType) => her('/api/evidence', { method: 'POST', body: { mediaType, mimeType } }),
  uploadChunk: (id, idx, blob) => her(`/api/evidence/${id}/chunks/${idx}`, { method: 'PUT', body: blob, raw: true, timeoutMs: 30000 }),
  finishEvidence: (id) => her(`/api/evidence/${id}/finish`, { method: 'POST' }),

  // statistics
  stats: () => request('/api/stats'),
};

// ---------- staff ----------
export const staffApi = {
  token: () => safeStorage('session')?.getItem(STAFF_KEY) || null,
  async login(email, password) {
    const data = await request('/api/staff/login', { method: 'POST', body: { email, password } });
    safeStorage('session')?.setItem(STAFF_KEY, data.token);
    return data.staff;
  },
  async logout() {
    const token = staffApi.token();
    safeStorage('session')?.removeItem(STAFF_KEY);
    if (token) await request('/api/staff/logout', { method: 'POST', token }).catch(() => {});
  },
  me: () => request('/api/staff/me', { token: staffApi.token() }),
  reports: ({ status, code } = {}) => {
    const q = new URLSearchParams();
    if (status) q.set('status', status);
    if (code) q.set('code', code);
    return request(`/api/staff/reports?${q}`, { token: staffApi.token() });
  },
  reply: (id, text) => request(`/api/staff/reports/${id}/replies`, { method: 'POST', body: { text }, token: staffApi.token() }),
  report: (id) => request(`/api/staff/reports/${id}`, { token: staffApi.token() }),
  setStatus: (id, status) => request(`/api/staff/reports/${id}`, { method: 'PATCH', body: { status }, token: staffApi.token() }),
  evidence: (id) => request(`/api/staff/evidence/${id}`, { token: staffApi.token(), timeoutMs: 60000 }),
};

// Current location for "come pick me up" / "call the police" messages. Never blocks for long.
export function getCoords(timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    const timer = setTimeout(() => resolve({}), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(timer); resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { clearTimeout(timer); resolve({}); },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

// "421976" -> "421 976"
export function formatCode(code) {
  const d = String(code || '').replace(/\D/g, '');
  return d.length === 6 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
}
