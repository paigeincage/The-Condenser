import Dexie, { type Table } from 'dexie';
import type { Project, PunchItem, Contact } from '../types';

export type GreetingWord = 'Howdy' | 'Hey' | 'Welcome' | "Mornin'" | 'Hola';
export type FontChoice = 'default' | 'dyslexic';
export type SendPreference = 'text' | 'email' | 'both';
export type ThemeMode = 'light' | 'dark';

export interface Profile {
  id: 'main';
  // Profile tab
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  companyName: string;
  signOff: string;
  photoDataUrl?: string;
  greetingEnabled: boolean;
  greetingWord: GreetingWord;

  // Message templates tab
  emailSubject: string;
  emailIntro: string;
  emailSignOff: string;
  textIntro: string;
  textSignOff: string;

  // Notifications tab
  notifySendConfirmations: boolean;
  notifyDailySummary: boolean;
  notifyWeeklySummary: boolean;
  notifyStageChanges: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "19:00"
  quietHoursEnd: string; // "07:00"

  // Contacts default routing
  defaultSendPreference: SendPreference;

  // Accessibility tab
  fontChoice: FontChoice;
  fontScale: number; // 1.0 = default; 0.9 | 1.0 | 1.15 | 1.3 | 1.5
  highContrast: boolean;
  themeMode?: ThemeMode; // undefined = follow system
  accentColor?: string; // accent palette id (see config/accents); undefined = maroon default

  // Weather source
  weatherCommunityId?: string;

  updatedAt: string;
}

export interface Community {
  id: string;
  name: string;
  lat: number;
  lon: number;
  isDefault: boolean;
  createdAt: string;
}

export interface CommunityHome {
  id: string;
  communityId: string;
  address: string;
  lot?: string;
  stage: 'Pre-construction' | 'Framing' | 'Drywall' | 'Paint' | 'Trim' | 'Tile' | 'Punch' | 'Complete';
  startDate?: string;
  targetCompletionDate?: string;
  createdAt: string;
}

export interface FieldLangEntry {
  id: string;
  term: string;
  trade: string;
  aliases: string[];
  createdAt: string;
}

export interface AiUsageRecord {
  month: string; // YYYY-MM
  voiceSeconds: number;
  visionCalls: number;
  estimatedCostCents: number;
  updatedAt: string;
}

export interface ItemPhoto {
  id: string;
  itemId: string;      // PunchItem id from server
  projectId: string;
  dataUrl: string;     // base64 image
  takenAt: string;
  createdAt: number;
}

export interface Lot {
  id?: number;
  lotBlock: string;
  address: string;
  plan: string;
  elevation: string;
  scarStage: string;
  productType: string;
  fieldContact: string;
  buyer?: string;
  vfdDate: string;
  estFinish: string;
  currentTask: string;
  taskDays: number;
  updatedAt: string;
  notes?: string;
  createdAt: number;
}

export interface EmailRef {
  id?: number;
  lotId?: number;
  trade?: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  flagged: number; // 0 or 1 for indexing
}

export class CondenserDB extends Dexie {
  projects!: Table<Project>;
  items!: Table<PunchItem>;
  contacts!: Table<Contact>;
  lots!: Table<Lot>;
  emails!: Table<EmailRef>;
  profile!: Table<Profile>;
  communities!: Table<Community>;
  communityHomes!: Table<CommunityHome>;
  fieldLanguage!: Table<FieldLangEntry>;
  aiUsage!: Table<AiUsageRecord, string>;
  itemPhotos!: Table<ItemPhoto, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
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

const LEGACY_DATABASE_NAME = 'CondenserExperimentalDB';
const USER_DATABASE_PREFIX = 'CondenserUserDB-v1:';

export interface LocalDataContext {
  readonly userId: string;
  readonly generation: number;
  readonly db: CondenserDB;
}

let activeContext: LocalDataContext | null = null;
let nextGeneration = 1;
let legacyMigrationTail: Promise<void> = Promise.resolve();

function requireUserId(userId: string): string {
  const normalized = userId.trim();
  if (!normalized) throw new Error('A signed-in user is required for local data');
  return normalized;
}

export function userDatabaseName(userId: string): string {
  return `${USER_DATABASE_PREFIX}${encodeURIComponent(requireUserId(userId))}`;
}

/**
 * Activate an isolated physical database for one authenticated account.
 * Closing with auto-open disabled makes stale async work fail instead of
 * silently recreating a database after logout.
 */
export function activateLocalDataForUser(userId: string): LocalDataContext {
  const normalized = requireUserId(userId);
  if (activeContext?.userId === normalized) return activeContext;

  if (activeContext) {
    activeContext.db.close({ disableAutoOpen: true });
  }

  activeContext = {
    userId: normalized,
    generation: nextGeneration++,
    db: new CondenserDB(userDatabaseName(normalized)),
  };
  return activeContext;
}

/** Immediately detach the active account so no late work can access its DB. */
export function deactivateLocalDataForUser(expectedUserId?: string): LocalDataContext | null {
  const context = activeContext;
  if (!context || (expectedUserId && context.userId !== expectedUserId)) return null;
  activeContext = null;
  context.db.close({ disableAutoOpen: true });
  return context;
}

export function captureLocalDataContext(): LocalDataContext | null {
  return activeContext;
}

export function getLocalDataDb(userId: string | null | undefined): CondenserDB | null {
  return userId && activeContext?.userId === userId ? activeContext.db : null;
}

export function isActiveLocalDataContext(context: LocalDataContext | null): context is LocalDataContext {
  return !!context && activeContext === context;
}

/**
 * Delete every local record for an account. Authentication is invalidated
 * before this is awaited, so even a blocked/failed browser deletion cannot
 * expose the database to another signed-in account.
 */
export async function deleteLocalDataForUser(userId: string): Promise<boolean> {
  const normalized = requireUserId(userId);
  deactivateLocalDataForUser(normalized);
  try {
    await Dexie.delete(userDatabaseName(normalized));
    return true;
  } catch (error) {
    console.error('[local-data] Failed to delete account database', error);
    return false;
  }
}

function stripNestedItems(project: Project): Project {
  const { items: _items, ...projectWithoutItems } = project;
  void _items;
  return projectWithoutItems;
}

function projectBelongsTo(context: LocalDataContext, project: Project): boolean {
  return project.userId === context.userId;
}

function contactBelongsTo(context: LocalDataContext, contact: Contact): boolean {
  return contact.userId === context.userId;
}

/**
 * Replace the complete project-list snapshot for the initiating session.
 * Removed projects and their cached item details are pruned transactionally.
 */
export async function replaceCachedProjects(
  context: LocalDataContext,
  projects: Project[],
): Promise<boolean> {
  if (!isActiveLocalDataContext(context)) return false;
  if (projects.some((project) => !projectBelongsTo(context, project))) {
    throw new Error('Refusing to cache projects from another account');
  }

  const sanitized = projects.map(stripNestedItems);
  await context.db.transaction('rw', context.db.projects, context.db.items, async () => {
    if (!isActiveLocalDataContext(context)) return;
    const existingIds = await context.db.projects.toCollection().primaryKeys() as string[];
    const incomingIds = new Set(sanitized.map((project) => project.id));
    const removedIds = existingIds.filter((id) => !incomingIds.has(id));
    if (removedIds.length) {
      await context.db.items.where('projectId').anyOf(removedIds).delete();
    }
    await context.db.projects.clear();
    if (sanitized.length) await context.db.projects.bulkPut(sanitized);
  });
  return isActiveLocalDataContext(context);
}

/** Replace one project's cached detail and exact item snapshot. */
export async function replaceCachedProjectDetail(
  context: LocalDataContext,
  project: Project,
): Promise<boolean> {
  if (!isActiveLocalDataContext(context)) return false;
  if (!projectBelongsTo(context, project)) {
    throw new Error('Refusing to cache a project from another account');
  }

  const items = project.items ?? [];
  await context.db.transaction('rw', context.db.projects, context.db.items, async () => {
    if (!isActiveLocalDataContext(context)) return;
    await context.db.projects.put(stripNestedItems(project));
    await context.db.items.where('projectId').equals(project.id).delete();
    if (items.length) await context.db.items.bulkPut(items);
  });
  return isActiveLocalDataContext(context);
}

/** Replace the complete contact snapshot for the initiating session. */
export async function replaceCachedContacts(
  context: LocalDataContext,
  contacts: Contact[],
): Promise<boolean> {
  if (!isActiveLocalDataContext(context)) return false;
  if (contacts.some((contact) => !contactBelongsTo(context, contact))) {
    throw new Error('Refusing to cache contacts from another account');
  }

  await context.db.transaction('rw', context.db.contacts, async () => {
    if (!isActiveLocalDataContext(context)) return;
    await context.db.contacts.clear();
    if (contacts.length) await context.db.contacts.bulkPut(contacts);
  });
  return isActiveLocalDataContext(context);
}

export async function getCachedProjects(context: LocalDataContext): Promise<Project[]> {
  if (!isActiveLocalDataContext(context)) return [];
  const projects = await context.db.projects.where('status').equals('active').toArray();
  return isActiveLocalDataContext(context)
    ? projects.filter((project) => projectBelongsTo(context, project))
    : [];
}

export async function getCachedProject(
  context: LocalDataContext,
  id: string,
): Promise<Project | undefined> {
  if (!isActiveLocalDataContext(context)) return undefined;
  const project = await context.db.projects.get(id);
  if (!project || !projectBelongsTo(context, project)) return undefined;
  const items = await context.db.items.where('projectId').equals(id).toArray();
  return isActiveLocalDataContext(context) ? { ...project, items } : undefined;
}

export async function getCachedContacts(context: LocalDataContext): Promise<Contact[]> {
  if (!isActiveLocalDataContext(context)) return [];
  const contacts = await context.db.contacts.orderBy('name').toArray();
  return isActiveLocalDataContext(context)
    ? contacts.filter((contact) => contactBelongsTo(context, contact))
    : [];
}

type LegacyProject = Project & { userId?: unknown };
type LegacyContact = Contact & { userId?: unknown };

class LegacyCondenserDB extends Dexie {
  projects!: Table<LegacyProject>;
  items!: Table<PunchItem>;
  contacts!: Table<LegacyContact>;
  itemPhotos!: Table<ItemPhoto, string>;

  constructor() {
    super(LEGACY_DATABASE_NAME);
    this.version(2).stores({
      projects: 'id, address, community, status',
      items: 'id, projectId, trade, status',
      contacts: 'id, name, trade',
      lots: '++id, lotBlock, address, scarStage, vfdDate, fieldContact',
      emails: '++id, lotId, trade, date, flagged',
    });
    this.version(3).stores({
      projects: 'id, address, community, status',
      items: 'id, projectId, trade, status',
      contacts: 'id, name, trade',
      lots: '++id, lotBlock, address, scarStage, vfdDate, fieldContact',
      emails: '++id, lotId, trade, date, flagged',
      profile: 'id',
      communities: 'id, isDefault',
      communityHomes: 'id, communityId, stage',
    });
    this.version(4).stores({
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
    });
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

async function putMissing<T extends { id: string }>(table: Table<T>, rows: T[]): Promise<void> {
  if (!rows.length) return;
  const existing = await table.bulkGet(rows.map((row) => row.id));
  const missing = rows.filter((_row, index) => !existing[index]);
  if (missing.length) await table.bulkPut(missing);
}

/**
 * One-time privacy migration from the old shared DB.
 *
 * Only records whose owner can be proven are copied into the signed-in user's
 * physical database. Ambiguous profiles, schedules, contacts without userId,
 * and other device-only rows are intentionally not claimed by whoever logs in
 * next. The shared database is deleted only after a successful copy.
 */
export function migrateLegacyLocalDataForUser(context: LocalDataContext): Promise<void> {
  const migration = legacyMigrationTail.then(async () => {
    if (!(await Dexie.exists(LEGACY_DATABASE_NAME))) return;

    const legacy = new LegacyCondenserDB();
    try {
      await legacy.open();
      const [legacyProjects, tableItems, legacyContacts, legacyPhotos] = await Promise.all([
        legacy.projects.toArray(),
        legacy.items.toArray(),
        legacy.contacts.toArray(),
        legacy.itemPhotos.toArray(),
      ]);

      if (!isActiveLocalDataContext(context)) return;

      const projects: Project[] = [];
      const nestedItems: PunchItem[] = [];
      for (const rawProject of legacyProjects) {
        if (rawProject.userId !== context.userId) continue;
        const project = rawProject as Project;
        if (project.items?.length) nestedItems.push(...project.items);
        projects.push(stripNestedItems(project));
      }

      const projectIds = new Set(projects.map((project) => project.id));
      const itemMap = new Map<string, PunchItem>();
      for (const item of [...tableItems, ...nestedItems]) {
        if (projectIds.has(item.projectId)) itemMap.set(item.id, item);
      }
      const items = [...itemMap.values()];
      const itemIds = new Set(items.map((item) => item.id));
      const contacts = legacyContacts
        .filter((contact) => contact.userId === context.userId)
        .map((contact) => contact as Contact);
      const photos = legacyPhotos.filter(
        (photo) => projectIds.has(photo.projectId) && itemIds.has(photo.itemId),
      );

      await context.db.transaction(
        'rw',
        context.db.projects,
        context.db.items,
        context.db.contacts,
        context.db.itemPhotos,
        async () => {
          if (!isActiveLocalDataContext(context)) {
            throw new Error('Local-data session changed during legacy migration');
          }
          await putMissing(context.db.projects, projects);
          await putMissing(context.db.items, items);
          await putMissing(context.db.contacts, contacts);
          await putMissing(context.db.itemPhotos, photos);
        },
      );

      legacy.close({ disableAutoOpen: true });
      await Dexie.delete(LEGACY_DATABASE_NAME);
    } catch (error) {
      console.error('[local-data] Legacy privacy migration failed safely', error);
    } finally {
      legacy.close({ disableAutoOpen: true });
    }
  });
  legacyMigrationTail = migration.catch(() => undefined);
  return migration;
}
