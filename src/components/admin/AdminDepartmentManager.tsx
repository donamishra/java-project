import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  ClipboardList,
  Edit3,
  Plus,
  Power,
  Search,
  X,
} from 'lucide-react';
import type { AdminDepartmentRow } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface AdminDepartmentManagerProps {
  onToast: (message: string) => void;
  onDataChanged: () => void;
  onViewDepartmentComplaints: (departmentId: number) => void;
}

export function AdminDepartmentManager({
  onToast,
  onDataChanged,
  onViewDepartmentComplaints,
}: AdminDepartmentManagerProps) {
  const [departments, setDepartments] = useState<AdminDepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<null | 'create' | 'edit'>(null);
  const [editingDept, setEditingDept] = useState<AdminDepartmentRow | null>(null);
  const [departmentName, setDepartmentName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [description, setDescription] = useState('');

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
      });
      const res = await apiFetch(`/api/admin/departments?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load municipal departments.');
        return;
      }
      setDepartments((payload.departments || []) as AdminDepartmentRow[]);
    } catch {
      setError('Network error while loading departments.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  function openCreateModal() {
    setEditingDept(null);
    setDepartmentName('');
    setContactEmail('');
    setDescription('');
    setError(null);
    setModalMode('create');
  }

  function openEditModal(dept: AdminDepartmentRow) {
    setEditingDept(dept);
    setDepartmentName(dept.departmentName);
    setContactEmail(dept.contactEmail);
    setDescription(dept.description || '');
    setError(null);
    setModalMode('edit');
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (departmentName.trim().length < 3) {
      setError('Department name must be at least 3 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const url =
        modalMode === 'edit' && editingDept
          ? `/api/admin/departments/${editingDept.id}`
          : '/api/admin/departments';
      const method = modalMode === 'edit' ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          departmentName: departmentName.trim(),
          contactEmail: contactEmail.trim(),
          description: description.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to save department.');
        return;
      }

      onToast(
        modalMode === 'edit'
          ? `Department "${departmentName.trim()}" updated.`
          : `Department "${departmentName.trim()}" created.`
      );
      setModalMode(null);
      await loadDepartments();
      onDataChanged();
    } catch {
      setError('Network error while saving department.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(dept: AdminDepartmentRow) {
    setBusy(true);
    setError(null);
    try {
      const nextActive = !dept.active;
      const res = await apiFetch(`/api/admin/departments/${dept.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ active: nextActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to change department status.');
        return;
      }
      onToast(
        `${dept.departmentName} has been ${nextActive ? 'activated' : 'deactivated'}.`
      );
      await loadDepartments();
      onDataChanged();
    } catch {
      setError('Network error while updating department status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Department Management</h2>
              <p className="text-xs text-slate-500">
                Create municipal units, update contact details, activate/deactivate departments, and inspect department-wise caseloads.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Department</span>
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
              placeholder="Search department name, email, or mandate..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Filter departments by active status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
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
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
            ))}
          </div>
        ) : departments.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-500">
              {search || statusFilter !== 'ALL'
                ? 'No municipal departments matched your filter.'
                : 'No municipal departments configured yet.'}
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
          <div className="grid gap-4 md:grid-cols-2">
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{dept.departmentName}</h3>
                      <p className="font-mono text-xs text-slate-500">{dept.contactEmail}</p>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        dept.active ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {dept.active ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {dept.description || 'No department mandate summary recorded.'}
                  </p>
                </div>

                <div className="space-y-3 border-t border-slate-200 pt-3">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="text-[11px] text-slate-500">Officers</p>
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {dept.officerCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="text-[11px] text-slate-500">Total</p>
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {dept.totalComplaints}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="text-[11px] text-slate-500">Open</p>
                      <p className="font-mono text-sm font-bold text-amber-700 tabular-nums">
                        {dept.openComplaints}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="text-[11px] text-slate-500">Resolved</p>
                      <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                        {dept.resolvedComplaints}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onViewDepartmentComplaints(dept.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      <span>View Complaints</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditModal(dept)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleActive(dept)}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          dept.active
                            ? 'border border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                            : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{dept.active ? 'Deactivate' : 'Activate'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleFormSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {modalMode === 'edit' ? 'Edit Municipal Department' : 'Create New Department'}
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

            <div>
              <label htmlFor="dept-name" className="block text-xs font-semibold text-slate-700">
                Department Name
              </label>
              <input
                id="dept-name"
                type="text"
                required
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder="e.g. Stormwater & Flood Control"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="dept-email" className="block text-xs font-semibold text-slate-700">
                Official Contact Email
              </label>
              <input
                id="dept-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="stormwater@civicshield.gov"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="dept-desc" className="block text-xs font-semibold text-slate-700">
                Operational Scope &amp; Description
              </label>
              <textarea
                id="dept-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe civic responsibilities handled by this department..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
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
                {busy
                  ? 'Saving...'
                  : modalMode === 'edit'
                    ? 'Save Changes'
                    : 'Create Department'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
