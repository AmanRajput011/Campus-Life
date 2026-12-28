import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, apiUploadFiles } from '../../lib/api.ts';
import {
  filterActiveExamTypes,
  FIRST_YEAR_RESOURCE_GROUP_OPTIONS,
  formatUnitLabel,
  getCleanUnitTitle,
  getFirstYearGroupLabel,
  isFirstYearContext,
  MATERIAL_TYPE_LABELS,
  type AcademicTree,
  type StudentFirstYearGroup,
  type StudyMaterialItem,
  type SubjectItem,
} from '../../lib/types.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminStudyMaterialsPanelProps {
  academicTree: AcademicTree | null;
  subjects: SubjectItem[];
  materials: StudyMaterialItem[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const ALLOWED_STUDY_TYPES: { value: 'unit_notes' | 'pdf' | 'revision'; label: string }[] = [
  { value: 'unit_notes', label: 'Unit-wise Notes' },
  { value: 'pdf', label: 'PDFs' },
  { value: 'revision', label: 'Revision Notes' },
];

export const AdminStudyMaterialsPanel: React.FC<AdminStudyMaterialsPanelProps> = ({
  academicTree,
  subjects,
  materials,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  showToast,
}) => {
  const defaultUnivId = academicTree?.universities[0]?.id || 0;
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [materialType, setMaterialType] = useState<'unit_notes' | 'pdf' | 'revision'>('unit_notes');
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [universityId, setUniversityId] = useState<number>(defaultUnivId);
  const [courseId, setCourseId] = useState<number>(0);
  const [branchId, setBranchId] = useState<number>(0);
  const [academicYearId, setAcademicYearId] = useState<number>(0);
  const [semesterId, setSemesterId] = useState<number>(0);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [firstYearGroup, setFirstYearGroup] = useState<StudentFirstYearGroup>('group_a');
  const [unitId, setUnitId] = useState<number>(0);
  const [examinationTypeId, setExaminationTypeId] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [existingFileUrl, setExistingFileUrl] = useState('');
  const [existingFileName, setExistingFileName] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'unit_notes' | 'pdf' | 'revision'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [previewItem, setPreviewItem] = useState<StudyMaterialItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterialItem | null>(null);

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
    () => (academicTree?.academicYears || []).filter((y) => y.courseId === courseId),
    [academicTree, courseId],
  );
  const semsForYear = useMemo(
    () =>
      (academicTree?.semesters || []).filter(
        (s) => s.courseId === courseId && (!academicYearId || s.academicYearId === academicYearId),
      ),
    [academicTree, courseId, academicYearId],
  );
  const subjectsForSelection = useMemo(
    () =>
      subjects.filter((s) => {
        if (universityId && s.universityId !== universityId) return false;
        if (courseId && s.courseId !== courseId) return false;
        if (semesterId && s.semesterId !== semesterId) return false;
        if (branchId) {
          const isOpenToAll =
            s.subjectCategory === 'common' ||
            s.isSharedFirstYear ||
            (s.subjectCategory === 'elective' && Boolean(s.electiveAllBranches));
          if (!isOpenToAll && s.branchIds && s.branchIds.length > 0 && !s.branchIds.includes(branchId)) {
            return false;
          }
          if (!isOpenToAll && s.subjectCategory === 'branch' && (!s.branchIds || s.branchIds.length === 0)) {
            return false;
          }
        }
        return true;
      }),
    [subjects, universityId, courseId, semesterId, branchId],
  );
  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || null,
    [subjects, subjectId],
  );
  const selectedYear = useMemo(
    () => yearsForCourse.find((y) => y.id === academicYearId) || null,
    [yearsForCourse, academicYearId],
  );
  const selectedSemester = useMemo(
    () => (academicTree?.semesters || []).find((s) => s.id === semesterId) || null,
    [academicTree, semesterId],
  );
  const isFirstYearSelection = isFirstYearContext({
    yearNumber: selectedSubject?.yearNumber ?? selectedYear?.yearNumber ?? null,
    yearLabel: selectedSubject?.yearLabel ?? selectedYear?.label ?? null,
    semesterNumber: selectedSemester?.semesterNumber ?? null,
  });
  const unitsForSubject = useMemo(
    () => (selectedSubject?.units || []).slice().sort((a, b) => a.unitNumber - b.unitNumber),
    [selectedSubject],
  );
  const missingSyllabusUnitTitles = useMemo(
    () =>
      unitsForSubject.length > 0 &&
      unitsForSubject.every((u) => !getCleanUnitTitle(u.unitNumber, u.title)),
    [unitsForSubject],
  );
  const examTypesForUniv = useMemo(
    () =>
      filterActiveExamTypes(
        (academicTree?.examinationTypes || []).filter(
          (et) => !universityId || et.universityId === universityId,
        ),
      ),
    [academicTree, universityId],
  );

  // Only show Unit-wise Notes, PDFs, and Revision Notes in this panel (Syllabus lives in Syllabus Management)
  const studyItems = useMemo(
    () =>
      materials.filter(
        (m) =>
          m.materialType === 'unit_notes' ||
          m.materialType === 'pdf' ||
          m.materialType === 'revision',
      ),
    [materials],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studyItems.filter((m) => {
      if (filterType !== 'all' && m.materialType !== filterType) return false;
      if (filterStatus === 'published' && m.publicationStatus !== 'published') return false;
      if (filterStatus === 'draft' && m.publicationStatus === 'published') return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.subjectName || '').toLowerCase().includes(q) ||
        (m.subjectCode || '').toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [studyItems, search, filterType, filterStatus]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setExistingFileUrl('');
    setExistingFileName('');
    setSelectedFiles([]);
    setUnitId(0);
    setFirstYearGroup('group_a');
    setExaminationTypeId(0);
    setPublicationStatus('published');
  };

  const startEdit = (m: StudyMaterialItem) => {
    setEditingId(m.id);
    if (m.materialType === 'unit_notes' || m.materialType === 'pdf' || m.materialType === 'revision') {
      setMaterialType(m.materialType);
    }
    setPublicationStatus(m.publicationStatus === 'published' ? 'published' : 'draft');
    setUniversityId(m.universityId);
    setCourseId(m.courseId);
    setBranchId(m.branchId || 0);
    setAcademicYearId(m.academicYearId || 0);
    setSemesterId(m.semesterId || 0);
    setSubjectId(m.subjectId || 0);
    setFirstYearGroup(m.firstYearGroup === 'group_b' ? 'group_b' : 'group_a');
    setUnitId(m.unitId || 0);
    setExaminationTypeId(m.examinationTypeId || 0);
    setTitle(m.title);
    setDescription(m.description || '');
    setExistingFileUrl(m.fileUrl || '');
    setExistingFileName(m.fileName || '');
    setSelectedFiles([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Enter a title for this study material.', 'error');
      return;
    }
    if (!selectedSubject || !semesterId) {
      showToast('Select a semester and subject for this study material.', 'error');
      return;
    }

    setBusy(true);
    try {
      let uploadedFiles: { fileUrl: string; fileName: string; fileSizeBytes: number }[] = [];
      if (selectedFiles.length > 0) {
        const up = await apiUploadFiles(selectedFiles);
        uploadedFiles = up.files;
      }

      const payloadBase = {
        description: description.trim(),
        materialType,
        universityId: universityId || selectedSubject.universityId,
        courseId: courseId || selectedSubject.courseId,
        branchId: selectedCourse?.hasBranches && branchId > 0 ? branchId : null,
        academicYearId: academicYearId || null,
        semesterId,
        subjectId: selectedSubject.id,
        firstYearGroup: isFirstYearSelection ? firstYearGroup : 'common',
        unitId: materialType === 'unit_notes' ? unitId || null : unitId || null,
        examinationTypeId: examinationTypeId || null,
        publicationStatus,
      };

      if (editingId) {
        const replacement = uploadedFiles[0];
        await apiRequest(`/api/admin/materials/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: title.trim(),
            ...payloadBase,
            fileUrl: replacement ? replacement.fileUrl : existingFileUrl,
            fileName: replacement ? replacement.fileName : existingFileName,
            ...(replacement ? { fileSizeBytes: replacement.fileSizeBytes } : {}),
          }),
        });
        showToast('Study material updated.');
      } else if (uploadedFiles.length > 1) {
        for (const f of uploadedFiles) {
          await apiRequest('/api/admin/materials', {
            method: 'POST',
            body: JSON.stringify({
              title: `${title.trim()} — ${f.fileName.replace(/\.pdf$/i, '')}`,
              ...payloadBase,
              fileUrl: f.fileUrl,
              fileName: f.fileName,
              fileSizeBytes: f.fileSizeBytes,
            }),
          });
        }
        showToast(`${uploadedFiles.length} PDF files uploaded.`);
      } else {
        const f = uploadedFiles[0];
        await apiRequest('/api/admin/materials', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            ...payloadBase,
            fileUrl: f?.fileUrl || '',
            fileName: f?.fileName || '',
            fileSizeBytes: f?.fileSizeBytes || 0,
          }),
        });
        showToast('Study material uploaded.');
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save study material.', 'error');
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
      showToast(nextStatus === 'published' ? 'Material published.' : 'Moved to drafts.');
      await onRefresh();
    } catch {
      showToast('Failed to update status.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/materials/${deleteTarget.id}`, { method: 'DELETE' });
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      showToast('Study material deleted.');
      await onRefresh();
    } catch {
      showToast('Failed to delete study material.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const showForm = canCreate || (editingId !== null && canEdit);

  return (
    <div className="space-y-5">
      {showForm && (
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-bold text-[#102A66]">
              {editingId ? 'Edit / Replace Study Material' : 'Upload Study Materials'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Supports single and bulk PDF uploads (up to 10 PDFs) for Unit-wise Notes, PDFs, and Revision Notes.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        {/* Category & Status */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={materialType}
            onChange={(e) => setMaterialType(e.target.value as 'unit_notes' | 'pdf' | 'revision')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#102A66]"
          >
            {ALLOWED_STUDY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            value={publicationStatus}
            onChange={(e) => setPublicationStatus(e.target.value as 'published' | 'draft')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value="published">Published (Visible to Students)</option>
            <option value="draft">Draft (Unpublished)</option>
          </select>
        </div>

        {/* Academic Hierarchy Mapping */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            required
            value={universityId}
            onChange={(e) => {
              setUniversityId(Number(e.target.value));
              setCourseId(0);
              setBranchId(0);
              setAcademicYearId(0);
              setSemesterId(0);
              setSubjectId(0);
              setFirstYearGroup('group_a');
              setUnitId(0);
              setExaminationTypeId(0);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select University *</option>
            {(academicTree?.universities || []).map((u) => (
              <option key={u.id} value={u.id}>{u.shortName} — {u.name}</option>
            ))}
          </select>

          <select
            required
            value={courseId}
            onChange={(e) => {
              setCourseId(Number(e.target.value));
              setBranchId(0);
              setAcademicYearId(0);
              setSemesterId(0);
              setSubjectId(0);
              setFirstYearGroup('group_a');
              setUnitId(0);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select Course *</option>
            {coursesForUniv.map((c) => (
              <option key={c.id} value={c.id}>{c.shortName}</option>
            ))}
          </select>

          {selectedCourse?.hasBranches && (
            <select
              value={branchId}
              onChange={(e) => {
                setBranchId(Number(e.target.value));
                setSubjectId(0);
                setUnitId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value={0}>Common / All Branches</option>
              {branchesForCourse.map((b) => (
                <option key={b.id} value={b.id}>{b.shortName}</option>
              ))}
            </select>
          )}

          <select
            value={academicYearId}
            onChange={(e) => {
              const nextYrId = Number(e.target.value);
              const nextYr = yearsForCourse.find((y) => y.id === nextYrId);
              setAcademicYearId(nextYrId);
              setSemesterId(0);
              setSubjectId(0);
              if (nextYr?.yearNumber !== 1) setFirstYearGroup('group_a');
              setUnitId(0);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select Year</option>
            {yearsForCourse.map((y) => (
              <option key={y.id} value={y.id}>{y.label}</option>
            ))}
          </select>

          <select
            required
            value={semesterId}
            onChange={(e) => {
              setSemesterId(Number(e.target.value));
              setSubjectId(0);
              setUnitId(0);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select Semester *</option>
            {semsForYear.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>

          <select
            required
            value={subjectId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSubjectId(id);
              setUnitId(0);
              const found = subjects.find((s) => s.id === id);
              if (found) {
                setUniversityId(found.universityId);
                setCourseId(found.courseId);
                setSemesterId(found.semesterId);
                setFirstYearGroup(found.firstYearGroup === 'group_b' ? 'group_b' : 'group_a');
                const sem = academicTree?.semesters.find((s) => s.id === found.semesterId);
                if (sem) setAcademicYearId(sem.academicYearId);
              }
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select Subject *</option>
            {subjectsForSelection.map((s) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </select>

          <select
            value={unitId}
            onChange={(e) => setUnitId(Number(e.target.value))}
            title={
              missingSyllabusUnitTitles
                ? 'Add official syllabus unit titles under Academic Management → Subjects → Units'
                : undefined
            }
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Unit (Optional)</option>
            {unitsForSubject.map((u) => (
              <option key={u.id} value={u.id}>
                {formatUnitLabel(u.unitNumber, u.title, ' — ')}
              </option>
            ))}
          </select>

          <select
            value={examinationTypeId}
            onChange={(e) => setExaminationTypeId(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Exam Type (Optional)</option>
            {examTypesForUniv.map((et) => (
              <option key={et.id} value={et.id}>{et.name}</option>
            ))}
          </select>

          {isFirstYearSelection && (
            <select
              aria-label="1st-Year Student Group"
              value={firstYearGroup}
              onChange={(e) => setFirstYearGroup(e.target.value as StudentFirstYearGroup)}
              className="h-9 rounded-lg border border-[#1454E8]/35 bg-[#EAF2FF]/50 px-3 text-xs font-semibold text-[#102A66]"
            >
              {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  1st-Year: {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g. Operating Systems Unit 2 Scheduling Notes)"
          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description for students..."
          className="w-full rounded-lg border border-slate-200 p-3 text-xs"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-4 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
            <Upload className="h-3.5 w-3.5" />
            <span>
              {selectedFiles.length
                ? `${selectedFiles.length} PDF(s) selected`
                : editingId && existingFileName
                  ? `Replace: ${existingFileName}`
                  : editingId
                    ? 'Attach Replacement PDF'
                    : 'Attach Single or Bulk PDFs'}
            </span>
            <input
              type="file"
              multiple={!editingId}
              accept=".pdf"
              className="hidden"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{editingId ? 'Save Changes' : 'Upload Material'}</span>
          </button>
        </div>
      </form>
      )}

      {/* Searchable Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="font-heading text-sm font-bold text-[#102A66]">Study Materials</h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">({filteredItems.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as typeof filterType)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="all">All Categories</option>
              {ALLOWED_STUDY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="all">All Status</option>
              <option value="published">Published</option>
              <option value="draft">Drafts</option>
            </select>
            <div className="relative w-full sm:w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or subject..."
                className="h-9 w-full rounded-lg border border-slate-200 pl-8 pr-2.5 text-xs focus:border-[#1454E8] focus:outline-none sm:h-8"
              />
            </div>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredItems.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              No matching study materials found.
            </p>
          ) : (
            filteredItems.map((item) => {
              const isPublished = item.publicationStatus === 'published';
              return (
                <div key={item.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#102A66] break-words">{item.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {MATERIAL_TYPE_LABELS[item.materialType] || item.materialType}
                        {item.unitNumber || item.unitTitle
                          ? ` · ${formatUnitLabel(item.unitNumber, item.unitTitle, ' — ')}`
                          : ''}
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
                      item.courseShortName,
                      item.branchShortName || 'Common',
                      item.semesterLabel,
                      item.yearNumber === 1 ? getFirstYearGroupLabel(item.firstYearGroup) : null,
                      item.subjectCode || item.subjectName,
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
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => togglePublish(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-slate-700 cursor-pointer"
                      >
                        {isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                        {isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF]/60 px-2.5 font-semibold text-[#1454E8] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                    {canDelete && (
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
                <th className="px-4 py-2.5 font-semibold">Title</th>
                <th className="px-4 py-2.5 font-semibold">Category</th>
                <th className="px-4 py-2.5 font-semibold">Academic Mapping</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No matching study materials found.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isPublished = item.publicationStatus === 'published';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-semibold text-[#102A66]">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" />
                          <span className="max-w-[240px] truncate">{item.title}</span>
                        </div>
                        {item.fileName && (
                          <div className="ml-5.5 truncate text-[11px] text-slate-500">{item.fileName}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                        {MATERIAL_TYPE_LABELS[item.materialType] || item.materialType}
                        {item.unitNumber || item.unitTitle
                          ? ` · ${formatUnitLabel(item.unitNumber, item.unitTitle, ' — ')}`
                          : ''}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {[
                          item.courseShortName,
                          item.branchShortName || 'Common',
                          item.semesterLabel,
                          item.yearNumber === 1 ? getFirstYearGroupLabel(item.firstYearGroup) : null,
                          item.subjectCode || item.subjectName,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold ${
                            isPublished ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" /> Preview
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => togglePublish(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {isPublished ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" /> Unpublish
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Publish
                                </>
                              )}
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                          )}
                          {canDelete && (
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
          subtitle={
            [previewItem.subjectCode, previewItem.subjectName, previewItem.semesterLabel]
              .filter(Boolean)
              .join(' · ')
          }
          fileUrl={previewItem.fileUrl}
          fileName={previewItem.fileName}
          contentBody={previewItem.contentBody}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Study Material?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title || ''}"? This cannot be undone.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
