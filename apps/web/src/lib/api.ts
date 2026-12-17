function resolveWebApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      (!configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured))
    ) {
      return `http://${host}:4100/v1`;
    }
  }
  return (configured || 'http://localhost:4100/v1').replace(/\/$/, '');
}

export const API_BASE_URL = resolveWebApiBase();

export interface ApiErrorShape {
  code: string;
  message: string;
  requestId?: string;
  retryable?: boolean;
  details?: Record<string, unknown>;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly error: ApiErrorShape,
  ) {
    super(error.message || `API Error ${status}`);
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('sutra_access_token');
}

export function setStoredSession(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('sutra_access_token', accessToken);
  window.localStorage.setItem('sutra_refresh_token', refreshToken);
}

export function clearStoredSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('sutra_access_token');
  window.localStorage.removeItem('sutra_refresh_token');
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
    token?: string | null;
  } = {},
): Promise<T> {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Request-Id':
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `req-${Date.now()}`,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw new ApiClientError(res.status, {
      code: data.code || 'HTTP_ERROR',
      message: data.message || 'Request failed',
      requestId: data.requestId,
      retryable: Boolean(data.retryable),
      details: data.details,
    });
  }

  return data as T;
}
