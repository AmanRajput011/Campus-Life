import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  EyeOff,
  Loader2,
  Megaphone,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  PRIMARY_NOTIFICATION_CATEGORIES,
  getNotificationCategoryMeta,
  type NotificationPriority,
} from '../../lib/notification-categories.ts';
import {
  getRoleDisplayLabel,
  isAssistantAdminRole,
  isMainAdminRole,
  isPendingStatus,
  PUBLICATION_STATUS_LABELS,
  resolveEffectivePermissions,
  type AdminPermissions,
} from '../../lib/rbac.ts';
import type {
  AcademicTree,
  AnnouncementItem,
  NotificationBroadcastItem,
  NotificationDeliveryStats,
} from '../../lib/types.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminAnnouncementsPanelProps {
  academicTree: AcademicTree | null;
  announcements: AnnouncementItem[];
  userRole?: string;
  userPermissions?: AdminPermissions;
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FCM_STATUS_LABELS: Record<
  NotificationBroadcastItem['fcmStatus'],
  { label: string; className: string }
> = {
  sent: { label: 'Push Sent', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  partial: { label: 'Partial Delivery', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  skipped_no_tokens: {
    label: 'In-App Only (No Devices)',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  unconfigured: {
    label: 'Setup Needed',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  failed: { label: 'Push Failed', className: 'bg-red-50 text-red-700 border-red-200' },
  pending: { label: 'Pending', className: 'bg-blue-50 text-blue-700 border-blue-200' },
};

function formatBroadcastFeedback(b: NotificationBroadcastItem): {
  text: string;
  tone: 'success' | 'error' | 'info';
} {
  const base = `${b.inAppCreatedCount} in-app alert(s) saved`;
  switch (b.fcmStatus) {
    case 'sent':
      return { text: `${base} · Push sent to ${b.fcmSentCount} device(s).`, tone: 'success' };
    case 'partial':
      return {
        text: `${base} · Push sent to ${b.fcmSentCount}, failed ${b.fcmFailedCount}, pruned ${b.fcmPrunedCount}.`,
        tone: 'info',
      };
    case 'skipped_no_tokens':
      return { text: `${base} · No active push devices registered yet.`, tone: 'info' };
    case 'unconfigured':
      return {
        text: `${base} · Push gateway not authorized yet (${b.errorSummary || 'setup required'}).`,
        tone: 'info',
      };
    case 'failed':
      return {
        text: `${base} · Push delivery failed (${b.fcmFailedCount} failed).`,
        tone: 'error',
      };
    default:
      return { text: `${base}.`, tone: 'info' };
  }
}

const NOTICE_STATUS_BADGES: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  pending_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  pending_review: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
};

export const AdminAnnouncementsPanel: React.FC<AdminAnnouncementsPanelProps> = ({
  academicTree,
  announcements,
  userRole,
  userPermissions,
  onRefresh,
  showToast,
}) => {
  const effectivePerms = resolveEffectivePermissions(userRole, userPermissions, 'active');
  const isMain = isMainAdminRole(userRole);
  const isAssistant = isAssistantAdminRole(userRole);
  const canDirectPublish = isMain || effectivePerms.canPublishDirectly;
  const canApprove = isMain || effectivePerms.canApproveContent;
  const canBroadcast = isMain || effectivePerms.canSendNotifications;
  const canDeletePublished = isMain || effectivePerms.canDeletePublished;

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<string>('important_announcement');
  const [priority, setPriority] = useState<NotificationPriority>('important');
  const [sendToAllUsers, setSendToAllUsers] = useState(false);
  const [targetUnivId, setTargetUnivId] = useState(0);
  const [targetCourseId, setTargetCourseId] = useState(0);
  const [targetBranchId, setTargetBranchId] = useState(0);
  const [targetYearId, setTargetYearId] = useState(0);
  const [targetSemesterId, setTargetSemesterId] = useState(0);
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'pending_approval' | 'draft'>(
    canDirectPublish ? 'published' : 'pending_approval',
  );
  const [isPinned, setIsPinned] = useState(false);
  const [notifyStudents, setNotifyStudents] = useState(true);
  const [busy, setBusy] = useState(false);
  const [broadcastingId, setBroadcastingId] = useState<number | null>(null);
  const [testingPush, setTestingPush] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    item: AnnouncementItem;
    action: 'approve_and_publish' | 'reject';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const [deliveryStats, setDeliveryStats] = useState<NotificationDeliveryStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (!canDirectPublish && publicationStatus === 'published') {
      setPublicationStatus('pending_approval');
    }
  }, [canDirectPublish, publicationStatus]);

  const isAdmissionCategory = category === 'admission_alert';
  const isUrgentCategory = category === 'urgent_alert';
  const effectiveAllUsers = sendToAllUsers || isAdmissionCategory;

  const loadDeliveryStats = useCallback(async () => {
    if (!canBroadcast) return;
    setLoadingStats(true);
    try {
      const res = await apiRequest<{
        stats: NotificationDeliveryStats;
        recentBroadcasts: NotificationBroadcastItem[];
      }>('/api/admin/notifications/stats');
      setDeliveryStats(res.stats);
    } catch {
      // Keep previous stats if transient error occurs
    } finally {
      setLoadingStats(false);
    }
  }, [canBroadcast]);

  useEffect(() => {
    void loadDeliveryStats();
  }, [loadDeliveryStats]);

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    const meta = getNotificationCategoryMeta(nextCategory);
    setPriority(meta.defaultPriority);
    if (nextCategory === 'admission_alert') {
      setSendToAllUsers(true);
      setNotifyStudents(true);
    }
    if (nextCategory === 'urgent_alert') {
      setPriority('urgent');
      setIsPinned(true);
      setNotifyStudents(true);
    }
  };

  const coursesForUniv = useMemo(
    () => (academicTree?.courses || []).filter((c) => !targetUnivId || c.universityId === targetUnivId),
    [academicTree, targetUnivId],
  );
  const selectedCourse = coursesForUniv.find((c) => c.id === targetCourseId) || null;
  const branchesForCourse = useMemo(
    () => (academicTree?.branches || []).filter((b) => b.courseId === targetCourseId),
    [academicTree, targetCourseId],
  );
  const yearsForCourse = useMemo(
    () => (academicTree?.academicYears || []).filter((y) => y.courseId === targetCourseId),
    [academicTree, targetCourseId],
  );
  const semsForYear = useMemo(
    () =>
      (academicTree?.semesters || []).filter(
        (s) => s.courseId === targetCourseId && (!targetYearId || s.academicYearId === targetYearId),
      ),
    [academicTree, targetCourseId, targetYearId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || body.trim().length < 5) {
      showToast('Enter a clear title and message for the announcement.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        notifiedCount?: number;
        broadcast?: NotificationBroadcastItem | null;
        effectiveStatus?: string;
      }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          category,
          priority: isUrgentCategory ? 'urgent' : priority,
          sendToAllUsers: effectiveAllUsers,
          universityId: effectiveAllUsers ? null : targetUnivId || null,
          courseId: effectiveAllUsers ? null : targetCourseId || null,
          branchId: effectiveAllUsers ? null : targetBranchId || null,
          academicYearId: effectiveAllUsers ? null : targetYearId || null,
          semesterId: effectiveAllUsers ? null : targetSemesterId || null,
          isPinned: isPinned || isUrgentCategory,
          publicationStatus: canDirectPublish
            ? publicationStatus
            : publicationStatus === 'draft'
              ? 'draft'
              : 'pending_approval',
          notifyStudents: canBroadcast && (notifyStudents || effectiveAllUsers),
        }),
      });
      setTitle('');
      setBody('');
      setIsPinned(false);
      await Promise.all([onRefresh(), loadDeliveryStats()]);

      const finalStatus = res.effectiveStatus || publicationStatus;
      if (finalStatus === 'draft') {
        showToast('Notice saved as draft.');
      } else if (finalStatus === 'pending_approval') {
        showToast('Notice submitted for Vice / Main Admin approval.', 'info');
      } else if (res.broadcast) {
        const feedback = formatBroadcastFeedback(res.broadcast);
        showToast(feedback.text, feedback.tone);
      } else {
        showToast('Announcement published.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save announcement.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ broadcast?: NotificationBroadcastItem | null }>(
        `/api/admin/announcements/${reviewTarget.item.id}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: reviewTarget.action,
            reviewNotes: reviewNotes.trim() || undefined,
          }),
        },
      );
      if (reviewTarget.action === 'approve_and_publish' && res.broadcast) {
        const feedback = formatBroadcastFeedback(res.broadcast);
        showToast(feedback.text, feedback.tone);
      } else {
        showToast(
          reviewTarget.action === 'approve_and_publish'
            ? 'Notice approved and published.'
            : 'Notice rejected with feedback.',
          reviewTarget.action === 'approve_and_publish' ? 'success' : 'info',
        );
      }
      setReviewTarget(null);
      setReviewNotes('');
      await Promise.all([onRefresh(), loadDeliveryStats()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not complete review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (ann: AnnouncementItem) => {
    const nextStatus = ann.publicationStatus === 'published' ? 'draft' : 'published';
    try {
      const res = await apiRequest<{ broadcast?: NotificationBroadcastItem | null }>(
        `/api/admin/announcements/${ann.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ publicationStatus: nextStatus }),
        },
      );
      if (nextStatus === 'published' && res.broadcast) {
        const feedback = formatBroadcastFeedback(res.broadcast);
        showToast(feedback.text, feedback.tone);
      } else {
        showToast(nextStatus === 'published' ? 'Announcement published.' : 'Announcement unpublished.');
      }
      await Promise.all([onRefresh(), loadDeliveryStats()]);
    } catch {
      showToast('Failed to update announcement status.', 'error');
    }
  };

  const handleBroadcastNow = async (ann: AnnouncementItem, force: boolean) => {
    setBroadcastingId(ann.id);
    try {
      const res = await apiRequest<{ broadcast: NotificationBroadcastItem }>(
        `/api/admin/announcements/${ann.id}/broadcast`,
        {
          method: 'POST',
          body: JSON.stringify({ force }),
        },
      );
      const feedback = formatBroadcastFeedback(res.broadcast);
      showToast(feedback.text, feedback.tone);
      await Promise.all([onRefresh(), loadDeliveryStats()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send push broadcast.', 'error');
    } finally {
      setBroadcastingId(null);
    }
  };

  const handleSendTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await apiRequest<{
        result: {
          fcmStatus: string;
          fcmSentCount: number;
          fcmFailedCount: number;
          fcmPrunedCount: number;
          errorSummary: string | null;
        };
      }>('/api/admin/notifications/test', {
        method: 'POST',
      });
      const r = res.result;
      if (r.fcmStatus === 'sent') {
        showToast(`Test push delivered to ${r.fcmSentCount} device(s).`, 'success');
      } else if (r.fcmStatus === 'skipped_no_tokens') {
        showToast(
          'No active push device is registered for your account yet. Enable Push Alerts on the Notifications page first.',
          'info',
        );
      } else if (r.fcmStatus === 'unconfigured') {
        showToast(
          r.errorSummary || 'Push messaging requires server Cloud Messaging authorization.',
          'info',
        );
      } else {
        showToast(
          `Test push returned ${r.fcmStatus} (sent ${r.fcmSentCount}, failed ${r.fcmFailedCount}).`,
          'error',
        );
      }
      await loadDeliveryStats();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send test push.', 'error');
    } finally {
      setTestingPush(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/announcements/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      showToast('Announcement deleted.');
      await Promise.all([onRefresh(), loadDeliveryStats()]);
    } catch {
      showToast('Failed to delete announcement.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Real Push Delivery Statistics (Main Admin & permitted Vice Admins) */}
      {canBroadcast && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-sm font-bold text-[#102A66] flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#1454E8]" />
                <span>Smart Push Delivery Statistics</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Live database counts from registered devices and completed announcement broadcasts.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadDeliveryStats()}
                disabled={loadingStats}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSendTestPush()}
                disabled={testingPush}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1454E8] px-3 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
              >
                {testingPush ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Test Push (My Device)</span>
              </button>
            </div>
          </div>

          {deliveryStats && !deliveryStats.vapidKeyConfigured && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <p className="leading-relaxed">
                Standard Web Push is initializing. Please refresh in a moment if your push key is not
                ready yet.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Users className="h-3.5 w-3.5 text-[#1454E8]" />
                <span>Users</span>
              </div>
              <p className="mt-1 font-heading text-lg font-bold text-[#102A66] tabular-nums">
                {deliveryStats?.totalRegisteredUsers ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Smartphone className="h-3.5 w-3.5 text-[#1454E8]" />
                <span>Active Devices</span>
              </div>
              <p className="mt-1 font-heading text-lg font-bold text-[#102A66] tabular-nums">
                {deliveryStats?.activeDeviceTokens ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">In-App Sent</div>
              <p className="mt-1 font-heading text-lg font-bold text-[#102A66] tabular-nums">
                {deliveryStats?.totalInAppCreated ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3">
              <div className="text-[11px] font-medium text-emerald-700">Push Delivered</div>
              <p className="mt-1 font-heading text-lg font-bold text-emerald-800 tabular-nums">
                {deliveryStats?.totalFcmSent ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-red-100 bg-red-50/60 p-3">
              <div className="text-[11px] font-medium text-red-700">Failed</div>
              <p className="mt-1 font-heading text-lg font-bold text-red-800 tabular-nums">
                {deliveryStats?.totalFcmFailed ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
              <div className="text-[11px] font-medium text-slate-500">Pruned Tokens</div>
              <p className="mt-1 font-heading text-lg font-bold text-slate-700 tabular-nums">
                {deliveryStats?.totalFcmPruned ?? '—'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Create & Publish / Submit Announcement */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div>
          <h2 className="font-heading text-sm font-bold text-[#102A66]">
            {canDirectPublish
              ? 'Create Announcement & Broadcast Notification'
              : 'Submit Notice / Notification Draft for Approval'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {canDirectPublish
              ? 'Admission Alerts automatically send to all registered users. Target other notices by academic group or toggle global broadcast.'
              : 'Your submissions enter Pending Approval until a Vice Admin or Main Admin reviews and publishes them.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Announcement Title"
            className="h-9 rounded-lg border border-slate-200 px-3 text-xs sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            aria-label="Notification category"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
          >
            {PRIMARY_NOTIFICATION_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
          <select
            value={isUrgentCategory ? 'urgent' : priority}
            disabled={isUrgentCategory}
            onChange={(e) => setPriority(e.target.value as NotificationPriority)}
            aria-label="Notification priority"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs disabled:opacity-60"
          >
            <option value="normal">Normal Priority</option>
            <option value="important">Important Priority</option>
            <option value="urgent">Urgent Priority</option>
          </select>
        </div>

        <textarea
          required
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write official announcement details..."
          className="w-full rounded-lg border border-slate-200 p-3 text-xs"
        />

        {/* Global Broadcast Option */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
            effectiveAllUsers
              ? 'border-[#1454E8]/30 bg-[#EAF2FF]/70'
              : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={effectiveAllUsers}
              disabled={isAdmissionCategory}
              onChange={(e) => setSendToAllUsers(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#1454E8] disabled:cursor-not-allowed"
            />
            <span>
              <span className="font-semibold text-[#102A66]">
                Send Push Notification to All Users
              </span>
              <span className="block text-[11px] text-slate-600">
                {isAdmissionCategory
                  ? 'Required for Admission Alerts — broadcasts to every registered user with alerts enabled.'
                  : 'Reaches all registered users regardless of university, course, or semester.'}
              </span>
            </span>
          </label>
          {effectiveAllUsers && (
            <span className="rounded-md bg-[#1454E8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Global Broadcast
            </span>
          )}
        </div>

        {/* Target Audience Selectors (hidden for Global Broadcast) */}
        {!effectiveAllUsers && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={targetUnivId}
              onChange={(e) => {
                setTargetUnivId(Number(e.target.value));
                setTargetCourseId(0);
                setTargetBranchId(0);
                setTargetYearId(0);
                setTargetSemesterId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value={0}>All Universities</option>
              {(academicTree?.universities || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.shortName}
                </option>
              ))}
            </select>
            <select
              value={targetCourseId}
              onChange={(e) => {
                setTargetCourseId(Number(e.target.value));
                setTargetBranchId(0);
                setTargetYearId(0);
                setTargetSemesterId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value={0}>All Courses</option>
              {coursesForUniv.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName}
                </option>
              ))}
            </select>
            <select
              disabled={!selectedCourse?.hasBranches}
              value={targetBranchId}
              onChange={(e) => setTargetBranchId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs disabled:opacity-50"
            >
              <option value={0}>All Branches</option>
              {branchesForCourse.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName}
                </option>
              ))}
            </select>
            <select
              disabled={!targetCourseId}
              value={targetYearId}
              onChange={(e) => {
                setTargetYearId(Number(e.target.value));
                setTargetSemesterId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs disabled:opacity-50"
            >
              <option value={0}>All Years</option>
              {yearsForCourse.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>
            <select
              disabled={!targetCourseId}
              value={targetSemesterId}
              onChange={(e) => setTargetSemesterId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs disabled:opacity-50"
            >
              <option value={0}>All Semesters</option>
              {semsForYear.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <select
              value={publicationStatus}
              onChange={(e) =>
                setPublicationStatus(e.target.value as 'published' | 'pending_approval' | 'draft')
              }
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              {canDirectPublish && <option value="published">Publish Now</option>}
              <option value="pending_approval">Submit for Approval</option>
              <option value="draft">Save as Draft</option>
            </select>
            {canBroadcast && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyStudents || effectiveAllUsers}
                  disabled={effectiveAllUsers}
                  onChange={(e) => setNotifyStudents(e.target.checked)}
                  className="accent-[#1454E8]"
                />
                Notify on publish
              </label>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned || isUrgentCategory}
                disabled={isUrgentCategory}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="accent-[#1454E8]"
              />
              Pin notice
            </label>
          </div>

          <button
            disabled={busy}
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Megaphone className="h-3.5 w-3.5" />
            )}
            <span>
              {publicationStatus === 'published' && canDirectPublish
                ? canBroadcast
                  ? 'Publish & Notify'
                  : 'Publish Notice'
                : publicationStatus === 'pending_approval'
                  ? 'Submit for Approval'
                  : 'Save Draft'}
            </span>
          </button>
        </div>
      </form>

      {/* Announcements List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="font-heading text-sm font-bold text-[#102A66]">
            Published & Draft Announcements
          </h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            ({announcements.length})
          </span>
        </div>

        {announcements.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            No announcements created yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map((a) => {
              const isPublished = a.publicationStatus === 'published';
              const isPending = isPendingStatus(a.publicationStatus);
              const isApproved = a.publicationStatus === 'approved';
              const meta = getNotificationCategoryMeta(a.category);
              const isGlobal = Boolean(a.sendToAllUsers || a.category === 'admission_alert');
              const targetSummary = isGlobal
                ? 'All Registered Users'
                : [
                    a.universityId
                      ? academicTree?.universities.find((u) => u.id === a.universityId)?.shortName
                      : null,
                    a.courseId
                      ? academicTree?.courses.find((c) => c.id === a.courseId)?.shortName
                      : null,
                    a.branchId
                      ? academicTree?.branches.find((b) => b.id === a.branchId)?.shortName
                      : null,
                    a.academicYearId
                      ? academicTree?.academicYears.find((y) => y.id === a.academicYearId)?.label
                      : null,
                    a.semesterId
                      ? academicTree?.semesters.find((s) => s.id === a.semesterId)?.label
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'All students';

              const latest = a.latestBroadcast || null;
              const statusBadge = latest ? FCM_STATUS_LABELS[latest.fcmStatus] : null;
              const isSendingThis = broadcastingId === a.id;
              const pubBadgeClass =
                NOTICE_STATUS_BADGES[a.publicationStatus] || NOTICE_STATUS_BADGES['draft'];
              const pubLabel =
                PUBLICATION_STATUS_LABELS[a.publicationStatus] || a.publicationStatus;
              const showDelete = !isPublished || canDeletePublished;

              return (
                <div
                  key={a.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        <span>{meta.emoji}</span>
                        <span>{meta.shortLabel}</span>
                      </span>
                      {a.priority === 'urgent' && (
                        <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          Urgent
                        </span>
                      )}
                      {a.priority === 'important' && (
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                          Important
                        </span>
                      )}
                      {isGlobal && (
                        <span className="rounded-md bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1454E8]">
                          All Users
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${pubBadgeClass}`}
                      >
                        {pubLabel}
                      </span>
                      <span className="font-heading text-sm font-bold text-[#102A66]">
                        {a.title}
                      </span>
                      {a.isPinned && (
                        <span className="text-[11px] font-semibold text-amber-700">· Pinned</span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600">{a.body}</p>
                    <p className="text-[11px] text-slate-500">
                      Audience: {targetSummary} · {new Date(a.createdAt).toLocaleDateString()}
                      {a.createdByName && (
                        <>
                          {' '}
                          · By <strong>{a.createdByName}</strong>
                          {a.createdByRole ? ` (${getRoleDisplayLabel(a.createdByRole)})` : ''}
                        </>
                      )}
                      {isPublished && a.senderRole && (
                        <>
                          {' '}
                          · Published by <strong>{getRoleDisplayLabel(a.senderRole)}</strong>
                        </>
                      )}
                    </p>

                    {a.reviewNotes && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700">
                        <strong className="text-[#102A66]">Review note:</strong> {a.reviewNotes}
                      </div>
                    )}

                    {latest && statusBadge && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          In-app: <strong>{latest.inAppCreatedCount}</strong> · Sent:{' '}
                          <strong>{latest.fcmSentCount}</strong> · Failed:{' '}
                          <strong>{latest.fcmFailedCount}</strong>
                          {latest.fcmPrunedCount > 0 && (
                            <>
                              {' '}
                              · Pruned: <strong>{latest.fcmPrunedCount}</strong>
                            </>
                          )}
                        </span>
                        {latest.errorSummary && (
                          <span className="text-amber-700 truncate max-w-full">
                            ({latest.errorSummary})
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canApprove && (isPending || isApproved) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewNotes('');
                            setReviewTarget({ item: a, action: 'approve_and_publish' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve & Publish</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewNotes('');
                            setReviewTarget({ item: a, action: 'reject' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                    {isPublished && canBroadcast && (
                      <button
                        type="button"
                        disabled={isSendingThis}
                        onClick={() => void handleBroadcastNow(a, Boolean(latest))}
                        className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 py-1 text-xs font-semibold text-[#1454E8] hover:bg-[#DCE9FF] cursor-pointer disabled:opacity-60"
                      >
                        {isSendingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>{latest ? 'Resend Push' : 'Send Push'}</span>
                      </button>
                    )}
                    {!isAssistant && canDirectPublish && (isPublished || a.publicationStatus === 'draft') && (
                      <button
                        type="button"
                        onClick={() => void togglePublish(a)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {isPublished ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Unpublish
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Publish
                          </>
                        )}
                      </button>
                    )}
                    {showDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Announcement?"
        description={`Are you sure you want to delete "${deleteTarget?.title || ''}"?`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading text-base font-bold text-[#102A66]">
                  {reviewTarget.action === 'approve_and_publish'
                    ? 'Approve & Publish Notice'
                    : 'Reject Notice Submission'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {reviewTarget.item.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#102A66]">
                Review Note {reviewTarget.action === 'reject' ? '(recommended)' : '(optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder={
                  reviewTarget.action === 'approve_and_publish'
                    ? 'Approved for student publication...'
                    : 'Explain what needs revision...'
                }
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="h-9 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmReview()}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                  reviewTarget.action === 'approve_and_publish'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {reviewTarget.action === 'approve_and_publish'
                    ? 'Confirm Approve & Publish'
                    : 'Confirm Reject'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
