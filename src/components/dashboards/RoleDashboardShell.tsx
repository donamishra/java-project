import {
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AppRoute,
  AuthUser,
  UserRole,
} from '../../types/civic';
import { CitizenPanel } from '../citizen/CitizenPanel';
import { OfficerPanel } from '../officer/OfficerPanel';
import { AdminPanel } from '../admin/AdminPanel';

interface RoleDashboardShellProps {
  user: AuthUser;
  requestedRoute: '/citizen/dashboard' | '/officer/dashboard' | '/admin/dashboard';
  onUserUpdated: (user: AuthUser) => void;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

function getExpectedRole(route: RoleDashboardShellProps['requestedRoute']): UserRole {
  if (route === '/admin/dashboard') return 'ADMIN';
  if (route === '/officer/dashboard') return 'OFFICER';
  return 'CITIZEN';
}

function getHomeDashboardRoute(role: UserRole): AppRoute {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'OFFICER') return '/officer/dashboard';
  return '/citizen/dashboard';
}

export function RoleDashboardShell({
  user,
  requestedRoute,
  onUserUpdated,
  onNavigate,
  onLogout,
}: RoleDashboardShellProps) {
  const expectedRole = getExpectedRole(requestedRoute);
  const authorized = user.role === expectedRole;

  if (authorized && expectedRole === 'CITIZEN') {
    return (
      <CitizenPanel
        user={user}
        onUserUpdated={onUserUpdated}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />
    );
  }

  if (authorized && expectedRole === 'OFFICER') {
    return <OfficerPanel user={user} onNavigate={onNavigate} onLogout={onLogout} />;
  }

  if (authorized && expectedRole === 'ADMIN') {
    return <AdminPanel user={user} onNavigate={onNavigate} onLogout={onLogout} />;
  }

  const roleTitle =
    expectedRole === 'ADMIN'
      ? 'Administrator Control Panel'
      : expectedRole === 'OFFICER'
        ? 'Department Officer Workbench'
        : 'Citizen Grievance Portal';

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Sidebar */}
      <aside className="border-b border-slate-200 bg-[#0B1E3B] text-slate-200 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-base font-bold text-white cursor-pointer"
          >
            <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
            <span>CivicShield</span>
          </button>
          <span className="font-mono text-xs text-teal-300">{user.role}</span>
        </div>

        <nav aria-label="Dashboard Navigation" className="space-y-1 p-4">
          <button
            type="button"
            onClick={() => onNavigate(getHomeDashboardRoute(user.role))}
            className="flex w-full items-center gap-2.5 rounded-lg bg-slate-800/80 px-3.5 py-2.5 text-sm font-medium text-white cursor-pointer"
          >
            <LayoutDashboard className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Overview Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800/50 hover:text-white transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Public Portal</span>
          </button>

          {/* Role route verification links so RBAC access boundaries can be tested transparently */}
          <div className="mt-6 border-t border-slate-800 pt-4">
            <p className="px-3.5 text-xs font-medium text-slate-400">Role Route Access</p>
            <div className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => onNavigate('/citizen/dashboard')}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  requestedRoute === '/citizen/dashboard'
                    ? 'bg-teal-900/50 text-teal-200'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Citizen Panel</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/officer/dashboard')}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  requestedRoute === '/officer/dashboard'
                    ? 'bg-teal-900/50 text-teal-200'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Officer Panel</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin/dashboard')}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  requestedRoute === '/admin/dashboard'
                    ? 'bg-teal-900/50 text-teal-200'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin Panel</span>
              </button>
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              CivicShield · {roleTitle}
            </p>
            <h1 className="text-lg font-bold text-slate-900">
              Welcome, {user.fullName}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-medium text-slate-900">{user.email}</p>
              <p className="text-xs text-slate-500">
                {user.departmentName || [user.city, user.pincode].filter(Boolean).join(' · ') || 'Verified Account'}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="p-6 lg:p-8">
          {!authorized && (
            <div
              role="alert"
              className="mx-auto max-w-xl rounded-xl border border-red-200 bg-white p-8 text-center"
            >
              <Lock className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                403 — Access Restricted
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Your signed-in role (<span className="font-mono font-semibold">{user.role}</span>) does not have permission to view{' '}
                <span className="font-mono">{requestedRoute}</span>. Both frontend route guards and backend API middleware block unauthorized role access.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(getHomeDashboardRoute(user.role))}
                className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Return to Your {user.role} Dashboard
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
