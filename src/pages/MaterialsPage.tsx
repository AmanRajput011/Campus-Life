import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  BookOpen,
  Download,
  Eye,
  FileText,
  History,
  LayoutGrid,
  NotebookPen,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { StudySectionNav } from '../components/study/StudySectionNav.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  filterApprovedExamTypes,
  formatAcademicProfileLine,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  MATERIAL_TYPE_LABELS,
  type PyqItem,
  type StudyMaterialItem,
  type SubjectItem,
} from '../lib/types.ts';

type MaterialTabKey = 'all' | 'unit_notes' | 'pdf' | 'revision' | 'pyqs';

interface CategoryCardConfig {
  key: MaterialTabKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CATEGORY_CARDS: CategoryCardConfig[] = [
  {
    key: 'all',
    label: 'All Materials',
    subtitle: 'Browse everything',
    icon: LayoutGrid,
  },
  {
    key: 'unit_notes',
    label: 'Unit-wise Notes',
    subtitle: 'Chapter summaries',
    icon: BookOpen,
  },
  {
    key: 'pdf',
    label: 'PDFs',
    subtitle: 'Handouts & slides',
    icon: FileText,
  },
  {
    key: 'revision',
    label: 'Revision Notes',
    subtitle: 'Quick exam recap',
    icon: NotebookPen,
  },
  {
    key: 'pyqs',
    label: 'Previous Year Questions',
    subtitle: 'Past exam papers',
    icon: History,
  },
];

function isSafeFileUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('/api/files/') || url.startsWith('https://') || url.startsWith('http://');
}

function getCategoryIcon(type: string) {
  if (type === 'revision') return NotebookPen;
  if (type === 'unit_notes') return BookOpen;
  return FileText;
}

const EmptyIllustration: React.FC = () => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className="mx-auto flex h-32 w-40 items-center justify-center rounded-2xl border border-[#DCE5F5] bg-[#EEF4FF] text-[#1955DC]"
        role="img"
        aria-label="Illustration of an open textbook and study notes"
      >
        <BookOpen className="h-12 w-12 opacity-80" />
      </div>
    );
  }

  return (
    <div className="mx-auto aspect-[4/3] w-44 overflow-hidden sm:w-52">
      <img
        src={CAMPUS_ASSETS.studyMaterialsEmpty}
        alt="Illustration of an open textbook, study notes, and pencil"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="h-full w-full object-contain mix-blend-multiply"
      />
    </div>
  );
};

export const MaterialsPage: React.FC = () => {
  const { profile, academicTree, academicVersion, showToast } = useAuth();
  const [params] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);
  const defaultSemesterId = profile?.semesterId ? String(profile.semesterId) : '';

  const initialTab = params.get('tab');
  const resolvedInitialTab: MaterialTabKey =
    initialTab === 'unit_notes' ||
    initialTab === 'pdf' ||
    initialTab === 'revision' ||
    initialTab === 'pyqs'
      ? initialTab
      : 'all';

  const paramSemesterId = params.get('semesterId') || '';
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [pyqs, setPyqs] = useState<PyqItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<MaterialTabKey>(resolvedInitialTab);
  const [q, setQ] = useState(params.get('q') || '');
  const [showOtherSemesters, setShowOtherSemesters] = useState(
    Boolean(paramSemesterId && paramSemesterId !== defaultSemesterId),
  );
  const [semesterId, setSemesterId] = useState<string>(paramSemesterId || defaultSemesterId);
  const [subjectId, setSubjectId] = useState(params.get('subjectId') || '');
  const [examTypeId, setExamTypeId] = useState(params.get('examTypeId') || '');
  const [sort, setSort] = useState('newest');
  const [activeDoc, setActiveDoc] = useState<StudyMaterialItem | null>(null);
  const [activePyq, setActivePyq] = useState<PyqItem | null>(null);

  const activeCategoryMeta = useMemo(
    () => CATEGORY_CARDS.find((card) => card.key === category) || CATEGORY_CARDS[0],
    [category],
  );

  const hasActiveFilters = Boolean(
    q.trim() ||
      subjectId ||
      examTypeId ||
      semesterId !== defaultSemesterId ||
      sort !== 'newest',
  );

  const hasSearchOrFilterCriteria = Boolean(
    q.trim() || subjectId || examTypeId || (semesterId && semesterId !== 'all'),
  );

  const handleResetFilters = () => {
    setQ('');
    setSubjectId('');
    setExamTypeId('');
    setSemesterId(defaultSemesterId);
    setShowOtherSemesters(false);
    setSort('newest');
  };

  const courseSemesters = useMemo(
    () =>
      (academicTree?.semesters || [])
        .filter((s) => !profile?.courseId || s.courseId === profile.courseId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [academicTree, profile?.courseId],
  );

  const universityExamTypes = useMemo(
    () =>
      filterApprovedExamTypes(
        (academicTree?.examinationTypes || []).filter(
          (et) => !profile?.universityId || et.universityId === profile.universityId,
        ),
      ),
    [academicTree, profile?.universityId],
  );

  // Sync defaults whenever student's academic profile or URL params change
  useEffect(() => {
    const nextDefault = profile?.semesterId ? String(profile.semesterId) : '';
    const requested = params.get('semesterId') || '';
    setSemesterId(requested || nextDefault);
    setShowOtherSemesters(Boolean(requested && requested !== nextDefault));
    setSubjectId(params.get('subjectId') || '');
    setExamTypeId(params.get('examTypeId') || '');
    setActiveDoc(null);
    setActivePyq(null);
  }, [profileScopeKey, academicVersion, params, profile?.semesterId]);

  // Load subjects matching the active semester filter
  useEffect(() => {
    if (!profileComplete) {
      setSubjects([]);
      return;
    }
    let active = true;
    const qs = new URLSearchParams();
    if (semesterId) qs.set('semesterId', semesterId);
    apiRequest<{ subjects: SubjectItem[] }>(`/api/subjects?${qs.toString()}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!active) return;
        setSubjects(res.subjects);
        if (subjectId && !res.subjects.some((s) => String(s.id) === subjectId)) {
          setSubjectId('');
        }
      })
      .catch(() => active && setSubjects([]));
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion, semesterId]);

  // Load study materials or PYQs depending on the active tab
  useEffect(() => {
    if (!profileComplete) {
      setMaterials([]);
      setPyqs([]);
      setLoading(false);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (q.trim()) qs.set('q', q.trim());
        if (semesterId) qs.set('semesterId', semesterId);
        if (subjectId) qs.set('subjectId', subjectId);
        if (examTypeId) qs.set('examTypeId', examTypeId);

        if (category === 'pyqs') {
          const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/pyqs?${qs.toString()}`, {
            cache: 'no-store',
          });
          if (active) setPyqs(res.pyqs || []);
        } else {
          if (category !== 'all') qs.set('type', category);
          qs.set('sort', sort);
          const res = await apiRequest<{ materials: StudyMaterialItem[] }>(
            `/api/materials?${qs.toString()}`,
            { cache: 'no-store' },
          );
          if (active) {
            setMaterials(res.materials || []);
            const openId = Number(params.get('open'));
            if (openId) {
              const match = (res.materials || []).find((m) => m.id === openId);
              if (match) setActiveDoc(match);
            }
          }
        }
      } catch {
        if (active) {
          if (category === 'pyqs') setPyqs([]);
          else setMaterials([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, category, semesterId, subjectId, examTypeId, sort, params, profileComplete, profileScopeKey, academicVersion]);

  const sortedPyqs = useMemo(() => {
    const copy = [...pyqs];
    if (sort === 'popular') {
      copy.sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0));
    } else if (sort === 'title') {
      copy.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      copy.sort(
        (a, b) =>
          b.examYear - a.examYear ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }
    return copy;
  }, [pyqs, sort]);

  const visibleCount = category === 'pyqs' ? sortedPyqs.length : materials.length;

  const handleOpenMaterial = async (item: StudyMaterialItem) => {
    setActiveDoc(item);
    try {
      const res = await apiRequest<{ material: StudyMaterialItem }>(`/api/materials/${item.id}`);
      if (res?.material) setActiveDoc(res.material);
    } catch {
      // keep preview item
    }
  };

  const handleOpenPyq = async (paper: PyqItem) => {
    setActivePyq(paper);
    try {
      await apiRequest(`/api/pyqs/${paper.id}/view`, { method: 'POST' });
    } catch {
      // non-blocking
    }
  };

  const handleDirectDownload = async (item: StudyMaterialItem) => {
    if (!isSafeFileUrl(item.fileUrl) || !item.fileUrl) {
      showToast('No downloadable PDF is attached to this item yet.', 'info');
      return;
    }
    try {
      await apiRequest(`/api/materials/${item.id}/download`, { method: 'POST' });
      setMaterials((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, downloadCount: m.downloadCount + 1 } : m)),
      );
    } catch {
      // non-blocking
    }
    const anchor = document.createElement('a');
    anchor.href = item.fileUrl;
    anchor.download = item.fileName || `${item.title}.pdf`;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const handlePyqDownload = async (paper: PyqItem) => {
    if (!isSafeFileUrl(paper.fileUrl) || !paper.fileUrl) {
      showToast('No downloadable PDF is attached to this paper yet.', 'info');
      return;
    }
    try {
      await apiRequest(`/api/pyqs/${paper.id}/view`, { method: 'POST' });
    } catch {
      // non-blocking
    }
    const anchor = document.createElement('a');
    anchor.href = paper.fileUrl;
    anchor.download = paper.fileName || `${paper.title}.pdf`;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const handleToggleSave = async (item: StudyMaterialItem) => {
    try {
      const res = await apiRequest<{ saved: boolean }>(`/api/saved/materials/${item.id}`, {
        method: 'POST',
      });
      setMaterials((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isSaved: res.saved } : m)),
      );
      if (activeDoc?.id === item.id) {
        setActiveDoc({ ...activeDoc, isSaved: res.saved });
      }
      showToast(res.saved ? 'Saved to your study library.' : 'Removed from saved materials.');
    } catch {
      showToast('Unable to update bookmark.', 'error');
    }
  };

  return (
    <CampusShell>
      {/* 1. Page Heading & Academic Info */}
      <header className="min-w-0">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-heading text-[22px] font-bold tracking-tight text-[#17366F] sm:text-[26px]">
              Notes &amp; Study Materials
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
              {academicLine
                ? academicLine
                : 'Select your university, course, year, and semester in Profile Settings.'}
            </p>
          </div>
          {!loading && visibleCount > 0 && (
            <p className="shrink-0 text-xs font-semibold text-[#5A709A] tabular-nums sm:text-sm">
              {visibleCount} {category === 'pyqs' ? (visibleCount === 1 ? 'paper' : 'papers') : visibleCount === 1 ? 'resource' : 'resources'}
            </p>
          )}
        </div>

        {/* 2. Compact Equal-Width Segmented Tabs */}
        <StudySectionNav active="materials" />
      </header>

      {/* 3. Incomplete Profile Guard vs Personalized Category Grid */}
      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <>
      <section aria-label="Resource categories" className="mt-5">
        <div
          role="tablist"
          aria-label="Study material categories"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
        >
          {CATEGORY_CARDS.map((card) => {
            const Icon = card.icon;
            const active = category === card.key;
            const isPyqCard = card.key === 'pyqs';

            return (
              <button
                key={card.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(card.key)}
                className={`group flex min-w-0 rounded-2xl border p-3 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1955DC]/40 sm:flex-col sm:items-start sm:gap-2.5 sm:p-3.5 ${
                  isPyqCard
                    ? 'col-span-2 flex-row items-center gap-3 sm:col-span-1'
                    : 'flex-col items-start gap-2'
                } ${
                  active
                    ? 'border-[#1955DC] bg-[#1955DC] text-white shadow-[0_10px_24px_-12px_rgba(25,85,220,0.6)]'
                    : 'border-[#DCE5F5] bg-white text-[#17366F] shadow-[0_6px_18px_-14px_rgba(23,54,111,0.18)] hover:border-[#B8CEF8] hover:bg-[#F8FBFF]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EEF4FF] text-[#1955DC] group-hover:bg-[#E1ECFF]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>

                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate font-heading text-[13px] font-bold leading-snug sm:text-sm ${
                      active ? 'text-white' : 'text-[#17366F]'
                    }`}
                  >
                    {card.label === 'Previous Year Questions' ? (
                      <>
                        <span className="hidden sm:inline">PYQs</span>
                        <span className="sm:hidden">Previous Year Questions</span>
                      </>
                    ) : (
                      card.label
                    )}
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-[11px] leading-tight sm:text-xs ${
                      active ? 'text-white/80' : 'text-[#5A709A]'
                    }`}
                  >
                    {card.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Organized Search & Academic Filters Section */}
      <section
        aria-label="Search and filter study materials"
        className="mt-4 rounded-2xl border border-[#DCE5F5] bg-white p-3.5 shadow-[0_8px_24px_-18px_rgba(23,54,111,0.2)] sm:p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#17366F]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#1955DC]" />
            <h2 className="text-xs font-bold uppercase tracking-[0.06em]">
              Search &amp; Filters
            </h2>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1955DC] transition hover:text-[#123FAD] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A709A]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              category === 'pyqs'
                ? 'Search PYQs by paper title or subject...'
                : 'Search by title or topic...'
            }
            aria-label="Search notes and study materials by title or topic"
            className="h-11 w-full rounded-xl border border-[#D4E0F3] bg-[#F7FAFF] pl-10 pr-10 text-sm text-[#17366F] placeholder-[#64799E] transition focus:border-[#1955DC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="Clear search query"
              className="absolute right-2.5 flex h-7 w-7 items-center justify-center rounded-lg text-[#5A709A] transition hover:bg-[#EAF2FF] hover:text-[#1955DC] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="min-w-0">
            <label
              htmlFor="materials-subject-filter"
              className="mb-1 block text-[11px] font-semibold text-[#4A608A]"
            >
              Subject
            </label>
            <select
              id="materials-subject-filter"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#D4E0F3] bg-white px-3 text-xs font-medium text-[#17366F] transition focus:border-[#1955DC] focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15 sm:text-sm"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="materials-exam-filter"
              className="mb-1 block text-[11px] font-semibold text-[#4A608A]"
            >
              Exam Type
            </label>
            <select
              id="materials-exam-filter"
              value={examTypeId}
              onChange={(e) => setExamTypeId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#D4E0F3] bg-white px-3 text-xs font-medium text-[#17366F] transition focus:border-[#1955DC] focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15 sm:text-sm"
            >
              <option value="">All Exam Types</option>
              {universityExamTypes.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="materials-sort-filter"
              className="mb-1 block text-[11px] font-semibold text-[#4A608A]"
            >
              Sort By
            </label>
            <select
              id="materials-sort-filter"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#D4E0F3] bg-white px-3 text-xs font-medium text-[#17366F] transition focus:border-[#1955DC] focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15 sm:text-sm"
            >
              <option value="newest">
                {category === 'pyqs' ? 'Latest Exam Year' : 'Newest Published'}
              </option>
              <option value="popular">Most Downloaded</option>
              <option value="title">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Optional Explicit Alternate Semester Browsing */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EEF9] pt-2.5">
          {showOtherSemesters ? (
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="materials-semester-filter"
                className="text-[11px] font-semibold text-[#4A608A]"
              >
                Viewing semester:
              </label>
              <select
                id="materials-semester-filter"
                value={semesterId}
                onChange={(e) => {
                  setSemesterId(e.target.value);
                  setSubjectId('');
                }}
                className="h-8.5 rounded-lg border border-[#D4E0F3] bg-white px-2.5 text-xs font-medium text-[#17366F] focus:border-[#1955DC] focus:outline-none"
              >
                <option value="all">All Semesters</option>
                {courseSemesters.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.label}
                    {String(s.id) === defaultSemesterId ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setSemesterId(defaultSemesterId);
                  setSubjectId('');
                  setShowOtherSemesters(false);
                }}
                className="text-[11px] font-semibold text-[#1955DC] hover:underline cursor-pointer"
              >
                Back to current
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <span className="text-[11px] text-[#4A608A]">
                Auto-filtered to <strong className="text-[#17366F]">{profile?.semesterLabel || 'your current semester'}</strong>
              </span>
              {courseSemesters.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowOtherSemesters(true)}
                  className="text-[11px] font-semibold text-[#1955DC] hover:underline cursor-pointer"
                >
                  Browse another semester
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 5. Content Grid (Materials OR PYQs) */}
      <section aria-label={activeCategoryMeta.label} className="mt-5 pb-2">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-[#17366F] sm:text-[17px]">
            {activeCategoryMeta.label}
          </h2>
          {!loading && visibleCount > 0 && (
            <span className="text-xs font-medium text-[#5A709A] tabular-nums">
              Showing {visibleCount}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex h-[168px] flex-col justify-between rounded-2xl border border-[#DCE5F5] bg-white p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 animate-pulse rounded-xl bg-[#EAF2FF]" />
                    <div className="h-3.5 w-28 animate-pulse rounded bg-[#EAF2FF]" />
                  </div>
                  <div className="h-4 w-4/5 animate-pulse rounded bg-[#EEF4FF]" />
                  <div className="h-3 w-3/5 animate-pulse rounded bg-[#EEF4FF]" />
                </div>
                <div className="flex gap-2 border-t border-[#17366F]/6 pt-3">
                  <div className="h-9 flex-1 animate-pulse rounded-xl bg-[#EEF4FF]" />
                  <div className="h-9 flex-1 animate-pulse rounded-xl bg-[#E1ECFF]" />
                </div>
              </div>
            ))}
          </div>
        ) : category === 'pyqs' ? (
          sortedPyqs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5F5] bg-white px-5 py-10 text-center shadow-[0_10px_28px_-20px_rgba(23,54,111,0.2)] sm:py-12">
              <EmptyIllustration />
              <h3 className="mt-3 font-heading text-base font-bold text-[#17366F] sm:text-lg">
                {hasSearchOrFilterCriteria
                  ? 'No matching question papers found'
                  : 'No previous year papers yet'}
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#526A94] sm:text-sm">
                {hasSearchOrFilterCriteria
                  ? 'Try broadening your search terms or clearing a filter to check other semesters and subjects.'
                  : 'Published previous year question paper PDFs for your academic profile will appear here automatically.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-semibold text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] transition hover:bg-[#1447BC] cursor-pointer sm:text-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Clear filters</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  className={`inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold transition cursor-pointer sm:text-sm ${
                    hasActiveFilters
                      ? 'border border-[#DCE5F5] bg-[#F5F9FF] text-[#17366F] hover:bg-[#EAF2FF]'
                      : 'bg-[#1955DC] text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] hover:bg-[#1447BC]'
                  }`}
                >
                  View All Materials
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sortedPyqs.map((paper) => {
                const metaParts = [
                  `${paper.examYear} (${paper.academicSession})`,
                  paper.semesterLabel || null,
                  paper.examTypeName || null,
                ].filter(Boolean);

                return (
                  <article
                    key={paper.id}
                    className="campus-card flex h-full flex-col justify-between rounded-2xl border border-[#DCE5F5] bg-white p-4 shadow-[0_8px_22px_-18px_rgba(23,54,111,0.22)] transition hover:border-[#B8CEF8]"
                  >
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#1955DC]">
                          <History className="h-[18px] w-[18px]" />
                        </div>
                        <span className="truncate text-xs font-semibold text-[#1955DC]">
                          {paper.subjectCode
                            ? `${paper.subjectCode} · ${paper.subjectName || 'PYQ'}`
                            : paper.subjectName || 'Previous Year Paper'}
                        </span>
                      </div>

                      <h3 className="mt-3 line-clamp-2 font-heading text-sm font-bold leading-snug text-[#17366F] sm:text-[15px]">
                        {paper.title}
                      </h3>

                      <p className="mt-1.5 truncate text-xs text-[#526A94] tabular-nums">
                        {metaParts.join(' · ')}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[#17366F]/8 pt-3">
                      <button
                        type="button"
                        onClick={() => handleOpenPyq(paper)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EEF4FF] px-3 text-xs font-semibold text-[#1955DC] transition hover:bg-[#DFECFF] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePyqDownload(paper)}
                        disabled={!isSafeFileUrl(paper.fileUrl)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-3 text-xs font-semibold text-white transition hover:bg-[#1447BC] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : materials.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5F5] bg-white px-5 py-10 text-center shadow-[0_10px_28px_-20px_rgba(23,54,111,0.2)] sm:py-12">
            <EmptyIllustration />
            <h3 className="mt-3 font-heading text-base font-bold text-[#17366F] sm:text-lg">
              {hasSearchOrFilterCriteria
                ? 'No matching materials found'
                : category === 'all'
                  ? 'Your study library is getting ready'
                  : `No ${activeCategoryMeta.label.toLowerCase()} published yet`}
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#526A94] sm:text-sm">
              {hasSearchOrFilterCriteria
                ? 'Try a different keyword or reset your filters to browse resources across all semesters.'
                : 'Notes, PDFs, and revision guides uploaded for your course and semester will appear right here.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-semibold text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] transition hover:bg-[#1447BC] cursor-pointer sm:text-sm"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear filters</span>
                </button>
              )}
              {category !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  className={`inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold transition cursor-pointer sm:text-sm ${
                    hasActiveFilters
                      ? 'border border-[#DCE5F5] bg-[#F5F9FF] text-[#17366F] hover:bg-[#EAF2FF]'
                      : 'bg-[#1955DC] text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] hover:bg-[#1447BC]'
                  }`}
                >
                  View All Materials
                </button>
              ) : (
                <Link
                  to="/syllabus"
                  className={`inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold transition sm:text-sm ${
                    hasActiveFilters
                      ? 'border border-[#DCE5F5] bg-[#F5F9FF] text-[#17366F] hover:bg-[#EAF2FF]'
                      : 'bg-[#1955DC] text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] hover:bg-[#1447BC]'
                  }`}
                >
                  Browse Syllabus
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {materials.map((item) => {
              const Icon = getCategoryIcon(item.materialType);
              const metaParts = [
                MATERIAL_TYPE_LABELS[item.materialType] || item.materialType,
                item.semesterLabel || null,
                item.unitNumber ? `Unit ${item.unitNumber}` : null,
                item.examTypeName || null,
              ].filter(Boolean);

              return (
                <article
                  key={item.id}
                  className="campus-card flex h-full flex-col justify-between rounded-2xl border border-[#DCE5F5] bg-white p-4 shadow-[0_8px_22px_-18px_rgba(23,54,111,0.22)] transition hover:border-[#B8CEF8]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#1955DC]">
                          <Icon className="h-[18px] w-[18px]" />
                        </div>
                        <span className="truncate text-xs font-semibold text-[#1955DC]">
                          {item.subjectName || 'Subject'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(item)}
                        aria-label={item.isSaved ? 'Remove bookmark' : 'Bookmark material'}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
                          item.isSaved
                            ? 'bg-[#EEF4FF] text-[#1955DC]'
                            : 'text-[#5A709A] hover:bg-[#F3F7FF] hover:text-[#1955DC]'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${item.isSaved ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <h3 className="mt-3 line-clamp-2 font-heading text-sm font-bold leading-snug text-[#17366F] sm:text-[15px]">
                      {item.title}
                    </h3>

                    <p className="mt-1.5 truncate text-xs text-[#526A94] tabular-nums">
                      {metaParts.join(' · ')}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[#17366F]/8 pt-3">
                    <button
                      type="button"
                      onClick={() => handleOpenMaterial(item)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EEF4FF] px-3 text-xs font-semibold text-[#1955DC] transition hover:bg-[#DFECFF] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDirectDownload(item)}
                      disabled={!isSafeFileUrl(item.fileUrl)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-3 text-xs font-semibold text-white transition hover:bg-[#1447BC] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}

      <PdfViewerModal
        open={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        itemType="material"
        id={activeDoc?.id || 0}
        title={activeDoc?.title || ''}
        subtitle={
          activeDoc
            ? [
                activeDoc.subjectName,
                activeDoc.semesterLabel,
                activeDoc.unitNumber ? `Unit ${activeDoc.unitNumber}` : activeDoc.unitTitle,
                activeDoc.examTypeName,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={activeDoc?.fileUrl}
        fileName={activeDoc?.fileName}
        contentBody={activeDoc?.contentBody}
        isSaved={activeDoc?.isSaved}
        onToggleSave={activeDoc ? () => handleToggleSave(activeDoc) : undefined}
      />

      <PdfViewerModal
        open={Boolean(activePyq)}
        onClose={() => setActivePyq(null)}
        itemType="pyq"
        id={activePyq?.id || 0}
        title={activePyq?.title || ''}
        subtitle={
          activePyq
            ? [
                activePyq.subjectName,
                activePyq.semesterLabel,
                `${activePyq.examYear} (${activePyq.academicSession})`,
                activePyq.examTypeName,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={activePyq?.fileUrl}
        fileName={activePyq?.fileName}
      />
    </CampusShell>
  );
};
