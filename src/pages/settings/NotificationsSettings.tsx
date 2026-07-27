import { TopBar } from '../../components/layout/TopBar';
import { useProfile, saveProfile } from '../../hooks/useProfile';
import { Toggle, Section } from '../../components/settings/SettingsField';

export function NotificationsSettings() {
  const profile = useProfile();

  return (
    <div>
      <TopBar title="Notifications" back />

      <Section title="Alerts">
        <Toggle
          label="Send confirmations"
          hint="Tell me when an email or text is delivered"
          checked={profile.notifySendConfirmations}
          onChange={(v) => saveProfile({ notifySendConfirmations: v })}
        />
        <Toggle
          label="Daily summary"
          hint='e.g. "You sent 5 punch lists today"'
          checked={profile.notifyDailySummary}
          onChange={(v) => saveProfile({ notifyDailySummary: v })}
        />
        <Toggle
          label="Weekly summary"
          hint='e.g. "This week: 22 punch lists across 9 homes"'
          checked={profile.notifyWeeklySummary}
          onChange={(v) => saveProfile({ notifyWeeklySummary: v })}
        />
        <Toggle
          label="Stage change alerts"
          hint="Notify when a home moves to a new build stage"
          checked={profile.notifyStageChanges}
          onChange={(v) => saveProfile({ notifyStageChanges: v })}
        />
      </Section>

      <Section title="Quiet hours" description="Texts won't be sent during this window.">
        <Toggle
          label="Enable quiet hours"
          checked={profile.quietHoursEnabled}
          onChange={(v) => saveProfile({ quietHoursEnabled: v })}
        />
        {profile.quietHoursEnabled && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <div className="mb-1.5 text-sm font-semibold text-[var(--text)]">Start</div>
              <input
                type="time"
                value={profile.quietHoursStart}
                onChange={(e) => saveProfile({ quietHoursStart: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
              />
            </label>
            <label className="block">
              <div className="mb-1.5 text-sm font-semibold text-[var(--text)]">End</div>
              <input
                type="time"
                value={profile.quietHoursEnd}
                onChange={(e) => saveProfile({ quietHoursEnd: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
              />
            </label>
          </div>
        )}
      </Section>
    </div>
  );
}
