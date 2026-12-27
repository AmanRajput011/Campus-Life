import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Bell,
  BellOff,
  BellRing,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  CheckCheck,
  ClipboardList,
  GraduationCap,
  Loader2,
  Megaphone,
  Pin,
  Settings,
  Trash2,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { NotificationSettingsModal } from '../components/notifications/NotificationSettingsModal.tsx';
import { PendingInvitationsBanner } from '../components/notifications/PendingInvitationsBanner.tsx';
import { PushPermissionPrompt } from '../components/notifications/PushPermissionPrompt.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  getNotificationCategoryMeta,
  getSafeInternalUrl,
  matchesNotificationFilter,
  NOTIFICATION_FILTER_TABS,
  type NotificationFilterKey,
} from '../lib/notification-categories.ts';
import {
  disableSmartPushNotifications,
  enableSmartPushNotifications,
  getBrowserNotificationPermission,
} from '../lib/push-client.ts';
import { playNotificationSound, primeNotificationAudio } from '../lib/notification-sound.ts';
import { getRoleDisplayLabel } from '../lib/rbac.ts';
import { getProfileScopeKey, type AnnouncementItem, type NotificationItem } from '../lib/types.ts';

function getCategoryIcon(category?: string | null, priority?: string | null) {
  if (priority === 'urgent' || category === 'urgent_alert') return AlertTriangle;
  switch (category) {
    case 'admission_alert':
      return GraduationCap;
    case 'exam_schedule':
      return CalendarCheck;
    case 'event_activity':
      return Calendar;
    case 'assignment':
      return ClipboardList;
    case 'placement':
      return Briefcase;
    case 'scholarship':
      return Award;
    case 'college_update':
    case 'college_announcement':
    case 'syllabus_update':
      return Building2;
    default:
      return Megaphone;
  }
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString();
}

export const NotificationsPage: React.FC = () => {
  const { showToast, profile, refreshProfile, refreshUnreadCount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);

  const initialFilterParam = searchParams.get('filter') || '';
  const initialFilter: NotificationFilterKey = NOTIFICATION_FILTER_TABS.some(
    (t) => t.key === initialFilterParam,
  )
    ? (initialFilterParam as NotificationFilterKey)
    : 'all';

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [serverUnreadCount, setServerUnreadCount] = useState(0);
  const [activeDeviceCount, setActiveDeviceCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(() => searchParams.get('settings') === '1');
  const [activeFilter, setActiveFilter] = useState<NotificationFilterKey>(initialFilter);
  const [browserPerm, setBrowserPerm] = useState(() => getBrowserNotificationPermission());

  useEffect(() => {
    if (searchParams.get('settings') === '1') {
      setSettingsOpen(true);
    }
  }, [searchParams]);

  const soundEnabled = profile?.notificationPrefs?.notificationSound !== false;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Refresh permission when returning from browser site settings (never auto-prompts)
  useEffect(() => {
    const syncPerm = () => setBrowserPerm(getBrowserNotificationPermission());
    window.addEventListener('focus', syncPerm);
    document.addEventListener('visibilitychange', syncPerm);
    return () => {
      window.removeEventListener('focus', syncPerm);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = activeFilter !== 'all' ? `?category=${encodeURIComponent(activeFilter)}` : '';
      const res = await apiRequest<{
        notifications: NotificationItem[];
        announcements: AnnouncementItem[];
        unreadCount: number;
        activeDeviceCount: number;
      }>(`/api/notifications${qs}`);
      setNotifications(res.notifications || []);
      setAnnouncements(res.announcements || []);
      setServerUnreadCount(res.unreadCount ?? 0);
      setActiveDeviceCount(res.activeDeviceCount ?? 0);
      void refreshUnreadCount();

      // Play gentle sound once for newest unseen unread notification
      const newestUnread = (res.notifications || []).find((n) => !n.isRead && !n.soundPlayed);
      if (newestUnread && soundEnabledRef.current) {
        const played = playNotificationSound({
          dedupeKey: newestUnread.dedupeKey || `notif:${newestUnread.id}`,
          priority: newestUnread.priority,
          category: newestUnread.category,
          enabled: soundEnabledRef.current,
        });
        if (played) {
          void apiRequest(`/api/notifications/${newestUnread.id}/sound-played`, {
            method: 'POST',
          }).catch(() => {});
        }
      }
    } catch {
      showToast('Could not load notifications right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeFilter, refreshUnreadCount, showToast]);

  useEffect(() => {
    void load();
  }, [load, profileScopeKey]);

  // Refresh immediately when foreground push arrives
  useEffect(() => {
    const onIncoming = () => {
      void load();
    };
    window.addEventListener('campus-life:notification-received', onIncoming);
    return () => window.removeEventListener('campus-life:notification-received', onIncoming);
  }, [load]);

  const markSingleRead = async (n: NotificationItem, shouldNavigate = false) => {
    if (!n.isRead) {
      try {
        await apiRequest(`/api/notifications/${n.id}/read`, { method: 'POST' });
        setNotifications((prev) =>
          activeFilter === 'unread'
            ? prev.filter((item) => item.id !== n.id)
            : prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
        );
        setServerUnreadCount((prev) => Math.max(0, prev - 1));
        void refreshUnreadCount();
      } catch {
        showToast('Could not mark notification as read.', 'error');
      }
    }

    if (shouldNavigate) {
      const target = n.announcementId
        ? `/announcements/${n.announcementId}`
        : getSafeInternalUrl(n.linkUrl);
      if (target && target !== '/notifications') {
        navigate(target);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (serverUnreadCount === 0) return;
    setMarkingAll(true);
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) =>
        activeFilter === 'unread' ? [] : prev.map((n) => ({ ...n, isRead: true })),
      );
      setServerUnreadCount(0);
      void refreshUnreadCount();
      showToast('All notifications marked as read.');
    } catch {
      showToast('Could not update notifications.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteNotification = async (n: NotificationItem) => {
    setDeletingId(n.id);
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount?: number }>(
        `/api/notifications/${n.id}`,
        { method: 'DELETE' },
      );
      setNotifications((prev) => prev.filter((item) => item.id !== n.id));
      if (typeof res.unreadCount === 'number') {
        setServerUnreadCount(res.unreadCount);
      } else if (!n.isRead) {
        setServerUnreadCount((prev) => Math.max(0, prev - 1));
      }
      void refreshUnreadCount();
      showToast('Notification deleted.');
    } catch {
      showToast('Could not delete notification.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleTogglePush = async (nextEnabled: boolean) => {
    if (pushBusy) return;
    if (browserPerm === 'unsupported') {
      showToast('Push notifications are not supported on this browser.', 'info');
      return;
    }
    if (browserPerm === 'denied') {
      showToast('Allow notifications in your browser site settings first.', 'error');
      return;
    }

    setPushBusy(true);
    primeNotificationAudio();
    try {
      if (nextEnabled) {
        const res = await enableSmartPushNotifications({ promptUser: true });
        setBrowserPerm(getBrowserNotificationPermission());
        await refreshProfile();
        await load();
        if (res.status === 'subscribed') {
          playNotificationSound({ force: true, enabled: soundEnabled });
          showToast(res.message, 'success');
        } else if (res.status === 'permission_denied') {
          showToast(res.message, 'error');
        } else {
          showToast(res.message, 'info');
        }
      } else {
        await disableSmartPushNotifications();
        await apiRequest('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ notificationPrefs: { browserPush: false } }),
        });
        await refreshProfile();
        await load();
        showToast('Push notifications turned off for this device.', 'info');
      }
    } catch {
      showToast('Could not update push notification status.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const isPushActive = browserPerm === 'granted' && activeDeviceCount > 0;
  const pushStatusLabel =
    browserPerm === 'denied'
      ? 'Blocked'
      : browserPerm === 'unsupported'
        ? 'Unavailable'
        : isPushActive
          ? 'Active'
          : 'Off';

  const filteredAnnouncements =
    activeFilter === 'unread'
      ? []
      : announcements.filter((a) =>
          matchesNotificationFilter(activeFilter, a.category, a.priority, false),
        );

  return (
    <CampusShell>
      <div className="cl-enter mx-auto w-full max-w-[1160px] space-y-4">
        {/* Clean Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">
              Notifications
            </h1>
            <p className="mt-0.5 text-xs text-[#4A608A] sm:text-sm">
              Stay updated with campus alerts, exams, and announcements.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Notification settings"
            title="Notification settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] shadow-[0_2px_8px_-2px_rgba(16,42,102,0.06)] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Two Compact Summary Cards */}
        <div className="grid grid-cols-2 gap-3">
          {/* Card 1: Unread Notifications */}
          <button
            type="button"
            onClick={() =>
              setActiveFilter((prev) => (prev === 'unread' ? 'all' : 'unread'))
            }
            className={`campus-card flex items-center justify-between gap-2.5 rounded-2xl p-3.5 text-left transition cursor-pointer sm:p-4 ${
              activeFilter === 'unread' ? 'ring-2 ring-[#1454E8]/35' : 'hover:border-[#1454E8]/25'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#4A608A] sm:text-xs">
                Unread Notifications
              </div>
              <div className="mt-1 font-heading text-xl font-bold leading-none text-[#102A66] tabular-nums sm:text-2xl">
                {serverUnreadCount}
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8] sm:h-10 sm:w-10">
              <Bell className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </div>
          </button>

          {/* Card 2: Push Notification Status with Compact Toggle */}
          <div className="campus-card flex items-center justify-between gap-2.5 rounded-2xl p-3.5 sm:p-4">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#4A608A] sm:text-xs">
                Push Notifications
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {isPushActive ? (
                  <BellRing className="h-3.5 w-3.5 shrink-0 text-[#1D7A41]" />
                ) : browserPerm === 'denied' ? (
                  <BellOff className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                ) : (
                  <Bell className="h-3.5 w-3.5 shrink-0 text-[#5A6E94]" />
                )}
                <span
                  className={`truncate font-heading text-sm font-bold sm:text-base ${
                    isPushActive
                      ? 'text-[#1D7A41]'
                      : browserPerm === 'denied'
                        ? 'text-[#DC2626]'
                        : 'text-[#102A66]'
                  }`}
                >
                  {pushStatusLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isPushActive}
              aria-label="Toggle push notifications"
              disabled={pushBusy || browserPerm === 'unsupported' || browserPerm === 'denied'}
              onClick={() => void handleTogglePush(!isPushActive)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40 disabled:cursor-not-allowed disabled:opacity-55 ${
                isPushActive ? 'bg-[#1454E8]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
                  isPushActive ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              >
                {pushBusy && <Loader2 className="h-2.5 w-2.5 animate-spin text-[#1454E8]" />}
              </span>
            </button>
          </div>
        </div>

        {/* Pending Admin Role Invitations (hidden when none exist) */}
        <PendingInvitationsBanner />

        {/* Polite Permission Prompt (only when browser permission is default & not dismissed) */}
        <PushPermissionPrompt
          compact
          onStatusChange={() => {
            setBrowserPerm(getBrowserNotificationPermission());
            void load();
          }}
        />

        {/* Blocked Warning (ONLY when browser permission is actually denied) */}
        {browserPerm === 'denied' && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#DC2626]/20 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
            <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <p className="leading-relaxed">
              Push notifications are blocked in your browser. Open site settings for Campus Life and set <strong>Notifications</strong> to <strong>Allow</strong> to receive alerts when the app is closed.
            </p>
          </div>
        )}

        {/* Compact Horizontally Scrollable Filter Chips */}
        <div
          role="tablist"
          aria-label="Filter notifications by category"
          className="no-scrollbar -mx-3 flex items-center gap-1.5 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:px-0"
        >
          {NOTIFICATION_FILTER_TABS.map((tab) => {
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#1454E8] bg-[#1454E8] text-white shadow-xs'
                    : 'border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#102A66]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.key === 'unread' && serverUnreadCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-[#EAF2FF] text-[#1454E8]'
                    }`}
                  >
                    {serverUnreadCount > 99 ? '99+' : serverUnreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Content Grid */}
        <div
          className={`grid grid-cols-1 gap-4 ${
            activeFilter === 'unread' ? '' : 'lg:grid-cols-2'
          }`}
        >
          {/* Notification Feed */}
          <section className="campus-card rounded-2xl bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="font-heading text-base font-bold text-[#102A66]">
                  {activeFilter === 'unread' ? 'Unread Alerts' : 'Recent Alerts'}
                </h2>
                <span className="text-xs font-medium text-[#5A6E94] tabular-nums">
                  ({notifications.length})
                </span>
              </div>

              {serverUnreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#EAF2FF] px-3 text-xs font-bold text-[#1454E8] transition hover:bg-[#DCEAFF] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {markingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCheck className="h-3.5 w-3.5" />
                  )}
                  <span>Mark all as read</span>
                </button>
              )}
            </div>

            <div className="mt-3.5 space-y-2.5">
              {loading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <EmptyState
                  title="You're all caught up"
                  description={
                    activeFilter === 'all'
                      ? 'New exams, admissions, assignments, college updates, and urgent notices will appear here.'
                      : 'No notifications match this filter right now.'
                  }
                  actionLabel={activeFilter !== 'all' ? 'View all notifications' : undefined}
                  onAction={activeFilter !== 'all' ? () => setActiveFilter('all') : undefined}
                />
              ) : (
                notifications.map((n) => {
                  const meta = getNotificationCategoryMeta(n.category);
                  const Icon = getCategoryIcon(n.category, n.priority);
                  const isUrgent = n.priority === 'urgent' || n.category === 'urgent_alert';

                  return (
                    <article
                      key={n.id}
                      className={`group relative flex items-start gap-3 rounded-2xl border p-3 transition sm:p-3.5 ${
                        isUrgent && !n.isRead
                          ? 'border-[#DC2626]/30 border-l-4 border-l-[#DC2626] bg-[#FEF2F2]/75'
                          : isUrgent
                            ? 'border-[#DC2626]/20 border-l-4 border-l-[#DC2626]/65 bg-white hover:bg-[#FEF2F2]/40'
                            : !n.isRead
                              ? 'border-[#1454E8]/25 bg-[#EAF2FF]/50 hover:bg-[#EAF2FF]/75'
                              : 'border-[#102A66]/8 bg-white hover:bg-[#F8FAFF]'
                      }`}
                    >
                      {/* Category Icon */}
                      <button
                        type="button"
                        onClick={() => void markSingleRead(n, true)}
                        aria-label={`Open ${n.title}`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border cursor-pointer ${meta.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>

                      {/* Text Content */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => void markSingleRead(n, true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void markSingleRead(n, true);
                          }
                        }}
                        className="min-w-0 flex-1 cursor-pointer focus-visible:outline-none"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-heading text-sm font-bold text-[#102A66] group-hover:text-[#1454E8]">
                            {n.title}
                          </span>
                          {!n.isRead && (
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isUrgent ? 'bg-[#DC2626]' : 'bg-[#1454E8]'
                              }`}
                              aria-label="Unread"
                            />
                          )}
                          {isUrgent && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                              Urgent
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#4A608A]">
                          {n.message}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5A6E94] tabular-nums">
                          <span>{formatRelativeTime(n.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#4A608A]">{meta.shortLabel}</span>
                          {n.senderRole && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#1454E8]">
                                {getRoleDisplayLabel(n.senderRole)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Compact Actions */}
                      <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row">
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void markSingleRead(n, false)}
                            aria-label="Mark as read"
                            title="Mark as read"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1454E8] transition hover:bg-[#EAF2FF] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deletingId === n.id}
                          onClick={() => void handleDeleteNotification(n)}
                          aria-label="Delete notification"
                          title="Delete notification"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A6E94] transition hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === n.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>

          {/* Campus Announcements Section */}
          {activeFilter !== 'unread' && (
            <section className="campus-card rounded-2xl bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Megaphone className="h-4.5 w-4.5 shrink-0 text-[#FF963B]" />
                  <h2 className="font-heading text-base font-bold text-[#102A66]">
                    Campus Announcements
                  </h2>
                </div>
                <span className="text-xs font-medium text-[#5A6E94] tabular-nums">
                  ({filteredAnnouncements.length})
                </span>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {loading ? (
                  <div className="space-y-2.5">
                    {[1, 2].map((i) => (
                      <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                    ))}
                  </div>
                ) : filteredAnnouncements.length === 0 ? (
                  <EmptyState
                    variant="student"
                    title="No announcements here"
                    description="Official admission notices, events, and college announcements posted by administrators appear here."
                  />
                ) : (
                  filteredAnnouncements.map((a) => {
                    const meta = getNotificationCategoryMeta(a.category);
                    const Icon = getCategoryIcon(a.category, a.priority);
                    const isUrgent = a.priority === 'urgent' || a.category === 'urgent_alert';

                    return (
                      <Link
                        key={a.id}
                        to={`/announcements/${a.id}`}
                        className={`flex items-start gap-3 rounded-2xl border p-3 transition sm:p-3.5 ${
                          isUrgent
                            ? 'border-[#DC2626]/25 border-l-4 border-l-[#DC2626] bg-[#FEF2F2]/40 hover:bg-[#FEF2F2]/70'
                            : 'border-[#102A66]/8 bg-white hover:bg-[#F8FAFF]'
                        }`}
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.badgeClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="font-heading text-sm font-bold text-[#102A66] break-words">
                              {a.title}
                            </h3>
                            {isUrgent && (
                              <span className="rounded-full bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                                Urgent
                              </span>
                            )}
                            {a.isPinned && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#A16207]">
                                <Pin className="h-2.5 w-2.5" /> Pinned
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#4A608A]">
                            {a.body}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5A6E94] tabular-nums">
                            <span>{formatRelativeTime(a.publishedAt || a.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#4A608A]">{meta.shortLabel}</span>
                            {a.senderRole && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#1454E8]">
                                  {getRoleDisplayLabel(a.senderRole)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Compact Notification Settings Modal */}
      <NotificationSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        browserPerm={browserPerm}
        isPushActive={isPushActive}
        pushBusy={pushBusy}
        activeDeviceCount={activeDeviceCount}
        onTogglePush={handleTogglePush}
      />
    </CampusShell>
  );
};
