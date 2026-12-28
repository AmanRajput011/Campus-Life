import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  History,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { apiRequest, apiUploadFiles } from '../../lib/api.ts';
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  isSafeDocumentUrl,
} from '../../lib/authenticated-file.ts';
import {
  FIRST_YEAR_RESOURCE_GROUP_OPTIONS,
  getFirstYearGroupLabel,
  isFirstYearContext,
  type AcademicTree,
  type StudentFirstYearGroup,
  type PyqItem,
  type SubjectItem,
} from '../../lib/types.ts';

interface AdminExamPdfsPanelProps {
  examCode: 'PUT' | 'PYQ';
  academicTree: AcademicTree | null;
  subjects: SubjectItem[];
  isAssistantAdmin: boolean;
  currentUserId?: number;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefreshStats?: () => void;
  showToast: (msg: string, tone?: 'success' | 'error') => void;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

export const AdminExamPdfsPanel: React.FC<AdminExamPdfsPanelProps> = ({
  examCode,
  academicTree,
  subjects,
  isAssistantAdmin,
  currentUserId,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefreshStats,
  showToast,
}) => {
  const isPut = examCode === 'PUT';
  const heading = isPut ? 'PUT PDF Management' : 'PYQ PDF Management';
  const labelShort = isPut ? 'PUT' : 'PYQ';
  const subtitle = isPut
    ? 'Upload, edit, replace, and delete Pre-University Test (PUT) question paper PDFs.'
    : 'Upload, edit, replace, and organize Previous Year Question (PYQ) PDFs by semester, subject, and examination year.';

  const putExamType = useMemo(
    () =>
      (academicTree?.examinationTypes || []).find(
        (et) => et.code.toUpperCase() === 'PUT',
      ) || null,
    [academicTree],
  );

  const [papers, setPapers] = useState<PyqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingExistingFile, setEditingExistingFile] = useState<{
    fileUrl: string | null;
    fileName: string | null;
  }>({ fileUrl: null, fileName: null });

  const [form, setForm] = useState({
    title: '',
    subjectId: 0,
    firstYearGroup: 'group_a' as StudentFirstYearGroup,
    examYear: new Date().getFullYear(),
    academicSession: `${new Date().getFullYear() - 1}-${String(new Date().getFullYear()).slice(-2)}`,
    publicationStatus: isAssistantAdmin ? 'pending_review' : 'published',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [filterQuery, setFilterQuery] = useState('');
  const [filterSemesterId, setFilterSemesterId] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [filterYear, setFilterYear] = useState('');

  const [previewPaper, setPreviewPaper] = useState<PyqItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (isPut) qs.set('examCode', 'PUT');
      if (filterSemesterId) qs.set('semesterId', filterSemesterId);
      if (filterSubjectId) qs.set('subjectId', filterSubjectId);
      if (filterQuery.trim()) qs.set('q', filterQuery.trim());
      const res = await apiRequest<{ pyqs: PyqItem[] }>(`/api/admin/pyqs?${qs.toString()}`);
      const activeList = (res.pyqs || []).filter(
        (p) => (p.examTypeCode || '').toUpperCase() !== 'EXTERNAL',
      );
      setPapers(activeList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not load ${labelShort} PDFs.`, 'error');
      setPapers([]);
    } finally {
      setLoading(false);
    }
  }, [isPut, labelShort, filterSemesterId, filterSubjectId, filterQuery, showToast]);

  useEffect(() => {
    loadPapers();
  }, [loadPapers]);

  // Reset form when switching between PUT and PYQ management tabs
  useEffect(() => {
    setEditingId(null);
    setEditingExistingFile({ fileUrl: null, fileName: null });
    setSelectedFile(null);
    setFilterQuery('');
    setFilterSemesterId('');
    setFilterSubjectId('');
    setFilterYear('');
    setForm((p) => ({
      ...p,
      title: '',
      subjectId: 0,
      firstYearGroup: 'group_a',
      publicationStatus: isAssistantAdmin ? 'pending_review' : 'published',
    }));
  }, [examCode, isAssistantAdmin]);

  const resetForm = () => {
    setEditingId(null);
    setEditingExistingFile({ fileUrl: null, fileName: null });
    setSelectedFile(null);
    setForm({
      title: '',
      subjectId: 0,
      firstYearGroup: 'group_a',
      examYear: new Date().getFullYear(),
      academicSession: `${new Date().getFullYear() - 1}-${String(new Date().getFullYear()).slice(-2)}`,
      publicationStatus: isAssistantAdmin ? 'pending_review' : 'published',
    });
  };

  const subjectById = (id: number) => subjects.find((s) => s.id === id);
  const selectedFormSubject = subjectById(form.subjectId);
  const isFirstYearForm = isFirstYearContext({
    yearNumber: selectedFormSubject?.yearNumber ?? null,
    yearLabel: selectedFormSubject?.yearLabel ?? null,
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!isPdfFile(file)) {
      showToast('Only PDF files (.pdf) are allowed for question papers.', 'error');
      e.target.value = '';
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const subj = subjectById(form.subjectId);
    if (!subj || form.title.trim().length < 2) {
      showToast('Select a subject and enter a PDF paper title.', 'error');
      return;
    }
    const targetExamTypeId =
      (academicTree?.examinationTypes || []).find(
        (et) => et.universityId === subj.universityId && et.code.toUpperCase() === 'PUT',
      )?.id || putExamType?.id;

    if (!targetExamTypeId) {
      showToast('No active examination type is configured for this university.', 'error');
      return;
    }
    if (!editingId && !selectedFile) {
      showToast('Please attach a PDF question paper file.', 'error');
      return;
    }
    if (selectedFile && !isPdfFile(selectedFile)) {
      showToast('Only PDF files (.pdf) are allowed.', 'error');
      return;
    }

    setBusy(true);
    try {
      let fileMeta: { fileUrl?: string; fileName?: string; fileSizeBytes?: number } = {};
      if (selectedFile) {
        const uploaded = await apiUploadFiles([selectedFile]);
        const f = uploaded.files[0];
        if (!f) throw new Error('PDF upload failed.');
        fileMeta = {
          fileUrl: f.fileUrl,
          fileName: f.fileName,
          fileSizeBytes: f.fileSizeBytes,
        };
      }

      const payload = {
        title: form.title.trim(),
        universityId: subj.universityId,
        courseId: subj.courseId,
        branchId: subj.branchIds && subj.branchIds.length === 1 ? subj.branchIds[0] : null,
        semesterId: subj.semesterId,
        subjectId: subj.id,
        firstYearGroup: isFirstYearContext({
          yearNumber: subj.yearNumber ?? null,
          yearLabel: subj.yearLabel ?? null,
        })
          ? form.firstYearGroup
          : 'common',
        examinationTypeId: targetExamTypeId,
        examYear: Number(form.examYear),
        academicSession: form.academicSession.trim(),
        publicationStatus: form.publicationStatus,
        ...fileMeta,
      };

      if (editingId) {
        await apiRequest(`/api/admin/pyqs/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(
          selectedFile
            ? `${labelShort} paper details and PDF replaced.`
            : `${labelShort} paper details updated.`,
        );
      } else {
        await apiRequest('/api/admin/pyqs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`${labelShort} PDF question paper uploaded.`);
      }

      resetForm();
      await loadPapers();
      onRefreshStats?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not save ${labelShort} PDF.`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (paper: PyqItem) => {
    setEditingId(paper.id);
    setEditingExistingFile({ fileUrl: paper.fileUrl, fileName: paper.fileName });
    setSelectedFile(null);
    setForm({
      title: paper.title || '',
      subjectId: paper.subjectId || 0,
      firstYearGroup: paper.firstYearGroup === 'group_b' ? 'group_b' : 'group_a',
      examYear: paper.examYear || new Date().getFullYear(),
      academicSession: paper.academicSession || '',
      publicationStatus: paper.publicationStatus || 'draft',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStatusChange = async (id: number, publicationStatus: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pyqs/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ publicationStatus }),
      });
      await loadPapers();
      onRefreshStats?.();
      showToast(`Status updated to ${publicationStatus.replace('_', ' ')}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pyqs/${deleteTarget.id}`, { method: 'DELETE' });
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      await loadPapers();
      onRefreshStats?.();
      showToast(`${labelShort} PDF deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const semestersList = useMemo(
    () =>
      [...(academicTree?.semesters || [])].sort(
        (a, b) => a.semesterNumber - b.semesterNumber,
      ),
    [academicTree],
  );

  const availableYears = useMemo(
    () => Array.from(new Set(papers.map((p) => p.examYear))).filter(Boolean).sort((a, b) => b - a),
    [papers],
  );

  const visiblePapers = useMemo(() => {
    if (!filterYear) return papers;
    return papers.filter((p) => String(p.examYear) === filterYear);
  }, [papers, filterYear]);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-bold text-[#102A66]">{heading}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          </div>
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
              isPut ? 'bg-[#EAF2FF] text-[#1454E8]' : 'bg-[#E9F9EE] text-[#1D7A41]'
            }`}
          >
            PDF Uploads Only
          </span>
        </div>

        {(canCreate || (editingId !== null && canEdit)) && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              {editingId ? `Edit Paper #${editingId} / Replace PDF` : `Upload New ${labelShort} PDF`}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <select
              required
              value={form.subjectId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                const nextSubj = subjectById(nextId);
                setForm((p) => ({
                  ...p,
                  subjectId: nextId,
                  firstYearGroup: nextSubj?.firstYearGroup === 'group_b' ? 'group_b' : 'group_a',
                }));
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value={0}>Select Subject (auto-sets semester)...</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                  {s.semesterLabel ? ` (${s.semesterLabel})` : ''}
                </option>
              ))}
            </select>

            <input
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder={isPut ? 'e.g. Data Structures PUT Paper 2025' : 'e.g. Data Structures PYQ Paper 2024'}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs lg:col-span-2"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              required
              min={1990}
              max={2100}
              value={form.examYear}
              onChange={(e) => setForm((p) => ({ ...p, examYear: Number(e.target.value) }))}
              aria-label="Examination year"
              className="h-9 w-24 rounded-lg border border-slate-200 px-3 text-xs tabular-nums"
            />
            <input
              required
              value={form.academicSession}
              onChange={(e) => setForm((p) => ({ ...p, academicSession: e.target.value }))}
              placeholder="Session (e.g. 2024-25)"
              className="h-9 w-36 rounded-lg border border-slate-200 px-3 text-xs"
            />
            <select
              value={form.publicationStatus}
              onChange={(e) => setForm((p) => ({ ...p, publicationStatus: e.target.value }))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              {!isAssistantAdmin && <option value="published">Published</option>}
              <option value="pending_review">Pending Review</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>

            {isFirstYearForm && (
              <select
                aria-label="1st-Year Student Group"
                value={form.firstYearGroup}
                onChange={(e) =>
                  setForm((p) => ({ ...p, firstYearGroup: e.target.value as StudentFirstYearGroup }))
                }
                className="h-9 rounded-lg border border-[#1454E8]/35 bg-[#EAF2FF]/50 px-3 text-xs font-semibold text-[#102A66]"
              >
                {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    1st-Year: {opt.label}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-3.5 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
              <Upload className="h-3.5 w-3.5" />
              <span className="max-w-[200px] truncate">
                {selectedFile
                  ? selectedFile.name
                  : editingId
                    ? 'Replace PDF (optional)'
                    : 'Attach PDF File *'}
              </span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editingId ? 'Save Changes' : `Upload ${labelShort} PDF`}</span>
            </button>
          </div>

          {editingId && editingExistingFile.fileName && !selectedFile && (
            <p className="text-[11px] text-slate-500">
              Current PDF: <strong className="text-[#102A66]">{editingExistingFile.fileName}</strong> (leave file empty to keep unchanged).
            </p>
          )}
        </form>
        )}
      </div>

      {/* Stored Papers List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="font-heading text-sm font-bold text-[#102A66]">
            Stored {labelShort} PDFs ({visiblePapers.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Search title or subject..."
                className="h-8 w-44 rounded-lg border border-slate-200 pl-8 pr-2.5 text-xs"
              />
            </div>
            <select
              value={filterSemesterId}
              onChange={(e) => setFilterSemesterId(e.target.value)}
              aria-label="Filter by semester"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="">All Semesters</option>
              {semestersList.map((sem) => (
                <option key={sem.id} value={String(sem.id)}>
                  {sem.label}
                </option>
              ))}
            </select>
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              aria-label="Filter by subject"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            {!isPut && (
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                aria-label="Filter by examination year"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums"
              >
                <option value="">All Years</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-10 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#1454E8]" />
              <span>Loading {labelShort} PDFs...</span>
            </div>
          ) : visiblePapers.length === 0 ? (
            <p className="px-4 py-10 text-center text-slate-500">
              No {labelShort} question paper PDFs uploaded yet.
            </p>
          ) : (
            visiblePapers.map((p) => {
              const statusVal = String(p.publicationStatus || 'draft');
              const statusClass =
                statusVal === 'published'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : statusVal === 'pending_review'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';
              const ownsOrSenior =
                !isAssistantAdmin ||
                (p.uploadedById === currentUserId && statusVal !== 'published');
              const canModifyEdit = canEdit && ownsOrSenior;
              const canModifyDelete = canDelete && ownsOrSenior;
              const sizeLabel = formatFileSize(p.fileSizeBytes);
              const Icon = isPut ? FileText : History;
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isPut ? 'text-[#1454E8]' : 'text-[#1D7A41]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#102A66] break-words">{p.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums break-words">
                        {p.subjectCode ? `${p.subjectCode} · ` : ''}
                        {p.subjectName || 'Subject'}
                        {p.semesterLabel ? ` · ${p.semesterLabel}` : ''}
                        {p.yearNumber === 1 && getFirstYearGroupLabel(p.firstYearGroup) ? ` · ${getFirstYearGroupLabel(p.firstYearGroup)}` : ''}
                        {` · ${p.examYear} (${p.academicSession})`}
                        {p.fileName ? ` · ${p.fileName}` : ''}
                        {sizeLabel ? ` (${sizeLabel})` : ''}
                      </div>
                      <span
                        className={`mt-1 inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${statusClass}`}
                      >
                        {statusVal.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {p.fileUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewPaper(p)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#EAF2FF] px-2.5 py-1 text-[11px] font-semibold text-[#1454E8] hover:bg-[#DCEAFF] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!isSafeDocumentUrl(p.fileUrl) || !p.fileUrl) return;
                            try {
                              const res = await downloadAuthenticatedFile({
                                dedupeKey: `admin-pyq:${p.id}`,
                                fileUrl: p.fileUrl,
                                fileName: p.fileName,
                                title: p.title,
                              });
                              if (res) showToast(`Downloaded "${res.fileName}".`, 'success');
                            } catch (err) {
                              showToast(
                                err instanceof AuthenticatedFileError
                                  ? err.message
                                  : 'Download failed. Please try again.',
                                'error',
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Download className="h-3 w-3" /> Download
                        </button>
                      </>
                    )}
                    {!isAssistantAdmin && canEdit && statusVal !== 'published' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(p.id, 'published')}
                        className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        Publish
                      </button>
                    )}
                    {!isAssistantAdmin && canEdit && statusVal === 'published' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(p.id, 'draft')}
                        className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        Unpublish
                      </button>
                    )}
                    {canModifyEdit && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleEdit(p)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit / Replace
                      </button>
                    )}
                    {canModifyDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteTarget({ id: p.id, title: p.title })}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${labelShort} PDF?`}
        description={`Are you sure you want to delete "${deleteTarget?.title || ''}"? This removes the uploaded PDF permanently.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <PdfViewerModal
        open={Boolean(previewPaper)}
        onClose={() => setPreviewPaper(null)}
        itemType="pyq"
        id={previewPaper?.id || 0}
        title={previewPaper?.title || ''}
        subtitle={
          previewPaper
            ? `${previewPaper.subjectName || ''}${previewPaper.semesterLabel ? ` · ${previewPaper.semesterLabel}` : ''} · ${previewPaper.examYear} (${previewPaper.academicSession})`
            : ''
        }
        fileUrl={previewPaper?.fileUrl}
        fileName={previewPaper?.fileName}
      />
    </div>
  );
};
