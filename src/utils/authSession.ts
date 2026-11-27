const SESSION_TOKEN_STORAGE_KEY = 'civicshield_session_token';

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

function isSameOriginApiRequest(input: RequestInfo | URL): boolean {
  try {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (rawUrl.startsWith('/api/')) {
      return true;
    }

    const parsed = new URL(rawUrl, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

/**
 * Authenticated fetch wrapper that attaches both cookies (`credentials: 'include'`)
 * and `Authorization: Bearer <token>` for same-origin `/api/*` requests without mutating `window.fetch`.
 */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isSameOriginApiRequest(input)) {
    return window.fetch(input, init);
  }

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

  return window.fetch(input, nextInit);
}
