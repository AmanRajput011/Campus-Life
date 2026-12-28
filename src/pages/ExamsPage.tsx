import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  HelpCircle,
  History,
  Loader2,
  Search,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  isSafeDocumentUrl,
} from '../lib/authenticated-file.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  APPROVED_QUESTION_MARKS,
  filterActiveExamTypes,
  formatAcademicProfileLine,
  formatSemesterOptionLabel,
  formatUnitLabel,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  isApprovedQuestionMarks,
  isFirstYearContext,
  type ExamCoverageItem,
  type ExaminationType,
  type ImportantQuestionItem,
  type PyqItem,
  type SubjectItem,
  type SubjectUnit,
} from '../lib/types.ts';

type ExamModuleKey = 'questions' | 'put' | 'pyqs';

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeMarksParam(raw: string | null): string {
  if (!raw) return '';
  const num = Number(raw);
  return isApprovedQuestionMarks(num) ? String(num) : '';
}

function resolveInitialTab(params: URLSearchParams): ExamModuleKey {
  const tab = (params.get('tab') || '').toLowerCase();
  if (tab === 'questions' || tab === 'important') return 'questions';
  if (tab === 'put') return 'put';
  if (tab === 'pyqs' || tab === 'pyq') return 'pyqs';
  const code = (params.get('code') || '').toUpperCase();
  if (code === 'PUT') return 'put';
  return 'questions';
}

export const ExamsPage: React.FC = () => {
  const { profile, academicTree, academicVersion, isAdmin, showToast } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);
  const defaultSemesterId = profile?.semesterId ? String(profile.semesterId) : '';

  const [activeTab, setActiveTab] = useState<ExamModuleKey>(() => resolveInitialTab(params));

  // Shared semester selector state
  const [showOtherSemesters, setShowOtherSemesters] = useState(false);
  const [semesterId, setSemesterId] = useState(defaultSemesterId);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);

  // Important Questions state (Strictly 2 & 7 Marks only)
  const [questions, setQuestions] = useState<ImportantQuestionItem[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [qQuery, setQQuery] = useState(params.get('q') || '');
  const [qSubjectId, setQSubjectId] = useState(params.get('subjectId') || '');
  const [qUnitId, setQUnitId] = useState(params.get('unitId') || '');
  const [qUnits, setQUnits] = useState<SubjectUnit[]>([]);
  const [qMarks, setQMarks] = useState(() => normalizeMarksParam(params.get('marks')));
  const [qDifficulty, setQDifficulty] = useState('all');
  const [expandedQuestionId, setExpandedQuestionId] = useState<number | null>(null);

  // PUT Examination state (PDF-only, NO marks categories)
  const [examTypes, setExamTypes] = useState<ExaminationType[]>([]);
  const [coverage, setCoverage] = useState<ExamCoverageItem[]>([]);
  const [loadingExamsMeta, setLoadingExamsMeta] = useState(true);
  const [putPapers, setPutPapers] = useState<PyqItem[]>([]);
  const [loadingPutPapers, setLoadingPutPapers] = useState(false);
  const [putSubjectId, setPutSubjectId] = useState('');
  const [putYear, setPutYear] = useState('');
  const [putQuery, setPutQuery] = useState('');

  // PYQ state (PDF-only, organized by Semester, Subject, Examination Year)
  const [pyqPapers, setPyqPapers] = useState<PyqItem[]>([]);
  const [loadingPyqs, setLoadingPyqs] = useState(false);
  const [pyqSubjectId, setPyqSubjectId] = useState(params.get('subjectId') || '');
  const [pyqYear, setPyqYear] = useState(params.get('examYear') || '');
  const [pyqQuery, setPyqQuery] = useState(params.get('q') || '');

  // Shared PDF viewer modal
  const [activePaper, setActivePaper] = useState<PyqItem | null>(null);
  const [downloadingIds, setDownloadingIds] = useState<Record<number, number>>({});

  const courseSemesters = useMemo(
    () =>
      (academicTree?.semesters || [])
        .filter((s) => !profile?.courseId || s.courseId === profile.courseId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [academicTree, profile?.courseId],
  );

  // Sync tab with URL search param when user navigates via Dashboard/Search/Sidebar
  useEffect(() => {
    const nextTab = resolveInitialTab(params);
    setActiveTab(nextTab);
    if (nextTab === 'questions') {
      if (params.get('q') !== null) setQQuery(params.get('q') || '');
      if (params.get('subjectId') !== null) setQSubjectId(params.get('subjectId') || '');
      if (params.get('unitId') !== null) setQUnitId(params.get('unitId') || '');
      if (params.get('marks') !== null) setQMarks(normalizeMarksParam(params.get('marks')));
    } else if (nextTab === 'pyqs') {
      if (params.get('q') !== null) setPyqQuery(params.get('q') || '');
      if (params.get('subjectId') !== null) setPyqSubjectId(params.get('subjectId') || '');
      if (params.get('examYear') !== null) setPyqYear(params.get('examYear') || '');
    }
  }, [params]);

  useEffect(() => {
    setSemesterId(profile?.semesterId ? String(profile.semesterId) : '');
    setShowOtherSemesters(false);
    setQSubjectId('');
    setQUnitId('');
    setPutSubjectId('');
    setPyqSubjectId('');
    setActivePaper(null);
  }, [profileScopeKey, academicVersion, profile?.semesterId]);

  const handleSelectTab = (next: ExamModuleKey) => {
    setActiveTab(next);
    const updated = new URLSearchParams(params);
    updated.set('tab', next);
    updated.delete('code');
    setParams(updated, { replace: true });
  };

  // Load subjects for active semester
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
      .then((res) => active && setSubjects(res.subjects || []))
      .catch(() => active && setSubjects([]));
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion, semesterId]);

  // Load units when a subject is selected in Important Questions
  useEffect(() => {
    if (!profileComplete || !qSubjectId) {
      setQUnits([]);
      return;
    }
    let active = true;
    apiRequest<{ subject: SubjectItem }>(`/api/subjects/${qSubjectId}`, { cache: 'no-store' })
      .then((res) => active && setQUnits(res.subject.units || []))
      .catch(() => active && setQUnits([]));
    return () => {
      active = false;
    };
  }, [profileComplete, qSubjectId]);

  // Load active exam metadata (PUT only; External preserved in DB and hidden from active UI)
  useEffect(() => {
    let active = true;
    setLoadingExamsMeta(true);
    apiRequest<{
      examinationTypes: ExaminationType[];
      coverage: ExamCoverageItem[];
    }>('/api/exams', { cache: 'no-store' })
      .then((res) => {
        if (!active) return;
        setExamTypes(filterActiveExamTypes(res.examinationTypes || []));
        setCoverage(
          (res.coverage || []).filter((c) => c.examTypeCode.toUpperCase() === 'PUT'),
        );
      })
      .catch(() => {
        if (active) {
          setExamTypes([]);
          setCoverage([]);
        }
      })
      .finally(() => {
        if (active) setLoadingExamsMeta(false);
      });
    return () => {
      active = false;
    };
  }, [profileScopeKey, academicVersion]);

  // Load Important Questions (strictly 2 & 7 Marks)
  useEffect(() => {
    if (!profileComplete || activeTab !== 'questions') return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingQuestions(true);
      try {
        const qs = new URLSearchParams();
        if (semesterId) qs.set('semesterId', semesterId);
        if (qQuery.trim()) qs.set('q', qQuery.trim());
        if (qSubjectId) qs.set('subjectId', qSubjectId);
        if (qUnitId) qs.set('unitId', qUnitId);
        if (qMarks && isApprovedQuestionMarks(Number(qMarks))) qs.set('marks', qMarks);
        if (qDifficulty !== 'all') qs.set('difficulty', qDifficulty);
        const res = await apiRequest<{ questions: ImportantQuestionItem[] }>(
          `/api/questions?${qs.toString()}`,
          { cache: 'no-store' },
        );
        if (active) {
          setQuestions((res.questions || []).filter((item) => isApprovedQuestionMarks(item.marks)));
        }
      } catch {
        if (active) setQuestions([]);
      } finally {
        if (active) setLoadingQuestions(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    activeTab,
    profileComplete,
    semesterId,
    qQuery,
    qSubjectId,
    qUnitId,
    qMarks,
    qDifficulty,
    profileScopeKey,
    academicVersion,
  ]);

  // Load PUT Examination PDFs (NO marks categories)
  useEffect(() => {
    if (!profileComplete || activeTab !== 'put') return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingPutPapers(true);
      try {
        const qs = new URLSearchParams({ examCode: 'PUT' });
        if (semesterId) qs.set('semesterId', semesterId);
        if (putSubjectId) qs.set('subjectId', putSubjectId);
        if (putYear.trim()) qs.set('examYear', putYear.trim());
        if (putQuery.trim()) qs.set('q', putQuery.trim());
        const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/pyqs?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (active) setPutPapers(res.pyqs || []);
      } catch {
        if (active) setPutPapers([]);
      } finally {
        if (active) setLoadingPutPapers(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    activeTab,
    profileComplete,
    semesterId,
    putSubjectId,
    putYear,
    putQuery,
    profileScopeKey,
    academicVersion,
  ]);

  // Load PYQ PDFs (excluding External papers from active interface)
  useEffect(() => {
    if (!profileComplete || activeTab !== 'pyqs') return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingPyqs(true);
      try {
        const qs = new URLSearchParams();
        if (semesterId) qs.set('semesterId', semesterId);
        if (pyqSubjectId) qs.set('subjectId', pyqSubjectId);
        if (pyqYear.trim()) qs.set('examYear', pyqYear.trim());
        if (pyqQuery.trim()) qs.set('q', pyqQuery.trim());
        const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/pyqs?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (active) {
          setPyqPapers(
            (res.pyqs || []).filter(
              (p) => (p.examTypeCode || '').toUpperCase() !== 'EXTERNAL',
            ),
          );
        }
      } catch {
        if (active) setPyqPapers([]);
      } finally {
        if (active) setLoadingPyqs(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    activeTab,
    profileComplete,
    semesterId,
    pyqSubjectId,
    pyqYear,
    pyqQuery,
    profileScopeKey,
    academicVersion,
  ]);

  const toggleBookmark = async (item: ImportantQuestionItem) => {
    try {
      const res = await apiRequest<{ bookmarked: boolean }>(`/api/saved/questions/${item.id}`, {
        method: 'POST',
      });
      setQuestions((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, isBookmarked: res.bookmarked } : x)),
      );
      showToast(res.bookmarked ? 'Question bookmarked.' : 'Bookmark removed.');
    } catch {
      showToast('Could not update bookmark.', 'error');
    }
  };

  const handleOpenPaper = async (paper: PyqItem) => {
    setActivePaper(paper);
    try {
      await apiRequest(`/api/pyqs/${paper.id}/view`, { method: 'POST' });
    } catch {
      // non-blocking
    }
  };

  const handleDownloadPaper = async (paper: PyqItem) => {
    if (!isSafeDocumentUrl(paper.fileUrl) || !paper.fileUrl) {
      showToast('No downloadable file is attached to this paper yet.', 'info');
      return;
    }
    if (downloadingIds[paper.id] !== undefined) {
      return;
    }
    setDownloadingIds((prev) => ({ ...prev, [paper.id]: 0 }));
    try {
      const result = await downloadAuthenticatedFile({
        dedupeKey: `pyq:${paper.id}`,
        fileUrl: paper.fileUrl,
        fileName: paper.fileName,
        title: paper.title,
        onProgress: (pct) => {
          setDownloadingIds((prev) =>
            prev[paper.id] === undefined ? prev : { ...prev, [paper.id]: pct ?? 0 },
          );
        },
      });
      if (!result) return;
      showToast(`Downloaded "${result.fileName}".`, 'success');
      try {
        await apiRequest(`/api/pyqs/${paper.id}/download`, { method: 'POST' });
      } catch {
        // non-blocking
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
        delete next[paper.id];
        return next;
      });
    }
  };

  const twoMarkQuestions = questions.filter((item) => item.marks === 2);
  const sevenMarkQuestions = questions.filter((item) => item.marks === 7);

  const availablePyqYears = useMemo(() => {
    const years = Array.from(new Set(pyqPapers.map((p) => p.examYear))).filter(Boolean);
    return years.sort((a, b) => b - a);
  }, [pyqPapers]);

  const groupedPyqsByYear = useMemo(() => {
    const map = new Map<number, PyqItem[]>();
    for (const paper of pyqPapers) {
      const existing = map.get(paper.examYear) || [];
      existing.push(paper);
      map.set(paper.examYear, existing);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [pyqPapers]);

  const putExam = examTypes.find((et) => et.code.toUpperCase() === 'PUT') || null;
  const putCoverage = putExam
    ? coverage.filter((c) => c.examinationTypeId === putExam.id)
    : coverage;

  const renderSemesterBar = () => (
    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
      {showOtherSemesters ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="exams-semester-filter" className="text-xs font-semibold text-[#4A608A]">
            Viewing semester:
          </label>
          <select
            id="exams-semester-filter"
            value={semesterId}
            onChange={(e) => {
              setSemesterId(e.target.value);
              setQSubjectId('');
              setQUnitId('');
              setPutSubjectId('');
              setPyqSubjectId('');
            }}
            className="h-8.5 rounded-lg border border-[#DCE5F5] bg-white px-2.5 text-xs font-medium text-[#102A66]"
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
              setQSubjectId('');
              setQUnitId('');
              setPutSubjectId('');
              setPyqSubjectId('');
              setShowOtherSemesters(false);
            }}
            className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
          >
            Back to current
          </button>
        </div>
      ) : (
        <>
          <span className="text-xs text-[#4A608A]">
            Auto-filtered to{' '}
            <strong className="text-[#102A66]">
              {profile?.semesterLabel
                ? formatSemesterOptionLabel({
                    label: profile.semesterLabel,
                    assignedGroup: profile.semesterAssignedGroup ?? profile.firstYearGroup,
                  })
                : 'current semester'}
            </strong>
          </span>
          {courseSemesters.length > 1 && (
            <button
              type="button"
              onClick={() => setShowOtherSemesters(true)}
              className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
            >
              Browse another semester
            </button>
          )}
        </>
      )}
    </div>
  );

  const renderPaperCard = (paper: PyqItem, accent: 'put' | 'pyq') => {
    const sizeLabel = formatFileSize(paper.fileSizeBytes);
    const isPutCard = accent === 'put';
    return (
      <article
        key={paper.id}
        className="campus-card flex flex-col justify-between rounded-2xl p-4 sm:p-5"
      >
        <div className="min-w-0">
          <div
            className={`flex items-center gap-2 text-xs font-semibold tabular-nums ${
              isPutCard ? 'text-[#1454E8]' : 'text-[#1D7A41]'
            }`}
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {isPutCard ? 'PUT PDF' : 'PYQ PDF'} · {paper.examYear} ({paper.academicSession})
            </span>
          </div>
          <h3 className="mt-2 font-heading text-sm font-bold text-[#102A66] sm:text-base break-words">
            {paper.title}
          </h3>
          <p className="mt-1 text-xs text-[#4A608A] break-words">
            {paper.subjectCode ? `${paper.subjectCode} · ` : ''}
            {paper.subjectName || 'Subject'}
            {paper.semesterLabel ? ` · ${paper.semesterLabel}` : ''}
          </p>
          {(paper.fileName || sizeLabel) && (
            <p className="mt-1.5 truncate text-[11px] text-[#5A6E94]">
              {paper.fileName || 'Document.pdf'}
              {sizeLabel ? ` · ${sizeLabel}` : ''}
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#102A66]/8 pt-3">
          <button
            type="button"
            onClick={() => void handleOpenPaper(paper)}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#1454E8] hover:bg-[#DCEAFF] cursor-pointer sm:flex-none"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>View PDF</span>
          </button>
          {isSafeDocumentUrl(paper.fileUrl) && (
            <button
              type="button"
              onClick={() => void handleDownloadPaper(paper)}
              disabled={downloadingIds[paper.id] !== undefined}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-bold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              {downloadingIds[paper.id] !== undefined ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span className="tabular-nums">
                    {downloadingIds[paper.id] > 0
                      ? `${downloadingIds[paper.id]}%`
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
          )}
        </div>
      </article>
    );
  };

  const renderQuestionCard = (item: ImportantQuestionItem) => {
    const isOpen = expandedQuestionId === item.id;
    return (
      <article key={item.id} className="campus-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-[#4A608A] tabular-nums break-words">
              <span className="font-semibold text-[#1454E8]">{item.marks} Marks</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="capitalize">{item.difficulty}</span>
              {item.subjectName && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{item.subjectName}</span>
                </>
              )}
              {(item.unitNumber || item.unitTitle) && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{formatUnitLabel(item.unitNumber, item.unitTitle, ' — ')}</span>
                </>
              )}
              {item.askedInYears && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>Asked: {item.askedInYears}</span>
                </>
              )}
            </div>
            <h3 className="mt-2 font-heading text-sm font-semibold leading-snug text-[#102A66] sm:text-base break-words">
              {item.questionText}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => void toggleBookmark(item)}
            aria-label="Bookmark question"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl cursor-pointer ${
              item.isBookmarked
                ? 'bg-[#EAF2FF] text-[#1454E8]'
                : 'text-[#5A6E94] hover:bg-[#F3F7FF]'
            }`}
          >
            <Bookmark className={`h-4.5 w-4.5 ${item.isBookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>

        {item.answerText && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setExpandedQuestionId(isOpen ? null : item.id)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1454E8] hover:underline cursor-pointer"
            >
              {isOpen ? 'Hide verified answer' : 'View verified answer'}
              {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {isOpen && (
              <div className="mt-2.5 rounded-xl bg-[#F8FAFF] p-4 text-sm leading-relaxed text-[#102A66]">
                <div className="whitespace-pre-wrap">{item.answerText}</div>
                {item.explanation && (
                  <p className="mt-2 border-t border-[#102A66]/8 pt-2 text-xs text-[#4A608A]">
                    <strong>Explanation:</strong> {item.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  const moduleTabs: {
    key: ExamModuleKey;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: 'questions',
      label: 'Important Questions',
      subtitle: '2 Marks & 7 Marks',
      icon: HelpCircle,
    },
    {
      key: 'put',
      label: 'PUT Examination',
      subtitle: 'PDF question papers',
      icon: FileText,
    },
    {
      key: 'pyqs',
      label: 'Previous Year Questions',
      subtitle: 'Year-wise PYQ PDFs',
      icon: History,
    },
  ];

  return (
    <CampusShell>
      <div>
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">
          Examinations
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          {academicLine
            ? `${academicLine} · Important Questions, PUT PDFs & Previous Year Questions`
            : 'Important Questions (2 & 7 Marks), PUT Examination PDFs, and Previous Year Questions.'}
        </p>
      </div>

      {/* Exactly Three Examination Modules */}
      <div
        role="tablist"
        aria-label="Examination sections"
        className="mt-4 grid grid-cols-1 gap-2 sm:mt-5 sm:grid-cols-3 sm:gap-2.5"
      >
        {moduleTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectTab(item.key)}
              className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                active
                  ? 'border-[#1454E8] bg-[#1454E8] text-white shadow-[0_10px_24px_-12px_rgba(20,84,232,0.55)]'
                  : 'border-[#DCE5F5] bg-white text-[#102A66] hover:border-[#B8CEF8] hover:bg-[#F8FBFF]'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active ? 'bg-white/20 text-white' : 'bg-[#EAF2FF] text-[#1454E8]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-heading text-sm font-bold leading-snug">
                  {item.label}
                </span>
                <span
                  className={`block truncate text-[11px] leading-tight ${
                    active ? 'text-white/80' : 'text-[#4A608A]'
                  }`}
                >
                  {item.subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : activeTab === 'questions' ? (
        /* ── A. IMPORTANT QUESTIONS (Strictly 2 & 7 Marks Only) ── */
        <div className="mt-5 space-y-5 sm:mt-6">
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-5">
            <div
              className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 ${
                qSubjectId ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
              }`}
            >
              <div className="relative flex min-w-0 items-center lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  value={qQuery}
                  onChange={(e) => setQQuery(e.target.value)}
                  placeholder="Search question keywords..."
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
                />
              </div>

              <select
                value={qSubjectId}
                onChange={(e) => {
                  setQSubjectId(e.target.value);
                  setQUnitId('');
                }}
                aria-label="Filter questions by subject"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              {qSubjectId && (
                <select
                  value={qUnitId}
                  onChange={(e) => setQUnitId(e.target.value)}
                  aria-label="Filter questions by unit"
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
                >
                  <option value="">All Units</option>
                  {qUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {formatUnitLabel(u.unitNumber, u.title, ' — ')}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={qMarks}
                onChange={(e) => setQMarks(e.target.value)}
                aria-label="Filter questions by marks category"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="">All Marks (2 &amp; 7)</option>
                {APPROVED_QUESTION_MARKS.map((m) => (
                  <option key={m} value={m}>
                    {m} Marks Questions
                  </option>
                ))}
              </select>

              <select
                value={qDifficulty}
                onChange={(e) => setQDifficulty(e.target.value)}
                aria-label="Filter questions by difficulty"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="all">Any Difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            {renderSemesterBar()}

            {/* Marks Category Quick Tabs (Strictly 2 & 7 Marks Only) */}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[#102A66]/8 pt-3">
              <button
                type="button"
                onClick={() => setQMarks('')}
                className={`min-h-[34px] rounded-xl px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  !qMarks
                    ? 'bg-[#1454E8] text-white shadow-xs'
                    : 'border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF]'
                }`}
              >
                All Questions
              </button>
              {APPROVED_QUESTION_MARKS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setQMarks(String(m))}
                  className={`min-h-[34px] rounded-xl px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    qMarks === String(m)
                      ? 'bg-[#1454E8] text-white shadow-xs'
                      : 'border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF]'
                  }`}
                >
                  {m} Marks Questions
                </button>
              ))}
            </div>
          </section>

          <div className="space-y-6">
            {loadingQuestions ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                ))}
              </div>
            ) : questions.length === 0 ? (
              <EmptyState
                title="No verified 2-mark or 7-mark questions published yet"
                description="Verified 2-mark and 7-mark questions for your semester will appear here once published."
                actionLabel={isAdmin ? 'Open Admin Console' : undefined}
                onAction={isAdmin ? () => navigate('/admin') : undefined}
              />
            ) : (
              <>
                {(!qMarks || qMarks === '2') && twoMarkQuestions.length > 0 && (
                  <section aria-labelledby="two-marks-heading" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#DCE5F5] pb-2">
                      <h2 id="two-marks-heading" className="font-heading text-base font-bold text-[#102A66]">
                        2 Marks Questions
                      </h2>
                      <span className="text-xs font-semibold text-[#1454E8] tabular-nums">
                        {twoMarkQuestions.length} {twoMarkQuestions.length === 1 ? 'question' : 'questions'}
                      </span>
                    </div>
                    <div className="space-y-3">{twoMarkQuestions.map(renderQuestionCard)}</div>
                  </section>
                )}

                {(!qMarks || qMarks === '7') && sevenMarkQuestions.length > 0 && (
                  <section aria-labelledby="seven-marks-heading" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#DCE5F5] pb-2">
                      <h2 id="seven-marks-heading" className="font-heading text-base font-bold text-[#102A66]">
                        7 Marks Questions
                      </h2>
                      <span className="text-xs font-semibold text-[#1454E8] tabular-nums">
                        {sevenMarkQuestions.length} {sevenMarkQuestions.length === 1 ? 'question' : 'questions'}
                      </span>
                    </div>
                    <div className="space-y-3">{sevenMarkQuestions.map(renderQuestionCard)}</div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      ) : activeTab === 'put' ? (
        /* ── B. PUT EXAMINATION (PDF-Only, NO marks categories) ── */
        <div className="mt-5 space-y-5 sm:mt-6 sm:space-y-6">
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold text-[#102A66] sm:text-xl">
                  {putExam?.name || 'PUT (Pre-University Test)'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
                  {putExam?.description ||
                    'Download and view uploaded Pre-University Test PDF question papers.'}
                </p>
              </div>
              <div className="shrink-0 rounded-2xl bg-[#EAF2FF] px-4 py-2.5 text-[#1454E8]">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <FileText className="h-3.5 w-3.5" /> Uploaded PDFs
                </div>
                <div className="mt-0.5 font-heading text-2xl font-bold text-[#102A66] tabular-nums">
                  {putPapers.length}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
              <div className="relative flex min-w-0 items-center lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  value={putQuery}
                  onChange={(e) => setPutQuery(e.target.value)}
                  placeholder="Search PUT PDF title or subject..."
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
                />
              </div>

              <select
                value={putSubjectId}
                onChange={(e) => setPutSubjectId(e.target.value)}
                aria-label="Filter PUT PDFs by subject"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                value={putYear}
                onChange={(e) => setPutYear(e.target.value)}
                placeholder="Exam Year (e.g. 2025)"
                aria-label="Filter PUT PDFs by year"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] tabular-nums"
              />
            </div>

            {renderSemesterBar()}
          </section>

          <section aria-label="PUT Examination PDF Papers">
            {loadingPutPapers ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-40 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                ))}
              </div>
            ) : putPapers.length === 0 ? (
              <EmptyState
                title="No PUT PDF question papers uploaded yet"
                description="Published PUT question paper PDFs for your semester will appear here once uploaded."
                actionLabel={isAdmin ? 'Open Admin Console' : undefined}
                onAction={isAdmin ? () => navigate('/admin') : undefined}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {putPapers.map((paper) => renderPaperCard(paper, 'put'))}
              </div>
            )}
          </section>

          {/* PUT Examination Schedule */}
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 shrink-0 text-[#1454E8]" />
              <h3 className="font-heading text-base font-bold text-[#102A66] sm:text-lg">
                PUT Examination Schedule
              </h3>
            </div>

            <div className="mt-4">
              {loadingExamsMeta ? (
                <div className="h-20 animate-pulse rounded-xl bg-[#EAF2FF]/60" />
              ) : putCoverage.length > 0 ? (
                <div className="divide-y divide-[#102A66]/8">
                  {putCoverage.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="font-heading text-sm font-bold text-[#102A66] break-words">
                          {item.subjectName}
                        </div>
                        <div className="text-xs text-[#4A608A] break-words">
                          {item.subjectCode}
                          {item.durationMinutes ? ` · ${item.durationMinutes} min` : ''}
                          {item.notes ? ` · ${item.notes}` : ''}
                        </div>
                      </div>
                      <div className="shrink-0 text-xs font-semibold text-[#1454E8] tabular-nums">
                        {item.examDate
                          ? `${item.examDate}${item.examTime ? ` · ${item.examTime}` : ''}`
                          : 'Schedule TBA'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No PUT examination schedule published yet"
                  description="Official PUT exam dates and timings will appear here once published by your college administrators."
                />
              )}
            </div>
          </section>
        </div>
      ) : (
        /* ── C. PREVIOUS YEAR QUESTIONS (PYQ — PDF-only, organized by Semester, Subject, Year) ── */
        <div className="mt-5 space-y-5 sm:mt-6 sm:space-y-6">
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold text-[#102A66] sm:text-xl">
                  Previous Year Questions (PYQ)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
                  PDF question papers organized by semester, subject, and examination year.
                </p>
              </div>
              <div className="shrink-0 rounded-2xl bg-[#E9F9EE] px-4 py-2.5 text-[#1D7A41]">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <History className="h-3.5 w-3.5" /> Available Papers
                </div>
                <div className="mt-0.5 font-heading text-2xl font-bold text-[#102A66] tabular-nums">
                  {pyqPapers.length}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
              <div className="relative flex min-w-0 items-center lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  value={pyqQuery}
                  onChange={(e) => setPyqQuery(e.target.value)}
                  placeholder="Search PYQ title or subject..."
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
                />
              </div>

              <select
                value={pyqSubjectId}
                onChange={(e) => setPyqSubjectId(e.target.value)}
                aria-label="Filter PYQs by subject"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              {availablePyqYears.length > 0 ? (
                <select
                  value={pyqYear}
                  onChange={(e) => setPyqYear(e.target.value)}
                  aria-label="Filter PYQs by examination year"
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] tabular-nums"
                >
                  <option value="">All Years</option>
                  {availablePyqYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="number"
                  value={pyqYear}
                  onChange={(e) => setPyqYear(e.target.value)}
                  placeholder="Exam Year (e.g. 2025)"
                  aria-label="Filter PYQs by examination year"
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] tabular-nums"
                />
              )}
            </div>

            {renderSemesterBar()}
          </section>

          <section aria-label="PYQ PDF Archive">
            {loadingPyqs ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-40 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                ))}
              </div>
            ) : groupedPyqsByYear.length === 0 ? (
              <EmptyState
                title="No previous year question papers uploaded yet"
                description="Published PYQ PDFs organized by semester, subject, and examination year will appear here."
                actionLabel={isAdmin ? 'Open Admin Console' : undefined}
                onAction={isAdmin ? () => navigate('/admin') : undefined}
              />
            ) : (
              <div className="space-y-6">
                {groupedPyqsByYear.map(([year, items]) => (
                  <section key={year} aria-labelledby={`pyq-year-${year}`} className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#DCE5F5] pb-2">
                      <h3
                        id={`pyq-year-${year}`}
                        className="font-heading text-base font-bold text-[#102A66] tabular-nums"
                      >
                        {year}
                      </h3>
                      <span className="text-xs font-semibold text-[#1D7A41] tabular-nums">
                        {items.length} {items.length === 1 ? 'paper' : 'papers'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {items.map((paper) => renderPaperCard(paper, 'pyq'))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <PdfViewerModal
        open={Boolean(activePaper)}
        onClose={() => setActivePaper(null)}
        itemType="pyq"
        id={activePaper?.id || 0}
        title={activePaper?.title || ''}
        subtitle={
          activePaper
            ? `${activePaper.subjectName || ''}${activePaper.semesterLabel ? ` · ${activePaper.semesterLabel}` : ''} · ${activePaper.examYear} (${activePaper.academicSession})`
            : ''
        }
        fileUrl={activePaper?.fileUrl}
        fileName={activePaper?.fileName}
      />
    </CampusShell>
  );
};
