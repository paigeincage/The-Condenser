import { useAuth } from '../stores/auth';
import { getLocalDataDb } from '../db';

/**
 * Returns only the physical IndexedDB database belonging to the current
 * authenticated session. The session epoch dependency forces live queries to
 * detach and remount even when the same account signs in again.
 */
export function useLocalDataDb() {
  const userId = useAuth((state) => state.user?.id ?? null);
  const sessionEpoch = useAuth((state) => state.sessionEpoch);
  void sessionEpoch;
  return getLocalDataDb(userId);
}
