import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Edit3,
  Eye,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import type { AdminDepartmentRow, AdminOfficerDetail, AdminOfficerRow } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface AdminOfficerManagerProps {
  onToast: (message: string) => void;
  onDataChanged: () => void;
  onOpenComplaint: (complaintId: number) => void;
}

export function AdminOfficerManager({
  onToast,
  onDataChanged,
  onOpenComplaint,
}: AdminOfficerManagerProps) {
  const [officers, setOfficers] = useState<AdminOfficerRow[]>([]);
  const [departments, setDepartments] = useState<AdminDepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Detail inspector
  const [detail, setDetail] = useState<AdminOfficerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Modals: create / edit / status
  const [modalMode, setModalMode] = useState<null | 'create' | 'edit' | 'status'>(null);
  const [targetOfficer, setTargetOfficer] = useState<AdminOfficerRow | null>(null);

  // Create/Edit fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Pune');
  const [pincode, setPincode] = useState('411001');

  // Status reason field
  const [statusReason, setStatusReason] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        departmentId: deptFilter,
        status: statusFilter,
      });
      const [offRes, deptRes] = await Promise.all([
        apiFetch(`/api/admin/officers?${params.toString()}`, { credentials: 'include' }),
        apiFetch('/api/admin/departments', { credentials: 'include' }),
      ]);
      const offPayload = await offRes.json();
      if (!offRes.ok) {
        setError(offPayload.error || 'Unable to load officers directory.');
        return;
      }
      setOfficers((offPayload.officers || []) as AdminOfficerRow[]);
      if (deptRes.ok) {
        const deptPayload = await deptRes.json();
        setDepartments((deptPayload.departments || []) as AdminDepartmentRow[]);
      }
    } catch {
      setError('Network error while loading officers.');
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, statusFilter]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const openOfficerDetail = useCallback(async (officerId: number) => {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/officers/${officerId}`, { credentials: 'include' });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load officer profile.');
        return;
      }
      setDetail(payload as AdminOfficerDetail);
    } catch {
      setError('Network error while loading officer profile.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  function openCreateModal() {
    setTargetOfficer(null);
    setFullName('');
    setEmail('');
    setMobile('');
    setPassword('');
    setDepartmentId(departments[0] ? String(departments[0].id) : '');
    setAddress('Municipal Field Office');
    setCity('Pune');
    setPincode('411001');
    setError(null);
    setModalMode('create');
  }

  function openEditModal(officer: AdminOfficerRow) {
    setTargetOfficer(officer);
    setFullName(officer.fullName);
    setEmail(officer.email);
    setMobile(officer.mobile);
    setPassword('');
    setDepartmentId(officer.departmentId ? String(officer.departmentId) : '');
    setAddress(officer.address || 'Municipal Field Office');
    setCity(officer.city || 'Pune');
    setPincode(officer.pincode || '411001');
    setError(null);
    setModalMode('edit');
  }

  function openStatusModal(officer: AdminOfficerRow) {
    setTargetOfficer(officer);
    setStatusReason('');
    setError(null);
    setModalMode('status');
  }

  async function handleSaveOfficer(e: FormEvent) {
    e.preventDefault();
    if (!departmentId) {
      setError('Select a department for this officer.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (modalMode === 'create') {
        const res = await apiFetch('/api/admin/officers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            mobile: mobile.trim(),
            password,
            departmentId: Number(departmentId),
            address: address.trim(),
            city: city.trim(),
            pincode: pincode.trim(),
          }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setError(payload.error || 'Unable to create officer account.');
          return;
        }
        onToast(`Officer account created for ${fullName.trim()}.`);
      } else if (modalMode === 'edit' && targetOfficer) {
        const res = await apiFetch(`/api/admin/officers/${targetOfficer.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            fullName: fullName.trim(),
            mobile: mobile.trim(),
            departmentId: Number(departmentId),
            address: address.trim(),
            city: city.trim(),
            pincode: pincode.trim(),
          }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setError(payload.error || 'Unable to update officer profile.');
          return;
        }
        onToast(`Officer ${fullName.trim()} updated.`);
        if (detail?.officer.id === targetOfficer.id) {
          void openOfficerDetail(targetOfficer.id);
        }
      }

      setModalMode(null);
      await loadDirectory();
      onDataChanged();
    } catch {
      setError('Network error while saving officer account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusSubmit(e: FormEvent) {
    e.preventDefault();
    if (!targetOfficer) return;
    if (statusReason.trim().length < 5) {
      setError('Please enter a reason (minimum 5 characters).');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const nextActive = !targetOfficer.active;
      const res = await apiFetch(`/api/admin/officers/${targetOfficer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ active: nextActive, reason: statusReason.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to change officer status.');
        return;
      }

      onToast(
        nextActive
          ? `Officer ${targetOfficer.fullName} reactivated.`
          : `Officer ${targetOfficer.fullName} deactivated and active sessions revoked.`
      );
      setModalMode(null);
      await loadDirectory();
      onDataChanged();
      if (detail?.officer.id === targetOfficer.id) {
        void openOfficerDetail(targetOfficer.id);
      }
    } catch {
      setError('Network error while updating officer status.');
    } finally {
      setBusy(false);
    }
  }

  if (detailLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-44 animate-pulse rounded bg-slate-200" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (detail) {
    const { officer, assignedComplaints } = detail;
    const activeCount = assignedComplaints.filter((c) => c.assignmentActive).length;
    const resolvedCount = assignedComplaints.filter(
      (c) => c.assignmentActive && (c.status === 'RESOLVED' || c.status === 'CLOSED')
    ).length;

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setDetail(null)}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Officer Directory</span>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                Field Officer Profile &amp; Caseload
              </p>
              <h2 className="mt-1 text-xl font-bold text-slate-900">{officer.fullName}</h2>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-mono">{officer.email}</span> ·{' '}
                <span className="font-mono">{officer.mobile}</span> ·{' '}
                <span>{officer.departmentName || 'Unassigned Department'}</span>
              </p>
            </div>
            <div className="text-right">
              <span
                className={`text-xs font-bold ${
                  officer.active ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {officer.active ? 'ACTIVE OFFICER' : 'DEACTIVATED'}
              </span>
              <p className="mt-1 font-mono text-xs text-slate-500">
                Joined {officer.createdAt.slice(0, 10)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Active Assignments</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {activeCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Resolved / Closed (Active)</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {resolvedCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Total Assignment History</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {assignedComplaints.length}
              </p>
            </div>
          </div>

          {!officer.active && officer.blockReason && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <span className="font-semibold">Deactivation Reason:</span> {officer.blockReason}
            </div>
          )}

          <div>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Assigned &amp; Historical Complaints ({assignedComplaints.length})
            </h3>
            {assignedComplaints.length === 0 ? (
              <p className="text-xs text-slate-500">No complaints assigned to this officer yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Title &amp; Category</th>
                      <th className="py-2 pr-3">Priority</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Assignment State</th>
                      <th className="py-2 pr-3">Assigned At</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignedComplaints.map((c, idx) => (
                      <tr key={`${c.id}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">
                          {c.complaintNumber}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-slate-900">{c.title}</p>
                          <p className="text-slate-500">{c.category}</p>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-700">{c.priority}</td>
                        <td className="py-2.5 pr-3 font-semibold text-teal-700">
                          {c.status.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          <span className={c.assignmentActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {c.assignmentActive ? 'CURRENT' : 'PREVIOUS'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums">
                          {c.assignedAt.slice(0, 16)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenComplaint(c.id)}
                            className="font-semibold text-[#0B1E3B] hover:underline cursor-pointer"
                          >
                            Manage Complaint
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
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Officer Management</h2>
              <p className="text-xs text-slate-500">
                Create officer accounts, assign officers to departments, track resolution performance, and control active access.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Officer</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search officer name, email, or mobile..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Filter officers by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.departmentName}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter officers by active status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Deactivated Only</option>
          </select>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
        ) : officers.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-500">No officers matched your filters.</p>
            {(search || deptFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDeptFilter('ALL');
                  setStatusFilter('ALL');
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
                  <th className="py-2.5 pr-3">Officer</th>
                  <th className="py-2.5 pr-3">Department</th>
                  <th className="py-2.5 pr-3">Contact</th>
                  <th className="py-2.5 pr-3">Active</th>
                  <th className="py-2.5 pr-3">In Progress</th>
                  <th className="py-2.5 pr-3">Resolved</th>
                  <th className="py-2.5 pr-3">Historical</th>
                  <th className="py-2.5 pr-3">Account</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {officers.map((off) => (
                  <tr key={off.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-medium text-slate-900">{off.fullName}</td>
                    <td className="py-3 pr-3 text-slate-700">
                      {off.departmentName || 'Unassigned'}
                    </td>
                    <td className="py-3 pr-3 text-slate-600">
                      <p className="font-mono">{off.email}</p>
                      <p className="font-mono">{off.mobile}</p>
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold text-slate-900 tabular-nums">
                      {off.activeAssignments}
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold text-teal-700 tabular-nums">
                      {off.inProgressCount}
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold text-emerald-700 tabular-nums">
                      {off.resolvedCount}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-600 tabular-nums">
                      {off.totalHistoricalAssignments}
                    </td>
                    <td className="py-3 pr-3 font-semibold">
                      <span className={off.active ? 'text-emerald-700' : 'text-red-700'}>
                        {off.active ? 'ACTIVE' : 'DEACTIVATED'}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openOfficerDetail(off.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Caseload</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(off)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openStatusModal(off)}
                          className={`rounded px-2.5 py-1 font-semibold cursor-pointer ${
                            off.active
                              ? 'border border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {off.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Officer Modal */}
      {(modalMode === 'create' || modalMode === 'edit') && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleSaveOfficer}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {modalMode === 'edit' ? `Edit Officer: ${targetOfficer?.fullName}` : 'Create Officer Account'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="off-name" className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  id="off-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="off-email" className="block text-xs font-semibold text-slate-700">
                  Official Email
                </label>
                <input
                  id="off-email"
                  type="email"
                  required
                  disabled={modalMode === 'edit'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label htmlFor="off-mobile" className="block text-xs font-semibold text-slate-700">
                  Mobile Number
                </label>
                <input
                  id="off-mobile"
                  type="text"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="off-dept" className="block text-xs font-semibold text-slate-700">
                  Assigned Department
                </label>
                <select
                  id="off-dept"
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              {modalMode === 'create' && (
                <div className="sm:col-span-2">
                  <label htmlFor="off-pass" className="block text-xs font-semibold text-slate-700">
                    Initial Password (min 8 chars, upper, lower, digit)
                  </label>
                  <input
                    id="off-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="OfficerPass123"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label htmlFor="off-addr" className="block text-xs font-semibold text-slate-700">
                  Office Address
                </label>
                <input
                  id="off-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="off-city" className="block text-xs font-semibold text-slate-700">
                  City
                </label>
                <input
                  id="off-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="off-pin" className="block text-xs font-semibold text-slate-700">
                  PIN Code
                </label>
                <input
                  id="off-pin"
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving...' : modalMode === 'edit' ? 'Save Profile' : 'Create Officer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activate / Deactivate Officer Modal */}
      {modalMode === 'status' && targetOfficer && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleStatusSubmit}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
              <h3 className="text-base font-bold">
                {targetOfficer.active ? 'Deactivate Officer Account' : 'Reactivate Officer Account'}
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              {targetOfficer.active
                ? `Deactivating ${targetOfficer.fullName} will immediately revoke active sessions and prevent sign-in.`
                : `Reactivating ${targetOfficer.fullName} restores officer workbench login access.`}
            </p>
            <textarea
              rows={3}
              required
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="Enter administrative reason (minimum 5 characters)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
                  targetOfficer.active
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {busy
                  ? 'Updating...'
                  : targetOfficer.active
                    ? 'Confirm Deactivate'
                    : 'Confirm Activate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
