import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Inbox,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  isSafeDocumentUrl,
} from '../../lib/authenticated-file.ts';
import type { AcademicTree } from '../../lib/types.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import {
  AdminCard,
  AdminCardHeader,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusLabel,
} from './ui/AdminPrimitives.tsx';

export interface DocumentFolderItem {
  id: number;
  name: string;
  parentId: number | null;
  description: string | null;
  category: string;
  universityId: number | null;
  courseId: number | null;
  branchId: number | null;
  semesterId: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  universityShortName: string | null;
  courseShortName: string | null;
  branchShortName: string | null;
  semesterLabel: string | null;
  documentCount: number;
  subfolderCount: number;
}

interface FolderDocRow {
  id: number;
  title: string;
  materialType: string;
  category: string;
  folderId: number | null;
  publicationStatus: string;
  fileUrl: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  downloadCount: number;
  uploadedById: number | null;
  createdAt: string;
  updatedAt: string;
  subjectName: string | null;
  courseShortName: string | null;
  semesterLabel: string | null;
  uploadedByName: string | null;
}

interface AdminFoldersPanelProps {
  academicTree: AcademicTree | null;
  canManageFolders: boolean;
  currentUserId?: number;
  isAssistantAdmin: boolean;
  onNavigateUpload: () => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FOLDER_CATEGORIES = [
  { value: 'general', label: 'General' },
  { value: 'syllabus', label: 'Syllabus' },
  { value: 'notes', label: 'Notes' },
  { value: 'pdfs', label: 'PDFs' },
  { value: 'pyqs', label: 'PYQs' },
  { value: 'practical', label: 'Practical Files' },
  { value: 'academic', label: 'Academic' },
];

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AdminFoldersPanel: React.FC<AdminFoldersPanelProps> = ({
  academicTree,
  canManageFolders,
  currentUserId,
  isAssistantAdmin,
  onNavigateUpload,
  showToast,
}) => {
  const [folders, setFolders] = useState<DocumentFolderItem[]>([]);
  const [unfiledCount, setUnfiledCount] = useState(0);
  const [selectedFolderKey, setSelectedFolderKey] = useState<'all' | 'unfiled' | number>('all');
  const [docs, setDocs] = useState<FolderDocRow[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>('unfiled');
  const [busy, setBusy] = useState(false);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<DocumentFolderItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formParentId, setFormParentId] = useState<string>('');
  const [formCategory, setFormCategory] = useState('general');
  const [formDescription, setFormDescription] = useState('');
  const [formCourseId, setFormCourseId] = useState<string>('');
  const [formSemesterId, setFormSemesterId] = useState<string>('');

  const [deleteTarget, setDeleteTarget] = useState<DocumentFolderItem | null>(null);
  const [previewDoc, setPreviewDoc] = useState<FolderDocRow | null>(null);

  const loadFolders = useCallback(async () => {
    setError(null);
    setLoadingFolders(true);
    try {
      const res = await apiRequest<{ folders: DocumentFolderItem[]; unfiledCount: number }>(
        '/api/admin/folders',
      );
      setFolders(res.folders || []);
      setUnfiledCount(res.unfiledCount || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load document folders.');
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest<{ documents: FolderDocRow[] }>(
        `/api/admin/folders/${String(selectedFolderKey)}/documents${qs}`,
      );
      setDocs(res.documents || []);
      setSelectedDocIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load documents.', 'error');
    } finally {
      setLoadingDocs(false);
    }
  }, [selectedFolderKey, statusFilter, search, showToast]);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const activeFolder =
    typeof selectedFolderKey === 'number' ? folderMap.get(selectedFolderKey) || null : null;

  const breadcrumbs = useMemo(() => {
    if (!activeFolder) return [];
    const trail: DocumentFolderItem[] = [];
    let cursor: DocumentFolderItem | undefined = activeFolder;
    const seen = new Set<number>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId != null ? folderMap.get(cursor.parentId) : undefined;
    }
    return trail;
  }, [activeFolder, folderMap]);

  const visibleChildFolders = useMemo(() => {
    if (selectedFolderKey === 'unfiled') return [];
    const parentId = typeof selectedFolderKey === 'number' ? selectedFolderKey : null;
    return folders.filter((f) => (parentId === null ? f.parentId === null : f.parentId === parentId));
  }, [folders, selectedFolderKey]);

  const orderedFolders = useMemo(() => {
    const out: Array<{ folder: DocumentFolderItem; depth: number }> = [];
    const visit = (parentId: number | null, depth: number) => {
      const children = folders.filter((f) => f.parentId === parentId);
      for (const child of children) {
        out.push({ folder: child, depth });
        visit(child.id, depth + 1);
      }
    };
    visit(null, 0);
    return out;
  }, [folders]);

  const openCreateModal = (parentId: number | null = null) => {
    setEditingFolder(null);
    setFormName('');
    setFormParentId(parentId != null ? String(parentId) : '');
    setFormCategory('general');
    setFormDescription('');
    setFormCourseId('');
    setFormSemesterId('');
    setModalOpen(true);
  };

  const openEditModal = (folder: DocumentFolderItem) => {
    setEditingFolder(folder);
    setFormName(folder.name);
    setFormParentId(folder.parentId != null ? String(folder.parentId) : '');
    setFormCategory(folder.category || 'general');
    setFormDescription(folder.description || '');
    setFormCourseId(folder.courseId != null ? String(folder.courseId) : '');
    setFormSemesterId(folder.semesterId != null ? String(folder.semesterId) : '');
    setModalOpen(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('Enter a folder name.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: formName.trim(),
        parentId: formParentId ? Number(formParentId) : null,
        category: formCategory,
        description: formDescription.trim(),
        courseId: formCourseId ? Number(formCourseId) : null,
        semesterId: formSemesterId ? Number(formSemesterId) : null,
      };
      if (editingFolder) {
        await apiRequest(`/api/admin/folders/${editingFolder.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Folder updated.');
      } else {
        await apiRequest('/api/admin/folders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Folder created.');
      }
      setModalOpen(false);
      await loadFolders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save folder.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ unfiledDocuments: number }>(
        `/api/admin/folders/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (selectedFolderKey === deleteTarget.id) setSelectedFolderKey('all');
      setDeleteTarget(null);
      showToast(
        res.unfiledDocuments > 0
          ? `Folder deleted. ${res.unfiledDocuments} document(s) safely moved to Unfiled.`
          : 'Folder deleted.',
      );
      await Promise.all([loadFolders(), loadDocuments()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete folder.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const canSelectDoc = (doc: FolderDocRow) => {
    if (!isAssistantAdmin) return true;
    return doc.uploadedById === currentUserId && doc.publicationStatus !== 'published';
  };

  const toggleDocSelection = (id: number) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleMoveSelected = async () => {
    if (!selectedDocIds.length) return;
    setBusy(true);
    try {
      const targetId = moveTargetFolderId === 'unfiled' ? null : Number(moveTargetFolderId);
      const res = await apiRequest<{ updatedCount: number }>('/api/admin/folders/assign-documents', {
        method: 'POST',
        body: JSON.stringify({ folderId: targetId, materialIds: selectedDocIds }),
      });
      showToast(
        `Moved ${res.updatedCount} document${res.updatedCount === 1 ? '' : 's'}.`,
      );
      await Promise.all([loadFolders(), loadDocuments()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not move documents.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const availableCourses = academicTree?.courses || [];
  const availableSemesters = useMemo(() => {
    if (!academicTree?.semesters) return [];
    if (!formCourseId) return academicTree.semesters;
    return academicTree.semesters.filter((s) => s.courseId === Number(formCourseId));
  }, [academicTree, formCourseId]);

  const selectableDocs = docs.filter(canSelectDoc);

  if (error) {
    return (
      <div className="space-y-5">
        <AdminPageHeader
          title="Document Folders"
          subtitle="Organize notes, syllabus files, PDFs, and practical resources into folders and subfolders."
        />
        <AdminErrorState message={error} onRetry={loadFolders} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Document Folders"
        subtitle="Organize study materials into nested folders and move files in bulk without altering student links."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                loadFolders();
                loadDocuments();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onNavigateUpload}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#B4CCF7] bg-[#EAF2FF] px-3 text-xs font-semibold text-[#1955DC] transition hover:bg-[#dce8ff] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload PDF</span>
            </button>
            {canManageFolders && (
              <button
                type="button"
                onClick={() =>
                  openCreateModal(typeof selectedFolderKey === 'number' ? selectedFolderKey : null)
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1447BC] cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>
                  {typeof selectedFolderKey === 'number' ? 'New Subfolder' : 'New Folder'}
                </span>
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Folder Tree */}
        <AdminCard className="lg:col-span-4 xl:col-span-3 flex flex-col">
          <AdminCardHeader
            title="Folders"
            subtitle={`${folders.length} total`}
          />
          <div className="p-2.5 space-y-1 max-h-[460px] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedFolderKey('all')}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                selectedFolderKey === 'all'
                  ? 'bg-[#EAF2FF] text-[#1955DC]'
                  : 'text-[#10234B] hover:bg-[#F4F7FC]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <FolderOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">All Documents</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedFolderKey('unfiled')}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                selectedFolderKey === 'unfiled'
                  ? 'bg-[#EAF2FF] text-[#1955DC]'
                  : 'text-[#10234B] hover:bg-[#F4F7FC]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Inbox className="h-4 w-4 shrink-0" />
                <span className="truncate">Unfiled Documents</span>
              </span>
              <span className="text-[11px] font-bold text-[#546B94] tabular-nums">
                {unfiledCount}
              </span>
            </button>

            <div className="my-2 border-t border-[#E7EEF9]" />

            {loadingFolders ? (
              <div className="flex items-center justify-center py-6 text-xs text-[#546B94]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1955DC]" />
                Loading folders...
              </div>
            ) : orderedFolders.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[#546B94]">
                No folders created yet.
              </div>
            ) : (
              orderedFolders.map(({ folder, depth }) => {
                const active = selectedFolderKey === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setSelectedFolderKey(folder.id)}
                    style={{ paddingLeft: `${12 + Math.min(depth, 4) * 14}px` }}
                    className={`flex w-full items-center justify-between rounded-xl pr-2.5 py-2 text-left text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#EAF2FF] font-semibold text-[#1955DC]'
                        : 'text-[#10234B] hover:bg-[#F4F7FC]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#1955DC]' : 'text-[#546B94]'}`} />
                      <span className="truncate">{folder.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-[#6B80A6] tabular-nums">
                      {folder.documentCount}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </AdminCard>

        {/* Right Folder Contents */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {/* Breadcrumb & Active Folder Controls */}
          <AdminCard className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#546B94]">
                <button
                  type="button"
                  onClick={() => setSelectedFolderKey('all')}
                  className="hover:text-[#1955DC] cursor-pointer"
                >
                  Library
                </button>
                {selectedFolderKey === 'unfiled' && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span className="text-[#10234B]">Unfiled Documents</span>
                  </>
                )}
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.id}>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <button
                      type="button"
                      onClick={() => setSelectedFolderKey(crumb.id)}
                      className={`cursor-pointer ${
                        idx === breadcrumbs.length - 1
                          ? 'text-[#10234B]'
                          : 'hover:text-[#1955DC]'
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              {activeFolder && canManageFolders && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(activeFolder)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCE5F5] bg-white px-2.5 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(activeFolder)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>

            {activeFolder?.description && (
              <p className="mt-2 text-xs text-[#546B94]">{activeFolder.description}</p>
            )}

            {/* Subfolders Grid */}
            {visibleChildFolders.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleChildFolders.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedFolderKey(sub.id)}
                    className="group flex items-center justify-between gap-2.5 rounded-xl border border-[#DCE5F5] bg-[#F8FAFE] p-3 text-left transition hover:border-[#B4CCF7] hover:bg-[#EAF2FF]/60 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1955DC]">
                        <Folder className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[#10234B]">
                          {sub.name}
                        </div>
                        <div className="text-[11px] text-[#546B94] tabular-nums">
                          {sub.documentCount} doc{sub.documentCount === 1 ? '' : 's'}
                          {sub.subfolderCount > 0 ? ` · ${sub.subfolderCount} sub` : ''}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#6B80A6] transition group-hover:translate-x-0.5 group-hover:text-[#1955DC]" />
                  </button>
                ))}
              </div>
            )}
          </AdminCard>

          {/* Documents Table Card */}
          <AdminCard>
            <div className="flex flex-col gap-3 border-b border-[#E7EEF9] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B80A6]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search documents in this view..."
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFE] pl-9 pr-3 text-xs text-[#10234B] placeholder:text-[#7B8FB0] focus:border-[#1955DC] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="h-9 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-medium text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="draft">Draft</option>
                  <option value="rejected">Rejected</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            {/* Bulk Move Toolbar */}
            {selectedDocIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C9DBFB] bg-[#EAF2FF] px-4 py-2.5">
                <span className="text-xs font-bold text-[#10234B] tabular-nums">
                  {selectedDocIds.length} selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={moveTargetFolderId}
                    onChange={(e) => setMoveTargetFolderId(e.target.value)}
                    aria-label="Destination folder"
                    className="h-8 rounded-lg border border-[#B4CCF7] bg-white px-2.5 text-xs font-medium text-[#10234B]"
                  >
                    <option value="unfiled">Move to Unfiled</option>
                    {orderedFolders.map(({ folder, depth }) => (
                      <option key={folder.id} value={String(folder.id)}>
                        {'— '.repeat(Math.min(depth, 3))}
                        {folder.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleMoveSelected}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white transition hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    <span>Move</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds([])}
                    className="inline-flex h-8 items-center rounded-lg px-2 text-xs font-semibold text-[#546B94] hover:text-[#10234B] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {loadingDocs ? (
              <div className="flex h-44 items-center justify-center text-xs text-[#546B94]">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1955DC]" />
                Loading documents...
              </div>
            ) : docs.length === 0 ? (
              <AdminEmptyState
                icon={FileText}
                title="No documents in this folder"
                description={
                  selectedFolderKey === 'unfiled'
                    ? 'Every uploaded document is currently organized into a folder.'
                    : 'Upload new PDFs or move existing documents here using the bulk move bar.'
                }
                action={
                  <button
                    type="button"
                    onClick={onNavigateUpload}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Document</span>
                  </button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7EEF9] bg-[#F8FAFE] text-[11px] font-bold uppercase tracking-wide text-[#546B94]">
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all movable documents"
                          checked={
                            selectableDocs.length > 0 &&
                            selectedDocIds.length === selectableDocs.length
                          }
                          onChange={(e) =>
                            setSelectedDocIds(
                              e.target.checked ? selectableDocs.map((d) => d.id) : [],
                            )
                          }
                          disabled={selectableDocs.length === 0}
                          className="rounded border-[#B4CCF7] text-[#1955DC]"
                        />
                      </th>
                      <th className="px-3 py-3">Document</th>
                      <th className="px-3 py-3">Folder</th>
                      <th className="px-3 py-3">Type</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Size</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3FC]">
                    {docs.map((doc) => {
                      const folderName = doc.folderId != null ? folderMap.get(doc.folderId)?.name : null;
                      const movable = canSelectDoc(doc);
                      return (
                        <tr key={doc.id} className="transition hover:bg-[#F8FAFE]">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedDocIds.includes(doc.id)}
                              disabled={!movable}
                              onChange={() => toggleDocSelection(doc.id)}
                              aria-label={`Select ${doc.title}`}
                              className="rounded border-[#B4CCF7] text-[#1955DC] disabled:opacity-40"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-[#10234B] line-clamp-1">
                              {doc.title}
                            </div>
                            <div className="text-[11px] text-[#6B80A6] line-clamp-1">
                              {doc.subjectName || doc.courseShortName || doc.fileName || 'General resource'}
                              {doc.semesterLabel ? ` · ${doc.semesterLabel}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[#546B94]">
                            {folderName ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[#10234B]">
                                <Folder className="h-3 w-3 text-[#1955DC]" />
                                {folderName}
                              </span>
                            ) : (
                              <span className="text-[#7B8FB0]">Unfiled</span>
                            )}
                          </td>
                          <td className="px-3 py-3 capitalize text-[#546B94]">
                            {doc.materialType.replace(/_/g, ' ')}
                          </td>
                          <td className="px-3 py-3">
                            <AdminStatusLabel status={doc.publicationStatus} />
                          </td>
                          <td className="px-3 py-3 text-[#546B94] tabular-nums">
                            {formatBytes(doc.fileSizeBytes)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {isSafeDocumentUrl(doc.fileUrl) && doc.fileUrl ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(doc)}
                                    title="Preview file"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE5F5] text-[#1955DC] transition hover:bg-[#EAF2FF] cursor-pointer"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!doc.fileUrl) return;
                                      try {
                                        const res = await downloadAuthenticatedFile({
                                          dedupeKey: `admin-folder-doc:${doc.id}`,
                                          fileUrl: doc.fileUrl,
                                          fileName: doc.fileName,
                                          title: doc.title,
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
                                    title="Download file"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE5F5] text-[#10234B] transition hover:bg-[#F4F7FC] cursor-pointer"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] text-[#7B8FB0]">No file</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </div>
      </div>

      {/* Create / Edit Folder Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#10234B]/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingFolder ? 'Edit folder' : 'Create folder'}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DCE5F5] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7EEF9] px-5 py-4">
              <h2 className="font-heading text-base font-bold text-[#10234B]">
                {editingFolder ? 'Edit Folder' : 'Create Folder'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFolder} className="p-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                  Folder Name
                </label>
                <input
                  required
                  maxLength={80}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., B.Tech Semester 3 Notes"
                  className="h-10 w-full rounded-xl border border-[#DCE5F5] px-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                    Parent Folder
                  </label>
                  <select
                    value={formParentId}
                    onChange={(e) => setFormParentId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                  >
                    <option value="">None (Top level)</option>
                    {orderedFolders
                      .filter(({ folder }) => folder.id !== editingFolder?.id)
                      .map(({ folder, depth }) => (
                        <option key={folder.id} value={String(folder.id)}>
                          {'— '.repeat(Math.min(depth, 3))}
                          {folder.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                  >
                    {FOLDER_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                    Course (optional)
                  </label>
                  <select
                    value={formCourseId}
                    onChange={(e) => {
                      setFormCourseId(e.target.value);
                      setFormSemesterId('');
                    }}
                    className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                  >
                    <option value="">Any Course</option>
                    {availableCourses.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.shortName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                    Semester (optional)
                  </label>
                  <select
                    value={formSemesterId}
                    onChange={(e) => setFormSemesterId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                  >
                    <option value="">Any Semester</option>
                    {availableSemesters.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Optional note about what belongs in this folder"
                  className="w-full rounded-xl border border-[#DCE5F5] p-3 text-xs text-[#10234B] focus:border-[#1955DC] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-xl border border-[#DCE5F5] px-4 text-xs font-semibold text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-4 text-xs font-semibold text-white transition hover:bg-[#1447BC] disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingFolder ? 'Save Changes' : 'Create Folder'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Folder?"
        description={`Deleting "${deleteTarget?.name || ''}" removes this folder and any subfolders. No uploaded documents will be deleted — they will be moved safely to Unfiled Documents.`}
        confirmLabel="Delete Folder"
        danger={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <PdfViewerModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        itemType="material"
        id={previewDoc?.id || 0}
        title={previewDoc?.title || ''}
        subtitle={
          previewDoc
            ? [
                previewDoc.subjectName,
                previewDoc.semesterLabel,
                previewDoc.fileName,
              ]
                .filter(Boolean)
                .join(' · ')
            : ''
        }
        fileUrl={previewDoc?.fileUrl}
        fileName={previewDoc?.fileName}
      />
    </div>
  );
};
