import { useState, useCallback } from 'react';

export type ExtractionPreference = 'local-auto-ai' | 'local-only';

const STORAGE_KEY = 'condenser:extraction-mode';

function readStoredPreference(): ExtractionPreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'local-only' ? 'local-only' : 'local-auto-ai';
  } catch {
    return 'local-auto-ai';
  }
}

export function useExtractionPreference() {
  const [preference, setPreferenceState] = useState<ExtractionPreference>(readStoredPreference);

  const setPreference = useCallback((next: ExtractionPreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, []);

  return { preference, setPreference };
}
