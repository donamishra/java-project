import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Search, ShieldAlert, ShieldCheck, Star } from 'lucide-react';
import type { AdminCitizenDetail, AdminCitizenRow } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface AdminCitizenManagerProps {
  initialCitizenId?: number | null;
  onToast: (message: string) => void;
  onDataChanged: () => void;
  onOpenComplaint: (complaintId: number) => void;
}

export function AdminCitizenManager({
  initialCitizenId = null,
  onToast,
  onDataChanged,
  onOpenComplaint,
}: AdminCitizenManagerProps) {
  const [citizens, setCitizens] = useState<AdminCitizenRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<AdminCitizenDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Activate / Deactivate modal state
  const [toggleModal, setToggleModal] = useState<null | { targetActive: boolean }>(null);
  const [reason, setReason] = useState('');
  const [submittingToggle, setSubmittingToggle] = useState(false);

  const loadCitizens = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ search, status: statusFilter });
      const res = await apiFetch(`/api/admin/citizens?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load citizens.');
        return;
      }
      setCitizens((payload.citizens || []) as AdminCitizenRow[]);
    } catch {
      setError('Network error while loading citizens.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  const openCitizenProfile = useCallback(async (citizenId: number) => {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/citizens/${citizenId}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load citizen profile.');
        return;
      }
      setSelectedDetail(payload as AdminCitizenDetail);
    } catch {
      setError('Network error while loading citizen profile.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCitizens();
  }, [loadCitizens]);

  useEffect(() => {
    if (initialCitizenId) {
      void openCitizenProfile(initialCitizenId);
    }
  }, [initialCitizenId, openCitizenProfile]);

  async function handleConfirmStatusToggle(e: FormEvent) {
    e.preventDefault();
    if (!selectedDetail || !toggleModal) return;
    if (reason.trim().length < 5) {
      setError('Please record a reason (at least 5 characters) for this account change.');
      return;
    }

    setSubmittingToggle(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/citizens/${selectedDetail.citizen.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          active: toggleModal.targetActive,
          reason: reason.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to update citizen status.');
        return;
      }
      onToast(
        toggleModal.targetActive
          ? 'Citizen account reactivated.'
          : 'Citizen account deactivated and active sessions revoked.'
      );
      setToggleModal(null);
      setReason('');
      await Promise.all([loadCitizens(), openCitizenProfile(selectedDetail.citizen.id)]);
      onDataChanged();
    } catch {
      setError('Network error while updating account status.');
    } finally {
      setSubmittingToggle(false);
    }
  }

  if (detailLoading) {
    return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />;
  }

  if (selectedDetail) {
    const { citizen, complaints, messages, feedback } = selectedDetail;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedDetail(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Citizens Directory</span>
          </button>

          <button
            type="button"
            onClick={() => setToggleModal({ targetActive: !citizen.active })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
              citizen.active
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-emerald-700 hover:bg-emerald-800'
            }`}
          >
            {citizen.active ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Deactivate Account</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Activate Account</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 text-red-700" />
            <span>{error}</span>
          </div>
        )}

        {toggleModal && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <form
              onSubmit={handleConfirmStatusToggle}
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
            >
              <h3 className="text-base font-bold text-slate-900">
                {toggleModal.targetActive ? 'Activate Citizen Account' : 'Deactivate Citizen Account'}
              </h3>
              <p className="text-xs text-slate-600">
                Record the administrative reason for {toggleModal.targetActive ? 'activating' : 'blocking'}{' '}
                <span className="font-semibold">{citizen.email}</span>.
              </p>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter recorded administrative reason (min 5 characters)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setToggleModal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingToggle}
                  className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {submittingToggle ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Profile Overview */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{citizen.fullName}</h2>
              <p className="font-mono text-xs text-slate-500">
                {citizen.email} · {citizen.mobile}
              </p>
            </div>
            <span
              className={`text-xs font-bold ${
                citizen.active ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {citizen.active ? 'ACCOUNT ACTIVE' : 'ACCOUNT DEACTIVATED'}
            </span>
          </div>

          <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Address</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{citizen.address || 'N/A'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">City &amp; PIN</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {[citizen.city, citizen.pincode].filter(Boolean).join(', ')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Registered At</dt>
              <dd className="mt-0.5 font-mono text-slate-700">{citizen.createdAt}</dd>
            </div>
          </dl>

          {!citizen.active && citizen.blockReason && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <span className="font-semibold">Deactivation Reason:</span> {citizen.blockReason}
            </div>
          )}
        </div>

        {/* Complaint History */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
            Complaint History ({complaints.length})
          </h3>
          {complaints.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No complaints submitted by this citizen.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Priority</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {complaints.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                        {c.complaintNumber}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-800">{c.title}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{c.category}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-700">{c.priority}</td>
                      <td className="py-2.5 pr-3 font-semibold text-teal-700">
                        {c.status.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenComplaint(c.id)}
                          className="font-semibold text-[#0B1E3B] hover:underline cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Messages & Feedback */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
              Messages ({messages.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500">No messages recorded.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="font-semibold text-slate-900">
                      {m.subject}
                      {m.complaintNumber ? ` · ${m.complaintNumber}` : ''}
                    </p>
                    <p className="mt-1 text-slate-700">{m.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">{m.createdAt}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
              Submitted Feedback ({feedback.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {feedback.length === 0 ? (
                <p className="text-xs text-slate-500">No feedback ratings submitted.</p>
              ) : (
                feedback.map((f) => (
                  <div key={f.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {f.complaintNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-500" />
                        {f.rating}/5
                      </span>
                    </div>
                    {f.comments && <p className="mt-1 text-slate-700">{f.comments}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Citizen Accounts Management</h2>
          <p className="text-xs text-slate-500">
            Search citizens, inspect complaint/message history, and manage account status.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, city..."
              className="w-64 rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>
          <select
            aria-label="Filter citizens by account status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="ALL">All Accounts</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Deactivated Only</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 text-red-700" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
      ) : citizens.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No citizens matched your search.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Citizen</th>
                <th className="py-2.5 pr-3">Mobile &amp; Location</th>
                <th className="py-2.5 pr-3">Complaints</th>
                <th className="py-2.5 pr-3">Messages</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {citizens.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-900">{c.fullName}</p>
                    <p className="font-mono text-xs text-slate-500">{c.email}</p>
                  </td>
                  <td className="py-3 pr-3 text-xs text-slate-700">
                    <p className="font-mono">{c.mobile}</p>
                    <p className="text-slate-500">
                      {[c.city, c.pincode].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className="py-3 pr-3 font-mono text-xs text-slate-800 tabular-nums">
                    {c.totalComplaints} total ({c.activeComplaints} open)
                  </td>
                  <td className="py-3 pr-3 font-mono text-xs text-slate-800 tabular-nums">
                    {c.messageCount}
                  </td>
                  <td className="py-3 pr-3 text-xs font-bold">
                    <span className={c.active ? 'text-emerald-700' : 'text-red-700'}>
                      {c.active ? 'ACTIVE' : 'DEACTIVATED'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void openCitizenProfile(c.id)}
                      className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
