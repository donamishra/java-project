import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  MailOpen,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  Star,
} from 'lucide-react';
import type { AdminCommunicationDetail, AdminCommunicationItem } from '../../types/civic';
import { ProtectedAttachmentLink } from '../common/ProtectedAttachment';
import { apiFetch } from '../../utils/authSession';

interface AdminCommunicationCenterProps {
  onToast: (message: string) => void;
  onDataChanged: () => void;
  onOpenComplaint: (complaintId: number) => void;
}

type CommFilter =
  | 'ALL'
  | 'UNREAD'
  | 'COMPLAINT_RELATED'
  | 'GENERAL_INQUIRIES'
  | 'FEEDBACK'
  | 'SERVICE_REQUESTS'
  | 'REOPENING_REQUESTS';

const SERVICE_STATUSES = ['PENDING', 'IN_REVIEW', 'APPROVED', 'COMPLETED', 'REJECTED'];

export function AdminCommunicationCenter({
  onToast,
  onDataChanged,
  onOpenComplaint,
}: AdminCommunicationCenterProps) {
  const [items, setItems] = useState<AdminCommunicationItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    unread: 0,
    complaintRelated: 0,
    generalInquiries: 0,
    feedback: 0,
    serviceRequests: 0,
    reopeningRequests: 0,
  });
  const [filter, setFilter] = useState<CommFilter>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<{
    source: 'MESSAGE' | 'FEEDBACK' | 'SERVICE_REQUEST';
    sourceId: number;
  } | null>(null);
  const [detail, setDetail] = useState<AdminCommunicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ filter, search });
      const res = await apiFetch(`/api/admin/communications?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load citizen communications.');
        return;
      }
      setItems((payload.items || []) as AdminCommunicationItem[]);
      if (payload.counts) setCounts(payload.counts);
    } catch {
      setError('Network error while loading Citizen Communication Center.');
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

  const loadDetail = useCallback(
    async (source: 'MESSAGE' | 'FEEDBACK' | 'SERVICE_REQUEST', sourceId: number) => {
      setDetailLoading(true);
      setError(null);
      try {
        const res = await apiFetch(`/api/admin/communications/${source}/${sourceId}`, {
          credentials: 'include',
        });
        const payload = await res.json();
        if (!res.ok) {
          setError(payload.error || 'Unable to open message.');
          return;
        }
        const d = payload as AdminCommunicationDetail;
        setDetail(d);
        setReplySubject(`Re: ${d.item.subject}`);
      } catch {
        setError('Network error while loading conversation history.');
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function handleSelectItem(item: AdminCommunicationItem) {
    setSelected({ source: item.source, sourceId: item.sourceId });
    await loadDetail(item.source, item.sourceId);
  }

  async function handleMarkRead() {
    if (!selected) return;
    const res = await apiFetch(
      `/api/admin/communications/${selected.source}/${selected.sourceId}/read`,
      { method: 'PATCH', credentials: 'include' }
    );
    if (res.ok) {
      onToast('Marked as read.');
      await Promise.all([loadList(), loadDetail(selected.source, selected.sourceId)]);
      onDataChanged();
    }
  }

  async function handleReplySubmit(e: FormEvent) {
    e.preventDefault();
    if (!selected || replyBody.trim().length < 3) {
      setError('Please enter a reply message (minimum 3 characters).');
      return;
    }

    setSendingReply(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/admin/communications/${selected.source}/${selected.sourceId}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            subject: replySubject.trim(),
            message: replyBody.trim(),
          }),
        }
      );
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to send reply.');
        return;
      }
      setReplyBody('');
      onToast('Reply saved and delivered to citizen.');
      await Promise.all([loadList(), loadDetail(selected.source, selected.sourceId)]);
      onDataChanged();
    } catch {
      setError('Network error while sending reply.');
    } finally {
      setSendingReply(false);
    }
  }

  async function handleServiceStatusUpdate(status: string) {
    if (!selected || selected.source !== 'SERVICE_REQUEST') return;
    const res = await apiFetch(`/api/admin/service-requests/${selected.sourceId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Service request updated to ${status}.`);
      await Promise.all([loadList(), loadDetail(selected.source, selected.sourceId)]);
      onDataChanged();
    }
  }

  const filterButtons: Array<{ key: CommFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: counts.all },
    { key: 'UNREAD', label: 'Unread', count: counts.unread },
    { key: 'COMPLAINT_RELATED', label: 'Complaint-related', count: counts.complaintRelated },
    { key: 'GENERAL_INQUIRIES', label: 'General inquiries', count: counts.generalInquiries },
    { key: 'FEEDBACK', label: 'Feedback', count: counts.feedback },
    { key: 'SERVICE_REQUESTS', label: 'Service requests', count: counts.serviceRequests },
    { key: 'REOPENING_REQUESTS', label: 'Reopening requests', count: counts.reopeningRequests },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Filter Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Citizen Communication Center</h2>
            <p className="text-xs text-slate-500">
              Centralized inbox for all citizen messages, additional info, documents, feedback, contact queries, service requests, and reopening requests.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sender, subject, or ID..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          {filterButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setFilter(btn.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filter === btn.key
                  ? 'border-[#0B1E3B] bg-[#0B1E3B] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {btn.label}{' '}
              <span className="ml-1 font-mono tabular-nums opacity-80">({btn.count})</span>
            </button>
          ))}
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

      {/* Split Pane Inbox */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-5 overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">
            Inbox Submissions ({items.length})
          </div>
          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No citizen submissions match this filter.
            </div>
          ) : (
            <ul className="max-h-[680px] divide-y divide-slate-100 overflow-y-auto">
              {items.map((item) => {
                const isSelected =
                  selected?.source === item.source && selected.sourceId === item.sourceId;
                return (
                  <li key={item.uid}>
                    <button
                      type="button"
                      onClick={() => void handleSelectItem(item)}
                      className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/70'
                          : item.readStatus === 0
                            ? 'bg-slate-50/90 hover:bg-slate-100/70'
                            : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-teal-800">
                          {item.itemType.replace(/_/g, ' ')}
                          {item.complaintNumber ? ` · ${item.complaintNumber}` : ''}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {item.createdAt.slice(0, 16)}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-sm ${
                          item.readStatus === 0
                            ? 'font-bold text-slate-950'
                            : 'font-medium text-slate-800'
                        }`}
                      >
                        {item.subject}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.body}</p>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          From {item.senderName}
                          {item.attachmentCount > 0
                            ? ` · ${item.attachmentCount} attachment(s)`
                            : ''}
                        </span>
                        {item.readStatus === 0 && (
                          <span className="font-semibold text-amber-700">Unread</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Detail + Reply Pane */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          {!selected ? (
            <div className="flex h-96 flex-col items-center justify-center text-center text-slate-500">
              <MailOpen className="h-10 w-10 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Select a citizen submission to inspect details and reply
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Every message, inquiry, feedback rating, and request is stored permanently.
              </p>
            </div>
          ) : detailLoading || !detail ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <div className="space-y-5">
              {/* Item Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="font-mono text-xs font-semibold text-teal-800">
                    {detail.item.itemType.replace(/_/g, ' ')}
                  </span>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">{detail.item.subject}</h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                    Received {detail.item.createdAt}
                  </p>
                </div>

                {detail.item.readStatus === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    <span>Mark as Read</span>
                  </button>
                )}
              </div>

              {/* Body + Rating/Service Controls */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
                {detail.item.rating !== undefined && (
                  <div className="mb-2 flex items-center gap-1 text-amber-500">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${
                          s <= (detail.item.rating || 0) ? 'fill-amber-500' : 'text-slate-300'
                        }`}
                      />
                    ))}
                    <span className="ml-2 font-mono text-xs font-bold text-slate-900">
                      {detail.item.rating}/5
                    </span>
                  </div>
                )}
                <p className="leading-relaxed">{detail.item.body}</p>
                {detail.item.source === 'SERVICE_REQUEST' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-xs">
                    <span className="font-semibold text-slate-700">Service Status:</span>
                    <select
                      value={detail.item.serviceStatus || 'PENDING'}
                      onChange={(e) => void handleServiceStatusUpdate(e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                    >
                      {SERVICE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Sender Details + Linked Complaint */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-1">
                  <p className="font-bold text-slate-900">Sender Details</p>
                  <p className="text-slate-800">{detail.sender.fullName}</p>
                  <p className="font-mono text-slate-600">{detail.sender.email || 'No email'}</p>
                  {detail.sender.mobile && (
                    <p className="font-mono text-slate-600">{detail.sender.mobile}</p>
                  )}
                  {detail.sender.profile && (
                    <p className="text-slate-500">
                      {[detail.sender.profile.city, detail.sender.profile.pincode]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                {detail.relatedComplaint ? (
                  <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Related Complaint</span>
                      <button
                        type="button"
                        onClick={() => onOpenComplaint(detail.relatedComplaint!.id)}
                        className="font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        Open Complaint
                      </button>
                    </div>
                    <p className="font-mono font-semibold text-slate-900">
                      {detail.relatedComplaint.complaintNumber} ·{' '}
                      {detail.relatedComplaint.status.replace(/_/g, ' ')}
                    </p>
                    <p className="text-slate-700">{detail.relatedComplaint.title}</p>
                    <p className="text-slate-500">{detail.relatedComplaint.location}</p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                    General communication (not tied to a specific complaint ticket).
                  </div>
                )}
              </div>

              {/* Supporting Documents / Evidence on Linked Complaint */}
              {detail.attachments.length > 0 && (
                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Paperclip className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    <span>Uploaded Supporting Documents &amp; Evidence ({detail.attachments.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detail.attachments.map((att) => (
                      <ProtectedAttachmentLink
                        key={att.id}
                        attachmentId={att.id}
                        fileName={att.fileName}
                        fileType={att.fileType}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 hover:bg-slate-100"
                      >
                        <span>{att.fileName}</span>
                        <ExternalLink className="h-3 w-3 text-teal-700" />
                      </ProtectedAttachmentLink>
                    ))}
                  </div>
                </div>
              )}

              {/* Complete Conversation History */}
              <div className="space-y-2.5 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <MessageSquare className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  <span>Complete Conversation History ({detail.conversationHistory.length})</span>
                </div>
                {detail.conversationHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No prior message thread recorded.</p>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {detail.conversationHistory.map((h) => (
                      <div
                        key={h.id}
                        className={`rounded-lg border p-3 text-xs ${
                          h.senderRole === 'ADMIN'
                            ? 'border-teal-200 bg-teal-50/50'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {h.senderName} ({h.senderRole}) · {h.subject}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {h.createdAt}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{h.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reply Form */}
              <form onSubmit={handleReplySubmit} className="space-y-2.5 border-t border-slate-200 pt-4">
                <label className="block text-xs font-bold text-slate-900">Reply to Citizen</label>
                <input
                  type="text"
                  value={replySubject}
                  onChange={(e) => setReplySubject(e.target.value)}
                  placeholder="Reply subject"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
                <textarea
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Write official response to citizen..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  disabled={sendingReply}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{sendingReply ? 'Sending Reply...' : 'Send Reply & Mark Read'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
