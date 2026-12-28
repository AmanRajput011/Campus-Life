import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Crown,
  GraduationCap,
  Heart,
  Loader2,
  Pencil,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { CAMPUS_LOGO_URL } from '../components/ui/BrandLogo.tsx';
import { TeamShowcase } from '../components/team/TeamShowcase.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import { markLaunchIntroShown } from '../lib/onboarding-intro.ts';
import { useSeoMetadata } from '../lib/seo.ts';
import type { TeamMemberItem } from '../lib/types.ts';

interface SplashScreenProps {
  message?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  message = 'Preparing your campus...',
}) => {
  return (
    <div className="safe-pt safe-pb relative flex h-dvh max-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#1454E8] via-[#113B9E] to-[#0B1E4E] px-6 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#3B76F6]/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-8 h-72 w-72 rounded-full bg-[#FFC83D]/18 blur-3xl"
      />

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <Star
          className="cl-twinkle absolute left-[12%] top-[18%] h-4 w-4 fill-[#FFC83D] text-[#FFC83D]"
          style={{ animationDelay: '0ms' }}
        />
        <Star
          className="cl-twinkle absolute right-[16%] top-[22%] h-5 w-5 fill-[#FFC83D] text-[#FFC83D]"
          style={{ animationDelay: '650ms' }}
        />
        <Star
          className="cl-twinkle absolute bottom-[22%] left-[18%] h-3.5 w-3.5 fill-[#FFC83D] text-[#FFC83D]"
          style={{ animationDelay: '1100ms' }}
        />
        <Sparkles
          className="cl-twinkle absolute bottom-[24%] right-[14%] h-5 w-5 text-[#FFC83D]/90"
          style={{ animationDelay: '400ms' }}
        />

        <div className="cl-float absolute left-[8%] top-[36%] hidden h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur-sm sm:flex">
          <BookOpen className="h-5 w-5 text-white/90" />
        </div>
        <div className="cl-float-alt absolute right-[9%] top-[42%] hidden h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur-sm sm:flex">
          <GraduationCap className="h-6 w-6 text-[#FFC83D]" />
        </div>
        <div className="cl-float absolute bottom-[16%] left-[28%] hidden h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 backdrop-blur-sm md:flex">
          <Pencil className="h-4.5 w-4.5 text-white/85" />
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="cl-logo-pop relative flex h-24 w-24 items-center justify-center rounded-[28px] bg-white p-2 shadow-[0_24px_60px_-14px_rgba(7,18,52,0.55)] ring-4 ring-white/20 sm:h-28 sm:w-28 sm:rounded-[32px]">
          <img
            src={CAMPUS_LOGO_URL}
            alt="Campus Life logo"
            className="h-full w-full rounded-[22px] object-cover"
          />
        </div>

        <h1 className="cl-enter mt-6 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Campus Life
        </h1>
        <p
          className="cl-enter mt-2 font-heading text-sm font-semibold tracking-[0.14em] text-[#FFC83D] uppercase sm:text-base"
          style={{ animationDelay: '120ms' }}
        >
          Study • Connect • Explore
        </p>

        <div className="mt-8 h-1.5 w-44 overflow-hidden rounded-full bg-white/20">
          <div className="cl-shimmer-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[#FFC83D] via-white to-[#FFC83D]" />
        </div>
        <p className="mt-3 text-xs font-medium text-white/75">{message}</p>
      </div>
    </div>
  );
};

const AVATAR_GRADIENTS = [
  'from-[#1454E8] to-[#102A66]',
  'from-[#256BF8] to-[#0E3EB5]',
  'from-[#1E40AF] to-[#3B82F6]',
  'from-[#0F347A] to-[#1D4ED8]',
] as const;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const CompactAvatar: React.FC<{
  member: TeamMemberItem;
  sizeClass?: string;
  ringClass?: string;
  textClass?: string;
}> = ({
  member,
  sizeClass = 'h-[clamp(32px,5dvh,44px)] w-[clamp(32px,5dvh,44px)]',
  ringClass = 'ring-2 ring-white',
  textClass = 'text-[clamp(11px,1.5dvh,14px)]',
}) => {
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const retryTimerRef = React.useRef<number | null>(null);
  const rawUrl = member.avatarUrl?.trim() || '';

  useEffect(() => {
    setFailed(false);
    setRetryCount(0);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [rawUrl]);

  const handleImgError = () => {
    if (retryCount < 1 && rawUrl) {
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = window.setTimeout(() => {
        setRetryCount((c) => c + 1);
      }, 1000);
      return;
    }
    setFailed(true);
  };

  if (rawUrl && !failed) {
    const resolvedSrc =
      retryCount > 0 ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}retry=${retryCount}` : rawUrl;
    return (
      <img
        src={resolvedSrc}
        alt={member.name}
        referrerPolicy="no-referrer"
        onError={handleImgError}
        className={`${sizeClass} ${ringClass} shrink-0 rounded-full object-cover object-top shadow-sm`}
      />
    );
  }

  const grad = AVATAR_GRADIENTS[Math.abs(member.id) % AVATAR_GRADIENTS.length];
  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${ringClass} ${textClass} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${grad} font-display font-bold text-white shadow-sm`}
    >
      {getInitials(member.name)}
    </div>
  );
};

interface AllContributorsModalProps {
  open: boolean;
  onClose: () => void;
}

const AllContributorsModal: React.FC<AllContributorsModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Our Team and Contributors"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E4E]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="cl-enter flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#DCE5F5] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EDF2FA] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#102A66]">
              Our Team &amp; Contributors
            </h2>
            <p className="text-xs text-[#4A608A]">Built together. Inspired by students.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contributors popup"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE5F5] bg-white text-[#4A608A] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <TeamShowcase variant="compact" />
        </div>
      </div>
    </div>
  );
};

export interface WelcomePageProps {
  onComplete?: (targetPath: string) => void;
}

export const WelcomePage: React.FC<WelcomePageProps> = ({ onComplete }) => {
  useSeoMetadata({
    title: 'Campus Life – Academic Notes, Syllabus & PYQs',
    description:
      'Campus Life is a student-focused academic platform providing syllabus, subjects, unit-wise notes, study materials, important questions, previous-year question papers, and academic updates. Founded & developed by Aman Rajput.',
    canonicalPath: '/',
    robots: 'index, follow',
  });
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, loading: authLoading } = useAuth();
  const fromSplash = Boolean((location.state as { fromSplash?: boolean } | null)?.fromSplash);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pendingContinue, setPendingContinue] = useState(false);

  const [showSplash, setShowSplash] = useState(() => {
    if (fromSplash) return false;
    try {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 1500);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  useEffect(() => {
    let active = true;
    setTeamLoading(true);
    fetch('/api/team', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return { members: [] as TeamMemberItem[] };
        return (await res.json()) as { members?: TeamMemberItem[] };
      })
      .then((data) => {
        if (!active) return;
        setMembers(Array.isArray(data.members) ? data.members : []);
      })
      .catch(() => {
        if (!active) return;
        setMembers([]);
      })
      .finally(() => {
        if (active) setTeamLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const finishIntroWithAuthCheck = React.useCallback(() => {
    const targetPath = profile
      ? profile.onboardingCompleted
        ? '/dashboard'
        : '/onboarding'
      : '/login';
    markLaunchIntroShown();
    if (onComplete) {
      onComplete(targetPath);
    }
    navigate(targetPath, { replace: true });
  }, [navigate, onComplete, profile]);

  useEffect(() => {
    if (!pendingContinue || authLoading) return;
    setPendingContinue(false);
    finishIntroWithAuthCheck();
  }, [pendingContinue, authLoading, finishIntroWithAuthCheck]);

  const handleContinue = () => {
    if (authLoading) {
      setPendingContinue(true);
      return;
    }
    finishIntroWithAuthCheck();
  };

  if (showSplash) {
    return <SplashScreen />;
  }

  const hasOverflowMembers = members.length > 3;
  const visibleMembers = hasOverflowMembers ? members.slice(0, 2) : members.slice(0, 3);
  const hiddenMembers = hasOverflowMembers ? members.slice(2) : [];

  return (
    <div className="safe-pt safe-pb safe-px relative flex min-h-dvh w-full flex-col overflow-x-clip bg-gradient-to-b from-[#F4F8FF] via-[#FFFFFF] to-[#EEF4FF] text-[#102A66] lg:h-dvh lg:max-h-dvh lg:overflow-hidden">
      {/* Subtle decorative ambient blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#1454E8]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-10 h-60 w-60 rounded-full bg-[#FFC83D]/14 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-between gap-3 px-4 py-3 sm:px-6 lg:h-full lg:gap-0 lg:py-[clamp(6px,1.2dvh,14px)] lg:px-8">
        {/* 1. TOP BRANDING (~12% height on desktop) */}
        <header className="cl-enter flex min-h-[44px] w-full shrink-0 items-center justify-between gap-3 lg:basis-[12%]">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={CAMPUS_LOGO_URL}
              alt="Campus Life logo"
              className="h-[clamp(30px,4.8dvh,42px)] w-[clamp(30px,4.8dvh,42px)] shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-[#1454E8]/10"
            />
            <div className="min-w-0 leading-none">
              <div className="truncate font-display text-[clamp(15px,2.3dvh,20px)] font-bold text-[#102A66]">
                Campus Life
              </div>
              <div className="mt-0.5 truncate text-[clamp(9px,1.25dvh,11px)] font-semibold tracking-[0.08em] text-[#1454E8] uppercase">
                Study • Connect • Explore
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={pendingContinue}
            onClick={handleContinue}
            className="inline-flex h-[clamp(34px,4.6dvh,40px)] shrink-0 items-center justify-center rounded-full px-3.5 text-[clamp(12px,1.7dvh,14px)] font-semibold text-[#4A608A] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer disabled:opacity-60"
          >
            Skip
          </button>
        </header>

        {/* Middle Showcase: Stacked on mobile/tablet, harmonious 2-col 40% on desktop */}
        <div className="flex w-full flex-col gap-2 lg:grid lg:basis-[40%] lg:min-h-0 lg:shrink lg:grid-cols-12 lg:items-center lg:gap-10">
          {/* 2. HERO ILLUSTRATION */}
          <div
            className="cl-enter flex min-h-0 w-full items-center justify-center py-1 lg:order-2 lg:col-span-6 lg:h-full lg:py-[0.6dvh]"
            style={{ animationDelay: '70ms' }}
          >
            <div className="relative flex h-full max-h-[25dvh] w-auto max-w-full items-center justify-center overflow-hidden rounded-[22px] border border-[#DCE5F5]/80 bg-gradient-to-br from-[#F4F8FF] to-[#E3EEFF] shadow-[0_14px_34px_-14px_rgba(16,42,102,0.22)] lg:aspect-[16/9] lg:h-auto lg:max-h-full lg:w-full lg:rounded-[28px]">
              {!heroImgFailed ? (
                <img
                  src={CAMPUS_ASSETS.welcomeHoodieRobot3d}
                  alt="Smiling college student wearing a royal blue hoodie beside a friendly AI robot wearing a graduation cap with floating books and golden stars"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-auto max-w-full object-contain lg:w-full lg:object-cover"
                />
              ) : (
                <div className="flex aspect-[16/9] h-full items-center justify-center bg-gradient-to-br from-[#1454E8] to-[#102A66] px-6 text-white">
                  <GraduationCap className="h-12 w-12 text-[#FFC83D]" />
                </div>
              )}
            </div>
          </div>

          {/* 3. WELCOME MESSAGE */}
          <section
            className="cl-enter flex min-h-0 w-full flex-col items-center justify-center text-center lg:order-1 lg:col-span-6 lg:items-start lg:text-left"
            style={{ animationDelay: '130ms' }}
          >
            <p className="font-heading text-[clamp(11px,1.55dvh,15px)] font-bold tracking-wide text-[#1454E8] uppercase">
              Welcome to Campus Life
            </p>
            <h1
              className="mt-[0.3dvh] font-display text-[clamp(1.25rem,3.4dvh,2.75rem)] font-bold leading-[1.08] tracking-tight text-[#102A66]"
              style={{ textWrap: 'balance' }}
            >
              Hey, Future Achiever! <span aria-hidden="true">👋</span>
            </h1>
            <p className="mt-[0.5dvh] max-w-md text-[clamp(11.5px,1.75dvh,16px)] leading-snug text-[#4A608A]">
              Your college journey just got smarter and simpler.
            </p>
          </section>
        </div>

        {/* 4. MEET THE TEAM (~25% height on desktop) */}
        <section
          className="cl-enter flex min-h-0 w-full flex-col items-center justify-center py-1 lg:basis-[25%] lg:py-[0.6dvh]"
          style={{ animationDelay: '190ms' }}
        >
          <div className="mb-[0.8dvh] text-center">
            <h2 className="font-display text-[clamp(14px,2.1dvh,20px)] font-bold leading-tight text-[#102A66]">
              Meet the Team
            </h2>
            <p className="text-[clamp(10.5px,1.45dvh,13px)] font-medium text-[#5C739C]">
              Built together. Inspired by students.
            </p>
          </div>

          {teamLoading ? (
            <div className="grid w-full max-w-md grid-cols-3 gap-2 sm:max-w-2xl sm:gap-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-[clamp(74px,12dvh,104px)] animate-pulse rounded-2xl bg-[#EAF2FF]/80"
                />
              ))}
            </div>
          ) : members.length === 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex items-center gap-2.5 rounded-2xl border border-[#DCE5F5] bg-white px-4 py-2.5 text-xs font-semibold text-[#102A66] shadow-xs transition hover:border-[#1454E8] cursor-pointer"
            >
              <Users className="h-4 w-4 text-[#1454E8]" />
              <span>View Campus Life Team</span>
            </button>
          ) : members.length === 1 ? (
            /* Single featured Founder card — crisp, balanced, zero awkward empty slots */
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="group flex w-full max-w-sm items-center gap-3.5 rounded-2xl border border-[#1454E8]/20 bg-white px-4 py-[clamp(8px,1.5dvh,14px)] text-left shadow-[0_10px_26px_-12px_rgba(20,84,232,0.22)] transition hover:border-[#1454E8]/40 cursor-pointer sm:max-w-md"
            >
              <CompactAvatar
                member={members[0]}
                sizeClass="h-[clamp(44px,6.6dvh,58px)] w-[clamp(44px,6.6dvh,58px)]"
                ringClass="ring-2 ring-[#FFC83D]"
                textClass="text-[clamp(14px,2.1dvh,18px)]"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                {members[0].memberGroup === 'founder' && (
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#FFC83D]/70 bg-[#FFF8E1] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#9A6700]">
                      <Crown className="h-2.5 w-2.5 shrink-0 fill-[#FFC83D] text-[#C28600]" />
                      Founder
                    </span>
                  </div>
                )}
                <div className="truncate font-display text-[clamp(14px,2.1dvh,18px)] font-bold leading-snug text-[#102A66]">
                  {members[0].name}
                </div>
                <div className="truncate text-[clamp(10px,1.35dvh,12px)] font-semibold text-[#1454E8]">
                  {members[0].role}
                </div>
                <div className="truncate text-[clamp(10.5px,1.45dvh,12.5px)] text-[#4A608A]">
                  {members[0].contribution}
                </div>
              </div>
            </button>
          ) : (
            /* 2, 3, or 2 + "+ More" compact cards */
            <div
              className={`grid w-full max-w-md gap-2 sm:max-w-2xl sm:gap-3 lg:max-w-3xl ${
                members.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {visibleMembers.map((member) => {
                const isFounder = member.memberGroup === 'founder';
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setMoreOpen(true)}
                    className={`flex min-w-0 flex-col items-center justify-center rounded-2xl border px-2 py-[clamp(6px,1.3dvh,12px)] text-center transition cursor-pointer ${
                      isFounder
                        ? 'border-[#1454E8]/20 bg-gradient-to-b from-[#F5F9FF] to-white shadow-[0_10px_22px_-12px_rgba(20,84,232,0.28)] hover:border-[#1454E8]/45'
                        : 'border-[#DCE5F5] bg-white shadow-[0_8px_18px_-12px_rgba(16,42,102,0.16)] hover:border-[#1454E8]/35'
                    }`}
                  >
                    <CompactAvatar
                      member={member}
                      ringClass={isFounder ? 'ring-2 ring-[#FFC83D]' : 'ring-2 ring-[#EAF2FF]'}
                    />
                    {isFounder && (
                      <span className="mt-[0.4dvh] inline-flex items-center gap-0.5 rounded-md border border-[#FFC83D]/70 bg-[#FFF8E1] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#9A6700]">
                        <Crown className="h-2.5 w-2.5 shrink-0 fill-[#FFC83D] text-[#C28600]" />
                        Founder
                      </span>
                    )}
                    <div className="mt-[0.4dvh] w-full truncate font-heading text-[clamp(10.5px,1.5dvh,13.5px)] font-bold leading-tight text-[#102A66]">
                      {member.name}
                    </div>
                    <div className="mt-0.5 line-clamp-2 w-full text-[clamp(9.5px,1.25dvh,11.5px)] leading-tight text-[#4A608A]">
                      {member.role}
                    </div>
                  </button>
                );
              })}

              {hasOverflowMembers && (
                <button
                  type="button"
                  onClick={() => setMoreOpen(true)}
                  aria-label={`View ${hiddenMembers.length} more contributors`}
                  className="flex min-w-0 flex-col items-center justify-center rounded-2xl border border-[#FFC83D]/60 bg-gradient-to-b from-[#FFFDF4] to-white px-2 py-[clamp(6px,1.3dvh,12px)] text-center shadow-[0_8px_18px_-12px_rgba(16,42,102,0.14)] transition hover:border-[#FFC83D] cursor-pointer"
                >
                  <div className="flex h-[clamp(32px,5dvh,44px)] items-center justify-center -space-x-2">
                    {hiddenMembers.slice(0, 2).map((m) => (
                      <CompactAvatar
                        key={m.id}
                        member={m}
                        sizeClass="h-[clamp(26px,3.9dvh,34px)] w-[clamp(26px,3.9dvh,34px)]"
                        ringClass="ring-2 ring-white"
                        textClass="text-[10px]"
                      />
                    ))}
                  </div>
                  <div className="mt-[0.5dvh] font-heading text-[clamp(11px,1.55dvh,13.5px)] font-bold text-[#1454E8]">
                    + {hiddenMembers.length} More
                  </div>
                  <div className="mt-0.5 text-[clamp(9.5px,1.25dvh,11.5px)] leading-tight text-[#4A608A]">
                    View all team
                  </div>
                </button>
              )}
            </div>
          )}
        </section>

        {/* 5. PRIMARY ACTION (~12% height on desktop) */}
        <div
          className="cl-enter mt-1 flex min-h-[50px] w-full shrink-0 items-center justify-center lg:mt-0 lg:basis-[12%]"
          style={{ animationDelay: '240ms' }}
        >
          <button
            type="button"
            disabled={pendingContinue}
            onClick={handleContinue}
            className="group campus-btn-primary inline-flex h-[clamp(46px,6.8dvh,56px)] w-full max-w-sm items-center justify-center gap-2 rounded-2xl px-8 font-heading text-[clamp(15px,2.1dvh,17px)] font-bold text-white cursor-pointer disabled:opacity-80"
          >
            {pendingContinue ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Checking session...</span>
              </>
            ) : (
              <>
                <span>Let&apos;s Get Started</span>
                <ArrowRight className="cl-cta-arrow h-5 w-5" />
              </>
            )}
          </button>
        </div>

        {/* 6. FOOTER (Compact centered flex-wrap on mobile, single horizontal row on tablet/desktop) */}
        <footer
          className="cl-enter mt-2 flex h-auto min-h-0 w-full shrink-0 flex-col items-center justify-center border-t border-[#DCE5F5]/90 pt-4 pb-3 text-center text-[12px] font-medium text-[#5C739C] md:flex-row md:items-center md:justify-between md:gap-4 md:pt-3 md:pb-2 md:text-left"
          style={{ animationDelay: '290ms' }}
        >
          <p className="m-0 inline-flex flex-wrap items-center justify-center gap-1.5 leading-snug text-[#5C739C] md:justify-start">
            <span>Made with</span>
            <Heart
              aria-label="love"
              className="inline h-3.5 w-3.5 shrink-0 fill-[#E11D48] text-[#E11D48] drop-shadow-[0_1px_2px_rgba(225,29,72,0.3)]"
            />
            <span>by the Campus Life Team</span>
          </p>

          <nav
            aria-label="Public site links"
            className="mx-auto mt-[18px] mb-0 flex h-auto min-h-0 w-full max-w-[320px] flex-wrap items-center justify-center gap-x-[28px] gap-y-[12px] px-3 sm:max-w-none md:mx-0 md:mt-0 md:w-auto md:justify-end md:gap-x-1 md:gap-y-0 md:px-0"
          >
            <Link
              to="/about"
              className="m-0 inline-flex items-center justify-center whitespace-nowrap rounded-full px-[10px] py-[8px] text-xs leading-[1.2] font-semibold text-[#4A608A] transition duration-150 hover:bg-[#EAF2FF] hover:text-[#1454E8] active:scale-[0.97] active:bg-[#DCE8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-1"
            >
              About
            </Link>
            <Link
              to="/features"
              className="m-0 inline-flex items-center justify-center whitespace-nowrap rounded-full px-[10px] py-[8px] text-xs leading-[1.2] font-semibold text-[#4A608A] transition duration-150 hover:bg-[#EAF2FF] hover:text-[#1454E8] active:scale-[0.97] active:bg-[#DCE8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-1"
            >
              Features
            </Link>
            <Link
              to="/founder"
              className="m-0 inline-flex items-center justify-center whitespace-nowrap rounded-full px-[10px] py-[8px] text-xs leading-[1.2] font-semibold text-[#4A608A] transition duration-150 hover:bg-[#EAF2FF] hover:text-[#1454E8] active:scale-[0.97] active:bg-[#DCE8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-1"
            >
              Founder
            </Link>
            <Link
              to="/team"
              className="m-0 inline-flex items-center justify-center whitespace-nowrap rounded-full px-[10px] py-[8px] text-xs leading-[1.2] font-semibold text-[#4A608A] transition duration-150 hover:bg-[#EAF2FF] hover:text-[#1454E8] active:scale-[0.97] active:bg-[#DCE8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-1"
            >
              Team
            </Link>
            <Link
              to="/contact"
              className="m-0 inline-flex items-center justify-center whitespace-nowrap rounded-full px-[10px] py-[8px] text-xs leading-[1.2] font-semibold text-[#4A608A] transition duration-150 hover:bg-[#EAF2FF] hover:text-[#1454E8] active:scale-[0.97] active:bg-[#DCE8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-1"
            >
              Contact
            </Link>
          </nav>
        </footer>
      </div>

      {/* Popup Modal for + More / Full Team & Contributors */}
      <AllContributorsModal open={moreOpen} onClose={() => setMoreOpen(false)} />
    </div>
  );
};
