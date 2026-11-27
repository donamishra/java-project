import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  AuthUser,
  OfficerComplaintRow,
  OfficerDashboardData,
} from '../../types/civic';
import { OfficerComplaintDetailView } from './OfficerComplaintDetail';
import { apiFetch } from '../../utils/authSession';

type OfficerTab = 'dashboard' | 'complaints' | 'detail';

interface OfficerPanelProps {
  user: AuthUser;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export function OfficerPanel({ user, onNavigate, onLogout }: OfficerPanelProps) {
  const [tab, setTab] = useState<OfficerTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Dashboard state
  const [dashData, setDashData] = useState<OfficerDashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);

  // Assigned complaints list state
  const [complaints, setComplaints] = useState<OfficerComplaintRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [sort, setSort] = useState('newest');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    setGlobalError(null);
    try {
      const res = await apiFetch('/api/officer/dashboard', { credentials: 'include' });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load officer dashboard.');
        return;
      }
      setDashData(payload as OfficerDashboardData);
    } catch {
      setGlobalError('Network error while loading officer dashboard.');
    } finally {
      setDashLoading(false);
    }
  }, []);

  const loadAssignedComplaints = useCallback(async () => {
    setListLoading(true);
    setGlobalError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        priority: priorityFilter,
        sort,
      });
      const res = await apiFetch(`/api/officer/complaints?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load assigned complaints.');
        return;
      }
      setComplaints((payload.complaints || []) as OfficerComplaintRow[]);
    } catch {
      setGlobalError('Network error while loading assigned complaints.');
    } finally {
      setListLoading(false);
    }
  }, [search, statusFilter, priorityFilter, sort]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'complaints') {
      void loadAssignedComplaints();
    }
  }, [tab, loadAssignedComplaints]);

  function openComplaint(complaintId: number) {
    setSelectedComplaintId(complaintId);
    setTab('detail');
  }

  async function markNotificationRead(id: number) {
    try {
      await apiFetch(`/api/officer/notifications/${id}/read`, {
        method: 'PATCH',
        credentials: 'include',
      });
      await loadDashboard();
    } catch {
      // ignore non-critical mark read failures
    }
  }

  function switchTab(nextTab: OfficerTab) {
    setTab(nextTab);
    setMobileNavOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Officer Sidebar */}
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
            <span className="font-mono text-xs text-teal-300">OFFICER</span>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle officer navigation menu"
              className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <nav
          aria-label="Officer Workbench Navigation"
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
            <span>Officer Dashboard</span>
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
            <span>Assigned Complaints</span>
          </button>

          <div className="border-t border-slate-800 pt-4">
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
              Field Operations Workbench · {user.departmentName || 'Assigned Municipal Unit'}
            </p>
            <h1 className="text-lg font-bold text-slate-900">Officer {user.fullName}</h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="font-mono text-xs text-slate-900">{user.email}</p>
              <p className="text-xs text-slate-500">ID #{user.id}</p>
            </div>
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

          {/* TAB 1: OFFICER DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              {dashLoading || !dashData ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {/* 4 Live KPI Cards */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Total Assigned Complaints</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {dashData.summary.totalAssigned}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">New Assignments</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                        {dashData.summary.newAssignments}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">In Progress</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                        {dashData.summary.inProgress}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Resolved / Closed</p>
                      <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                        {dashData.summary.resolved}
                      </p>
                    </div>
                  </div>

                  {/* Assigned Queue + Activity/Notifications */}
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="text-sm font-bold text-slate-900">
                          Active Work Orders Assigned to You
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab('complaints')}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          View All Assigned
                        </button>
                      </div>

                      {dashData.assignedComplaints.length === 0 ? (
                        <p className="py-10 text-center text-xs text-slate-500">
                          No active complaints assigned to your account right now.
                        </p>
                      ) : (
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-2 pr-3">ID</th>
                                <th className="py-2 pr-3">Title &amp; Location</th>
                                <th className="py-2 pr-3">Priority</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {dashData.assignedComplaints.map((c) => (
                                <tr key={c.id} className="hover:bg-slate-50">
                                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                                    {c.complaintNumber}
                                  </td>
                                  <td className="py-2.5 pr-3">
                                    <p className="font-medium text-slate-900">{c.title}</p>
                                    <p className="text-slate-500">{c.location}</p>
                                  </td>
                                  <td className="py-2.5 pr-3 font-semibold text-slate-700">
                                    {c.priority}
                                  </td>
                                  <td className="py-2.5 pr-3 font-semibold text-teal-700 whitespace-nowrap">
                                    {c.status.replace(/_/g, ' ')}
                                  </td>
                                  <td className="py-2.5 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => openComplaint(c.id)}
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                                    >
                                      Open
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="space-y-6 lg:col-span-5">
                      {/* Notifications */}
                      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                          <Bell className="h-4 w-4 text-teal-700" aria-hidden="true" />
                          <h2 className="text-sm font-bold text-slate-900">Dispatch Notifications</h2>
                        </div>
                        {dashData.notifications.length === 0 ? (
                          <p className="text-xs text-slate-500">No dispatch alerts yet.</p>
                        ) : (
                          <ul className="space-y-2">
                            {dashData.notifications.map((n) => (
                              <li
                                key={n.id}
                                className={`rounded-lg border p-3 text-xs ${
                                  n.readStatus === 0
                                    ? 'border-teal-200 bg-teal-50/50'
                                    : 'border-slate-200 bg-slate-50'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-semibold text-slate-900">{n.title}</p>
                                  {n.readStatus === 0 && (
                                    <button
                                      type="button"
                                      onClick={() => void markNotificationRead(n.id)}
                                      className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer shrink-0"
                                    >
                                      Mark read
                                    </button>
                                  )}
                                </div>
                                <p className="mt-1 text-slate-600">{n.message}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Recent Activity */}
                      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                        <h2 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                          Your Recent Field Activity
                        </h2>
                        {dashData.recentActivity.length === 0 ? (
                          <p className="text-xs text-slate-500">No field actions recorded yet.</p>
                        ) : (
                          <ul className="space-y-2">
                            {dashData.recentActivity.map((act) => (
                              <li
                                key={act.id}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {act.action}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                    {act.createdAt}
                                  </span>
                                </div>
                                <p className="mt-1 text-slate-600">{act.details}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: ASSIGNED COMPLAINTS LIST */}
          {tab === 'complaints' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Assigned Complaints</h2>
                  <p className="text-xs text-slate-500">
                    Showing complaints actively assigned to {user.fullName}.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search ID, title, area..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <select
                  aria-label="Filter assigned complaints by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ASSIGNED">ASSIGNED</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                  <option value="REOPENED">REOPENED</option>
                </select>

                <select
                  aria-label="Filter assigned complaints by priority"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="URGENT">URGENT</option>
                </select>

                <select
                  aria-label="Sort assigned complaints"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="newest">Newest Assigned</option>
                  <option value="oldest">Oldest Assigned</option>
                  <option value="priority">Highest Priority</option>
                </select>
              </div>

              {listLoading ? (
                <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
              ) : complaints.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-slate-500">
                    No assigned complaints matched your filters.
                  </p>
                  {(search || statusFilter !== 'ALL' || priorityFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('ALL');
                        setPriorityFilter('ALL');
                        setSort('newest');
                      }}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">ID</th>
                        <th className="py-2.5 pr-3">Title &amp; Category</th>
                        <th className="py-2.5 pr-3">Citizen</th>
                        <th className="py-2.5 pr-3">Location</th>
                        <th className="py-2.5 pr-3">Assigned Date</th>
                        <th className="py-2.5 pr-3">Priority</th>
                        <th className="py-2.5 pr-3">Status</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {complaints.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {c.complaintNumber}
                          </td>
                          <td className="py-3 pr-3">
                            <p className="font-medium text-slate-900">{c.title}</p>
                            <p className="text-slate-500">{c.category}</p>
                          </td>
                          <td className="py-3 pr-3 text-slate-700">{c.citizenName}</td>
                          <td className="py-3 pr-3 text-slate-600">{c.location}</td>
                          <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                            {c.assignedAt.slice(0, 10)}
                          </td>
                          <td className="py-3 pr-3 font-semibold text-slate-800">{c.priority}</td>
                          <td className="py-3 pr-3 font-semibold text-teal-700 whitespace-nowrap">
                            {c.status.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openComplaint(c.id)}
                              className="rounded-md border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                            >
                              Open Work Order
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: WORK ORDER DETAIL */}
          {tab === 'detail' && selectedComplaintId !== null && (
            <OfficerComplaintDetailView
              complaintId={selectedComplaintId}
              onBack={() => setTab('complaints')}
              onToast={showToast}
              onDataChanged={() => {
                void loadDashboard();
                void loadAssignedComplaints();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
