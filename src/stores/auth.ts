import { create } from 'zustand';
import {
  activateLocalDataForUser,
  deactivateLocalDataForUser,
  deleteLocalDataForUser,
  migrateLegacyLocalDataForUser,
} from '../db';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone?: string;
  company?: string;
  signOff?: string;
  organizationIds?: string[];
}

export interface AuthSessionSnapshot {
  readonly token: string;
  readonly user: AuthUser;
  readonly epoch: string;
}

const SESSION_KEY = 'condenser_session_v2';
const LEGACY_TOKEN_KEY = 'condenser_token';
const LEGACY_USER_KEY = 'condenser_user';
const WEATHER_CACHE_PREFIX = 'condenser_weather_cache_v1_';

function newEpoch(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Partial<AuthUser>;
  return typeof user.id === 'string' && !!user.id.trim()
    && typeof user.email === 'string'
    && typeof user.name === 'string';
}

function parseSession(raw: string | null): AuthSessionSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSessionSnapshot>;
    if (
      typeof parsed.token !== 'string'
      || !parsed.token
      || typeof parsed.epoch !== 'string'
      || !parsed.epoch
      || !isAuthUser(parsed.user)
    ) {
      return null;
    }
    return { token: parsed.token, user: parsed.user, epoch: parsed.epoch };
  } catch {
    return null;
  }
}

function persistSession(session: AuthSessionSnapshot | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    /* Storage may be unavailable; the in-memory session remains authoritative. */
  }
}

function loadInitialSession(): AuthSessionSnapshot | null {
  try {
    const current = parseSession(localStorage.getItem(SESSION_KEY));
    if (current) {
      localStorage.removeItem(LEGACY_TOKEN_KEY);
      localStorage.removeItem(LEGACY_USER_KEY);
      return current;
    }

    // The former split token/user keys could be torn across account switches.
    // Fail closed and require one fresh login rather than guessing ownership.
    persistSession(null);
  } catch {
    // Malformed persisted auth must fail closed and be removed when possible.
    persistSession(null);
  }
  return null;
}

function clearWeatherCache(): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(WEATHER_CACHE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    /* Storage unavailable — nothing else to clear. */
  }
}

let currentSession = loadInitialSession();
let transitionTail: Promise<void> = Promise.resolve();
let transitionIntent = 0;

if (currentSession) {
  const context = activateLocalDataForUser(currentSession.user.id);
  void migrateLegacyLocalDataForUser(context);
}

function enqueueTransition<T>(operation: () => Promise<T>): Promise<T> {
  const result = transitionTail.then(operation, operation);
  transitionTail = result.then(() => undefined, () => undefined);
  return result;
}

export function getSessionSnapshot(): AuthSessionSnapshot | null {
  return currentSession;
}

export function isCurrentSession(session: AuthSessionSnapshot | null): session is AuthSessionSnapshot {
  return !!session && currentSession?.epoch === session.epoch;
}

/** Read the exact token paired with the in-memory authenticated user. */
export function getToken(): string | null {
  return currentSession?.token ?? null;
}

async function startSession(token: string, user: AuthUser): Promise<AuthSessionSnapshot> {
  const next: AuthSessionSnapshot = { token, user, epoch: newEpoch() };
  const intent = ++transitionIntent;
  const previous = currentSession;
  currentSession = null;
  persistSession(null);
  clearWeatherCache();
  deactivateLocalDataForUser(previous?.user.id);

  return enqueueTransition(async () => {
    if (previous) await deleteLocalDataForUser(previous.user.id);
    if (intent !== transitionIntent) {
      throw new Error('The sign-in transition was superseded');
    }

    const context = activateLocalDataForUser(user.id);
    await migrateLegacyLocalDataForUser(context);
    if (intent !== transitionIntent) {
      await deleteLocalDataForUser(user.id);
      throw new Error('The sign-in transition was superseded');
    }
    currentSession = next;
    persistSession(next);
    return next;
  });
}

/**
 * End the current session only if it is still the one the caller observed.
 * Invalidation and DB detachment happen synchronously; deletion is awaited.
 */
export function clearStoredAuth(expectedEpoch?: string): Promise<boolean> {
  const previous = currentSession;
  if (expectedEpoch && previous?.epoch !== expectedEpoch) {
    return Promise.resolve(false);
  }

  ++transitionIntent;
  currentSession = null;
  persistSession(null);
  clearWeatherCache();
  deactivateLocalDataForUser(previous?.user.id);
  useAuth.setState({ token: null, user: null, sessionEpoch: null });

  return enqueueTransition(async () => {
    if (previous) await deleteLocalDataForUser(previous.user.id);
    return true;
  });
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  sessionEpoch: string | null;
  setAuth: (token: string, user: AuthUser) => Promise<void>;
  clearAuth: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  token: currentSession?.token ?? null,
  user: currentSession?.user ?? null,
  sessionEpoch: currentSession?.epoch ?? null,
  setAuth: async (token, user) => {
    set({ token: null, user: null, sessionEpoch: null });
    const session = await startSession(token, user);
    set({ token: session.token, user: session.user, sessionEpoch: session.epoch });
  },
  clearAuth: async () => {
    const epoch = currentSession?.epoch;
    const cleanup = clearStoredAuth(epoch);
    set({ token: null, user: null, sessionEpoch: null });
    await cleanup;
  },
}));

async function applyExternalSession(session: AuthSessionSnapshot | null): Promise<void> {
  if (session && session.epoch === currentSession?.epoch) return;

  const intent = ++transitionIntent;
  const previous = currentSession;
  currentSession = null;
  clearWeatherCache();
  deactivateLocalDataForUser(previous?.user.id);
  useAuth.setState({ token: null, user: null, sessionEpoch: null });

  await enqueueTransition(async () => {
    if (previous) await deleteLocalDataForUser(previous.user.id);
    if (intent !== transitionIntent) return;
    if (!session) {
      clearWeatherCache();
      return;
    }
    const context = activateLocalDataForUser(session.user.id);
    await migrateLegacyLocalDataForUser(context);
    if (intent !== transitionIntent) {
      await deleteLocalDataForUser(session.user.id);
      return;
    }
    currentSession = session;
    useAuth.setState({
      token: session.token,
      user: session.user,
      sessionEpoch: session.epoch,
    });
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== SESSION_KEY) return;
    void applyExternalSession(parseSession(event.newValue));
  });
}
