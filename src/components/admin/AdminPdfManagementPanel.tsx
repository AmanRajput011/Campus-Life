import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, apiUploadFiles } from '../../lib/api.ts';
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  isSafeDocumentUrl,
} from '../../lib/authenticated-file.ts';
import {
  getRoleDisplayLabel,
  isAssistantAdminRole,
  isMainAdminRole,
  isPendingStatus,
  PDF_CATEGORIES,
  PDF_CATEGORY_LABELS,
  PUBLICATION_STATUS_LABELS,
  type AdminPermissions,
} from '../../lib/rbac.ts';
import type { AcademicTree, StudyMaterialItem, SubjectItem } from '../../lib/types.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminPdfManagementPanelProps {
  academicTree: AcademicTree | null;
  subjects: SubjectItem[];
  userRole: string;
  userPermissions: AdminPermissions;
  initialStatusFilter?: string;
  onRefreshStats: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  pending_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  pending_review: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
};

export const AdminPdfManagementPanel: React.FC<AdminPdfManagementPanelProps> = ({
  academicTree,
  subjects,
  userRole,
  userPermissions,
  initialStatusFilter,
  onRefreshStats,
  showToast,
}) => {
  const isMain = isMainAdminRole(userRole);
  const isAssistant = isAssistantAdminRole(userRole);
  const canDirectPublish = isMain || userPermissions.canPublishDirectly;
  const canApprove = isMain || userPermissions.canApproveContent;
  const canDeletePublished = isMain || userPermissions.canDeletePublished;

  const [pdfs, setPdfs] = useState<StudyMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    setStatusFilter(initialStatusFilter || 'all');
  }, [initialStatusFilter]);

  // Upload Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('academic');
  const [universityId, setUniversityId] = useState(0);
  const [courseId, setCourseId] = useState(0);
  const [branchId, setBranchId] = useState(0);
  const [academicYearId, setAcademicYearId] = useState(0);
  const [semesterId, setSemesterId] = useState(0);
  const [subjectId, setSubjectId] = useState(0);
  const [requestedStatus, setRequestedStatus] = useState<'draft' | 'pending_approval' | 'published'>(
    canDirectPublish ? 'published' : 'pending_approval',
  );
  const [notifyUsers, setNotifyUsers] = useState(true);
  const [file, setFile] = useState<File | null>(null);

  // Review Modal State
  const [reviewTarget, setReviewTarget] = useState<{
    pdf: StudyMaterialItem;
    action: 'approve' | 'approve_and_publish' | 'reject' | 'publish' | 'archive' | 'override_publish';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  // Edit Metadata Modal
  const [editTarget, setEditTarget] = useState<StudyMaterialItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('academic');
  const [editResubmit, setEditResubmit] = useState(false);

  // Delete Confirmation
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterialItem | null>(null);
  const [previewPdf, setPreviewPdf] = useState<StudyMaterialItem | null>(null);

  const loadPdfs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      const res = await apiRequest<{ pdfs: StudyMaterialItem[] }>(
        `/api/admin/pdfs${qs.toString() ? `?${qs.toString()}` : ''}`,
      );
      setPdfs(res.pdfs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load PDFs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, showToast]);

  useEffect(() => {
    void loadPdfs();
  }, [loadPdfs]);

  useEffect(() => {
    if (!universityId && academicTree?.universities?.[0]) {
      setUniversityId(academicTree.universities[0].id);
    }
  }, [academicTree, universityId]);

  const coursesForUniv = useMemo(
    () => (academicTree?.courses || []).filter((c) => !universityId || c.universityId === universityId),
    [academicTree, universityId],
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
  const subjectsForSem = useMemo(
    () =>
      subjects.filter(
        (s) => (!courseId || s.courseId === courseId) && (!semesterId || s.semesterId === semesterId),
      ),
    [subjects, courseId, semesterId],
  );

  const visiblePdfs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pdfs;
    return pdfs.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.subjectName || '').toLowerCase().includes(q) ||
        (p.uploadedByName || '').toLowerCase().includes(q),
    );
  }, [pdfs, search]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!universityId || !courseId) {
      showToast('Select a university and course.', 'error');
      return;
    }
    if (!file) {
      showToast('Please attach a PDF file (max 20 MB).', 'error');
      return;
    }
    setBusy(true);
    try {
      const up = await apiUploadFiles([file]);
      const uploaded = up.files[0];
      if (!uploaded) throw new Error('File upload failed.');

      const res = await apiRequest<{ finalStatus: string; broadcast: any }>('/api/admin/pdfs', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          materialType: category === 'syllabus' ? 'syllabus' : 'pdf',
          universityId,
          courseId,
          branchId: branchId || null,
          academicYearId: academicYearId || null,
          semesterId: semesterId || null,
          subjectId: subjectId || null,
          fileUrl: uploaded.fileUrl,
          fileName: uploaded.fileName,
          fileSizeBytes: uploaded.fileSizeBytes,
          mimeType: uploaded.mimeType,
          requestedStatus: canDirectPublish
            ? requestedStatus
            : requestedStatus === 'draft'
              ? 'draft'
              : 'pending_approval',
          notifyUsers,
        }),
      });

      setTitle('');
      setDescription('');
      setFile(null);
      await Promise.all([loadPdfs(), onRefreshStats()]);

      if (res.finalStatus === 'published') {
        showToast(
          res.broadcast
            ? `PDF published & sent to ${res.broadcast.inAppCreatedCount} student(s).`
            : 'PDF published successfully.',
          'success',
        );
      } else if (res.finalStatus === 'pending_approval') {
        showToast('PDF submitted for approval. Vice/Main Admins have been notified.', 'info');
      } else {
        showToast('PDF saved as draft.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ broadcast: any }>(
        `/api/admin/pdfs/${reviewTarget.pdf.id}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: reviewTarget.action,
            reviewNotes: reviewNotes.trim(),
            notifyUsers: true,
          }),
        },
      );
      setReviewTarget(null);
      setReviewNotes('');
      await Promise.all([loadPdfs(), onRefreshStats()]);
      if (reviewTarget.action === 'approve_and_publish' || reviewTarget.action === 'publish' || reviewTarget.action === 'override_publish') {
        showToast(
          res.broadcast
            ? `PDF published & notified ${res.broadcast.inAppCreatedCount} user(s).`
            : 'PDF published successfully.',
          'success',
        );
      } else if (reviewTarget.action === 'reject') {
        showToast('PDF rejected and uploader notified.', 'info');
      } else {
        showToast('PDF review updated.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (pdf: StudyMaterialItem) => {
    setEditTarget(pdf);
    setEditTitle(pdf.title);
    setEditDesc(pdf.description || '');
    setEditCategory(pdf.category || 'academic');
    setEditResubmit(pdf.publicationStatus === 'rejected' || pdf.publicationStatus === 'draft');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pdfs/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc.trim(),
          category: editCategory,
          resubmitForApproval: editResubmit,
        }),
      });
      setEditTarget(null);
      showToast('PDF details updated.', 'success');
      await loadPdfs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pdfs/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      showToast('PDF deleted.', 'info');
      await Promise.all([loadPdfs(), onRefreshStats()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Upload Form */}
      {(isMain || userPermissions.canUploadPdfs) && (
        <form
          onSubmit={handleUpload}
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-bold text-[#102A66]">
                Upload & Submit PDF
              </h2>
              <p className="text-xs text-slate-500">
                {isAssistant
                  ? 'Assistant Admin submissions enter Pending Approval until reviewed by a Vice Admin or Main Admin.'
                  : canDirectPublish
                    ? 'You can publish PDFs directly and notify students immediately, or save as draft.'
                    : 'Direct publishing requires Main Admin permission. Uploaded PDFs enter Pending Approval.'}
              </p>
            </div>
            <span className="rounded-md bg-[#EAF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1454E8]">
              {getRoleDisplayLabel(userRole)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="PDF Title *"
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs sm:col-span-2"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              {PDF_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PDF_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description of this PDF..."
            className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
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
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs"
            >
              <option value={0}>University *</option>
              {(academicTree?.universities || []).map((u) => (
                <option key={u.id} value={u.id}>{u.shortName}</option>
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
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs"
            >
              <option value={0}>Course *</option>
              {coursesForUniv.map((c) => (
                <option key={c.id} value={c.id}>{c.shortName}</option>
              ))}
            </select>
            <select
              value={branchId}
              disabled={!courseId}
              onChange={(e) => setBranchId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:opacity-50"
            >
              <option value={0}>Branch (All)</option>
              {branchesForCourse.map((b) => (
                <option key={b.id} value={b.id}>{b.shortName}</option>
              ))}
            </select>
            <select
              value={academicYearId}
              disabled={!courseId}
              onChange={(e) => {
                setAcademicYearId(Number(e.target.value));
                setSemesterId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:opacity-50"
            >
              <option value={0}>Academic Year</option>
              {yearsForCourse.map((y) => (
                <option key={y.id} value={y.id}>{y.label}</option>
              ))}
            </select>
            <select
              value={semesterId}
              disabled={!courseId}
              onChange={(e) => {
                setSemesterId(Number(e.target.value));
                setSubjectId(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:opacity-50"
            >
              <option value={0}>Semester</option>
              {semsForYear.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <select
              value={subjectId}
              disabled={!courseId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:opacity-50"
            >
              <option value={0}>Subject (Optional)</option>
              {subjectsForSem.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-3.5 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
                <Upload className="h-3.5 w-3.5" />
                <span className="max-w-[180px] truncate">{file?.name || 'Attach PDF File *'}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <select
                value={requestedStatus}
                onChange={(e) =>
                  setRequestedStatus(
                    e.target.value as 'draft' | 'pending_approval' | 'published',
                  )
                }
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
              >
                <option value="draft">Save as Draft</option>
                <option value="pending_approval">Submit for Approval</option>
                {canDirectPublish && <option value="published">Publish Now</option>}
              </select>

              {canDirectPublish && requestedStatus === 'published' && (
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyUsers}
                    onChange={(e) => setNotifyUsers(e.target.checked)}
                    className="accent-[#1454E8]"
                  />
                  Notify students
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              <span>
                {requestedStatus === 'published' && canDirectPublish
                  ? 'Upload & Publish'
                  : requestedStatus === 'draft'
                    ? 'Save Draft'
                    : 'Submit for Approval'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PDF title, subject, or uploader..."
            className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-[#1454E8] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="published">Published</option>
          <option value="rejected">Rejected</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
        >
          <option value="all">All Categories</option>
          {PDF_CATEGORIES.map((c) => (
            <option key={c} value={c}>{PDF_CATEGORY_LABELS[c]}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void loadPdfs()}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* PDF Directory */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="font-heading text-sm font-bold text-[#102A66]">
            {isAssistant ? 'My Submitted PDFs' : 'PDF Repository & Approval Queue'}
          </h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {visiblePdfs.length} PDF{visiblePdfs.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#1454E8]" />
          </div>
        ) : visiblePdfs.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            No PDFs match your current filters.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {visiblePdfs.map((pdf) => {
              const statusClass = STATUS_BADGE[pdf.publicationStatus] || STATUS_BADGE.draft;
              const isPending = isPendingStatus(pdf.publicationStatus);
              const isPublished = pdf.publicationStatus === 'published';
              const canEdit = isAssistant
                ? ['draft', 'pending_approval', 'pending_review', 'rejected'].includes(pdf.publicationStatus)
                : true;
              const canDelete = isMain || (!isPublished && !isAssistant) || (!isPublished && isAssistant) || (isPublished && canDeletePublished);

              return (
                <div key={pdf.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-heading text-sm font-bold text-[#102A66]">
                          {pdf.title}
                        </span>
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusClass}`}>
                          {PUBLICATION_STATUS_LABELS[pdf.publicationStatus] || pdf.publicationStatus}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {PDF_CATEGORY_LABELS[pdf.category || 'academic'] || pdf.category}
                        </span>
                      </div>

                      {pdf.description && (
                        <p className="text-slate-600 leading-relaxed">{pdf.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>
                          {[pdf.universityShortName, pdf.courseShortName, pdf.branchShortName, pdf.yearLabel, pdf.semesterLabel, pdf.subjectName]
                            .filter(Boolean)
                            .join(' · ') || 'General'}
                        </span>
                        <span>
                          Uploaded by{' '}
                          <strong className="text-[#102A66]">
                            {pdf.uploadedByName || pdf.uploadedByEmail || 'Admin'}
                          </strong>
                          {pdf.uploadedByRole && ` (${getRoleDisplayLabel(pdf.uploadedByRole)})`}
                        </span>
                        <span className="tabular-nums">
                          {new Date(pdf.createdAt).toLocaleDateString()}
                        </span>
                        {pdf.fileSizeBytes ? (
                          <span className="tabular-nums">
                            {(pdf.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                          </span>
                        ) : null}
                      </div>

                      {pdf.reviewNotes && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900">
                          <strong>Review Note:</strong> {pdf.reviewNotes}
                          {pdf.reviewedByName && ` — ${pdf.reviewedByName}`}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isSafeDocumentUrl(pdf.fileUrl) && pdf.fileUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewPdf(pdf)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-[#102A66] hover:bg-slate-50 cursor-pointer"
                          >
                            <ExternalLink className="h-3 w-3" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!pdf.fileUrl) return;
                              try {
                                const res = await downloadAuthenticatedFile({
                                  dedupeKey: `admin-pdf:${pdf.id}`,
                                  fileUrl: pdf.fileUrl,
                                  fileName: pdf.fileName,
                                  title: pdf.title,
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
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-[#102A66] hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3 w-3" /> Download
                          </button>
                        </>
                      )}

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEditModal(pdf)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      )}

                      {canApprove && (isPending || pdf.publicationStatus === 'approved') && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ pdf, action: 'approve_and_publish' });
                            setReviewNotes('');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve & Publish
                        </button>
                      )}

                      {canApprove && isPending && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ pdf, action: 'reject' });
                            setReviewNotes('');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      )}

                      {isMain && !isPublished && !isPending && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ pdf, action: 'override_publish' });
                            setReviewNotes('');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-[#1454E8] px-2.5 text-[11px] font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer"
                        >
                          <ShieldAlert className="h-3 w-3" /> Override Publish
                        </button>
                      )}

                      {canApprove && isPublished && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ pdf, action: 'archive' });
                            setReviewNotes('');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Archive className="h-3 w-3" /> Archive
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(pdf)}
                          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-[#102A66] capitalize">
                {reviewTarget.action.replace(/_/g, ' ')} PDF
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              <strong>{reviewTarget.pdf.title}</strong>
              {reviewTarget.action === 'approve_and_publish' || reviewTarget.action === 'override_publish'
                ? ' will become immediately visible to students and trigger notifications.'
                : reviewTarget.action === 'reject'
                  ? ' will be returned to the uploader with your feedback.'
                  : ' will be updated.'}
            </p>
            <textarea
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Optional review note or feedback for the uploader..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmReview()}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                  reviewTarget.action === 'reject' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#1454E8] hover:bg-[#0E3EB5]'
                }`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-[#102A66]">Edit PDF Metadata</h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="PDF Title"
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
            />
            <select
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              {PDF_CATEGORIES.map((c) => (
                <option key={c} value={c}>{PDF_CATEGORY_LABELS[c]}</option>
              ))}
            </select>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="Description..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
            />
            {['draft', 'rejected'].includes(editTarget.publicationStatus) && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editResubmit}
                  onChange={(e) => setEditResubmit(e.target.checked)}
                  className="accent-[#1454E8]"
                />
                Resubmit for Approval
              </label>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete PDF?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title || ''}"?`}
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <PdfViewerModal
        open={Boolean(previewPdf)}
        onClose={() => setPreviewPdf(null)}
        itemType="material"
        id={previewPdf?.id || 0}
        title={previewPdf?.title || ''}
        subtitle={
          previewPdf
            ? [
                previewPdf.subjectName,
                previewPdf.semesterLabel,
                previewPdf.fileName,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={previewPdf?.fileUrl}
        fileName={previewPdf?.fileName}
      />
    </div>
  );
};
