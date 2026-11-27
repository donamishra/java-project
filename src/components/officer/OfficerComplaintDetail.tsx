import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileText,
  MessageSquare,
  Paperclip,
  PlayCircle,
  Send,
  Upload,
} from 'lucide-react';
import type { OfficerComplaintDetail } from '../../types/civic';
import { LocationPickerMap } from '../citizen/LocationPickerMap';
import {
  ProtectedAttachmentImage,
  ProtectedAttachmentLink,
} from '../common/ProtectedAttachment';
import { apiFetch } from '../../utils/authSession';

interface OfficerComplaintDetailProps {
  complaintId: number;
  onBack: () => void;
  onToast: (message: string) => void;
  onDataChanged: () => void;
}

export function OfficerComplaintDetailView({
  complaintId,
  onBack,
  onToast,
  onDataChanged,
}: OfficerComplaintDetailProps) {
  const [detail, setDetail] = useState<OfficerComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Progress update form
  const [progressRemarks, setProgressRemarks] = useState('');

  // Before/After/Proof upload form
  const [photoRole, setPhotoRole] = useState<'BEFORE_PHOTO' | 'AFTER_PHOTO' | 'RESOLUTION_PROOF'>(
    'BEFORE_PHOTO'
  );
  const [photoNote, setPhotoNote] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  // Resolution form
  const [resolutionDetails, setResolutionDetails] = useState('');
  const [resolutionFiles, setResolutionFiles] = useState<File[]>([]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/officer/complaints/${complaintId}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load assigned complaint details.');
        return;
      }
      setDetail(payload as OfficerComplaintDetail);
    } catch {
      setError('Network error while loading complaint details.');
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleAcceptAssignment() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/officer/complaints/${complaintId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to accept assignment.');
        return;
      }
      onToast('Assignment accepted. Status moved to IN PROGRESS.');
      await loadDetail();
      onDataChanged();
    } catch {
      setError('Network error while accepting assignment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProgressSubmit(e: FormEvent) {
    e.preventDefault();
    if (progressRemarks.trim().length < 6) {
      setError('Please enter progress remarks (minimum 6 characters).');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/officer/complaints/${complaintId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ remarks: progressRemarks.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to record work progress.');
        return;
      }
      setProgressRemarks('');
      onToast('Field progress remark saved and citizen notified.');
      await loadDetail();
      onDataChanged();
    } catch {
      setError('Network error while saving progress.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(e: FormEvent) {
    e.preventDefault();
    if (photoFiles.length === 0) {
      setError('Please select at least one photograph or proof file to upload.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('fileRole', photoRole);
      if (photoNote.trim()) {
        formData.append('note', photoNote.trim());
      }
      for (const file of photoFiles) {
        formData.append('files', file);
      }

      const res = await apiFetch(`/api/officer/complaints/${complaintId}/attachments`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to upload field photographs.');
        return;
      }
      setPhotoFiles([]);
      setPhotoNote('');
      onToast(`Uploaded ${payload.uploadedCount} ${photoRole.replace(/_/g, ' ').toLowerCase()} file(s).`);
      await loadDetail();
      onDataChanged();
    } catch {
      setError('Network error while uploading field photographs.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResolveSubmit(e: FormEvent) {
    e.preventDefault();
    if (resolutionDetails.trim().length < 10) {
      setError('Please enter detailed resolution notes (minimum 10 characters).');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('resolutionDetails', resolutionDetails.trim());
      for (const file of resolutionFiles) {
        formData.append('files', file);
      }

      const res = await apiFetch(`/api/officer/complaints/${complaintId}/resolve`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to submit resolution.');
        return;
      }
      setResolutionDetails('');
      setResolutionFiles([]);
      onToast('Complaint marked RESOLVED. Administration and citizen have been notified.');
      await loadDetail();
      onDataChanged();
    } catch {
      setError('Network error while submitting resolution.');
    } finally {
      setBusy(false);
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
        <p className="text-sm text-red-800">{error || 'Unable to open complaint.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Assigned Complaints</span>
        </button>
      </div>
    );
  }

  const { complaint, attachments, timeline, citizenMessages } = detail;
  const isFinalized = complaint.status === 'CLOSED' || complaint.status === 'REJECTED';
  const canAccept =
    complaint.status !== 'IN_PROGRESS' &&
    complaint.status !== 'RESOLVED' &&
    complaint.status !== 'CLOSED' &&
    complaint.status !== 'REJECTED';

  const officerAttachments = attachments.filter(
    (a) =>
      a.fileRole === 'BEFORE_PHOTO' ||
      a.fileRole === 'AFTER_PHOTO' ||
      a.fileRole === 'RESOLUTION_PROOF'
  );
  const citizenAttachments = attachments.filter(
    (a) =>
      a.fileRole !== 'BEFORE_PHOTO' &&
      a.fileRole !== 'AFTER_PHOTO' &&
      a.fileRole !== 'RESOLUTION_PROOF'
  );

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Assigned Complaints</span>
        </button>

        {canAccept && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAcceptAssignment()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            <PlayCircle className="h-4 w-4" aria-hidden="true" />
            <span>Accept Assignment &amp; Start Work</span>
          </button>
        )}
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

      {/* Complaint Details + Citizen Info */}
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
                Assigned {complaint.assignedAt.slice(0, 16)}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Citizen Grievance Description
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
                {complaint.departmentName || 'General Operations'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Assigned By</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{complaint.assignedByName}</dd>
            </div>
          </dl>

          {complaint.assignmentRemarks && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3.5 text-xs text-slate-900">
              <span className="font-bold text-teal-900">Admin Dispatch Instructions:</span>{' '}
              {complaint.assignmentRemarks}
            </div>
          )}

          {complaint.latitude !== null && complaint.longitude !== null && (
            <div className="border-t border-slate-200 pt-4">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Site Coordinates ({complaint.latitude}, {complaint.longitude})
              </p>
              <LocationPickerMap
                latitude={complaint.latitude}
                longitude={complaint.longitude}
                readOnly
              />
            </div>
          )}
        </div>

        {/* Citizen Contact & Info Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 space-y-4">
          <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
            Citizen Contact &amp; Submission Info
          </h3>
          <dl className="space-y-3 text-xs">
            <div>
              <dt className="text-slate-500">Reported By</dt>
              <dd className="font-semibold text-slate-900">{complaint.citizenName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Mobile Number</dt>
              <dd className="font-mono text-slate-800">{complaint.citizenMobile}</dd>
            </div>
            {complaint.contactInfo && complaint.contactInfo !== complaint.citizenMobile && (
              <div>
                <dt className="text-slate-500">On-Site Contact Info</dt>
                <dd className="font-mono text-slate-800">{complaint.contactInfo}</dd>
              </div>
            )}
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="font-mono text-slate-800">{complaint.citizenEmail}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Submitted Timestamp</dt>
              <dd className="font-mono text-slate-600 tabular-nums">{complaint.submittedAt}</dd>
            </div>
          </dl>

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Additional Citizen Info &amp; Messages ({citizenMessages.length})
              </h4>
            </div>
            {citizenMessages.length === 0 ? (
              <p className="text-xs text-slate-500">
                No additional messages submitted by citizen.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {citizenMessages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {m.senderName} ({m.senderRole})
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {m.createdAt.slice(0, 16)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-medium text-slate-700">{m.subject}</p>
                    <p className="mt-1 text-slate-600">{m.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Officer Field Execution Controls */}
      {!isFinalized && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* 1. Update Progress & Work Remarks */}
          <form
            onSubmit={handleProgressSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
              <Send className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Update Work Progress</h3>
            </div>
            <p className="text-xs text-slate-500">
              Record field inspection notes, crew dispatch updates, or repair milestones.
            </p>
            <textarea
              rows={3}
              required
              value={progressRemarks}
              onChange={(e) => setProgressRemarks(e.target.value)}
              placeholder="e.g. Site inspected; asphalt crew dispatched with patching material..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Post Progress Update'}
            </button>
          </form>

          {/* 2. Upload Before / After Photographs */}
          <form
            onSubmit={handlePhotoUpload}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
              <Camera className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Upload Site Photographs</h3>
            </div>
            <div>
              <label htmlFor="off-photo-role" className="block text-xs font-medium text-slate-700">
                Photograph Stage
              </label>
              <select
                id="off-photo-role"
                value={photoRole}
                onChange={(e) =>
                  setPhotoRole(
                    e.target.value as 'BEFORE_PHOTO' | 'AFTER_PHOTO' | 'RESOLUTION_PROOF'
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="BEFORE_PHOTO">Before Work Photograph</option>
                <option value="AFTER_PHOTO">After Repair Photograph</option>
                <option value="RESOLUTION_PROOF">Resolution Proof Document / Photo</option>
              </select>
            </div>
            <div>
              <label htmlFor="off-photo-files" className="block text-xs font-medium text-slate-700">
                Select Files (max 4, JPG/PNG/WEBP/PDF)
              </label>
              <input
                id="off-photo-files"
                type="file"
                multiple
                accept="image/*,.pdf"
                onChange={(e) => setPhotoFiles(Array.from(e.target.files || []))}
                className="mt-1 w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-slate-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
              />
            </div>
            <input
              type="text"
              value={photoNote}
              onChange={(e) => setPhotoNote(e.target.value)}
              placeholder="Optional caption for timeline..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Field Media</span>
            </button>
          </form>

          {/* 3. Complete Work & Submit Resolution */}
          <form
            onSubmit={handleResolveSubmit}
            className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-3"
          >
            <div className="flex items-center gap-2 border-b border-emerald-200 pb-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Complete &amp; Resolve Work</h3>
            </div>
            <p className="text-xs text-slate-600">
              Marks status RESOLVED, notifies Citizen &amp; Admin for final closure review.
            </p>
            <textarea
              rows={3}
              required
              value={resolutionDetails}
              onChange={(e) => setResolutionDetails(e.target.value)}
              placeholder="Describe completed work, materials used, and verification notes (min 10 chars)..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
            <div>
              <label htmlFor="off-res-files" className="block text-xs font-medium text-slate-700">
                Attach Resolution Proof (optional)
              </label>
              <input
                id="off-res-files"
                type="file"
                multiple
                accept="image/*,.pdf"
                onChange={(e) => setResolutionFiles(Array.from(e.target.files || []))}
                className="mt-1 w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Submitting...' : 'Submit Resolution & Mark Resolved'}
            </button>
          </form>
        </div>
      )}

      {/* Evidence Attachments + Timeline */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Paperclip className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Evidence &amp; Field Proof ({attachments.length})
            </h3>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Citizen Submitted Evidence ({citizenAttachments.length})
            </h4>
            {citizenAttachments.length === 0 ? (
              <p className="text-xs text-slate-500">No citizen evidence files attached.</p>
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
                          className="h-28 w-full object-cover"
                        />
                      </ProtectedAttachmentLink>
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded border border-slate-200 bg-white">
                        <FileText className="h-7 w-7 text-slate-400" aria-hidden="true" />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800">{att.fileName}</span>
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
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Officer Before / After &amp; Resolution Proof ({officerAttachments.length})
            </h4>
            {officerAttachments.length === 0 ? (
              <p className="text-xs text-slate-500">No field photos or resolution proof uploaded yet.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {officerAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2"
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
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{att.fileName}</p>
                        <p className="text-[11px] text-emerald-800">{att.fileRole}</p>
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

        {/* Status Timeline */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
            Status &amp; Work History ({timeline.length})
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
      </div>
    </div>
  );
}
