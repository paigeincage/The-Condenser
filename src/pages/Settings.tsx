import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ChevronRight,
  Eye,
  FileText,
  Home,
  Languages,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { useExtractionPreference } from '../hooks/useExtractionPreference';
import { useProfile, saveProfile } from '../hooks/useProfile';
import { useAuth } from '../stores/auth';

type AppearanceChoice = 'light' | 'dark' | 'auto';

interface BusinessRow {
  to: string;
  title: string;
  description: string;
  Icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
}

const BUSINESS_ROWS: BusinessRow[] = [
  {
    to: '/settings/organization',
    title: 'Organization & Team',
    description: 'Company workspace, team members & shared sites',
    Icon: Building2,
  },
  {
    to: '/settings/templates',
    title: 'Message & ETA Templates',
    description: 'Reusable Email, SMS, and ETA request templates',
    Icon: FileText,
  },
  {
    to: '/dashboard',
    title: 'Analytics & Overdue',
    description: 'Completion velocity, busiest trades & overdue items',
    Icon: BarChart3,
  },
  {
    to: '/playbooks',
    title: 'Build Playbooks',
    description: '89-day residential construction schedules',
    Icon: BookOpen,
  },
  {
    to: '/trades?tab=directory',
    title: 'Trade Partners',
    description: 'Subcontractor contacts & preferred send channels',
    Icon: Users,
  },
  {
    to: '/settings/communities',
    title: 'Communities & Sites',
    description: 'Subdivisions, addresses, and build stages',
    Icon: Home,
  },
  {
    to: '/settings/field-language',
    title: 'Field Language',
    description: 'Custom jobsite terms routed to trades',
    Icon: Languages,
  },
];

export function Settings() {
  const nav = useNavigate();
  const clearAuth = useAuth((state) => state.clearAuth);
  const authUser = useAuth((state) => state.user);
  const profile = useProfile();
  const { preference, setPreference } = useExtractionPreference();

  const handleLogout = async () => {
    await clearAuth();
    nav('/login', { replace: true });
  };

  const fullName =
    [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
    authUser?.name ||
    'Your Profile';
  const company = profile.companyName || authUser?.company || '';
  const email = profile.email || authUser?.email || '';
  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .map((name) => name[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CM';
  const appearance: AppearanceChoice = profile.themeMode ?? 'auto';
  const notificationSummary = [
    profile.notifySendConfirmations && 'send confirmations',
    profile.notifyDailySummary && 'daily summary',
    profile.notifyWeeklySummary && 'weekly summary',
    profile.notifyStageChanges && 'stage changes',
  ].filter(Boolean);

  const setAppearance = (next: AppearanceChoice) => {
    void saveProfile({ themeMode: next === 'auto' ? undefined : next });
  };

  return (
    <div className="mx-auto max-w-[960px] min-w-0 pb-8">
      <TopBar title="Me" />
      <p className="-mt-4 mb-5 text-[0.8125rem] text-[var(--text-2)]">
        Account, organization, templates &amp; field preferences
      </p>

      <button
        type="button"
        onClick={() => nav('/settings/profile')}
        className="app-card app-card--interactive group mb-6 w-full text-left animate-fade-up"
      >
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full text-base font-bold"
            style={{ background: 'var(--accent)', color: 'white' }}
          >
            {profile.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-bold tracking-[-0.01em] text-[var(--text)]">
              {fullName}
            </div>
            {company && (
              <div className="truncate text-[0.78125rem] text-[var(--text-2)]">
                {company}
              </div>
            )}
            {email && (
              <div className="truncate text-xs text-[var(--text-2)]">
                {email}
              </div>
            )}
          </div>
          <span className="flex min-h-9 items-center rounded-[10px] border border-[var(--border)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors group-hover:border-[var(--accent)] group-hover:text-[var(--accent)]">
            Edit
          </span>
        </div>
      </button>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2 lg:gap-5">
        <section className="min-w-0 animate-fade-up lg:row-span-2">
          <h2 className="mb-2 px-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
            Workspace &amp; Tools
          </h2>
          <div className="app-card !p-0 divide-y divide-[var(--border)] overflow-hidden">
            {BUSINESS_ROWS.map(({ to, title, description, Icon }) => (
              <button
                key={to}
                type="button"
                onClick={() => nav(to)}
                className="group flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--card-2)]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                  <Icon size={18} strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[var(--text)]">
                    {title}
                  </div>
                  <div className="break-words text-xs text-[var(--text-2)]">
                    {description}
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  strokeWidth={2}
                  className="shrink-0 text-[var(--text-3)] transition-colors group-hover:text-[var(--accent)]"
                />
              </button>
            ))}
          </div>
        </section>

        <section className="min-w-0 animate-fade-up">
          <h2 className="mb-2 px-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
            Sending Defaults
          </h2>
          <div className="app-card !p-0 overflow-hidden">
            <div className="flex min-h-[72px] flex-wrap items-center gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-full sm:min-w-[12rem] sm:basis-auto">
                <div className="text-[0.90625rem] font-semibold text-[var(--text)]">
                  Default channel
                </div>
                <div className="text-xs leading-5 text-[var(--text-2)]">
                  Used when a trade partner has no preference
                </div>
              </div>
              <div
                className="flex w-full flex-wrap overflow-hidden rounded-[9px] border border-[var(--border)] sm:w-auto"
                role="group"
                aria-label="Default send channel"
              >
                {(['text', 'email'] as const).map((channel) => (
                  <button
                    key={channel}
                    type="button"
                    onClick={() =>
                      void saveProfile({ defaultSendPreference: channel })
                    }
                    aria-pressed={profile.defaultSendPreference === channel}
                    className={`h-9 flex-1 border-l border-[var(--border)] px-3 text-xs font-semibold capitalize first:border-l-0 sm:flex-none ${
                      profile.defaultSendPreference === channel
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--card)] text-[var(--text-2)] hover:bg-[var(--card-2)]'
                    }`}
                  >
                    {channel}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex min-h-[72px] flex-wrap items-center gap-3 border-t border-[var(--border)] px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-full sm:min-w-[12rem] sm:basis-auto">
                <div className="text-[0.90625rem] font-semibold text-[var(--text)]">
                  Report sorting
                </div>
                <div className="text-xs leading-5 text-[var(--text-2)]">
                  Always runs local rules first; toggle AI safety net for unrecognized layouts
                </div>
              </div>
              <div
                className="flex w-full flex-wrap overflow-hidden rounded-[9px] border border-[var(--border)] sm:w-auto"
                role="group"
                aria-label="Report sorting mode"
              >
                {([
                  ['local-only', 'Local only'],
                  ['local-auto-ai', 'Local + AI'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPreference(value)}
                    aria-pressed={preference === value}
                    className={`h-9 flex-1 border-l border-[var(--border)] px-3 text-xs font-semibold first:border-l-0 sm:flex-none ${
                      preference === value
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--card)] text-[var(--text-2)] hover:bg-[var(--card-2)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="min-w-0 animate-fade-up">
          <h2 className="mb-2 px-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
            App &amp; Privacy
          </h2>
          <div className="app-card !p-0 divide-y divide-[var(--border)] overflow-hidden">
            <div className="flex min-h-[68px] flex-wrap items-center gap-3 px-4 py-3">
              <button
                type="button"
                onClick={() => nav('/settings/accessibility')}
                className="group flex min-w-0 flex-1 basis-full items-center gap-3 text-left sm:min-w-[13rem] sm:basis-auto"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                  <Eye size={18} strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[var(--text)]">
                    Appearance
                  </div>
                  <div className="truncate text-xs text-[var(--text-2)]">
                    Theme, action color, and text size
                  </div>
                </div>
              </button>
              <div
                className="flex w-full flex-wrap overflow-hidden rounded-[9px] border border-[var(--border)] sm:w-auto"
                role="group"
                aria-label="Appearance"
              >
                {(['light', 'dark', 'auto'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setAppearance(choice)}
                    aria-pressed={appearance === choice}
                    className={`h-9 flex-1 border-l border-[var(--border)] px-2.5 text-[0.6875rem] font-semibold capitalize first:border-l-0 sm:flex-none ${
                      appearance === choice
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--card)] text-[var(--text-2)] hover:bg-[var(--card-2)]'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => nav('/settings/notifications')}
              className="group flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--card-2)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                <Bell size={18} strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--text)]">
                  Notifications &amp; Quiet Hours
                </div>
                <div className="truncate text-xs text-[var(--text-2)]">
                  {notificationSummary.length
                    ? `${notificationSummary.length} preference${notificationSummary.length === 1 ? '' : 's'} on`
                    : 'All optional alerts are off'}
                </div>
              </div>
              <ChevronRight
                size={16}
                strokeWidth={2}
                className="shrink-0 text-[var(--text-3)] transition-colors group-hover:text-[var(--accent)]"
              />
            </button>

            <div className="flex items-start gap-3 px-4 py-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--green)]/10 text-[var(--green)]">
                <ShieldCheck size={19} strokeWidth={2} />
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--text)]">
                  Tenant-isolated data
                </div>
                <p className="mt-0.5 text-xs leading-5 text-[var(--text-2)]">
                  Separate device storage per account; signing out clears cached device data cleanly.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--red)] transition-colors hover:border-[var(--red)]/40 hover:bg-[var(--red)]/5"
      >
        <LogOut size={16} strokeWidth={2.5} />
        Sign out
      </button>
    </div>
  );
}
