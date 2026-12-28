import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Info,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, apiUploadFiles } from '../../lib/api.ts';
import {
  FIRST_YEAR_RESOURCE_GROUP_OPTIONS,
  getFirstYearGroupLabel,
  getYearSemesterRangeLabel,
  isFirstYearContext,
  type AcademicTree,
  type StudentFirstYearGroup,
  type StudyMaterialItem,
  type SubjectItem,
} from '../../lib/types.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminSyllabusPanelProps {
  academicTree: AcademicTree | null;
  subjects: SubjectItem[];
  materials: StudyMaterialItem[];
  isMainAdmin?: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatCompactYearRange(yearNumber?: number | null): string {
  if (!yearNumber || yearNumber < 1) return '';
  const semA = yearNumber * 2 - 1;
  const semB = yearNumber * 2;
  return `Semester ${semA} & ${semB}`;
}

export const AdminSyllabusPanel: React.FC<AdminSyllabusPanelProps> = ({
  academicTree,
  materials,
  isMainAdmin = true,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
  showToast,
}) => {
  const allowCreate = canCreate ?? isMainAdmin;
  const allowEdit = canEdit ?? isMainAdmin;
  const allowDelete = canDelete ?? isMainAdmin;
  const defaultUnivId = academicTree?.universities[0]?.id || 0;
  const [editingId, setEditingId] = useState<number | null>(null);
  const showForm = allowCreate || (editingId !== null && allowEdit);
  const [busy, setBusy] = useState(false);

  const [universityId, setUniversityId] = useState<number>(defaultUnivId);
  const [courseId, setCourseId] = useState<number>(0);
  const [academicYearId, setAcademicYearId] = useState<number>(0);
  const [branchId, setBranchId] = useState<number>(0);
  const [firstYearGroup, setFirstYearGroup] = useState<StudentFirstYearGroup>('group_a');
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [existingFileUrl, setExistingFileUrl] = useState('');
  const [existingFileName, setExistingFileName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [search, setSearch] = useState('');
  const [filterYearNumber, setFilterYearNumber] = useState<number>(0);
  const [previewItem, setPreviewItem] = useState<StudyMaterialItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterialItem | null>(null);

  const syllabi = useMemo(
    () => materials.filter((m) => m.materialType === 'syllabus'),
    [materials],
  );

  const filteredSyllabi = useMemo(() => {
    const q = search.trim().toLowerCase();
    return syllabi.filter((s) => {
      if (filterYearNumber > 0 && s.yearNumber !== filterYearNumber) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.courseShortName || '').toLowerCase().includes(q) ||
        (s.branchShortName || '').toLowerCase().includes(q) ||
        (s.yearLabel || '').toLowerCase().includes(q) ||
        (s.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [syllabi, search, filterYearNumber]);

  const coursesForUniv = useMemo(
    () => (academicTree?.courses || []).filter((c) => !universityId || c.universityId === universityId),
    [academicTree, universityId],
  );
  const selectedCourse = useMemo(
    () => coursesForUniv.find((c) => c.id === courseId) || null,
    [coursesForUniv, courseId],
  );
  const branchesForCourse = useMemo(
    () => (academicTree?.branches || []).filter((b) => b.courseId === courseId),
    [academicTree, courseId],
  );
  const yearsForCourse = useMemo(
    () =>
      (academicTree?.academicYears || [])
        .filter((y) => y.courseId === courseId)
        .sort((a, b) => a.yearNumber - b.yearNumber),
    [academicTree, courseId],
  );
  const selectedYear = useMemo(
    () => yearsForCourse.find((y) => y.id === academicYearId) || null,
    [yearsForCourse, academicYearId],
  );
  const isFirstYearSelected = isFirstYearContext({
    yearNumber: selectedYear?.yearNumber ?? null,
    yearLabel: selectedYear?.label ?? null,
  });

  const selectedRangeLabel = selectedYear
    ? formatCompactYearRange(selectedYear.yearNumber)
    : 'Semester 3 & 4';

  // Detect if a combined official syllabus already exists for this exact (university, course, branch, year[, 1st-year group])
  const existingCombinedMatch = useMemo(() => {
    if (!universityId || !courseId || !academicYearId) return null;
    const effectiveBranchId = selectedCourse?.hasBranches && branchId > 0 ? branchId : null;
    const effectiveGroup = isFirstYearSelected ? firstYearGroup : 'common';
    return (
      syllabi.find(
        (s) =>
          s.universityId === universityId &&
          s.courseId === courseId &&
          (s.academicYearId || 0) === academicYearId &&
          (s.branchId ?? null) === effectiveBranchId &&
          (isFirstYearSelected ? s.firstYearGroup === effectiveGroup : true) &&
          !s.semesterId &&
          !s.subjectId,
      ) || null
    );
  }, [
    syllabi,
    universityId,
    courseId,
    academicYearId,
    selectedCourse,
    branchId,
    isFirstYearSelected,
    firstYearGroup,
  ]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setExistingFileUrl('');
    setExistingFileName('');
    setSelectedFile(null);
    setAcademicYearId(0);
    setBranchId(0);
    setFirstYearGroup('group_a');
    setPublicationStatus('published');
  };

  const startEdit = (item: StudyMaterialItem) => {
    const semObj = item.semesterId
      ? (academicTree?.semesters || []).find((s) => s.id === item.semesterId)
      : null;
    setEditingId(item.id);
    setUniversityId(item.universityId);
    setCourseId(item.courseId);
    setAcademicYearId(item.academicYearId || semObj?.academicYearId || 0);
    setBranchId(item.branchId || 0);
    setFirstYearGroup(item.firstYearGroup === 'group_b' ? 'group_b' : 'group_a');
    setPublicationStatus(item.publicationStatus === 'published' ? 'published' : 'draft');
    setTitle(item.title);
    setDescription(item.description || '');
    setExistingFileUrl(item.fileUrl || '');
    setExistingFileName(item.fileName || '');
    setSelectedFile(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMainAdmin) {
      showToast('Only the Super Admin can upload or replace the official combined syllabus PDF.', 'error');
      return;
    }
    if (!universityId || !courseId) {
      showToast('Select university and course.', 'error');
      return;
    }
    if (!academicYearId) {
      showToast('Select an academic year for the combined syllabus PDF.', 'error');
      return;
    }
    if (!title.trim()) {
      showToast('Enter a syllabus title.', 'error');
      return;
    }
    if (!editingId && !existingCombinedMatch && !selectedFile && !existingFileUrl) {
      showToast('Attach the official combined AKTU syllabus PDF file.', 'error');
      return;
    }

    setBusy(true);
    try {
      let fileUrl = existingFileUrl || existingCombinedMatch?.fileUrl || '';
      let fileName = existingFileName || existingCombinedMatch?.fileName || '';
      let fileSizeBytes: number | undefined;
      if (selectedFile) {
        const up = await apiUploadFiles([selectedFile]);
        const f = up.files[0];
        if (f) {
          fileUrl = f.fileUrl;
          fileName = f.fileName;
          fileSizeBytes = f.fileSizeBytes;
        }
      }

      const payload = {
        title: title.trim(),
        description: description.trim(),
        materialType: 'syllabus',
        universityId,
        courseId,
        branchId: selectedCourse?.hasBranches && branchId > 0 ? branchId : null,
        academicYearId,
        semesterId: null,
        subjectId: null,
        firstYearGroup: isFirstYearSelected ? firstYearGroup : 'common',
        unitId: null,
        examinationTypeId: null,
        fileUrl,
        fileName,
        ...(fileSizeBytes !== undefined ? { fileSizeBytes } : {}),
        publicationStatus,
      };

      if (editingId) {
        await apiRequest(`/api/admin/materials/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Combined syllabus PDF updated. All eligible students now see the latest version.');
      } else {
        const res = await apiRequest<{ replaced?: boolean }>('/api/admin/materials', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(
          res?.replaced
            ? `Existing combined ${selectedRangeLabel} syllabus PDF replaced.`
            : `Combined ${selectedRangeLabel} syllabus PDF uploaded.`,
        );
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save syllabus PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (item: StudyMaterialItem) => {
    const nextStatus = item.publicationStatus === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/api/admin/materials/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ publicationStatus: nextStatus }),
      });
      showToast(nextStatus === 'published' ? 'Combined syllabus published.' : 'Combined syllabus hidden.');
      await onRefresh();
    } catch {
      showToast('Failed to update syllabus status.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/materials/${deleteTarget.id}`, { method: 'DELETE' });
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      showToast('Combined syllabus PDF deleted.');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete syllabus document.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {!showForm ? (
        <div className="flex items-start gap-3 rounded-xl border border-[#DCE5F5] bg-white p-4 text-xs text-[#4A608A]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1454E8]" />
          <div>
            <div className="font-heading text-sm font-bold text-[#102A66]">
              View-Only Syllabus Access
            </div>
            <p className="mt-0.5 leading-relaxed">
              Your account can preview uploaded syllabus PDFs below. Ask the Main Admin to enable
              Add or Edit permission for the Syllabus module to upload or replace files.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-sm font-bold text-[#102A66] sm:text-base">
                {editingId
                  ? `Update / Replace Combined ${selectedRangeLabel} Syllabus`
                  : `Upload Combined ${selectedRangeLabel} Syllabus`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload one complete official AKTU combined syllabus PDF per academic year and branch.
                Do not split into separate semester files — uploading for an existing year replaces it cleanly.
              </p>
            </div>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 cursor-pointer hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">University *</label>
              <select
                required
                value={universityId}
                onChange={(e) => {
                  setUniversityId(Number(e.target.value));
                  setCourseId(0);
                  setAcademicYearId(0);
                  setBranchId(0);
                  setFirstYearGroup('group_a');
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
              >
                <option value={0}>Select University</option>
                {(academicTree?.universities || []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.shortName} — {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Course *</label>
              <select
                required
                value={courseId}
                onChange={(e) => {
                  setCourseId(Number(e.target.value));
                  setAcademicYearId(0);
                  setBranchId(0);
                  setFirstYearGroup('group_a');
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
              >
                <option value={0}>Select Course</option>
                {coursesForUniv.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Academic Year (Combined) *
              </label>
              <select
                required
                value={academicYearId}
                onChange={(e) => {
                  const nextYrId = Number(e.target.value);
                  const nextYr = yearsForCourse.find((y) => y.id === nextYrId);
                  setAcademicYearId(nextYrId);
                  if (nextYr?.yearNumber !== 1) setFirstYearGroup('group_a');
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
              >
                <option value={0}>Select Academic Year</option>
                {yearsForCourse.map((y) => {
                  const range = formatCompactYearRange(y.yearNumber);
                  return (
                    <option key={y.id} value={y.id}>
                      {y.label} {range ? `(${range})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedCourse?.hasBranches ? (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Branch</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
                >
                  <option value={0}>Common / All Branches</option>
                  {branchesForCourse.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shortName}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Visibility</label>
                <select
                  value={publicationStatus}
                  onChange={(e) => setPublicationStatus(e.target.value as 'published' | 'draft')}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
                >
                  <option value="published">Published (Visible to Eligible Students)</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
              </div>
            )}
          </div>

          {(selectedCourse?.hasBranches || isFirstYearSelected) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-xl">
              {selectedCourse?.hasBranches && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Visibility</label>
                  <select
                    value={publicationStatus}
                    onChange={(e) => setPublicationStatus(e.target.value as 'published' | 'draft')}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-[#1454E8] focus:outline-none"
                  >
                    <option value="published">Published (Visible to Eligible Students)</option>
                    <option value="draft">Draft (Hidden)</option>
                  </select>
                </div>
              )}

              {isFirstYearSelected && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    1st-Year Student Group
                  </label>
                  <select
                    value={firstYearGroup}
                    onChange={(e) => setFirstYearGroup(e.target.value as StudentFirstYearGroup)}
                    className="h-9 w-full rounded-lg border border-[#1454E8]/35 bg-[#EAF2FF]/50 px-3 text-xs font-semibold text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                  >
                    {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Replace existing warning */}
          {!editingId && existingCombinedMatch && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1454E8]/20 bg-[#EAF2FF]/70 px-3.5 py-2.5 text-xs text-[#102A66]">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1454E8]" />
                <span>
                  An official combined syllabus (<strong>{existingCombinedMatch.title}</strong>) is already
                  uploaded for this year &amp; branch. Uploading here will{' '}
                  <strong>replace</strong> it so no duplicates are created.
                </span>
              </div>
              <button
                type="button"
                onClick={() => startEdit(existingCombinedMatch)}
                className="rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#1454E8] border border-[#1454E8]/25 hover:bg-[#F8FAFF] cursor-pointer"
              >
                Edit Existing
              </button>
            </div>
          )}

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              selectedYear
                ? `e.g. AKTU ${selectedCourse?.shortName || 'B.Tech'}${selectedCourse?.hasBranches && branchId ? ` ${branchesForCourse.find((b) => b.id === branchId)?.shortName || ''}` : ''} ${selectedYear.label} – ${selectedRangeLabel} Syllabus`
                : 'e.g. AKTU B.Tech CSE 2nd Year – Semester 3 & 4 Official Syllabus'
            }
            className="h-9.5 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#1454E8] focus:outline-none"
          />

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional AKTU syllabus revision note (e.g. Official NEP/AICTE revised curriculum)..."
            className="w-full rounded-lg border border-slate-200 p-3 text-xs focus:border-[#1454E8] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-4 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
              <Upload className="h-3.5 w-3.5" />
              <span className="max-w-[260px] truncate">
                {selectedFile
                  ? selectedFile.name
                  : editingId && existingFileName
                    ? `Replace: ${existingFileName}`
                    : existingCombinedMatch?.fileName
                      ? `Replace: ${existingCombinedMatch.fileName}`
                      : `Attach Combined ${selectedRangeLabel} PDF`}
              </span>
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {editingId
                  ? 'Save Updated Syllabus'
                  : existingCombinedMatch
                    ? `Replace Combined ${selectedRangeLabel} PDF`
                    : `Upload Combined ${selectedRangeLabel} Syllabus`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Year Filter Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="font-heading text-sm font-bold text-[#102A66]">
              Official Combined Syllabus PDFs
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              ({filteredSyllabi.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              {[0, 1, 2, 3, 4].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setFilterYearNumber(yr)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    filterYearNumber === yr ? 'bg-white text-[#102A66] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {yr === 0 ? 'All Years' : `Year ${yr}`}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search syllabi..."
                className="h-9 w-full rounded-lg border border-slate-200 pl-8 pr-2.5 text-xs focus:border-[#1454E8] focus:outline-none sm:h-8"
              />
            </div>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredSyllabi.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              No combined syllabus PDFs uploaded yet.
            </p>
          ) : (
            filteredSyllabi.map((item) => {
              const isPublished = item.publicationStatus === 'published';
              const range =
                formatCompactYearRange(item.yearNumber) ||
                getYearSemesterRangeLabel(item.yearNumber);
              return (
                <div key={item.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#102A66] break-words">{item.title}</div>
                      <div className="mt-0.5 text-[11px] font-medium text-[#1454E8]">
                        {item.yearLabel ? `${item.yearLabel} – ` : ''}
                        {range ? `${range} Combined PDF` : 'Combined Syllabus PDF'}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        isPublished ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isPublished ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    {[
                      item.universityShortName,
                      item.courseShortName,
                      item.branchShortName || 'All Branches',
                      item.yearNumber === 1 ? getFirstYearGroupLabel(item.firstYearGroup) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-slate-700 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> View PDF
                    </button>
                    {isMainAdmin && allowEdit && (
                      <button
                        type="button"
                        onClick={() => togglePublish(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-slate-700 cursor-pointer"
                      >
                        {isPublished ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {isPublished ? 'Hide' : 'Publish'}
                      </button>
                    )}
                    {allowEdit && (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF]/60 px-2.5 font-semibold text-[#1454E8] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Replace
                      </button>
                    )}
                    {allowDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tablet / Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Official Combined PDF</th>
                <th className="px-4 py-2.5 font-semibold">Academic Year &amp; Scope</th>
                <th className="px-4 py-2.5 font-semibold">Course / Branch</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSyllabi.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No combined syllabus PDFs uploaded yet.
                  </td>
                </tr>
              ) : (
                filteredSyllabi.map((item) => {
                  const isPublished = item.publicationStatus === 'published';
                  const range =
                    formatCompactYearRange(item.yearNumber) ||
                    getYearSemesterRangeLabel(item.yearNumber);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-semibold text-[#102A66]">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" />
                          <span className="max-w-[280px] truncate">{item.title}</span>
                        </div>
                        {item.fileName && (
                          <div className="ml-5.5 truncate text-[11px] text-slate-500">
                            {item.fileName}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-[#1454E8]">
                        {[item.yearLabel, range ? `${range} (Combined)` : 'Combined']
                          .filter(Boolean)
                          .join(' – ')}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {[
                          item.universityShortName,
                          item.courseShortName,
                          item.branchShortName || 'All Branches',
                          item.yearNumber === 1 ? getFirstYearGroupLabel(item.firstYearGroup) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`text-[11px] font-semibold ${
                            isPublished ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" /> View
                          </button>
                          {isMainAdmin && allowEdit && (
                            <button
                              type="button"
                              onClick={() => togglePublish(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {isPublished ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" /> Hide
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Publish
                                </>
                              )}
                            </button>
                          )}
                          {allowEdit && (
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Replace
                            </button>
                          )}
                          {allowDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewItem && (
        <PdfViewerModal
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          itemType="material"
          id={previewItem.id}
          title={previewItem.title}
          subtitle={[
            previewItem.courseShortName,
            previewItem.branchShortName || 'All Branches',
            previewItem.yearLabel,
            formatCompactYearRange(previewItem.yearNumber),
          ]
            .filter(Boolean)
            .join(' · ')}
          fileUrl={previewItem.fileUrl}
          fileName={previewItem.fileName}
          contentBody={previewItem.contentBody}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Combined Syllabus PDF?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title || ''}"? Students will no longer be able to access it.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
