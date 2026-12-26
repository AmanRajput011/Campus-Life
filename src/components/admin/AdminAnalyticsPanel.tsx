import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  BookOpen,
  Download,
  FileText,
  Loader2,
  Megaphone,
  RefreshCw,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  AdminCard,
  AdminCardHeader,
  AdminEmptyState,
  AdminErrorState,
  AdminKpiCard,
  AdminPageHeader,
} from './ui/AdminPrimitives.tsx';

interface AnalyticsPayload {
  scope: 'main' | 'vice' | 'assistant';
  range: string;
  summary: {
    totalMaterials: number;
    publishedMaterials: number;
    pendingApprovals: number;
    totalDownloads: number;
    syllabusDocs: number;
    totalStudents?: number;
    activeStudents?: number;
    totalNotices?: number;
    totalPyqs?: number;
    totalQuestions?: number;
    openReports?: number;
  };
  uploadsTrend: Array<{ date: string; uploads: number; notices: number }>;
  contentByStatus: Array<{ status: string; count: number }>;
  contentByType: Array<{ type: string; count: number }>;
  contentBySemester: Array<{
    semester: string;
    semesterNumber: number;
    materials: number;
    syllabus: number;
    pyqs: number;
    subjects: number;
  }>;
  examTypeCoverage: Array<{
    code: string;
    name: string;
    questions: number;
    pyqs: number;
    coverageMappings: number;
  }>;
  topSubjects: Array<{
    id: number;
    name: string;
    code: string;
    materials: number;
    downloads: number;
  }>;
  notificationDelivery: {
    broadcasts: number;
    eligibleUsers: number;
    inAppCreated: number;
    pushSent: number;
    pushFailed: number;
    pushPruned: number;
    activeTokensByPlatform: Array<{ platform: string; count: number }>;
  } | null;
  adminContributions: Array<{
    id: number;
    name: string;
    role: string;
    uploads: number;
    published: number;
  }>;
}

const STATUS_COLORS: Record<string, string> = {
  published: '#10b981',
  approved: '#1955DC',
  pending_approval: '#f59e0b',
  pending_review: '#f59e0b',
  draft: '#94a3b8',
  rejected: '#f43f5e',
  archived: '#64748b',
};

const RANGE_OPTIONS = [
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: '90d', label: '90 Days' },
  { key: 'all', label: 'All Time' },
];

export const AdminAnalyticsPanel: React.FC = () => {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AnalyticsPayload>(`/api/admin/analytics?range=${range}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const formatShortDate = (iso: string) => {
    const [, m, d] = iso.split('-');
    return `${m}/${d}`;
  };

  if (loading && !data) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-[#546B94]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1955DC]" />
        <span className="text-xs font-medium">Calculating live analytics...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-5">
        <AdminPageHeader
          title="Analytics & Reports"
          subtitle="Live platform metrics computed directly from PostgreSQL."
        />
        <AdminErrorState message={error || 'Analytics unavailable.'} onRetry={loadAnalytics} />
      </div>
    );
  }

  const isAssistant = data.scope === 'assistant';
  const statusPieData = data.contentByStatus.map((item) => ({
    name: item.status.replace(/_/g, ' '),
    value: item.count,
    color: STATUS_COLORS[item.status] || '#1955DC',
  }));
  const typeBarData = data.contentByType.map((item) => ({
    name: item.type.replace(/_/g, ' '),
    count: item.count,
  }));

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Analytics & Reports"
        subtitle={
          isAssistant
            ? 'Live metrics scoped to your personal uploads and submissions.'
            : 'Real-time academic coverage, upload velocity, exam-type distribution (PUT & External), and notification delivery.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#DCE5F5] bg-white p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    range === opt.key
                      ? 'bg-[#1955DC] text-white'
                      : 'text-[#546B94] hover:text-[#10234B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminKpiCard
          label={isAssistant ? 'My Uploads' : 'Total Materials'}
          value={data.summary.totalMaterials}
          hint={`${data.summary.publishedMaterials} published · ${data.summary.pendingApprovals} pending`}
          icon={BookOpen}
          tone="blue"
        />
        <AdminKpiCard
          label="Total Downloads"
          value={data.summary.totalDownloads}
          hint={`${data.summary.syllabusDocs} syllabus PDFs`}
          icon={Download}
          tone="emerald"
        />
        {isAssistant ? (
          <>
            <AdminKpiCard
              label="Published Docs"
              value={data.summary.publishedMaterials}
              hint="Visible to students"
              icon={FileText}
              tone="navy"
            />
            <AdminKpiCard
              label="Pending Review"
              value={data.summary.pendingApprovals}
              hint="Awaiting approval"
              icon={Megaphone}
              tone="amber"
            />
          </>
        ) : (
          <>
            <AdminKpiCard
              label="Active Students (30d)"
              value={data.summary.activeStudents ?? 0}
              hint={`${data.summary.totalStudents ?? 0} registered students`}
              icon={Users}
              tone="navy"
            />
            <AdminKpiCard
              label="Published Notices"
              value={data.summary.totalNotices ?? 0}
              hint={`${data.summary.totalPyqs ?? 0} PYQs · ${data.summary.totalQuestions ?? 0} questions`}
              icon={Bell}
              tone="amber"
            />
          </>
        )}
      </div>

      {/* Activity Trend & Publication Status */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <AdminCard className="xl:col-span-2">
          <AdminCardHeader
            title="Upload & Notice Activity"
            subtitle="Daily records created in the selected timeframe"
          />
          <div className="h-[280px] p-4">
            {data.uploadsTrend.length === 0 ? (
              <AdminEmptyState
                title="No activity recorded yet"
                description="Uploads and announcements will plot here as they are created."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.uploadsTrend} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="uploadsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1955DC" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#1955DC" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="noticesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10234B" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#10234B" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7EEF9" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatShortDate}
                    tick={{ fontSize: 11, fill: '#546B94' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#546B94' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#DCE5F5',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="uploads"
                    name="Materials"
                    stroke="#1955DC"
                    strokeWidth={2}
                    fill="url(#uploadsGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="notices"
                    name="Notices"
                    stroke="#10234B"
                    strokeWidth={2}
                    fill="url(#noticesGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>

        <AdminCard>
          <AdminCardHeader
            title="Publication Status"
            subtitle="Distribution by workflow stage"
          />
          <div className="h-[280px] p-4">
            {statusPieData.length === 0 ? (
              <AdminEmptyState
                title="No materials yet"
                description="Status breakdown will appear once documents are uploaded."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={2}
                  >
                    {statusPieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#DCE5F5',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, textTransform: 'capitalize' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>
      </div>

      {/* Material Types + Exam Type Coverage */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AdminCard>
          <AdminCardHeader
            title="Materials by Resource Type"
            subtitle="Breakdown across notes, syllabus, PDFs, and revision"
          />
          <div className="h-[250px] p-4">
            {typeBarData.length === 0 ? (
              <AdminEmptyState
                title="No categorized materials"
                description="Resource type distribution will show up here."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={typeBarData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7EEF9" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#546B94' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#546B94' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, borderColor: '#DCE5F5', fontSize: 12 }}
                  />
                  <Bar dataKey="count" name="Documents" fill="#1955DC" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>

        {!isAssistant && (
          <AdminCard>
            <AdminCardHeader
              title="Approved Exam-Type Coverage"
              subtitle="Standardized to PUT & External Semester Examination (AKTU) only"
            />
            <div className="p-4 space-y-3">
              {data.examTypeCoverage.length === 0 ? (
                <AdminEmptyState
                  title="No exam coverage mapped yet"
                  description="Assign PUT or External Semester Exam tags to questions and PYQs."
                />
              ) : (
                data.examTypeCoverage.map((et) => (
                  <div
                    key={et.code}
                    className="rounded-xl border border-[#DCE5F5] bg-[#F8FAFE] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#10234B]">{et.name}</div>
                        <div className="text-[11px] text-[#546B94]">Approved code: {et.code}</div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white border border-[#E7EEF9] py-2">
                        <div className="font-heading text-lg font-bold text-[#1955DC] tabular-nums">
                          {et.questions}
                        </div>
                        <div className="text-[10px] font-semibold uppercase text-[#546B94]">
                          Questions
                        </div>
                      </div>
                      <div className="rounded-lg bg-white border border-[#E7EEF9] py-2">
                        <div className="font-heading text-lg font-bold text-[#10234B] tabular-nums">
                          {et.pyqs}
                        </div>
                        <div className="text-[10px] font-semibold uppercase text-[#546B94]">
                          PYQs
                        </div>
                      </div>
                      <div className="rounded-lg bg-white border border-[#E7EEF9] py-2">
                        <div className="font-heading text-lg font-bold text-emerald-700 tabular-nums">
                          {et.coverageMappings}
                        </div>
                        <div className="text-[10px] font-semibold uppercase text-[#546B94]">
                          Mappings
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </AdminCard>
        )}
      </div>

      {/* Semester Coverage Chart (Main & Vice) */}
      {!isAssistant && data.contentBySemester.length > 0 && (
        <AdminCard>
          <AdminCardHeader
            title="Semester-wise Content Coverage"
            subtitle="Study materials, syllabus documents, and PYQs per semester"
          />
          <div className="h-[270px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.contentBySemester}
                margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EEF9" vertical={false} />
                <XAxis
                  dataKey="semester"
                  tick={{ fontSize: 11, fill: '#546B94' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#546B94' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, borderColor: '#DCE5F5', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="materials" name="Materials" fill="#1955DC" radius={[5, 5, 0, 0]} />
                <Bar dataKey="syllabus" name="Syllabus" fill="#10234B" radius={[5, 5, 0, 0]} />
                <Bar dataKey="pyqs" name="PYQs" fill="#10b981" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AdminCard>
      )}

      {/* Bottom Row: Top Subjects, Push Delivery, Admin Contributions */}
      {!isAssistant && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <AdminCard>
            <AdminCardHeader title="Top Subjects" subtitle="By published resources" />
            {data.topSubjects.length === 0 ? (
              <AdminEmptyState title="No subjects yet" />
            ) : (
              <div className="divide-y divide-[#EEF3FC]">
                {data.topSubjects.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#10234B]">{s.name}</div>
                      <div className="text-[11px] text-[#6B80A6]">{s.code}</div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-bold text-[#1955DC]">{s.materials}</div>
                      <div className="text-[10px] text-[#6B80A6]">{s.downloads} dl</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>

          <AdminCard>
            <AdminCardHeader
              title="Notification Delivery"
              subtitle="Historical broadcast results"
            />
            {data.notificationDelivery ? (
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#EAF2FF] p-3">
                    <div className="text-[11px] font-semibold text-[#546B94]">Broadcasts</div>
                    <div className="font-heading text-xl font-bold text-[#1955DC] tabular-nums">
                      {data.notificationDelivery.broadcasts}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F4F7FC] p-3">
                    <div className="text-[11px] font-semibold text-[#546B94]">In-App Sent</div>
                    <div className="font-heading text-xl font-bold text-[#10234B] tabular-nums">
                      {data.notificationDelivery.inAppCreated}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <div className="text-[11px] font-semibold text-emerald-700">Push Delivered</div>
                    <div className="font-heading text-xl font-bold text-emerald-700 tabular-nums">
                      {data.notificationDelivery.pushSent}
                    </div>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-3">
                    <div className="text-[11px] font-semibold text-rose-700">Failed / Pruned</div>
                    <div className="font-heading text-xl font-bold text-rose-700 tabular-nums">
                      {data.notificationDelivery.pushFailed + data.notificationDelivery.pushPruned}
                    </div>
                  </div>
                </div>
                <div className="border-t border-[#E7EEF9] pt-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#546B94]">
                    Active Push Devices
                  </div>
                  {data.notificationDelivery.activeTokensByPlatform.length === 0 ? (
                    <p className="mt-1 text-xs text-[#6B80A6]">No active push tokens registered.</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {data.notificationDelivery.activeTokensByPlatform.map((p) => (
                        <span
                          key={p.platform}
                          className="rounded-lg bg-[#F4F7FC] px-2.5 py-1 text-xs font-semibold capitalize text-[#10234B] tabular-nums"
                        >
                          {p.platform}: {p.count}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <AdminEmptyState title="No notification data" />
            )}
          </AdminCard>

          <AdminCard>
            <AdminCardHeader title="Admin Contributions" subtitle="Uploads & published items" />
            {data.adminContributions.length === 0 ? (
              <AdminEmptyState title="No contributions yet" />
            ) : (
              <div className="divide-y divide-[#EEF3FC]">
                {data.adminContributions.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#10234B]">{a.name}</div>
                      <div className="text-[11px] text-[#6B80A6]">{a.role}</div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-bold text-[#10234B]">{a.uploads} total</div>
                      <div className="text-[10px] text-emerald-700">{a.published} live</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      )}
    </div>
  );
};
