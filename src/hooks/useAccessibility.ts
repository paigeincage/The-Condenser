import { useEffect } from 'react';
import { useProfile } from './useProfile';

export function useAccessibility() {
  const profile = useProfile();

  useEffect(() => {
    const scale = profile.fontScale ?? 1;
    document.documentElement.style.setProperty('--font-scale', String(scale));
    document.documentElement.toggleAttribute('data-large-text', scale >= 1.3);
  }, [profile.fontScale]);
}
