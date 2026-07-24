import { useLiveQuery } from 'dexie-react-hooks';
import {
  captureLocalDataContext,
  isActiveLocalDataContext,
  type AiUsageRecord,
} from '../db';
import { useAuth } from '../stores/auth';
import { useLocalDataDb } from './useLocalDataDb';

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const EMPTY: AiUsageRecord = {
  month: currentMonthKey(),
  voiceSeconds: 0,
  visionCalls: 0,
  estimatedCostCents: 0,
  updatedAt: new Date().toISOString(),
};

export function useCurrentMonthUsage(): AiUsageRecord {
  const key = currentMonthKey();
  const userId = useAuth((state) => state.user?.id ?? null);
  const localDb = useLocalDataDb();
  const result = useLiveQuery(
    async () => ({
      userId,
      usage: localDb ? await localDb.aiUsage.get(key) : undefined,
    }),
    [key, localDb, userId],
  );
  return result?.userId === userId ? result.usage ?? { ...EMPTY, month: key } : { ...EMPTY, month: key };
}

export async function recordVoiceUsage(seconds: number, costCents: number) {
  const context = captureLocalDataContext();
  if (!isActiveLocalDataContext(context)) return;
  const key = currentMonthKey();
  try {
    const current = (await context.db.aiUsage.get(key)) ?? { ...EMPTY, month: key };
    if (!isActiveLocalDataContext(context)) return;
    await context.db.aiUsage.put({
      ...current,
      voiceSeconds: current.voiceSeconds + seconds,
      estimatedCostCents: current.estimatedCostCents + costCents,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (isActiveLocalDataContext(context)) throw error;
  }
}

export async function recordVisionUsage(calls: number, costCents: number) {
  const context = captureLocalDataContext();
  if (!isActiveLocalDataContext(context)) return;
  const key = currentMonthKey();
  try {
    const current = (await context.db.aiUsage.get(key)) ?? { ...EMPTY, month: key };
    if (!isActiveLocalDataContext(context)) return;
    await context.db.aiUsage.put({
      ...current,
      visionCalls: current.visionCalls + calls,
      estimatedCostCents: current.estimatedCostCents + costCents,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (isActiveLocalDataContext(context)) throw error;
  }
}
