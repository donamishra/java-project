import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  FilePlus2,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  AuthUser,
  CitizenComplaintSummary,
  CitizenDashboardData,
  CitizenMessageItem,
  CitizenNotificationItem,
} from '../../types/civic';
import { CitizenStatusChart } from './CitizenStatusChart';
import { SubmitComplaintForm } from './SubmitComplaintForm';
import { CitizenComplaintDetailView } from './CitizenComplaintDetailView';
import { CitizenServiceRequests } from './CitizenServiceRequests';
import { apiFetch, setSessionToken } from '../../utils/authSession';

type CitizenTab =
  | 'dashboard'
  | 'submit'
  | 'complaints'
  | 'detail'
  | 'service-requests'
  | 'messages'
  | 'notifications'
  | 'profile';

interface CitizenPanelProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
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

export function CitizenPanel({
  user,
  onUserUpdated,
  onNavigate,
  onLogout,
}: CitizenPanelProps) {
  const [tab, setTab] = useState<CitizenTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);

  // Dashboard state
  const [dashData, setDashData] = useState<CitizenDashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // My Complaints state
  const [complaints, setComplaints] = useState<CitizenComplaintSummary[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('newest');

  // Messages state
  const [messages, setMessages] = useState<CitizenMessageItem[]>([]);
  const [msgSearch, setMsgSearch] = useState('');
  const [msgTypeFilter, setMsgTypeFilter] = useState('ALL');
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgComplaintId, setMsgComplaintId] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgSuccess, setMsgSuccess] = useState<string | null>(null);

  // Notifications state
  const [notifications, setNotifications] = useState<CitizenNotificationItem[]>([]);

  // Profile state
  const [profileForm, setProfileForm] = useState({
    fullName: user.fullName,
    mobile: user.mobile,
    address: user.address || '',
    city: user.city || '',
    pincode: user.pincode || '',
  });
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change state
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdStatus, setPwdStatus] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    setGlobalError(null);
    try {
      const res = await apiFetch('/api/citizen/dashboard', { credentials: 'include' });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load dashboard.');
        return;
      }
      setDashData(payload as CitizenDashboardData);
    } catch {
      setGlobalError('Network error while loading dashboard.');
    } finally {
      setDashLoading(false);
    }
  }, []);

  const loadMyComplaints = useCallback(async () => {
    setComplaintsLoading(true);
    setGlobalError(null);
    try {
      const params = new URLSearchParams({
        search: searchTerm,
        category: filterCategory,
        status: filterStatus,
        priority: filterPriority,
        sort: sortOrder,
      });
      const res = await apiFetch(`/api/citizen/complaints?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to load complaints.');
        return;
      }
      setComplaints((payload.complaints || []) as CitizenComplaintSummary[]);
    } catch {
      setGlobalError('Network error while loading complaints.');
    } finally {
      setComplaintsLoading(false);
    }
  }, [searchTerm, filterCategory, filterStatus, filterPriority, sortOrder]);

  const loadMessages = useCallback(async () => {
    setMessagesLoading(true);
    try {
      const msgParams = new URLSearchParams({
        search: msgSearch,
        messageType: msgTypeFilter,
      });
      const [msgRes, compRes] = await Promise.all([
        apiFetch(`/api/citizen/messages?${msgParams.toString()}`, { credentials: 'include' }),
        apiFetch('/api/citizen/complaints', { credentials: 'include' }),
      ]);
      if (msgRes.ok) {
        const d = await msgRes.json();
        setMessages((d.messages || []) as CitizenMessageItem[]);
      }
      if (compRes.ok) {
        const c = await compRes.json();
        setComplaints((c.complaints || []) as CitizenComplaintSummary[]);
      }
    } catch {
      setGlobalError('Network error while loading messages.');
    } finally {
      setMessagesLoading(false);
    }
  }, [msgSearch, msgTypeFilter]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch('/api/citizen/notifications', { credentials: 'include' });
      if (res.ok) {
        const d = await res.json();
        setNotifications((d.notifications || []) as CitizenNotificationItem[]);
      }
    } catch {
      setGlobalError('Network error while loading notifications.');
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'complaints') void loadMyComplaints();
    if (tab === 'messages') void loadMessages();
    if (tab === 'notifications') void loadNotifications();
  }, [tab, loadMyComplaints, loadMessages, loadNotifications]);

  function openComplaintDetail(id: number) {
    setSelectedComplaintId(id);
    setTab('detail');
  }

  async function handleMarkRead(id: number) {
    await apiFetch(`/api/citizen/notifications/${id}/read`, {
      method: 'PATCH',
      credentials: 'include',
    });
    await Promise.all([loadNotifications(), loadDashboard()]);
  }

  async function handleMarkAllRead() {
    await apiFetch('/api/citizen/notifications/read-all', {
      method: 'POST',
      credentials: 'include',
    });
    await Promise.all([loadNotifications(), loadDashboard()]);
  }

  async function handleSendGeneralMessage(e: FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    setMsgSuccess(null);

    if (msgSubject.trim().length < 4 || msgBody.trim().length < 10) {
      setGlobalError('Enter a subject (4+ chars) and detailed message (10+ chars).');
      return;
    }

    setSendingMsg(true);
    try {
      const res = await apiFetch('/api/citizen/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          subject: msgSubject.trim(),
          message: msgBody.trim(),
          complaintId: msgComplaintId || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to send message.');
        return;
      }
      setMsgSubject('');
      setMsgBody('');
      setMsgComplaintId('');
      setMsgSuccess('Message delivered to Municipal Administration.');
      await loadMessages();
    } catch {
      setGlobalError('Network error while sending message.');
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    setProfileStatus(null);
    setSavingProfile(true);
    try {
      const res = await apiFetch('/api/citizen/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(profileForm),
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to update profile.');
        return;
      }
      onUserUpdated(payload.user as AuthUser);
      setProfileStatus('Personal profile updated successfully.');
    } catch {
      setGlobalError('Network error while updating profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    setPwdStatus(null);
    setSavingPwd(true);
    try {
      const res = await apiFetch('/api/citizen/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(pwdForm),
      });
      const payload = await res.json();
      if (!res.ok) {
        setGlobalError(payload.error || 'Unable to update password.');
        return;
      }
      if (typeof payload.sessionToken === 'string') {
        setSessionToken(payload.sessionToken);
      }
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdStatus('Password changed securely.');
    } catch {
      setGlobalError('Network error while changing password.');
    } finally {
      setSavingPwd(false);
    }
  }

  const unreadCount = dashData?.summary.unreadNotifications ?? 0;

  function switchTab(nextTab: CitizenTab) {
    setTab(nextTab);
    setMobileNavOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Sidebar */}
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
            <span className="font-mono text-xs text-teal-300">CITIZEN</span>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle citizen navigation menu"
              className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <nav
          aria-label="Citizen Panel Navigation"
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
            onClick={() => switchTab('submit')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'submit'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <FilePlus2 className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Submit Complaint</span>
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
            <ListChecks className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>My Complaints</span>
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
            onClick={() => switchTab('messages')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'messages'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <MessageSquare className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Messages</span>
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
            {unreadCount > 0 && (
              <span className="font-mono text-xs font-bold text-teal-300 tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => switchTab('profile')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'profile'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <UserCog className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <span>Profile &amp; Security</span>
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

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Citizen Grievance Portal</p>
            <h1 className="text-lg font-bold text-slate-900">Welcome, {user.fullName}</h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTab('submit')}
              className="rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              New Complaint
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

        <main className="p-6 lg:p-8">
          {globalError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>{globalError}</span>
            </div>
          )}

          {/* TAB 1: DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              {dashLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-busy="true">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
                  ))}
                </div>
              ) : (
                dashData && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                      <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-xs font-medium text-slate-500">Total Complaints</p>
                        <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                          {dashData.summary.total}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-xs font-medium text-slate-500">Pending</p>
                        <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                          {dashData.summary.pending}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-xs font-medium text-slate-500">In Progress</p>
                        <p className="mt-2 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                          {dashData.summary.inProgress}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-xs font-medium text-slate-500">Resolved &amp; Closed</p>
                        <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                          {dashData.summary.resolved}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-xs font-medium text-slate-500">Reopened</p>
                        <p className="mt-2 font-mono text-2xl font-bold text-orange-700 tabular-nums">
                          {dashData.summary.reopened}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-12">
                      <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                        <h2 className="mb-4 border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
                          Complaint Status Breakdown
                        </h2>
                        <CitizenStatusChart breakdown={dashData.statusBreakdown} />
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                          <h2 className="text-base font-bold text-slate-900">Recent Complaints</h2>
                          <button
                            type="button"
                            onClick={() => setTab('complaints')}
                            className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                          >
                            View All
                          </button>
                        </div>

                        {dashData.recentComplaints.length === 0 ? (
                          <div className="py-10 text-center">
                            <p className="text-sm text-slate-500">
                              You have not submitted any complaints yet.
                            </p>
                            <button
                              type="button"
                              onClick={() => setTab('submit')}
                              className="mt-3 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                            >
                              Submit Your First Complaint
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead>
                                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                                  <th className="py-2 pr-3">ID</th>
                                  <th className="py-2 pr-3">Title</th>
                                  <th className="py-2 pr-3">Status</th>
                                  <th className="py-2 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {dashData.recentComplaints.map((c) => (
                                  <tr key={c.id} className="hover:bg-slate-50">
                                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-900">
                                      {c.complaintNumber}
                                    </td>
                                    <td className="py-2.5 pr-3 text-slate-800">{c.title}</td>
                                    <td className="py-2.5 pr-3 text-xs font-medium text-teal-700">
                                      {c.status.replace(/_/g, ' ')}
                                    </td>
                                    <td className="py-2.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() => openComplaintDetail(c.id)}
                                        className="text-xs font-semibold text-[#0B1E3B] hover:underline cursor-pointer"
                                      >
                                        Track
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h2 className="text-base font-bold text-slate-900">Recent Notifications</h2>
                        <button
                          type="button"
                          onClick={() => setTab('notifications')}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          Manage Notifications
                        </button>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {dashData.notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-lg border p-3.5 ${
                              n.readStatus === 0
                                ? 'border-teal-200 bg-teal-50/40'
                                : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                            <p className="mt-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              {n.createdAt}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )
              )}
            </div>
          )}

          {/* TAB 2: SUBMIT COMPLAINT */}
          {tab === 'submit' && (
            <SubmitComplaintForm
              user={user}
              onSubmitted={(complaintId) => {
                void loadDashboard();
                openComplaintDetail(complaintId);
              }}
            />
          )}

          {/* TAB 3: MY COMPLAINTS */}
          {tab === 'complaints' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">My Complaints</h2>
                  <p className="text-xs text-slate-500">
                    Showing only grievances submitted by your account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('submit')}
                  className="rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  + File Complaint
                </button>
              </div>

              {/* Search, Filters & Sort */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="relative lg:col-span-2">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by ID, title, or location..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <select
                  aria-label="Filter by category"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s === 'ALL' ? 'All Statuses' : s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <select
                    aria-label="Filter by priority"
                    value={filterPriority}
                    onChange={(e) => setFilterPriority(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="ALL">All Priorities</option>
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                  <select
                    aria-label="Sort complaints"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="priority">Priority</option>
                  </select>
                </div>
              </div>

              {complaintsLoading ? (
                <div className="mt-6 space-y-2.5" aria-busy="true">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : complaints.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-slate-600">No complaints matched your current filters.</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {(searchTerm ||
                      filterCategory !== 'ALL' ||
                      filterStatus !== 'ALL' ||
                      filterPriority !== 'ALL') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          setFilterCategory('ALL');
                          setFilterStatus('ALL');
                          setFilterPriority('ALL');
                          setSortOrder('newest');
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => switchTab('submit')}
                      className="rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Submit New Complaint
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">Complaint ID</th>
                        <th className="py-2.5 pr-3">Title &amp; Location</th>
                        <th className="py-2.5 pr-3">Category</th>
                        <th className="py-2.5 pr-3">Date</th>
                        <th className="py-2.5 pr-3">Priority</th>
                        <th className="py-2.5 pr-3">Status</th>
                        <th className="py-2.5 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {complaints.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                            {c.complaintNumber}
                          </td>
                          <td className="py-3 pr-3">
                            <p className="font-medium text-slate-900">{c.title}</p>
                            <p className="text-xs text-slate-500">{c.location}</p>
                          </td>
                          <td className="py-3 pr-3 text-xs text-slate-700">{c.category}</td>
                          <td className="py-3 pr-3 font-mono text-xs text-slate-500 tabular-nums">
                            {c.submittedAt.slice(0, 10)}
                          </td>
                          <td className="py-3 pr-3 text-xs font-semibold text-slate-700">
                            {c.priority}
                          </td>
                          <td className="py-3 pr-3 text-xs font-semibold text-teal-700">
                            {c.status.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openComplaintDetail(c.id)}
                              className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                            >
                              View &amp; Track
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

          {/* TAB 4: COMPLAINT DETAIL & TRACKING */}
          {tab === 'detail' && selectedComplaintId !== null && (
            <CitizenComplaintDetailView
              complaintId={selectedComplaintId}
              onBack={() => setTab('complaints')}
              onUpdated={() => {
                void loadDashboard();
              }}
            />
          )}

          {/* TAB 4B: SERVICE REQUESTS */}
          {tab === 'service-requests' && (
            <CitizenServiceRequests
              onSubmitted={() => {
                void loadDashboard();
              }}
            />
          )}

          {/* TAB 5: MESSAGES */}
          {tab === 'messages' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                <h2 className="text-base font-bold text-slate-900">Message Administration</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Link a message to an existing complaint or send a general civic query.
                </p>

                {msgSuccess && (
                  <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{msgSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSendGeneralMessage} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="m-complaint" className="block text-xs font-medium text-slate-700">
                      Related Complaint (Optional)
                    </label>
                    <select
                      id="m-complaint"
                      value={msgComplaintId}
                      onChange={(e) => setMsgComplaintId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="">General Inquiry (Not linked)</option>
                      {complaints.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.complaintNumber} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="m-subject" className="block text-xs font-medium text-slate-700">
                      Subject
                    </label>
                    <input
                      id="m-subject"
                      type="text"
                      value={msgSubject}
                      onChange={(e) => setMsgSubject(e.target.value)}
                      placeholder="Inquiry subject"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-body" className="block text-xs font-medium text-slate-700">
                      Message
                    </label>
                    <textarea
                      id="m-body"
                      rows={4}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder="Write your message to municipal administration..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="w-full rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {sendingMsg ? 'Sending...' : 'Send to Administration'}
                  </button>
                </form>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Communication History ({messages.length})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={msgSearch}
                        onChange={(e) => setMsgSearch(e.target.value)}
                        placeholder="Search messages or ID..."
                        className="w-44 rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <select
                      aria-label="Filter messages by type"
                      value={msgTypeFilter}
                      onChange={(e) => setMsgTypeFilter(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="ALL">All Types</option>
                      <option value="GENERAL_QUERY">General Query</option>
                      <option value="COMPLAINT_MESSAGE">Complaint Message</option>
                      <option value="ADMIN_REPLY">Admin Reply</option>
                      <option value="REOPEN_REQUEST">Reopen Request</option>
                      <option value="ADDITIONAL_INFO">Additional Evidence</option>
                    </select>
                  </div>
                </div>
                {messagesLoading ? (
                  <div className="space-y-3" aria-busy="true">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-sm text-slate-500">
                      {msgSearch || msgTypeFilter !== 'ALL'
                        ? 'No messages matched your search or filter.'
                        : 'No messages sent or received yet.'}
                    </p>
                    {(msgSearch || msgTypeFilter !== 'ALL') && (
                      <button
                        type="button"
                        onClick={() => {
                          setMsgSearch('');
                          setMsgTypeFilter('ALL');
                        }}
                        className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((m) => (
                      <div key={m.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {m.subject}
                            {m.complaintNumber ? ` · ${m.complaintNumber}` : ''}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {m.createdAt}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700">{m.message}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          From {m.senderName} ({m.senderRole}) · {m.messageType.replace(/_/g, ' ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Notification Center</h2>
                  <p className="text-xs text-slate-500">
                    Unread notifications: <span className="font-mono font-bold">{unreadCount}</span>
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <CheckCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <span>Mark All Read</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">No notifications yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 ${
                        n.readStatus === 0
                          ? 'border-teal-200 bg-teal-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                        <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                        <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                          {n.createdAt}
                        </p>
                      </div>
                      {n.readStatus === 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(n.id)}
                          className="rounded-md border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                        >
                          Mark Read
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB 7: PROFILE & SECURITY */}
          {tab === 'profile' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSaveProfile}
                className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-4"
              >
                <h2 className="border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
                  Personal Profile Information
                </h2>

                {profileStatus && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>{profileStatus}</span>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-name" className="block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="p-name"
                      type="text"
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-email" className="block text-xs font-medium text-slate-700">
                      Email (Account Identifier)
                    </label>
                    <input
                      id="p-email"
                      type="email"
                      disabled
                      value={user.email}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-mobile" className="block text-xs font-medium text-slate-700">
                      Mobile Number
                    </label>
                    <input
                      id="p-mobile"
                      type="text"
                      value={profileForm.mobile}
                      onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-pin" className="block text-xs font-medium text-slate-700">
                      PIN Code
                    </label>
                    <input
                      id="p-pin"
                      type="text"
                      maxLength={6}
                      value={profileForm.pincode}
                      onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-addr" className="block text-xs font-medium text-slate-700">
                      Address
                    </label>
                    <input
                      id="p-addr"
                      type="text"
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-city" className="block text-xs font-medium text-slate-700">
                      City
                    </label>
                    <input
                      id="p-city"
                      type="text"
                      value={profileForm.city}
                      onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleChangePassword}
                className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4"
              >
                <h2 className="border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
                  Change Password
                </h2>

                {pwdStatus && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>{pwdStatus}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="pw-curr" className="block text-xs font-medium text-slate-700">
                    Current Password
                  </label>
                  <input
                    id="pw-curr"
                    type="password"
                    value={pwdForm.currentPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700">
                    New Password
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    value={pwdForm.newPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="pw-conf" className="block text-xs font-medium text-slate-700">
                    Confirm New Password
                  </label>
                  <input
                    id="pw-conf"
                    type="password"
                    value={pwdForm.confirmPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="w-full rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
