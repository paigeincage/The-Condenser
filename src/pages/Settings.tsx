import { useNavigate } from 'react-router-dom';
import { useAuth } from '../stores/auth';
import { useProfile } from '../hooks/useProfile';
import {
  User,
  Home,
  MessageSquare,
  Bell,
  Languages,
  Users,
  Eye,
  ChevronRight,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { ThemeToggle } from '../components/layout/ThemeToggle';

interface Row {
  to: string;
  title: string;
  description: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}

interface Group {
  label: string;
  rows: Row[];
}

const GROUPS: Group[] = [
  {
    label: 'You',
    rows: [
      { to: '/settings/profile', title: 'Profile', description: 'Name, company, greeting, and photo', Icon: User },
      { to: '/settings/accessibility', title: 'Accessibility', description: 'Theme, font, size, and contrast', Icon: Eye },
    ],
  },
  {
    label: 'Your Business',
    rows: [
      { to: '/settings/contacts', title: 'Contacts', description: 'Trade partners and send preferences', Icon: Users },
      { to: '/settings/communities', title: 'Communities & Homes', description: 'Neighborhoods, lots, and build stages', Icon: Home },
      { to: '/settings/templates', title: 'Message Templates', description: 'Default email and text wording', Icon: MessageSquare },
      { to: '/settings/field-language', title: 'Field Language', description: 'Terms that auto-route to trades', Icon: Languages },
    ],
  },
  {
    label: 'App',
    rows: [
      { to: '/settings/notifications', title: 'Notifications', description: 'Confirmations, summaries, quiet hours', Icon: Bell },
    ],
  },
];

export function Settings() {
  const nav = useNavigate();
  const clearAuth = useAuth((s) => s.clearAuth);
  const profile = useProfile();

  const handleLogout = async () => {
    await clearAuth();
    nav('/login', { replace: true });
  };

  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Your Profile';
  const initials =
    [profile.firstName, profile.lastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'C';

  return (
    <div className="pb-8">
      <TopBar title="Settings" right={<ThemeToggle />} />
      <p className="-mt-4 mb-5 text-[13px] text-[var(--text-2)]">
        Account, field defaults, and message templates
      </p>

      {/* Profile summary */}
      <button
        onClick={() => nav('/settings/profile')}
        className="app-card app-card--interactive mb-6 w-full text-left group animate-fade-up"
      >
        <div className="flex items-center gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full text-base font-bold"
            style={{ background: 'var(--accent)', color: 'white' }}
          >
            {profile.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="truncate text-base font-bold tracking-[-0.01em] text-[var(--text)]">
              {fullName}
            </div>
            {profile.companyName && (
              <div className="truncate text-xs text-[var(--text-2)]">{profile.companyName}</div>
            )}
            {profile.email && (
              <div className="truncate text-xs text-[var(--text-2)]">{profile.email}</div>
            )}
          </div>
          <span className="flex min-h-9 items-center rounded-[10px] border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text)] transition-colors group-hover:border-[var(--accent)] group-hover:text-[var(--accent)]">
            Edit
          </span>
        </div>
      </button>

      {/* Grouped settings */}
      <div className="space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
        {GROUPS.map((group, gi) => (
          <section key={group.label} className="animate-fade-up" style={{ animationDelay: `${(gi + 1) * 0.06}s` }}>
            <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              {group.label}
            </h2>
            <div className="app-card !p-0 overflow-hidden divide-y divide-[var(--border)]">
              {group.rows.map(({ to, title, description, Icon }) => (
                <button
                  key={to}
                  onClick={() => nav(to)}
                  className="group flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-[var(--card-2)]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)] transition-colors">
                    <Icon size={18} strokeWidth={2} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[var(--text)]">{title}</div>
                    <div className="truncate text-xs text-[var(--text-2)]">{description}</div>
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
        ))}
      </div>

      <section className="mt-6 animate-fade-up">
        <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
          Data &amp; privacy
        </h2>
        <div className="app-card !p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--green)]/10 text-[var(--green)]">
              <ShieldCheck size={19} strokeWidth={2} />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--text)]">Account-isolated offline data</div>
              <p className="mt-0.5 text-xs leading-5 text-[var(--text-2)]">
                Each account has its own device storage. Switching accounts or signing out immediately
                detaches the prior cache and queues it for deletion.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Log out */}
      <button
        onClick={handleLogout}
        className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--red)] transition-colors hover:border-[var(--red)]/40 hover:bg-[var(--red)]/5"
      >
        <LogOut size={16} strokeWidth={2.5} />
        Sign out
      </button>
    </div>
  );
}
