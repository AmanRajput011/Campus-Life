import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, FileText, Search } from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  filterApprovedExamTypes,
  formatAcademicProfileLine,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  type PyqItem,
  type SubjectItem,
} from '../lib/types.ts';

export const PyqsPage: React.FC = () => {
  const { profile, academicTree, academicVersion } = useAuth();
  const [params] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);
  const defaultSemesterId = profile?.semesterId ? String(profile.semesterId) : '';

  const [pyqs, setPyqs] = useState<PyqItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [showOtherSemesters, setShowOtherSemesters] = useState(false);
  const [semesterId, setSemesterId] = useState(defaultSemesterId);
  const [subjectId, setSubjectId] = useState('');
  const [examTypeId, setExamTypeId] = useState(params.get('examTypeId') || '');
  const [examYear, setExamYear] = useState('');
  const [activePaper, setActivePaper] = useState<PyqItem | null>(null);

  const courseSemesters = useMemo(
    () =>
      (academicTree?.semesters || [])
        .filter((s) => !profile?.courseId || s.courseId === profile.courseId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [academicTree, profile?.courseId],
  );

  const universityExamTypes = filterApprovedExamTypes(
    (academicTree?.examinationTypes || []).filter(
      (et) => !profile?.universityId || et.universityId === profile.universityId,
    ),
  );

  useEffect(() => {
    setSemesterId(profile?.semesterId ? String(profile.semesterId) : '');
    setShowOtherSemesters(false);
    setSubjectId('');
    setExamTypeId(params.get('examTypeId') || '');
    setActivePaper(null);
  }, [profileScopeKey, academicVersion, params, profile?.semesterId]);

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
      .then((res) => active && setSubjects(res.subjects))
      .catch(() => active && setSubjects([]));
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion, semesterId]);

  useEffect(() => {
    if (!profileComplete) {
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
        if (examYear) qs.set('examYear', examYear);
        const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/pyqs?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (active) setPyqs(res.pyqs);
      } catch {
        if (active) setPyqs([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, semesterId, subjectId, examTypeId, examYear, profileComplete, profileScopeKey, academicVersion]);

  const handleOpenPaper = async (paper: PyqItem) => {
    setActivePaper(paper);
    try {
      await apiRequest(`/api/pyqs/${paper.id}/view`, { method: 'POST' });
    } catch {
      // non-blocking
    }
  };

  return (
    <CampusShell>
      <div>
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">
          Previous-Year Question Papers
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          {academicLine
            ? academicLine
            : 'Browse verified university question papers organized by year, session, semester, and exam type.'}
        </p>
      </div>

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <>
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
        <div className="relative flex min-w-0 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search paper title..."
            className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
          />
        </div>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
          ))}
        </select>
        <select
          value={examTypeId}
          onChange={(e) => setExamTypeId(e.target.value)}
          className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
        >
          <option value="">All Exam Types</option>
          {universityExamTypes.map((et) => (
            <option key={et.id} value={et.id}>{et.name}</option>
          ))}
        </select>
        <input
          type="number"
          value={examYear}
          onChange={(e) => setExamYear(e.target.value)}
          placeholder="Exam Year (e.g. 2024)"
          className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66] tabular-nums"
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        {showOtherSemesters ? (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="pyqs-semester-filter" className="text-xs font-semibold text-[#4A608A]">
              Viewing semester:
            </label>
            <select
              id="pyqs-semester-filter"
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

      <div className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
            ))}
          </div>
        ) : pyqs.length === 0 ? (
          <EmptyState
            title="No previous-year question papers uploaded yet"
            description="Verified PYQ PDFs will appear here once published by your university or college administrators."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pyqs.map((paper) => (
              <article key={paper.id} className="campus-card flex flex-col justify-between rounded-2xl p-4 sm:p-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1D7A41] tabular-nums">
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="truncate">{paper.examYear} · {paper.academicSession}</span>
                  </div>
                  <h2 className="mt-2 font-heading text-sm font-bold text-[#102A66] sm:text-base break-words">
                    {paper.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#4A608A] break-words">
                    {paper.subjectCode ? `${paper.subjectCode} · ` : ''}
                    {paper.subjectName || 'Subject'}
                    {paper.examTypeName ? ` · ${paper.examTypeName}` : ''}
                  </p>
                </div>

                <div className="mt-4 flex justify-end border-t border-[#102A66]/8 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenPaper(paper)}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#EAF2FF] px-4 text-xs font-bold text-[#1454E8] hover:bg-[#DCEAFF] cursor-pointer sm:w-auto"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open Paper</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
        </>
      )}

      <PdfViewerModal
        open={Boolean(activePaper)}
        onClose={() => setActivePaper(null)}
        itemType="pyq"
        id={activePaper?.id || 0}
        title={activePaper?.title || ''}
        subtitle={
          activePaper
            ? `${activePaper.subjectName || ''} · ${activePaper.examYear} (${activePaper.academicSession})`
            : ''
        }
        fileUrl={activePaper?.fileUrl}
        fileName={activePaper?.fileName}
      />
    </CampusShell>
  );
};
