import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { getBusyReason, initActivityGuardListeners } from '../../lib/activity-guard.ts';
import {
  CLIENT_APP_BUILD_ID,
  CLIENT_APP_VERSION,
  canPerformAutoReload,
  clearAutoReloadGuardIfMatched,
  getVersionSignature,
  isUpdateAvailable,
  recordAutoReloadAttempt,
  type AppVersionPayload,
} from '../../lib/version.ts';

const POLL_INTERVAL_MS = 60 * 1000; // Check every 60 seconds while app is active
const AUTO_RELOAD_COUNTDOWN_SECONDS = 6;

interface UpdateState {
  available: boolean;
  version: string;
  buildId: string;
  releaseNotes: string;
  signature: string;
  waitingWorker: ServiceWorker | null;
}

async function clearStaticAppCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('campus-life-'))
        .map((key) => window.caches.delete(key)),
    );
  } catch {
    // Keep reload working even if Cache Storage is restricted
  }
}

export const AppUpdateManager: React.FC = () => {
  const [update, setUpdate] = useState<UpdateState | null>(null);
  const [dismissedSig, setDismissedSig] = useState<string | null>(null);
  const [busyReason, setBusyReason] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(AUTO_RELOAD_COUNTDOWN_SECONDS);
  const [applying, setApplying] = useState(false);

  const reloadingRef = useRef(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const checkInFlightRef = useRef(false);
  const lastCheckAtRef = useRef(0);

  const triggerSafeReload = useCallback(
    (targetSignature: string, force = false) => {
      if (reloadingRef.current) return;
      if (!force && !canPerformAutoReload(targetSignature)) {
        return;
      }

      reloadingRef.current = true;
      setApplying(true);
      recordAutoReloadAttempt(targetSignature);

      const waiting = waitingWorkerRef.current || registrationRef.current?.waiting || null;
      let didReload = false;

      const performReload = () => {
        if (didReload) return;
        didReload = true;
        // Revalidate the active HTML shell in browser HTTP cache before reloading cleanly
        // without altering the URL or deleting auth sessions / user data.
        void Promise.allSettled([
          fetch(window.location.href, { cache: 'reload' }),
          registrationRef.current ? registrationRef.current.update() : Promise.resolve(),
        ]).finally(() => {
          window.location.reload();
        });
      };

      if (waiting && navigator.serviceWorker) {
        const onControllerChange = () => {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          performReload();
        };
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
        try {
          waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          void clearStaticAppCaches().finally(performReload);
          return;
        }
        // Fallback if browser activates without firing controllerchange quickly
        window.setTimeout(() => {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          performReload();
        }, 2500);
        return;
      }

      // No waiting SW yet: clear stale static asset caches (never auth/cookies/IndexedDB/API data) and reload fresh
      void clearStaticAppCaches().finally(performReload);
    },
    [],
  );

  const checkForUpdates = useCallback(async (force = false) => {
    const now = Date.now();
    if (checkInFlightRef.current) return;
    if (!force && lastCheckAtRef.current > 0 && now - lastCheckAtRef.current < 3000) {
      return;
    }

    checkInFlightRef.current = true;
    lastCheckAtRef.current = now;
    try {
      const response = await fetch(`/api/version?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!response.ok) return;
      const remote = (await response.json()) as Partial<AppVersionPayload>;
      if (!remote.version || !remote.buildId) return;

      const targetSig = getVersionSignature(remote.version, remote.buildId);
      const hasNewerVersion = isUpdateAvailable(
        { version: remote.version, buildId: remote.buildId },
        CLIENT_APP_VERSION,
        CLIENT_APP_BUILD_ID,
      );

      // Ask the Service Worker to fetch and prepare updated assets quietly
      if (registrationRef.current) {
        void registrationRef.current.update().catch(() => {});
      }

      if (hasNewerVersion) {
        setUpdate({
          available: true,
          version: remote.version,
          buildId: remote.buildId,
          releaseNotes: remote.releaseNotes || '',
          signature: targetSig,
          waitingWorker: waitingWorkerRef.current || registrationRef.current?.waiting || null,
        });
      }
    } catch {
      // Fail gracefully when offline or during transient network blips
    } finally {
      checkInFlightRef.current = false;
    }
  }, []);

  // Clear reload guard once the newly loaded version matches, and initialize form/upload activity guard listeners
  useEffect(() => {
    clearAutoReloadGuardIfMatched(getVersionSignature(CLIENT_APP_VERSION, CLIENT_APP_BUILD_ID));
    return initActivityGuardListeners();
  }, []);

  // Register/attach to Service Worker update lifecycle
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const isSecureContextForSw =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (!isSecureContextForSw) return;

    let active = true;
    let attachedReg: ServiceWorkerRegistration | null = null;
    let onUpdateFound: (() => void) | null = null;
    const hadControllerAtMount = Boolean(navigator.serviceWorker.controller);

    const handleWaitingWorker = (worker: ServiceWorker) => {
      if (!active) return;
      waitingWorkerRef.current = worker;
      void checkForUpdates(true);
      setUpdate((prev) => {
        if (prev) {
          return { ...prev, waitingWorker: worker };
        }
        const fallbackSig = `sw-waiting-${CLIENT_APP_VERSION}+${CLIENT_APP_BUILD_ID}`;
        return {
          available: true,
          version: CLIENT_APP_VERSION,
          buildId: 'update',
          releaseNotes: 'A refreshed version of Campus Life is ready to activate.',
          signature: fallbackSig,
          waitingWorker: worker,
        };
      });
    };

    const bindRegistration = (reg: ServiceWorkerRegistration) => {
      if (!active) return;
      registrationRef.current = reg;
      attachedReg = reg;

      // Immediately check for a newly deployed service worker when the installed app opens
      void reg.update().catch(() => {});

      if (reg.waiting && navigator.serviceWorker.controller) {
        handleWaitingWorker(reg.waiting);
      }

      onUpdateFound = () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            handleWaitingWorker(installing);
          }
        });
      };

      reg.addEventListener('updatefound', onUpdateFound);
    };

    // Always call register() with updateViaCache: 'none' so older installed Android PWAs
    // upgrade their registration options instead of caching /sw.js for up to 24 hours.
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (reg) bindRegistration(reg);
      })
      .catch(() => {
        // Keep app fully functional if SW is blocked by browser policy
      });

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'CAMPUS_SW_ACTIVATED' && event.data?.version) {
        const msgVersion = String(event.data.version);
        const msgBuildId = String(event.data.buildId || '');
        if (
          isUpdateAvailable(
            { version: msgVersion, buildId: msgBuildId },
            CLIENT_APP_VERSION,
            CLIENT_APP_BUILD_ID,
          )
        ) {
          const sig = getVersionSignature(msgVersion, msgBuildId);
          setUpdate((prev) => ({
            available: true,
            version: msgVersion,
            buildId: msgBuildId,
            releaseNotes: prev?.releaseNotes || '',
            signature: sig,
            waitingWorker: null,
          }));
        }
      }
    };

    const onExternalControllerChange = () => {
      if (!hadControllerAtMount || reloadingRef.current) return;
      if (getBusyReason()) {
        // Wait for the user to finish active work; surface the update banner via version check
        void checkForUpdates(true);
        return;
      }
      const syncSig = `sw-ctrl-${CLIENT_APP_VERSION}+${CLIENT_APP_BUILD_ID}`;
      if (canPerformAutoReload(syncSig)) {
        triggerSafeReload(syncSig, false);
      }
    };

    navigator.serviceWorker.addEventListener('message', onSwMessage);
    navigator.serviceWorker.addEventListener('controllerchange', onExternalControllerChange);

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
      navigator.serviceWorker.removeEventListener('controllerchange', onExternalControllerChange);
      if (attachedReg && onUpdateFound) {
        attachedReg.removeEventListener('updatefound', onUpdateFound);
      }
    };
  }, [checkForUpdates, triggerSafeReload]);

  // Check server version immediately on launch, visibility return, bfcache restore, focus, reconnect, and interval
  useEffect(() => {
    void checkForUpdates();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    };
    const onPageShow = () => {
      void checkForUpdates();
    };
    const onFocus = () => {
      void checkForUpdates();
    };
    const onOnline = () => {
      void checkForUpdates();
    };
    const onPreloadError = (event: Event) => {
      const preloadSig = `preload-${CLIENT_APP_VERSION}+${CLIENT_APP_BUILD_ID}`;
      if (canPerformAutoReload(preloadSig)) {
        event.preventDefault();
        triggerSafeReload(preloadSig, false);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('vite:preloadError', onPreloadError);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('vite:preloadError', onPreloadError);
    };
  }, [checkForUpdates, triggerSafeReload]);

  // Safe auto-reload countdown: pauses automatically whenever user is uploading or editing forms
  // If an automatic reload was already attempted for this exact signature, keep the banner visible
  // so the user can tap "Update Now" manually without causing reload loops.
  const autoReloadAllowed = update?.signature ? canPerformAutoReload(update.signature) : false;

  useEffect(() => {
    if (!update?.available || applying || dismissedSig === update.signature || !autoReloadAllowed) {
      return;
    }

    setCountdown(AUTO_RELOAD_COUNTDOWN_SECONDS);
    let remaining = AUTO_RELOAD_COUNTDOWN_SECONDS;

    const timer = window.setInterval(() => {
      const reason = getBusyReason();
      setBusyReason(reason);
      if (reason) {
        remaining = AUTO_RELOAD_COUNTDOWN_SECONDS;
        setCountdown(remaining);
        return;
      }

      remaining -= 1;
      setCountdown(Math.max(0, remaining));
      if (remaining <= 0) {
        window.clearInterval(timer);
        triggerSafeReload(update.signature, false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [update?.available, update?.signature, applying, dismissedSig, autoReloadAllowed, triggerSafeReload]);

  if (!update?.available || dismissedSig === update.signature) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-3 bottom-20 left-3 z-[80] mx-auto max-w-sm sm:right-5 sm:bottom-5 sm:left-auto sm:mx-0"
    >
      <div className="rounded-2xl border border-[#C9DBFB] bg-white p-4 shadow-[0_14px_38px_-12px_rgba(16,42,102,0.28)]">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
            {applying ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
            ) : (
              <Download className="h-4.5 w-4.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-sm font-bold text-[#102A66]">
                Update Ready · v{update.version}
              </h3>
              <button
                type="button"
                aria-label="Dismiss update reminder"
                onClick={() => setDismissedSig(update.signature)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[#102A66] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#546B94]">
              {applying
                ? 'Applying the latest version. Your session and data remain safe.'
                : busyReason
                  ? `Paused until ready: ${busyReason}.`
                  : update.releaseNotes
                    ? update.releaseNotes.length > 110
                      ? `${update.releaseNotes.slice(0, 110)}…`
                      : update.releaseNotes
                    : 'A newer version of Campus Life is ready with the latest improvements.'}
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#546B94]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {applying
                  ? 'Updating...'
                  : busyReason
                    ? 'Waiting safely'
                    : autoReloadAllowed
                      ? `Auto-updating in ${countdown}s`
                      : 'Ready to apply'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setDismissedSig(update.signature)}
                  className="rounded-lg border border-[#DCE5F5] px-2.5 py-1 text-[11px] font-semibold text-[#546B94] transition hover:bg-[#F4F7FC] disabled:opacity-50 cursor-pointer"
                >
                  Later
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => triggerSafeReload(update.signature, true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1454E8] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#0E3EB5] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${applying ? 'animate-spin' : ''}`} />
                  <span>Update Now</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
