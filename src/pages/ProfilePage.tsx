import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  BookMarked,
  Building2,
  CalendarClock,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  Megaphone,
  Palette,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { PendingInvitationsBanner } from '../components/notifications/PendingInvitationsBanner.tsx';
import { MascotImage } from '../components/ui/MascotImage.tsx';
import { ProfileToggle } from '../components/profile/ProfileToggle.tsx';
import {
  AboutModal,
  AppearanceModal,
  ChangePasswordModal,
  DeleteAccountModal,
  EditProfileModal,
  HelpSupportModal,
  LanguageModal,
  PrivacySecurityModal,
} from '../components/profile/ProfileModals.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import {
  LANGUAGE_LABELS,
  PROFILE_COPY,
  computeProfileCompletion,
  getRoleDisplayMeta,
  loadDisplayPreferences,
  saveDisplayPreferences,
  type DisplayPreferences,
} from '../lib/profile-preferences.ts';
import {
  disableSmartPushNotifications,
  enableSmartPushNotifications,
  getBrowserNotificationPermission,
} from '../lib/push-client.ts';
import { playNotificationSound, primeNotificationAudio } from '../lib/notification-sound.ts';
import type { NotificationPrefs, StudentGender, UserProfile } from '../lib/types.ts';

function normalizePrefs(prefs?: NotificationPrefs | null): NotificationPrefs {
  return {
    newMaterials: prefs?.newMaterials ?? true,
    examAnnouncements: prefs?.examAnnouncements ?? true,
    examReminders: prefs?.examReminders ?? true,
    syllabusUpdates: prefs?.syllabusUpdates ?? true,
    collegeAnnouncements: prefs?.collegeAnnouncements ?? true,
    admissionAlerts: prefs?.admissionAlerts ?? true,
    importantAnnouncements: prefs?.importantAnnouncements ?? true,
    collegeUpdates: prefs?.collegeUpdates ?? true,
    eventsActivities: prefs?.eventsActivities ?? true,
    urgentAlerts: prefs?.urgentAlerts ?? true,
    notificationSound: prefs?.notificationSound ?? true,
    browserPush: prefs?.browserPush ?? false,
  };
}

function prefsEqual(a: NotificationPrefs, b: NotificationPrefs): boolean {
  return (
    a.newMaterials === b.newMaterials &&
    a.examAnnouncements === b.examAnnouncements &&
    a.examReminders === b.examReminders &&
    a.syllabusUpdates === b.syllabusUpdates &&
    Boolean(a.collegeAnnouncements ?? true) === Boolean(b.collegeAnnouncements ?? true) &&
    Boolean(a.admissionAlerts ?? true) === Boolean(b.admissionAlerts ?? true) &&
    Boolean(a.importantAnnouncements ?? true) === Boolean(b.importantAnnouncements ?? true) &&
    Boolean(a.collegeUpdates ?? true) === Boolean(b.collegeUpdates ?? true) &&
    Boolean(a.eventsActivities ?? true) === Boolean(b.eventsActivities ?? true) &&
    Boolean(a.urgentAlerts ?? true) === Boolean(b.urgentAlerts ?? true) &&
    Boolean(a.notificationSound ?? true) === Boolean(b.notificationSound ?? true) &&
    a.browserPush === b.browserPush
  );
}

const APPEARANCE_LABELS: Record<DisplayPreferences['appearance'], string> = {
  light: 'Campus Light',
  reading: 'Calm Reading',
  system: 'System Default',
};

export const ProfilePage: React.FC = () => {
  const {
    profile,
    academicTree,
    isAdmin,
    roleLoading,
    roleError,
    refreshRole,
    refreshProfile,
    setProfileState,
    logout,
    showToast,
  } = useAuth();
  const navigate = useNavigate();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Display / Language preferences (persisted locally)
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(() =>
    loadDisplayPreferences(),
  );
  const t = PROFILE_COPY[displayPrefs.language];

  // Academic form state
  const [editingAcademic, setEditingAcademic] = useState(false);
  const [universityId, setUniversityId] = useState<number>(profile?.universityId || 0);
  const [collegeId, setCollegeId] = useState<number | null>(profile?.collegeId || null);
  const [courseId, setCourseId] = useState<number>(profile?.courseId || 0);
  const [branchId, setBranchId] = useState<number | null>(profile?.branchId || null);
  const [academicYearId, setAcademicYearId] = useState<number>(profile?.academicYearId || 0);
  const [semesterId, setSemesterId] = useState<number>(profile?.semesterId || 0);
  const [academicResetHint, setAcademicResetHint] = useState<string | null>(null);
  const [academicError, setAcademicError] = useState<string | null>(null);
  const [savingAcademic, setSavingAcademic] = useState(false);

  // Notification toggle state
  const [prefs, setPrefs] = useState<NotificationPrefs>(() =>
    normalizePrefs(profile?.notificationPrefs),
  );
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState(() => getBrowserNotificationPermission());
  const [activeDeviceCount, setActiveDeviceCount] = useState<number>(0);
  const [pushBusy, setPushBusy] = useState(false);
  const location = useLocation();

  // Avatar upload & email verification
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Modals
  const [activeModal, setActiveModal] = useState<
    | null
    | 'editProfile'
    | 'password'
    | 'appearance'
    | 'language'
    | 'privacy'
    | 'help'
    | 'about'
    | 'delete'
  >(null);

  const savedPrefs = useMemo(
    () => normalizePrefs(profile?.notificationPrefs),
    [profile?.notificationPrefs],
  );

  // Keep notification prefs synced when saved profile updates
  useEffect(() => {
    setPrefs(normalizePrefs(profile?.notificationPrefs));
  }, [profile?.id, profile?.updatedAt]);

  // Keep browser notification permission and registered push device count fresh
  useEffect(() => {
    const syncPerm = () => setBrowserPerm(getBrowserNotificationPermission());
    window.addEventListener('focus', syncPerm);
    document.addEventListener('visibilitychange', syncPerm);
    void apiRequest<{ activeDeviceCount?: number }>('/api/notifications?unreadOnly=true')
      .then((res) => setActiveDeviceCount(res.activeDeviceCount ?? 0))
      .catch(() => {});
    return () => {
      window.removeEventListener('focus', syncPerm);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, [profile?.id]);

  // Smoothly scroll to #notifications or #academic when opened from contextual links
  useEffect(() => {
    if (location.hash === '#notifications') {
      const el = document.getElementById('notifications');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      }
    } else if (location.hash === '#academic') {
      setAcademicError(null);
      setAcademicResetHint(null);
      setEditingAcademic(true);
      const el = document.getElementById('academic');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      }
    }
  }, [location.hash]);

  // Reset image error state if avatar URL changes
  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatarUrl]);

  // Keep academic draft synced when not actively editing
  useEffect(() => {
    if (!editingAcademic && profile) {
      setUniversityId(profile.universityId || 0);
      setCollegeId(profile.collegeId || null);
      setCourseId(profile.courseId || 0);
      setBranchId(profile.branchId || null);
      setAcademicYearId(profile.academicYearId || 0);
      setSemesterId(profile.semesterId || 0);
    }
  }, [profile, editingAcademic]);

  const academicDirty = useMemo(() => {
    if (!editingAcademic || !profile) return false;
    return (
      (universityId || null) !== (profile.universityId || null) ||
      (collegeId || null) !== (profile.collegeId || null) ||
      (courseId || null) !== (profile.courseId || null) ||
      (branchId || null) !== (profile.branchId || null) ||
      (academicYearId || null) !== (profile.academicYearId || null) ||
      (semesterId || null) !== (profile.semesterId || null)
    );
  }, [editingAcademic, profile, universityId, collegeId, courseId, branchId, academicYearId, semesterId]);

  const prefsDirty = useMemo(() => !prefsEqual(prefs, savedPrefs), [prefs, savedPrefs]);
  const hasUnsavedChanges = academicDirty || prefsDirty;

  // Warn user before leaving or reloading the browser tab with unsaved edits
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Filtered academic options
  const selectedCourse = useMemo(
    () => academicTree?.courses.find((c) => c.id === courseId) || null,
    [academicTree, courseId],
  );
  const collegesForUniv = useMemo(
    () => (academicTree?.colleges || []).filter((c) => c.universityId === universityId),
    [academicTree, universityId],
  );
  const coursesForUniv = useMemo(
    () => (academicTree?.courses || []).filter((c) => c.universityId === universityId),
    [academicTree, universityId],
  );
  const branchesForCourse = useMemo(
    () => (academicTree?.branches || []).filter((b) => b.courseId === courseId),
    [academicTree, courseId],
  );
  const yearsForCourse = useMemo(
    () =>
      (academicTree?.academicYears || [])
        .filter((y) => y.courseId === courseId)
        .sort((a, b) => a.yearNumber - b.yearNumber),
    [academicTree, courseId],
  );
  const selectedYear = useMemo(
    () => yearsForCourse.find((y) => y.id === academicYearId) || null,
    [yearsForCourse, academicYearId],
  );

  // Strict semester pairing: Year N -> Semesters (2N-1) and (2N) only
  const semsForYear = useMemo(() => {
    if (!selectedYear) return [];
    const expectedA = selectedYear.yearNumber * 2 - 1;
    const expectedB = selectedYear.yearNumber * 2;
    return (academicTree?.semesters || [])
      .filter(
        (s) =>
          s.academicYearId === selectedYear.id &&
          s.courseId === courseId &&
          (s.semesterNumber === expectedA || s.semesterNumber === expectedB),
      )
      .sort((a, b) => a.semesterNumber - b.semesterNumber);
  }, [academicTree, selectedYear, courseId]);

  // Display names for read-only mode
  const readOnlyCourse = useMemo(
    () => academicTree?.courses.find((c) => c.id === profile?.courseId) || null,
    [academicTree, profile?.courseId],
  );
  const readOnlyUniversity = useMemo(() => {
    const u = academicTree?.universities.find((item) => item.id === profile?.universityId);
    return u ? `${u.shortName} — ${u.name}` : profile?.universityName || null;
  }, [academicTree, profile?.universityId, profile?.universityName]);
  const readOnlyCollege = useMemo(() => {
    const c = academicTree?.colleges.find((item) => item.id === profile?.collegeId);
    return c ? c.name : profile?.collegeName || null;
  }, [academicTree, profile?.collegeId, profile?.collegeName]);
  const readOnlyBranch = useMemo(() => {
    const b = academicTree?.branches.find((item) => item.id === profile?.branchId);
    if (b) return `${b.shortName} — ${b.name}`;
    return profile?.branchName || profile?.branchShortName || null;
  }, [academicTree, profile?.branchId, profile?.branchName, profile?.branchShortName]);

  const roleMeta = getRoleDisplayMeta(profile?.role);
  const completion = useMemo(
    () => computeProfileCompletion(profile, academicTree),
    [profile, academicTree],
  );

  const initials = useMemo(() => {
    const parts = (profile?.fullName || 'S').trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  }, [profile?.fullName]);

  const updateDisplayPrefs = (next: DisplayPreferences) => {
    setDisplayPrefs(next);
    saveDisplayPreferences(next);
  };

  const resetAcademicDraft = () => {
    setUniversityId(profile?.universityId || 0);
    setCollegeId(profile?.collegeId || null);
    setCourseId(profile?.courseId || 0);
    setBranchId(profile?.branchId || null);
    setAcademicYearId(profile?.academicYearId || 0);
    setSemesterId(profile?.semesterId || 0);
    setAcademicResetHint(null);
    setAcademicError(null);
    setEditingAcademic(false);
  };

  const handleSaveIdentity = async (data: {
    fullName: string;
    gender: StudentGender | null;
    academicSession: string;
  }) => {
    const res = await apiRequest<{ profile: UserProfile }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    setProfileState(res.profile);
    showToast('Profile details updated.');
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Please select a PNG, JPG, or WebP image.', 'error');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      showToast('Image must be 3 MB or smaller.', 'error');
      return;
    }
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/avatar', {
        method: 'POST',
        body: formData,
      });
      setProfileState(res.profile);
      showToast('Profile photo updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload photo.', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/avatar', {
        method: 'DELETE',
      });
      setProfileState(res.profile);
      showToast('Profile photo removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove photo.', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveAcademic = async () => {
    setAcademicError(null);
    if (!universityId) {
      setAcademicError('Please select your university.');
      return;
    }
    if (!courseId) {
      setAcademicError('Please select your course.');
      return;
    }
    if (selectedCourse?.hasBranches && !branchId) {
      setAcademicError('Please select your branch.');
      return;
    }
    if (!academicYearId) {
      setAcademicError('Please select your academic year.');
      return;
    }
    if (!semesterId) {
      setAcademicError('Please select your current semester.');
      return;
    }

    setSavingAcademic(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          universityId,
          collegeId: collegeId || null,
          courseId,
          branchId: selectedCourse?.hasBranches ? branchId : null,
          academicYearId,
          semesterId,
        }),
      });
      setProfileState(res.profile);
      setEditingAcademic(false);
      setAcademicResetHint(null);
      showToast('Academic details saved. Content is now filtered to your selected semester.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save academic details.';
      setAcademicError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingAcademic(false);
    }
  };

  const handleSaveNotifications = async () => {
    setPrefsError(null);
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ notificationPrefs: prefs }),
      });
      setProfileState(res.profile);
      setPrefs(normalizePrefs(res.profile.notificationPrefs));
      showToast('Notification preferences saved.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save notification preferences.';
      setPrefsError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleDevicePush = async () => {
    setPushBusy(true);
    setPrefsError(null);
    primeNotificationAudio();
    try {
      const isCurrentlyActive = browserPerm === 'granted' && activeDeviceCount > 0;
      if (isCurrentlyActive) {
        await disableSmartPushNotifications();
        const res = await apiRequest<{ profile: UserProfile }>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ notificationPrefs: { browserPush: false } }),
        });
        setProfileState(res.profile);
        setPrefs(normalizePrefs(res.profile.notificationPrefs));
        setActiveDeviceCount(0);
        showToast('Push notifications disabled on this device.', 'info');
      } else {
        const result = await enableSmartPushNotifications({ promptUser: true });
        setBrowserPerm(getBrowserNotificationPermission());
        const updated = await apiRequest<{ activeDeviceCount?: number }>(
          '/api/notifications?unreadOnly=true',
        ).catch(() => ({ activeDeviceCount: 0 }));
        setActiveDeviceCount(updated.activeDeviceCount ?? 0);
        await refreshProfile();
        if (result.status === 'subscribed') {
          playNotificationSound({ force: true, enabled: Boolean(prefs.notificationSound ?? true) });
          showToast(result.message, 'success');
        } else if (result.status === 'permission_denied') {
          setPrefsError(result.message);
          showToast(result.message, 'error');
        } else {
          showToast(result.message, 'info');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update push settings.';
      setPrefsError(msg);
      showToast(msg, 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSaveAllDirty = async () => {
    if (academicDirty) {
      await handleSaveAcademic();
    }
    if (prefsDirty) {
      await handleSaveNotifications();
    }
  };

  const handleDiscardAllDirty = () => {
    if (editingAcademic) {
      resetAcademicDraft();
    }
    setPrefs(savedPrefs);
    setPrefsError(null);
  };

  const handleVerifyEmail = async () => {
    setVerifyingEmail(true);
    try {
      const res = await apiRequest<{ message: string; verificationToken?: string }>(
        '/api/auth/resend-verification',
        { method: 'POST' },
      );
      if (res.verificationToken) {
        navigate(`/verify-email?token=${encodeURIComponent(res.verificationToken)}`);
      } else {
        showToast(res.message || 'Verification instructions sent.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start verification.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await apiRequest('/api/auth/profile', { method: 'DELETE' });
      await logout();
      showToast('Your account has been permanently deleted.', 'info');
      navigate('/login', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete account.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleLogoutClick = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const notificationRows: {
    key: Exclude<keyof typeof t.notifItems, 'notificationSound' | 'collegeAnnouncements'>;
    icon: React.ReactNode;
  }[] = [
    { key: 'admissionAlerts', icon: <GraduationCap className="h-4 w-4" /> },
    { key: 'importantAnnouncements', icon: <Megaphone className="h-4 w-4" /> },
    { key: 'collegeUpdates', icon: <Building2 className="h-4 w-4" /> },
    { key: 'eventsActivities', icon: <CalendarDays className="h-4 w-4" /> },
    { key: 'urgentAlerts', icon: <AlertTriangle className="h-4 w-4" /> },
    { key: 'newMaterials', icon: <Upload className="h-4 w-4" /> },
    { key: 'examAnnouncements', icon: <FileText className="h-4 w-4" /> },
    { key: 'examReminders', icon: <CalendarClock className="h-4 w-4" /> },
    { key: 'syllabusUpdates', icon: <BookMarked className="h-4 w-4" /> },
  ];

  return (
    <CampusShell>
      <div className="cl-enter mx-auto w-full max-w-[700px] space-y-3 sm:space-y-3.5">
        {/* Page Header */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-0.5">
          <div className="min-w-0">
            <h1 className="font-heading text-lg font-bold text-[#102A66] sm:text-xl">
              {t.pageTitle}
            </h1>
            <p className="text-[11px] text-[#4A608A] sm:text-xs">{t.pageSubtitle}</p>
          </div>
          {profile?.academicSession && (
            <div className="text-[11px] font-medium text-[#4A608A] tabular-nums whitespace-nowrap">
              Session {profile.academicSession}
            </div>
          )}
        </div>

        {/* Pending Admin Role Invitations (renders only when user has an active invite) */}
        <PendingInvitationsBanner compact />

        {/* Unsaved Changes Warning Banner */}
        {hasUnsavedChanges && (
          <div
            role="status"
            aria-live="polite"
            className="cl-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/35 bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#D97706]" />
              <span>{t.unsavedBanner}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardAllDirty}
                className="inline-flex h-8 items-center rounded-full border border-[#D97706]/30 bg-white px-3 font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
              >
                {t.discard}
              </button>
              <button
                type="button"
                disabled={savingAcademic || savingPrefs}
                onClick={() => void handleSaveAllDirty()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1454E8] px-3.5 font-bold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
              >
                {(savingAcademic || savingPrefs) && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{t.saveChanges}</span>
              </button>
            </div>
          </div>
        )}

        {/* Hidden file input for avatar upload */}
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => void handleAvatarSelected(e)}
        />

        {/* Profile Overview Hero Card */}
        <section className="campus-card overflow-hidden rounded-2xl bg-white">
          <div
            aria-hidden="true"
            className="h-11 w-full sm:h-12"
            style={{ background: 'linear-gradient(90deg, #102A66 0%, #1454E8 58%, #3B76F6 100%)' }}
          />

          <div className="px-3.5 pb-3.5 pt-0 sm:px-5 sm:pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex items-start gap-3 sm:items-end sm:gap-3.5">
                {/* Circular editable avatar (80px mobile, 84px tablet/desktop) */}
                <div className="relative -mt-9 h-20 w-20 shrink-0 sm:-mt-10 sm:h-[84px] sm:w-[84px]">
                  {avatarFailed ? (
                    <div className="flex h-full w-full items-center justify-center rounded-full border-[3px] border-white bg-[#EAF2FF] font-heading text-xl font-bold text-[#1454E8] shadow-sm">
                      {initials}
                    </div>
                  ) : (
                    <div className="h-full w-full overflow-hidden rounded-full border-[3px] border-white bg-[#EAF2FF] shadow-sm">
                      {profile?.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.fullName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <MascotImage
                          src={CAMPUS_ASSETS.studentAvatar}
                          alt={profile?.fullName || 'Student'}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Change profile picture"
                    title="Change profile picture"
                    className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#1454E8] text-white shadow-sm transition hover:scale-105 hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Identity details */}
                <div className="min-w-0 flex-1 pt-2 sm:pb-0.5 sm:pt-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="font-heading text-base font-bold leading-tight text-[#102A66] break-words sm:text-lg">
                      {profile?.fullName || 'Campus Life Member'}
                    </h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold leading-none tracking-wide ${roleMeta.className}`}
                    >
                      {roleMeta.tier !== 'student' && <ShieldCheck className="h-2.5 w-2.5" />}
                      {roleMeta.label}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-[#4A608A] break-all sm:text-[13px]">
                    {profile?.email}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    {profile?.emailVerified ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1D7A41] whitespace-nowrap">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        {t.verified}
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-[#A16207]">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          {t.pendingVerification}
                        </span>
                        <button
                          type="button"
                          disabled={verifyingEmail}
                          onClick={() => void handleVerifyEmail()}
                          className="inline-flex items-center gap-1 text-[#1454E8] underline hover:text-[#0E3EB5] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <MailCheck className="h-3 w-3 shrink-0" />
                          {verifyingEmail ? 'Preparing...' : t.verifyNow}
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action buttons (compact single row) */}
              <div className="flex flex-row items-center gap-2 sm:shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveModal('editProfile')}
                  className="campus-btn-primary inline-flex h-8.5 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                >
                  <Edit3 className="h-3 w-3 shrink-0" />
                  <span>{t.editProfile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogoutClick()}
                  className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#102A66] whitespace-nowrap transition hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                >
                  <LogOut className="h-3 w-3 shrink-0" />
                  <span>{t.logOut}</span>
                </button>
              </div>
            </div>

            {/* Compact single-line course & semester strip */}
            {(profile?.courseShortName || profile?.semesterLabel) && (
              <div className="mt-2.5 flex items-center gap-1.5 overflow-hidden text-xs font-medium text-[#4A608A]">
                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" />
                <span className="truncate whitespace-nowrap">
                  {[
                    profile.courseShortName
                      ? `${profile.courseShortName}${profile.branchShortName ? ` (${profile.branchShortName})` : ''}`
                      : null,
                    profile.semesterLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}

            {/* Compact Profile Completion Bar */}
            <div className="mt-3 border-t border-[#102A66]/8 pt-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#102A66]">
                  <span>{t.profileCompletion}</span>
                  <span className="font-mono text-[#4A608A] tabular-nums">
                    {completion.completedCount}/{completion.totalCount}
                  </span>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    completion.percent === 100 ? 'text-[#1D7A41]' : 'text-[#1454E8]'
                  }`}
                >
                  {completion.percent}%
                </span>
              </div>

              <div
                className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAF2FF]"
                role="progressbar"
                aria-valuenow={completion.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t.profileCompletion}
              >
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${completion.percent}%`,
                    minHeight: '6px',
                    background:
                      completion.percent === 100
                        ? '#52C878'
                        : 'linear-gradient(90deg, #1454E8 0%, #3B76F6 100%)',
                  }}
                />
              </div>

              <p className="mt-1 text-[11px] text-[#4A608A]">
                {completion.missingLabels.length === 0
                  ? t.allSet
                  : `${t.missingPrefix} ${completion.missingLabels.join(' · ')}`}
              </p>
            </div>
          </div>
        </section>

        {/* Centered Single-Column Compact Card Stack */}
        <div className="space-y-3 sm:space-y-3.5">
          <div className="min-w-0 space-y-3 sm:space-y-3.5">
            {/* Academic Information Card */}
            <section id="academic" className="campus-card profile-card-pad scroll-mt-32 sm:scroll-mt-20 rounded-2xl p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-[#102A66] sm:text-[15px]">
                      {t.academicTitle}
                    </h3>
                    <p className="text-[11px] text-[#4A608A]">{t.academicSubtitle}</p>
                  </div>
                </div>

                {!editingAcademic ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAcademicError(null);
                      setAcademicResetHint(null);
                      setEditingAcademic(true);
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#1454E8]/25 bg-[#EAF2FF] px-3 text-[11px] font-bold text-[#1454E8] transition hover:bg-[#1454E8] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>{t.editAcademic}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetAcademicDraft}
                    className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#DCE5F5] bg-white px-3 text-[11px] font-semibold text-[#4A608A] hover:bg-[#F3F7FF] hover:text-[#102A66] cursor-pointer whitespace-nowrap"
                  >
                    {t.cancel}
                  </button>
                )}
              </div>

              {!editingAcademic ? (
                /* Read-only mode */
                <div className="mt-3.5">
                  <dl className="grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2">
                    <div className="border-b border-[#102A66]/8 pb-2">
                      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        <Building2 className="h-3.5 w-3.5 text-[#1454E8]" />
                        {t.university}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold leading-snug text-[#102A66] break-words">
                        {readOnlyUniversity || t.notSpecified}
                      </dd>
                    </div>

                    <div className="border-b border-[#102A66]/8 pb-2">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        {t.college}
                      </dt>
                      <dd className="mt-0.5 text-[13px] font-semibold leading-snug text-[#102A66] break-words">
                        {readOnlyCollege || t.notSpecified}
                      </dd>
                    </div>

                    <div className="border-b border-[#102A66]/8 pb-2">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        {t.course}
                      </dt>
                      <dd className="mt-0.5 text-[13px] font-semibold leading-snug text-[#102A66] break-words">
                        {readOnlyCourse
                          ? `${readOnlyCourse.shortName} — ${readOnlyCourse.name}`
                          : profile?.courseName || t.notSpecified}
                      </dd>
                    </div>

                    <div className="border-b border-[#102A66]/8 pb-2">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        {t.branch}
                      </dt>
                      <dd className="mt-0.5 text-[13px] font-semibold leading-snug text-[#102A66] break-words">
                        {readOnlyCourse && !readOnlyCourse.hasBranches
                          ? t.notApplicable
                          : readOnlyBranch || t.notSpecified}
                      </dd>
                    </div>

                    <div className="border-b border-[#102A66]/8 pb-2 sm:border-b-0 sm:pb-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        {t.academicYear}
                      </dt>
                      <dd className="mt-0.5 text-[13px] font-semibold text-[#102A66]">
                        {profile?.yearLabel || t.notSpecified}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#4A608A]">
                        {t.semester}
                      </dt>
                      <dd className="mt-0.5 text-[13px] font-semibold text-[#1454E8]">
                        {profile?.semesterLabel || t.notSpecified}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2.5 text-[11px] text-[#4A608A]">{t.readOnlyHint}</p>
                </div>
              ) : (
                /* Editable mode */
                <div className="cl-enter mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="acad-univ" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                        {t.university}
                      </label>
                      <select
                        id="acad-univ"
                        value={universityId}
                        onChange={(e) => {
                          setUniversityId(Number(e.target.value));
                          setCollegeId(null);
                          setCourseId(0);
                          setBranchId(null);
                          setAcademicYearId(0);
                          setSemesterId(0);
                          setAcademicResetHint(t.resetNotice);
                        }}
                        className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                      >
                        <option value={0}>Select University</option>
                        {(academicTree?.universities || []).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.shortName} — {u.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="acad-college" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                        {t.college}
                      </label>
                      <select
                        id="acad-college"
                        value={collegeId || 0}
                        disabled={!universityId}
                        onChange={(e) => setCollegeId(Number(e.target.value) || null)}
                        className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        <option value={0}>{t.notSpecified}</option>
                        {collegesForUniv.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="acad-course" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                        {t.course}
                      </label>
                      <select
                        id="acad-course"
                        value={courseId}
                        disabled={!universityId}
                        onChange={(e) => {
                          setCourseId(Number(e.target.value));
                          setBranchId(null);
                          setAcademicYearId(0);
                          setSemesterId(0);
                          setAcademicResetHint(t.resetNotice);
                        }}
                        className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        <option value={0}>Select Course</option>
                        {coursesForUniv.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.shortName} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedCourse?.hasBranches && (
                      <div>
                        <label htmlFor="acad-branch" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                          {t.branch}
                        </label>
                        <select
                          id="acad-branch"
                          value={branchId || 0}
                          onChange={(e) => setBranchId(Number(e.target.value) || null)}
                          className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                        >
                          <option value={0}>Select Branch</option>
                          {branchesForCourse.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.shortName} — {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="acad-year" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                        {t.academicYear}
                      </label>
                      <select
                        id="acad-year"
                        value={academicYearId}
                        disabled={!courseId}
                        onChange={(e) => {
                          setAcademicYearId(Number(e.target.value));
                          setSemesterId(0);
                          setAcademicResetHint(t.resetNotice);
                        }}
                        className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        <option value={0}>Select Year</option>
                        {yearsForCourse.map((y) => (
                          <option key={y.id} value={y.id}>
                            {y.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="acad-sem" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                        {t.semester}
                      </label>
                      <select
                        id="acad-sem"
                        value={semesterId}
                        disabled={!selectedYear}
                        onChange={(e) => setSemesterId(Number(e.target.value))}
                        className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        <option value={0}>Select Semester</option>
                        {semsForYear.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      {selectedYear && (
                        <p className="mt-1 text-[11px] text-[#4A608A]">
                          {selectedYear.label} includes Semester{' '}
                          {selectedYear.yearNumber * 2 - 1} & Semester{' '}
                          {selectedYear.yearNumber * 2} only.
                        </p>
                      )}
                    </div>
                  </div>

                  {academicResetHint && (
                    <div className="rounded-xl bg-[#EAF2FF] px-3.5 py-2 text-xs font-medium text-[#1454E8]">
                      {academicResetHint}
                    </div>
                  )}

                  {academicError && (
                    <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                      {academicError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#102A66]/8 pt-4">
                    <button
                      type="button"
                      disabled={savingAcademic}
                      onClick={resetAcademicDraft}
                      className="inline-flex h-10 items-center rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={savingAcademic}
                      onClick={() => void handleSaveAcademic()}
                      className="campus-btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-bold text-white cursor-pointer disabled:opacity-70"
                    >
                      {savingAcademic ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>{t.saveAcademic}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Notification Preferences Card */}
            <section
              id="notifications"
              className="campus-card profile-card-pad scroll-mt-32 sm:scroll-mt-20 rounded-2xl p-3.5 sm:p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-[#102A66] sm:text-[15px]">
                      {t.notificationsTitle}
                    </h3>
                    <p className="text-[11px] text-[#4A608A]">{t.notificationsSubtitle}</p>
                  </div>
                </div>
                <Link
                  to="/notifications"
                  className="text-[11px] font-semibold text-[#1454E8] hover:underline whitespace-nowrap"
                >
                  View History
                </Link>
              </div>

              {/* Device Push Status & Sound Preview */}
              <div className="mt-3 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {browserPerm === 'granted' && activeDeviceCount > 0 ? (
                      <BellRing className="h-4 w-4 shrink-0 text-[#1D7A41]" />
                    ) : browserPerm === 'denied' ? (
                      <BellOff className="h-4 w-4 shrink-0 text-[#D97706]" />
                    ) : (
                      <Bell className="h-4 w-4 shrink-0 text-[#1454E8]" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#102A66]">
                        {browserPerm === 'granted' && activeDeviceCount > 0
                          ? `Push Alerts Active (${activeDeviceCount} device${activeDeviceCount === 1 ? '' : 's'})`
                          : browserPerm === 'denied'
                            ? 'Browser Push Blocked'
                            : browserPerm === 'unsupported'
                              ? 'Browser Push Not Supported'
                              : 'Browser Push Alerts'}
                      </p>
                      <p className="text-[11px] text-[#4A608A]">
                        {browserPerm === 'denied'
                          ? 'Allow notifications in your browser site settings to receive background alerts.'
                          : browserPerm === 'granted' && activeDeviceCount === 0
                            ? 'Permission granted. Click Enable Push to register this device for background alerts.'
                            : 'Receive instant alerts even when Campus Life is closed.'}
                      </p>
                    </div>
                  </div>

                  {browserPerm !== 'unsupported' && (
                    <button
                      type="button"
                      disabled={pushBusy || browserPerm === 'denied'}
                      onClick={() => void handleToggleDevicePush()}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        browserPerm === 'granted' && activeDeviceCount > 0
                          ? 'border border-[#1D7A41]/25 bg-[#E9F9EE] text-[#1D7A41] hover:bg-[#D6F5DF]'
                          : 'bg-[#1454E8] text-white hover:bg-[#0E3EB5]'
                      }`}
                    >
                      {pushBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : browserPerm === 'granted' && activeDeviceCount > 0 ? (
                        <span>Disable Push</span>
                      ) : (
                        <span>Enable Push</span>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#DCE5F5] pt-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#102A66]">
                    {prefs.notificationSound !== false ? (
                      <Volume2 className="h-3.5 w-3.5 text-[#1454E8]" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-[#64748B]" />
                    )}
                    <span>{t.notifItems.notificationSound.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        primeNotificationAudio();
                        const ok = playNotificationSound({ force: true, enabled: true });
                        if (!ok) {
                          showToast('Unmute your device to preview the notification chime.', 'info');
                        }
                      }}
                      className="rounded-full border border-[#DCE5F5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
                    >
                      Test Sound
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.notificationSound !== false}
                      aria-label={t.notifItems.notificationSound.title}
                      onClick={() =>
                        setPrefs((prev) => ({
                          ...prev,
                          notificationSound: !(prev.notificationSound !== false),
                        }))
                      }
                      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition cursor-pointer ${
                        prefs.notificationSound !== false ? 'bg-[#1454E8]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          prefs.notificationSound !== false ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-2 divide-y divide-[#102A66]/8">
                {notificationRows.map(({ key, icon }) => {
                  const copy = t.notifItems[key];
                  return (
                    <ProfileToggle
                      key={key}
                      id={`notif-${key}`}
                      checked={prefs[key] !== false}
                      onChange={(next) => setPrefs((prev) => ({ ...prev, [key]: next }))}
                      title={copy.title}
                      description={copy.desc}
                      icon={icon}
                    />
                  );
                })}
              </div>

              {prefsError && (
                <div className="mt-3 rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {prefsError}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#102A66]/8 pt-3">
                <span className="text-[11px] text-[#4A608A]">
                  {prefsDirty ? t.unsavedBanner : 'Preferences synced with your account.'}
                </span>
                <button
                  type="button"
                  disabled={!prefsDirty || savingPrefs}
                  onClick={() => void handleSaveNotifications()}
                  className="campus-btn-primary inline-flex h-8.5 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingPrefs ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>{t.saveNotifications}</span>
                </button>
              </div>
            </section>
          </div>

          {/* Admin Access (strictly authorized only) + Account & Settings */}
          <div className="min-w-0 space-y-3 sm:space-y-3.5">
            {/* Admin verification feedback & Admin Panel card (hidden completely from regular students) */}
            {roleLoading && !isAdmin && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#DCE5F5] bg-white px-3.5 py-2.5 text-xs font-medium text-[#4A608A]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1454E8]" />
                <span>Verifying account permissions...</span>
              </div>
            )}

            {roleError && !roleLoading && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#F59E0B]/30 bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-medium text-[#92400E]">
                <span>{roleError}</span>
                <button
                  type="button"
                  onClick={() => void refreshRole()}
                  className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-white px-3 py-1 font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {isAdmin && (
              <section className="campus-card profile-card-pad flex flex-col gap-3 rounded-2xl border border-[#1454E8]/20 bg-gradient-to-br from-[#EAF2FF] to-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1454E8] text-white shadow-sm">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-[#102A66] sm:text-[15px]">
                      {t.adminTitle}
                    </h3>
                    <p className="text-[11px] leading-snug text-[#4A608A]">{t.adminDesc}</p>
                  </div>
                </div>
                <Link
                  to="/admin"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1454E8] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0E3EB5] whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t.openAdmin}</span>
                </Link>
              </section>
            )}

            {/* Account & Settings Card */}
            <section className="campus-card profile-card-pad rounded-2xl p-3.5 sm:p-4">
              <div>
                <h3 className="font-heading text-sm font-bold text-[#102A66] sm:text-[15px]">
                  {t.settingsTitle}
                </h3>
                <p className="text-[11px] text-[#4A608A]">{t.settingsSubtitle}</p>
              </div>

              <div className="mt-2 divide-y divide-[#102A66]/8">
                {[
                  {
                    key: 'password' as const,
                    icon: KeyRound,
                    title: t.changePassword,
                    desc:
                      profile?.authProvider === 'google'
                        ? 'Managed by Google Sign-In'
                        : t.changePasswordDesc,
                  },
                  {
                    key: 'appearance' as const,
                    icon: Palette,
                    title: t.appearance,
                    desc: APPEARANCE_LABELS[displayPrefs.appearance],
                  },
                  {
                    key: 'language' as const,
                    icon: Globe,
                    title: t.language,
                    desc: LANGUAGE_LABELS[displayPrefs.language],
                  },
                  {
                    key: 'privacy' as const,
                    icon: Shield,
                    title: t.privacySecurity,
                    desc: t.privacySecurityDesc,
                  },
                  {
                    key: 'help' as const,
                    icon: HelpCircle,
                    title: t.helpSupport,
                    desc: t.helpSupportDesc,
                  },
                  {
                    key: 'about' as const,
                    icon: Info,
                    title: t.about,
                    desc: t.aboutDesc,
                  },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveModal(item.key)}
                    className="group flex min-h-[48px] w-full items-center gap-2.5 py-2 text-left transition hover:opacity-90 cursor-pointer"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#1454E8] transition group-hover:bg-[#1454E8] group-hover:text-white">
                      <item.icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold leading-tight text-[#102A66]">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-[#4A608A]">
                        {item.desc}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#1454E8]" />
                  </button>
                ))}

                {/* Delete Account Danger Row */}
                <button
                  type="button"
                  onClick={() => setActiveModal('delete')}
                  className="group flex min-h-[48px] w-full items-center gap-2.5 pt-2.5 text-left transition cursor-pointer"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626] transition group-hover:bg-[#DC2626] group-hover:text-white">
                    <Trash2 className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-tight text-[#DC2626]">
                      {t.deleteAccount}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[#7F1D1D]/80">
                      {t.deleteAccountDesc}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#FCA5A5] transition group-hover:translate-x-0.5 group-hover:text-[#DC2626]" />
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Interactive Settings Modals */}
      <EditProfileModal
        open={activeModal === 'editProfile'}
        onClose={() => setActiveModal(null)}
        fullName={profile?.fullName || ''}
        gender={profile?.gender ?? null}
        academicSession={profile?.academicSession || '2025-26'}
        hasCustomAvatar={Boolean(profile?.avatarUrl)}
        uploadingAvatar={uploadingAvatar}
        onPickAvatar={() => avatarInputRef.current?.click()}
        onRemoveAvatar={() => void handleRemoveAvatar()}
        onSave={handleSaveIdentity}
      />

      <ChangePasswordModal
        open={activeModal === 'password'}
        onClose={() => setActiveModal(null)}
        hasPassword={Boolean(profile?.hasPassword)}
        authProvider={profile?.authProvider || 'email'}
        onSuccess={(msg) => showToast(msg)}
      />

      <AppearanceModal
        open={activeModal === 'appearance'}
        onClose={() => setActiveModal(null)}
        prefs={displayPrefs}
        onChange={updateDisplayPrefs}
      />

      <LanguageModal
        open={activeModal === 'language'}
        onClose={() => setActiveModal(null)}
        language={displayPrefs.language}
        onSelect={(language) => {
          updateDisplayPrefs({ ...displayPrefs, language });
          showToast(`Language updated to ${LANGUAGE_LABELS[language]}.`, 'info');
        }}
      />

      {profile && (
        <PrivacySecurityModal
          open={activeModal === 'privacy'}
          onClose={() => setActiveModal(null)}
          profile={profile}
          onVerifyEmail={handleVerifyEmail}
          verifyingEmail={verifyingEmail}
          onOpenPassword={() => setActiveModal('password')}
          onLogout={handleLogoutClick}
        />
      )}

      {profile && (
        <HelpSupportModal
          open={activeModal === 'help'}
          onClose={() => setActiveModal(null)}
          profileId={profile.id}
          onSubmitted={(msg) => showToast(msg)}
        />
      )}

      <AboutModal open={activeModal === 'about'} onClose={() => setActiveModal(null)} />

      <DeleteAccountModal
        open={activeModal === 'delete'}
        onClose={() => setActiveModal(null)}
        deleting={deleting}
        onConfirm={handleDeleteAccount}
      />
    </CampusShell>
  );
};
