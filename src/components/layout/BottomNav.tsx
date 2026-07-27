import { NavLink, useLocation } from 'react-router-dom';
import { Home, LayoutDashboard, Settings } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

export function BottomNav() {
  const { pathname } = useLocation();
  if (
    pathname === '/login' ||
    pathname === '/signup' ||
    /^\/project\/[^/]+\/walk$/.test(pathname)
  ) return null;

  return (
    <nav className="app-bottom-nav" aria-label="Primary navigation">
      <div className="app-bottom-nav__inner">
        {tabs.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `app-bottom-nav__link${isActive ? ' app-bottom-nav__link--active' : ''}`
            }
          >
            <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
