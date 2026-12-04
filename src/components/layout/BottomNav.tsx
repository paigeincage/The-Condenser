import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  Sun,
  UserCircle2,
  WifiOff,
  Wrench,
} from 'lucide-react';

const PRIMARY_TABS = [
  { to: '/', label: 'Today', Icon: Sun, end: true },
  { to: '/sites', label: 'Sites', Icon: Building2, end: false },
  { to: '/punch', label: 'Punch', Icon: ClipboardCheck, end: false },
  { to: '/trades', label: 'Trades', Icon: Wrench, end: false },
  { to: '/me', label: 'Me', Icon: UserCircle2, end: false },
];

const DESKTOP_SECONDARY = [
  { to: '/dashboard', label: 'Analytics', Icon: BarChart3 },
  { to: '/playbooks', label: 'Playbooks', Icon: BookOpen },
];

export function BottomNav() {
  const { pathname } = useLocation();
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (
    pathname === '/login' ||
    pathname === '/signup' ||
    /^\/project\/[^/]+\/walk$/.test(pathname)
  ) {
    return null;
  }

  return (
    <>
      {offline && (
        <div
          role="status"
          className="no-print fixed left-1/2 top-2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--amber)] bg-[var(--card)] px-3 py-1 text-xs font-semibold text-[var(--amber)] shadow-md"
        >
          <WifiOff size={13} />
          Offline mode — showing cached data
        </div>
      )}

      {/* Mobile bottom tab bar (< 1024px) */}
      <nav
        className="app-bottom-nav no-print lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="app-bottom-nav__inner">
          {PRIMARY_TABS.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => {
                const matchAlias =
                  (to === '/sites' && pathname.startsWith('/project/')) ||
                  (to === '/me' && pathname.startsWith('/settings'));
                return `app-bottom-nav__link${
                  isActive || matchAlias ? ' app-bottom-nav__link--active' : ''
                }`;
              }}
            >
              <Icon aria-hidden="true" size={20} strokeWidth={1.85} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Desktop persistent left rail (>= 1024px) */}
      <aside
        className="app-desktop-rail no-print hidden lg:flex"
        aria-label="Primary navigation"
      >
        <div className="border-b border-[var(--border)] px-5 py-4">
          <div className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
            BuildCore
          </div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-[var(--text)]">
            The Condenser
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {PRIMARY_TABS.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => {
                const matchAlias =
                  (to === '/sites' && pathname.startsWith('/project/')) ||
                  (to === '/me' && pathname.startsWith('/settings'));
                return `app-desktop-rail__link${
                  isActive || matchAlias ? ' app-desktop-rail__link--active' : ''
                }`;
              }}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="my-3 border-t border-[var(--border)]" />
          <div className="px-3 pb-1 text-[0.625rem] font-bold uppercase tracking-[0.1em] text-[var(--text-3)]">
            Tools
          </div>
          {DESKTOP_SECONDARY.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `app-desktop-rail__link${
                  isActive ? ' app-desktop-rail__link--active' : ''
                }`
              }
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>

        <div className="border-t border-[var(--border)] px-4 py-3 text-[0.6875rem] text-[var(--text-3)]">
          Built for the field
        </div>
      </aside>
    </>
  );
}
