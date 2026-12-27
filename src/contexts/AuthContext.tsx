import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { auth, signInWithGooglePopup, signOutFirebase } from '../lib/firebase.ts';
import { ApiError, apiRequest, setInMemorySessionToken } from '../lib/api.ts';
import {
  disableSmartPushNotifications,
  subscribeForegroundPush,
  type ForegroundPushPayload,
} from '../lib/push-client.ts';
import { playNotificationSound, primeNotificationAudio, resetNotificationSoundState } from '../lib/notification-sound.ts';
import { getProfileScopeKey, isAdminRole, type AcademicTree, type UserProfile, type UserRole } from '../lib/types.ts';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface RoleCheckResult {
  role: UserRole | null;
  isAdmin: boolean;
  error: string | null;
  unauthorized: boolean;
}

interface AuthContextValue {
  profile: UserProfile | null;
  academicTree: AcademicTree | null;
  academicVersion: number;
  loading: boolean;
  isAdmin: boolean;
  roleLoading: boolean;
  roleError: string | null;
  unreadCount: number;
  refreshUnreadCount: () => Promise<number>;
  verificationTokenHint: string | null;
  clearVerificationHint: () => void;
  refreshProfile: () => Promise<UserProfile | null>;
  refreshRole: () => Promise<RoleCheckResult>;
  refreshAcademicTree: () => Promise<void>;
  loginWithCredentials: (identifier: string, password: string) => Promise<UserProfile>;
  registerAccount: (data: {
    fullName: string;
    username?: string;
    email: string;
    password: string;
  }) => Promise<{ profile: UserProfile; verificationToken?: string }>;
  loginWithGoogle: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  setProfileState: (profile: UserProfile | null) => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [academicTree, setAcademicTree] = useState<AcademicTree | null>(null);
  const [academicVersion, setAcademicVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleLoading, setRoleLoading] = useState(true);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [verificationTokenHint, setVerificationTokenHint] = useState<string | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshUnreadCount = useCallback(async (): Promise<number> => {
    try {
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications/unread-count', {
        cache: 'no-store',
      });
      const count = Number.isFinite(res.unreadCount) ? Math.max(0, res.unreadCount) : 0;
      setUnreadCount(count);
      return count;
    } catch {
      return 0;
    }
  }, []);

  const refreshAcademicTree = useCallback(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const tree = await apiRequest<AcademicTree>('/api/academic/tree');
        setAcademicTree(tree);
        return;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          continue;
        }
        console.error('Failed to load academic tree:', err);
      }
    }
  }, []);

  const refreshRole = useCallback(async (): Promise<RoleCheckResult> => {
    setRoleLoading(true);
    setRoleError(null);
    try {
      const res = await apiRequest<{
        role: UserRole;
        isAdmin: boolean;
        adminLevel?: 0 | 1 | 2 | 3;
        accountStatus?: UserProfile['accountStatus'];
        permissions?: UserProfile['permissions'];
      }>('/api/auth/role', {
        cache: 'no-store',
      });
      const verifiedAdmin =
        Boolean(res.isAdmin) &&
        isAdminRole(res.role) &&
        (res.accountStatus ?? 'active') === 'active';
      setIsAdmin(verifiedAdmin);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              role: res.role,
              ...(res.adminLevel !== undefined ? { adminLevel: res.adminLevel } : {}),
              ...(res.accountStatus !== undefined ? { accountStatus: res.accountStatus } : {}),
              ...(res.permissions !== undefined ? { permissions: res.permissions } : {}),
            }
          : prev,
      );
      return { role: res.role, isAdmin: verifiedAdmin, error: null, unauthorized: false };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setProfile(null);
        setIsAdmin(false);
        setUnreadCount(0);
        setRoleError(null);
        return { role: null, isAdmin: false, error: null, unauthorized: true };
      }
      const safeMessage = 'Could not verify account permissions right now. Please retry.';
      setRoleError(safeMessage);
      return { role: null, isAdmin: false, error: safeMessage, unauthorized: false };
    } finally {
      setRoleLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    setRoleLoading(true);
    setRoleError(null);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/me', {
        cache: 'no-store',
      });
      setProfile(res.profile);
      setIsAdmin(
        isAdminRole(res.profile.role) && (res.profile.accountStatus ?? 'active') === 'active',
      );
      return res.profile;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setProfile(null);
        setIsAdmin(false);
        setUnreadCount(0);
      } else {
        setRoleError('Could not verify account permissions right now. Please retry.');
      }
      return null;
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([refreshAcademicTree(), refreshProfile()]);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshAcademicTree, refreshProfile]);

  // Unlock Web Audio gracefully on first user interaction
  useEffect(() => {
    const unlock = () => {
      primeNotificationAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Re-verify role & refresh unread badge count when user returns to the tab or periodically while visible
  useEffect(() => {
    if (!profile) {
      setUnreadCount(0);
      return;
    }
    void refreshUnreadCount();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshRole();
        void refreshUnreadCount();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshUnreadCount();
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [profile?.id, refreshRole, refreshUnreadCount]);

  // Listen for real-time foreground FCM pushes & SW background push broadcasts
  useEffect(() => {
    if (!profile) return;
    let active = true;
    let unsubscribeFcm: (() => void) | null = null;

    const handleIncomingPush = (payload: ForegroundPushPayload) => {
      if (!active) return;
      const soundEnabled = profile.notificationPrefs?.notificationSound !== false;
      playNotificationSound({
        dedupeKey: payload.dedupeKey,
        priority: payload.priority,
        category: payload.category,
        enabled: soundEnabled,
      });
      showToast(payload.title, payload.priority === 'urgent' ? 'error' : 'info');
      void refreshUnreadCount();
      window.dispatchEvent(new CustomEvent('campus-life:notification-received', { detail: payload }));
    };

    void subscribeForegroundPush(handleIncomingPush).then((unsub) => {
      if (active) {
        unsubscribeFcm = unsub;
      } else {
        unsub();
      }
    });

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'CAMPUS_PUSH_RECEIVED' && event.data?.payload) {
        handleIncomingPush(event.data.payload as ForegroundPushPayload);
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      active = false;
      if (unsubscribeFcm) unsubscribeFcm();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [profile?.id, profile?.notificationPrefs?.notificationSound, refreshUnreadCount, showToast]);

  const prevScopeRef = React.useRef<string | null>(null);
  useEffect(() => {
    const nextKey = getProfileScopeKey(profile);
    if (prevScopeRef.current !== null && prevScopeRef.current !== nextKey) {
      setAcademicVersion((v) => v + 1);
      window.dispatchEvent(new CustomEvent('campus-life:academic-profile-updated', { detail: profile }));
    }
    prevScopeRef.current = nextKey;
  }, [profile]);

  const setProfileState = useCallback((next: UserProfile | null) => {
    setProfile(next);
    setIsAdmin(
      Boolean(next && isAdminRole(next.role) && (next.accountStatus ?? 'active') === 'active'),
    );
  }, []);

  const clearLocalUserSessionData = useCallback(() => {
    resetNotificationSoundState();
    try {
      localStorage.removeItem('campus_life_push_prompt_dismissed_v1');
      localStorage.removeItem('campus_life_webpush_endpoint_v1');
      localStorage.removeItem('campus-admin-sidebar-collapsed');
    } catch {
      // ignore storage errors
    }
    prevScopeRef.current = null;
    setAcademicVersion((v) => v + 1);
  }, []);

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string) => {
      // Prevent any stale Firebase Google session in IndexedDB from overriding email login after reload
      try {
        if (auth.currentUser) {
          await signOutFirebase();
        }
      } catch {
        // ignore
      }
      const res = await apiRequest<{ profile: UserProfile; sessionToken: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setInMemorySessionToken(res.sessionToken);
      prevScopeRef.current = null;
      setAcademicVersion((v) => v + 1);
      setProfileState(res.profile);
      await refreshRole();
      return res.profile;
    },
    [refreshRole, setProfileState],
  );

  const registerAccount = useCallback(
    async (data: { fullName: string; username?: string; email: string; password: string }) => {
      // Ensure a clean session without leftover Firebase Google credentials in IndexedDB
      try {
        if (auth.currentUser) {
          await signOutFirebase();
        }
      } catch {
        // ignore
      }
      const res = await apiRequest<{
        profile: UserProfile;
        sessionToken: string;
        verificationToken?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setInMemorySessionToken(res.sessionToken);
      prevScopeRef.current = null;
      setAcademicVersion((v) => v + 1);
      setProfileState(res.profile);
      if (res.verificationToken) {
        setVerificationTokenHint(res.verificationToken);
      }
      return { profile: res.profile, verificationToken: res.verificationToken };
    },
    [setProfileState],
  );

  const loginWithGoogle = useCallback(async () => {
    setInMemorySessionToken(null);
    await signInWithGooglePopup();
    await auth.authStateReady();
    const res = await apiRequest<{ profile: UserProfile }>('/api/auth/google', {
      method: 'POST',
    });
    prevScopeRef.current = null;
    setAcademicVersion((v) => v + 1);
    setProfileState(res.profile);
    await refreshRole();
    return res.profile;
  }, [refreshRole, setProfileState]);

  const logout = useCallback(async () => {
    try {
      await disableSmartPushNotifications();
    } catch {
      // ignore
    }
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemorySessionToken(null);
    try {
      if (auth.currentUser) {
        await signOutFirebase();
      }
    } catch {
      // ignore
    }
    clearLocalUserSessionData();
    setProfile(null);
    setIsAdmin(false);
    setUnreadCount(0);
    setRoleError(null);
    setVerificationTokenHint(null);
  }, [clearLocalUserSessionData]);

  return (
    <AuthContext.Provider
      value={{
        profile,
        academicTree,
        academicVersion,
        loading,
        isAdmin,
        roleLoading,
        roleError,
        unreadCount,
        refreshUnreadCount,
        verificationTokenHint,
        clearVerificationHint: () => setVerificationTokenHint(null),
        refreshProfile,
        refreshRole,
        refreshAcademicTree,
        loginWithCredentials,
        registerAccount,
        loginWithGoogle,
        logout,
        setProfileState,
        showToast,
      }}
    >
      {children}

      {/* Accessible toast notification stack */}
      <div
        aria-live="polite"
        className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-6 md:right-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              toast.tone === 'success'
                ? 'bg-[#102A66] text-white'
                : toast.tone === 'error'
                  ? 'bg-[#C93B2B] text-white'
                  : 'bg-white text-[#102A66] border border-[#1454E8]/15'
            }`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#52C878]" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FFC83D]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#1454E8]" />
            )}
            <span className="max-w-xs leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="Dismiss notification"
              className="ml-1 rounded-full p-0.5 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
