import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardList,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AdminActivityLogRow,
  AdminComplaintRow,
  AdminDashboardData,
  AdminLookupData,
  AppRoute,
  AuthUser,
} from '../../types/civic';
import { AdminCharts } from './AdminCharts';
import { AdminComplaintDetailView } from './AdminComplaintDetail';
import { AdminCommunicationCenter } from './AdminCommunicationCenter';
import { AdminCitizenManager } from './AdminCitizenManager';
import { AdminDepartmentManager } from './AdminDepartmentManager';
import { AdminOfficerManager } from './AdminOfficerManager';
import { AdminAnalyticsReports } from './AdminAnalyticsReports';
import { AdminServiceRequestManager } from './AdminServiceRequestManager';
import { AdminNotificationCenter } from './AdminNotificationCenter';
import { apiFetch } from '../../utils/authSession';

type AdminTab =
  | 'dashboard'
  | 'complaints'
  | 'detail'
  | 'analytics'
  | 'service-requests'
  | 'notifications'
  | 'departments'
  | 'officers'
  | 'communications'
  | 'citizens'
  | 'logs';

interface AdminPanelProps {
  user: AuthUser;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

const CATEGORIES = [
  'ALL',
  'Damaged roads and potholes',
  'Streetlights not working',
  'Garbage collection problems',
  'Water supply issues',
  'Water leakage',
  'Drainage and sewer problems',
  'Public property damage',
  'Pollution and cleanliness issues',
  'Other civic problems',
];

const STATUSES = [
  'ALL',
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'REOPENED',
];

export function AdminPanel({ user, onNavigate, onLogout }: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);
  const [inspectCitizenId, setInspectCitizenId] = useState<number | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Dashboard + Lookups
  const [dashData, setDashData] = useState<AdminDashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [lookups, setLookups] = useState<AdminLookupData>({ departments: [], officers: [] });

  // All Complaints Management
  const [complaints, setComplaints] = useState<AdminComplaintRow[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [compSearch, setCompSearch] = useState('');
  const [compStatus, setCompStatus] = useState('ALL');
  const [compCategory, setCompCategory] = useState('ALL');
  const [compPriority, setCompPriority] = useState('ALL');
  const [compDept, setCompDept] = useState('ALL');
  const [compSort, setCompSort] = useState('newest');
  const [compPage, setCompPage] = useState(1);
  const [compPagination, setCompPagination] = useState({
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
  });

  // Activity Logs
  const [logs, setLogs] = useState<AdminActivityLogRow[]>([]);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableEntityTypes, setAvailableEntityTypes] = useState<string[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logAction, setLogAction] = useState('ALL');
  const [logEntityType, setLogEntityType] = useState('ALL');
  const [logDateFrom, setLogDateFrom] = useState('');
  const [logDateTo, setLogDateTo] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [logPagination, setLogPagination] = useState({
    page: 1,
    pageSize: 20,
    totalCount: 0,
    totalPages: 1,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadDashboardAndLookups = useCallback(async () => {
    setDashLoading(true);
    setGlobalError(null);
    try {
      const [dashRes, lookRes] = await Promise.all([
        apiFetch('/api/admin/dashboard', { credentials: 'include' }),
        apiFetch('/api/admin/lookups', { credentials: 'include' }),
      ]);
      const dashPayload = await dashRes.json();
      if (!dashRes.ok) {
        setGlobalError(dashPayload.error || 'Unable to load admin dashboard.');
        return;
      }
      setDashData(dashPayload as AdminDashboardData);
      if (lookRes.ok) {
        setLookups((await lookRes.json()) as AdminLookupData);
      }
    } catch {
      setGlobalError('Network error while loading admin workspace.');
    } finally {
      setDashLoading(false);
    }
  }, []);

  const loadComplaints = useCallback(async () => {
    setComplaintsLoading(true);
    setGlobalError(null);
    try {
      const params = new URLSearchParams({
        search: compSearch,
        status: compStatus,
        category: compCategory,
        priority: compPriority,
        departmentId: compDept,
        sort: compSort,
        page: String(compPage),
        pageSize: '10',
      });
      const res = await apiFetch(`/api/admin/complaints?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load complaints.');
        return;
      }
      setComplaints((payload.complaints || []) as AdminComplaintRow[]);
      if (payload.pagination) setCompPagination(payload.pagination);
    } catch {
      setGlobalError('Network error while loading complaints.');
    } finally {
      setComplaintsLoading(false);
    }
  }, [compSearch, compStatus, compCategory, compPriority, compDept, compSort, compPage]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setGlobalError(null);
    try {
      const params = new URLSearchParams({
        search: logSearch,
        action: logAction,
        entityType: logEntityType,
        dateFrom: logDateFrom,
        dateTo: logDateTo,
        page: String(logPage),
        pageSize: '20',
      });
      const res = await apiFetch(`/api/admin/activity-logs?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load activity logs.');
        return;
      }
      setLogs((payload.logs || []) as AdminActivityLogRow[]);
      setAvailableActions((payload.availableActions || []) as string[]);
      setAvailableEntityTypes((payload.availableEntityTypes || []) as string[]);
      if (payload.pagination) setLogPagination(payload.pagination);
    } catch {
      setGlobalError('Network error while loading activity logs.');
    } finally {
      setLogsLoading(false);
    }
  }, [logSearch, logAction, logEntityType, logDateFrom, logDateTo, logPage]);

  useEffect(() => {
    void loadDashboardAndLookups();
  }, [loadDashboardAndLookups]);

  useEffect(() => {
    if (tab === 'complaints') void loadComplaints();
    if (tab === 'logs') void loadLogs();
  }, [tab, loadComplaints, loadLogs]);

  function openComplaintDetail(id: number) {
    setSelectedComplaintId(id);
    setTab('detail');
  }

  function openCitizenInspector(citizenId: number) {
    setInspectCitizenId(citizenId);
    setTab('citizens');
  }

  const unreadMessages = dashData?.summary.unreadMessages ?? 0;
  const unreadNotifications = dashData?.summary.unreadNotifications ?? 0;

  function switchTab(nextTab: AdminTab) {
    setTab(nextTab);
    setMobileNavOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Admin Sidebar */}
      <aside className="border-b border-slate-200 bg-[#0B1E3B] text-slate-200 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-base font-bold text-white cursor-pointer"
          >
            <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
            <span>CivicShield</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-teal-300">ADMIN</span>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle admin navigation menu"
              className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <nav
          aria-label="Admin Control Navigation"
          className={`${mobileNavOpen ? 'block' : 'hidden'} space-y-1 p-4 lg:block`}
        >
          <button
            type="button"
            onClick={() => switchTab('dashboard')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'dashboard'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <LayoutDashboard className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('complaints')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'complaints' || tab === 'detail'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <ClipboardList className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>All Complaints</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('analytics')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'analytics'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <BarChart3 className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Analytics &amp; Reports</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('service-requests')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'service-requests'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Wrench className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Service Requests</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('communications')}
            className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'communications'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 text-teal-400" aria-hidden="true" />
              <span>Communications</span>
            </span>
            {unreadMessages > 0 && (
              <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                {unreadMessages}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => switchTab('notifications')}
            className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'notifications'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-teal-400" aria-hidden="true" />
              <span>Notifications</span>
            </span>
            {unreadNotifications > 0 && (
              <span className="font-mono text-xs font-bold text-teal-300 tabular-nums">
                {unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => switchTab('departments')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'departments'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Building2 className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Departments</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('officers')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'officers'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <UserCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Officers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setInspectCitizenId(null);
              switchTab('citizens');
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'citizens'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Users className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Citizen Management</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('logs')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'logs'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Activity className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Activity Logs</span>
          </button>

          <div className="pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public Portal</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Municipal Grievance Command Center
            </p>
            <h1 className="text-lg font-bold text-slate-900">Administrator: {user.fullName}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchTab('notifications')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Notifications ({unreadNotifications})
            </button>
            <button
              type="button"
              onClick={() => switchTab('communications')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Unread Messages ({unreadMessages})
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="p-6 lg:p-8 space-y-6">
          {toast && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {globalError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>{globalError}</span>
            </div>
          )}

          {/* TAB 1: DASHBOARD (12 Live KPIs + 4 Charts + Quick Feeds) */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              {dashLoading || !dashData ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {/* 12 Database KPI Cards */}
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Total Citizens</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {dashData.summary.totalCitizens}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Total Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {dashData.summary.totalComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">New Complaints (Submitted)</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-sky-700 tabular-nums">
                        {dashData.summary.newComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Pending Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                        {dashData.summary.pendingComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">In-Progress Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                        {dashData.summary.inProgressComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Resolved &amp; Closed</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                        {dashData.summary.resolvedComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Rejected Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-red-700 tabular-nums">
                        {dashData.summary.rejectedComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Reopened Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-orange-700 tabular-nums">
                        {dashData.summary.reopenedComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Urgent Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-rose-700 tabular-nums">
                        {dashData.summary.urgentComplaints}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Unread Citizen Messages</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                        {dashData.summary.unreadMessages}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Total Active Officers</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {dashData.summary.totalOfficers}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">Total Departments</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {dashData.summary.totalDepartments}
                      </p>
                    </div>
                  </div>

                  {/* 4 Charts */}
                  <AdminCharts charts={dashData.charts} />

                  {/* Recent Complaints & Recent Logs */}
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="text-sm font-bold text-slate-900">Recent Incoming Complaints</h2>
                        <button
                          type="button"
                          onClick={() => setTab('complaints')}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          Manage All Complaints
                        </button>
                      </div>
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2 pr-3">ID</th>
                              <th className="py-2 pr-3">Citizen</th>
                              <th className="py-2 pr-3">Title</th>
                              <th className="py-2 pr-3">Priority</th>
                              <th className="py-2 pr-3">Status</th>
                              <th className="py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dashData.recentComplaints.map((c) => (
                              <tr key={c.id} className="hover:bg-slate-50">
                                <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                                  {c.complaintNumber}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-700">{c.citizenName}</td>
                                <td className="py-2.5 pr-3 text-slate-800">{c.title}</td>
                                <td className="py-2.5 pr-3 font-semibold text-slate-700">
                                  {c.priority}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-teal-700">
                                  {c.status.replace(/_/g, ' ')}
                                </td>
                                <td className="py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => openComplaintDetail(c.id)}
                                    className="font-semibold text-[#0B1E3B] hover:underline cursor-pointer"
                                  >
                                    Review
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="text-sm font-bold text-slate-900">Recent Audit Activity</h2>
                        <button
                          type="button"
                          onClick={() => setTab('logs')}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          Full Audit Log
                        </button>
                      </div>
                      <ul className="mt-3 space-y-2.5">
                        {dashData.recentActivity.map((log) => (
                          <li
                            key={log.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900">
                                {log.action}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {log.createdAt}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-600">{log.details}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: ALL COMPLAINTS MANAGEMENT */}
          {tab === 'complaints' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">All Public Complaints</h2>
                  <p className="text-xs text-slate-500">
                    Showing all citizen-submitted grievances ({compPagination.totalCount} total).
                  </p>
                </div>
              </div>

              {/* Search, Filters, Sorting */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={compSearch}
                    onChange={(e) => {
                      setCompSearch(e.target.value);
                      setCompPage(1);
                    }}
                    placeholder="Search ID, title, citizen, email, mobile, location..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <select
                  aria-label="Filter complaints by status"
                  value={compStatus}
                  onChange={(e) => {
                    setCompStatus(e.target.value);
                    setCompPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s === 'ALL' ? 'All Statuses' : s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter complaints by category"
                  value={compCategory}
                  onChange={(e) => {
                    setCompCategory(e.target.value);
                    setCompPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter complaints by department"
                  value={compDept}
                  onChange={(e) => {
                    setCompDept(e.target.value);
                    setCompPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="ALL">All Departments</option>
                  <option value="UNASSIGNED">Unassigned Only</option>
                  {lookups.departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>

                <div className="flex gap-2">
                  <select
                    aria-label="Filter complaints by priority"
                    value={compPriority}
                    onChange={(e) => {
                      setCompPriority(e.target.value);
                      setCompPage(1);
                    }}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900"
                  >
                    <option value="ALL">Priority</option>
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>

                  <select
                    aria-label="Sort complaints"
                    value={compSort}
                    onChange={(e) => {
                      setCompSort(e.target.value);
                      setCompPage(1);
                    }}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="priority">Priority</option>
                    <option value="status">Status</option>
                  </select>
                </div>
              </div>

              {complaintsLoading ? (
                <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
              ) : complaints.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-slate-500">No complaints matched your filters.</p>
                  {(compSearch ||
                    compStatus !== 'ALL' ||
                    compCategory !== 'ALL' ||
                    compPriority !== 'ALL' ||
                    compDept !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompSearch('');
                        setCompStatus('ALL');
                        setCompCategory('ALL');
                        setCompPriority('ALL');
                        setCompDept('ALL');
                        setCompSort('newest');
                        setCompPage(1);
                      }}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Clear Complaint Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">Complaint ID</th>
                          <th className="py-2.5 pr-3">Citizen</th>
                          <th className="py-2.5 pr-3">Contact</th>
                          <th className="py-2.5 pr-3">Title &amp; Category</th>
                          <th className="py-2.5 pr-3">Location</th>
                          <th className="py-2.5 pr-3">Date</th>
                          <th className="py-2.5 pr-3">Priority</th>
                          <th className="py-2.5 pr-3">Dept / Officer</th>
                          <th className="py-2.5 pr-3">Status</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {complaints.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-3 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {c.complaintNumber}
                            </td>
                            <td className="py-3 pr-3 font-medium text-slate-900">
                              {c.citizenName}
                            </td>
                            <td className="py-3 pr-3 text-slate-600">
                              <p className="font-mono">{c.citizenEmail}</p>
                              <p className="font-mono">{c.citizenMobile}</p>
                            </td>
                            <td className="py-3 pr-3">
                              <p className="font-medium text-slate-900">{c.title}</p>
                              <p className="text-slate-500">{c.category}</p>
                            </td>
                            <td className="py-3 pr-3 text-slate-600">{c.location}</td>
                            <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                              {c.submittedAt.slice(0, 10)}
                            </td>
                            <td className="py-3 pr-3 font-semibold text-slate-800">{c.priority}</td>
                            <td className="py-3 pr-3 text-slate-700">
                              <p>{c.departmentName || 'Unassigned'}</p>
                              <p className="text-slate-500">
                                {c.assignedOfficerName || 'No officer'}
                              </p>
                            </td>
                            <td className="py-3 pr-3 font-semibold text-teal-700 whitespace-nowrap">
                              {c.status.replace(/_/g, ' ')}
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openComplaintDetail(c.id)}
                                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                View &amp; Manage
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
                    <span className="font-mono tabular-nums">
                      Page {compPagination.page} of {compPagination.totalPages} ({compPagination.totalCount} total)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={compPagination.page <= 1}
                        onClick={() => setCompPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={compPagination.page >= compPagination.totalPages}
                        onClick={() =>
                          setCompPage((p) => Math.min(compPagination.totalPages, p + 1))
                        }
                        className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: COMPLAINT DETAIL & ACTIONS */}
          {tab === 'detail' && selectedComplaintId !== null && (
            <AdminComplaintDetailView
              complaintId={selectedComplaintId}
              lookups={lookups}
              onBack={() => setTab('complaints')}
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
              onInspectCitizen={openCitizenInspector}
            />
          )}

          {/* TAB 3B: ANALYTICS, MAP, FEEDBACK & REPORTS */}
          {tab === 'analytics' && (
            <AdminAnalyticsReports
              lookups={lookups}
              onToast={showToast}
              onOpenComplaint={openComplaintDetail}
            />
          )}

          {/* TAB 3C: SERVICE REQUESTS */}
          {tab === 'service-requests' && (
            <AdminServiceRequestManager
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
            />
          )}

          {/* TAB 4: CITIZEN COMMUNICATION CENTER */}
          {tab === 'communications' && (
            <AdminCommunicationCenter
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
              onOpenComplaint={openComplaintDetail}
            />
          )}

          {/* TAB 4B: NOTIFICATIONS CENTER */}
          {tab === 'notifications' && (
            <AdminNotificationCenter
              onOpenComplaint={openComplaintDetail}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
            />
          )}

          {/* TAB 5: DEPARTMENT MANAGEMENT */}
          {tab === 'departments' && (
            <AdminDepartmentManager
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
              onViewDepartmentComplaints={(departmentId) => {
                setCompDept(String(departmentId));
                setCompPage(1);
                setTab('complaints');
              }}
            />
          )}

          {/* TAB 6: OFFICER MANAGEMENT */}
          {tab === 'officers' && (
            <AdminOfficerManager
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
              onOpenComplaint={openComplaintDetail}
            />
          )}

          {/* TAB 7: CITIZEN MANAGEMENT */}
          {tab === 'citizens' && (
            <AdminCitizenManager
              initialCitizenId={inspectCitizenId}
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboardAndLookups();
              }}
              onOpenComplaint={openComplaintDetail}
            />
          )}

          {/* TAB 8: ACTIVITY LOGS */}
          {tab === 'logs' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="border-b border-slate-200 pb-4 space-y-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Administrative Activity Logs</h2>
                  <p className="text-xs text-slate-500">
                    Immutable audit trail of verifications, rejections, status/priority changes, assignments, service requests, and report exports.
                  </p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => {
                      setLogSearch(e.target.value);
                      setLogPage(1);
                    }}
                    placeholder="Search logs or actor email..."
                    className="lg:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                  <select
                    aria-label="Filter logs by action"
                    value={logAction}
                    onChange={(e) => {
                      setLogAction(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="ALL">All Actions</option>
                    {availableActions.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter logs by entity type"
                    value={logEntityType}
                    onChange={(e) => {
                      setLogEntityType(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="ALL">All Entities</option>
                    {availableEntityTypes.map((et) => (
                      <option key={et} value={et}>
                        {et}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    aria-label="Filter logs from date"
                    value={logDateFrom}
                    onChange={(e) => {
                      setLogDateFrom(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                  />
                  <input
                    type="date"
                    aria-label="Filter logs to date"
                    value={logDateTo}
                    onChange={(e) => {
                      setLogDateTo(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              {logsLoading ? (
                <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
              ) : logs.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-slate-500">No activity logs matched your filter.</p>
                  {(logSearch ||
                    logAction !== 'ALL' ||
                    logEntityType !== 'ALL' ||
                    logDateFrom ||
                    logDateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogSearch('');
                        setLogAction('ALL');
                        setLogEntityType('ALL');
                        setLogDateFrom('');
                        setLogDateTo('');
                        setLogPage(1);
                      }}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Clear Log Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">Timestamp</th>
                          <th className="py-2.5 pr-3">Action</th>
                          <th className="py-2.5 pr-3">Actor</th>
                          <th className="py-2.5 pr-3">Entity</th>
                          <th className="py-2.5">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                              {log.createdAt}
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                              {log.action}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-700">
                              {log.actorName}
                              {log.actorEmail ? ` (${log.actorEmail})` : ''}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-600">
                              {log.entityType}
                              {log.entityId ? ` #${log.entityId}` : ''}
                            </td>
                            <td className="py-2.5 text-slate-700">{log.details || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
                    <span className="font-mono tabular-nums">
                      Page {logPagination.page} of {logPagination.totalPages} ({logPagination.totalCount} records)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={logPagination.page <= 1}
                        onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={logPagination.page >= logPagination.totalPages}
                        onClick={() => setLogPage((p) => Math.min(logPagination.totalPages, p + 1))}
                        className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
