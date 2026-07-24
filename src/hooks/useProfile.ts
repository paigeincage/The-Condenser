import { useLiveQuery } from 'dexie-react-hooks';
import {
  captureLocalDataContext,
  isActiveLocalDataContext,
  type LocalDataContext,
  type Profile,
} from '../db';
import { config } from '../config/builder';
import { useAuth } from '../stores/auth';
import { useLocalDataDb } from './useLocalDataDb';

const DEFAULT_PROFILE: Profile = {
  id: 'main',
  firstName: config.user.name.split(' ')[0] || '',
  lastName: config.user.name.split(' ').slice(1).join(' ') || '',
  phone: '',
  email: config.user.email,
  companyName: config.builder.name,
  signOff: config.user.name.split(' ')[0] || '',
  greetingEnabled: true,
  greetingWord: 'Howdy',

  emailSubject: 'Punch list — {project}',
  emailIntro: 'Hi {trade}, please review the items below for {project}.',
  emailSignOff: 'Thanks,\n{signoff}',
  textIntro: 'Hi {trade} — punch list for {project}:',
  textSignOff: '— {signoff}',

  notifySendConfirmations: true,
  notifyDailySummary: false,
  notifyWeeklySummary: true,
  notifyStageChanges: true,
  quietHoursEnabled: true,
  quietHoursStart: '19:00',
  quietHoursEnd: '07:00',

  defaultSendPreference: 'text',

  fontChoice: 'default',
  fontScale: 1.0,
  highContrast: false,

  updatedAt: new Date().toISOString(),
};

export function useProfile(): Profile {
  const userId = useAuth((state) => state.user?.id ?? null);
  const localDb = useLocalDataDb();
  const result = useLiveQuery(
    async () => ({
      userId,
      profile: localDb ? await localDb.profile.get('main') : undefined,
    }),
    [localDb, userId],
  );
  return result?.userId === userId ? result.profile ?? DEFAULT_PROFILE : DEFAULT_PROFILE;
}

export async function saveProfile(
  patch: Partial<Profile>,
  initiatingContext?: LocalDataContext,
): Promise<void> {
  const context = initiatingContext ?? captureLocalDataContext();
  if (!isActiveLocalDataContext(context)) return;
  try {
    const current = (await context.db.profile.get('main')) ?? DEFAULT_PROFILE;
    if (!isActiveLocalDataContext(context)) return;
    const next: Profile = {
      ...current,
      ...patch,
      id: 'main',
      updatedAt: new Date().toISOString(),
    };
    await context.db.profile.put(next);
  } catch (error) {
    if (isActiveLocalDataContext(context)) throw error;
  }
}
