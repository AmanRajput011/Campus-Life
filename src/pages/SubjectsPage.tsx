import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  HelpCircle,
  Settings,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatAcademicProfileLine,
  getCleanUnitTitle,
  getFirstYearGroupLabel,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  isFirstYearContext,
  resolveSubjectCategory,
  type SubjectItem,
} from '../lib/types.ts';

const CATEGORY_TEXT: Record<'branch' | 'common' | 'elective', string> = {
  branch: 'Core Subject',
  common: 'Common Subject',
  elective: 'Elective Subject',
};

export const SubjectsPage: React.FC = () => {
  const { profile, academicTree, academicVersion, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(
    params.get('selected') ? Number(params.get('selected')) : null,
  );
  const [detail, setDetail] = useState<SubjectItem | null>(null);

  useEffect(() => {
    setExpandedId(params.get('selected') ? Number(params.get('selected')) : null);
    setDetail(null);
  }, [profileScopeKey, academicVersion, params]);

  useEffect(() => {
    if (!profileComplete) {
      setSubjects([]);
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await apiRequest<{ subjects: SubjectItem[] }>('/api/subjects', {
          cache: 'no-store',
        });
        if (active) setSubjects(res.subjects);
      } catch {
        if (active) setSubjects([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion]);

  useEffect(() => {
    if (!expandedId) {
      setDetail(null);
      return;
    }
    let active = true;
    apiRequest<{ subject: SubjectItem }>(`/api/subjects/${expandedId}`)
      .then((res) => active && setDetail(res.subject))
      .catch(() => active && setDetail(null));
    return () => {
      active = false;
    };
  }, [expandedId, profileScopeKey]);

  return (
    <CampusShell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">Subjects & Syllabus</h1>
          <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
            {academicLine
              ? `Showing verified subjects for ${academicLine}.`
              : 'Complete your academic profile to view subjects assigned to your semester.'}
          </p>
        </div>

        <Link
          to="/profile#academic"
          className="inline-flex h-9 self-start shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] whitespace-nowrap sm:self-auto sm:h-10 sm:px-4"
        >
          <Settings className="h-3.5 w-3.5 shrink-0" />
          <span>Update Academic Profile</span>
        </Link>
      </div>

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
      <div className="mt-4 space-y-3 sm:mt-5 sm:space-y-3.5">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
            ))}
          </div>
        ) : subjects.length === 0 ? (
          <EmptyState
            title="No subjects published for your selected semester"
            description="Only subjects assigned to your university, course, branch, year, and semester appear here. You can update your academic profile in Profile Settings or check back once faculty publish syllabus details."
            actionLabel={isAdmin ? 'Manage Subjects in Admin' : 'Open Profile Settings'}
            onAction={() => {
              navigate(isAdmin ? '/admin' : '/profile');
            }}
          />
        ) : (
          subjects.map((subject) => {
            const isOpen = expandedId === subject.id;
            const categoryLabel = CATEGORY_TEXT[resolveSubjectCategory(subject)];
            return (
              <div key={subject.id} className="campus-card overflow-hidden rounded-2xl border border-[#DCE5F5] bg-white">
                <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold sm:text-xs">
                      <span className="font-mono font-bold text-[#1955DC]">{subject.code}</span>
                      <span className="text-[#8DA2C6]" aria-hidden="true">·</span>
                      <span className="text-[#4A608A]">{categoryLabel}</span>
                      {subject.yearNumber === 1 && getFirstYearGroupLabel(subject.firstYearGroup) && (
                        <>
                          <span className="text-[#8DA2C6]" aria-hidden="true">·</span>
                          <span className="text-[#1955DC]">
                            {getFirstYearGroupLabel(subject.firstYearGroup)}
                          </span>
                        </>
                      )}
                      {subject.semesterLabel && (
                        <>
                          <span className="text-[#8DA2C6]" aria-hidden="true">·</span>
                          <span className="text-[#4A608A]">{subject.semesterLabel}</span>
                        </>
                      )}
                      {subject.credits ? (
                        <>
                          <span className="text-[#8DA2C6]" aria-hidden="true">·</span>
                          <span className="text-[#4A608A] tabular-nums">{subject.credits} Credits</span>
                        </>
                      ) : null}
                    </div>
                    <h2 className="mt-1 font-heading text-[15px] font-bold leading-snug text-[#102A66] sm:text-base break-words">
                      {subject.name}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-medium text-[#4A608A] tabular-nums sm:text-xs">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-[#1955DC]" />
                        {subject.materialCount ?? 0} Notes
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="h-3.5 w-3.5 text-[#D97706]" />
                        {subject.questionCount ?? 0} Imp Qs
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 text-[#16A34A]" />
                        {subject.pyqCount ?? 0} PYQs
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/materials?subjectId=${subject.id}`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-semibold text-white transition hover:bg-[#0E3EB5] sm:flex-initial"
                    >
                      Notes <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : subject.id)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-xs font-semibold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1955DC] cursor-pointer sm:flex-initial"
                    >
                      Units {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {isOpen && detail && detail.id === subject.id && (
                  <div className="border-t border-[#102A66]/8 bg-[#F8FAFF] px-4 py-4 sm:px-5">
                    {detail.units && detail.units.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {detail.units.map((u) => {
                          const cleanTitle = getCleanUnitTitle(u.unitNumber, u.title);
                          return (
                          <div key={u.id} className="rounded-xl border border-[#102A66]/8 bg-white p-3.5">
                            <div className="text-xs font-semibold text-[#1454E8]">
                              Unit {u.unitNumber}
                            </div>
                            {cleanTitle && (
                              <div className="mt-0.5 font-heading text-sm font-bold text-[#102A66]">
                                {cleanTitle}
                              </div>
                            )}
                            {u.topics.length > 0 && (
                              <ul className="mt-2 space-y-1 text-xs text-[#4A608A]">
                                {u.topics.map((t) => (
                                  <li key={t.id}>• {t.title}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#4A608A]">No syllabus units added for this subject yet.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      )}
    </CampusShell>
  );
};
