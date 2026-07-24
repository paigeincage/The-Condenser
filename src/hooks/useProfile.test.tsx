// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveProfile, useProfile } from './useProfile';
import {
  captureLocalDataContext,
  deactivateLocalDataForUser,
  userDatabaseName,
  type Profile,
} from '../db';
import { useAuth, type AuthUser } from '../stores/auth';

const USER_A: AuthUser = {
  id: 'profile-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'a@example.com',
  name: 'Alice',
};
const USER_B: AuthUser = {
  id: 'profile-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'b@example.com',
  name: 'Bob',
};

function ProfileProbe() {
  const profile = useProfile();
  return <div data-testid="profile-name">{profile.firstName}</div>;
}

async function reset(): Promise<void> {
  cleanup();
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

beforeEach(reset);
afterEach(reset);

describe('account-scoped live profile reads', () => {
  it('never renders the previous account while the next DB query settles', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    await captureLocalDataContext()!.db.profile.put({
      id: 'main',
      firstName: 'Alice Sentinel',
    } as Profile);

    render(<ProfileProbe />);
    expect(await screen.findByText('Alice Sentinel')).toBeTruthy();

    const initiatingContext = captureLocalDataContext()!;
    await useAuth.getState().setAuth('token-b', USER_B);
    expect(screen.queryByText('Alice Sentinel')).toBeNull();
    await saveProfile({ photoDataUrl: 'data:image/jpeg;base64,alice' }, initiatingContext);
    expect(await captureLocalDataContext()!.db.profile.get('main')).toBeUndefined();

    await captureLocalDataContext()!.db.profile.put({
      id: 'main',
      firstName: 'Bob Sentinel',
    } as Profile);
    expect(await screen.findByText('Bob Sentinel')).toBeTruthy();

    await useAuth.getState().clearAuth();
    expect(screen.queryByText('Bob Sentinel')).toBeNull();
  });
});
