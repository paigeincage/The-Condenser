import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  activateLocalDataForUser,
  captureLocalDataContext,
  deactivateLocalDataForUser,
  deleteLocalDataForUser,
  getCachedContacts,
  getCachedProject,
  getCachedProjects,
  migrateLegacyLocalDataForUser,
  replaceCachedContacts,
  replaceCachedProjectDetail,
  replaceCachedProjects,
  userDatabaseName,
  type AiUsageRecord,
  type Community,
  type CommunityHome,
  type EmailRef,
  type FieldLangEntry,
  type ItemPhoto,
  type Lot,
  type Profile,
} from './index';
import type { Contact, Project, PunchItem } from '../types';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const LEGACY_DB = 'CondenserExperimentalDB';

function project(userId: string, id: string, status = 'active'): Project {
  return {
    id,
    userId,
    address: `${userId === USER_A ? 'A' : 'B'} Main St`,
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

function item(projectId: string, id: string): PunchItem {
  return {
    id,
    projectId,
    text: `Item ${id}`,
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

function contact(userId: string, id: string): Contact {
  return {
    id,
    userId,
    name: `${userId === USER_A ? 'Alice' : 'Bob'} Trade`,
    email: 'trade@example.com',
    phone: '5125550100',
    company: 'Test Trade',
    trade: 'Paint',
    notes: '',
    preferredChannel: 'text',
    channelOverrideUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

async function cleanDatabases(): Promise<void> {
  deactivateLocalDataForUser();
  await Promise.all([
    Dexie.delete(userDatabaseName(USER_A)),
    Dexie.delete(userDatabaseName(USER_B)),
    Dexie.delete(LEGACY_DB),
  ]);
}

beforeEach(cleanDatabases);
afterEach(cleanDatabases);

describe('per-account local databases', () => {
  it('isolates every local table, including colliding singleton keys', async () => {
    const contextA = activateLocalDataForUser(USER_A);
    await contextA.db.projects.put(project(USER_A, 'project-a'));
    await contextA.db.items.put(item('project-a', 'item-a'));
    await contextA.db.contacts.put(contact(USER_A, 'contact-a'));
    await contextA.db.lots.put({ id: 1, address: 'A address' } as Lot);
    await contextA.db.emails.put({ id: 1, subject: 'A subject' } as EmailRef);
    await contextA.db.profile.put({ id: 'main', firstName: 'Alice' } as Profile);
    await contextA.db.communities.put({ id: 'community-a', name: 'A' } as Community);
    await contextA.db.communityHomes.put({ id: 'home-a', communityId: 'community-a' } as CommunityHome);
    await contextA.db.fieldLanguage.put({ id: 'term-a', term: 'A' } as FieldLangEntry);
    await contextA.db.aiUsage.put({ month: '2026-07', visionCalls: 7 } as AiUsageRecord);
    await contextA.db.itemPhotos.put({
      id: 'photo-a',
      itemId: 'item-a',
      projectId: 'project-a',
      dataUrl: 'data:image/jpeg;base64,QQ==',
    } as ItemPhoto);

    deactivateLocalDataForUser(USER_A);
    const contextB = activateLocalDataForUser(USER_B);
    const bCounts = await Promise.all([
      contextB.db.projects.count(),
      contextB.db.items.count(),
      contextB.db.contacts.count(),
      contextB.db.lots.count(),
      contextB.db.emails.count(),
      contextB.db.profile.count(),
      contextB.db.communities.count(),
      contextB.db.communityHomes.count(),
      contextB.db.fieldLanguage.count(),
      contextB.db.aiUsage.count(),
      contextB.db.itemPhotos.count(),
    ]);
    expect(bCounts).toEqual(new Array(11).fill(0));

    await contextB.db.profile.put({ id: 'main', firstName: 'Bob' } as Profile);
    await contextB.db.aiUsage.put({ month: '2026-07', visionCalls: 2 } as AiUsageRecord);

    deactivateLocalDataForUser(USER_B);
    const reopenedA = activateLocalDataForUser(USER_A);
    expect((await reopenedA.db.profile.get('main'))?.firstName).toBe('Alice');
    expect((await reopenedA.db.aiUsage.get('2026-07'))?.visionCalls).toBe(7);
  });

  it('deletes the signed-out account database', async () => {
    const context = activateLocalDataForUser(USER_A);
    await context.db.contacts.put(contact(USER_A, 'contact-a'));

    expect(await deleteLocalDataForUser(USER_A)).toBe(true);
    expect(captureLocalDataContext()).toBeNull();

    const reopened = activateLocalDataForUser(USER_A);
    expect(await reopened.db.contacts.count()).toBe(0);
  });

  it('rejects stale and mismatched cache writes', async () => {
    const contextA = activateLocalDataForUser(USER_A);
    deactivateLocalDataForUser(USER_A);
    const contextB = activateLocalDataForUser(USER_B);

    expect(await replaceCachedContacts(contextA, [contact(USER_A, 'contact-a')])).toBe(false);
    expect(await contextB.db.contacts.count()).toBe(0);
    await expect(
      replaceCachedProjects(contextB, [project(USER_A, 'project-a')]),
    ).rejects.toThrow(/another account/);
  });

  it('replaces snapshots without resurrecting removed projects or items', async () => {
    const context = activateLocalDataForUser(USER_A);
    const first = project(USER_A, 'project-a');
    first.items = [item('project-a', 'item-a')];
    await replaceCachedProjectDetail(context, first);
    await replaceCachedProjects(context, [project(USER_A, 'project-a'), project(USER_A, 'project-b')]);
    await replaceCachedProjects(context, [project(USER_A, 'project-b')]);

    expect(await getCachedProject(context, 'project-a')).toBeUndefined();
    expect(await context.db.items.where('projectId').equals('project-a').count()).toBe(0);
    expect((await getCachedProjects(context)).map((entry) => entry.id)).toEqual(['project-b']);

    await replaceCachedContacts(context, [contact(USER_A, 'contact-a')]);
    expect((await getCachedContacts(context)).map((entry) => entry.id)).toEqual(['contact-a']);
  });
});

class LegacyFixtureDB extends Dexie {
  constructor() {
    super(LEGACY_DB);
    this.version(5).stores({
      projects: 'id, address, community, status',
      items: 'id, projectId, trade, status',
      contacts: 'id, name, trade',
      lots: '++id, lotBlock, address, scarStage, vfdDate, fieldContact',
      emails: '++id, lotId, trade, date, flagged',
      profile: 'id',
      communities: 'id, isDefault',
      communityHomes: 'id, communityId, stage',
      fieldLanguage: 'id, trade',
      aiUsage: 'month',
      itemPhotos: 'id, itemId, projectId',
    });
  }
}

describe('legacy shared-database migration', () => {
  it('copies only provably owned rows and deletes ambiguous shared data', async () => {
    const legacy = new LegacyFixtureDB();
    await legacy.open();
    await legacy.table('projects').bulkPut([
      project(USER_A, 'project-a'),
      project(USER_B, 'project-b'),
    ]);
    await legacy.table('items').bulkPut([
      item('project-a', 'item-a'),
      item('project-b', 'item-b'),
      item('missing-project', 'orphan-item'),
    ]);
    await legacy.table('contacts').bulkPut([
      contact(USER_A, 'contact-a'),
      contact(USER_B, 'contact-b'),
      { ...contact(USER_A, 'ambiguous-contact'), userId: undefined },
    ]);
    await legacy.table('itemPhotos').bulkPut([
      { id: 'photo-a', itemId: 'item-a', projectId: 'project-a', dataUrl: 'a' },
      { id: 'photo-b', itemId: 'item-b', projectId: 'project-b', dataUrl: 'b' },
      { id: 'orphan-photo', itemId: 'missing', projectId: 'project-b', dataUrl: 'x' },
    ]);
    await legacy.table('profile').put({ id: 'main', firstName: 'Ambiguous' });
    await legacy.table('lots').put({ address: 'Ambiguous local-only lot' });
    legacy.close({ disableAutoOpen: true });

    const contextB = activateLocalDataForUser(USER_B);
    await migrateLegacyLocalDataForUser(contextB);

    expect((await contextB.db.projects.toArray()).map((entry) => entry.id)).toEqual(['project-b']);
    expect((await contextB.db.items.toArray()).map((entry) => entry.id)).toEqual(['item-b']);
    expect((await contextB.db.contacts.toArray()).map((entry) => entry.id)).toEqual(['contact-b']);
    expect((await contextB.db.itemPhotos.toArray()).map((entry) => entry.id)).toEqual(['photo-b']);
    expect(await contextB.db.profile.count()).toBe(0);
    expect(await contextB.db.lots.count()).toBe(0);
    expect(await Dexie.exists(LEGACY_DB)).toBe(false);
    expect(await Dexie.exists(userDatabaseName(USER_A))).toBe(false);

    await migrateLegacyLocalDataForUser(contextB);
    expect(await contextB.db.projects.count()).toBe(1);
  });
});
