import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Clock, Search } from 'lucide-react';
import type { ComplaintStatus, TrackComplaintResponse } from '../types/civic';
import { apiFetch } from '../utils/authSession';

const WORKFLOW_STAGES: ComplaintStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];

const SAMPLE_IDS = ['CS-2026-00101', 'CS-2026-00102', 'CS-2026-00103', 'CS-2026-00104'];

function formatStatusLabel(status: ComplaintStatus): string {
  return status.replace(/_/g, ' ');
}

function getStatusAccent(status: ComplaintStatus): string {
  switch (status) {
    case 'RESOLVED':
    case 'CLOSED':
      return 'text-emerald-700';
    case 'IN_PROGRESS':
    case 'ASSIGNED':
    case 'VERIFIED':
      return 'text-teal-700';
    case 'REJECTED':
      return 'text-red-700';
    default:
      return 'text-amber-700';
  }
}

export function PublicTracker() {
  const [queryId, setQueryId] = useState('CS-2026-00101');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackComplaintResponse | null>(null);

  async function lookupComplaint(targetId: string) {
    const trimmed = targetId.trim().toUpperCase();
    if (!trimmed) {
      setError('Enter a Complaint ID such as CS-2026-00101.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/public/track/${encodeURIComponent(trimmed)}`);
      const payload = await response.json();
      if (!response.ok) {
        setResult(null);
        setError(payload.error || 'Unable to find that complaint record.');
        return;
      }
      setResult(payload as TrackComplaintResponse);
    } catch {
      setResult(null);
      setError('Network error while checking complaint status. Please retry.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void lookupComplaint(queryId);
  }

  const activeStageIndex = result
    ? WORKFLOW_STAGES.indexOf(result.complaint.status)
    : -1;

  return (
    <section id="track" className="border-y border-slate-200 bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wide text-teal-700">
              Live Database Lookup
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Track Any Public Complaint by ID
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Enter a CivicShield complaint number to inspect its verified department routing and chronological status log directly from the database. Personal citizen contact details remain protected.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3" noValidate>
              <label htmlFor="track-complaint-input" className="block text-sm font-medium text-slate-700">
                Complaint Number
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="track-complaint-input"
                  type="text"
                  value={queryId}
                  onChange={(e) => setQueryId(e.target.value)}
                  placeholder="e.g. CS-2026-00101"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>{loading ? 'Checking...' : 'Track Status'}</span>
                </button>
              </div>
            </form>

            <div className="mt-5">
              <p className="text-xs font-medium text-slate-500">
                Sample demonstration IDs seeded in the database:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SAMPLE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setQueryId(id);
                      void lookupComplaint(id);
                    }}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                      queryId.toUpperCase() === id && result?.complaint.complaintNumber === id
                        ? 'border-teal-700 bg-teal-50 text-teal-800 font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <div>
                    <p className="font-medium">Lookup failed</p>
                    <p className="mt-0.5 text-red-700">{error}</p>
                  </div>
                </div>
              )}

              {!error && !result && !loading && (
                <div className="py-8 text-center">
                  <Clock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    Ready to inspect complaint progress
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    Click Track Status or choose one of the demonstration complaint IDs on the left to view live timeline milestones.
                  </p>
                </div>
              )}

              {loading && (
                <div className="space-y-4 py-4" aria-busy="true">
                  <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
                  <div className="h-7 w-3/4 animate-pulse rounded bg-slate-200" />
                  <div className="h-24 w-full animate-pulse rounded bg-slate-200" />
                </div>
              )}

              {!loading && result && (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {result.complaint.complaintNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{result.complaint.category}</span>
                        {result.complaint.isDemo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Demo Seed Record</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-lg font-semibold text-slate-900">
                        {result.complaint.title}
                      </h3>
                    </div>

                    <div className="text-right">
                      <span className={`text-sm font-semibold ${getStatusAccent(result.complaint.status)}`}>
                        {formatStatusLabel(result.complaint.status)}
                      </span>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Priority: {result.complaint.priority}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-slate-500">Assigned Department</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {result.complaint.departmentName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Locality</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {[result.complaint.area, result.complaint.city].filter(Boolean).join(', ') || 'Municipal Area'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Submitted On</dt>
                      <dd className="mt-0.5 font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {result.complaint.submittedAt}
                      </dd>
                    </div>
                  </dl>

                  {/* Workflow milestone progress bar */}
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <p className="text-xs font-semibold text-slate-700">Resolution Workflow</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                      {WORKFLOW_STAGES.map((stage, idx) => {
                        const completed = activeStageIndex >= idx;
                        return (
                          <div
                            key={stage}
                            className={`rounded-md border px-2 py-2 text-center text-[11px] font-medium ${
                              completed
                                ? 'border-teal-600 bg-teal-50 text-teal-900'
                                : 'border-slate-200 bg-white text-slate-400'
                            }`}
                          >
                            {formatStatusLabel(stage)}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Chronological database timeline */}
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <p className="text-xs font-semibold text-slate-700">Status History</p>
                    <ol className="mt-3 space-y-3">
                      {result.timeline.map((step) => (
                        <li
                          key={step.id}
                          className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {formatStatusLabel(step.newStatus)}
                              </span>
                              <span className="font-mono text-xs text-slate-500 tabular-nums">
                                {step.createdAt}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-slate-600">{step.remarks}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              Updated by {step.updatedByRole.toLowerCase()}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
