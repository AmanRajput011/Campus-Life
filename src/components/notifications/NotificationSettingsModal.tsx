import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BookMarked,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  Loader2,
  Megaphone,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { playNotificationSound, primeNotificationAudio } from '../../lib/notification-sound.ts';
import type { NotificationPrefs } from '../../lib/types.ts';

interface NotificationSettingsModalProps {
  open: boolean;
  onClose: () => void;
  browserPerm: NotificationPermission | 'unsupported';
  isPushActive: boolean;
  pushBusy: boolean;
  activeDeviceCount: number;
  onTogglePush: (nextEnabled: boolean) => Promise<void>;
}

type CategoryPrefKey =
  | 'urgentAlerts'
  | 'examAnnouncements'
  | 'examReminders'
  | 'newMaterials'
  | 'syllabusUpdates'
  | 'assignmentReminders'
  | 'collegeAnnouncements'
  | 'importantAnnouncements'
  | 'collegeUpdates'
  | 'eventsActivities'
  | 'admissionAlerts'
  | 'placementUpdates';

const CATEGORY_TOGGLES: {
  key: CategoryPrefKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}[] = [
  {
    key: 'urgentAlerts',
    label: 'Urgent alerts',
    description: 'High-priority emergency and time-sensitive notices',
    icon: AlertTriangle,
    tone: 'bg-[#FEF2F2] text-[#DC2626]',
  },
  {
    key: 'examAnnouncements',
    label: 'Exam updates',
    description: 'Datesheets, hall tickets, and exam schedule changes',
    icon: CalendarClock,
    tone: 'bg-[#FFF5DC] text-[#A16207]',
  },
  {
    key: 'examReminders',
    label: 'Exam reminders',
    description: 'Helpful countdown alerts before scheduled exams',
    icon: CalendarDays,
    tone: 'bg-[#FFF5DC] text-[#B45309]',
  },
  {
    key: 'newMaterials',
    label: 'New study materials',
    description: 'Alerts when new notes or PDFs are uploaded for your semester',
    icon: Upload,
    tone: 'bg-[#EAF2FF] text-[#1454E8]',
  },
  {
    key: 'syllabusUpdates',
    label: 'Syllabus updates',
    description: 'Curriculum updates, unit changes, and subject announcements',
    icon: BookMarked,
    tone: 'bg-[#EEF2FF] text-[#4338CA]',
  },
  {
    key: 'assignmentReminders',
    label: 'Assignment reminders',
    description: 'Upcoming submission deadlines and practical tasks',
    icon: ClipboardList,
    tone: 'bg-[#FFF0E2] text-[#C25E12]',
  },
  {
    key: 'collegeAnnouncements',
    label: 'College announcements',
    description: 'General campus notices and official circulars',
    icon: Megaphone,
    tone: 'bg-[#EAF2FF] text-[#1454E8]',
  },
  {
    key: 'importantAnnouncements',
    label: 'Important announcements',
    description: 'Key university and department updates requiring attention',
    icon: Megaphone,
    tone: 'bg-[#EFF6FF] text-[#1D4ED8]',
  },
  {
    key: 'collegeUpdates',
    label: 'College updates',
    description: 'Day-to-day college notices and campus bulletins',
    icon: Building2,
    tone: 'bg-[#F0F9FF] text-[#0369A1]',
  },
  {
    key: 'eventsActivities',
    label: 'Events & activities',
    description: 'Campus events, workshops, seminars, and clubs',
    icon: CalendarDays,
    tone: 'bg-[#F3F2FF] text-[#434CD1]',
  },
  {
    key: 'admissionAlerts',
    label: 'Admission alerts',
    description: 'Important registration, enrollment, and admission notices',
    icon: GraduationCap,
    tone: 'bg-[#ECFEFF] text-[#0E7490]',
  },
  {
    key: 'placementUpdates',
    label: 'Placement updates',
    description: 'Drives, internship calls, and shortlisting alerts',
    icon: Briefcase,
    tone: 'bg-[#E9F9EE] text-[#1D7A41]',
  },
];

const SwitchControl: React.FC<{
  checked: boolean;
  disabled?: boolean;
  busy?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}> = ({ checked, disabled = false, busy = false, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled || busy}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40 disabled:cursor-not-allowed disabled:opacity-55 ${
      checked ? 'bg-[#1454E8]' : 'bg-[#CBD5E1]'
    }`}
  >
    <span
      className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
        checked ? 'translate-x-5.5' : 'translate-x-0.5'
      }`}
    >
      {busy && <Loader2 className="h-2.5 w-2.5 animate-spin text-[#1454E8]" />}
    </span>
  </button>
);

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  open,
  onClose,
  browserPerm,
  isPushActive,
  pushBusy,
  activeDeviceCount,
  onTogglePush,
}) => {
  const { profile, refreshProfile, showToast } = useAuth();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const prefs = profile?.notificationPrefs;
  const soundEnabled = prefs?.notificationSound !== false;

  const updatePref = async (patch: Partial<NotificationPrefs>, key: string, message: string) => {
    setSavingKey(key);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ notificationPrefs: patch }),
      });
      await refreshProfile();
      showToast(message, 'success');
    } catch {
      showToast('Could not save notification preference.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleSound = async (nextSound: boolean) => {
    primeNotificationAudio();
    await updatePref(
      { notificationSound: nextSound },
      'notificationSound',
      nextSound ? 'Notification sound enabled.' : 'Notification sound muted.',
    );
    if (nextSound) {
      playNotificationSound({ force: true, enabled: true });
    }
  };

  const handleTestSound = () => {
    primeNotificationAudio();
    const ok = playNotificationSound({ force: true, enabled: true });
    if (ok) {
      showToast('Played test notification chime.', 'info');
    } else {
      showToast('Unmute your device or interact with the page to hear sound.', 'info');
    }
  };

  return (
    <div
      className="safe-pt safe-pb fixed inset-0 z-50 flex items-end justify-center bg-[#102A66]/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-settings-title"
    >
      <button
        type="button"
        aria-label="Close notification settings backdrop"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#DCE5F5] bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#102A66]/8 px-5 py-4">
          <div className="min-w-0">
            <h2 id="notif-settings-title" className="font-heading text-base font-bold text-[#102A66]">
              Notification Settings
            </h2>
            <p className="mt-0.5 text-xs text-[#4A608A]">
              Manage push delivery, sound, and alert categories.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] transition hover:bg-[#EAF2FF] hover:text-[#102A66] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Device & Sound Controls */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#5A6E94]">
              Delivery &amp; Sound
            </div>

            {/* Push Notifications */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#102A66]/8 bg-[#F8FAFF] p-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isPushActive
                      ? 'bg-[#E9F9EE] text-[#1D7A41]'
                      : browserPerm === 'denied'
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'bg-[#EAF2FF] text-[#1454E8]'
                  }`}
                >
                  {browserPerm === 'denied' ? (
                    <BellOff className="h-4 w-4" />
                  ) : (
                    <Bell className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#102A66]">Push notifications</div>
                  <div className="text-[11px] leading-snug text-[#4A608A]">
                    {browserPerm === 'denied'
                      ? 'Blocked in browser site settings'
                      : browserPerm === 'unsupported'
                        ? 'Not supported on this browser'
                        : isPushActive
                          ? `Active on ${activeDeviceCount} device${activeDeviceCount === 1 ? '' : 's'}`
                          : 'Receive alerts even when app is closed'}
                  </div>
                </div>
              </div>
              <SwitchControl
                checked={isPushActive}
                disabled={browserPerm === 'unsupported' || browserPerm === 'denied'}
                busy={pushBusy}
                label="Toggle push notifications"
                onChange={(next) => void onTogglePush(next)}
              />
            </div>

            {/* Notification Sound */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#102A66]/8 bg-[#F8FAFF] p-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    soundEnabled ? 'bg-[#EAF2FF] text-[#1454E8]' : 'bg-white border border-[#DCE5F5] text-[#5A6E94]'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#102A66]">Notification sound</div>
                  <div className="text-[11px] leading-snug text-[#4A608A]">
                    Play a soft chime for new incoming alerts
                  </div>
                </div>
              </div>
              <SwitchControl
                checked={soundEnabled}
                busy={savingKey === 'notificationSound'}
                label="Toggle notification sound"
                onChange={(next) => void handleToggleSound(next)}
              />
            </div>

            {/* Test Sound Button */}
            <button
              type="button"
              onClick={handleTestSound}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#1454E8] transition hover:bg-[#EAF2FF] cursor-pointer"
            >
              <Volume2 className="h-4 w-4" />
              <span>Test notification sound</span>
            </button>
          </div>

          {/* Category Preferences */}
          <div className="space-y-2.5 border-t border-[#102A66]/8 pt-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#5A6E94]">
              Alert Categories
            </div>

            <div className="space-y-2">
              {CATEGORY_TOGGLES.map(({ key, label, description, icon: Icon, tone }) => {
                const enabled = prefs?.[key] !== false;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#102A66]/8 bg-white p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#102A66]">{label}</div>
                        <div className="text-[11px] leading-snug text-[#4A608A]">{description}</div>
                      </div>
                    </div>
                    <SwitchControl
                      checked={enabled}
                      busy={savingKey === key}
                      label={`Toggle ${label}`}
                      onChange={(next) =>
                        void updatePref(
                          { [key]: next },
                          key,
                          `${label} ${next ? 'enabled' : 'muted'}.`,
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#102A66]/8 bg-[#F8FAFF] px-5 py-3">
          <span className="text-[11px] font-medium text-[#5A6E94]">
            All notification preferences are saved automatically.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="campus-btn-primary inline-flex h-9 items-center justify-center rounded-xl px-4 text-xs font-bold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
