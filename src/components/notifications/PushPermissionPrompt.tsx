import React, { useState } from 'react';
import { BellRing, Loader2, X } from 'lucide-react';
import {
  enableSmartPushNotifications,
  getBrowserNotificationPermission,
} from '../../lib/push-client.ts';
import { primeNotificationAudio, playNotificationSound } from '../../lib/notification-sound.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';

const DISMISS_STORAGE_KEY = 'campus_life_push_prompt_dismissed_v1';

interface PushPermissionPromptProps {
  compact?: boolean;
  onStatusChange?: () => void;
}

export const PushPermissionPrompt: React.FC<PushPermissionPromptProps> = ({
  compact = false,
  onStatusChange,
}) => {
  const { refreshProfile, showToast } = useAuth();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const perm = getBrowserNotificationPermission();
  if (dismissed || perm !== 'default') {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleEnable = async () => {
    setBusy(true);
    primeNotificationAudio();
    try {
      const res = await enableSmartPushNotifications({ promptUser: true });
      await refreshProfile();
      if (res.status === 'subscribed') {
        playNotificationSound({ force: true, enabled: true });
        showToast(res.message, 'success');
        setDismissed(true);
      } else if (res.status === 'vapid_missing') {
        showToast(res.message, 'info');
        setDismissed(true);
      } else if (res.status === 'permission_denied') {
        showToast(res.message, 'error');
        handleDismiss();
      } else {
        showToast(res.message, 'info');
      }
      onStatusChange?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Enable Campus Life alerts"
      className={`flex flex-col gap-3 rounded-2xl border border-[#1454E8]/20 bg-gradient-to-r from-[#EAF2FF] to-[#F8FAFF] sm:flex-row sm:items-center sm:justify-between ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1454E8] text-white shadow-sm">
          <BellRing className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-heading text-sm font-bold text-[#102A66]">
            Stay updated with admission & urgent alerts
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#4A608A]">
            Turn on push notifications to receive important announcements, college updates, and event alerts instantly—even when Campus Life is closed.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:pl-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleEnable()}
          className="campus-btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-70"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
          <span>Allow Alerts</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Not now"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-slate-50 hover:text-[#102A66] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
