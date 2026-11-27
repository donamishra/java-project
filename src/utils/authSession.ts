import { handleStaticBackendRequest } from './staticOfflineBackend';

const SESSION_TOKEN_STORAGE_KEY = 'civicshield_session_token';
let staticHostDetected = false;

export function getSessionToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSessionToken(token: string | null | undefined): void {
  try {
    if (token && token.trim()) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token.trim());
    }
  } catch {
    // Ignore storage unavailability in restricted browser contexts
  }
}

export function clearSessionToken(): void {
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

function getRequestUrlString(input: RequestInfo | URL): string {
  return typeof input === 'string'
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

function isSameOriginApiRequest(input: RequestInfo | URL): boolean {
  try {
    const rawUrl = getRequestUrlString(input);

    if (rawUrl.startsWith('/api/')) {
      return true;
    }

    const parsed = new URL(rawUrl, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

function isStaticOrUnavailableApiResponse(res: Response, pathname: string): boolean {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return true;
  }
  if (!pathname.startsWith('/api/attachments/') && !contentType.includes('application/json') && res.status >= 400) {
    return true;
  }
  if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
    return true;
  }
  return false;
}

/**
 * Authenticated fetch wrapper that attaches both cookies (`credentials: 'include'`)
 * and `Authorization: Bearer <token>` for same-origin `/api/*` requests without mutating `window.fetch`.
 *
 * If hosted on a static CDN without a Node/Express backend (e.g., Netlify) or while offline,
 * transparently delegates `/api/*` calls to the browser-local relational fallback.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isSameOriginApiRequest(input)) {
    return window.fetch(input, init);
  }

  const rawUrl = getRequestUrlString(input);
  const parsedUrl = new URL(rawUrl, window.location.origin);
  const token = getSessionToken();
  const mergedHeaders = new Headers(
    input instanceof Request ? input.headers : undefined
  );

  if (init?.headers) {
    const overrideHeaders = new Headers(init.headers);
    overrideHeaders.forEach((value, key) => {
      mergedHeaders.set(key, value);
    });
  }

  if (token && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  const nextInit: RequestInit = {
    ...init,
    headers: mergedHeaders,
    credentials: init?.credentials ?? (input instanceof Request ? input.credentials : 'include'),
  };

  if (staticHostDetected) {
    return handleStaticBackendRequest(rawUrl, nextInit);
  }

  try {
    const response = await window.fetch(input, nextInit);
    if (isStaticOrUnavailableApiResponse(response, parsedUrl.pathname)) {
      staticHostDetected = true;
      return handleStaticBackendRequest(rawUrl, nextInit);
    }
    return response;
  } catch {
    return handleStaticBackendRequest(rawUrl, nextInit);
  }
}
