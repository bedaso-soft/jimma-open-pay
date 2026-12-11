const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const STORAGE_KEY = 'jimma_open_pay_session';

export class ApiClientError extends Error {
  constructor(message, { status = 500, details = null, requestId = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
}

export const getStoredSession = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredSession = (session) => {
  if (!session) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
};

let refreshPromise = null;

const refreshAccessToken = async () => {
  const session = getStoredSession();
  if (!session?.refreshToken) {
    return null;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });

        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload?.data?.tokens) {
          setStoredSession(null);
          return null;
        }

        const nextSession = {
          user: payload.data.user ?? session.user,
          accessToken: payload.data.tokens.accessToken,
          refreshToken: payload.data.tokens.refreshToken,
        };
        setStoredSession(nextSession);
        return nextSession;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
};

export const apiRequest = async (
  path,
  { method = 'GET', body, headers = {}, auth = true, retryOnAuth = true } = {}
) => {
  const requestHeaders = { ...headers };
  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const session = getStoredSession();
    if (session?.accessToken) {
      requestHeaders.Authorization = `Bearer ${session.accessToken}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && retryOnAuth) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.accessToken) {
      return apiRequest(path, {
        method,
        body,
        headers,
        auth,
        retryOnAuth: false,
      });
    }
  }

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    const baseMessage = payload?.message || `Request failed (${res.status})`;
    const detailText = Array.isArray(payload?.details)
      ? payload.details
          .map((item) => item?.message)
          .filter(Boolean)
          .join(' • ')
      : '';
    const fullMessage = detailText ? `${baseMessage}: ${detailText}` : baseMessage;

    throw new ApiClientError(fullMessage, {
      status: res.status,
      details: payload?.details ?? null,
      requestId: payload?.requestId ?? null,
    });
  }

  return payload?.data ?? payload;
};
