import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Database,
  HardDrive,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  AdminCard,
  AdminCardHeader,
  AdminErrorState,
  AdminPageHeader,
} from './ui/AdminPrimitives.tsx';

interface SystemStatusPayload {
  checkedAt: string;
  database: {
    status: string;
    latencyMs: number;
    version: string;
    tableCount: number;
    records: Record<string, number>;
  };
  storage: {
    status: string;
    exists: boolean;
    writable: boolean;
    fileCount: number;
    totalBytes: number;
  };
  notifications: {
    vapidConfigured: boolean;
    fcmConfigured: boolean;
    fcmMode?: 'not_used' | 'active';
    firebaseAuthVerifyReady?: boolean;
    activeWebPushTokens: number;
    activeFcmTokens: number;
  };
  email: {
    configured: boolean;
    smtpConfigured: boolean;
    resendConfigured: boolean;
    sendgridConfigured: boolean;
  };
  security: {
    magicByteUploadVerification: boolean;
    rateLimitingActive: boolean;
    appendOnlyAuditLogs: boolean;
    tokenVersionRevocation: boolean;
    examTypeConstraintActive: boolean;
    secureCookiesInProd: boolean;
  };
  runtime: {
    nodeVersion: string;
    environment: string;
    uptimeSeconds: number;
  };
}

interface SettingGroupEntry {
  value: Record<string, any>;
  updatedAt: string | null;
  updatedByName: string | null;
}

interface AdminSystemSettingsPanelProps {
  isMainAdmin: boolean;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const StatusIndicator: React.FC<{ ok: boolean; okLabel?: string; badLabel?: string }> = ({
  ok,
  okLabel = 'Active',
  badLabel = 'Not configured',
}) => (
  <span
    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
      ok ? 'text-emerald-700' : 'text-amber-700'
    }`}
  >
    {ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
    <span>{ok ? okLabel : badLabel}</span>
  </span>
);

export const AdminSystemSettingsPanel: React.FC<AdminSystemSettingsPanelProps> = ({
  isMainAdmin,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'status' | 'settings'>('status');
  const [status, setStatus] = useState<SystemStatusPayload | null>(null);
  const [settings, setSettings] = useState<Record<string, SettingGroupEntry> | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, any>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [statusRes, settingsRes] = await Promise.all([
        apiRequest<SystemStatusPayload>('/api/admin/system/status'),
        apiRequest<{ settings: Record<string, SettingGroupEntry> }>('/api/admin/settings'),
      ]);
      setStatus(statusRes);
      setSettings(settingsRes.settings);
      const nextDrafts: Record<string, Record<string, any>> = {};
      for (const [key, entry] of Object.entries(settingsRes.settings)) {
        nextDrafts[key] = { ...entry.value };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load system diagnostics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateDraft = (group: string, field: string, value: any) => {
    setDrafts((prev) => ({
      ...prev,
      [group]: { ...(prev[group] || {}), [field]: value },
    }));
  };

  const saveGroup = async (group: string, label: string) => {
    if (!isMainAdmin) return;
    setSavingKey(group);
    try {
      const res = await apiRequest<{ key: string; value: Record<string, any>; updatedAt: string }>(
        `/api/admin/settings/${group}`,
        {
          method: 'PATCH',
          body: JSON.stringify(drafts[group] || {}),
        },
      );
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              [group]: {
                value: res.value,
                updatedAt: res.updatedAt,
                updatedByName: 'You',
              },
            }
          : prev,
      );
      showToast(`${label} saved.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not save ${label}.`, 'error');
    } finally {
      setSavingKey(null);
    }
  };

  if (loading && !status) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-[#546B94]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1955DC]" />
        <span className="text-xs font-medium">Checking system health...</span>
      </div>
    );
  }

  if (error || !status || !settings) {
    return (
      <div className="space-y-5">
        <AdminPageHeader
          title="System & Settings"
          subtitle="Live database diagnostics, email/push readiness, security checks, and platform settings."
        />
        <AdminErrorState message={error || 'Diagnostics unavailable.'} onRetry={loadAll} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="System & Settings"
        subtitle="Real-time infrastructure status, security controls, email/push readiness, and PostgreSQL-persisted settings."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#DCE5F5] bg-white p-1">
              <button
                type="button"
                onClick={() => setSubTab('status')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  subTab === 'status'
                    ? 'bg-[#1955DC] text-white'
                    : 'text-[#546B94] hover:text-[#10234B]'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>System Status</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('settings')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  subTab === 'settings'
                    ? 'bg-[#1955DC] text-white'
                    : 'text-[#546B94] hover:text-[#10234B]'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Platform Settings</span>
              </button>
            </div>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Re-check</span>
            </button>
          </div>
        }
      />

      {subTab === 'status' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {/* Database Health */}
            <AdminCard>
              <AdminCardHeader
                title="PostgreSQL Database"
                subtitle={`Checked ${new Date(status.checkedAt).toLocaleTimeString()}`}
                action={<Database className="h-4 w-4 text-[#1955DC]" />}
              />
              <div className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Status</span>
                  <StatusIndicator ok={status.database.status === 'healthy'} okLabel="Healthy" badLabel="Degraded" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Ping Latency</span>
                  <span className="font-bold text-[#10234B] tabular-nums">{status.database.latencyMs} ms</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Public Tables</span>
                  <span className="font-bold text-[#10234B] tabular-nums">{status.database.tableCount}</span>
                </div>
                <div className="pt-1 text-[11px] text-[#6B80A6] truncate" title={status.database.version}>
                  {status.database.version}
                </div>
              </div>
            </AdminCard>

            {/* File Storage Health */}
            <AdminCard>
              <AdminCardHeader
                title="Document Storage"
                subtitle="Local verified uploads directory"
                action={<HardDrive className="h-4 w-4 text-[#1955DC]" />}
              />
              <div className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Directory Writable</span>
                  <StatusIndicator ok={status.storage.writable} okLabel="Writable" badLabel="Read-only" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Stored Files</span>
                  <span className="font-bold text-[#10234B] tabular-nums">{status.storage.fileCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Disk Usage</span>
                  <span className="font-bold text-[#10234B] tabular-nums">{formatBytes(status.storage.totalBytes)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Runtime Uptime</span>
                  <span className="font-semibold text-[#10234B] tabular-nums">{formatUptime(status.runtime.uptimeSeconds)}</span>
                </div>
              </div>
            </AdminCard>

            {/* Push & Email Readiness */}
            <AdminCard>
              <AdminCardHeader
                title="Push & Email Services"
                subtitle="Presence checks (secrets never exposed)"
                action={<Bell className="h-4 w-4 text-[#1955DC]" />}
              />
              <div className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Web Push (VAPID)</span>
                  <StatusIndicator ok={status.notifications.vapidConfigured} okLabel="Configured" badLabel="Missing" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Firebase Auth Verify</span>
                  <StatusIndicator
                    ok={status.notifications.firebaseAuthVerifyReady ?? true}
                    okLabel="Ready"
                    badLabel="Missing"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Server-Side FCM</span>
                  <span className="inline-flex items-center rounded-md border border-[#DCE5F5] bg-[#F8FAFE] px-2 py-0.5 text-[11px] font-semibold text-[#546B94]">
                    {status.notifications.fcmConfigured ? 'Configured' : 'Not used (Web Push)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Active Devices</span>
                  <span className="font-bold text-[#10234B] tabular-nums">
                    {status.notifications.activeWebPushTokens} Web Push
                    {status.notifications.activeFcmTokens > 0
                      ? ` · ${status.notifications.activeFcmTokens} FCM`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#546B94]">Outbound Email</span>
                  <StatusIndicator
                    ok={status.email.configured}
                    okLabel={
                      status.email.smtpConfigured
                        ? 'SMTP Ready'
                        : status.email.resendConfigured
                          ? 'Resend Ready'
                          : 'SendGrid Ready'
                    }
                    badLabel="Env not set"
                  />
                </div>
              </div>
            </AdminCard>
          </div>

          {/* Core Table Row Counts */}
          <AdminCard>
            <AdminCardHeader
              title="Database Record Inventory"
              subtitle="Live row counts from primary PostgreSQL tables"
            />
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              {Object.entries(status.database.records).map(([key, count]) => (
                <div key={key} className="rounded-xl border border-[#E7EEF9] bg-[#F8FAFE] px-3.5 py-3">
                  <div className="text-[11px] font-semibold capitalize text-[#546B94]">
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </div>
                  <div className="mt-1 font-heading text-xl font-bold text-[#10234B] tabular-nums">
                    {count}
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>

          {/* Security Posture Checklist */}
          <AdminCard>
            <AdminCardHeader
              title="Security Posture Checklist"
              subtitle="Automated verification of active platform protections"
              action={<ShieldCheck className="h-4 w-4 text-[#1955DC]" />}
            />
            <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">Magic-byte file checks</span>
                <StatusIndicator ok={status.security.magicByteUploadVerification} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">Rate limiting</span>
                <StatusIndicator ok={status.security.rateLimitingActive} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">Append-only audit log</span>
                <StatusIndicator ok={status.security.appendOnlyAuditLogs} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">Token revocation</span>
                <StatusIndicator ok={status.security.tokenVersionRevocation} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">PUT/EXTERNAL DB check</span>
                <StatusIndicator ok={status.security.examTypeConstraintActive} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E7EEF9] px-3.5 py-2.5">
                <span className="font-medium text-[#10234B]">Runtime mode</span>
                <span className="font-semibold capitalize text-[#1955DC]">
                  {status.runtime.environment} ({status.runtime.nodeVersion})
                </span>
              </div>
            </div>
          </AdminCard>
        </div>
      ) : (
        <div className="space-y-4">
          {!isMainAdmin && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#C9DBFB] bg-[#EAF2FF] px-4 py-3 text-xs font-medium text-[#10234B]">
              <Lock className="h-4 w-4 shrink-0 text-[#1955DC]" />
              <span>View-only mode. Only the Main Admin can modify platform settings.</span>
            </div>
          )}

          {/* General Settings */}
          <AdminCard>
            <AdminCardHeader
              title="General Application Settings"
              subtitle="Platform identity, academic session, and registration behavior"
              action={
                isMainAdmin && (
                  <button
                    type="button"
                    disabled={savingKey === 'general'}
                    onClick={() => saveGroup('general', 'General settings')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                  >
                    {savingKey === 'general' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Save</span>
                  </button>
                )
              }
            />
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Platform Name</label>
                <input
                  disabled={!isMainAdmin}
                  value={drafts.general?.platformName || ''}
                  onChange={(e) => updateDraft('general', 'platformName', e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Academic Session</label>
                <input
                  disabled={!isMainAdmin}
                  value={drafts.general?.academicSession || ''}
                  onChange={(e) => updateDraft('general', 'academicSession', e.target.value)}
                  placeholder="2025-26"
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Support Email</label>
                <input
                  disabled={!isMainAdmin}
                  type="email"
                  value={drafts.general?.supportEmail || ''}
                  onChange={(e) => updateDraft('general', 'supportEmail', e.target.value)}
                  placeholder="support@college.edu"
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block font-semibold text-[#10234B]">Exam Notice Banner (optional)</label>
                <input
                  disabled={!isMainAdmin}
                  value={drafts.general?.examNoticeBanner || ''}
                  onChange={(e) => updateDraft('general', 'examNoticeBanner', e.target.value)}
                  placeholder="e.g., PUT schedule updated for all B.Tech semesters"
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                />
              </div>
              <label className="flex items-center gap-2 font-medium text-[#10234B]">
                <input
                  type="checkbox"
                  disabled={!isMainAdmin}
                  checked={Boolean(drafts.general?.allowStudentRegistration)}
                  onChange={(e) => updateDraft('general', 'allowStudentRegistration', e.target.checked)}
                />
                Allow new student registrations
              </label>
              <label className="flex items-center gap-2 font-medium text-[#10234B]">
                <input
                  type="checkbox"
                  disabled={!isMainAdmin}
                  checked={Boolean(drafts.general?.maintenanceMode)}
                  onChange={(e) => updateDraft('general', 'maintenanceMode', e.target.checked)}
                />
                Maintenance mode banner
              </label>
            </div>
          </AdminCard>

          {/* Uploads & Security Row */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <AdminCard>
              <AdminCardHeader
                title="Uploads & Approval Policy"
                subtitle="Defaults for PDF uploads and assistant reviews"
                action={
                  isMainAdmin && (
                    <button
                      type="button"
                      disabled={savingKey === 'uploads'}
                      onClick={() => saveGroup('uploads', 'Upload settings')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                    >
                      {savingKey === 'uploads' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>Save</span>
                    </button>
                  )
                }
              />
              <div className="space-y-3 p-4 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Max Upload Size (MB)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      disabled={!isMainAdmin}
                      value={Number(drafts.uploads?.maxUploadSizeMb ?? 25)}
                      onChange={(e) => updateDraft('uploads', 'maxUploadSizeMb', Number(e.target.value))}
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Default Upload Status</label>
                    <select
                      disabled={!isMainAdmin}
                      value={drafts.uploads?.defaultPublicationStatus || 'pending_approval'}
                      onChange={(e) => updateDraft('uploads', 'defaultPublicationStatus', e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 disabled:bg-[#F4F7FC]"
                    >
                      <option value="pending_approval">Pending Approval</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 font-medium text-[#10234B]">
                  <input
                    type="checkbox"
                    disabled={!isMainAdmin}
                    checked={Boolean(drafts.uploads?.requireApprovalForAssistants)}
                    onChange={(e) => updateDraft('uploads', 'requireApprovalForAssistants', e.target.checked)}
                  />
                  Require Main/Vice approval for Assistant Admin uploads
                </label>
              </div>
            </AdminCard>

            <AdminCard>
              <AdminCardHeader
                title="Security Settings"
                subtitle="Session lifecycle and audit retention policies"
                action={
                  isMainAdmin && (
                    <button
                      type="button"
                      disabled={savingKey === 'security'}
                      onClick={() => saveGroup('security', 'Security settings')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                    >
                      {savingKey === 'security' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>Save</span>
                    </button>
                  )
                }
              />
              <div className="space-y-3 p-4 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Session Timeout (days)</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      disabled={!isMainAdmin}
                      value={Number(drafts.security?.sessionTimeoutDays ?? 7)}
                      onChange={(e) => updateDraft('security', 'sessionTimeoutDays', Number(e.target.value))}
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Audit Log Retention (days)</label>
                    <input
                      type="number"
                      min={30}
                      max={3650}
                      disabled={!isMainAdmin}
                      value={Number(drafts.security?.auditLogRetentionDays ?? 365)}
                      onChange={(e) => updateDraft('security', 'auditLogRetentionDays', Number(e.target.value))}
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 font-medium text-[#10234B]">
                  <input
                    type="checkbox"
                    disabled={!isMainAdmin}
                    checked={Boolean(drafts.security?.enforceEmailVerification)}
                    onChange={(e) => updateDraft('security', 'enforceEmailVerification', e.target.checked)}
                  />
                  Enforce email verification for new accounts
                </label>
              </div>
            </AdminCard>
          </div>

          {/* Email & Notifications Row */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <AdminCard>
              <AdminCardHeader
                title="Email Sender Preferences"
                subtitle="Provider credentials live strictly in server environment variables"
                action={
                  isMainAdmin && (
                    <button
                      type="button"
                      disabled={savingKey === 'email'}
                      onClick={() => saveGroup('email', 'Email settings')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                    >
                      {savingKey === 'email' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>Save</span>
                    </button>
                  )
                }
              />
              <div className="space-y-3 p-4 text-xs">
                <div className="flex items-center justify-between rounded-xl bg-[#F8FAFE] border border-[#E7EEF9] px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#10234B]">
                    <Mail className="h-3.5 w-3.5 text-[#1955DC]" />
                    Server Mail Provider
                  </span>
                  <StatusIndicator ok={status.email.configured} okLabel="Configured" badLabel="Set SMTP/Resend env" />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Sender Name</label>
                    <input
                      disabled={!isMainAdmin}
                      value={drafts.email?.senderName || ''}
                      onChange={(e) => updateDraft('email', 'senderName', e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#10234B]">Sender Email</label>
                    <input
                      type="email"
                      disabled={!isMainAdmin}
                      value={drafts.email?.senderEmail || ''}
                      onChange={(e) => updateDraft('email', 'senderEmail', e.target.value)}
                      placeholder="noreply@college.edu"
                      className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3 disabled:bg-[#F4F7FC]"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 font-medium text-[#10234B]">
                  <input
                    type="checkbox"
                    disabled={!isMainAdmin}
                    checked={Boolean(drafts.email?.emailNotificationsEnabled)}
                    onChange={(e) => updateDraft('email', 'emailNotificationsEnabled', e.target.checked)}
                  />
                  Enable outbound email notifications (when provider is configured)
                </label>
              </div>
            </AdminCard>

            <AdminCard>
              <AdminCardHeader
                title="Notification Defaults"
                subtitle="Default priority and auto-broadcast behavior"
                action={
                  isMainAdmin && (
                    <button
                      type="button"
                      disabled={savingKey === 'notifications'}
                      onClick={() => saveGroup('notifications', 'Notification settings')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1955DC] px-3 text-xs font-semibold text-white hover:bg-[#1447BC] disabled:opacity-50 cursor-pointer"
                    >
                      {savingKey === 'notifications' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>Save</span>
                    </button>
                  )
                }
              />
              <div className="space-y-3 p-4 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#10234B]">Default Notice Priority</label>
                  <select
                    disabled={!isMainAdmin}
                    value={drafts.notifications?.defaultNoticePriority || 'normal'}
                    onChange={(e) => updateDraft('notifications', 'defaultNoticePriority', e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#DCE5F5] bg-white px-3 disabled:bg-[#F4F7FC]"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 font-medium text-[#10234B]">
                  <input
                    type="checkbox"
                    disabled={!isMainAdmin}
                    checked={Boolean(drafts.notifications?.pushEnabled)}
                    onChange={(e) => updateDraft('notifications', 'pushEnabled', e.target.checked)}
                  />
                  Enable Web Push delivery pipeline
                </label>
                <label className="flex items-center gap-2 font-medium text-[#10234B]">
                  <input
                    type="checkbox"
                    disabled={!isMainAdmin}
                    checked={Boolean(drafts.notifications?.autoNotifyOnPublish)}
                    onChange={(e) => updateDraft('notifications', 'autoNotifyOnPublish', e.target.checked)}
                  />
                  Prompt to notify students when publishing materials
                </label>
              </div>
            </AdminCard>
          </div>
        </div>
      )}
    </div>
  );
};
