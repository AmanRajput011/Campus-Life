import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutGrid,
  Library,
  Megaphone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { PushPermissionPrompt } from '../components/notifications/PushPermissionPrompt.tsx';
import { MascotImage } from '../components/ui/MascotImage.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { getWelcomeAvatar } from '../lib/assets.ts';
import {
  formatSemesterOptionLabel,
  getProfileScopeKey,
} from '../lib/types.ts';

interface DashboardAnnouncement {
  id: number;
  title: string;
  body: string;
  category: string;
  isPinned: boolean;
  isRead?: boolean;
  createdAt: string;
}

interface DashboardUpcomingExam {
  id: number;
  examDate: string | null;
  examTime: string | null;
  subjectName: string;
  subjectCode: string;
  examTypeName: string;
}

interface DashboardRecentlyViewed {
  id: number;
  itemType: string;
  viewedAt: string;
  materialId: number | null;
  materialTitle: string | null;
  pyqId: number | null;
  pyqTitle: string | null;
  subjectName?: string | null;
  subjectCode?: string | null;
}

interface DashboardData {
  stats: {
    materials: number;
    questions: number;
    twoMarkCount?: number;
    sevenMarkCount?: number;
    pyqs: number;
    putPdfCount?: number;
    externalPdfCount?: number;
    saved: number;
    unreadNotifications: number;
  };
  announcements: DashboardAnnouncement[];
  upcomingExams: DashboardUpcomingExam[];
  recentlyViewed: DashboardRecentlyViewed[];
}

function formatDegreeBranchLine(profile: {
  courseShortName?: string | null;
  courseName?: string | null;
  branchShortName?: string | null;
  branchName?: string | null;
  yearLabel?: string | null;
  yearNumber?: number | null;
  semesterLabel?: string | null;
  firstYearGroup?: string | null;
  semesterAssignedGroup?: string | null;
} | null): string {
  if (!profile) return '';
  const semesterDisplay = profile.semesterLabel
    ? formatSemesterOptionLabel({
        label: profile.semesterLabel,
        assignedGroup: profile.semesterAssignedGroup ?? profile.firstYearGroup,
      })
    : null;
  const parts = [
    profile.courseShortName || profile.courseName,
    profile.branchShortName || profile.branchName,
    profile.yearLabel,
    semesterDisplay,
  ].filter((v): v is string => Boolean(v && v.trim()));
  return parts.join(' · ');
}

function getAnnouncementCategoryLabel(category?: string | null): string {
  switch (category) {
    case 'exam_schedule':
      return 'Examinations';
    case 'event_activity':
      return 'College Events';
    case 'admission_alert':
    case 'college_update':
    case 'college_announcement':
      return 'University Notices';
    case 'academic_notice':
    case 'new_material':
    case 'syllabus_update':
    case 'assignment':
    case 'placement':
    case 'scholarship':
      return 'Academic Updates';
    case 'app_update':
      return 'App Updates';
    default:
      return 'General Announcements';
  }
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function computeUpcomingCountdown(examDateStr: string): { label: string; daysAway: number } | null {
  const match = examDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const examDate = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(examDateStr);
  if (Number.isNaN(examDate.getTime())) return null;

  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const examMidnight = new Date(examDate.getFullYear(), examDate.getMonth(), examDate.getDate());
  const diffDays = Math.round((examMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return null;
  if (diffDays === 0) return { label: 'Today', daysAway: 0 };
  if (diffDays === 1) return { label: 'Tomorrow', daysAway: 1 };
  return { label: `In ${diffDays} days`, daysAway: diffDays };
}

export const DashboardPage: React.FC = () => {
  const { profile, isAdmin, showToast } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const profileScopeKey = getProfileScopeKey(profile);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accessDeniedBanner, setAccessDeniedBanner] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const state = location.state as { accessDenied?: boolean } | null;
    if (state?.accessDenied) {
      setAccessDeniedBanner(true);
      showToast('Access denied.', 'error');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate, showToast]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const res = await apiRequest<DashboardData>('/api/dashboard');
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profileScopeKey]);

  const firstName = profile?.fullName?.trim().split(/\s+/)[0] || 'Student';
  const academicLine = formatDegreeBranchLine(profile);
  const welcomeAvatar = getWelcomeAvatar(profile?.gender);

  // Pick strictly the nearest upcoming verified exam (today or future only)
  const nearestExam = useMemo(() => {
    if (!data?.upcomingExams || data.upcomingExams.length === 0) return null;
    const candidates = data.upcomingExams
      .map((exam) => {
        if (!exam.examDate) return null;
        const countdown = computeUpcomingCountdown(exam.examDate);
        if (!countdown) return null;
        return { exam, countdown };
      })
      .filter((item): item is { exam: DashboardUpcomingExam; countdown: { label: string; daysAway: number } } =>
        Boolean(item),
      )
      .sort((a, b) => a.countdown.daysAway - b.countdown.daysAway);
    return candidates[0] || null;
  }, [data?.upcomingExams]);

  const latestAnnouncements = useMemo(
    () => (data?.announcements || []).slice(0, 3),
    [data?.announcements],
  );

  const recentStudyItems = useMemo(
    () => (data?.recentlyViewed || []).slice(0, 3),
    [data?.recentlyViewed],
  );

  const hasSideCards = Boolean(nearestExam) || recentStudyItems.length > 0;

  const examHubCount = data?.stats.putPdfCount ?? 0;

  const shortcutCards: Array<{
    key: string;
    label: string;
    subtitle: string;
    to?: string;
    onClick?: () => void;
    icon: React.ComponentType<{ className?: string }>;
    cardBg: string;
    iconBg: string;
    accentText: string;
  }> = [
    {
      key: 'materials',
      to: '/materials',
      label: 'Notes & Materials',
      subtitle: loading
        ? 'Loading...'
        : data?.stats.materials
          ? `${data.stats.materials} available`
          : 'Notes & PDFs',
      icon: BookOpen,
      cardBg: 'from-[#F2F7FF] to-[#FFFFFF]',
      iconBg: 'from-[#1D63F0] to-[#1040B8]',
      accentText: 'text-[#1454E8]',
    },
    {
      key: 'exams',
      to: '/exams?tab=put',
      label: 'Exam Hub',
      subtitle: loading
        ? 'Loading...'
        : examHubCount > 0
          ? `${examHubCount} papers`
          : 'PUT, PYQ & Questions',
      icon: CalendarCheck,
      cardBg: 'from-[#FFF9EC] to-[#FFFFFF]',
      iconBg: 'from-[#F5A623] to-[#C8760A]',
      accentText: 'text-[#B46909]',
    },
    {
      key: 'questions',
      to: '/exams?tab=questions',
      label: 'Important Questions',
      subtitle: loading
        ? 'Loading...'
        : data?.stats.questions
          ? `${data.stats.questions} questions`
          : '2 & 7 Marks',
      icon: HelpCircle,
      cardBg: 'from-[#FFF4ED] to-[#FFFFFF]',
      iconBg: 'from-[#F97316] to-[#C2410C]',
      accentText: 'text-[#C2410C]',
    },
    {
      key: 'pyqs',
      to: '/exams?tab=pyqs',
      label: 'Previous Year Papers',
      subtitle: loading
        ? 'Loading...'
        : data?.stats.pyqs
          ? `${data.stats.pyqs} papers`
          : 'Year-wise PDFs',
      icon: FileText,
      cardBg: 'from-[#EFFBF4] to-[#FFFFFF]',
      iconBg: 'from-[#22A96B] to-[#15754A]',
      accentText: 'text-[#15754A]',
    },
    {
      key: 'events',
      to: '/notifications?filter=college_events',
      label: 'College Events',
      subtitle: 'Campus activities',
      icon: Calendar,
      cardBg: 'from-[#F3F2FF] to-[#FFFFFF]',
      iconBg: 'from-[#5B67F1] to-[#3B42C4]',
      accentText: 'text-[#434CD1]',
    },
    {
      key: 'more',
      onClick: () => setMoreOpen(true),
      label: 'More Options',
      subtitle: 'Syllabus, saved & more',
      icon: LayoutGrid,
      cardBg: 'from-[#F4F7FC] to-[#FFFFFF]',
      iconBg: 'from-[#1E3A8A] to-[#102A66]',
      accentText: 'text-[#102A66]',
    },
  ];

  const moreLinks = [
    {
      to: '/syllabus',
      label: 'Syllabus',
      desc: 'Course & semester curriculum',
      icon: GraduationCap,
      tint: 'bg-[#EAF2FF] text-[#1454E8]',
    },
    {
      to: '/subjects',
      label: 'Subjects',
      desc: 'Browse semester units & topics',
      icon: Library,
      tint: 'bg-[#E9F9EE] text-[#15754A]',
    },
    {
      to: '/saved',
      label: 'Saved Library',
      desc: `${data?.stats.saved ?? 0} bookmarked resources`,
      icon: Bookmark,
      tint: 'bg-[#FFF5DC] text-[#B46909]',
    },
    {
      to: '/profile',
      label: 'Profile & Settings',
      desc: 'Account, notifications & preferences',
      icon: User,
      tint: 'bg-[#F3F2FF] text-[#434CD1]',
    },
  ];

  return (
    <CampusShell>
      {/* 1. Personalized Royal-Blue & Navy Welcome Banner */}
      <section className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#1454E8] via-[#1242B8] to-[#0B1E4D] px-4 py-4 text-white shadow-[0_16px_36px_-16px_rgba(16,42,102,0.55)] sm:px-6 sm:py-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-56 rounded-full bg-[#3B76F6]/20 blur-2xl"
        />

        <div className="relative flex items-center justify-between gap-3 sm:gap-5">
          <div className="min-w-0 flex-1">
            {academicLine && (
              <p className="truncate text-[11px] font-semibold tracking-wide text-[#FFD76B] sm:text-xs">
                {academicLine}
              </p>
            )}
            <h1 className="mt-1 font-display text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl lg:text-[28px] [text-wrap:balance]">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-white/85 sm:text-sm">
              Stay consistent, focus on your key units, and keep moving forward.
            </p>
          </div>

          <MascotImage
            src={welcomeAvatar.src}
            fallbackSrc={welcomeAvatar.fallbackSrc}
            alt={welcomeAvatar.alt}
            className="h-20 w-20 shrink-0 rounded-2xl border-2 border-white/30 bg-white/10 object-cover shadow-lg sm:h-24 sm:w-24 lg:h-26 lg:w-26"
          />
        </div>
      </section>

      {accessDeniedBanner && (
        <div
          role="alert"
          className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#DC2626]/20 bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]"
        >
          <span className="min-w-0 flex-1">
            Access denied. Administrator permissions are required to view that section.
          </span>
          <button
            type="button"
            onClick={() => setAccessDeniedBanner(false)}
            className="shrink-0 font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mt-3.5 rounded-[16px] border border-[#DC2626]/20 bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B] sm:text-sm">
          {error}
        </div>
      )}

      <div className="mt-3.5 empty:hidden">
        <PushPermissionPrompt compact />
      </div>

      {/* 2. Quick Access Dashboard — 6 Compact Colorful Shortcut Cards */}
      <section className="mt-4 sm:mt-5" aria-label="Quick access shortcuts">
        <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-heading text-sm font-bold text-[#102A66] sm:text-base">
            Quick Access
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5">
          {shortcutCards.map((card) => {
            const Icon = card.icon;
            const inner = (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-br text-white shadow-sm sm:h-11 sm:w-11 ${card.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 opacity-45 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-90 ${card.accentText}`}
                  />
                </div>
                <div className="mt-3 min-w-0">
                  <div className="truncate font-heading text-[13px] font-bold leading-snug text-[#102A66] sm:text-sm">
                    {card.label}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium text-[#5A6E94] tabular-nums sm:text-xs">
                    {card.subtitle}
                  </div>
                </div>
              </>
            );

            const className = `group flex flex-col justify-between rounded-[18px] border border-[#102A66]/7 bg-gradient-to-br ${card.cardBg} p-3.5 text-left shadow-[0_6px_20px_-10px_rgba(16,42,102,0.14)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1454E8]/25 hover:shadow-[0_12px_26px_-12px_rgba(20,84,232,0.22)] active:scale-[0.98] sm:p-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40`;

            if (card.onClick) {
              return (
                <button key={card.key} type="button" onClick={card.onClick} className={className}>
                  {inner}
                </button>
              );
            }
            return (
              <Link key={card.key} to={card.to!} className={className}>
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Main Content Grid: Latest Announcements + Conditional Continue Studying / Upcoming Exam */}
      <div
        className={`mt-4 grid grid-cols-1 gap-4 sm:mt-5 ${
          hasSideCards ? 'lg:grid-cols-12 lg:items-start' : ''
        }`}
      >
        {/* Latest Announcements (max 3 real DB items) */}
        <section
          className={`rounded-[18px] border border-[#102A66]/7 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(16,42,102,0.12)] sm:p-5 ${
            hasSideCards ? 'lg:col-span-7' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
                <Megaphone className="h-4 w-4" />
              </div>
              <h2 className="truncate font-heading text-sm font-bold text-[#102A66] sm:text-base">
                Latest Announcements
              </h2>
            </div>
            <Link
              to="/notifications"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1454E8] transition hover:underline whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-3.5">
            {loading ? (
              <div className="space-y-3" aria-label="Loading announcements">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2 border-b border-[#102A66]/6 pb-3 last:border-0 last:pb-0">
                    <div className="h-3 w-28 animate-pulse rounded bg-[#EAF2FF]" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-[#E6ECF8]" />
                    <div className="h-3 w-full animate-pulse rounded bg-[#F0F4FB]" />
                  </div>
                ))}
              </div>
            ) : latestAnnouncements.length > 0 ? (
              <div className="divide-y divide-[#102A66]/7">
                {latestAnnouncements.map((ann) => {
                  const categoryLabel = getAnnouncementCategoryLabel(ann.category);
                  const isUnread = ann.isRead === false;
                  return (
                    <Link
                      key={ann.id}
                      to={`/announcements/${ann.id}`}
                      className="group block py-3 transition first:pt-1 last:pb-1 hover:opacity-90"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5A6E94]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-semibold text-[#1454E8]">
                            {categoryLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 tabular-nums">
                            {formatShortDate(ann.createdAt)}
                          </span>
                        </div>
                        {isUnread && (
                          <span
                            aria-label="Unread announcement"
                            className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-[#1454E8]"
                          >
                            <span className="h-2 w-2 rounded-full bg-[#1454E8]" aria-hidden="true" />
                            <span>New</span>
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-heading text-sm font-bold leading-snug text-[#102A66] group-hover:text-[#1454E8]">
                        {ann.title}
                      </h3>
                      {ann.body && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A608A]">
                          {ann.body}
                        </p>
                      )}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F8FAFF] px-4 py-6 text-center">
                <p className="font-heading text-sm font-semibold text-[#102A66]">
                  No announcements yet
                </p>
                <p className="mt-1 text-xs text-[#5A6E94]">
                  Official notices, exam updates, and college events will appear here when posted.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Right Side Column — Only rendered when real data exists */}
        {hasSideCards && (
          <div className="space-y-4 lg:col-span-5">
            {/* Nearest Verified Upcoming Examination (hidden when none scheduled) */}
            {nearestExam && (
              <section className="overflow-hidden rounded-[18px] border border-[#1454E8]/15 bg-gradient-to-br from-[#F3F8FF] via-white to-[#FFFFFF] p-4 shadow-[0_8px_24px_-12px_rgba(20,84,232,0.16)] sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1454E8] text-white">
                      <CalendarCheck className="h-4 w-4" />
                    </div>
                    <h2 className="font-heading text-sm font-bold text-[#102A66]">
                      Upcoming Examination
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-[#1454E8] tabular-nums whitespace-nowrap">
                    {nearestExam.countdown.label}
                  </span>
                </div>

                <div className="mt-3.5">
                  <div className="text-xs font-semibold text-[#4A608A]">
                    {nearestExam.exam.examTypeName}
                  </div>
                  <div className="mt-0.5 font-heading text-base font-bold text-[#102A66]">
                    {nearestExam.exam.subjectName}
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#5A6E94] tabular-nums">
                    {nearestExam.exam.subjectCode ? `${nearestExam.exam.subjectCode} · ` : ''}
                    {formatShortDate(nearestExam.exam.examDate)}
                    {nearestExam.exam.examTime ? ` · ${nearestExam.exam.examTime}` : ''}
                  </div>
                </div>

                <Link
                  to="/exams"
                  className="mt-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#1454E8] hover:underline"
                >
                  <span>Open Exam Hub</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </section>
            )}

            {/* Continue Studying (hidden when no recent activity) */}
            {recentStudyItems.length > 0 && (
              <section className="rounded-[18px] border border-[#102A66]/7 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(16,42,102,0.12)] sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
                      <Clock className="h-4 w-4" />
                    </div>
                    <h2 className="truncate font-heading text-sm font-bold text-[#102A66]">
                      Continue Studying
                    </h2>
                  </div>
                  <Link
                    to="/saved"
                    className="shrink-0 text-xs font-semibold text-[#1454E8] hover:underline whitespace-nowrap"
                  >
                    Saved
                  </Link>
                </div>

                <div className="mt-3 divide-y divide-[#102A66]/7">
                  {recentStudyItems.map((item) => {
                    const isMaterial = Boolean(item.materialId);
                    const title = item.materialTitle || item.pyqTitle || 'Study Resource';
                    const metaParts = [
                      item.subjectCode || item.subjectName,
                      isMaterial ? 'Notes' : 'Paper',
                      formatShortDate(item.viewedAt),
                    ].filter(Boolean);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.materialId) {
                            navigate(`/materials?open=${item.materialId}`);
                          } else if (item.pyqTitle) {
                            navigate(`/pyqs?q=${encodeURIComponent(item.pyqTitle)}`);
                          }
                        }}
                        className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition first:pt-1 last:pb-1 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[#102A66] group-hover:text-[#1454E8]">
                            {title}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#5A6E94] tabular-nums">
                            {metaParts.join(' · ')}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#5A6E94] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#1454E8]" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* More Options Bottom Sheet (Mobile) / Modal (Desktop) */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More options"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1E4D]/45 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="safe-pb w-full max-w-md rounded-t-[24px] bg-white p-5 shadow-2xl sm:rounded-[22px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE5F5] sm:hidden" />
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#102A66]/8">
              <div>
                <h3 className="font-heading text-base font-bold text-[#102A66]">More Options</h3>
                <p className="text-xs text-[#5A6E94]">Additional academic tools and account shortcuts</p>
              </div>
              <button
                type="button"
                aria-label="Close more options"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE5F5] text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#102A66] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-1.5">
              {moreLinks.map(({ to, label, desc, icon: Icon, tint }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-[#F3F7FF]"
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-heading text-sm font-bold text-[#102A66]">{label}</div>
                    <div className="truncate text-xs text-[#5A6E94]">{desc}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5A6E94]" />
                </Link>
              ))}

              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMoreOpen(false)}
                  className="mt-2 flex items-center gap-3 rounded-2xl bg-[#1454E8] p-3 text-white transition hover:bg-[#0E3EB5]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-heading text-sm font-bold">Open Admin Panel</div>
                    <div className="text-xs text-white/80">Manage resources, exams, notices & versions</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/80" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </CampusShell>
  );
};
