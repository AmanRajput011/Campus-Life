import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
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
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  isSafeDocumentUrl,
} from '../lib/authenticated-file.ts';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  formatAcademicProfileLine,
  formatSemesterOptionLabel,
  formatUnitLabel,
  getCleanUnitTitle,
  getFirstYearGroupLabel,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  isFirstYearContext,
  resolveSubjectCategory,
  SUBJECT_CATEGORY_LABELS,
  type FirstYearGroup,
  type StudyMaterialItem,
  type SubjectCategory,
  type SubjectItem,
  type SubjectUnit,
} from '../lib/types.ts';

type SubjectCategoryFilter = 'all' | SubjectCategory;

const SUBJECT_CATEGORY_TABS: { key: SubjectCategoryFilter; label: string }[] = [
  { key: 'all', label: 'All Subjects' },
  { key: 'common', label: 'Common Subjects' },
  { key: 'elective', label: 'Elective Subjects' },
  { key: 'branch', label: 'Branch Subjects' },
];

interface UnitGroup {
  key: string;
  unitId: number | null;
  unitNumber: number | null;
  title: string;
  label: string;
  notes: StudyMaterialItem[];
}

interface SubjectGroup {
  key: string;
  subjectId: number | null;
  subjectName: string;
  subjectCode: string | null;
  subjectCategory: SubjectCategory;
  semesterLabel: string | null;
  yearNumber: number | null;
  firstYearGroup: FirstYearGroup | null;
  units: UnitGroup[];
  totalNotes: number;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUnitHeading(unitNumber: number | null, unitTitle: string | null): string {
  return formatUnitLabel(unitNumber, unitTitle, ' — ') || 'General Notes';
}

const EmptyIllustration: React.FC = () => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className="mx-auto flex h-32 w-40 items-center justify-center rounded-2xl border border-[#DCE5F5] bg-[#EEF4FF] text-[#1955DC]"
        role="img"
        aria-label="Illustration of an open textbook and unit-wise notes"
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

  const paramSemesterId = params.get('semesterId') || '';
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [subjectUnits, setSubjectUnits] = useState<SubjectUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [showOtherSemesters, setShowOtherSemesters] = useState(
    Boolean(paramSemesterId && paramSemesterId !== defaultSemesterId),
  );
  const [semesterId, setSemesterId] = useState<string>(paramSemesterId || defaultSemesterId);
  const [subjectCategory, setSubjectCategory] = useState<SubjectCategoryFilter>('all');
  const [subjectId, setSubjectId] = useState(params.get('subjectId') || '');
  const [unitFilter, setUnitFilter] = useState(params.get('unitId') || '');
  const [collapsedSubjects, setCollapsedSubjects] = useState<Record<string, boolean>>({});
  const [activeDoc, setActiveDoc] = useState<StudyMaterialItem | null>(null);
  const [downloadingIds, setDownloadingIds] = useState<Record<number, number>>({});

  const hasActiveFilters = Boolean(
    q.trim() ||
      subjectCategory !== 'all' ||
      subjectId ||
      unitFilter ||
      semesterId !== defaultSemesterId,
  );

  const hasSearchOrFilterCriteria = Boolean(
    q.trim() ||
      subjectCategory !== 'all' ||
      subjectId ||
      unitFilter ||
      (semesterId && semesterId !== 'all'),
  );

  const handleResetFilters = () => {
    setQ('');
    setSubjectCategory('all');
    setSubjectId('');
    setUnitFilter('');
    setSemesterId(defaultSemesterId);
    setShowOtherSemesters(false);
  };

  const courseSemesters = useMemo(
    () =>
      (academicTree?.semesters || [])
        .filter((s) => !profile?.courseId || s.courseId === profile.courseId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [academicTree, profile?.courseId],
  );

  // Sync defaults whenever student's academic profile or URL params change
  useEffect(() => {
    const nextDefault = profile?.semesterId ? String(profile.semesterId) : '';
    const requested = params.get('semesterId') || '';
    setSemesterId(requested || nextDefault);
    setShowOtherSemesters(Boolean(requested && requested !== nextDefault));
    setSubjectId(params.get('subjectId') || '');
    setUnitFilter(params.get('unitId') || '');
    setActiveDoc(null);
  }, [profileScopeKey, academicVersion, params, profile?.semesterId]);

  // Load subjects matching the active semester and category filter (strictly deduplicated by server)
  useEffect(() => {
    if (!profileComplete) {
      setSubjects([]);
      return;
    }
    let active = true;
    const qs = new URLSearchParams();
    if (semesterId) qs.set('semesterId', semesterId);
    if (subjectCategory !== 'all') qs.set('category', subjectCategory);
    apiRequest<{ subjects: SubjectItem[] }>(`/api/subjects?${qs.toString()}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!active) return;
        const list = res.subjects || [];
        setSubjects(list);
        if (subjectId && !list.some((s) => String(s.id) === subjectId)) {
          setSubjectId('');
          setUnitFilter('');
        }
      })
      .catch(() => active && setSubjects([]));
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion, semesterId, subjectCategory]);

  // Load units for the selected subject (if any)
  useEffect(() => {
    if (!profileComplete || !subjectId) {
      setSubjectUnits([]);
      return;
    }
    let active = true;
    apiRequest<{ subject: SubjectItem }>(`/api/subjects/${subjectId}`, { cache: 'no-store' })
      .then((res) => {
        if (!active) return;
        const nextUnits = (res.subject?.units || []).slice().sort((a, b) => a.unitNumber - b.unitNumber);
        setSubjectUnits(nextUnits);
      })
      .catch(() => active && setSubjectUnits([]));
    return () => {
      active = false;
    };
  }, [profileComplete, subjectId]);

  // Load all published non-syllabus study materials (no database records deleted or hidden)
  useEffect(() => {
    if (!profileComplete) {
      setMaterials([]);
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
        if (subjectCategory !== 'all') qs.set('subjectCategory', subjectCategory);
        if (subjectId) qs.set('subjectId', subjectId);
        if (unitFilter && !unitFilter.startsWith('num:')) qs.set('unitId', unitFilter);
        const res = await apiRequest<{ materials: StudyMaterialItem[] }>(
          `/api/materials?${qs.toString()}`,
          { cache: 'no-store' },
        );
        if (active) {
          const loaded = res.materials || [];
          setMaterials(loaded);
          const openId = Number(params.get('open'));
          if (openId) {
            const match = loaded.find((m) => m.id === openId);
            if (match) setActiveDoc(match);
          }
        }
      } catch {
        if (active) setMaterials([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, semesterId, subjectCategory, subjectId, unitFilter, params, profileComplete, profileScopeKey, academicVersion]);

  // Unit filter dropdown options (exact syllabus unit titles when a subject is selected; unit numbers across loaded subjects otherwise)
  const unitFilterOptions = useMemo(() => {
    if (subjectId && subjectUnits.length > 0) {
      return subjectUnits.map((u) => ({
        value: String(u.id),
        label: formatUnitLabel(u.unitNumber, u.title, ' — '),
      }));
    }
    const numberMap = new Map<number, string>();
    for (const item of materials) {
      if (item.unitNumber) {
        if (!numberMap.has(item.unitNumber)) {
          numberMap.set(
            item.unitNumber,
            subjectId
              ? formatUnitLabel(item.unitNumber, item.unitTitle, ' — ')
              : `Unit ${item.unitNumber}`,
          );
        }
      }
    }
    return Array.from(numberMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([num, label]) => ({
        value: `num:${num}`,
        label,
      }));
  }, [subjectId, subjectUnits, materials]);

  // Client-side unit-number filter when filtering across all subjects
  const visibleMaterials = useMemo(() => {
    if (unitFilter.startsWith('num:')) {
      const targetNum = Number(unitFilter.slice(4));
      return materials.filter((item) => item.unitNumber === targetNum);
    }
    return materials;
  }, [materials, unitFilter]);

  // Organize notes strictly as Subject -> Unit -> Notes
  const subjectGroups = useMemo<SubjectGroup[]>(() => {
    const subjMap = new Map<string, { meta: Omit<SubjectGroup, 'units' | 'totalNotes'>; unitMap: Map<string, UnitGroup>; totalNotes: number }>();

    for (const item of visibleMaterials) {
      const subjKey = item.subjectId ? `subj:${item.subjectId}` : `name:${item.subjectName || 'Other'}`;
      let sEntry = subjMap.get(subjKey);
      if (!sEntry) {
        sEntry = {
          meta: {
            key: subjKey,
            subjectId: item.subjectId || null,
            subjectName: item.subjectName || 'General Subject',
            subjectCode: item.subjectCode || null,
            subjectCategory: resolveSubjectCategory(item),
            semesterLabel: item.semesterLabel || null,
            yearNumber: item.yearNumber ?? null,
            firstYearGroup: item.firstYearGroup ?? null,
          },
          unitMap: new Map<string, UnitGroup>(),
          totalNotes: 0,
        };
        subjMap.set(subjKey, sEntry);
      }

      const unitKey = item.unitId
        ? `u:${item.unitId}`
        : item.unitNumber
          ? `n:${item.unitNumber}`
          : 'general';

      let uEntry = sEntry.unitMap.get(unitKey);
      if (!uEntry) {
        const unitNum = item.unitNumber ?? null;
        const unitTitle = getCleanUnitTitle(unitNum, item.unitTitle);
        uEntry = {
          key: unitKey,
          unitId: item.unitId ?? null,
          unitNumber: unitNum,
          title: unitTitle || (unitNum ? `Unit ${unitNum}` : 'General Notes'),
          label: formatUnitHeading(unitNum, unitTitle),
          notes: [],
        };
        sEntry.unitMap.set(unitKey, uEntry);
      }

      uEntry.notes.push(item);
      sEntry.totalNotes += 1;
    }

    return Array.from(subjMap.values())
      .map((entry) => {
        const sortedUnits = Array.from(entry.unitMap.values())
          .map((u) => ({
            ...u,
            notes: u.notes.slice().sort((a, b) => a.title.localeCompare(b.title)),
          }))
          .sort((a, b) => {
            if (a.unitNumber !== null && b.unitNumber !== null) {
              return a.unitNumber - b.unitNumber;
            }
            if (a.unitNumber !== null) return -1;
            if (b.unitNumber !== null) return 1;
            return a.label.localeCompare(b.label);
          });

        return {
          ...entry.meta,
          units: sortedUnits,
          totalNotes: entry.totalNotes,
        };
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }, [visibleMaterials]);

  const toggleSubjectCollapse = (key: string) => {
    setCollapsedSubjects((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleOpenMaterial = async (item: StudyMaterialItem) => {
    setActiveDoc(item);
    try {
      const res = await apiRequest<{ material: StudyMaterialItem }>(`/api/materials/${item.id}`);
      if (res?.material) setActiveDoc(res.material);
    } catch {
      // keep preview item from list
    }
  };

  const handleDirectDownload = async (item: StudyMaterialItem) => {
    if (!isSafeDocumentUrl(item.fileUrl) || !item.fileUrl) {
      showToast('No downloadable file is attached to this note yet.', 'info');
      return;
    }
    if (downloadingIds[item.id] !== undefined) {
      return;
    }
    setDownloadingIds((prev) => ({ ...prev, [item.id]: 0 }));
    try {
      const result = await downloadAuthenticatedFile({
        dedupeKey: `material:${item.id}`,
        fileUrl: item.fileUrl,
        fileName: item.fileName,
        title: item.title,
        onProgress: (pct) => {
          setDownloadingIds((prev) =>
            prev[item.id] === undefined ? prev : { ...prev, [item.id]: pct ?? 0 },
          );
        },
      });
      if (!result) return;
      showToast(`Downloaded "${result.fileName}".`, 'success');
      try {
        await apiRequest(`/api/materials/${item.id}/download`, { method: 'POST' });
        setMaterials((prev) =>
          prev.map((m) => (m.id === item.id ? { ...m, downloadCount: m.downloadCount + 1 } : m)),
        );
      } catch {
        // non-blocking counter update
      }
    } catch (err) {
      const message =
        err instanceof AuthenticatedFileError
          ? err.message
          : 'Download failed. Please try again.';
      showToast(message, 'error');
    } finally {
      setDownloadingIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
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
      showToast(res.saved ? 'Saved to your study library.' : 'Removed from saved notes.');
    } catch {
      showToast('Unable to update bookmark.', 'error');
    }
  };

  // Redirect legacy Study PYQ tab links to Examination -> PYQ section
  if (initialTab === 'pyqs') {
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', 'pyqs');
    return <Navigate to={`/exams?${nextParams.toString()}`} replace />;
  }

  return (
    <CampusShell>
      {/* 1. Primary Unit-wise Notes Header */}
      <header className="min-w-0">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-heading text-[22px] font-bold tracking-tight text-[#17366F] sm:text-[26px]">
              Unit-wise Notes
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
              Subject-wise and unit-wise study materials.
            </p>
            {academicLine && (
              <p className="mt-0.5 text-[11px] font-medium text-[#5A709A] sm:text-xs">
                {academicLine}
              </p>
            )}
          </div>
          {!loading && visibleMaterials.length > 0 && (
            <p className="shrink-0 text-xs font-semibold text-[#5A709A] tabular-nums sm:text-sm">
              {subjectGroups.length} {subjectGroups.length === 1 ? 'subject' : 'subjects'} ·{' '}
              {visibleMaterials.length} {visibleMaterials.length === 1 ? 'note' : 'notes'}
            </p>
          )}
        </div>

        {/* Study Section Navigation (Syllabus & Unit-wise Notes) */}
        <StudySectionNav active="materials" />
      </header>

      {/* 2. Incomplete Profile Guard vs Search, Filters & Subject -> Unit -> Notes Hierarchy */}
      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <>
          {/* Subject Category Filter Tabs */}
          <section aria-label="Subject category filter" className="mt-5">
            <div
              role="tablist"
              aria-label="Filter notes by subject category"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {SUBJECT_CATEGORY_TABS.map((tab) => {
                const active = subjectCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSubjectCategory(tab.key);
                      setSubjectId('');
                      setUnitFilter('');
                    }}
                    className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap sm:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1955DC]/40 ${
                      active
                        ? 'border-[#1955DC] bg-[#1955DC] text-white shadow-[0_8px_18px_-10px_rgba(25,85,220,0.55)]'
                        : 'border-[#DCE5F5] bg-white text-[#17366F] hover:border-[#B8CEF8] hover:bg-[#F7FAFF]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Search & Filters (Search, Subject, Unit only) */}
          <section
            aria-label="Search and filter unit-wise notes"
            className="mt-3.5 rounded-2xl border border-[#DCE5F5] bg-white p-3.5 shadow-[0_8px_24px_-18px_rgba(23,54,111,0.2)] sm:p-4"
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

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
              <div className="relative flex items-center md:col-span-6">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A709A]" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by title or topic..."
                  aria-label="Search unit-wise notes by title or topic"
                  className="h-10.5 w-full rounded-xl border border-[#D4E0F3] bg-[#F7FAFF] pl-10 pr-10 text-sm text-[#17366F] placeholder-[#64799E] transition focus:border-[#1955DC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15"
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

              <div className="min-w-0 md:col-span-3">
                <label htmlFor="notes-subject-filter" className="sr-only">
                  Subject
                </label>
                <select
                  id="notes-subject-filter"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setUnitFilter('');
                  }}
                  aria-label="Filter notes by subject"
                  className="h-10.5 w-full rounded-xl border border-[#D4E0F3] bg-white px-3 text-xs font-medium text-[#17366F] transition focus:border-[#1955DC] focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15 sm:text-sm"
                >
                  <option value="">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 md:col-span-3">
                <label htmlFor="notes-unit-filter" className="sr-only">
                  Unit
                </label>
                <select
                  id="notes-unit-filter"
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  disabled={unitFilterOptions.length === 0}
                  aria-label="Filter notes by unit"
                  className="h-10.5 w-full rounded-xl border border-[#D4E0F3] bg-white px-3 text-xs font-medium text-[#17366F] transition focus:border-[#1955DC] focus:outline-none focus:ring-2 focus:ring-[#1955DC]/15 disabled:cursor-not-allowed disabled:bg-[#F7FAFF] disabled:text-[#7B8FB0] sm:text-sm"
                >
                  <option value="">
                    {unitFilterOptions.length === 0 ? 'All Units' : 'All Units'}
                  </option>
                  {unitFilterOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Alternate Semester Switch */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EEF9] pt-2.5">
              {showOtherSemesters ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="notes-semester-filter"
                    className="text-[11px] font-semibold text-[#4A608A]"
                  >
                    Viewing semester:
                  </label>
                  <select
                    id="notes-semester-filter"
                    value={semesterId}
                    onChange={(e) => {
                      setSemesterId(e.target.value);
                      setSubjectId('');
                      setUnitFilter('');
                    }}
                    className="h-8.5 rounded-lg border border-[#D4E0F3] bg-white px-2.5 text-xs font-medium text-[#17366F] focus:border-[#1955DC] focus:outline-none"
                  >
                    <option value="all">All Semesters</option>
                    {courseSemesters.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {formatSemesterOptionLabel(s)}
                        {String(s.id) === defaultSemesterId ? ' (Current)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setSemesterId(defaultSemesterId);
                      setSubjectId('');
                      setUnitFilter('');
                      setShowOtherSemesters(false);
                    }}
                    className="text-[11px] font-semibold text-[#1955DC] hover:underline cursor-pointer"
                  >
                    Back to current
                  </button>
                </div>
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#4A608A]">
                    Auto-filtered to{' '}
                    <strong className="text-[#17366F]">
                      {profile?.semesterLabel
                        ? formatSemesterOptionLabel({
                            label: profile.semesterLabel,
                            assignedGroup:
                              profile.semesterAssignedGroup ?? profile.firstYearGroup,
                          })
                        : 'your current semester'}
                    </strong>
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

          {/* 3. Subject -> Unit -> Notes Hierarchy */}
          <section aria-label="Subject-wise and unit-wise notes" className="mt-5 pb-4">
            {loading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-[#DCE5F5] bg-white p-4 sm:p-5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 animate-pulse rounded-xl bg-[#EAF2FF]" />
                      <div className="space-y-2">
                        <div className="h-4 w-44 animate-pulse rounded bg-[#EAF2FF]" />
                        <div className="h-3 w-28 animate-pulse rounded bg-[#EEF4FF]" />
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {[1, 2, 3].map((j) => (
                        <div key={j} className="h-28 animate-pulse rounded-xl bg-[#F4F8FF]" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : subjectGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5F5] bg-white px-5 py-10 text-center shadow-[0_10px_28px_-20px_rgba(23,54,111,0.2)] sm:py-12">
                <EmptyIllustration />
                <h3 className="mt-3 font-heading text-base font-bold text-[#17366F] sm:text-lg">
                  {hasSearchOrFilterCriteria
                    ? 'No matching unit-wise notes found'
                    : 'Unit-wise notes are getting ready'}
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#526A94] sm:text-sm">
                  {hasSearchOrFilterCriteria
                    ? 'Try adjusting your search query, subject, or unit filter to browse available notes.'
                    : 'Notes uploaded and organized by subject and unit for your course and semester will appear here.'}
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
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {subjectGroups.map((subject) => {
                  const isCollapsed = Boolean(collapsedSubjects[subject.key]);
                  return (
                    <article
                      key={subject.key}
                      className="overflow-hidden rounded-2xl border border-[#DCE5F5] bg-white shadow-[0_8px_24px_-18px_rgba(23,54,111,0.22)]"
                    >
                      {/* Subject Header */}
                      <button
                        type="button"
                        onClick={() => toggleSubjectCollapse(subject.key)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full items-center justify-between gap-3 bg-[#F7FAFF] px-4 py-3.5 text-left transition hover:bg-[#EEF4FF] cursor-pointer sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1955DC] text-white shadow-[0_6px_14px_-8px_rgba(25,85,220,0.6)]">
                            <BookOpen className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="truncate font-heading text-[15px] font-bold text-[#17366F] sm:text-base">
                              {subject.subjectName}
                            </h2>
                            <p className="mt-0.5 truncate text-[11px] font-medium text-[#526A94] tabular-nums sm:text-xs">
                              {[
                                subject.subjectCode,
                                SUBJECT_CATEGORY_LABELS[subject.subjectCategory],
                                subject.yearNumber === 1
                                  ? getFirstYearGroupLabel(subject.firstYearGroup)
                                  : null,
                                subject.semesterLabel,
                                `${subject.units.length} ${subject.units.length === 1 ? 'unit' : 'units'}`,
                                `${subject.totalNotes} ${subject.totalNotes === 1 ? 'note' : 'notes'}`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>

                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#4A608A]">
                          {isCollapsed ? (
                            <ChevronRight className="h-4.5 w-4.5" />
                          ) : (
                            <ChevronDown className="h-4.5 w-4.5" />
                          )}
                        </span>
                      </button>

                      {/* Units & Notes */}
                      {!isCollapsed && (
                        <div className="divide-y divide-[#E7EEF9] border-t border-[#E7EEF9]">
                          {subject.units.map((unit) => (
                            <div key={unit.key} className="px-4 py-4 sm:px-5">
                              <div className="mb-3 flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <FolderOpen className="h-4 w-4 shrink-0 text-[#1955DC]" />
                                  <h3 className="truncate font-heading text-sm font-bold text-[#17366F] sm:text-[15px]">
                                    {unit.label}
                                  </h3>
                                </div>
                                <span className="shrink-0 text-[11px] font-semibold text-[#5A709A] tabular-nums">
                                  {unit.notes.length} {unit.notes.length === 1 ? 'note' : 'notes'}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                {unit.notes.map((item) => {
                                  const sizeLabel = formatFileSize(item.fileSizeBytes);
                                  const isDownloading = downloadingIds[item.id] !== undefined;
                                  const progressPct = downloadingIds[item.id] ?? 0;

                                  return (
                                    <div
                                      key={item.id}
                                      className="flex h-full flex-col justify-between rounded-xl border border-[#DCE5F5] bg-white p-3.5 transition hover:border-[#B8CEF8] hover:shadow-[0_6px_18px_-14px_rgba(25,85,220,0.35)]"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex min-w-0 items-start gap-2.5">
                                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#1955DC]">
                                              <FileText className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0">
                                              <h4 className="line-clamp-2 font-heading text-[13.5px] font-bold leading-snug text-[#17366F] sm:text-sm">
                                                {item.title}
                                              </h4>
                                              {(item.fileName || sizeLabel) && (
                                                <p className="mt-0.5 truncate text-[11px] text-[#5A709A] tabular-nums">
                                                  {[item.fileName, sizeLabel].filter(Boolean).join(' · ')}
                                                </p>
                                              )}
                                            </div>
                                          </div>

                                          <button
                                            type="button"
                                            onClick={() => void handleToggleSave(item)}
                                            aria-label={
                                              item.isSaved ? 'Remove bookmark' : 'Bookmark note'
                                            }
                                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition cursor-pointer ${
                                              item.isSaved
                                                ? 'bg-[#EEF4FF] text-[#1955DC]'
                                                : 'text-[#5A709A] hover:bg-[#F3F7FF] hover:text-[#1955DC]'
                                            }`}
                                          >
                                            <Bookmark
                                              className={`h-4 w-4 ${item.isSaved ? 'fill-current' : ''}`}
                                            />
                                          </button>
                                        </div>

                                        {item.description && (
                                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#526A94]">
                                            {item.description}
                                          </p>
                                        )}
                                      </div>

                                      <div className="mt-3.5 flex items-center gap-2 border-t border-[#17366F]/8 pt-3">
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenMaterial(item)}
                                          className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#EEF4FF] px-3 text-xs font-semibold text-[#1955DC] transition hover:bg-[#DFECFF] cursor-pointer"
                                        >
                                          <Eye className="h-3.5 w-3.5" />
                                          <span>Open PDF</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => void handleDirectDownload(item)}
                                          disabled={!isSafeDocumentUrl(item.fileUrl) || isDownloading}
                                          className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white transition hover:bg-[#1447BC] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                          {isDownloading ? (
                                            <>
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                              <span className="tabular-nums">
                                                {progressPct > 0
                                                  ? `${progressPct}%`
                                                  : 'Downloading...'}
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <Download className="h-3.5 w-3.5" />
                                              <span>Download</span>
                                            </>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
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
                activeDoc.unitNumber
                  ? formatUnitHeading(activeDoc.unitNumber, activeDoc.unitTitle ?? null)
                  : activeDoc.unitTitle,
                activeDoc.semesterLabel,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={activeDoc?.fileUrl}
        fileName={activeDoc?.fileName}
        contentBody={activeDoc?.contentBody}
        isSaved={activeDoc?.isSaved}
        onToggleSave={activeDoc ? () => void handleToggleSave(activeDoc) : undefined}
      />
    </CampusShell>
  );
};
