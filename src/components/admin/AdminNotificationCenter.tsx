import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, CheckCheck, ExternalLink } from 'lucide-react';
import type { AdminNotificationData, CitizenNotificationItem } from '../../types/civic';
import { apiFetch } from '../../utils/authSession';

interface AdminNotificationCenterProps {
  onOpenComplaint: (complaintId: number) => void;
  onDataChanged: () => void;
}

export function AdminNotificationCenter({
  onOpenComplaint,
  onDataChanged,
}: AdminNotificationCenterProps) {
  const [notifications, setNotifications] = useState<CitizenNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/notifications?unreadOnly=${unreadOnly ? 'true' : 'false'}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load notifications.');
        return;
      }
      const data = payload as AdminNotificationData;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      setError('Network error while loading notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: number) {
    try {
      const res = await apiFetch(`/api/admin/notifications/${id}/read`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (res.ok) {
        await loadNotifications();
        onDataChanged();
      }
    } catch {
      setError('Unable to mark notification as read.');
    }
  }

  async function markAllRead() {
    try {
      const res = await apiFetch('/api/admin/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        await loadNotifications();
        onDataChanged();
      }
    } catch {
      setError('Unable to mark all notifications as read.');
    }
  }

  function isComplaintLinkable(type: string, referenceId: number | null): boolean {
    if (!referenceId) return false;
    return (
      type !== 'SERVICE_REQUEST' &&
      type !== 'SERVICE_REQUEST_UPDATE' &&
      type !== 'SYSTEM'
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Administrative Notifications</h2>
            <p className="text-xs text-slate-500">
              Real-time alerts across submissions, officer updates, reopening requests, feedback, and service requests. Unread:{' '}
              <span className="font-mono font-bold text-slate-900 tabular-nums">{unreadCount}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((prev) => !prev)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
              unreadOnly
                ? 'border-teal-600 bg-teal-50 text-teal-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {unreadOnly ? 'Showing Unread Only' : 'Show Unread Only'}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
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
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-slate-600">
            {unreadOnly ? 'All notifications have been read.' : 'No system notifications recorded yet.'}
          </p>
          {unreadOnly && (
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              View All Notifications
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {notifications.map((n) => (
            <li
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 ${
                n.readStatus === 0
                  ? 'border-teal-200 bg-teal-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-teal-800">
                    {n.notificationType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-500 tabular-nums">{n.createdAt}</span>
                </div>
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <p className="text-xs leading-relaxed text-slate-700">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isComplaintLinkable(n.notificationType, n.referenceId) && n.referenceId && (
                  <button
                    type="button"
                    onClick={() => onOpenComplaint(n.referenceId!)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>Open Case</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
                {n.readStatus === 0 && (
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
