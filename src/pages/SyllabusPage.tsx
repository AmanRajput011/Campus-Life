import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Eye,
  FileText,
  GraduationCap,
  Loader2,
  Settings,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { IncompleteProfileCard } from '../components/study/IncompleteProfileCard.tsx';
import { StudySectionNav } from '../components/study/StudySectionNav.tsx';
import { MascotImage } from '../components/ui/MascotImage.tsx';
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
  formatSemesterOptionLabel,
  getProfileScopeKey,
  hasCompleteAcademicProfile,
  type StudyMaterialItem,
} from '../lib/types.ts';

interface SyllabusCurrentYear {
  id: number;
  yearNumber: number;
  label: string;
  semesterRangeLabel: string;
  compactSemesterRange?: string;
}

interface SyllabusApiResponse {
  combinedSyllabus?: StudyMaterialItem | null;
  syllabi: StudyMaterialItem[];
  currentYear?: SyllabusCurrentYear | null;
  profileIncomplete?: boolean;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCombinedSectionHeading(
  yearLabel?: string | null,
  yearNumber?: number | null,
  compactRange?: string | null,
): string {
  const cleanYear =
    yearLabel ||
    (yearNumber
      ? `${yearNumber === 1 ? '1st' : yearNumber === 2 ? '2nd' : yearNumber === 3 ? '3rd' : `${yearNumber}th`} Year`
      : 'Academic Year');
  const range =
    compactRange ||
    (yearNumber && yearNumber >= 1 ? `Semester ${yearNumber * 2 - 1} & ${yearNumber * 2}` : '');
  return range ? `${cleanYear} – ${range} Syllabus` : `${cleanYear} Syllabus`;
}

export const SyllabusPage: React.FC = () => {
  const { profile, academicTree, academicVersion, showToast } = useAuth();
  const profileScopeKey = getProfileScopeKey(profile);
  const profileComplete = hasCompleteAcademicProfile(profile, academicTree);

  const [combinedSyllabus, setCombinedSyllabus] = useState<StudyMaterialItem | null>(null);
  const [currentYear, setCurrentYear] = useState<SyllabusCurrentYear | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeDoc, setActiveDoc] = useState<StudyMaterialItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);

  const fallbackYear = useMemo(() => {
    const enrolledSem = (academicTree?.semesters || []).find((s) => s.id === profile?.semesterId);
    const yrId = enrolledSem?.academicYearId || profile?.academicYearId;
    const yr = (academicTree?.academicYears || []).find((y) => y.id === yrId) || null;
    if (!yr) return null;
    const semA = yr.yearNumber * 2 - 1;
    const semB = yr.yearNumber * 2;
    return {
      id: yr.id,
      yearNumber: yr.yearNumber,
      label: yr.label,
      semesterRangeLabel: `Semester ${semA} & Semester ${semB}`,
      compactSemesterRange: `Semester ${semA} & ${semB}`,
    };
  }, [academicTree, profile?.semesterId, profile?.academicYearId]);

  const activeYearMeta = currentYear || fallbackYear;
  const combinedHeading = formatCombinedSectionHeading(
    activeYearMeta?.label,
    activeYearMeta?.yearNumber,
    activeYearMeta?.compactSemesterRange,
  );

  // Reset preview whenever academic profile updates
  useEffect(() => {
    setActiveDoc(null);
  }, [profileScopeKey, academicVersion]);

  // Load the single official combined AKTU syllabus PDF for the student's current academic year
  useEffect(() => {
    if (!profileComplete) {
      setCombinedSyllabus(null);
      setCurrentYear(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    apiRequest<SyllabusApiResponse>('/api/syllabus?mode=year', { cache: 'no-store' })
      .then((res) => {
        if (!active) return;
        const single =
          res.combinedSyllabus !== undefined
            ? res.combinedSyllabus
            : res.syllabi?.[0] || null;
        setCombinedSyllabus(single);
        if (res.currentYear !== undefined) setCurrentYear(res.currentYear || null);
      })
      .catch(() => {
        if (!active) return;
        setCombinedSyllabus(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profileComplete, profileScopeKey, academicVersion]);

  const handleOpenDoc = async (item: StudyMaterialItem) => {
    setActiveDoc(item);
    try {
      const res = await apiRequest<{ material: StudyMaterialItem }>(`/api/materials/${item.id}`);
      if (res?.material) setActiveDoc(res.material);
    } catch {
      // keep preview item
    }
  };

  const handleDownload = async (item: StudyMaterialItem) => {
    if (!isSafeDocumentUrl(item.fileUrl) || !item.fileUrl) {
      showToast('No downloadable PDF is attached to this syllabus yet.', 'info');
      return;
    }
    if (downloadingId !== null) return;
    setDownloadingId(item.id);
    setDownloadPct(0);
    try {
      const result = await downloadAuthenticatedFile({
        dedupeKey: `material:${item.id}`,
        fileUrl: item.fileUrl,
        fileName: item.fileName,
        title: item.title,
        onProgress: (pct) => setDownloadPct(pct ?? 0),
      });
      if (!result) return;
      showToast(`Downloaded "${result.fileName}".`, 'success');
      try {
        await apiRequest(`/api/materials/${item.id}/download`, { method: 'POST' });
      } catch {
        // non-blocking counter
      }
    } catch (err) {
      const message =
        err instanceof AuthenticatedFileError
          ? err.message
          : 'Download failed. Please try again.';
      showToast(message, 'error');
    } finally {
      setDownloadingId(null);
      setDownloadPct(0);
    }
  };

  const summaryItems = [
    {
      label: 'University',
      value: profile?.universityName || null,
      spanClass: 'col-span-2 sm:col-span-1',
    },
    {
      label: 'Course',
      value: profile?.courseShortName || profile?.courseName || null,
      spanClass: '',
    },
    ...(profile?.branchShortName || profile?.branchName
      ? [
          {
            label: 'Branch',
            value: profile?.branchShortName || profile?.branchName || null,
            spanClass: '',
          },
        ]
      : []),
    {
      label: 'Current Year',
      value: activeYearMeta?.label || profile?.yearLabel || null,
      spanClass: '',
    },
    ...(profile?.semesterLabel
      ? [
          {
            label: 'Current Semester',
            value: formatSemesterOptionLabel({
              label: profile.semesterLabel,
              assignedGroup: profile.semesterAssignedGroup ?? profile.firstYearGroup,
            }),
            spanClass: '',
          },
        ]
      : []),
  ].filter((item) => Boolean(item.value));

  return (
    <CampusShell>
      {/* Page Heading */}
      <header className="min-w-0">
        <h1 className="font-heading text-[21px] font-bold tracking-tight text-[#102A66] sm:text-2xl">
          Academic Syllabus
        </h1>
        <p className="mt-0.5 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          Access the official combined AKTU syllabus PDF for your current academic year.
        </p>

        {/* Syllabus & Unit-wise Notes Tabs */}
        <StudySectionNav active="syllabus" />
      </header>

      {!profileComplete ? (
        <IncompleteProfileCard />
      ) : (
        <div className="cl-enter mt-3.5 space-y-4 sm:mt-4">
          {/* Compact Academic Information Card */}
          <section
            aria-label="Academic profile information"
            className="campus-card rounded-2xl border border-[#DCE5F5] bg-white p-3.5 sm:p-4.5"
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1955DC] text-white shadow-[0_6px_14px_-8px_rgba(25,85,220,0.65)] sm:h-10 sm:w-10">
                  <GraduationCap className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading text-[15px] font-bold leading-tight text-[#102A66] sm:text-base">
                    Academic Details
                  </h2>
                  <p className="text-[11px] leading-snug text-[#4A608A] sm:text-xs">
                    Matched automatically to your enrolled profile
                  </p>
                </div>
              </div>

              <Link
                to="/profile#academic"
                className="inline-flex h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-2.5 text-[11px] font-semibold text-[#1955DC] transition hover:border-[#B4CCF7] hover:bg-[#EAF2FF] whitespace-nowrap sm:h-9 sm:px-3 sm:text-xs"
              >
                <Settings className="h-3.5 w-3.5 shrink-0" />
                <span>Update Profile</span>
              </Link>
            </div>

            <dl
              className={`mt-3 grid grid-cols-2 gap-x-3.5 gap-y-2.5 rounded-xl border border-[#E6EEF9] bg-[#F8FAFE] px-3 py-2.5 sm:grid-cols-3 sm:px-4 ${
                summaryItems.length >= 6 ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
              }`}
            >
              {summaryItems.map((item) => (
                <div key={item.label} className={`min-w-0 ${item.spanClass}`}>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#5A709A]">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-xs font-bold leading-snug text-[#102A66] sm:text-[13px]">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* SINGLE OFFICIAL COMBINED AKTU SYLLABUS SECTION */}
          <section
            aria-label={combinedHeading}
            className="campus-card overflow-hidden rounded-2xl border border-[#1955DC]/20 bg-white"
          >
            <div className="bg-gradient-to-r from-[#1454E8] via-[#174CD0] to-[#102A66] px-4 py-3 text-white sm:px-5 sm:py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#FFC83D]">
                    Official Combined AKTU Syllabus
                  </div>
                  <h2 className="mt-0.5 font-heading text-base font-bold leading-snug text-white sm:text-lg">
                    {combinedHeading}
                  </h2>
                </div>
                <FileText className="h-6 w-6 shrink-0 text-[#FFC83D]/90" />
              </div>
            </div>

            <div className="p-4 sm:p-5">
              {loading ? (
                <div className="flex items-center gap-3 py-2 text-xs text-[#4A608A]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#1955DC]" />
                  <span>Loading official combined syllabus...</span>
                </div>
              ) : !combinedSyllabus ? (
                <div className="flex flex-col items-center justify-center gap-2 py-4 text-center sm:flex-row sm:text-left">
                  <MascotImage
                    src={CAMPUS_ASSETS.robotHelper}
                    alt="Campus Life helper robot"
                    className="h-14 w-14 shrink-0 rounded-xl object-contain"
                  />
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-[#102A66]">
                      Combined syllabus PDF not uploaded yet
                    </h3>
                    <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-[#4A608A]">
                      Once the Super Admin uploads the official {combinedHeading} PDF, every
                      eligible student will be able to view and download the complete combined
                      document right here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <h3 className="font-heading text-[15px] font-bold leading-snug text-[#102A66] sm:text-base break-words">
                      {combinedSyllabus.title}
                    </h3>

                    <p className="text-xs leading-relaxed text-[#4A608A] break-words">
                      {[
                        combinedSyllabus.universityShortName || profile?.universityName,
                        combinedSyllabus.courseShortName || profile?.courseShortName,
                        combinedSyllabus.branchShortName || 'All Branches',
                        combinedSyllabus.fileName,
                        formatFileSize(combinedSyllabus.fileSizeBytes),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>

                    {combinedSyllabus.description && (
                      <p className="text-xs leading-relaxed text-[#5A6E94]">
                        {combinedSyllabus.description}
                      </p>
                    )}
                  </div>

                  <div className="flex w-full shrink-0 items-center gap-2.5 md:w-auto">
                    <button
                      type="button"
                      onClick={() => void handleOpenDoc(combinedSyllabus)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EAF2FF] px-4 text-xs font-bold text-[#1955DC] transition hover:bg-[#DCEAFF] cursor-pointer whitespace-nowrap md:flex-initial"
                    >
                      <Eye className="h-4 w-4 shrink-0" />
                      <span>View PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownload(combinedSyllabus)}
                      disabled={
                        !isSafeDocumentUrl(combinedSyllabus.fileUrl) || downloadingId !== null
                      }
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-bold text-white transition hover:bg-[#0E3EB5] cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 md:flex-initial"
                    >
                      {downloadingId === combinedSyllabus.id ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span className="tabular-nums">
                            {downloadPct > 0 ? `${downloadPct}%` : 'Saving...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4 shrink-0" />
                          <span>Download PDF</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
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
                activeDoc.branchShortName || 'All Branches',
                combinedHeading,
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
