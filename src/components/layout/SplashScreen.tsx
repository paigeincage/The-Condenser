import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkles } from 'lucide-react';
import { useProfile } from '../../hooks/useProfile';
import { useWeather } from '../../hooks/useWeather';
import { useLocalDataDb } from '../../hooks/useLocalDataDb';
import { useAuth } from '../../stores/auth';

const DEFAULT_LAT = 30.6327;
const DEFAULT_LON = -97.6779;
const DEFAULT_COMMUNITY_NAME = 'The Condenser';
const AUTO_DISMISS_MS = 2000;
const FADE_MS = 300;

interface Props {
  onDismiss: () => void;
}

export function SplashScreen({ onDismiss }: Props) {
  const profile = useProfile();
  const userId = useAuth((state) => state.user?.id ?? null);
  const localDb = useLocalDataDb();
  const communityResult = useLiveQuery(
    async () => ({
      userId,
      communities: localDb ? await localDb.communities.toArray() : [],
    }),
    [localDb, userId],
  );
  const communities = communityResult?.userId === userId ? communityResult.communities : [];
  const defaultCommunity =
    communities.find((c) => c.id === profile.weatherCommunityId) ??
    communities.find((c) => c.isDefault) ??
    communities[0];

  const lat = defaultCommunity?.lat ?? DEFAULT_LAT;
  const lon = defaultCommunity?.lon ?? DEFAULT_LON;
  const communityName = defaultCommunity?.name ?? DEFAULT_COMMUNITY_NAME;
  const { snap } = useWeather(lat, lon);

  const [fading, setFading] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const handleDismiss = useCallback(() => {
    if (fading) return;
    setFading(true);
    setTimeout(onDismiss, FADE_MS);
  }, [fading, onDismiss]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => handleDismiss(), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [handleDismiss]);

  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  const greeting = profile.greetingEnabled
    ? `${profile.greetingWord}, ${profile.firstName || 'there'}`
    : `Welcome back${profile.firstName ? `, ${profile.firstName}` : ''}`;

  return (
    <div
      onClick={handleDismiss}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleDismiss();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label="Tap to continue"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 cursor-pointer transition-opacity duration-300 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
      style={{ background: 'var(--bg)' }}
    >
      <div className="relative flex max-w-md flex-col items-center text-center">
        <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-[14px] bg-[var(--accent)] text-white shadow-[0_4px_14px_rgba(80,0,0,0.2)]">
          <Sparkles size={23} strokeWidth={2} />
        </div>
        <div className="mb-4 text-sm font-bold text-[var(--accent)]">Condenser</div>

        <h1 className="mb-7 text-[34px] font-bold leading-tight tracking-[-0.03em] text-[var(--text)] sm:text-[42px]">
          {greeting}
        </h1>

        <div className="mb-8 flex flex-col items-center gap-1">
          <div className="text-sm font-medium text-[var(--text-2)]">
            {dateStr}
          </div>
          <div className="mt-1 font-mono text-xl tabular-nums text-[var(--text)]">{timeStr}</div>
        </div>

        {snap ? (
          <div className="app-card flex items-center gap-4 px-5 py-4">
            <span className="text-3xl" aria-hidden>
              {snap.icon}
            </span>
            <div className="text-left">
              <div className="font-mono text-2xl font-semibold leading-none tabular-nums text-[var(--text)]">
                {snap.tempF}°
              </div>
              <div className="mt-1 text-xs text-[var(--text-2)]">
                {snap.condition} · {communityName}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-[var(--text-2)]">Loading weather…</div>
        )}

        <div className="mt-12 text-xs font-semibold text-[var(--text-2)]">
          Tap to continue
        </div>
      </div>
    </div>
  );
}
