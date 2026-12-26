import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Download, Eye, FileText, Search } from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  filterApprovedExamTypes,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  type ExamCoverageItem,
  type ExaminationType,
  type PyqItem,
  type SubjectItem,
} from '../lib/types.ts';

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExamsPage: React.FC = () => {
  const { profile, academicTree, academicVersion, isAdmin } = useAuth();
  const navigate = useNavigate();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const defaultSemesterId = profile?.semesterId ? String(profile.semesterId) : '';
  const [params] = useSearchParams();

  const [examTypes, setExamTypes] = useState<ExaminationType[]>([]);
  const [coverage, setCoverage] = useState<ExamCoverageItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<number>(0);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [papers, setPapers] = useState<PyqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPapers, setLoadingPapers] = useState(false);

  const [showOtherSemesters, setShowOtherSemesters] = useState(false);
  const [semesterId, setSemesterId] = useState(defaultSemesterId);
  const [subjectId, setSubjectId] = useState('');
  const [examYear, setExamYear] = useState('');
  const [q, setQ] = useState('');
  const [activePaper, setActivePaper] = useState<PyqItem | null>(null);

  const courseSemesters = useMemo(
    () =>
      (academicTree?.semesters || [])
        .filter((s) => !profile?.courseId || s.courseId === profile.courseId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [academicTree, profile?.courseId],
  );

  useEffect(() => {
    setSemesterId(profile?.semesterId ? String(profile.semesterId) : '');
    setShowOtherSemesters(false);
    setSubjectId('');
    setActivePaper(null);
  }, [profileScopeKey, academicVersion, profile?.semesterId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPapers([]);
    (async () => {
      try {
        const res = await apiRequest<{
          examinationTypes: ExaminationType[];
          coverage: ExamCoverageItem[];
        }>('/api/exams', { cache: 'no-store' });
        if (!active) return;
        const approvedExamTypes = filterApprovedExamTypes(res.examinationTypes || []);
        setExamTypes(approvedExamTypes);
        setCoverage(res.coverage || []);

        const requestedCode = params.get('code')?.toUpperCase();
        const requestedId = Number(params.get('examTypeId'));
        const matched =
          (requestedCode
            ? approvedExamTypes.find((e) => e.code.toUpperCase() === requestedCode)
            : undefined) ||
          (requestedId
            ? approvedExamTypes.find((e) => e.id === requestedId)
            : undefined) ||
          approvedExamTypes[0];

        setSelectedExamId(matched ? matched.id : 0);
      } catch {
        if (active) {
          setExamTypes([]);
          setCoverage([]);
          setSelectedExamId(0);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [params, profileScopeKey, academicVersion]);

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

  useEffect(() => {
    if (!selectedExamId || !profileComplete) {
      setPapers([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingPapers(true);
      try {
        const qs = new URLSearchParams();
        qs.set('examTypeId', String(selectedExamId));
        if (semesterId) qs.set('semesterId', semesterId);
        if (subjectId) qs.set('subjectId', subjectId);
        if (examYear.trim()) qs.set('examYear', examYear.trim());
        if (q.trim()) qs.set('q', q.trim());
        const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/pyqs?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (active) setPapers(res.pyqs || []);
      } catch {
        if (active) setPapers([]);
      } finally {
        if (active) setLoadingPapers(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [selectedExamId, semesterId, subjectId, examYear, q, profileComplete, profileScopeKey, academicVersion]);

  const handleOpenPaper = async (paper: PyqItem) => {
    setActivePaper(paper);
    try {
      await apiRequest(`/api/pyqs/${paper.id}/view`, { method: 'POST' });
    } catch {
      // non-blocking
    }
  };

  const handleDownloadPaper = async (paper: PyqItem) => {
    if (!paper.fileUrl) return;
    try {
      await apiRequest(`/api/pyqs/${paper.id}/download`, { method: 'POST' });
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

  const activeExam = examTypes.find((e) => e.id === selectedExamId) || null;
  const activeCoverage = coverage.filter((c) => c.examinationTypeId === selectedExamId);
  const isPut = activeExam?.code.toUpperCase() === 'PUT';

  return (
    <CampusShell>
      <div>
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">
          PUT & External Examinations
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          Official PDF question papers organized by semester, subject, and examination type.
        </p>
      </div>

      {/* Exam Type Segmented Tabs: PUT and External Only */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:mt-5 sm:flex sm:flex-wrap">
        {examTypes.map((et) => (
          <button
            key={et.id}
            type="button"
            onClick={() => {
              setSelectedExamId(et.id);
              setSubjectId('');
            }}
            className={`min-h-[42px] rounded-xl px-4 py-2.5 text-left text-xs font-bold transition cursor-pointer sm:px-5 sm:text-center sm:text-sm ${
              selectedExamId === et.id
                ? 'bg-[#1454E8] text-white shadow-sm'
                : 'border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF]'
            }`}
          >
            {et.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-5 h-48 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
      ) : !profileComplete ? (
        <IncompleteProfileCard />
      ) : activeExam ? (
        <div className="mt-5 space-y-5 sm:mt-6 sm:space-y-6">
          {/* Exam Header Card */}
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold text-[#102A66] sm:text-xl break-words">
                  {activeExam.name}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
                  {activeExam.description ||
                    (isPut
                      ? 'Download and view uploaded Pre-University Test PDF question papers.'
                      : 'Download and view uploaded External Semester Examination PDF question papers.')}
                </p>
              </div>
              <div className={`shrink-0 rounded-2xl px-4 py-2.5 ${isPut ? 'bg-[#EAF2FF] text-[#1454E8]' : 'bg-[#E9F9EE] text-[#1D7A41]'}`}>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <FileText className="h-3.5 w-3.5" /> Uploaded PDFs
                </div>
                <div className="mt-0.5 font-heading text-2xl font-bold text-[#102A66] tabular-nums">
                  {papers.length}
                </div>
              </div>
            </div>

            {/* Filters: Search, Subject, Year, Semester (NO marks filters) */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
              <div className="relative flex min-w-0 items-center lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={`Search ${isPut ? 'PUT' : 'External'} PDF title or subject...`}
                  className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
                />
              </div>

              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                aria-label="Filter PDFs by subject"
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
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                placeholder="Exam Year (e.g. 2025)"
                aria-label="Filter PDFs by year"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] tabular-nums"
              />
            </div>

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
                      setSubjectId('');
                    }}
                    className="h-8.5 rounded-lg border border-[#DCE5F5] bg-white px-2.5 text-xs font-medium text-[#102A66]"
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
                    className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
                  >
                    Back to current
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-xs text-[#4A608A]">
                    Auto-filtered to <strong className="text-[#102A66]">{profile?.semesterLabel || 'current semester'}</strong>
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
          </section>

          {/* Uploaded PDFs List */}
          <section aria-label={`${activeExam.name} PDF Papers`}>
            {loadingPapers ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-40 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                ))}
              </div>
            ) : papers.length === 0 ? (
              <EmptyState
                title={`No ${isPut ? 'PUT' : 'External'} PDF question papers uploaded yet`}
                description={`Administrators can upload ${isPut ? 'PUT' : 'External'} question paper PDFs from the Admin Console.`}
                actionLabel={isAdmin ? 'Open Admin Console' : undefined}
                onAction={isAdmin ? () => navigate('/admin') : undefined}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {papers.map((paper) => {
                  const sizeLabel = formatFileSize(paper.fileSizeBytes);
                  return (
                    <article
                      key={paper.id}
                      className="campus-card flex flex-col justify-between rounded-2xl p-4 sm:p-5"
                    >
                      <div className="min-w-0">
                        <div className={`flex items-center gap-2 text-xs font-semibold tabular-nums ${isPut ? 'text-[#1454E8]' : 'text-[#1D7A41]'}`}>
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="truncate">
                            {isPut ? 'PUT PDF' : 'External PDF'} · {paper.examYear} ({paper.academicSession})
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
                          onClick={() => handleOpenPaper(paper)}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#1454E8] hover:bg-[#DCEAFF] cursor-pointer sm:flex-none"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View PDF</span>
                        </button>
                        {paper.fileUrl && (
                          <button
                            type="button"
                            onClick={() => handleDownloadPaper(paper)}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-bold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer sm:flex-none"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Official Schedule & Unit Coverage (No Marks Displayed) */}
          <section className="campus-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 shrink-0 text-[#1454E8]" />
              <h3 className="font-heading text-base font-bold text-[#102A66] sm:text-lg">
                Examination Schedule
              </h3>
            </div>

            <div className="mt-4">
              {activeCoverage.length > 0 ? (
                <div className="divide-y divide-[#102A66]/8">
                  {activeCoverage.map((item) => (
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
                  title={`No ${activeExam.name} schedule published yet`}
                  description="Official exam dates and timings will appear here once published by your university or college administrators."
                />
              )}
            </div>
          </section>
        </div>
      ) : (
        <EmptyState
          title="No examination categories available"
          description="Set up your university in your profile to load PUT and External examinations."
        />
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
