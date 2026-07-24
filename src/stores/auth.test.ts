// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearStoredAuth,
  getSessionSnapshot,
  useAuth,
  type AuthSessionSnapshot,
  type AuthUser,
} from './auth';
import {
  captureLocalDataContext,
  deactivateLocalDataForUser,
  userDatabaseName,
} from '../db';
import type { Contact } from '../types';

const USER_A: AuthUser = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'a@example.com',
  name: 'Alice',
};
const USER_B: AuthUser = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'b@example.com',
  name: 'Bob',
};

function contact(user: AuthUser): Contact {
  return {
    id: `contact-${user.id}`,
    userId: user.id,
    name: `${user.name} Trade`,
    email: 'trade@example.com',
    phone: '',
    company: '',
    trade: 'Paint',
    notes: '',
    preferredChannel: 'email',
    channelOverrideUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

async function resetAuthAndDatabases(): Promise<void> {
  await useAuth.getState().clearAuth();
  deactivateLocalDataForUser();
  localStorage.clear();
  await Promise.all([
    Dexie.delete(userDatabaseName(USER_A.id)),
    Dexie.delete(userDatabaseName(USER_B.id)),
    Dexie.delete('CondenserExperimentalDB'),
  ]);
  useAuth.setState({ token: null, user: null, sessionEpoch: null });
}

beforeEach(resetAuthAndDatabases);
afterEach(resetAuthAndDatabases);

describe('authenticated local-data lifecycle', () => {
  it('atomically switches accounts and deletes the prior account database', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const contextA = captureLocalDataContext();
    expect(contextA?.userId).toBe(USER_A.id);
    await contextA!.db.contacts.put(contact(USER_A));

    const storedA = JSON.parse(localStorage.getItem('condenser_session_v2') ?? '{}');
    expect(storedA).toMatchObject({ token: 'token-a', user: { id: USER_A.id } });
    expect(localStorage.getItem('condenser_token')).toBeNull();
    expect(localStorage.getItem('condenser_user')).toBeNull();
    localStorage.setItem('condenser_weather_cache_v1_30.1_-97.1', '{"tempF":90}');

    await useAuth.getState().setAuth('token-b', USER_B);
    const contextB = captureLocalDataContext();
    expect(contextB?.userId).toBe(USER_B.id);
    expect(await contextB!.db.contacts.count()).toBe(0);
    expect(await Dexie.exists(userDatabaseName(USER_A.id))).toBe(false);
    expect(localStorage.getItem('condenser_weather_cache_v1_30.1_-97.1')).toBeNull();
  });

  it('invalidates synchronously and purges account and weather data on logout', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const context = captureLocalDataContext();
    await context!.db.contacts.put(contact(USER_A));
    localStorage.setItem('condenser_weather_cache_v1_30.1_-97.1', '{"tempF":90}');

    const logout = useAuth.getState().clearAuth();
    expect(useAuth.getState().user).toBeNull();
    expect(captureLocalDataContext()).toBeNull();
    await logout;

    expect(localStorage.getItem('condenser_session_v2')).toBeNull();
    expect(localStorage.getItem('condenser_weather_cache_v1_30.1_-97.1')).toBeNull();
    expect(await Dexie.exists(userDatabaseName(USER_A.id))).toBe(false);
  });

  it('ignores stale cleanup attempts from an older request epoch', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const session = getSessionSnapshot();

    expect(await clearStoredAuth('stale-epoch')).toBe(false);
    expect(getSessionSnapshot()?.epoch).toBe(session?.epoch);
    expect(captureLocalDataContext()?.userId).toBe(USER_A.id);

    expect(await clearStoredAuth(session!.epoch)).toBe(true);
    expect(getSessionSnapshot()).toBeNull();
    expect(useAuth.getState().user).toBeNull();
  });

  it('applies a cross-tab account switch without mixing principals', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    await captureLocalDataContext()!.db.contacts.put(contact(USER_A));
    localStorage.setItem('condenser_weather_cache_v1_30.1_-97.1', '{"tempF":90}');

    const external: AuthSessionSnapshot = {
      token: 'token-b',
      user: USER_B,
      epoch: 'external-b-epoch',
    };
    localStorage.setItem('condenser_session_v2', JSON.stringify(external));
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'condenser_session_v2',
      newValue: JSON.stringify(external),
    }));

    await vi.waitFor(() => {
      expect(useAuth.getState().user?.id).toBe(USER_B.id);
    });
    expect(captureLocalDataContext()?.userId).toBe(USER_B.id);
    expect(await captureLocalDataContext()!.db.contacts.count()).toBe(0);
    expect(await Dexie.exists(userDatabaseName(USER_A.id))).toBe(false);
    expect(localStorage.getItem('condenser_weather_cache_v1_30.1_-97.1')).toBeNull();
  });

  it('lets logout supersede a pending cross-tab sign-in transition', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const external: AuthSessionSnapshot = {
      token: 'token-b',
      user: USER_B,
      epoch: 'external-b-cancelled',
    };
    localStorage.setItem('condenser_session_v2', JSON.stringify(external));
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'condenser_session_v2',
      newValue: JSON.stringify(external),
    }));

    await useAuth.getState().clearAuth();
    await vi.waitFor(() => expect(captureLocalDataContext()).toBeNull());
    expect(useAuth.getState().user).toBeNull();
    expect(getSessionSnapshot()).toBeNull();
    expect(await Dexie.exists(userDatabaseName(USER_B.id))).toBe(false);
  });

  it('lets a cross-tab logout cancel a local sign-in before it commits', async () => {
    const pendingSignIn = useAuth.getState().setAuth('token-a', USER_A);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'condenser_session_v2',
      newValue: null,
    }));

    await expect(pendingSignIn).rejects.toThrow(/superseded/);
    await vi.waitFor(() => expect(captureLocalDataContext()).toBeNull());
    expect(getSessionSnapshot()).toBeNull();
    expect(useAuth.getState().user).toBeNull();
    expect(localStorage.getItem('condenser_session_v2')).toBeNull();
    expect(await Dexie.exists(userDatabaseName(USER_A.id))).toBe(false);
  });
});
