import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Heart,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MailCheck,
  Monitor,
  Palette,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { CAMPUS_LOGO_URL } from '../ui/BrandLogo.tsx';
import { TeamShowcase } from '../team/TeamShowcase.tsx';
import { ProfileToggle } from './ProfileToggle.tsx';
import { apiRequest } from '../../lib/api.ts';
import { GENDER_OPTIONS, type StudentGender, type UserProfile } from '../../lib/types.ts';
import {
  LANGUAGE_LABELS,
  getRoleDisplayMeta,
  type AppLanguage,
  type AppearanceMode,
  type DisplayPreferences,
} from '../../lib/profile-preferences.ts';

interface ModalShellProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="safe-pt safe-pb fixed inset-0 z-50 flex items-end justify-center bg-[#102A66]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`cl-enter max-h-[90dvh] w-full ${maxWidthClass} overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#102A66]/8 bg-white/95 px-5 py-4 backdrop-blur-sm sm:px-6">
          <div className="min-w-0">
            <h2
              id="profile-modal-title"
              className="font-heading text-lg font-bold leading-tight text-[#102A66]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs leading-relaxed text-[#4A608A]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCE5F5] text-[#4A608A] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Edit Profile Identity Modal
// ─────────────────────────────────────────────────────────────────────────────

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  fullName: string;
  gender?: string | null;
  academicSession: string;
  hasCustomAvatar: boolean;
  uploadingAvatar: boolean;
  onPickAvatar: () => void;
  onRemoveAvatar: () => void;
  onSave: (data: {
    fullName: string;
    gender: StudentGender | null;
    academicSession: string;
  }) => Promise<void>;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  onClose,
  fullName: initialName,
  gender: initialGender,
  academicSession: initialSession,
  hasCustomAvatar,
  uploadingAvatar,
  onPickAvatar,
  onRemoveAvatar,
  onSave,
}) => {
  const [name, setName] = useState(initialName);
  const [gender, setGender] = useState<string>(initialGender || '');
  const [session, setSession] = useState(initialSession);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialName);
      setGender(initialGender || '');
      setSession(initialSession);
      setError('');
    }
  }, [open, initialName, initialGender, initialSession]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        fullName: cleaned,
        gender: gender ? (gender as StudentGender) : null,
        academicSession: session.trim() || '2025-26',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Edit Profile"
      subtitle="Update your display name, academic session, or profile picture."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-[#F8FAFF] p-3.5">
          <button
            type="button"
            disabled={uploadingAvatar}
            onClick={onPickAvatar}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-[#1454E8] px-4 text-xs font-semibold text-white transition hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
          >
            {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
          </button>
          {hasCustomAvatar && (
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={onRemoveAvatar}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#C93B2B] transition hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-60"
            >
              Remove Photo
            </button>
          )}
          <span className="text-[11px] text-[#4A608A]">PNG, JPG, or WebP up to 3 MB.</span>
        </div>

        <div>
          <label htmlFor="edit-full-name" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
            Full Name
          </label>
          <input
            id="edit-full-name"
            type="text"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="edit-gender" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
            Gender <span className="font-normal text-[#64748B]">(optional)</span>
          </label>
          <select
            id="edit-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
          >
            <option value="">Not specified</option>
            {GENDER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="edit-academic-session" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
            Academic Session
          </label>
          <input
            id="edit-academic-session"
            type="text"
            maxLength={30}
            placeholder="e.g. 2025-26"
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="campus-btn-primary inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-xs font-bold text-white cursor-pointer disabled:opacity-70"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Save Profile</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Change Password Modal
// ─────────────────────────────────────────────────────────────────────────────

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  hasPassword: boolean;
  authProvider: string;
  onSuccess: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open,
  onClose,
  hasPassword,
  authProvider,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setError('');
    }
  }, [open]);

  const strengthScore =
    (newPassword.length >= 8 ? 1 : 0) +
    (/[A-Z]/.test(newPassword) ? 1 : 0) +
    (/[0-9]/.test(newPassword) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(newPassword) ? 1 : 0);

  const strengthLabel =
    newPassword.length === 0
      ? ''
      : strengthScore <= 1
        ? 'Weak'
        : strengthScore === 2
          ? 'Fair'
          : strengthScore === 3
            ? 'Good'
            : 'Strong';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onSuccess(res.message || 'Password updated successfully.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Change Password"
      subtitle="Keep your Campus Life account secure with a strong password."
    >
      {!hasPassword || authProvider === 'google' ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl bg-[#EAF2FF] p-4 text-xs leading-relaxed text-[#102A66]">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#1454E8]" />
            <div>
              <div className="font-bold">Signed in with Google</div>
              <p className="mt-1 text-[#4A608A]">
                Your Campus Life account uses Google Sign-In. Password changes and two-step
                verification are managed directly in your Google Account security settings.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="campus-btn-primary inline-flex h-10 items-center justify-center rounded-full px-5 text-xs font-bold text-white cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="curr-pass" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
              Current Password
            </label>
            <div className="relative">
              <input
                id="curr-pass"
                type={showCurrent ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white pl-3.5 pr-11 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
              />
              <button
                type="button"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="new-pass" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
              New Password
            </label>
            <div className="relative">
              <input
                id="new-pass"
                type={showNew ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white pl-3.5 pr-11 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
              />
              <button
                type="button"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {strengthLabel && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex flex-1 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        strengthScore >= step
                          ? strengthScore <= 1
                            ? 'bg-[#DC2626]'
                            : strengthScore === 2
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#52C878]'
                          : 'bg-[#E2E8F0]'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-semibold text-[#4A608A]">{strengthLabel}</span>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="confirm-pass" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
              Confirm New Password
            </label>
            <input
              id="confirm-pass"
              type={showNew ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-sm text-[#102A66] focus:border-[#1454E8] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="campus-btn-primary inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-xs font-bold text-white cursor-pointer disabled:opacity-70"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Update Password</span>
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Appearance Modal
// ─────────────────────────────────────────────────────────────────────────────

interface AppearanceModalProps {
  open: boolean;
  onClose: () => void;
  prefs: DisplayPreferences;
  onChange: (next: DisplayPreferences) => void;
}

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  open,
  onClose,
  prefs,
  onChange,
}) => {
  const options: {
    key: AppearanceMode;
    title: string;
    desc: string;
    icon: React.ReactNode;
    swatch: string;
  }[] = [
    {
      key: 'light',
      title: 'Campus Light',
      desc: 'Crisp blue and white educational theme (default).',
      icon: <Sun className="h-4.5 w-4.5" />,
      swatch: 'bg-[#F8FAFF] border-[#DCE5F5]',
    },
    {
      key: 'reading',
      title: 'Calm Reading',
      desc: 'Softer cool tint for longer study sessions.',
      icon: <Palette className="h-4.5 w-4.5" />,
      swatch: 'bg-[#EDF2F9] border-[#C5D4EC]',
    },
    {
      key: 'system',
      title: 'System Default',
      desc: 'Adapts gently to your device display setting.',
      icon: <Monitor className="h-4.5 w-4.5" />,
      swatch: 'bg-gradient-to-br from-[#F8FAFF] to-[#E6EEF9] border-[#CFDDF2]',
    },
  ];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Appearance"
      subtitle="Personalize surface comfort, spacing, and motion on this device."
    >
      <div className="space-y-4">
        <div className="space-y-2">
          {options.map((opt) => {
            const active = prefs.appearance === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChange({ ...prefs, appearance: opt.key })}
                className={`flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#1454E8] bg-[#EAF2FF]/65'
                    : 'border-[#DCE5F5] bg-white hover:bg-[#F8FAFF]'
                }`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${opt.swatch} text-[#1454E8]`}>
                  {opt.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#102A66]">{opt.title}</span>
                  <span className="block text-xs text-[#4A608A]">{opt.desc}</span>
                </span>
                {active && (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1454E8] text-white">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-[#102A66]/8 border-t border-[#102A66]/8 pt-2">
          <ProfileToggle
            id="toggle-compact-density"
            checked={prefs.compactMode}
            onChange={(compactMode) => onChange({ ...prefs, compactMode })}
            title="Compact card spacing"
            description="Shows more details at once with tighter padding on profile cards."
          />
          <ProfileToggle
            id="toggle-reduce-motion"
            checked={prefs.reduceMotion}
            onChange={(reduceMotion) => onChange({ ...prefs, reduceMotion })}
            title="Reduce animations"
            description="Minimizes transitions and subtle motion across the interface."
          />
        </div>
      </div>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Language Modal
// ─────────────────────────────────────────────────────────────────────────────

interface LanguageModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  onSelect: (lang: AppLanguage) => void;
}

export const LanguageModal: React.FC<LanguageModalProps> = ({
  open,
  onClose,
  language,
  onSelect,
}) => {
  const langs: { key: AppLanguage; label: string; desc: string }[] = [
    { key: 'en', label: LANGUAGE_LABELS.en, desc: 'Standard interface labels and descriptions.' },
    { key: 'hi', label: LANGUAGE_LABELS.hi, desc: 'प्रोफ़ाइल और सेटिंग्स हिन्दी में देखें।' },
    { key: 'hinglish', label: LANGUAGE_LABELS.hinglish, desc: 'Easy Hindi-English student labels.' },
  ];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Language"
      subtitle="Choose your preferred language for your Profile & Settings view."
    >
      <div className="space-y-2">
        {langs.map((item) => {
          const active = language === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelect(item.key);
                onClose();
              }}
              className={`flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                active
                  ? 'border-[#1454E8] bg-[#EAF2FF]/65'
                  : 'border-[#DCE5F5] bg-white hover:bg-[#F8FAFF]'
              }`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
                <Globe className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#102A66]">{item.label}</span>
                <span className="block text-xs text-[#4A608A]">{item.desc}</span>
              </span>
              {active && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1454E8] text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Privacy & Security Modal
// ─────────────────────────────────────────────────────────────────────────────

interface PrivacySecurityModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onVerifyEmail: () => Promise<void>;
  verifyingEmail: boolean;
  onOpenPassword: () => void;
  onLogout: () => Promise<void>;
}

export const PrivacySecurityModal: React.FC<PrivacySecurityModalProps> = ({
  open,
  onClose,
  profile,
  onVerifyEmail,
  verifyingEmail,
  onOpenPassword,
  onLogout,
}) => {
  const roleMeta = getRoleDisplayMeta(profile.role);
  const memberSince = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Privacy and Security"
      subtitle="Review your sign-in method, verification state, and data protection."
    >
      <div className="space-y-4">
        <dl className="divide-y divide-[#102A66]/8 rounded-2xl bg-[#F8FAFF] px-4 text-xs">
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="font-medium text-[#4A608A]">Sign-in Method</dt>
            <dd className="font-semibold text-[#102A66]">
              {profile.authProvider === 'google' ? 'Google Sign-In' : 'Email & Password'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="font-medium text-[#4A608A]">Email Status</dt>
            <dd className="flex items-center gap-1.5 font-semibold">
              {profile.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-[#1D7A41]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  disabled={verifyingEmail}
                  onClick={() => void onVerifyEmail()}
                  className="inline-flex items-center gap-1 font-semibold text-[#1454E8] underline cursor-pointer disabled:opacity-60"
                >
                  <MailCheck className="h-3.5 w-3.5" />
                  {verifyingEmail ? 'Preparing...' : 'Verify now'}
                </button>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="font-medium text-[#4A608A]">Account Role</dt>
            <dd className="font-semibold text-[#102A66]">{roleMeta.label}</dd>
          </div>
          {memberSince && (
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="font-medium text-[#4A608A]">Member Since</dt>
              <dd className="font-semibold text-[#102A66] tabular-nums">{memberSince}</dd>
            </div>
          )}
        </dl>

        <div className="space-y-2 rounded-2xl border border-[#DCE5F5] bg-white p-4 text-xs leading-relaxed text-[#4A608A]">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-[#102A66]">
            <Lock className="h-4 w-4 text-[#1454E8]" />
            <span>How Campus Life protects your data</span>
          </div>
          <p>
            Academic content is filtered on the server strictly for your selected university,
            course, branch, year, and semester. Sensitive student and admin data are never cached
            by the offline service worker.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPassword();
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Password Settings</span>
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DC2626]/30 bg-white px-4 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Help & Support Modal
// ─────────────────────────────────────────────────────────────────────────────

const FAQS = [
  {
    q: 'Why do I only see subjects for one semester?',
    a: 'Campus Life filters subjects, notes, PYQs, and exams directly from your saved academic profile so you never see unrelated semesters or branches. Change your semester in Academic Information anytime.',
  },
  {
    q: 'How are academic years and semesters paired?',
    a: '1st Year includes Semesters 1 & 2, 2nd Year includes Semesters 3 & 4, 3rd Year includes Semesters 5 & 6, and 4th Year includes Semesters 7 & 8.',
  },
  {
    q: 'Where can I find the combined yearly syllabus PDF?',
    a: 'Open Study Materials and choose Year-wise Syllabus inside the Academic Syllabus card to preview or download the published combined PDF for your academic year.',
  },
  {
    q: 'Why are my saved changes not showing immediately?',
    a: 'After updating your academic profile and clicking Save Academic Details, Campus Life automatically refreshes your dashboard, subjects, notes, and search results.',
  },
];

interface HelpSupportModalProps {
  open: boolean;
  onClose: () => void;
  profileId: number;
  onSubmitted: (msg: string) => void;
}

export const HelpSupportModal: React.FC<HelpSupportModalProps> = ({
  open,
  onClose,
  profileId,
  onSubmitted,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('Please enter a short subject (at least 3 characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          itemType: 'support',
          itemId: profileId,
          reason: reason.trim(),
          details: details.trim(),
        }),
      });
      setReason('');
      setDetails('');
      onSubmitted('Support request sent to Campus Life admins.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send support request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Help and Support"
      subtitle="Quick answers to common questions or send a message to the campus team."
    >
      <div className="space-y-5">
        <div className="divide-y divide-[#102A66]/8 rounded-2xl border border-[#DCE5F5] bg-white">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-[#102A66] hover:bg-[#F8FAFF] cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#1454E8]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#4A608A]" />
                  )}
                </button>
                {isOpen && (
                  <p className="px-4 pb-3 text-xs leading-relaxed text-[#4A608A]">{faq.a}</p>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 border-t border-[#102A66]/8 pt-4">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-[#102A66]">
            <HelpCircle className="h-4 w-4 text-[#1454E8]" />
            <span>Send a Support Request</span>
          </div>
          <input
            type="text"
            required
            maxLength={160}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Topic (e.g. Missing syllabus PDF, branch issue)"
            className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
          />
          <textarea
            rows={3}
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Describe what you need help with (optional)"
            className="w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 py-2.5 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
          />
          {error && (
            <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="campus-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-xs font-bold text-white cursor-pointer disabled:opacity-70"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>Submit Request</span>
            </button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// About Campus Life Modal
// ─────────────────────────────────────────────────────────────────────────────

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ open, onClose }) => {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="About Campus Life"
      subtitle="All-in-one academic preparation platform."
      maxWidthClass="max-w-2xl"
    >
      <div className="max-h-[72vh] space-y-5 overflow-y-auto pr-1">
        <div className="flex items-center gap-3.5 rounded-2xl bg-[#F8FAFF] p-4">
          <img
            src={CAMPUS_LOGO_URL}
            alt="Campus Life"
            className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-sm"
          />
          <div className="min-w-0">
            <div className="font-display text-lg font-bold text-[#102A66]">Campus Life</div>
            <div className="text-xs font-semibold text-[#1454E8]">Study • Connect • Explore</div>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#4A608A]">
          Campus Life organizes subjects, unit notes, previous-year question papers, important
          questions, exam schedules, and combined yearly syllabi strictly according to your
          selected university, course, branch, year, and semester.
        </p>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          {[
            { to: '/syllabus', label: 'Syllabus', icon: GraduationCap },
            { to: '/materials', label: 'Notes & Materials', icon: BookOpen },
            { to: '/exams', label: 'Examinations', icon: Info },
            { to: '/exams?tab=pyqs', label: 'PYQ Archive', icon: ShieldCheck },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={onClose}
              className="flex items-center gap-2 rounded-xl border border-[#DCE5F5] bg-white px-3 py-2.5 font-semibold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
            >
              <item.icon className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" />
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </div>

        {/* Permanent Our Team & Contributors Section */}
        <div className="space-y-3 border-t border-[#DCE5F5] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 font-heading text-sm font-bold text-[#102A66]">
                <Heart className="h-4 w-4 fill-[#FFC83D] text-[#FFC83D]" />
                <span>Our Team &amp; Contributors</span>
              </h4>
              <p className="text-[11px] text-[#4A608A]">Built together. Inspired by students.</p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/welcome"
                onClick={onClose}
                className="text-[11px] font-semibold text-[#4A608A] transition hover:text-[#1454E8]"
              >
                Replay Intro
              </Link>
              <Link
                to="/team"
                onClick={onClose}
                className="rounded-xl bg-[#EAF2FF] px-3 py-1.5 text-[11px] font-semibold text-[#1454E8] transition hover:bg-[#DCE8FF]"
              >
                Full Team View
              </Link>
            </div>
          </div>

          {open && <TeamShowcase variant="compact" />}
        </div>

        <p className="text-center text-[11px] font-medium text-[#5C739C]">
          Made with <span aria-label="love">❤️</span> by the Campus Life Team
        </p>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white px-5 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Delete Account Confirmation Modal
// ─────────────────────────────────────────────────────────────────────────────

interface DeleteAccountModalProps {
  open: boolean;
  onClose: () => void;
  deleting: boolean;
  onConfirm: () => Promise<void>;
}

export const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({
  open,
  onClose,
  deleting,
  onConfirm,
}) => {
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (open) setConfirmText('');
  }, [open]);

  const matched = confirmText.trim().toUpperCase() === 'DELETE';

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Delete Account"
      subtitle="This action permanently deletes your profile and cannot be undone."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-[#DC2626]/20 bg-[#FEF2F2] p-3.5 text-xs leading-relaxed text-[#7F1D1D]">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#DC2626]" />
          <span>
            Your Campus Life account, saved materials, bookmarked questions, view history, and
            notification preferences will be permanently erased.
          </span>
        </div>

        <div>
          <label htmlFor="confirm-delete-word" className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
            Type <span className="font-mono font-bold text-[#DC2626]">DELETE</span> to confirm
          </label>
          <input
            id="confirm-delete-word"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-3.5 font-mono text-sm text-[#102A66] focus:border-[#DC2626] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!matched || deleting}
            onClick={() => void onConfirm()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#DC2626] px-5 text-xs font-bold text-white transition hover:bg-[#B91C1C] cursor-pointer disabled:opacity-50"
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>Permanently Delete</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
