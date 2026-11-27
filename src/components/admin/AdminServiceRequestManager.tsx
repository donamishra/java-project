import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Search, Wrench } from 'lucide-react';
import type { AdminServiceRequestsResponse, ServiceRequestStatus } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface AdminServiceRequestManagerProps {
  onToast: (message: string) => void;
  onDataChanged: () => void;
}

const STATUS_OPTIONS: Array<'ALL' | ServiceRequestStatus> = [
  'ALL',
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
];

const UPDATABLE_STATUSES: ServiceRequestStatus[] = [
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
];

export function AdminServiceRequestManager({
  onToast,
  onDataChanged,
}: AdminServiceRequestManagerProps) {
  const [data, setData] = useState<AdminServiceRequestsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ServiceRequestStatus>('ALL');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
      });
      const res = await apiFetch(`/api/admin/service-requests?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load service requests.');
        return;
      }
      setData(payload as AdminServiceRequestsResponse);
    } catch {
      setError('Network error while loading service requests.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleStatusChange(id: number, requestNumber: string, status: ServiceRequestStatus) {
    setUpdatingId(id);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/service-requests/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to update service request status.');
        return;
      }
      onToast(`Service Request ${requestNumber} updated to ${status.replace(/_/g, ' ')}.`);
      await loadRequests();
      onDataChanged();
    } catch {
      setError('Network error while updating service request.');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Civic Service Requests</h2>
              <p className="text-xs text-slate-500">
                Review citizen-submitted service applications and update fulfillment status directly.
              </p>
            </div>
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600 tabular-nums">
              <span>All: {data.counts.all}</span>
              <span className="text-slate-300">·</span>
              <span className="text-amber-700">Pending: {data.counts.pending}</span>
              <span className="text-slate-300">·</span>
              <span className="text-teal-700">In Review: {data.counts.inReview}</span>
              <span className="text-slate-300">·</span>
              <span className="text-emerald-700">
                Approved/Done: {data.counts.approved + data.counts.completed}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SR number, citizen, service type, or location..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Filter service requests by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ServiceRequestStatus)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'ALL' ? 'All Statuses' : opt.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : !data || data.serviceRequests.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-600">
              No citizen service requests matched your active filters.
            </p>
            {(search || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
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
                  <th className="py-2.5 pr-3">Request #</th>
                  <th className="py-2.5 pr-3">Citizen</th>
                  <th className="py-2.5 pr-3">Service &amp; Description</th>
                  <th className="py-2.5 pr-3">Location</th>
                  <th className="py-2.5 pr-3">Submitted</th>
                  <th className="py-2.5 text-right">Workflow Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.serviceRequests.map((sr) => (
                  <tr key={sr.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {sr.requestNumber}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-slate-900">{sr.citizenName}</p>
                      <p className="font-mono text-slate-500">{sr.citizenEmail}</p>
                    </td>
                    <td className="py-3 pr-3 max-w-xs">
                      <p className="font-semibold text-slate-900">{sr.serviceType}</p>
                      <p className="mt-0.5 text-slate-600">{sr.description}</p>
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{sr.location}</td>
                    <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {sr.createdAt.slice(0, 10)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <select
                        aria-label={`Update status for ${sr.requestNumber}`}
                        disabled={updatingId === sr.id}
                        value={sr.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            sr.id,
                            sr.requestNumber,
                            e.target.value as ServiceRequestStatus
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900 disabled:opacity-50"
                      >
                        {UPDATABLE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
