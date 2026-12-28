import { apiRequest } from './api.ts';

const ACTIVE_ENDPOINT_KEY = 'campus_life_webpush_endpoint_v1';

export type PushRegistrationStatus =
  | 'subscribed'
  | 'permission_denied'
  | 'permission_dismissed'
  | 'unsupported'
  | 'vapid_missing'
  | 'error';

export interface PushRegistrationResult {
  status: PushRegistrationStatus;
  message: string;
  token?: string;
}

export interface ForegroundPushPayload {
  title: string;
  body: string;
  url: string;
  category: string;
  priority: string;
  dedupeKey?: string;
  announcementId?: number | null;
}

function detectPlatform(): 'android' | 'ios' | 'desktop' | 'web' {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/windows|macintosh|linux/.test(ua)) return 'desktop';
  return 'web';
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${browser} on ${os}`.slice(0, 100);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getSavedFcmToken(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ENDPOINT_KEY);
  } catch {
    return null;
  }
}

function setSavedEndpoint(endpoint: string | null) {
  try {
    if (endpoint) {
      localStorage.setItem(ACTIVE_ENDPOINT_KEY, endpoint);
    } else {
      localStorage.removeItem(ACTIVE_ENDPOINT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Subscribes this device using Standard Web Push (RFC 8292) via the existing /sw.js
 * service worker and saves the subscription securely in PostgreSQL.
 * Works on Android Chrome, desktop Chrome/Edge/Firefox, and installed iOS 16.4+ PWAs
 * with zero Firebase Console setup required.
 */
export async function enableSmartPushNotifications(options?: {
  promptUser?: boolean;
}): Promise<PushRegistrationResult> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return {
      status: 'unsupported',
      message: 'Push notifications are not supported on this browser or device.',
    };
  }

  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {
      status: 'unsupported',
      message:
        'Background push notifications require a modern browser with Service Worker & Push support (on iPhone/iPad, install Campus Life to your Home Screen first).',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default' && options?.promptUser !== false) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return {
        status: 'error',
        message: 'Could not request notification permission from the browser.',
      };
    }
  }

  if (permission === 'denied') {
    return {
      status: 'permission_denied',
      message:
        'Notifications are blocked in your browser settings. Please allow notifications for Campus Life to receive alerts.',
    };
  }

  if (permission !== 'granted') {
    return {
      status: 'permission_dismissed',
      message: 'Notification permission was not enabled. You can turn it on anytime.',
    };
  }

  // Fetch the server's public VAPID key (auto-generated safely on server, never exposes private key)
  let publicKey: string | null = null;
  try {
    const cfg = await apiRequest<{
      publicKey?: string | null;
      vapidKey?: string | null;
      vapidKeyConfigured: boolean;
    }>('/api/notifications/config');
    publicKey = cfg.publicKey || cfg.vapidKey || null;
  } catch {
    return {
      status: 'error',
      message: 'Unable to load push notification configuration from server.',
    };
  }

  if (!publicKey) {
    return {
      status: 'error',
      message: 'Server push key is temporarily unavailable. Please try again in a moment.',
    };
  }

  try {
    const swReg = await navigator.serviceWorker.ready;
    const applicationServerKey = urlBase64ToUint8Array(publicKey);

    let subscription = await swReg.pushManager.getSubscription();

    // If an old subscription exists from a different key, refresh it cleanly
    if (subscription) {
      const existingKey = subscription.options?.applicationServerKey;
      if (existingKey) {
        const existingBytes = new Uint8Array(existingKey);
        const matches =
          existingBytes.length === applicationServerKey.length &&
          existingBytes.every((b, idx) => b === applicationServerKey[idx]);
        if (!matches) {
          await subscription.unsubscribe().catch(() => {});
          subscription = null;
        }
      }
    }

    if (!subscription) {
      subscription = await swReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.['p256dh'] || !subJson.keys?.['auth']) {
      return {
        status: 'error',
        message: 'Your browser returned an incomplete push subscription.',
      };
    }

    await apiRequest('/api/notifications/tokens', {
      method: 'POST',
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          expirationTime: subJson.expirationTime ?? null,
          keys: {
            p256dh: subJson.keys['p256dh'],
            auth: subJson.keys['auth'],
          },
        },
        platform: detectPlatform(),
        deviceLabel: detectDeviceLabel(),
        permissionStatus: 'granted',
      }),
    });

    setSavedEndpoint(subJson.endpoint);
    return {
      status: 'subscribed',
      message: 'Push notifications enabled! You will receive alerts even when Campus Life is closed.',
      token: subJson.endpoint,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Push registration failed.';
    return {
      status: 'error',
      message: msg.includes('AbortError')
        ? 'Could not register push subscription right now. Please try again on HTTPS.'
        : msg,
    };
  }
}

/**
 * Unsubscribes this device from Web Push locally and deactivates its endpoint on the server.
 */
export async function disableSmartPushNotifications(): Promise<void> {
  let endpoint = getSavedFcmToken();
  try {
    if ('serviceWorker' in navigator) {
      const swReg = await navigator.serviceWorker.getRegistration();
      const sub = await swReg?.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint || endpoint;
        await sub.unsubscribe().catch(() => {});
      }
    }
  } catch {
    // non-fatal
  }

  try {
    await apiRequest('/api/notifications/tokens', {
      method: 'DELETE',
      body: JSON.stringify(endpoint ? { token: endpoint } : {}),
    });
  } catch {
    // non-fatal
  }
  setSavedEndpoint(null);
}

/**
 * Open tabs receive incoming push payloads directly from /sw.js via postMessage
 * (`CAMPUS_PUSH_RECEIVED`), so no separate Firebase foreground SDK listener is needed.
 */
export async function subscribeForegroundPush(
  _onPayload: (payload: ForegroundPushPayload) => void,
): Promise<() => void> {
  return () => {};
}
