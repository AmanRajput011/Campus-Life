import React from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  Megaphone,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { MATERIAL_TYPE_LABELS } from '../../lib/types.ts';
import { getRoleDisplayLabel } from '../../lib/rbac.ts';
import {
  AdminCard,
  AdminCardHeader,
  AdminEmptyState,
  AdminErrorState,
  AdminKpiCard,
  AdminStatusLabel,
} from './ui/AdminPrimitives.tsx';

export interface AdminStatsPayload {
  scope: 'platform' | 'assistant';
  students: number;
  activeStudents: number;
  admins: number;
  viceAdmins: number;
  assistantAdmins: number;
  universities: number;
  courses: number;
  branches: number;
  subjects: number;
  publishedMaterials: number;
  publishedSyllabi: number;
  publishedNotices: number;
  totalNotifications: number;
  pendingApprovals: number;
  pendingDrafts: number;
  pyqs: number;
  questions: number;
  openReports: number;
  myUploads?: number;
  myPublished?: number;
  myPending?: number;
  myRejected?: number;
  myDrafts?: number;
  myNotices?: number;
  publicationStats: {
    published: number;
    pending: number;
    approved: number;
    rejected: number;
    draft: number;
    archived: number;
  };
}

export interface AdminActivityRow {
  id: number;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  result: string;
  createdAt: string;
}

export interface AdminActivitySummaryRow {
  id: number;
  fullName: string;
  role: string;
  uploadCount: number;
  actionCount: number;
}

export interface AdminOverviewPanelProps {
  stats: AdminStatsPayload | null;
  recentMaterials: any[];
  recentAnnouncements: any[];
  recentActivities: AdminActivityRow[];
  adminActivityOverview: AdminActivitySummaryRow[];
  error: string | null;
  onRetry: () => void;
  isAssistantAdmin: boolean;
  canManageAdmins: boolean;
  canManageStructure: boolean;
  canViewStudents: boolean;
  canViewAudit: boolean;
  onNavigate: (tabKey: string) => void;
  userName?: string;
}

export const AdminOverviewPanel: React.FC<AdminOverviewPanelProps> = ({
  stats,
  recentMaterials,
  recentAnnouncements,
  recentActivities,
  adminActivityOverview,
  error,
  onRetry,
  isAssistantAdmin,
  canManageAdmins,
  canManageStructure,
  canViewStudents,
  canViewAudit,
  onNavigate,
  userName,
}) => {
  if (error) {
    return <AdminErrorState message={error} onRetry={onRetry} />;
  }

  const pub = stats?.publicationStats ?? {
    published: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    draft: 0,
    archived: 0,
  };
  const pubTotal = pub.published + pub.pending + pub.approved + pub.rejected + pub.draft + pub.archived;

  const breakdownRows = [
    { key: 'published', label: 'Published', count: pub.published, barClass: 'bg-emerald-500' },
    { key: 'pending', label: 'Pending Approval', count: pub.pending, barClass: 'bg-amber-500' },
    { key: 'approved', label: 'Approved (Ready)', count: pub.approved, barClass: 'bg-[#1955DC]' },
    { key: 'rejected', label: 'Rejected / Returned', count: pub.rejected, barClass: 'bg-rose-500' },
    { key: 'draft', label: 'Drafts', count: pub.draft, barClass: 'bg-slate-400' },
  ];

  const kpiCards = isAssistantAdmin
    ? [
        {
          label: 'My Uploads',
          value: stats?.myUploads ?? 0,
          hint: 'Total documents submitted',
          icon: FileText,
          tone: 'blue' as const,
          onClick: () => onNavigate('pdfs'),
        },
        {
          label: 'Published',
          value: stats?.myPublished ?? 0,
          hint: 'Live for students',
          icon: BookOpen,
          tone: 'emerald' as const,
          onClick: () => onNavigate('pdfs'),
        },
        {
          label: 'Pending Approval',
          value: stats?.myPending ?? 0,
          hint: 'Awaiting reviewer decision',
          icon: Clock,
          tone: 'amber' as const,
          onClick: () => onNavigate('approvals'),
        },
        {
          label: 'Returned / Rejected',
          value: stats?.myRejected ?? 0,
          hint: 'Review feedback & resubmit',
          icon: ClipboardList,
          tone: 'slate' as const,
          onClick: () => onNavigate('pdfs'),
        },
        {
          label: 'My Drafts',
          value: stats?.myDrafts ?? 0,
          hint: 'Saved before submission',
          icon: FileSpreadsheet,
          tone: 'navy' as const,
          onClick: () => onNavigate('pdfs'),
        },
        {
          label: 'My Notices',
          value: stats?.myNotices ?? 0,
          hint: 'Submitted announcements',
          icon: Megaphone,
          tone: 'blue' as const,
          onClick: () => onNavigate('announcements'),
        },
      ]
    : [
        {
          label: 'Registered Students',
          value: stats?.students ?? 0,
          hint: 'Total student accounts',
          icon: Users,
          tone: 'blue' as const,
          onClick: canViewStudents ? () => onNavigate('students') : undefined,
        },
        {
          label: 'Active Students',
          value: stats?.activeStudents ?? 0,
          hint: 'Verified active status',
          icon: UserCheck,
          tone: 'emerald' as const,
          onClick: canViewStudents ? () => onNavigate('students') : undefined,
        },
        {
          label: 'Administrators',
          value: stats?.admins ?? 0,
          hint: `${stats?.viceAdmins ?? 0} Vice · ${stats?.assistantAdmins ?? 0} Assistant`,
          icon: ShieldCheck,
          tone: 'navy' as const,
          onClick: canManageAdmins ? () => onNavigate('management') : undefined,
        },
        {
          label: 'Pending Approvals',
          value: stats?.pendingApprovals ?? 0,
          hint: 'Submissions awaiting review',
          icon: Clock,
          tone: (stats?.pendingApprovals ?? 0) > 0 ? ('amber' as const) : ('slate' as const),
          onClick: () => onNavigate('approvals'),
        },
        {
          label: 'Study Materials',
          value: stats?.publishedMaterials ?? 0,
          hint: `${stats?.pyqs ?? 0} PYQs · ${stats?.questions ?? 0} Questions`,
          icon: BookOpen,
          tone: 'blue' as const,
          onClick: () => onNavigate('materials'),
        },
        {
          label: 'Syllabus Documents',
          value: stats?.publishedSyllabi ?? 0,
          hint: `${stats?.subjects ?? 0} mapped subjects`,
          icon: FileSpreadsheet,
          tone: 'emerald' as const,
          onClick: () => onNavigate('syllabus'),
        },
        {
          label: 'Published Notices',
          value: stats?.publishedNotices ?? 0,
          hint: `${stats?.openReports ?? 0} open reports`,
          icon: Megaphone,
          tone: 'navy' as const,
          onClick: () => onNavigate('announcements'),
        },
        {
          label: 'Total Notifications',
          value: stats?.totalNotifications ?? 0,
          hint: 'In-app alerts delivered',
          icon: Bell,
          tone: 'blue' as const,
          onClick: () => onNavigate('announcements'),
        },
      ];

  return (
    <div className="space-y-5">
      {/* Greeting & Quick Context Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE5F5] bg-gradient-to-r from-[#10234B] via-[#133273] to-[#1955DC] px-5 py-4 text-white shadow-[0_14px_30px_-18px_rgba(16,35,75,0.45)] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-bold tracking-tight sm:text-xl">
            Welcome back, {userName?.split(' ')[0] || 'Admin'}
          </h1>
          <p className="mt-0.5 text-xs text-white/75 sm:text-sm">
            {isAssistantAdmin
              ? 'Track your academic uploads, submit new documents for review, and monitor approval updates.'
              : 'Live platform overview sourced directly from Campus Life records and audit logs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(isAssistantAdmin ? 'pdfs' : 'approvals')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-[#10234B] transition hover:bg-[#EAF2FF] cursor-pointer whitespace-nowrap"
          >
            <span>{isAssistantAdmin ? 'Submit PDF' : 'Review Approvals'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('announcements')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20 cursor-pointer whitespace-nowrap"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>{isAssistantAdmin ? 'Submit Notice' : 'Post Notice'}</span>
          </button>
        </div>
      </div>

      {/* Live Database KPI Grid */}
      <div
        className={`grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 ${
          isAssistantAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
        }`}
      >
        {kpiCards.map((card) => (
          <AdminKpiCard key={card.label} {...card} />
        ))}
      </div>

      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onNavigate('syllabus')}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] shadow-xs transition hover:border-[#B4CCF7] hover:bg-[#F4F8FF] cursor-pointer whitespace-nowrap"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#1955DC]" />
          <span>Upload Syllabus</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('materials')}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] shadow-xs transition hover:border-[#B4CCF7] hover:bg-[#F4F8FF] cursor-pointer whitespace-nowrap"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#1955DC]" />
          <span>Upload Study Material</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pyqs')}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] shadow-xs transition hover:border-[#B4CCF7] hover:bg-[#F4F8FF] cursor-pointer whitespace-nowrap"
        >
          <FileText className="h-3.5 w-3.5 text-[#1955DC]" />
          <span>Manage PYQs</span>
        </button>
        {canManageStructure && (
          <button
            type="button"
            onClick={() => onNavigate('academic')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] shadow-xs transition hover:border-[#B4CCF7] hover:bg-[#F4F8FF] cursor-pointer whitespace-nowrap"
          >
            <span>Subjects &amp; Semesters</span>
          </button>
        )}
        {canManageAdmins && (
          <button
            type="button"
            onClick={() => onNavigate('management')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] shadow-xs transition hover:border-[#B4CCF7] hover:bg-[#F4F8FF] cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#1955DC]" />
            <span>Manage Admins</span>
          </button>
        )}
      </div>

      {/* Publication Breakdown + Admin Activity Overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminCard>
          <AdminCardHeader
            title="Content Publication Status"
            subtitle={
              isAssistantAdmin
                ? 'Distribution of your uploaded documents'
                : 'Real-time status breakdown across all documents'
            }
            action={
              <span className="text-xs font-semibold text-[#546B94] tabular-nums">
                {pubTotal} total
              </span>
            }
          />
          {pubTotal === 0 ? (
            <AdminEmptyState
              title="No document records yet"
              description="Upload syllabus PDFs or study materials to track publication and approval progress here."
            />
          ) : (
            <div className="space-y-3.5 p-4 sm:p-5">
              {breakdownRows.map((row) => {
                const pct = pubTotal > 0 ? Math.round((row.count / pubTotal) * 100) : 0;
                return (
                  <div key={row.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#10234B]">{row.label}</span>
                      <span className="font-medium text-[#546B94] tabular-nums">
                        {row.count} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAF2FF]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AdminCard>

        {!isAssistantAdmin ? (
          <AdminCard>
            <AdminCardHeader
              title="Administrator Activity"
              subtitle="Uploads and logged actions per admin account"
              action={
                canManageAdmins && (
                  <button
                    type="button"
                    onClick={() => onNavigate('management')}
                    className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
                  >
                    Manage →
                  </button>
                )
              }
            />
            {adminActivityOverview.length === 0 ? (
              <AdminEmptyState
                title="No administrator activity recorded"
                description="Activity counts appear automatically as admins upload resources and review submissions."
                icon={ShieldCheck}
              />
            ) : (
              <div className="divide-y divide-[#E7EEF9]">
                {adminActivityOverview.map((admin) => (
                  <div
                    key={admin.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#10234B] sm:text-[13px]">
                        {admin.fullName}
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#546B94]">
                        {getRoleDisplayLabel(admin.role)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-right text-xs tabular-nums">
                      <div>
                        <div className="font-bold text-[#10234B]">{admin.uploadCount}</div>
                        <div className="text-[10px] text-[#6B80A6]">uploads</div>
                      </div>
                      <div className="h-6 w-px bg-[#DCE5F5]" aria-hidden="true" />
                      <div>
                        <div className="font-bold text-[#1955DC]">{admin.actionCount}</div>
                        <div className="text-[10px] text-[#6B80A6]">actions</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        ) : (
          <AdminCard>
            <AdminCardHeader
              title="Submission Workflow"
              subtitle="How your uploads reach students"
            />
            <div className="space-y-3 p-4 sm:p-5 text-xs text-[#4A608A]">
              {[
                { step: '1', title: 'Upload & Save Draft', desc: 'Attach a verified PDF, choose subject and approved exam type.' },
                { step: '2', title: 'Pending Approval', desc: 'Submit to notify your assigned Vice Admin or Main Admin.' },
                { step: '3', title: 'Review & Feedback', desc: 'Track approvals or revision notes directly in Document Library.' },
                { step: '4', title: 'Published to Students', desc: 'Approved resources become visible in student Study sections.' },
              ].map((s) => (
                <div key={s.step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] font-heading text-xs font-bold text-[#1955DC]">
                    {s.step}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#10234B]">{s.title}</div>
                    <div className="text-[11px] leading-relaxed text-[#546B94]">{s.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>
        )}
      </div>

      {/* Latest Uploads Table */}
      <AdminCard className="overflow-hidden">
        <AdminCardHeader
          title="Latest Uploads"
          subtitle={
            isAssistantAdmin
              ? 'Most recent documents you uploaded'
              : 'Most recent documents across Campus Life'
          }
          action={
            <button
              type="button"
              onClick={() => onNavigate('pdfs')}
              className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
            >
              View library →
            </button>
          }
        />

        {recentMaterials.length === 0 ? (
          <AdminEmptyState
            title="No documents uploaded yet"
            description="Uploaded syllabus PDFs, notes, and study materials will appear here with status and timestamp details."
            icon={FileText}
          />
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#E7EEF9] md:hidden">
              {recentMaterials.map((m) => (
                <div key={m.id} className="space-y-1.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-semibold text-[#10234B] break-words">
                      {m.title}
                    </div>
                    <AdminStatusLabel status={m.publicationStatus} />
                  </div>
                  <div className="text-[#546B94]">
                    {m.subjectName ||
                      [m.courseShortName, m.yearLabel].filter(Boolean).join(' · ') ||
                      'Unassigned'}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B80A6]">
                    <span>
                      {MATERIAL_TYPE_LABELS[m.materialType] || m.materialType}
                      {m.uploadedByName ? ` · ${m.uploadedByName}` : ''}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet & Desktop Clean Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7EEF9] bg-[#F5F8FE] text-[#546B94]">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Document</th>
                    <th className="px-5 py-2.5 font-semibold">Academic Mapping</th>
                    <th className="px-5 py-2.5 font-semibold">Category</th>
                    <th className="px-5 py-2.5 font-semibold">Uploaded By</th>
                    <th className="px-5 py-2.5 font-semibold">Status</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EEF9]">
                  {recentMaterials.map((m) => (
                    <tr key={m.id} className="transition hover:bg-[#F8FAFF]">
                      <td className="px-5 py-3 font-semibold text-[#10234B]">{m.title}</td>
                      <td className="px-5 py-3 text-[#546B94]">
                        {m.subjectName ||
                          [m.courseShortName, m.yearLabel].filter(Boolean).join(' · ') ||
                          '—'}
                      </td>
                      <td className="px-5 py-3 text-[#546B94] whitespace-nowrap">
                        {MATERIAL_TYPE_LABELS[m.materialType] || m.materialType}
                      </td>
                      <td className="px-5 py-3 text-[#546B94] whitespace-nowrap">
                        {m.uploadedByName || '—'}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <AdminStatusLabel status={m.publicationStatus} />
                      </td>
                      <td className="px-5 py-3 text-right text-[#6B80A6] tabular-nums whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </AdminCard>

      {/* Recent Announcements + Recent Activities */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminCard>
          <AdminCardHeader
            title="Recent Announcements"
            subtitle="Latest campus notices and drafts"
            action={
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
              >
                Open notices →
              </button>
            }
          />
          {recentAnnouncements.length === 0 ? (
            <AdminEmptyState
              title="No announcements yet"
              description="Notices and official circulars will appear here once created."
              icon={Megaphone}
            />
          ) : (
            <div className="divide-y divide-[#E7EEF9]">
              {recentAnnouncements.map((ann) => (
                <div key={ann.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#10234B] sm:text-[13px]">
                      {ann.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#546B94] tabular-nums">
                      {new Date(ann.createdAt).toLocaleDateString()}
                      {ann.category ? ` · ${String(ann.category).replace(/_/g, ' ')}` : ''}
                    </div>
                  </div>
                  <AdminStatusLabel status={ann.publicationStatus} />
                </div>
              ))}
            </div>
          )}
        </AdminCard>

        <AdminCard>
          <AdminCardHeader
            title="Recent Activities"
            subtitle={
              isAssistantAdmin ? 'Your latest actions' : 'Latest entries from immutable audit log'
            }
            action={
              canViewAudit && (
                <button
                  type="button"
                  onClick={() => onNavigate('audit')}
                  className="text-xs font-semibold text-[#1955DC] hover:underline cursor-pointer"
                >
                  Full log →
                </button>
              )
            }
          />
          {recentActivities.length === 0 ? (
            <AdminEmptyState
              title="No recent activity"
              description="Administrative actions and content updates are logged here automatically."
              icon={Activity}
            />
          ) : (
            <div className="divide-y divide-[#E7EEF9]">
              {recentActivities.map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 text-xs">
                    <div className="truncate text-[#10234B]">
                      <span className="font-semibold">
                        {act.actorName || act.actorEmail || 'System'}
                      </span>{' '}
                      <span className="text-[#546B94]">
                        {String(act.action).replace(/_/g, ' ')}
                      </span>{' '}
                      <span className="font-medium text-[#1955DC]">
                        {String(act.entityType).replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6B80A6] tabular-nums">
                      {act.actorRole ? `${getRoleDisplayLabel(act.actorRole)} · ` : ''}
                      {new Date(act.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-bold uppercase ${
                      act.result === 'denied'
                        ? 'text-rose-600'
                        : act.result === 'failed'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {act.result || 'success'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      </div>
    </div>
  );
};
