import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  Flag,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AdminAcademicPanel } from '../components/admin/AdminAcademicPanel.tsx';
import { AdminSyllabusPanel } from '../components/admin/AdminSyllabusPanel.tsx';
import { AdminStudyMaterialsPanel } from '../components/admin/AdminStudyMaterialsPanel.tsx';
import { AdminStudentsPanel, type AdminUserRow } from '../components/admin/AdminStudentsPanel.tsx';
import { AdminAnnouncementsPanel } from '../components/admin/AdminAnnouncementsPanel.tsx';
import { AdminManagementPanel } from '../components/admin/AdminManagementPanel.tsx';
import { AdminPdfManagementPanel } from '../components/admin/AdminPdfManagementPanel.tsx';
import { AdminExamPdfsPanel } from '../components/admin/AdminExamPdfsPanel.tsx';
import { AdminFoldersPanel } from '../components/admin/AdminFoldersPanel.tsx';
import { AdminAnalyticsPanel } from '../components/admin/AdminAnalyticsPanel.tsx';
import { AdminSystemSettingsPanel } from '../components/admin/AdminSystemSettingsPanel.tsx';
import { AdminVersionPanel } from '../components/admin/AdminVersionPanel.tsx';
import {
  AdminOverviewPanel,
  type AdminActivityRow,
  type AdminActivitySummaryRow,
  type AdminStatsPayload,
} from '../components/admin/AdminOverviewPanel.tsx';
import { AdminSidebar, type AdminNavGroup } from '../components/admin/AdminSidebar.tsx';
import { ConfirmDialog } from '../components/admin/ConfirmDialog.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest, apiUploadFiles } from '../lib/api.ts';
import {
  getRoleDisplayLabel,
  isAssistantAdminRole,
  isMainAdminRole,
  isViceAdminRole,
  resolveEffectivePermissions,
} from '../lib/rbac.ts';
import {
  APPROVED_QUESTION_MARKS,
  INVALID_QUESTION_MARKS_ERROR,
  filterApprovedExamTypes,
  isApprovedQuestionMarks,
  type AnnouncementItem,
  type StudyMaterialItem,
  type SubjectItem,
} from '../lib/types.ts';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'audit'
  | 'students'
  | 'management'
  | 'syllabus'
  | 'materials'
  | 'questions'
  | 'put_pdfs'
  | 'external_pdfs'
  | 'pyqs'
  | 'academic'
  | 'announcements'
  | 'pdfs'
  | 'folders'
  | 'approvals'
  | 'reports'
  | 'versions'
  | 'system';

const SIDEBAR_COLLAPSED_KEY = 'campus-admin-sidebar-collapsed';

export const AdminConsolePage: React.FC = () => {
  const { profile, academicTree, refreshAcademicTree, logout, showToast } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminStatsPayload | null>(null);
  const [recentMaterials, setRecentMaterials] = useState<any[]>([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<AdminActivityRow[]>([]);
  const [adminActivityOverview, setAdminActivityOverview] = useState<AdminActivitySummaryRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [pyqs, setPyqs] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [deletePyqTarget, setDeletePyqTarget] = useState<{ id: number; title: string } | null>(null);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<{ id: number; text: string } | null>(null);

  // Question form + edit + filters + bulk import
  const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);
  const [qForm, setQForm] = useState({
    subjectId: 0,
    unitId: 0,
    questionText: '',
    marks: 2,
    difficulty: 'medium',
    askedInYears: '',
    answerText: '',
    explanation: '',
    publicationStatus: 'published',
  });
  const [qFilterText, setQFilterText] = useState('');
  const [qFilterMarks, setQFilterMarks] = useState('');
  const [csvText, setCsvText] = useState('');

  // PYQ form
  const [pyqForm, setPyqForm] = useState({
    title: '',
    subjectId: 0,
    examinationTypeId: 0,
    examYear: 2025,
    academicSession: '2024-25',
    publicationStatus: 'published',
  });
  const [pyqFiles, setPyqFiles] = useState<File[]>([]);

  const isMainAdmin = isMainAdminRole(profile?.role);
  const isViceAdmin = isViceAdminRole(profile?.role);
  const isAssistantAdmin = isAssistantAdminRole(profile?.role);
  const isSuperAdmin = isMainAdmin;
  const effectivePerms = resolveEffectivePermissions(
    profile?.role,
    profile?.permissions,
    profile?.accountStatus,
  );
  const canManageAdmins = isMainAdmin || isViceAdmin;
  const canManageStructure = isMainAdmin || (isViceAdmin && effectivePerms.canManageAcademic);
  const canViewStudents = isMainAdmin || isViceAdmin;
  const canViewAudit = isMainAdmin || isViceAdmin;
  const canViewReports = isMainAdmin || isViceAdmin;
  const canViewSystem = isMainAdmin || isViceAdmin;
  const roleLabel = getRoleDisplayLabel(profile?.role);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    if (
      (tab === 'management' && !canManageAdmins) ||
      (tab === 'students' && !canViewStudents) ||
      (tab === 'audit' && !canViewAudit) ||
      (tab === 'reports' && !canViewReports) ||
      (tab === 'versions' && !canViewSystem) ||
      (tab === 'system' && !canViewSystem) ||
      (tab === 'academic' && !canManageStructure)
    ) {
      setTab('overview');
    }
  }, [tab, canManageAdmins, canViewStudents, canViewAudit, canViewReports, canViewSystem, canManageStructure]);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [statsRes, subjRes] = await Promise.all([
        apiRequest<{
          stats: AdminStatsPayload;
          recentMaterials: any[];
          recentAnnouncements?: any[];
          recentActivities?: AdminActivityRow[];
          adminActivityOverview?: AdminActivitySummaryRow[];
        }>('/api/admin/stats'),
        apiRequest<{ subjects: SubjectItem[] }>('/api/admin/subjects'),
      ]);
      setStats(statsRes.stats);
      setRecentMaterials(statsRes.recentMaterials || []);
      setRecentAnnouncements(statsRes.recentAnnouncements || []);
      setRecentActivities(statsRes.recentActivities || []);
      setAdminActivityOverview(statsRes.adminActivityOverview || []);
      setSubjects(subjRes.subjects || []);

      if (tab === 'syllabus' || tab === 'materials') {
        const res = await apiRequest<{ materials: StudyMaterialItem[] }>('/api/admin/materials');
        setMaterials(res.materials);
      } else if (tab === 'students' && canViewStudents) {
        const res = await apiRequest<{ users: AdminUserRow[] }>('/api/admin/users');
        setUsers(res.users);
      } else if (tab === 'announcements') {
        const res = await apiRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements');
        setAnnouncements(res.announcements);
      } else if (tab === 'pyqs') {
        const res = await apiRequest<{ pyqs: any[] }>('/api/admin/pyqs');
        setPyqs(res.pyqs);
      } else if (tab === 'questions') {
        const res = await apiRequest<{ questions: any[] }>('/api/admin/questions');
        setQuestions(res.questions);
      } else if (tab === 'reports' && canViewReports) {
        const res = await apiRequest<{ reports: any[] }>('/api/admin/reports');
        setReports(res.reports);
      } else if (tab === 'audit' && canViewAudit) {
        const res = await apiRequest<{ logs: any[] }>('/api/admin/audit-logs');
        setAuditLogs(res.logs);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load admin data.';
      setLoadError(message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, canViewStudents, canViewAudit, canViewReports, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const subjectById = (id: number) => subjects.find((s) => s.id === id);

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQForm({
      subjectId: 0,
      unitId: 0,
      questionText: '',
      marks: 2,
      difficulty: 'medium',
      askedInYears: '',
      answerText: '',
      explanation: '',
      publicationStatus: isAssistantAdmin ? 'pending_review' : 'published',
    });
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const subj = subjectById(qForm.subjectId);
    if (!subj || qForm.questionText.trim().length < 5) {
      showToast('Select a subject and enter the question text.', 'error');
      return;
    }
    const parsedMarks = Number(qForm.marks);
    if (!isApprovedQuestionMarks(parsedMarks)) {
      showToast(INVALID_QUESTION_MARKS_ERROR, 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        universityId: subj.universityId,
        courseId: subj.courseId,
        branchId: subj.branchIds && subj.branchIds.length === 1 ? subj.branchIds[0] : null,
        semesterId: subj.semesterId,
        subjectId: subj.id,
        unitId: qForm.unitId || null,
        questionText: qForm.questionText.trim(),
        marks: parsedMarks,
        difficulty: qForm.difficulty,
        askedInYears: qForm.askedInYears.trim(),
        answerText: qForm.answerText.trim(),
        explanation: qForm.explanation.trim(),
        publicationStatus: qForm.publicationStatus,
      };
      if (editingQuestionId) {
        await apiRequest(`/api/admin/questions/${editingQuestionId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Important question updated.');
        setEditingQuestionId(null);
      } else {
        await apiRequest('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Important question saved.');
      }
      setQForm((p) => ({ ...p, questionText: '', answerText: '', explanation: '', askedInYears: '' }));
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save question.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEditQuestion = (item: any) => {
    setEditingQuestionId(item.id);
    setQForm({
      subjectId: Number(item.subjectId) || 0,
      unitId: Number(item.unitId) || 0,
      questionText: String(item.questionText || ''),
      marks: isApprovedQuestionMarks(Number(item.marks)) ? Number(item.marks) : 2,
      difficulty: item.difficulty === 'easy' || item.difficulty === 'hard' ? item.difficulty : 'medium',
      askedInYears: String(item.askedInYears || ''),
      answerText: String(item.answerText || ''),
      explanation: String(item.explanation || ''),
      publicationStatus: String(item.publicationStatus || 'draft'),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuestionStatusChange = async (id: number, publicationStatus: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/questions/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ publicationStatus }),
      });
      await loadAll();
      showToast(`Question status updated to ${publicationStatus.replace('_', ' ')}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteQuestion = async () => {
    if (!deleteQuestionTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/questions/${deleteQuestionTarget.id}`, { method: 'DELETE' });
      if (editingQuestionId === deleteQuestionTarget.id) resetQuestionForm();
      setDeleteQuestionTarget(null);
      await loadAll();
      showToast('Question deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete question.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkImportCsv = async () => {
    const subj = subjectById(qForm.subjectId);
    if (!subj) {
      showToast('Select a target subject first.', 'error');
      return;
    }
    const rawLines = csvText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const rows: {
      questionText: string;
      marks: 2 | 7;
      difficulty: 'easy' | 'medium' | 'hard';
      askedInYears: string;
      answerText: string;
    }[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const [questionText, marksStr, diff, askedInYears, answerText] = rawLines[i]!
        .split('|')
        .map((s) => s.trim());
      if (!questionText || questionText.length < 5) {
        showToast(`Line ${i + 1}: Enter a valid question text (at least 5 characters).`, 'error');
        return;
      }
      const m = Number(marksStr);
      if (!marksStr || !isApprovedQuestionMarks(m)) {
        showToast(`Line ${i + 1}: ${INVALID_QUESTION_MARKS_ERROR}`, 'error');
        return;
      }
      const d = diff === 'easy' || diff === 'hard' ? diff : 'medium';
      rows.push({
        questionText,
        marks: m,
        difficulty: d,
        askedInYears: askedInYears || '',
        answerText: answerText || '',
      });
    }

    if (!rows.length) {
      showToast('Use format: Question | Marks (2 or 7) | easy/medium/hard | Years | Answer', 'error');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ imported: number }>('/api/admin/questions/import', {
        method: 'POST',
        body: JSON.stringify({
          universityId: subj.universityId,
          courseId: subj.courseId,
          branchId: subj.branchIds && subj.branchIds.length === 1 ? subj.branchIds[0] : null,
          semesterId: subj.semesterId,
          subjectId: subj.id,
          unitId: qForm.unitId || null,
          publicationStatus: qForm.publicationStatus,
          rows,
        }),
      });
      setCsvText('');
      await loadAll();
      showToast(`Imported ${res.imported} questions.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPyq = async (e: React.FormEvent) => {
    e.preventDefault();
    const subj = subjectById(pyqForm.subjectId);
    if (!subj || !pyqForm.title.trim()) {
      showToast('Select a subject and enter paper title.', 'error');
      return;
    }
    if (!pyqForm.examinationTypeId) {
      showToast('Select PUT or External examination type.', 'error');
      return;
    }
    const file = pyqFiles[0];
    if (!file || (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf')) {
      showToast('Attach a valid PDF question paper (.pdf).', 'error');
      return;
    }
    setBusy(true);
    try {
      const up = await apiUploadFiles([file]);
      const fileMeta = up.files[0];
      if (!fileMeta) throw new Error('PDF upload failed.');
      await apiRequest('/api/admin/pyqs', {
        method: 'POST',
        body: JSON.stringify({
          title: pyqForm.title.trim(),
          universityId: subj.universityId,
          courseId: subj.courseId,
          semesterId: subj.semesterId,
          subjectId: subj.id,
          examinationTypeId: pyqForm.examinationTypeId,
          examYear: Number(pyqForm.examYear),
          academicSession: pyqForm.academicSession,
          ...fileMeta,
          publicationStatus: pyqForm.publicationStatus,
        }),
      });
      setPyqForm((p) => ({ ...p, title: '' }));
      setPyqFiles([]);
      await loadAll();
      showToast('Previous-year question paper added.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save PYQ.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeletePyq = async () => {
    if (!deletePyqTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pyqs/${deletePyqTarget.id}`, { method: 'DELETE' });
      setDeletePyqTarget(null);
      showToast('PYQ paper deleted.');
      await loadAll();
    } catch {
      showToast('Could not delete PYQ paper.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const navGroups: AdminNavGroup[] = [
    {
      title: 'Dashboard',
      items: [
        { key: 'overview', label: 'Overview', icon: LayoutDashboard },
        { key: 'analytics', label: 'Analytics', icon: BarChart3 },
        ...(canViewAudit
          ? [{ key: 'audit', label: 'Activity Logs', icon: ClipboardList }]
          : []),
      ],
    },
    ...(canViewStudents || canManageAdmins
      ? [
          {
            title: 'User Management',
            items: [
              ...(canViewStudents ? [{ key: 'students', label: 'Students', icon: Users }] : []),
              ...(canManageAdmins
                ? [{ key: 'management', label: 'Admins & Roles', icon: ShieldCheck }]
                : []),
            ],
          },
        ]
      : []),
    {
      title: 'Academic Management',
      items: [
        { key: 'syllabus', label: 'Syllabus', icon: FileSpreadsheet },
        { key: 'materials', label: 'Notes & Materials', icon: BookOpen },
        { key: 'questions', label: 'Important Questions', icon: HelpCircle },
        { key: 'put_pdfs', label: 'PUT PDF Management', icon: FileText },
        { key: 'external_pdfs', label: 'External PDF Management', icon: FileText },
        { key: 'pyqs', label: 'PYQs', icon: FileText },
        ...(canManageStructure
          ? [{ key: 'academic', label: 'Subjects & Semesters', icon: Building2 }]
          : []),
      ],
    },
    {
      title: 'Content Management',
      items: [
        { key: 'announcements', label: 'Notices & Push Alerts', icon: Megaphone },
        { key: 'pdfs', label: 'Document Library', icon: FileText },
        { key: 'folders', label: 'Document Folders', icon: FolderKanban },
        {
          key: 'approvals',
          label: 'Pending Approvals',
          icon: Clock,
          badge: stats?.pendingApprovals ?? 0,
        },
        ...(canViewReports
          ? [
              {
                key: 'reports',
                label: 'Content Reports',
                icon: Flag,
                badge: stats?.openReports ?? 0,
              },
            ]
          : []),
      ],
    },
    ...(canViewSystem
      ? [
          {
            title: 'Platform',
            items: [
              { key: 'versions', label: 'App Updates & Versions', icon: RefreshCw },
              { key: 'system', label: 'System & Settings', icon: Settings },
            ],
          },
        ]
      : []),
  ];

  const allNavItems = navGroups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.title })));
  const activeNav = allNavItems.find((i) => i.key === tab) || allNavItems[0];

  const selectTab = (next: string) => {
    setTab(next as AdminTab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-[#F4F7FC] text-[#10234B]">
      <AdminSidebar
        groups={navGroups}
        activeKey={tab}
        onSelect={selectTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userName={profile?.fullName}
        userEmail={profile?.email}
        roleLabel={roleLabel}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-pt sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-[#DCE5F5] bg-white/95 px-3 py-2 backdrop-blur-sm sm:gap-4 sm:px-6 sm:py-0">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#10234B] transition hover:bg-[#EAF2FF] lg:hidden cursor-pointer"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <div className="hidden text-[11px] font-medium text-[#546B94] sm:block">
                {activeNav.group}
              </div>
              <div className="truncate font-heading text-base font-bold leading-tight text-[#10234B]">
                {activeNav.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden rounded-lg bg-[#EAF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1955DC] md:inline-flex">
              {roleLabel}
            </span>
            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] transition hover:border-[#B4CCF7] hover:bg-[#F5F8FE] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Student View</span>
              <span className="sm:hidden">Student</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#546B94] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer lg:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="safe-pb mx-auto w-full max-w-[1440px] flex-1 p-3 sm:p-6">
          {loading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-[#546B94]">
              <Loader2 className="h-7 w-7 animate-spin text-[#1955DC]" />
              <span className="text-xs font-medium">Loading admin workspace...</span>
            </div>
          ) : (
            <>
              {/* Overview Dashboard */}
              {tab === 'overview' && (
                <AdminOverviewPanel
                  stats={stats}
                  recentMaterials={recentMaterials}
                  recentAnnouncements={recentAnnouncements}
                  recentActivities={recentActivities}
                  adminActivityOverview={adminActivityOverview}
                  error={loadError}
                  onRetry={loadAll}
                  isAssistantAdmin={isAssistantAdmin}
                  canManageAdmins={canManageAdmins}
                  canManageStructure={canManageStructure}
                  canViewStudents={canViewStudents}
                  canViewAudit={canViewAudit}
                  onNavigate={selectTab}
                  userName={profile?.fullName}
                />
              )}

              {tab === 'analytics' && <AdminAnalyticsPanel />}

              {tab === 'management' && canManageAdmins && (
                <AdminManagementPanel
                  isMainAdmin={isMainAdmin}
                  currentUserId={profile?.id}
                  showToast={showToast}
                />
              )}

              {(tab === 'pdfs' || tab === 'approvals') && (
                <AdminPdfManagementPanel
                  academicTree={academicTree}
                  subjects={subjects}
                  userRole={profile?.role || 'assistant_admin'}
                  userPermissions={effectivePerms}
                  initialStatusFilter={tab === 'approvals' ? 'pending_approval' : 'all'}
                  onRefreshStats={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'folders' && (
                <AdminFoldersPanel
                  academicTree={academicTree}
                  canManageFolders={isMainAdmin || isViceAdmin}
                  currentUserId={profile?.id}
                  isAssistantAdmin={isAssistantAdmin}
                  onNavigateUpload={() => selectTab('pdfs')}
                  showToast={showToast}
                />
              )}

              {tab === 'versions' && canViewSystem && (
                <AdminVersionPanel
                  isMainAdmin={isMainAdmin}
                  showToast={showToast}
                />
              )}

              {tab === 'system' && canViewSystem && (
                <AdminSystemSettingsPanel
                  isMainAdmin={isMainAdmin}
                  showToast={showToast}
                />
              )}

              {tab === 'academic' && canManageStructure && (
                <AdminAcademicPanel
                  academicTree={academicTree}
                  subjects={subjects}
                  canManageStructure={canManageStructure}
                  canDeleteUniversity={isSuperAdmin}
                  onRefresh={loadAll}
                  refreshAcademicTree={refreshAcademicTree}
                  showToast={showToast}
                />
              )}

              {tab === 'syllabus' && (
                <AdminSyllabusPanel
                  academicTree={academicTree}
                  materials={materials}
                  onRefresh={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'materials' && (
                <AdminStudyMaterialsPanel
                  academicTree={academicTree}
                  subjects={subjects}
                  materials={materials}
                  onRefresh={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'students' && canViewStudents && (
                <AdminStudentsPanel
                  users={users}
                  academicTree={academicTree}
                  isSuperAdmin={isSuperAdmin}
                  currentUserId={profile?.id}
                  onRefresh={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'announcements' && (
                <AdminAnnouncementsPanel
                  academicTree={academicTree}
                  announcements={announcements}
                  userRole={profile?.role}
                  userPermissions={effectivePerms}
                  onRefresh={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'put_pdfs' && (
                <AdminExamPdfsPanel
                  examCode="PUT"
                  academicTree={academicTree}
                  subjects={subjects}
                  isAssistantAdmin={isAssistantAdmin}
                  currentUserId={profile?.id}
                  onRefreshStats={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'external_pdfs' && (
                <AdminExamPdfsPanel
                  examCode="EXTERNAL"
                  academicTree={academicTree}
                  subjects={subjects}
                  isAssistantAdmin={isAssistantAdmin}
                  currentUserId={profile?.id}
                  onRefreshStats={loadAll}
                  showToast={showToast}
                />
              )}

              {tab === 'pyqs' && (
                <div className="space-y-5">
                  <form onSubmit={handleAddPyq} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <h2 className="font-heading text-sm font-bold text-[#102A66]">Upload PYQ Paper</h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <select
                        required
                        value={pyqForm.subjectId}
                        onChange={(e) => setPyqForm((p) => ({ ...p, subjectId: Number(e.target.value) }))}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                      >
                        <option value={0}>Select Subject...</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                        ))}
                      </select>
                      <input
                        required
                        value={pyqForm.title}
                        onChange={(e) => setPyqForm((p) => ({ ...p, title: e.target.value }))}
                        placeholder="Paper Title"
                        className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                      />
                      <select
                        value={pyqForm.examinationTypeId}
                        onChange={(e) => setPyqForm((p) => ({ ...p, examinationTypeId: Number(e.target.value) }))}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                      >
                        <option value={0}>Select Exam Type</option>
                        {filterApprovedExamTypes(academicTree?.examinationTypes || []).map((et) => (
                          <option key={et.id} value={et.id}>{et.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="number"
                        value={pyqForm.examYear}
                        onChange={(e) => setPyqForm((p) => ({ ...p, examYear: Number(e.target.value) }))}
                        className="h-9 w-24 rounded-lg border border-slate-200 px-3 text-xs tabular-nums"
                      />
                      <input
                        value={pyqForm.academicSession}
                        onChange={(e) => setPyqForm((p) => ({ ...p, academicSession: e.target.value }))}
                        placeholder="Session (2024-25)"
                        className="h-9 w-32 rounded-lg border border-slate-200 px-3 text-xs"
                      />
                      <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#1454E8]/45 bg-[#EAF2FF]/60 px-3.5 text-xs font-semibold text-[#1454E8] hover:bg-[#EAF2FF]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{pyqFiles[0]?.name || 'Attach Paper PDF'}</span>
                        <input
                          type="file"
                          accept=".pdf"
                          className="hidden"
                          onChange={(e) => setPyqFiles(Array.from(e.target.files || []))}
                        />
                      </label>
                      <button
                        disabled={busy}
                        type="submit"
                        className="h-9 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        Save Paper
                      </button>
                    </div>
                  </form>

                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 px-4 py-3 font-heading text-sm font-bold text-[#102A66]">
                      Stored Papers ({pyqs.length})
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {pyqs.length === 0 ? (
                        <p className="px-4 py-8 text-center text-slate-500">No PYQ papers uploaded yet.</p>
                      ) : (
                        pyqs.map((p) => (
                          <div key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                            <div>
                              <div className="font-semibold text-[#102A66]">{p.title}</div>
                              <div className="text-slate-500 tabular-nums">
                                {p.subjectName} · {p.examYear} · {p.academicSession}
                                {p.examTypeName ? ` · ${p.examTypeName}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-semibold capitalize text-emerald-700">{p.publicationStatus}</span>
                              <button
                                type="button"
                                onClick={() => setDeletePyqTarget({ id: p.id, title: p.title })}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'questions' && (() => {
                const selectedSubjectUnits = subjectById(qForm.subjectId)?.units || [];
                const approvedQuestions = questions.filter((item) => isApprovedQuestionMarks(Number(item.marks)));
                const filteredQuestions = approvedQuestions.filter((item) => {
                  if (qFilterMarks && String(item.marks) !== qFilterMarks) return false;
                  if (qFilterText.trim()) {
                    const needle = qFilterText.trim().toLowerCase();
                    const hay = `${item.questionText || ''} ${item.subjectName || ''} ${item.subjectCode || ''} ${item.unitTitle || ''}`.toLowerCase();
                    if (!hay.includes(needle)) return false;
                  }
                  return true;
                });
                const twoMarkCount = approvedQuestions.filter((item) => Number(item.marks) === 2).length;
                const sevenMarkCount = approvedQuestions.filter((item) => Number(item.marks) === 7).length;

                return (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      <form onSubmit={handleSaveQuestion} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-heading text-sm font-bold text-[#102A66]">
                            {editingQuestionId ? `Edit Question #${editingQuestionId}` : 'Add Important Question'}
                          </h2>
                          {editingQuestionId && (
                            <button
                              type="button"
                              onClick={resetQuestionForm}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" /> Cancel Edit
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            required
                            value={qForm.subjectId}
                            onChange={(e) => setQForm((p) => ({ ...p, subjectId: Number(e.target.value), unitId: 0 }))}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                          >
                            <option value={0}>Select Subject...</option>
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                            ))}
                          </select>
                          <select
                            value={qForm.unitId}
                            onChange={(e) => setQForm((p) => ({ ...p, unitId: Number(e.target.value) }))}
                            disabled={selectedSubjectUnits.length === 0}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs disabled:bg-slate-50 disabled:text-slate-400"
                          >
                            <option value={0}>Unit (Optional)</option>
                            {selectedSubjectUnits.map((u) => (
                              <option key={u.id} value={u.id}>Unit {u.unitNumber}: {u.title}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          <select
                            value={qForm.publicationStatus}
                            onChange={(e) => setQForm((p) => ({ ...p, publicationStatus: e.target.value }))}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                          >
                            {!isAssistantAdmin && <option value="published">Published</option>}
                            <option value="pending_review">Pending Review</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                        <textarea
                          required
                          rows={3}
                          value={qForm.questionText}
                          onChange={(e) => setQForm((p) => ({ ...p, questionText: e.target.value }))}
                          placeholder="Enter verified 2-mark or 7-mark question..."
                          className="w-full rounded-lg border border-slate-200 p-3 text-xs"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            required
                            value={qForm.marks}
                            onChange={(e) => setQForm((p) => ({ ...p, marks: Number(e.target.value) }))}
                            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#102A66]"
                          >
                            {APPROVED_QUESTION_MARKS.map((m) => (
                              <option key={m} value={m}>{m} Marks</option>
                            ))}
                          </select>
                          <select
                            value={qForm.difficulty}
                            onChange={(e) => setQForm((p) => ({ ...p, difficulty: e.target.value }))}
                            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                          >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                          </select>
                          <input
                            value={qForm.askedInYears}
                            onChange={(e) => setQForm((p) => ({ ...p, askedInYears: e.target.value }))}
                            placeholder="Years e.g. 2023"
                            className="h-9 rounded-lg border border-slate-200 px-2 text-xs"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={qForm.answerText}
                          onChange={(e) => setQForm((p) => ({ ...p, answerText: e.target.value }))}
                          placeholder="Verified answer (optional)..."
                          className="w-full rounded-lg border border-slate-200 p-3 text-xs"
                        />
                        <input
                          value={qForm.explanation}
                          onChange={(e) => setQForm((p) => ({ ...p, explanation: e.target.value }))}
                          placeholder="Short explanation or tip (optional)..."
                          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                        />
                        <button
                          disabled={busy}
                          type="submit"
                          className="h-9 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                        >
                          {editingQuestionId ? 'Update Question' : 'Save Question'}
                        </button>
                      </form>

                      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                        <h2 className="font-heading text-sm font-bold text-[#102A66]">Bulk Import Questions</h2>
                        <p className="text-xs text-slate-500">
                          One per line separated by <code>|</code>: Question | Marks (2 or 7) | easy/medium/hard | Years | Answer
                        </p>
                        <textarea
                          rows={7}
                          value={csvText}
                          onChange={(e) => setCsvText(e.target.value)}
                          placeholder="Explain binary search tree traversal. | 7 | medium | 2023, 2024 | Inorder, preorder, and postorder..."
                          className="w-full rounded-lg border border-slate-200 p-3 text-xs font-mono"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleBulkImportCsv}
                            className="h-9 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                          >
                            Import Rows
                          </button>
                          <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                            <span>2 Marks: <strong className="text-[#102A66]">{twoMarkCount}</strong></span>
                            <span>7 Marks: <strong className="text-[#102A66]">{sevenMarkCount}</strong></span>
                            <span>Total: <strong className="text-[#102A66]">{approvedQuestions.length}</strong></span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Managed Questions List */}
                    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                        <div>
                          <h2 className="font-heading text-sm font-bold text-[#102A66]">
                            Managed Questions ({filteredQuestions.length})
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            Only 2 Marks Questions and 7 Marks Questions are stored and shown to students.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex items-center">
                            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                            <input
                              type="search"
                              value={qFilterText}
                              onChange={(e) => setQFilterText(e.target.value)}
                              placeholder="Search questions..."
                              className="h-8 w-44 rounded-lg border border-slate-200 pl-8 pr-2.5 text-xs"
                            />
                          </div>
                          <select
                            value={qFilterMarks}
                            onChange={(e) => setQFilterMarks(e.target.value)}
                            aria-label="Filter managed questions by marks"
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                          >
                            <option value="">All Marks (2 & 7)</option>
                            {APPROVED_QUESTION_MARKS.map((m) => (
                              <option key={m} value={String(m)}>{m} Marks Questions</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {filteredQuestions.length === 0 ? (
                          <p className="px-4 py-8 text-center text-slate-500">
                            No 2-mark or 7-mark questions match the current filters.
                          </p>
                        ) : (
                          filteredQuestions.map((item) => {
                            const statusVal = String(item.publicationStatus || 'draft');
                            const statusClass =
                              statusVal === 'published'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : statusVal === 'pending_review'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200';
                            const canEditItem =
                              !isAssistantAdmin ||
                              (item.createdById === profile?.id && statusVal !== 'published');
                            const canDeleteItem =
                              !isAssistantAdmin ||
                              (item.createdById === profile?.id && statusVal !== 'published');
                            return (
                              <div key={item.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                    <span className="font-bold text-[#1454E8]">{item.marks} Marks</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="capitalize">{item.difficulty}</span>
                                    {item.subjectCode && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-medium text-slate-700">{item.subjectCode}</span>
                                      </>
                                    )}
                                    {item.unitTitle && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>Unit {item.unitNumber}: {item.unitTitle}</span>
                                      </>
                                    )}
                                    <span className={`ml-1 inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${statusClass}`}>
                                      {statusVal.replace('_', ' ')}
                                    </span>
                                  </div>
                                  <div className="font-medium text-[#102A66] break-words">{item.questionText}</div>
                                  {item.answerText && (
                                    <p className="line-clamp-1 text-[11px] text-slate-500">
                                      Answer: {item.answerText}
                                    </p>
                                  )}
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                  {!isAssistantAdmin && statusVal !== 'published' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleQuestionStatusChange(item.id, 'published')}
                                      className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                    >
                                      Publish
                                    </button>
                                  )}
                                  {!isAssistantAdmin && statusVal === 'published' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleQuestionStatusChange(item.id, 'draft')}
                                      className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                                    >
                                      Unpublish
                                    </button>
                                  )}
                                  {canEditItem && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleEditQuestion(item)}
                                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                                    >
                                      <Pencil className="h-3 w-3" /> Edit
                                    </button>
                                  )}
                                  {canDeleteItem && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        setDeleteQuestionTarget({
                                          id: item.id,
                                          text: String(item.questionText || '').slice(0, 80),
                                        })
                                      }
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
                  </div>
                );
              })()}

              {tab === 'reports' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 px-5 py-3.5 font-heading text-sm font-bold text-[#102A66]">
                    Content Reports
                  </div>
                  {reports.length === 0 ? (
                    <p className="px-5 py-8 text-center text-xs text-slate-500">
                      No content reports submitted.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {reports.map((r) => (
                        <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                          <div>
                            <div className="font-semibold text-[#102A66]">{r.reason}</div>
                            <div className="text-slate-500">
                              {r.itemType} #{r.itemId} · Reported by {r.reporterName || r.reporterEmail}
                            </div>
                          </div>
                          <select
                            value={r.status}
                            onChange={async (e) => {
                              await apiRequest(`/api/admin/reports/${r.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              loadAll();
                            }}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                          >
                            <option value="open">Open</option>
                            <option value="reviewing">Reviewing</option>
                            <option value="resolved">Resolved</option>
                            <option value="dismissed">Dismissed</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'audit' && canViewAudit && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                    <div>
                      <h2 className="font-heading text-sm font-bold text-[#102A66]">
                        Immutable Admin Activity Logs
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {isMainAdmin
                          ? 'Full append-only audit trail across all admins.'
                          : 'Scoped append-only activity log for your actions and Assistant Admins.'}
                      </p>
                    </div>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      Read-Only · Append-Only
                    </span>
                  </div>
                  {auditLogs.length === 0 ? (
                    <p className="px-5 py-8 text-center text-xs text-slate-500">
                      No administrative actions recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {auditLogs.map((l) => {
                        const resultVal = String(l.result || 'success').toLowerCase();
                        const resultClass =
                          resultVal === 'denied'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : resultVal === 'failed'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        return (
                          <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                              <span
                                className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${resultClass}`}
                              >
                                {resultVal}
                              </span>
                              <span className="font-semibold text-[#102A66]">
                                {String(l.action || '').replace(/_/g, ' ')}
                              </span>
                              <span className="text-slate-500">
                                {l.entityType}
                                {l.entityId ? ` #${l.entityId}` : ''}
                              </span>
                              <span className="text-slate-500">· by</span>
                              <span className="font-medium text-[#102A66]">
                                {l.actorName || l.actorEmail || 'System'}
                              </span>
                              {l.actorRole && (
                                <span className="rounded-md bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1454E8]">
                                  {getRoleDisplayLabel(l.actorRole)}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {new Date(l.createdAt).toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <ConfirmDialog
        open={Boolean(deletePyqTarget)}
        title="Delete PYQ Paper?"
        description={`Are you sure you want to delete "${deletePyqTarget?.title || ''}"?`}
        busy={busy}
        onConfirm={confirmDeletePyq}
        onCancel={() => setDeletePyqTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteQuestionTarget)}
        title="Delete Important Question?"
        description={`Are you sure you want to permanently delete "${deleteQuestionTarget?.text || ''}"?`}
        busy={busy}
        onConfirm={confirmDeleteQuestion}
        onCancel={() => setDeleteQuestionTarget(null)}
      />
    </div>
  );
};
