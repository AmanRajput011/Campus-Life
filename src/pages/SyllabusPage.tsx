import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, FileText, GraduationCap, Settings } from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { StudySectionNav } from '../components/study/StudySectionNav.tsx';
import { MascotImage } from '../components/ui/MascotImage.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  formatAcademicProfileLine,
  getProfileScopeKey,
  getYearSemesterRangeLabel,
  hasCompleteAcademicProfile,
  type StudyMaterialItem,
} from '../lib/types.ts';

type SyllabusMode = 'course' | 'year';

function isSafeFileUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('/api/files/') || url.startsWith('https://') || url.startsWith('http://');
}

export const SyllabusPage: React.FC = () => {
  const { profile, academicTree, academicVersion, showToast } = useAuth();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);
  const academicLine = formatAcademicProfileLine(profile);

  const [syllabusMode, setSyllabusMode] = useState<SyllabusMode>('course');
  const [syllabi, setSyllabi] = useState<StudyMaterialItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeDoc, setActiveDoc] = useState<StudyMaterialItem | null>(null);

  const currentYear = useMemo(
    () => (academicTree?.academicYears || []).find((y) => y.id === profile?.academicYearId) || null,
    [academicTree, profile?.academicYearId],
  );

  // Reset open preview when academic profile updates
  useEffect(() => {
    setActiveDoc(null);
  }, [profileScopeKey, academicVersion]);

  // Load published syllabus PDFs strictly scoped to authenticated student's saved profile
  useEffect(() => {
    if (!profileComplete) {
      setSyllabi([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    apiRequest<{ syllabi: StudyMaterialItem[]; profileIncomplete?: boolean }>(
      `/api/syllabus?mode=${syllabusMode}`,
      { cache: 'no-store' },
    )
      .then((res) => {
        if (!active) return;
        setSyllabi(res.syllabi || []);
      })
      .catch(() => {
        if (!active) return;
        setSyllabi([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [syllabusMode, profileComplete, profileScopeKey, academicVersion]);

  const handleOpenDoc = async (item: StudyMaterialItem) => {
    setActiveDoc(item);
    try {
      const res = await apiRequest<{ material: StudyMaterialItem }>(`/api/materials/${item.id}`);
      if (res?.material) setActiveDoc(res.material);
    } catch {
      // keep preview item from list
    }
  };

  const handleDownload = async (item: StudyMaterialItem) => {
    if (!isSafeFileUrl(item.fileUrl) || !item.fileUrl) {
      showToast('No downloadable PDF is attached to this syllabus yet.', 'info');
      return;
    }
    try {
      await apiRequest(`/api/materials/${item.id}/download`, { method: 'POST' });
    } catch {
      // non-blocking counter
    }
    const anchor = document.createElement('a');
    anchor.href = item.fileUrl;
    anchor.download = item.fileName || `${item.title}.pdf`;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const summaryItems = [
    { label: 'University', value: profile?.universityName || null },
    { label: 'Degree / Course', value: profile?.courseShortName || profile?.courseName || null },
    ...(profile?.branchShortName || profile?.branchName
      ? [{ label: 'Branch', value: profile?.branchShortName || profile?.branchName || null }]
      : []),
    ...(syllabusMode === 'year'
      ? [
          {
            label: 'Academic Year',
            value:
              profile?.yearLabel
                ? `${profile.yearLabel}${
                    getYearSemesterRangeLabel(currentYear?.yearNumber)
                      ? ` (${getYearSemesterRangeLabel(currentYear?.yearNumber)})`
                      : ''
                  }`
                : null,
          },
        ]
      : []),
  ].filter((item) => Boolean(item.value));

  return (
    <CampusShell>
      {/* Page Heading */}
      <div className="min-w-0">
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">
          Academic Syllabus
        </h1>
        <p className="mt-0.5 text-xs text-[#4A608A] sm:text-sm">
          {academicLine
            ? academicLine
            : 'Complete your academic profile to automatically load your official syllabus.'}
        </p>
      </div>

      {/* Study Section Navigation */}
      <StudySectionNav active="syllabus" />

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <>
          {/* Personalized Syllabus Header & Mode Switch */}
          <section
            aria-label="Personalized syllabus overview"
            className="campus-card mt-4 rounded-2xl border border-[#DCE5F5] bg-white p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1955DC]">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading text-base font-bold leading-tight text-[#102A66]">
                    {syllabusMode === 'course' ? 'Course-wise Syllabus' : 'Year-wise Syllabus'}
                  </h2>
                  <p className="truncate text-xs text-[#4A608A]">
                    Automatically synced from your saved academic profile
                  </p>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Syllabus view mode"
                className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3F7FF] p-1 sm:inline-flex sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={syllabusMode === 'course'}
                  onClick={() => setSyllabusMode('course')}
                  className={`rounded-lg px-2.5 py-2 text-center text-[11px] font-semibold leading-tight transition cursor-pointer sm:px-3.5 sm:py-1.5 sm:text-xs whitespace-nowrap ${
                    syllabusMode === 'course'
                      ? 'bg-[#1955DC] text-white shadow-xs'
                      : 'text-[#4A608A] hover:text-[#102A66]'
                  }`}
                >
                  Course-wise
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={syllabusMode === 'year'}
                  onClick={() => setSyllabusMode('year')}
                  className={`rounded-lg px-2.5 py-2 text-center text-[11px] font-semibold leading-tight transition cursor-pointer sm:px-3.5 sm:py-1.5 sm:text-xs whitespace-nowrap ${
                    syllabusMode === 'year'
                      ? 'bg-[#1955DC] text-white shadow-xs'
                      : 'text-[#4A608A] hover:text-[#102A66]'
                  }`}
                >
                  Year-wise
                </button>
              </div>
            </div>

            {/* Read-only Profile Academic Summary (zero repeated dropdown selection!) */}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#E7EEF9] bg-[#F8FAFE] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                className={`grid min-w-0 flex-1 gap-x-5 gap-y-2 ${
                  syllabusMode === 'year'
                    ? 'grid-cols-2 lg:grid-cols-4'
                    : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {summaryItems.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#5A709A]">
                      {item.label}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-bold text-[#102A66] sm:text-[13px]">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              <Link
                to="/profile#academic"
                className="inline-flex h-8.5 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#DCE5F5] bg-white px-3 text-[11px] font-semibold text-[#1955DC] transition hover:border-[#B4CCF7] hover:bg-[#EAF2FF] whitespace-nowrap sm:h-8 sm:w-auto"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Update Profile</span>
              </Link>
            </div>
          </section>

          {/* Published Syllabus PDF Listings */}
          <div className="mt-4">
            {loading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#EAF2FF]/70" />
                ))}
              </div>
            ) : syllabi.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5F5]/80 bg-white px-5 py-9 text-center shadow-[0_8px_24px_-16px_rgba(16,42,102,0.18)]">
                <MascotImage
                  src={CAMPUS_ASSETS.robotHelper}
                  alt="Campus Life helper robot"
                  className="h-16 w-16 rounded-xl object-contain"
                />
                <h3 className="mt-3 font-heading text-base font-bold text-[#102A66]">
                  No published syllabus PDFs found
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[#4A608A] sm:text-sm">
                  {syllabusMode === 'year'
                    ? 'Published syllabus PDFs for your academic year (including combined multi-semester syllabi) will appear here once uploaded by an administrator.'
                    : 'Published syllabus PDFs for your university, course, and branch will appear here once uploaded by an administrator.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {syllabi.map((doc) => {
                  const semRange = getYearSemesterRangeLabel(doc.yearNumber ?? currentYear?.yearNumber);
                  const metaLine = [
                    doc.universityShortName || profile?.universityName,
                    doc.courseShortName || profile?.courseShortName,
                    doc.branchShortName || 'Common',
                    doc.yearLabel || profile?.yearLabel,
                    semRange || doc.semesterLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <article
                      key={doc.id}
                      className="campus-card flex h-full flex-col justify-between rounded-2xl border border-[#DCE5F5] bg-white p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1955DC]">
                            <FileText className="h-4.5 w-4.5" />
                          </div>
                          <span className="truncate text-xs font-semibold text-[#1955DC]">
                            {doc.yearLabel || 'Official Syllabus'}
                          </span>
                        </div>

                        <h3 className="mt-2.5 line-clamp-2 font-heading text-sm font-bold leading-snug text-[#102A66] sm:text-[15px]">
                          {doc.title}
                        </h3>

                        <p className="mt-1 truncate text-xs text-[#4A608A]">{metaLine}</p>

                        {doc.description && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5A6E94]">
                            {doc.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-3.5 flex items-center gap-2 border-t border-[#102A66]/8 pt-3">
                        <button
                          type="button"
                          onClick={() => handleOpenDoc(doc)}
                          aria-label={`Preview ${doc.title}`}
                          className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAF2FF] px-3 text-xs font-semibold text-[#1955DC] transition hover:bg-[#DCEAFF] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          disabled={!isSafeFileUrl(doc.fileUrl)}
                          aria-label={`Download ${doc.title}`}
                          className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-3 text-xs font-semibold text-white transition hover:bg-[#0E3EB5] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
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
          </div>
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
                activeDoc.universityShortName || profile?.universityName,
                activeDoc.courseShortName || profile?.courseShortName,
                activeDoc.branchShortName,
                activeDoc.yearLabel,
                getYearSemesterRangeLabel(activeDoc.yearNumber ?? currentYear?.yearNumber) ||
                  activeDoc.semesterLabel,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={activeDoc?.fileUrl}
        fileName={activeDoc?.fileName}
        contentBody={activeDoc?.contentBody}
      />
    </CampusShell>
  );
};
