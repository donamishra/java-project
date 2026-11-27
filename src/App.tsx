import { useCallback, useEffect, useState } from 'react';
import type { AppRoute, AuthUser, UserRole } from './types/civic';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/auth/LoginPage';
import { RegisterPage } from './components/auth/RegisterPage';
import { ForgotPasswordPage } from './components/auth/ForgotPasswordPage';
import { RoleDashboardShell } from './components/dashboards/RoleDashboardShell';
import { apiFetch, clearSessionToken } from './utils/authSession';

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/citizen/dashboard',
  '/officer/dashboard',
  '/admin/dashboard',
]);

function normalizeRoute(pathname: string): AppRoute {
  if (VALID_ROUTES.has(pathname as AppRoute)) {
    return pathname as AppRoute;
  }
  return '/';
}

function getDashboardRouteForRole(role: UserRole): AppRoute {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'OFFICER') return '/officer/dashboard';
  return '/citizen/dashboard';
}

function isProtectedRoute(route: AppRoute): boolean {
  return (
    route === '/citizen/dashboard' ||
    route === '/officer/dashboard' ||
    route === '/admin/dashboard'
  );
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => normalizeRoute(window.location.pathname));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const navigate = useCallback((target: AppRoute) => {
    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function hydrateSession() {
      try {
        const res = await apiFetch('/api/auth/me', { credentials: 'include' });
        if (!res.ok) {
          clearSessionToken();
          if (!cancelled) setUser(null);
          return;
        }
        const payload = await res.json();
        if (!cancelled) {
          setUser(payload.user as AuthUser);
        }
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    }
    void hydrateSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Redirect unauthenticated users away from protected routes, and authenticated users away from login/register
  useEffect(() => {
    if (authChecking) return;

    if (!user && isProtectedRoute(route)) {
      navigate('/login');
      return;
    }

    if (user && (route === '/login' || route === '/register')) {
      navigate(getDashboardRouteForRole(user.role));
    }
  }, [authChecking, user, route, navigate]);

  function handleAuthSuccess(loggedInUser: AuthUser, redirectTo: AppRoute) {
    setUser(loggedInUser);
    navigate(redirectTo);
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      clearSessionToken();
      setUser(null);
      navigate('/login');
    }
  }

  if (authChecking && isProtectedRoute(route)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying session...
      </div>
    );
  }

  if (route === '/login') {
    return <LoginPage onNavigate={navigate} onAuthSuccess={handleAuthSuccess} />;
  }

  if (route === '/register') {
    return <RegisterPage onNavigate={navigate} onAuthSuccess={handleAuthSuccess} />;
  }

  if (route === '/forgot-password') {
    return <ForgotPasswordPage onNavigate={navigate} />;
  }

  if (
    user &&
    (route === '/citizen/dashboard' ||
      route === '/officer/dashboard' ||
      route === '/admin/dashboard')
  ) {
    return (
      <RoleDashboardShell
        user={user}
        requestedRoute={route}
        onUserUpdated={setUser}
        onNavigate={navigate}
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar user={user} onNavigate={navigate} />
      <LandingPage
        onOpenPortalModal={() =>
          navigate(user ? getDashboardRouteForRole(user.role) : '/register')
        }
      />
    </div>
  );
}
