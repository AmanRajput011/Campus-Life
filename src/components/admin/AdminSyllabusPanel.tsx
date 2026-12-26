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
  getYearSemesterRangeLabel,
  type AcademicTree,
  type StudyMaterialItem,
} from '../../lib/types.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminSyllabusPanelProps {
  academicTree: AcademicTree | null;
  materials: StudyMaterialItem[];
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type SyllabusMode = 'year' | 'course';

export const AdminSyllabusPanel: React.FC<AdminSyllabusPanelProps> = ({
  academicTree,
  materials,
  onRefresh,
  showToast,
}) => {
  const defaultUnivId = academicTree?.universities[0]?.id || 0;
  const [syllabusMode, setSyllabusMode] = useState<SyllabusMode>('year');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [universityId, setUniversityId] = useState<number>(defaultUnivId);
  const [courseId, setCourseId] = useState<number>(0);
  const [branchId, setBranchId] = useState<number>(0);
  const [academicYearId, setAcademicYearId] = useState<number>(0);
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [existingFileUrl, setExistingFileUrl] = useState('');
  const [existingFileName, setExistingFileName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'year' | 'course'>('all');
  const [previewItem, setPreviewItem] = useState<StudyMaterialItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterialItem | null>(null);

  const syllabi = useMemo(
    () => materials.filter((m) => m.materialType === 'syllabus'),
    [materials],
  );

  const filteredSyllabi = useMemo(() => {
    const q = search.trim().toLowerCase();
    return syllabi.filter((s) => {
      if (filterMode === 'year' && !s.academicYearId) return false;
      if (filterMode === 'course' && s.academicYearId) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.courseShortName || '').toLowerCase().includes(q) ||
        (s.branchShortName || '').toLowerCase().includes(q) ||
        (s.yearLabel || '').toLowerCase().includes(q) ||
        (s.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [syllabi, search, filterMode]);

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

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setExistingFileUrl('');
    setExistingFileName('');
    setSelectedFile(null);
    setAcademicYearId(0);
    setPublicationStatus('published');
  };

  const startEdit = (item: StudyMaterialItem) => {
    setEditingId(item.id);
    setSyllabusMode(item.academicYearId ? 'year' : 'course');
    setUniversityId(item.universityId);
    setCourseId(item.courseId);
    setBranchId(item.branchId || 0);
    setAcademicYearId(item.academicYearId || 0);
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
    if (!universityId || !courseId) {
      showToast('Select university and course.', 'error');
      return;
    }
    if (syllabusMode === 'year' && !academicYearId) {
      showToast('Select an academic year for the combined year-wise syllabus.', 'error');
      return;
    }
    if (!title.trim()) {
      showToast('Enter a syllabus title.', 'error');
      return;
    }

    setBusy(true);
    try {
      let fileUrl = existingFileUrl;
      let fileName = existingFileName;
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
        academicYearId: syllabusMode === 'year' ? academicYearId : null,
        semesterId: null,
        subjectId: null,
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
        showToast('Syllabus document updated.');
      } else {
        await apiRequest('/api/admin/materials', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(
          syllabusMode === 'year'
            ? 'Combined year-wise syllabus uploaded.'
            : 'Course-wise syllabus uploaded.',
        );
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save syllabus.', 'error');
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
      showToast(nextStatus === 'published' ? 'Syllabus published.' : 'Syllabus unpublished.');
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
      showToast('Syllabus document deleted.');
      await onRefresh();
    } catch {
      showToast('Failed to delete syllabus document.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-bold text-[#102A66]">
              {editingId ? 'Edit / Replace Syllabus PDF' : 'Upload Official Syllabus PDF'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {syllabusMode === 'year'
                ? 'Combined year-wise syllabus PDF covering both semesters of that academic year. No semester selection required.'
                : 'Complete course-wise syllabus PDF linked to a university, course, and optional branch.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSyllabusMode('year')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  syllabusMode === 'year' ? 'bg-white text-[#102A66] shadow-xs' : 'text-slate-600'
                }`}
              >
                Year-wise Syllabus
              </button>
              <button
                type="button"
                onClick={() => {
                  setSyllabusMode('course');
                  setAcademicYearId(0);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  syllabusMode === 'course' ? 'bg-white text-[#102A66] shadow-xs' : 'text-slate-600'
                }`}
              >
                Course-wise Syllabus
              </button>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            required
            value={universityId}
            onChange={(e) => {
              setUniversityId(Number(e.target.value));
              setCourseId(0);
              setBranchId(0);
              setAcademicYearId(0);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value={0}>Select University *</option>
            {(academicTree?.universities || []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.shortName} — {u.name}
              </option>
            ))}
          </select>

          <select
            required
            value={courseId}
            onChange={(e) => {
              setCourseId(Number(e.target.value));
              setBranchId(0);
              setAcademicYearId(0);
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
              onChange={(e) => setBranchId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value={0}>Common / All Branches</option>
              {branchesForCourse.map((b) => (
                <option key={b.id} value={b.id}>{b.shortName}</option>
              ))}
            </select>
          )}

          {syllabusMode === 'year' && (
            <select
              required
              value={academicYearId}
              onChange={(e) => setAcademicYearId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value={0}>Select Academic Year *</option>
              {yearsForCourse.map((y) => {
                const range = getYearSemesterRangeLabel(y.yearNumber);
                return (
                  <option key={y.id} value={y.id}>
                    {y.label} {range ? `(${range})` : ''}
                  </option>
                );
              })}
            </select>
          )}

          <select
            value={publicationStatus}
            onChange={(e) => setPublicationStatus(e.target.value as 'published' | 'draft')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value="published">Published (Visible to Students)</option>
            <option value="draft">Draft (Hidden)</option>
          </select>
        </div>

        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            syllabusMode === 'year'
              ? 'e.g. B.Tech CSE (AI/ML) 2nd Year Combined Syllabus (Sem 3 & Sem 4)'
              : 'e.g. B.Tech Complete Course Syllabus (2025-26)'
          }
          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional description or syllabus revision details..."
          className="w-full rounded-lg border border-slate-200 p-3 text-xs"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-4 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
            <Upload className="h-3.5 w-3.5" />
            <span className="max-w-[240px] truncate">
              {selectedFile
                ? selectedFile.name
                : editingId && existingFileName
                  ? `Replace: ${existingFileName}`
                  : 'Attach Syllabus PDF'}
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
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{editingId ? 'Save Changes' : 'Upload Syllabus PDF'}</span>
          </button>
        </div>
      </form>

      {/* Search & Filter Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="font-heading text-sm font-bold text-[#102A66]">
              Syllabus Documents
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">({filteredSyllabi.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              {(['all', 'year', 'course'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilterMode(m)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    filterMode === m ? 'bg-white text-[#102A66] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {m === 'all' ? 'All' : m === 'year' ? 'Year-wise' : 'Course-wise'}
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
              No syllabus documents uploaded yet.
            </p>
          ) : (
            filteredSyllabi.map((item) => {
              const isPublished = item.publicationStatus === 'published';
              const range = getYearSemesterRangeLabel(item.yearNumber);
              return (
                <div key={item.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#102A66] break-words">{item.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {item.academicYearId ? 'Year-wise Combined' : 'Course-wise'}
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
                      item.branchShortName || 'Common',
                      item.yearLabel,
                      range ? range : null,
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
                    <button
                      type="button"
                      onClick={() => togglePublish(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-slate-700 cursor-pointer"
                    >
                      {isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                      {isPublished ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF]/60 px-2.5 font-semibold text-[#1454E8] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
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
                <th className="px-4 py-2.5 font-semibold">Syllabus Title</th>
                <th className="px-4 py-2.5 font-semibold">Scope</th>
                <th className="px-4 py-2.5 font-semibold">Academic Mapping</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSyllabi.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No syllabus documents uploaded yet.
                  </td>
                </tr>
              ) : (
                filteredSyllabi.map((item) => {
                  const isPublished = item.publicationStatus === 'published';
                  const range = getYearSemesterRangeLabel(item.yearNumber);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-semibold text-[#102A66]">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" />
                          <span className="max-w-[260px] truncate">{item.title}</span>
                        </div>
                        {item.fileName && (
                          <div className="ml-5.5 truncate text-[11px] text-slate-500">{item.fileName}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                        {item.academicYearId ? 'Year-wise Combined' : 'Course-wise'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {[
                          item.universityShortName,
                          item.courseShortName,
                          item.branchShortName || 'Common',
                          item.yearLabel,
                          range ? range : null,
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
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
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
            [previewItem.courseShortName, previewItem.branchShortName, previewItem.yearLabel]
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
        title="Delete Syllabus PDF?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title || ''}"? Students will no longer be able to access it.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
