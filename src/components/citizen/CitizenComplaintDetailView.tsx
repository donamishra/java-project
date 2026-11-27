import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  Star,
} from 'lucide-react';
import type { CitizenComplaintDetail, ComplaintStatus } from '../../types/civic';
import { LocationPickerMap } from './LocationPickerMap';
import { ProtectedAttachmentLink } from '../common/ProtectedAttachment';
import { apiFetch } from '../../utils/authSession';

interface CitizenComplaintDetailViewProps {
  complaintId: number;
  onBack: () => void;
  onUpdated: () => void;
}

const WORKFLOW_STAGES: ComplaintStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];

function formatStatus(status: string): string {
  return status.replace(/_/g, ' ');
}

export function CitizenComplaintDetailView({
  complaintId,
  onBack,
  onUpdated,
}: CitizenComplaintDetailViewProps) {
  const [detail, setDetail] = useState<CitizenComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Follow-up message state
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgType, setMsgType] = useState<'COMPLAINT_MESSAGE' | 'ADDITIONAL_INFO'>('COMPLAINT_MESSAGE');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Additional evidence upload state
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Feedback state
  const [rating, setRating] = useState(5);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Reopen / close state
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [submittingTransition, setSubmittingTransition] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load complaint details.');
        return;
      }
      setDetail(payload as CitizenComplaintDetail);
    } catch {
      setError('Network error while loading complaint details.');
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setActionToast(null);
    if (msgBody.trim().length < 3) {
      setError('Please enter a message before sending.');
      return;
    }

    setSendingMsg(true);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          subject: msgSubject.trim() || 'Citizen Follow-up',
          message: msgBody.trim(),
          messageType: msgType,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Failed to send message.');
        return;
      }
      setMsgSubject('');
      setMsgBody('');
      setActionToast('Message sent and saved to the Admin Communication Center.');
      await loadDetail();
      onUpdated();
    } catch {
      setError('Network error while sending message.');
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleUploadEvidence(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setActionToast(null);
    if (evidenceFiles.length === 0) {
      setError('Please choose at least one image or document to upload.');
      return;
    }

    const fd = new FormData();
    evidenceFiles.forEach((f) => fd.append('files', f));
    fd.append('note', evidenceNote.trim());

    setUploadingEvidence(true);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}/evidence`, {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to upload additional evidence.');
        return;
      }
      setEvidenceFiles([]);
      setEvidenceNote('');
      setActionToast('Additional supporting evidence uploaded.');
      await loadDetail();
      onUpdated();
    } catch {
      setError('Network error while uploading files.');
    } finally {
      setUploadingEvidence(false);
    }
  }

  async function handleSubmitFeedback(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setActionToast(null);
    setSubmittingFeedback(true);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rating, comments: feedbackComments.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to submit feedback.');
        return;
      }
      setFeedbackComments('');
      setActionToast('Thank you! Your resolution rating and feedback have been saved.');
      await loadDetail();
      onUpdated();
    } catch {
      setError('Network error while saving feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  }

  async function handleConfirmClose() {
    setError(null);
    setActionToast(null);
    setSubmittingTransition(true);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ remarks: 'Citizen confirmed satisfactory resolution.' }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to close complaint.');
        return;
      }
      setActionToast('Complaint confirmed as CLOSED.');
      await loadDetail();
      onUpdated();
    } catch {
      setError('Network error while closing complaint.');
    } finally {
      setSubmittingTransition(false);
    }
  }

  async function handleReopenSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setActionToast(null);
    if (reopenReason.trim().length < 10) {
      setError('Please describe why this complaint needs reopening (at least 10 characters).');
      return;
    }

    setSubmittingTransition(true);
    try {
      const res = await apiFetch(`/api/citizen/complaints/${complaintId}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason: reopenReason.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to submit reopening request.');
        return;
      }
      setReopenReason('');
      setShowReopenBox(false);
      setActionToast('Complaint reopened and administration notified.');
      await loadDetail();
      onUpdated();
    } catch {
      setError('Network error while requesting reopening.');
    } finally {
      setSubmittingTransition(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-44 animate-pulse rounded bg-slate-200" />
        <div className="h-48 w-full animate-pulse rounded-xl bg-white border border-slate-200" />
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
          <span>Back to My Complaints</span>
        </button>
      </div>
    );
  }

  const { complaint, timeline, attachments, messages, feedback } = detail;
  const activeStageIndex = WORKFLOW_STAGES.indexOf(complaint.status);
  const canClose = complaint.status === 'RESOLVED';
  const canReopen = complaint.status === 'RESOLVED' || complaint.status === 'CLOSED';
  const canGiveFeedback = (complaint.status === 'RESOLVED' || complaint.status === 'CLOSED') && !feedback;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Complaints</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {canClose && (
            <button
              type="button"
              disabled={submittingTransition}
              onClick={() => void handleConfirmClose()}
              className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              Confirm Resolution &amp; Close
            </button>
          )}
          {canReopen && (
            <button
              type="button"
              onClick={() => setShowReopenBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Request Reopening</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {actionToast && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{actionToast}</span>
        </div>
      )}

      {showReopenBox && (
        <form onSubmit={handleReopenSubmit} className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h3 className="text-sm font-bold text-amber-950">Submit Reopening Request</h3>
          <p className="mt-1 text-xs text-amber-900">
            Explain what remains unresolved so administration can re-dispatch the department.
          </p>
          <textarea
            rows={3}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Describe why this issue needs to be reopened..."
            className="mt-3 w-full rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReopenBox(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingTransition}
              className="rounded-lg bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer"
            >
              {submittingTransition ? 'Submitting...' : 'Confirm Reopen'}
            </button>
          </div>
        </form>
      )}

      {/* Primary Overview Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-bold text-slate-900">{complaint.complaintNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{complaint.category}</span>
              <span aria-hidden="true">·</span>
              <span>Priority: {complaint.priority}</span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">{complaint.title}</h2>
          </div>

          <div className="text-right">
            <span className="text-sm font-bold text-teal-700">{formatStatus(complaint.status)}</span>
            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
              Updated {complaint.updatedAt}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-700">{complaint.description}</p>

        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Location</dt>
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
              {complaint.departmentName || 'Pending Administrative Triage'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Assigned Officer</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {complaint.assignedOfficerName || 'Not yet assigned'}
            </dd>
          </div>
        </dl>

        {complaint.rejectionReason && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
            <span className="font-semibold">Rejection Reason:</span> {complaint.rejectionReason}
          </div>
        )}

        {/* Workflow Progress Bar */}
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="text-xs font-semibold text-slate-700">Visual Status Tracking</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const reached = activeStageIndex >= idx;
              return (
                <div
                  key={stage}
                  className={`rounded-md border px-2 py-2 text-center text-[11px] font-medium ${
                    reached
                      ? 'border-teal-600 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  {formatStatus(stage)}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Location Map (if pinned) + Status History */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h3 className="border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
            Status Timeline &amp; Officer/Admin Updates
          </h3>
          <ol className="mt-4 space-y-3">
            {timeline.map((step) => (
              <li key={step.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {formatStatus(step.newStatus)}
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {step.createdAt}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-700">{step.remarks}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {step.updatedByName} ({step.updatedByRole})
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-6 lg:col-span-5">
          {complaint.latitude !== null && complaint.longitude !== null && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="mb-3 text-base font-bold text-slate-900">Pinned Map Location</h3>
              <LocationPickerMap
                latitude={complaint.latitude}
                longitude={complaint.longitude}
                readOnly
              />
              <p className="mt-2 font-mono text-xs text-slate-500 tabular-nums">
                Lat {complaint.latitude}, Lng {complaint.longitude}
              </p>
            </div>
          )}

          {/* Attachments & Evidence Upload */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Paperclip className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">Uploaded Evidence</h3>
            </div>

            {attachments.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No files attached yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <div className="truncate">
                        <p className="truncate font-medium text-slate-900">{att.fileName}</p>
                        <p className="text-[11px] text-slate-500">
                          {att.fileRole} · {att.uploadedByRole}
                        </p>
                      </div>
                    </div>
                    <ProtectedAttachmentLink
                      attachmentId={att.id}
                      fileName={att.fileName}
                      fileType={att.fileType}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline shrink-0"
                    />
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleUploadEvidence} className="mt-4 space-y-2.5 border-t border-slate-200 pt-4">
              <label htmlFor="add-evidence-files" className="block text-xs font-semibold text-slate-700">
                Upload Additional Evidence
              </label>
              <input
                id="add-evidence-files"
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setEvidenceFiles(Array.from(e.target.files || []).slice(0, 4))
                }
                className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
              />
              <input
                type="text"
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="Optional note about this evidence"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="submit"
                disabled={uploadingEvidence}
                className="w-full rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {uploadingEvidence ? 'Uploading...' : 'Attach Evidence'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Citizen-Admin Communication History */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <MessageSquare className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900">
            Complaint Communication &amp; Additional Information
          </h3>
        </div>

        <div className="mt-4 space-y-3">
          {messages.length === 0 ? (
            <p className="text-sm text-slate-500">
              No messages on this complaint yet. Send a follow-up or additional information below.
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg border p-3.5 ${
                  m.senderRole === 'ADMIN'
                    ? 'border-teal-200 bg-teal-50/50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">
                    {m.senderName} ({m.senderRole}) · {m.subject}
                  </p>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {m.createdAt}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-700">{m.message}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSendMessage} className="mt-5 space-y-3 border-t border-slate-200 pt-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="Subject (e.g. Updated site access details)"
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
            <select
              value={msgType}
              onChange={(e) =>
                setMsgType(e.target.value as 'COMPLAINT_MESSAGE' | 'ADDITIONAL_INFO')
              }
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            >
              <option value="COMPLAINT_MESSAGE">Message to Administration</option>
              <option value="ADDITIONAL_INFO">Additional Information</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={msgBody}
            onChange={(e) => setMsgBody(e.target.value)}
            placeholder="Write additional context or reply to administration..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingMsg}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sendingMsg ? 'Sending...' : 'Send Message'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Feedback & Rating Section */}
      {(canGiveFeedback || feedback) && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">Resolution Feedback &amp; Rating</h3>
          {feedback ? (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-4 w-4 ${star <= feedback.rating ? 'fill-amber-500' : 'text-slate-300'}`}
                  />
                ))}
                <span className="ml-2 font-mono text-xs font-bold text-slate-900">
                  {feedback.rating}/5
                </span>
              </div>
              {feedback.comments && (
                <p className="mt-2 text-sm text-slate-700">{feedback.comments}</p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitFeedback} className="mt-4 space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700">Rating:</span>
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`Rate ${value} out of 5`}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        value <= rating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
                <span className="font-mono text-xs font-semibold text-slate-700">{rating}/5</span>
              </div>
              <textarea
                rows={3}
                value={feedbackComments}
                onChange={(e) => setFeedbackComments(e.target.value)}
                placeholder="Share feedback on timeliness and repair quality..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
              <button
                type="submit"
                disabled={submittingFeedback}
                className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {submittingFeedback ? 'Saving Feedback...' : 'Submit Feedback'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
