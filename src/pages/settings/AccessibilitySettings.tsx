import { Check, Moon, Sun } from 'lucide-react';
import { TopBar } from '../../components/layout/TopBar';
import { useProfile, saveProfile } from '../../hooks/useProfile';
import { useTheme } from '../../hooks/useTheme';
import { Section } from '../../components/settings/SettingsField';
import { ACCENTS, DEFAULT_ACCENT } from '../../config/accents';

const SCALE_OPTIONS = [
  { value: 0.9, label: 'Small' },
  { value: 1.0, label: 'Default' },
  { value: 1.15, label: 'Large' },
  { value: 1.3, label: 'Larger' },
  { value: 1.5, label: 'Largest' },
];

export function AccessibilitySettings() {
  const profile = useProfile();
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <TopBar title="Accessibility" back />

      <Section title="Theme" description="Light and dark work everywhere in the app.">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Theme">
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-[10px] border py-2.5 text-xs font-semibold transition-colors ${
              theme === 'light'
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent)]'
            }`}
          >
            <Sun size={16} strokeWidth={2.5} />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-[10px] border py-2.5 text-xs font-semibold transition-colors ${
              theme === 'dark'
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent)]'
            }`}
          >
            <Moon size={16} strokeWidth={2.5} />
            Dark
          </button>
        </div>
      </Section>

      <Section title="Action color" description="Choose the action color used for buttons and highlights.">
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Action color">
          {ACCENTS.map((accent) => {
            const active = (profile.accentColor || DEFAULT_ACCENT) === accent.id;
            return (
              <button
                key={accent.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => saveProfile({ accentColor: accent.id })}
                aria-label={accent.label}
                title={accent.label}
                className="group flex min-h-14 min-w-14 flex-col items-center gap-1.5 rounded-xl p-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    active ? 'ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--card)]' : ''
                  }`}
                  style={{ background: accent.base }}
                >
                  {active && <Check aria-hidden="true" size={18} strokeWidth={3} className="text-white" />}
                </span>
                <span className={`text-[10px] font-semibold ${active ? 'text-[var(--text)]' : 'text-[var(--text-2)]'}`}>
                  {accent.label}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Text size" description="Scales text across the entire app.">
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Text size">
          {SCALE_OPTIONS.map((o) => {
            const active = Math.abs(profile.fontScale - o.value) < 0.01;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => saveProfile({ fontScale: o.value })}
                className={`min-h-11 rounded-[10px] border py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--card)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                }`}
                style={{ fontSize: `${12 * o.value}px` }}
              >
                Aa
                <div className="text-[10px] mt-0.5 font-normal">{o.label}</div>
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
