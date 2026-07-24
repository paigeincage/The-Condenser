// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, SessionChangedError } from './client';
import { listContacts } from './contacts';
import { getProject, listProjects } from './projects';
import {
  captureLocalDataContext,
  deactivateLocalDataForUser,
  replaceCachedContacts,
  replaceCachedProjectDetail,
  replaceCachedProjects,
  userDatabaseName,
} from '../db';
import { useAuth, type AuthUser } from '../stores/auth';
import type { Contact, Project, PunchItem } from '../types';

const USER_A: AuthUser = {
  id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  email: 'a@example.com',
  name: 'Alice',
};
const USER_B: AuthUser = {
  id: 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb',
  email: 'b@example.com',
  name: 'Bob',
};

function project(user: AuthUser, id: string, status = 'active'): Project {
  return {
    id,
    userId: user.id,
    address: `${user.name} Main St`,
    community: 'Test',
    lot: '1',
    status,
    date: '',
    stage: 'Punch',
    startDate: null,
    targetDate: null,
    completedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function punchItem(projectId: string): PunchItem {
  return {
    id: `item-${projectId}`,
    projectId,
    text: 'Touch up paint',
    trade: 'Paint',
    assignee: '',
    status: 'pending',
    priority: 'normal',
    source: 'Manual',
    sourceFileId: null,
    location: 'Kitchen',
    notes: '',
    sendDate: null,
    dueDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function contact(user: AuthUser, id: string): Contact {
  return {
    id,
    userId: user.id,
    name: `${user.name} Painter`,
    email: 'paint@example.com',
    phone: '',
    company: 'Paint Co',
    trade: 'Paint',
    notes: '',
    preferredChannel: 'text',
    channelOverrideUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function reset(): Promise<void> {
  await useAuth.getState().clearAuth();
  deactivateLocalDataForUser();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/login');
  await Promise.all([
    Dexie.delete(userDatabaseName(USER_A.id)),
    Dexie.delete(userDatabaseName(USER_B.id)),
    Dexie.delete('CondenserExperimentalDB'),
  ]);
  useAuth.setState({ token: null, user: null, sessionEpoch: null });
}

beforeEach(reset);
afterEach(reset);

describe('offline cache safety', () => {
  it('uses only the current account cache for genuine network failures', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const context = captureLocalDataContext()!;
    const detail = project(USER_A, 'project-a');
    detail.items = [punchItem(detail.id)];
    await replaceCachedProjectDetail(context, detail);
    await replaceCachedProjects(context, [
      project(USER_A, 'project-a'),
      project(USER_A, 'archived-a', 'archived'),
    ]);
    await replaceCachedContacts(context, [contact(USER_A, 'contact-a')]);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    expect((await listProjects()).projects.map((entry) => entry.id)).toEqual(['project-a']);
    expect((await getProject('project-a')).project.items?.map((entry) => entry.id)).toEqual([
      'item-project-a',
    ]);
    expect((await listContacts('alice')).contacts.map((entry) => entry.id)).toEqual(['contact-a']);
  });

  it('never converts authenticated HTTP errors into cached success', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    const context = captureLocalDataContext()!;
    const cached = project(USER_A, 'project-a');
    cached.items = [punchItem(cached.id)];
    await replaceCachedProjectDetail(context, cached);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      jsonResponse({ error: 'Project not found' }, 404),
    ));

    await expect(getProject('project-a')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    } satisfies Partial<ApiError>);
  });

  it('discards a late account-A response after account B signs in', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    let resolveFetch!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(response));

    const pending = listProjects();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await useAuth.getState().setAuth('token-b', USER_B);
    resolveFetch(jsonResponse({ projects: [project(USER_A, 'project-a')] }));

    await expect(pending).rejects.toBeInstanceOf(SessionChangedError);
    expect(captureLocalDataContext()?.userId).toBe(USER_B.id);
    expect(await captureLocalDataContext()!.db.projects.count()).toBe(0);
  });

  it('clears auth and cache on a current-session 401 without offline fallback', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    await replaceCachedProjects(captureLocalDataContext()!, [project(USER_A, 'project-a')]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      jsonResponse({ error: 'Session expired' }, 401),
    ));

    await expect(listProjects()).rejects.toBeInstanceOf(SessionChangedError);
    expect(useAuth.getState().user).toBeNull();
    expect(captureLocalDataContext()).toBeNull();
    expect(await Dexie.exists(userDatabaseName(USER_A.id))).toBe(false);
  });

  it('does not let a late account-A 401 clear account B', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    let resolveFetch!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(response));

    const pending = listProjects();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await useAuth.getState().setAuth('token-b', USER_B);
    resolveFetch(jsonResponse({ error: 'Old token expired' }, 401));

    await expect(pending).rejects.toBeInstanceOf(SessionChangedError);
    expect(useAuth.getState().user?.id).toBe(USER_B.id);
    expect(captureLocalDataContext()?.userId).toBe(USER_B.id);
  });

  it('rejects a late network failure as a session change instead of offline fallback', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    let rejectFetch!: (error: unknown) => void;
    const response = new Promise<Response>((_resolve, reject) => {
      rejectFetch = reject;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(response));

    const pending = listProjects();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await useAuth.getState().setAuth('token-b', USER_B);
    rejectFetch(new TypeError('Failed to fetch'));

    await expect(pending).rejects.toBeInstanceOf(SessionChangedError);
    expect(useAuth.getState().user?.id).toBe(USER_B.id);
    expect(await captureLocalDataContext()!.db.projects.count()).toBe(0);
  });

  it('rechecks the session after parsing a non-success response body', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    let resolveBody!: (body: unknown) => void;
    const body = new Promise<unknown>((resolve) => {
      resolveBody = resolve;
    });
    const json = vi.fn().mockReturnValue(body);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json,
    } as unknown as Response));

    const pending = listProjects();
    await vi.waitFor(() => expect(json).toHaveBeenCalled());
    await useAuth.getState().setAuth('token-b', USER_B);
    resolveBody({ error: 'Forbidden' });

    await expect(pending).rejects.toBeInstanceOf(SessionChangedError);
    expect(useAuth.getState().user?.id).toBe(USER_B.id);
  });

  it('does not classify response-shape TypeErrors as network outages', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    await replaceCachedProjects(captureLocalDataContext()!, [project(USER_A, 'cached-a')]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      jsonResponse({ projects: null }),
    ));

    await expect(listProjects()).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects a successful response containing another account owner', async () => {
    await useAuth.getState().setAuth('token-a', USER_A);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      jsonResponse({ contacts: [contact(USER_B, 'contact-b')] }),
    ));

    await expect(listContacts()).rejects.toThrow(/another account/);
    expect(await captureLocalDataContext()!.db.contacts.count()).toBe(0);
  });
});
