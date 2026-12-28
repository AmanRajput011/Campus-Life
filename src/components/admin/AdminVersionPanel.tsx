import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  GitBranch,
  History,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type {
  AdminVersionStatusResponse,
  AppReleaseRecord,
  ReleaseStatus,
} from '../../lib/version.ts';
import {
  AdminCard,
  AdminCardHeader,
  AdminErrorState,
  AdminPageHeader,
} from './ui/AdminPrimitives.tsx';

interface AdminVersionPanelProps {
  isMainAdmin: boolean;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_META: Record<
  ReleaseStatus,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  deployed: {
    label: 'Deployed',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  failed: {
    label: 'Failed',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
  rolled_back: {
    label: 'Rolled Back',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: RotateCcw,
  },
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const AdminVersionPanel: React.FC<AdminVersionPanelProps> = ({
  isMainAdmin,
  showToast,
}) => {
  const [data, setData] = useState<AdminVersionStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Edit existing release notes state
  const [editingVersion, setEditingVersion] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<ReleaseStatus>('deployed');
  const [editNotes, setEditNotes] = useState('');
  const [editChangesText, setEditChangesText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Add release log entry state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newVersion, setNewVersion] = useState('');
  const [newStatus, setNewStatus] = useState<ReleaseStatus>('deployed');
  const [newNotes, setNewNotes] = useState('');
  const [newChangesText, setNewChangesText] = useState('');
  const [creating, setCreating] = useState(false);

  const loadVersionStatus = useCallback(async (isManualCheck = false) => {
    setError(null);
    if (isManualCheck) {
      setChecking(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await apiRequest<AdminVersionStatusResponse>('/api/admin/version');
      setData(res);
      if (isManualCheck) {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration('/');
          if (reg) {
            await reg.update().catch(() => {});
          }
        }
        showToast(
          res.updateAvailable
            ? `Update v${res.latestVersion} is available.`
            : `Campus Life v${res.currentVersion} is up to date.`,
          res.updateAvailable ? 'info' : 'success',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load version information.');
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadVersionStatus(false);
  }, [loadVersionStatus]);

  const startEdit = (release: AppReleaseRecord) => {
    setEditingVersion(release.version);
    setEditStatus(release.status);
    setEditNotes(release.releaseNotes || '');
    setEditChangesText((release.changes || []).join('\n'));
  };

  const cancelEdit = () => {
    setEditingVersion(null);
    setEditNotes('');
    setEditChangesText('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVersion || !isMainAdmin) return;
    setSavingEdit(true);
    try {
      const changes = editChangesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      await apiRequest(`/api/admin/version/releases/${encodeURIComponent(editingVersion)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          releaseNotes: editNotes.trim(),
          changes,
        }),
      });
      showToast(`Release v${editingVersion} updated.`);
      cancelEdit();
      await loadVersionStatus(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update release notes.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMainAdmin) return;
    setCreating(true);
    try {
      const changes = newChangesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      await apiRequest('/api/admin/version/releases', {
        method: 'POST',
        body: JSON.stringify({
          version: newVersion.trim(),
          status: newStatus,
          releaseNotes: newNotes.trim(),
          changes,
        }),
      });
      showToast(`Release v${newVersion.trim()} recorded in update history.`);
      setNewVersion('');
      setNewStatus('deployed');
      setNewNotes('');
      setNewChangesText('');
      setShowCreateForm(false);
      await loadVersionStatus(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record release entry.', 'error');
    } finally {
      setCreating(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-[#546B94]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1955DC]" />
        <span className="text-xs font-medium">Loading version status...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-5">
        <AdminPageHeader
          title="Version Management"
          subtitle="Track deployed Campus Life builds, release notes, and automatic client updates."
        />
        <AdminErrorState message={error || 'Version status unavailable.'} onRetry={() => loadVersionStatus(false)} />
      </div>
    );
  }

  const activeStatusMeta = STATUS_META[data.deploymentStatus] || STATUS_META.deployed;
  const StatusIcon = activeStatusMeta.icon;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Version Management"
        subtitle="Automatic update delivery keeps every student and admin browser on the latest deployed build without manual reinstalls."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isMainAdmin && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#1955DC]" />
                <span>Log Release Notes</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadVersionStatus(true)}
              disabled={checking}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1447BC] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>Check for Updates</span>
            </button>
          </div>
        }
      />

      {!isMainAdmin && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#C9DBFB] bg-[#EAF2FF] px-4 py-3 text-xs font-medium text-[#10234B]">
          <Lock className="h-4 w-4 shrink-0 text-[#1955DC]" />
          <span>View-only mode. Only the Main Admin can edit release notes or log new version records.</span>
        </div>
      )}

      {/* Compact KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminCard className="p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#546B94]">
            <span>Current Deployed Version</span>
            <GitBranch className="h-3.5 w-3.5 text-[#1955DC]" />
          </div>
          <div className="mt-2 font-heading text-2xl font-bold text-[#10234B] tabular-nums">
            v{data.currentVersion}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#6B80A6] truncate" title={data.currentBuildId}>
            Build {data.currentBuildId}
          </div>
        </AdminCard>

        <AdminCard className="p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#546B94]">
            <span>Latest Available Version</span>
            <RefreshCw className="h-3.5 w-3.5 text-[#1955DC]" />
          </div>
          <div className="mt-2 font-heading text-2xl font-bold text-[#10234B] tabular-nums">
            v{data.latestVersion}
          </div>
          <div className="mt-1 text-[11px] font-medium text-[#546B94]">
            {data.updateAvailable ? 'Newer release recorded' : 'Synced with live server'}
          </div>
        </AdminCard>

        <AdminCard className="p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#546B94]">
            <span>Deployment Status</span>
            <ShieldCheck className="h-3.5 w-3.5 text-[#1955DC]" />
          </div>
          <div className="mt-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${activeStatusMeta.className}`}
            >
              <StatusIcon className="h-3.5 w-3.5" />
              {activeStatusMeta.label}
            </span>
          </div>
          <div className="mt-2 text-[11px] capitalize text-[#6B80A6]">
            Channel: {data.channel}
          </div>
        </AdminCard>

        <AdminCard className="p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#546B94]">
            <span>Last Successful Update</span>
            <Clock className="h-3.5 w-3.5 text-[#1955DC]" />
          </div>
          <div className="mt-2 text-sm font-bold text-[#10234B]">
            {formatDateTime(data.lastSuccessfulUpdate)}
          </div>
          <div className="mt-1 text-[11px] text-[#6B80A6]">
            Checked {formatDateTime(data.checkedAt)}
          </div>
        </AdminCard>
      </div>

      {/* Create Release Record Form */}
      {isMainAdmin && showCreateForm && (
        <AdminCard>
          <AdminCardHeader
            title="Log Release Notes"
            subtitle="Document changes for a build version. Code updates roll out automatically whenever a new build is deployed."
            action={
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg p-1.5 text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            }
          />
          <form onSubmit={handleCreateRelease} className="space-y-3 p-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Version (SemVer)</label>
                <input
                  required
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="e.g., 1.0.1"
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as ReleaseStatus)}
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] bg-white px-3"
                >
                  <option value="deployed">Deployed</option>
                  <option value="failed">Failed</option>
                  <option value="rolled_back">Rolled Back</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#10234B]">Release Summary</label>
              <textarea
                rows={2}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Brief summary shown to students and admins in the update notification..."
                className="w-full rounded-xl border border-[#DCE5F5] p-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#10234B]">
                Change Highlights (one per line)
              </label>
              <textarea
                rows={3}
                value={newChangesText}
                onChange={(e) => setNewChangesText(e.target.value)}
                placeholder={'Improved PDF viewer speed\nFixed notification badge count'}
                className="w-full rounded-xl border border-[#DCE5F5] p-3"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="h-9 rounded-xl border border-[#DCE5F5] px-4 font-semibold text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-4 font-semibold text-white hover:bg-[#1447BC] disabled:opacity-60 cursor-pointer"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Release Entry</span>
              </button>
            </div>
          </form>
        </AdminCard>
      )}

      {/* Active Release Notes & Safety Summary */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <AdminCard className="xl:col-span-2">
          <AdminCardHeader
            title={`Active Release Notes · v${data.currentVersion}`}
            subtitle="Displayed to users when this version is rolled out"
          />
          <div className="p-4 space-y-3 text-xs">
            <p className="leading-relaxed text-[#354B74]">
              {data.activeReleaseNotes || 'No release summary recorded for this build yet.'}
            </p>
            {data.activeChanges.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {data.activeChanges.map((item, idx) => (
                  <li key={`${idx}-${item}`} className="flex items-start gap-2 text-[#10234B]">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </AdminCard>

        <AdminCard>
          <AdminCardHeader
            title="Auto-Update Safeguards"
            subtitle="Active client protection rules"
            action={<ShieldCheck className="h-4 w-4 text-[#1955DC]" />}
          />
          <div className="p-4 space-y-2.5 text-xs text-[#354B74]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Polls live version on launch, reconnect, tab focus, and every 3 minutes.</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Pauses auto-reload during file uploads, API submissions, or unsaved forms.</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Preserves login sessions, cookies, preferences, PDFs, and database records.</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Cleans only outdated Campus Life caches and guards against reload loops.</span>
            </div>
          </div>
        </AdminCard>
      </div>

      {/* Edit Release Modal / Inline Card */}
      {isMainAdmin && editingVersion && (
        <AdminCard>
          <AdminCardHeader
            title={`Edit Release · v${editingVersion}`}
            subtitle="Update release summary, change highlights, or deployment status"
            action={
              <button
                type="button"
                onClick={cancelEdit}
                className="rounded-lg p-1.5 text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            }
          />
          <form onSubmit={handleSaveEdit} className="space-y-3 p-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[#10234B]">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ReleaseStatus)}
                  className="h-9 w-full rounded-xl border border-[#DCE5F5] bg-white px-3"
                >
                  <option value="deployed">Deployed</option>
                  <option value="failed">Failed</option>
                  <option value="rolled_back">Rolled Back</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#10234B]">Release Summary</label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5F5] p-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#10234B]">
                Change Highlights (one per line)
              </label>
              <textarea
                rows={3}
                value={editChangesText}
                onChange={(e) => setEditChangesText(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5F5] p-3"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                className="h-9 rounded-xl border border-[#DCE5F5] px-4 font-semibold text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1955DC] px-4 font-semibold text-white hover:bg-[#1447BC] disabled:opacity-60 cursor-pointer"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </AdminCard>
      )}

      {/* Release History Table */}
      <AdminCard className="overflow-hidden">
        <AdminCardHeader
          title="Update History"
          subtitle="Chronological log of deployed Campus Life versions"
          action={<History className="h-4 w-4 text-[#1955DC]" />}
        />
        {data.releases.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[#546B94]">
            No version history recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7EEF9] bg-[#F8FAFE] text-[11px] font-semibold uppercase tracking-wide text-[#546B94]">
                <tr>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Release Date</th>
                  <th className="px-4 py-3">Notes & Changes</th>
                  {isMainAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EEF9]">
                {data.releases.map((release) => {
                  const meta = STATUS_META[release.status] || STATUS_META.deployed;
                  const RowIcon = meta.icon;
                  const isCurrent = release.version === data.currentVersion;
                  return (
                    <tr key={release.id} className="hover:bg-[#F8FAFE]/70 align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#10234B]">
                            v{release.version}
                          </span>
                          {isCurrent && (
                            <span className="rounded-md bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-bold text-[#1955DC]">
                              Live
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#6B80A6]">
                          {release.buildId}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.className}`}
                        >
                          <RowIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#546B94]">
                        {formatDateTime(release.deployedAt)}
                        {release.deployedByName && (
                          <div className="mt-0.5 text-[10px] text-[#6B80A6]">
                            by {release.deployedByName}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[240px] max-w-md">
                        {release.releaseNotes && (
                          <p className="text-[#10234B] leading-relaxed">{release.releaseNotes}</p>
                        )}
                        {release.changes.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-[11px] text-[#546B94] list-disc pl-4">
                            {release.changes.map((c, idx) => (
                              <li key={`${release.id}-${idx}`}>{c}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                      {isMainAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => startEdit(release)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5F5] px-2.5 py-1 text-[11px] font-semibold text-[#10234B] hover:bg-[#EAF2FF] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </div>
  );
};
