import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Lock,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  AdminComplaintDetail,
  AdminLookupData,
  ComplaintPriority,
  ComplaintStatus,
} from '../../types/civic';
import { LocationPickerMap } from '../citizen/LocationPickerMap';
import {
  ProtectedAttachmentImage,
  ProtectedAttachmentLink,
} from '../common/ProtectedAttachment';
import { apiFetch } from '../../utils/authSession';

interface AdminComplaintDetailProps {
  complaintId: number;
  lookups: AdminLookupData;
  onBack: () => void;
  onToast: (message: string) => void;
  onDataChanged: () => void;
  onInspectCitizen: (citizenId: number) => void;
}

const ALL_STATUSES: ComplaintStatus[] = [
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

const PRIORITIES: ComplaintPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export function AdminComplaintDetailView({
  complaintId,
  lookups,
  onBack,
  onToast,
  onDataChanged,
  onInspectCitizen,
}: AdminComplaintDetailProps) {
  const [detail, setDetail] = useState<AdminComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Action states
  const [selectedPriority, setSelectedPriority] = useState<ComplaintPriority>('MEDIUM');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus>('SUBMITTED');
  const [statusRemarks, setStatusRemarks] = useState('');

  // Internal note & citizen message
  const [internalNote, setInternalNote] = useState('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  // Confirmation modal states
  const [modalMode, setModalMode] = useState<null | 'reject' | 'close' | 'reopen'>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [closeRemarks, setCloseRemarks] = useState('');
  const [reopenDecision, setReopenDecision] = useState<'APPROVE' | 'DECLINE'>('APPROVE');
  const [reopenRemarks, setReopenRemarks] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/complaints/${complaintId}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load complaint details.');
        return;
      }
      const d = payload as AdminComplaintDetail;
      setDetail(d);
      setSelectedPriority(d.complaint.priority);
      setSelectedDeptId(d.complaint.departmentId ? String(d.complaint.departmentId) : '');
      setSelectedOfficerId(
        d.complaint.assignedOfficerId ? String(d.complaint.assignedOfficerId) : ''
      );
      setSelectedStatus(d.complaint.status);
    } catch {
      setError('Network error while loading complaint details.');
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function runAction(
    url: string,
    method: 'POST' | 'PATCH',
    body: unknown,
    successMessage: string
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Operation failed.');
        return false;
      }
      onToast(successMessage);
      await loadDetail();
      onDataChanged();
      return true;
    } catch {
      setError('Network error while performing administrative action.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    await runAction(
      `/api/admin/complaints/${complaintId}/verify`,
      'POST',
      { remarks: 'Complaint verified by Administration and ready for dispatch.' },
      'Complaint marked as VERIFIED.'
    );
  }

  async function handlePrioritySave() {
    await runAction(
      `/api/admin/complaints/${complaintId}/priority`,
      'PATCH',
      { priority: selectedPriority },
      `Priority updated to ${selectedPriority}.`
    );
  }

  async function handleDepartmentSave() {
    if (!selectedDeptId) {
      setError('Please select a department before saving.');
      return;
    }
    await runAction(
      `/api/admin/complaints/${complaintId}/department`,
      'PATCH',
      { departmentId: Number(selectedDeptId) },
      'Department assignment updated.'
    );
  }

  async function handleAssignOfficer(e: FormEvent) {
    e.preventDefault();
    if (!selectedOfficerId) {
      setError('Please choose an active officer to assign.');
      return;
    }
    const ok = await runAction(
      `/api/admin/complaints/${complaintId}/assign-officer`,
      'POST',
      { officerId: Number(selectedOfficerId), remarks: assignRemarks.trim() },
      'Field officer assigned successfully.'
    );
    if (ok) setAssignRemarks('');
  }

  async function handleStatusSave(e: FormEvent) {
    e.preventDefault();
    const ok = await runAction(
      `/api/admin/complaints/${complaintId}/status`,
      'PATCH',
      { status: selectedStatus, remarks: statusRemarks.trim() },
      `Complaint status updated to ${selectedStatus.replace(/_/g, ' ')}.`
    );
    if (ok) setStatusRemarks('');
  }

  async function handleSaveInternalNote(e: FormEvent) {
    e.preventDefault();
    if (internalNote.trim().length < 4) {
      setError('Internal note must be at least 4 characters.');
      return;
    }
    const ok = await runAction(
      `/api/admin/complaints/${complaintId}/notes`,
      'POST',
      { note: internalNote.trim() },
      'Internal administrative note recorded.'
    );
    if (ok) setInternalNote('');
  }

  async function handleSendCitizenMessage(e: FormEvent) {
    e.preventDefault();
    if (msgBody.trim().length < 3) {
      setError('Please enter a message before sending.');
      return;
    }
    const ok = await runAction(
      `/api/admin/complaints/${complaintId}/message`,
      'POST',
      {
        subject: msgSubject.trim() || 'Administrative Update',
        message: msgBody.trim(),
      },
      'Message delivered to citizen.'
    );
    if (ok) {
      setMsgSubject('');
      setMsgBody('');
    }
  }

  async function handleModalSubmit(e: FormEvent) {
    e.preventDefault();
    if (modalMode === 'reject') {
      if (rejectReason.trim().length < 8) {
        setError('Rejection requires a mandatory reason of at least 8 characters.');
        return;
      }
      const ok = await runAction(
        `/api/admin/complaints/${complaintId}/reject`,
        'POST',
        { reason: rejectReason.trim() },
        'Complaint rejected and citizen notified.'
      );
      if (ok) {
        setModalMode(null);
        setRejectReason('');
      }
    } else if (modalMode === 'close') {
      const ok = await runAction(
        `/api/admin/complaints/${complaintId}/close`,
        'POST',
        { remarks: closeRemarks.trim() },
        'Complaint closed after administrative review.'
      );
      if (ok) {
        setModalMode(null);
        setCloseRemarks('');
      }
    } else if (modalMode === 'reopen') {
      if (reopenRemarks.trim().length < 6) {
        setError('Please provide reopening review remarks (at least 6 characters).');
        return;
      }
      const ok = await runAction(
        `/api/admin/complaints/${complaintId}/reopen-review`,
        'POST',
        { decision: reopenDecision, remarks: reopenRemarks.trim() },
        `Reopening request ${reopenDecision === 'APPROVE' ? 'approved' : 'reviewed & closed'}.`
      );
      if (ok) {
        setModalMode(null);
        setReopenRemarks('');
      }
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-44 animate-pulse rounded bg-slate-200" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6">
        <p className="text-sm text-red-800">{error || 'Complaint not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to All Complaints</span>
        </button>
      </div>
    );
  }

  const {
    complaint,
    citizen,
    attachments,
    timeline,
    messages,
    internalNotes,
    assignmentHistory,
    feedback,
  } = detail;
  const proofAttachments = attachments.filter(
    (a) => a.fileRole === 'AFTER_PHOTO' || a.fileRole === 'RESOLUTION_PROOF'
  );
  const citizenAttachments = attachments.filter(
    (a) => a.fileRole !== 'AFTER_PHOTO' && a.fileRole !== 'RESOLUTION_PROOF'
  );

  return (
    <div className="space-y-6">
      {/* Top Bar + Quick Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to All Complaints</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {complaint.status === 'SUBMITTED' || complaint.status === 'UNDER_REVIEW' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleVerify()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verify Complaint</span>
            </button>
          ) : null}

          {complaint.status === 'REOPENED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setReopenDecision('APPROVE');
                setModalMode('reopen');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Review Reopening Request</span>
            </button>
          )}

          {complaint.status !== 'CLOSED' && complaint.status !== 'REJECTED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setModalMode('close')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Close Complaint</span>
            </button>
          )}

          {complaint.status !== 'REJECTED' && complaint.status !== 'CLOSED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setModalMode('reject')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reject Complaint</span>
            </button>
          )}
        </div>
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

      {/* Confirmation Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleModalSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {modalMode === 'reject'
                ? `Reject Complaint ${complaint.complaintNumber}`
                : modalMode === 'close'
                  ? `Confirm Closure of ${complaint.complaintNumber}`
                  : `Review Reopening Request (${complaint.complaintNumber})`}
            </h3>

            {modalMode === 'reject' && (
              <>
                <p className="text-xs text-slate-600">
                  Provide a mandatory official reason. This reason will be visible to the citizen.
                </p>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter mandatory rejection reason (minimum 8 characters)..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </>
            )}

            {modalMode === 'close' && (
              <>
                <p className="text-xs text-slate-600">
                  Confirm that resolution proof and remarks have been reviewed before marking CLOSED.
                </p>
                <textarea
                  rows={3}
                  value={closeRemarks}
                  onChange={(e) => setCloseRemarks(e.target.value)}
                  placeholder="Optional closure verification remarks..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </>
            )}

            {modalMode === 'reopen' && (
              <>
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">Decision</label>
                  <select
                    value={reopenDecision}
                    onChange={(e) => setReopenDecision(e.target.value as 'APPROVE' | 'DECLINE')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="APPROVE">Approve Reopening (Move to UNDER REVIEW)</option>
                    <option value="DECLINE">Decline Reopening (Restore CLOSED)</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  required
                  value={reopenRemarks}
                  onChange={(e) => setReopenRemarks(e.target.value)}
                  placeholder="Enter review notes for the citizen and department..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
                  modalMode === 'reject'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#0B1E3B] hover:bg-slate-800'
                }`}
              >
                {busy ? 'Saving...' : 'Confirm Action'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Header + Complaint Summary + Citizen Profile */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-bold text-slate-900">
                  {complaint.complaintNumber}
                </span>
                <span>·</span>
                <span>{complaint.category}</span>
                <span>·</span>
                <span>Priority: {complaint.priority}</span>
              </div>
              <h2 className="mt-1.5 text-xl font-bold text-slate-900">{complaint.title}</h2>
            </div>

            <div className="text-right">
              <span className="text-sm font-bold text-teal-700">
                {complaint.status.replace(/_/g, ' ')}
              </span>
              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                Submitted {complaint.submittedAt}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Full Complaint Description
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{complaint.description}</p>
          </div>

          <dl className="grid gap-4 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Street Location / Landmark</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{complaint.location}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Area / City / PIN</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {[complaint.area, complaint.city, complaint.pincode].filter(Boolean).join(', ')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Department</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {complaint.departmentName || 'Unassigned'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Assigned Officer</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {complaint.assignedOfficerName
                  ? `${complaint.assignedOfficerName} (${complaint.assignedOfficerEmail})`
                  : 'Not yet assigned'}
              </dd>
            </div>
          </dl>

          {complaint.rejectionReason && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
              <span className="font-semibold">Recorded Rejection Reason:</span>{' '}
              {complaint.rejectionReason}
            </div>
          )}

          {complaint.latitude !== null && complaint.longitude !== null && (
            <div className="border-t border-slate-200 pt-4">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Pinned Map Location ({complaint.latitude}, {complaint.longitude})
              </p>
              <LocationPickerMap
                latitude={complaint.latitude}
                longitude={complaint.longitude}
                readOnly
              />
            </div>
          )}
        </div>

        {/* Citizen Profile Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Citizen Profile</h3>
            <span
              className={`text-xs font-semibold ${
                citizen.active ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {citizen.active ? 'ACTIVE' : 'DEACTIVATED'}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-slate-500">Full Name</dt>
              <dd className="font-semibold text-slate-900">{citizen.fullName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="font-mono text-slate-800">{citizen.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Mobile &amp; Complaint Contact</dt>
              <dd className="font-mono text-slate-800">
                {citizen.mobile}
                {complaint.contactInfo && complaint.contactInfo !== citizen.mobile
                  ? ` · Alt: ${complaint.contactInfo}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Registered Address</dt>
              <dd className="text-slate-800">
                {[citizen.address, citizen.city, citizen.pincode].filter(Boolean).join(', ')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Member Since</dt>
              <dd className="font-mono text-slate-600">{citizen.createdAt}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onInspectCitizen(citizen.id)}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            View Full Citizen History
          </button>
        </div>
      </div>

      {/* Administrative Controls Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Priority & Department */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="border-b border-slate-200 pb-2.5 text-sm font-bold text-slate-900">
            Triage: Priority &amp; Department
          </h3>
          <div className="space-y-2">
            <label htmlFor="adm-priority" className="block text-xs font-medium text-slate-700">
              Set Priority
            </label>
            <div className="flex gap-2">
              <select
                id="adm-priority"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value as ComplaintPriority)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePrioritySave()}
                className="rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <label htmlFor="adm-dept" className="block text-xs font-medium text-slate-700">
              Assign Department
            </label>
            <div className="flex gap-2">
              <select
                id="adm-dept"
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="">Select department...</option>
                {lookups.departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDepartmentSave()}
                className="rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Route
              </button>
            </div>
          </div>
        </div>

        {/* Assign Officer */}
        <form
          onSubmit={handleAssignOfficer}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
            <UserCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">Assign Field Officer</h3>
          </div>
          <div>
            <label htmlFor="adm-officer" className="block text-xs font-medium text-slate-700">
              Active Officer
            </label>
            <select
              id="adm-officer"
              value={selectedOfficerId}
              onChange={(e) => setSelectedOfficerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">Choose an officer...</option>
              {lookups.officers.map((off) => (
                <option key={off.id} value={String(off.id)}>
                  {off.fullName} ({off.departmentName || 'General'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-off-remarks" className="block text-xs font-medium text-slate-700">
              Dispatch Instructions
            </label>
            <input
              id="adm-off-remarks"
              type="text"
              value={assignRemarks}
              onChange={(e) => setAssignRemarks(e.target.value)}
              placeholder="e.g. Inspect junction box within 24h"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            Assign Officer
          </button>

          {assignmentHistory && assignmentHistory.length > 0 && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Assignment History ({assignmentHistory.length})
              </p>
              <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                {assignmentHistory.map((h) => (
                  <li
                    key={h.id}
                    className={`rounded-md border p-2 ${
                      h.active
                        ? 'border-teal-200 bg-teal-50/50 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {h.officerName} · {h.active ? 'CURRENT' : 'PREVIOUS'}
                      </span>
                      <span className="font-mono tabular-nums">{h.assignedAt.slice(0, 16)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px]">
                      {h.departmentName || 'General'} · By {h.assignedByName}
                    </p>
                    {h.remarks && <p className="mt-0.5 italic">{h.remarks}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>

        {/* Change Status */}
        <form
          onSubmit={handleStatusSave}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
        >
          <h3 className="border-b border-slate-200 pb-2.5 text-sm font-bold text-slate-900">
            Update Workflow Status
          </h3>
          <div>
            <label htmlFor="adm-status" className="block text-xs font-medium text-slate-700">
              Target Status
            </label>
            <select
              id="adm-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as ComplaintStatus)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-status-rem" className="block text-xs font-medium text-slate-700">
              Admin Remark (Visible on Timeline)
            </label>
            <input
              id="adm-status-rem"
              type="text"
              value={statusRemarks}
              onChange={(e) => setStatusRemarks(e.target.value)}
              placeholder="Reason or milestone summary..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Apply Status Change
          </button>
        </form>
      </div>

      {/* Attachments, Resolution Proof & Internal Notes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Paperclip className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Citizen Images, Documents &amp; Additional Evidence ({citizenAttachments.length})
            </h3>
          </div>

          {citizenAttachments.length === 0 ? (
            <p className="text-xs text-slate-500">No citizen evidence files uploaded.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {citizenAttachments.map((att) => (
                <div
                  key={att.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                >
                  {att.fileType.startsWith('image/') ? (
                    <ProtectedAttachmentLink
                      attachmentId={att.id}
                      fileName={att.fileName}
                      fileType={att.fileType}
                      className="block w-full overflow-hidden rounded border border-slate-200 bg-white"
                    >
                      <ProtectedAttachmentImage
                        attachmentId={att.id}
                        alt={att.fileName}
                        className="h-32 w-full object-cover"
                      />
                    </ProtectedAttachmentLink>
                  ) : (
                    <div className="flex h-20 items-center justify-center rounded border border-slate-200 bg-white">
                      <FileText className="h-7 w-7 text-slate-400" aria-hidden="true" />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{att.fileName}</p>
                      <p className="text-[11px] text-slate-500">
                        {att.fileRole} · {att.uploadedByRole}
                      </p>
                    </div>
                    <ProtectedAttachmentLink
                      attachmentId={att.id}
                      fileName={att.fileName}
                      fileType={att.fileType}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline shrink-0"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Resolution Proof Section */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Officer Resolution Proof ({proofAttachments.length})
            </h4>
            {proofAttachments.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500">
                No officer resolution proof photos uploaded yet.
              </p>
            ) : (
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {proofAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 space-y-2 text-xs text-emerald-950"
                  >
                    {att.fileType.startsWith('image/') && (
                      <ProtectedAttachmentLink
                        attachmentId={att.id}
                        fileName={att.fileName}
                        fileType={att.fileType}
                        className="block w-full overflow-hidden rounded border border-emerald-200 bg-white"
                      >
                        <ProtectedAttachmentImage
                          attachmentId={att.id}
                          alt={att.fileName}
                          className="h-28 w-full object-cover"
                        />
                      </ProtectedAttachmentLink>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{att.fileName}</p>
                        <p className="text-[11px] text-emerald-800">
                          {att.fileRole} · {att.uploadedByName}
                        </p>
                      </div>
                      <ProtectedAttachmentLink
                        attachmentId={att.id}
                        fileName={att.fileName}
                        fileType={att.fileType}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Internal Admin Notes */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Lock className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Internal Administrative Notes (Staff Only)
            </h3>
          </div>

          <form onSubmit={handleSaveInternalNote} className="space-y-2.5">
            <textarea
              rows={2}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              placeholder="Record private audit notes for internal administration..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 cursor-pointer"
            >
              Add Internal Note
            </button>
          </form>

          {internalNotes.length === 0 ? (
            <p className="text-xs text-slate-500">No internal notes recorded yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {internalNotes.map((n) => (
                <li key={n.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="text-slate-800">{n.note}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {n.authorName} · {n.createdAt}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {feedback && (
            <div className="border-t border-slate-200 pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Citizen Resolution Feedback
              </h4>
              <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <div className="flex items-center gap-1 text-amber-500">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`h-3.5 w-3.5 ${
                        s <= feedback.rating ? 'fill-amber-500' : 'text-slate-300'
                      }`}
                    />
                  ))}
                  <span className="ml-1.5 font-mono text-xs font-bold text-slate-900">
                    {feedback.rating}/5
                  </span>
                </div>
                {feedback.comments && (
                  <p className="mt-1.5 text-xs text-slate-800">{feedback.comments}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Status Timeline + Citizen Messages */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
            Status History &amp; Officer Updates
          </h3>
          <ol className="mt-4 space-y-3">
            {timeline.map((step) => (
              <li key={step.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {step.newStatus.replace(/_/g, ' ')}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">{step.createdAt}</span>
                </div>
                <p className="mt-1 text-xs text-slate-700">{step.remarks}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {step.updatedByName} ({step.updatedByRole})
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <MessageSquare className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Messages with Citizen ({messages.length})
            </h3>
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500">No messages exchanged on this complaint yet.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg border p-3 text-xs ${
                    m.senderRole === 'ADMIN'
                      ? 'border-teal-200 bg-teal-50/50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {m.senderName} ({m.senderRole}) · {m.subject}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {m.createdAt}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{m.message}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendCitizenMessage} className="space-y-2.5 border-t border-slate-200 pt-4">
            <input
              type="text"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="Subject (e.g. Inspection schedule notice)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <textarea
              rows={2}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Send direct message to citizen..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send Message to Citizen</span>
            </button>
          </form>
        </div>
      </div>

      {/* Complete Complaint Activity History */}
      {detail.complaintActivityLogs && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Complete Complaint Activity History ({detail.complaintActivityLogs.length})
            </h3>
            <span className="text-[11px] text-slate-500">
              Immutable system audit trail for {complaint.complaintNumber}
            </span>
          </div>

          {detail.complaintActivityLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No audit trail entries recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2">Audit Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.complaintActivityLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {log.createdAt}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2 pr-3 text-slate-700 whitespace-nowrap">
                        {log.actorName}
                        {log.actorRole ? ` (${log.actorRole})` : ''}
                      </td>
                      <td className="py-2 text-slate-700">{log.details || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
