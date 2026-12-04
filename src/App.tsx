import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Toast } from './components/layout/Toast';
import { BottomNav } from './components/layout/BottomNav';
import { SplashScreen } from './components/layout/SplashScreen';
import { useAccessibility } from './hooks/useAccessibility';
import { useTheme } from './hooks/useTheme';
import { useAccentColor } from './hooks/useAccentColor';

import { useAuth } from './stores/auth';

import { Login } from './pages/Login';
import { Signup } from './pages/Signup';
import { Home } from './pages/Home';
import { Sites } from './pages/Sites';
import { Punch } from './pages/Punch';
import { Trades } from './pages/Trades';
import { NewProject } from './pages/NewProject';
import { Project } from './pages/Project';
import { Intake } from './pages/Intake';
import { Contacts } from './pages/Contacts';
import { Settings } from './pages/Settings';
import { Dashboard } from './pages/Dashboard';
import { CameraWalk } from './pages/CameraWalk';
import { ProjectPlaybook } from './pages/ProjectPlaybook';
import { Playbooks } from './pages/Playbooks';
import { ProfileSettings } from './pages/settings/ProfileSettings';
import { OrganizationSettings } from './pages/settings/OrganizationSettings';
import { CommunitiesSettings } from './pages/settings/CommunitiesSettings';
import { TemplatesSettings } from './pages/settings/TemplatesSettings';
import { NotificationsSettings } from './pages/settings/NotificationsSettings';
import { FieldLanguageSettings } from './pages/settings/FieldLanguageSettings';
import { AccessibilitySettings } from './pages/settings/AccessibilitySettings';

const SPLASH_SESSION_KEY = 'condenser_splash_seen_v1';

function RequireAuth() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const sessionEpoch = useAuth((s) => s.sessionEpoch);
  const location = useLocation();
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet key={sessionEpoch ?? user.id} />;
}

function RequireAnonymous() {
  const token = useAuth((state) => state.token);
  const user = useAuth((state) => state.user);
  return token && user ? <Navigate to="/" replace /> : <Outlet />;
}

function AppShell() {
  return (
    <div className="app-shell">
      <Outlet />
    </div>
  );
}

function AppShellWide() {
  return (
    <div className="app-shell-wide">
      <Outlet />
    </div>
  );
}

function AppShellHome() {
  return (
    <div className="app-shell-home">
      <Outlet />
    </div>
  );
}

function LayoutMain({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const hideNav =
    pathname === '/login' ||
    pathname === '/signup' ||
    /^\/project\/[^/]+\/walk$/.test(pathname);
  return (
    <main className={hideNav ? 'pb-8' : 'app-main-with-rail pb-24'}>
      {children}
    </main>
  );
}

export default function App() {
  useAccessibility();
  useTheme();
  useAccentColor();
  const authenticated = useAuth((state) => !!state.token && !!state.user);

  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!showSplash) return;
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Session storage can be unavailable in hardened/private browser modes.
    }
  }, [showSplash]);

  return (
    <BrowserRouter>
      <Toast />
      {showSplash && authenticated && <SplashScreen onDismiss={() => setShowSplash(false)} />}
      <LayoutMain>
        <Routes>
          <Route element={<RequireAnonymous />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route element={<AppShellHome />}>
              <Route path="/" element={<Home />} />
              <Route path="/sites" element={<Sites />} />
              <Route path="/punch" element={<Punch />} />
              <Route path="/trades" element={<Trades />} />
            </Route>
            <Route element={<AppShell />}>
              <Route path="/new" element={<NewProject />} />
              <Route path="/project/:id" element={<Project />} />
              <Route path="/project/:id/walk" element={<CameraWalk />} />
              <Route path="/project/:id/intake" element={<Intake />} />
              <Route path="/contacts" element={<Navigate to="/trades?tab=directory" replace />} />
              <Route path="/me" element={<Settings />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/profile" element={<ProfileSettings />} />
              <Route path="/settings/organization" element={<OrganizationSettings />} />
              <Route path="/settings/communities" element={<CommunitiesSettings />} />
              <Route path="/settings/templates" element={<TemplatesSettings />} />
              <Route path="/settings/notifications" element={<NotificationsSettings />} />
              <Route path="/settings/field-language" element={<FieldLanguageSettings />} />
              <Route path="/settings/contacts" element={<Contacts />} />
              <Route path="/settings/accessibility" element={<AccessibilitySettings />} />
              <Route path="/lots" element={<Navigate to="/sites" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
            <Route element={<AppShellWide />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/playbooks" element={<Playbooks />} />
              <Route path="/project/:id/playbook" element={<ProjectPlaybook />} />
            </Route>
          </Route>
        </Routes>
      </LayoutMain>
      <BottomNav />
    </BrowserRouter>
  );
}
