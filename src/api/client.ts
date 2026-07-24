import {
  clearStoredAuth,
  getSessionSnapshot,
  isCurrentSession,
  type AuthSessionSnapshot,
} from '../stores/auth';

const BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:3001');

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class SessionChangedError extends Error {
  constructor() {
    super('The signed-in account changed while the request was running');
    this.name = 'SessionChangedError';
  }
}

export class NetworkError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : 'Network request failed');
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isOfflineError(error: unknown): boolean {
  return error instanceof NetworkError;
}

function authHeader(session: AuthSessionSnapshot | null): Record<string, string> {
  return session ? { Authorization: `Bearer ${session.token}` } : {};
}

async function handleUnauthorized(session: AuthSessionSnapshot | null): Promise<void> {
  if (session && isCurrentSession(session)) {
    await clearStoredAuth(session.epoch);
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
  }
}

function assertSessionStillCurrent(session: AuthSessionSnapshot | null): void {
  if (session && !isCurrentSession(session)) throw new SessionChangedError();
}

async function fetchForSession(
  url: string,
  init: RequestInit,
  session: AuthSessionSnapshot | null,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    assertSessionStillCurrent(session);
    if (
      typeof DOMException !== 'undefined'
      && error instanceof DOMException
      && error.name === 'AbortError'
    ) {
      throw error;
    }
    throw new NetworkError(error);
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const session = getSessionSnapshot();
  const res = await fetchForSession(`${BASE}${path}`, {
    ...options,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader(session),
      ...options?.headers,
    },
  }, session);
  if (res.status === 401) await handleUnauthorized(session);
  assertSessionStillCurrent(session);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    assertSessionStillCurrent(session);
    throw new ApiError(err.error || `API error ${res.status}`, res.status);
  }
  const data = await res.json() as T;
  assertSessionStillCurrent(session);
  return data;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const session = getSessionSnapshot();
  const res = await fetchForSession(`${BASE}${path}`, {
    method: 'POST',
    cache: 'no-store',
    headers: { ...authHeader(session) },
    body: formData,
  }, session);
  if (res.status === 401) await handleUnauthorized(session);
  assertSessionStillCurrent(session);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    assertSessionStillCurrent(session);
    throw new ApiError(err.error || `Upload error ${res.status}`, res.status);
  }
  const data = await res.json() as T;
  assertSessionStillCurrent(session);
  return data;
}

/** Fetch authenticated binary content, such as a persisted item photo. */
export async function apiBlob(path: string): Promise<Blob> {
  const session = getSessionSnapshot();
  const res = await fetchForSession(`${BASE}${path}`, {
    headers: { ...authHeader(session) },
    cache: 'no-store',
  }, session);
  if (res.status === 401) await handleUnauthorized(session);
  assertSessionStillCurrent(session);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    assertSessionStillCurrent(session);
    throw new ApiError(err.error || `API error ${res.status}`, res.status);
  }
  const blob = await res.blob();
  assertSessionStillCurrent(session);
  return blob;
}
