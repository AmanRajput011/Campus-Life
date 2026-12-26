import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  APPROVED_QUESTION_MARKS,
  formatAcademicProfileLine,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  isApprovedQuestionMarks,
  type ImportantQuestionItem,
  type SubjectItem,
  type SubjectUnit,
} from '../lib/types.ts';

function normalizeMarksParam(raw: string | null): string {
  if (!raw) return '';
  const num = Number(raw);
  return isApprovedQuestionMarks(num) ? String(num) : '';
}

export const QuestionsPage: React.FC = () => {
  const { profile, academicTree, academicVersion, isAdmin, showToast } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);

  const [questions, setQuestions] = useState<ImportantQuestionItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [units, setUnits] = useState<SubjectUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [subjectId, setSubjectId] = useState(params.get('subjectId') || '');
  const [unitId, setUnitId] = useState(params.get('unitId') || '');
  const [marks, setMarks] = useState(() => normalizeMarksParam(params.get('marks')));
  const [difficulty, setDifficulty] = useState('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    setSubjectId(params.get('subjectId') || '');
    setUnitId(params.get('unitId') || '');
    setMarks(normalizeMarksParam(params.get('marks')));
    setExpandedId(null);
  }, [profileScopeKey, academicVersion, params]);

  useEffect(() => {
    if (!profileComplete) {
      setSubjects([]);
      return;
    }
    let active = true;
    apiRequest<{ subjects: SubjectItem[] }>('/api/subjects', { cache: 'no-store' })
      .then((res) => active && setSubjects(res.subjects))
      .catch(() => active && setSubjects([]));
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion]);

  useEffect(() => {
    if (!profileComplete || !subjectId) {
      setUnits([]);
      return;
    }
    let active = true;
    apiRequest<{ subject: SubjectItem }>(`/api/subjects/${subjectId}`, { cache: 'no-store' })
      .then((res) => active && setUnits(res.subject.units || []))
      .catch(() => active && setUnits([]));
    return () => {
      active = false;
    };
  }, [profileComplete, subjectId]);

  useEffect(() => {
    if (!profileComplete) {
      setQuestions([]);
      setLoading(false);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (q.trim()) qs.set('q', q.trim());
        if (subjectId) qs.set('subjectId', subjectId);
        if (unitId) qs.set('unitId', unitId);
        if (marks && isApprovedQuestionMarks(Number(marks))) qs.set('marks', marks);
        if (difficulty !== 'all') qs.set('difficulty', difficulty);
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
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, subjectId, unitId, marks, difficulty, profileComplete, profileScopeKey, academicVersion]);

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

  const twoMarkQuestions = questions.filter((item) => item.marks === 2);
  const sevenMarkQuestions = questions.filter((item) => item.marks === 7);

  const renderQuestionCard = (item: ImportantQuestionItem) => {
    const isOpen = expandedId === item.id;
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
              {item.unitTitle && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{item.unitTitle}</span>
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
            onClick={() => toggleBookmark(item)}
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
              onClick={() => setExpandedId(isOpen ? null : item.id)}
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

  return (
    <CampusShell>
      <div>
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">Important Questions</h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          {academicLine
            ? `${academicLine} · 2 Marks & 7 Marks Questions`
            : 'Subject-wise and unit-wise 2-mark and 7-mark important questions.'}
        </p>
      </div>

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <>
          {/* Filters */}
          <div className={`mt-4 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3 ${subjectId ? 'lg:grid-cols-6' : 'lg:grid-cols-5'}`}>
            <div className="relative flex min-w-0 items-center lg:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search question keywords..."
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white pl-10 pr-3 text-sm text-[#102A66]"
              />
            </div>

            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setUnitId('');
              }}
              aria-label="Filter by subject"
              className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>

            {subjectId && (
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                aria-label="Filter by unit"
                className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
              >
                <option value="">All Units</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>Unit {u.unitNumber}: {u.title}</option>
                ))}
              </select>
            )}

            <select
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
              aria-label="Filter by marks category"
              className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
            >
              <option value="">All Marks (2 & 7)</option>
              {APPROVED_QUESTION_MARKS.map((m) => (
                <option key={m} value={m}>{m} Marks Questions</option>
              ))}
            </select>

            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              aria-label="Filter by difficulty"
              className="h-10.5 w-full min-w-0 rounded-xl border border-[#DCE5F5] bg-white px-3 text-sm text-[#102A66]"
            >
              <option value="all">Any Difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          {/* Marks Category Quick Tabs (Strictly 2 Marks & 7 Marks Only) */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMarks('')}
              className={`min-h-[36px] rounded-xl px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                !marks ? 'bg-[#1454E8] text-white shadow-xs' : 'border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF]'
              }`}
            >
              All Questions
            </button>
            {APPROVED_QUESTION_MARKS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMarks(String(m))}
                className={`min-h-[36px] rounded-xl px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  marks === String(m)
                    ? 'bg-[#1454E8] text-white shadow-xs'
                    : 'border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF]'
                }`}
              >
                {m} Marks Questions
              </button>
            ))}
          </div>

          {/* Two-Category Question Sections: 2 Marks Questions & 7 Marks Questions */}
          <div className="mt-6 space-y-6">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
                ))}
              </div>
            ) : questions.length === 0 ? (
              <EmptyState
                title="No verified 2-mark or 7-mark questions published yet"
                description="Faculty and administrators can add 2-mark and 7-mark questions individually or import them from the Admin Console."
                actionLabel={isAdmin ? 'Open Admin Console' : undefined}
                onAction={isAdmin ? () => navigate('/admin') : undefined}
              />
            ) : (
              <>
                {(!marks || marks === '2') && twoMarkQuestions.length > 0 && (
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

                {(!marks || marks === '7') && sevenMarkQuestions.length > 0 && (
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
        </>
      )}
    </CampusShell>
  );
};
