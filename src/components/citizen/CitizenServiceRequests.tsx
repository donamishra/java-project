import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  Search,
  Wrench,
} from 'lucide-react';
import type { CitizenServiceRequest } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface CitizenServiceRequestsProps {
  onSubmitted?: () => void;
}

const SERVICE_TYPES = [
  'Bulk Waste & Tree Debris Pickup',
  'New Streetlight Pole Installation',
  'Water Meter Inspection / Calibration',
  'Drainage Silt Desilting Request',
  'Road Speed-Breaker / Signage Request',
  'Public Park Maintenance Request',
  'Stray Animal Control Support',
  'Other Municipal Service Request',
];

const STATUS_FILTERS = [
  'ALL',
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
];

export function CitizenServiceRequests({ onSubmitted }: CitizenServiceRequestsProps) {
  const [requests, setRequests] = useState<CitizenServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [serviceType, setServiceType] = useState(SERVICE_TYPES[0]);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
      });
      const res = await apiFetch(`/api/citizen/service-requests?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load your service requests.');
        return;
      }
      setRequests((payload.serviceRequests || []) as CitizenServiceRequest[]);
    } catch {
      setError('Network error while loading service requests.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (location.trim().length < 4) {
      setError('Please enter a valid street address or landmark (minimum 4 characters).');
      return;
    }
    if (description.trim().length < 12) {
      setError('Please describe the requested municipal service (minimum 12 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/citizen/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          serviceType,
          location: location.trim(),
          description: description.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to submit service request.');
        return;
      }

      setSuccessMsg(
        `Service Request ${payload.requestNumber} submitted to Municipal Administration.`
      );
      setLocation('');
      setDescription('');
      await loadRequests();
      onSubmitted?.();
    } catch {
      setError('Network error while submitting service request.');
    } finally {
      setSubmitting(false);
    }
  }

  function statusTone(status: string): string {
    if (status === 'COMPLETED' || status === 'APPROVED') return 'text-emerald-700';
    if (status === 'REJECTED') return 'text-red-700';
    if (status === 'IN_REVIEW') return 'text-teal-700';
    return 'text-amber-700';
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Submit Service Request Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <ClipboardPlus className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">Request Municipal Service</h2>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          Submit formal civic service applications such as debris pickup, streetlight installation,
          or preventive drainage maintenance.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="sr-type" className="block text-xs font-medium text-slate-700">
              Service Category
            </label>
            <select
              id="sr-type"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {SERVICE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sr-loc" className="block text-xs font-medium text-slate-700">
              Service Location / Landmark
            </label>
            <input
              id="sr-loc"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Ward 14, Near Sarasbaug Gate 2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="sr-desc" className="block text-xs font-medium text-slate-700">
              Request Details &amp; Justification
            </label>
            <textarea
              id="sr-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide exact site details, access notes, and why this civic service is needed..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {submitting ? 'Submitting Request...' : 'Submit Service Request'}
          </button>
        </form>
      </div>

      {/* Citizen Service Request Tracker */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              My Service Requests ({requests.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SR ID or location..."
                className="w-44 rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <select
              aria-label="Filter service requests by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {STATUS_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL' ? 'All Statuses' : st.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg border border-slate-200 bg-slate-50" />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {search || statusFilter !== 'ALL'
                ? 'No service requests matched your active filters.'
                : 'You have not submitted any municipal service requests yet.'}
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
          <ul className="space-y-3">
            {requests.map((sr) => (
              <li
                key={sr.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {sr.requestNumber} · {sr.serviceType}
                  </span>
                  <span className={`text-xs font-bold ${statusTone(sr.status)}`}>
                    {sr.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700">Location: {sr.location}</p>
                <p className="text-xs leading-relaxed text-slate-600">{sr.description}</p>
                <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                  Submitted {sr.createdAt}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
