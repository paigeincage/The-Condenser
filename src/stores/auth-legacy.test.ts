// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  localStorage.clear();
});

describe('legacy split authentication storage', () => {
  it('fails closed instead of pairing an old token with an independently stored user', async () => {
    localStorage.setItem('condenser_token', 'token-from-a-different-write');
    localStorage.setItem('condenser_user', JSON.stringify({
      id: 'legacy-user-b',
      email: 'b@example.com',
      name: 'Bob',
    }));

    const auth = await import('./auth');
    const localData = await import('../db');

    expect(auth.getSessionSnapshot()).toBeNull();
    expect(auth.useAuth.getState().user).toBeNull();
    expect(localData.captureLocalDataContext()).toBeNull();
    expect(localStorage.getItem('condenser_token')).toBeNull();
    expect(localStorage.getItem('condenser_user')).toBeNull();
    expect(localStorage.getItem('condenser_session_v2')).toBeNull();
  });
});
