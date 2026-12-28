import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Clock,
  Crown,
  Loader2,
  Mail,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api.ts';
import {
  ADMIN_MODULES,
  createEmptyModulesMap,
  DEFAULT_ASSISTANT_ADMIN_PERMISSIONS,
  DEFAULT_VICE_ADMIN_PERMISSIONS,
  DELEGATED_ADMIN_ROLE_OPTIONS,
  FOUNDER_BADGE_LABEL,
  FOUNDER_PROTECTED_MESSAGE,
  FOUNDER_PROTECTED_TITLE,
  FOUNDER_TITLE,
  getRoleDisplayLabel,
  hasModuleAccess,
  isFounderAccount,
  normalizeRole,
  PDF_CATEGORIES,
  PDF_CATEGORY_LABELS,
  PERMISSION_METADATA,
  ROLE_BADGE_CLASSES,
  type AdminModuleKey,
  type AdminPermissions,
  type ModuleAction,
} from '../../lib/rbac.ts';
import type {
  AdminInvitationItem,
  AdminManagementOverview,
  ManagedAdminRow,
} from '../../lib/types.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminManagementPanelProps {
  isMainAdmin: boolean;
  isFounder?: boolean;
  canManagePermissions?: boolean;
  currentPermissions?: AdminPermissions;
  currentUserId?: number;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Never';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const AdminManagementPanel: React.FC<AdminManagementPanelProps> = ({
  isMainAdmin,
  isFounder = false,
  canManagePermissions = false,
  currentPermissions,
  currentUserId,
  showToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminManagementOverview | null>(null);
  const [admins, setAdmins] = useState<ManagedAdminRow[]>([]);
  const [invitations, setInvitations] = useState<AdminInvitationItem[]>([]);
  const [busy, setBusy] = useState(false);

  // Add Admin Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'vice_admin' | 'assistant_admin'>('assistant_admin');
  const [invitePerms, setInvitePerms] = useState<AdminPermissions>({
    ...DEFAULT_ASSISTANT_ADMIN_PERMISSIONS,
  });
  const [inviteDays, setInviteDays] = useState(7);

  // Edit Permissions Modal
  const [editTarget, setEditTarget] = useState<ManagedAdminRow | null>(null);
  const [editRole, setEditRole] = useState<'vice_admin' | 'assistant_admin'>('assistant_admin');
  const [editPerms, setEditPerms] = useState<AdminPermissions>({
    ...DEFAULT_ASSISTANT_ADMIN_PERMISSIONS,
  });

  // Activity Drawer Modal
  const [activityTarget, setActivityTarget] = useState<ManagedAdminRow | null>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Confirmation Dialogs
  const [suspendTarget, setSuspendTarget] = useState<ManagedAdminRow | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ManagedAdminRow | null>(null);
  const [revokeInviteTarget, setRevokeInviteTarget] = useState<AdminInvitationItem | null>(null);
  const [founderWarningOpen, setFounderWarningOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, admRes, invRes] = await Promise.all([
        apiRequest<{ overview: AdminManagementOverview }>('/api/admin/management/overview'),
        apiRequest<{ admins: ManagedAdminRow[] }>('/api/admin/management/admins'),
        isFounder
          ? apiRequest<{ invitations: AdminInvitationItem[] }>('/api/admin/management/invitations')
          : Promise.resolve({ invitations: [] }),
      ]);
      setOverview(ovRes.overview);
      setAdmins(admRes.admins);
      setInvitations(invRes.invitations);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin management data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isFounder, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const cloneModules = (source?: AdminPermissions['modules']) => {
    const base = createEmptyModulesMap();
    if (!source) return base;
    for (const mod of ADMIN_MODULES) {
      const f = source[mod.key];
      if (f) {
        base[mod.key] = {
          enabled: Boolean(f.enabled),
          canView: Boolean(f.canView),
          canCreate: Boolean(f.canCreate),
          canEdit: Boolean(f.canEdit),
          canDelete: Boolean(f.canDelete),
        };
      }
    }
    return base;
  };

  const handleOpenInvite = () => {
    setInviteEmail('');
    setInviteRole('assistant_admin');
    setInvitePerms({
      ...DEFAULT_ASSISTANT_ADMIN_PERMISSIONS,
      modules: cloneModules(DEFAULT_ASSISTANT_ADMIN_PERMISSIONS.modules),
    });
    setInviteDays(7);
    setInviteOpen(true);
  };

  const handleInviteRoleChange = (nextRole: 'vice_admin' | 'assistant_admin') => {
    setInviteRole(nextRole);
    const tpl =
      nextRole === 'vice_admin'
        ? DEFAULT_VICE_ADMIN_PERMISSIONS
        : DEFAULT_ASSISTANT_ADMIN_PERMISSIONS;
    setInvitePerms({
      ...tpl,
      modules: cloneModules(tpl.modules),
    });
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/management/invitations', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail.trim().toLowerCase(),
          targetRole: inviteRole,
          permissions: invitePerms,
          expiresInDays: inviteDays,
        }),
      });
      setInviteOpen(false);
      showToast(
        `Invitation sent to ${inviteEmail.trim()} as ${getRoleDisplayLabel(inviteRole)}.`,
        'success',
      );
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FOUNDER_PROTECTED') {
        setInviteOpen(false);
        setFounderWarningOpen(true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Could not send invitation.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openEditPermissions = (admin: ManagedAdminRow) => {
    if (isFounderAccount(admin)) {
      setFounderWarningOpen(true);
      return;
    }
    const canonical = normalizeRole(admin.role) === 'vice_admin' ? 'vice_admin' : 'assistant_admin';
    setEditTarget(admin);
    setEditRole(canonical);
    setEditPerms({
      ...admin.permissions,
      assignedCategories: [...(admin.permissions.assignedCategories || [])],
      modules: cloneModules(admin.permissions.modules),
    });
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (isFounderAccount(editTarget)) {
      setEditTarget(null);
      setFounderWarningOpen(true);
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/admin/management/admins/${editTarget.id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ role: editRole, permissions: editPerms }),
      });
      setEditTarget(null);
      showToast('Administrator role and permissions updated.', 'success');
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FOUNDER_PROTECTED') {
        setEditTarget(null);
        setFounderWarningOpen(true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Could not update permissions.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSuspendToggle = async () => {
    if (!suspendTarget) return;
    if (isFounderAccount(suspendTarget)) {
      setSuspendTarget(null);
      setFounderWarningOpen(true);
      return;
    }
    const nextStatus = suspendTarget.accountStatus === 'active' ? 'suspended' : 'active';
    setBusy(true);
    try {
      await apiRequest(`/api/admin/management/admins/${suspendTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      showToast(
        nextStatus === 'suspended'
          ? `${suspendTarget.fullName} suspended — admin access revoked immediately.`
          : `${suspendTarget.fullName} reactivated.`,
        nextStatus === 'suspended' ? 'info' : 'success',
      );
      setSuspendTarget(null);
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FOUNDER_PROTECTED') {
        setSuspendTarget(null);
        setFounderWarningOpen(true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Could not update account status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    if (isFounderAccount(removeTarget)) {
      setRemoveTarget(null);
      setFounderWarningOpen(true);
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/admin/management/admins/${removeTarget.id}`, { method: 'DELETE' });
      showToast(
        `${removeTarget.fullName} removed from admins and access revoked immediately.`,
        'info',
      );
      setRemoveTarget(null);
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FOUNDER_PROTECTED') {
        setRemoveTarget(null);
        setFounderWarningOpen(true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Could not remove administrator.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevokeInvite = async () => {
    if (!revokeInviteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/management/invitations/${revokeInviteTarget.id}`, {
        method: 'DELETE',
      });
      showToast('Invitation revoked.', 'info');
      setRevokeInviteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not revoke invitation.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleViewActivity = async (admin: ManagedAdminRow) => {
    setActivityTarget(admin);
    setLoadingActivity(true);
    setActivityLogs([]);
    try {
      const res = await apiRequest<{ logs: any[] }>(
        `/api/admin/management/admins/${admin.id}/activity`,
      );
      setActivityLogs(res.logs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load activity log.', 'error');
    } finally {
      setLoadingActivity(false);
    }
  };

  const toggleCategory = (
    list: string[],
    cat: string,
    setter: (next: string[]) => void,
  ) => {
    if (list.includes(cat)) {
      setter(list.filter((c) => c !== cat));
    } else {
      setter([...list, cat]);
    }
  };

  const canCallerGrantModuleAction = (
    moduleKey: AdminModuleKey,
    action: ModuleAction,
    restrictedToCaller: boolean,
  ): boolean => {
    if (!restrictedToCaller || isFounder) return true;
    if (!currentPermissions) return false;
    return hasModuleAccess('vice_admin', currentPermissions, moduleKey, action);
  };

  const renderModulesMatrix = (
    perms: AdminPermissions,
    setPerms: React.Dispatch<React.SetStateAction<AdminPermissions>>,
    restrictedToCaller: boolean,
  ) => {
    const modules = cloneModules(perms.modules);
    const updateFlag = (
      key: AdminModuleKey,
      field: 'enabled' | 'canView' | 'canCreate' | 'canEdit' | 'canDelete',
      checked: boolean,
    ) => {
      setPerms((prev) => {
        const nextMods = cloneModules(prev.modules);
        const current = nextMods[key];
        if (field === 'enabled') {
          nextMods[key] = checked
            ? {
                enabled: true,
                canView: true,
                canCreate:
                  canCallerGrantModuleAction(key, 'create', restrictedToCaller) && current.canCreate,
                canEdit:
                  canCallerGrantModuleAction(key, 'edit', restrictedToCaller) && current.canEdit,
                canDelete:
                  canCallerGrantModuleAction(key, 'delete', restrictedToCaller) && current.canDelete,
              }
            : { enabled: false, canView: false, canCreate: false, canEdit: false, canDelete: false };
        } else {
          const updated = { ...current, [field]: checked };
          if (field === 'canView' && !checked) {
            updated.canCreate = false;
            updated.canEdit = false;
            updated.canDelete = false;
          } else if (checked) {
            updated.enabled = true;
            updated.canView = true;
          }
          nextMods[key] = updated;
        }
        return { ...prev, modules: nextMods };
      });
    };

    const actionCols: { field: 'canView' | 'canCreate' | 'canEdit' | 'canDelete'; action: ModuleAction; label: string }[] = [
      { field: 'canView', action: 'view', label: 'View' },
      { field: 'canCreate', action: 'create', label: 'Add' },
      { field: 'canEdit', action: 'edit', label: 'Edit' },
      { field: 'canDelete', action: 'delete', label: 'Delete' },
    ];

    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-semibold text-[#102A66]">Module Permissions</span>
          {restrictedToCaller && (
            <span className="text-[10px] text-slate-500">
              Limited to modules delegated to you
            </span>
          )}
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100">
            {ADMIN_MODULES.map((mod) => {
              const flags = modules[mod.key];
              const canEnable = canCallerGrantModuleAction(mod.key, 'view', restrictedToCaller);
              return (
                <div key={mod.key} className="p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <label
                      className={`flex items-start gap-2 min-w-0 ${
                        !canEnable ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canEnable}
                        checked={flags.enabled && canEnable}
                        onChange={(e) => updateFlag(mod.key, 'enabled', e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#1454E8]"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#102A66] leading-tight">
                          {mod.label}
                        </div>
                        <div className="text-[10px] text-slate-500 leading-tight">
                          {mod.description}
                        </div>
                      </div>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pl-5">
                    {actionCols.map((col) => {
                      const allowed = canCallerGrantModuleAction(
                        mod.key,
                        col.action,
                        restrictedToCaller,
                      );
                      const disabled = !flags.enabled || !allowed;
                      return (
                        <label
                          key={col.field}
                          className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                            disabled
                              ? 'text-slate-400 cursor-not-allowed'
                              : 'text-slate-700 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={!disabled && Boolean(flags[col.field])}
                            onChange={(e) => updateFlag(mod.key, col.field, e.target.checked)}
                            className="h-3 w-3 accent-[#1454E8]"
                          />
                          <span>{col.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const metrics = [
    {
      label: 'Total Admins',
      value: overview?.totalAdmins ?? 0,
      icon: ShieldCheck,
      accent: 'text-[#1454E8]',
    },
    {
      label: 'Active Assistant Admins',
      value: overview?.activeAssistantAdmins ?? overview?.totalAssistantAdmins ?? 0,
      icon: Users,
      accent: 'text-emerald-600',
    },
    {
      label: 'Assigned Modules',
      value: overview?.assignedModules ?? 0,
      icon: SlidersHorizontal,
      accent: 'text-[#1454E8]',
    },
    {
      label: 'Pending Verification',
      value: overview?.pendingApprovals ?? 0,
      icon: Clock,
      accent: 'text-amber-600',
    },
    {
      label: 'Recent Activities',
      value: overview?.recentActivities?.length ?? 0,
      icon: Activity,
      accent: 'text-[#1454E8]',
    },
    {
      label: 'Vice Admins',
      value: overview?.totalViceAdmins ?? 0,
      icon: Shield,
      accent: 'text-[#1454E8]',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1454E8]/20 bg-[#EAF2FF] text-[#1454E8]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-heading text-base font-bold text-[#102A66] sm:text-lg">
              Admin Management
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {isFounder
              ? 'Founder control center — manage administrators, delegated module permissions, and immutable audit trails.'
              : isMainAdmin
                ? 'View your admin directory, activity logs, and pending approvals. Only the Founder can manage admin accounts.'
                : 'View your team directory, Assistant Admin activity logs, and pending approvals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {isFounder && (
            <button
              type="button"
              onClick={handleOpenInvite}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>+ Add Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {metrics.map(({ label, value, icon: Icon, accent }) => (
          <div
            key={label}
            className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500">{label}</span>
              <Icon className={`h-3.5 w-3.5 shrink-0 ${accent}`} />
            </div>
            <div className="mt-1.5 font-heading text-2xl font-bold text-[#102A66] tabular-nums">
              {loading ? '—' : value}
            </div>
          </div>
        ))}
      </div>

      {/* Admin Directory */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <h3 className="font-heading text-sm font-bold text-[#102A66]">Admin Directory</h3>
            <p className="text-[11px] text-slate-500">
              Administrative hierarchy only — Contributors are managed separately in Team &amp; Contributors.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {admins.length} administrator{admins.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="flex h-36 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#1454E8]" />
          </div>
        ) : admins.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500">
            No administrators found in this view.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {admins.map((admin) => {
              const canonical = normalizeRole(admin.role);
              const isRowFounder = isFounderAccount(admin);
              const isRowMain = canonical === 'super_admin' || isRowFounder;
              const isSuspended = admin.accountStatus !== 'active';
              const canManageRow = isFounder && !isRowFounder && !isRowMain && admin.id !== currentUserId;
              const canDelegateEdit =
                canManageRow ||
                (!isFounder &&
                  !isMainAdmin &&
                  canManagePermissions &&
                  canonical === 'assistant_admin' &&
                  !isRowFounder &&
                  admin.id !== currentUserId);
              const assignedModules = ADMIN_MODULES.filter(
                (m) => admin.permissions.modules?.[m.key]?.enabled,
              );

              return (
                <div
                  key={admin.id}
                  className="flex flex-col gap-3.5 p-4 transition-colors hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {admin.avatarUrl ? (
                      <img
                        src={admin.avatarUrl}
                        alt={admin.fullName}
                        className="h-11 w-11 shrink-0 rounded-full object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1454E8] font-heading text-sm font-bold text-white">
                        {admin.fullName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-sm font-bold text-[#102A66] truncate">
                          {admin.fullName}
                        </span>
                        {isRowFounder && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/30 bg-[#1454E8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                            <Crown className="h-2.5 w-2.5" />
                            {FOUNDER_BADGE_LABEL}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${ROLE_BADGE_CLASSES[canonical]}`}
                        >
                          L{admin.adminLevel} · {getRoleDisplayLabel(admin.role)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            isSuspended
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isSuspended ? <Ban className="h-2.5 w-2.5" /> : <UserCheck className="h-2.5 w-2.5" />}
                          {admin.accountStatus}
                        </span>
                      </div>

                      {isRowFounder && (
                        <div className="text-[11px] font-semibold text-[#9A6700]">
                          {FOUNDER_TITLE}
                        </div>
                      )}

                      <div className="text-xs text-slate-600 break-all">{admin.email}</div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          Appointed:{' '}
                          {admin.appointedAt
                            ? new Date(admin.appointedAt).toLocaleDateString()
                            : new Date(admin.createdAt).toLocaleDateString()}
                        </span>
                        <span>Last active: {formatRelativeTime(admin.lastActiveAt)}</span>
                        <span>Uploads: {admin.uploadCount}</span>
                        {admin.pendingCount > 0 && (
                          <span className="font-semibold text-amber-700">Pending: {admin.pendingCount}</span>
                        )}
                      </div>

                      {!isRowMain && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {assignedModules.length > 0 ? (
                            assignedModules.map((mod) => (
                              <span
                                key={mod.key}
                                className="rounded-md border border-[#1454E8]/20 bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1454E8]"
                              >
                                {mod.shortLabel}
                              </span>
                            ))
                          ) : (
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              No modules assigned
                            </span>
                          )}
                          {admin.permissions.canManagePermissions && (
                            <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Delegate Permissions
                            </span>
                          )}
                          {admin.permissions.canPublishDirectly && (
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Direct Publish
                            </span>
                          )}
                          {admin.permissions.canApproveContent && (
                            <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              Approve Content
                            </span>
                          )}
                          {admin.permissions.canDeletePublished && (
                            <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                              Delete Published
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleViewActivity(admin)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#102A66] hover:bg-slate-50 cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5 text-[#1454E8]" />
                      <span>View Activity</span>
                    </button>

                    {canDelegateEdit && (
                      <button
                        type="button"
                        onClick={() => openEditPermissions(admin)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 text-xs font-semibold text-[#1454E8] hover:bg-[#DCE9FF] cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Edit Permissions</span>
                      </button>
                    )}

                    {canManageRow && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSuspendTarget(admin)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                            isSuspended
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {isSuspended ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Activate
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" /> Suspend Account
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setRemoveTarget(admin)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove Admin</span>
                        </button>
                      </>
                    )}

                    {isRowFounder ? (
                      <button
                        type="button"
                        onClick={() => setFounderWarningOpen(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 text-[11px] font-semibold text-[#102A66] hover:bg-[#DCE9FF] cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-[#1454E8]" />
                        <span>Protected Founder</span>
                      </button>
                    ) : isRowMain ? (
                      <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1454E8]/20 bg-[#EAF2FF] px-2.5 text-[11px] font-semibold text-[#102A66]">
                        <ShieldAlert className="h-3.5 w-3.5 text-[#1454E8]" />
                        Main Admin
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Invitations (Founder Only) */}
      {isFounder && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#1454E8]" />
              <h3 className="font-heading text-sm font-bold text-[#102A66]">Admin Invitations</h3>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {invitations.length} record{invitations.length === 1 ? '' : 's'}
            </span>
          </div>

          {invitations.length === 0 ? (
            <div className="px-5 py-7 text-center text-xs text-slate-500">
              No invitations sent yet. Click <strong>+ Add Admin</strong> to invite a registered user by email.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#102A66] break-all">{inv.email}</span>
                      <span className="rounded-md border border-[#1454E8]/20 bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-bold text-[#1454E8]">
                        {getRoleDisplayLabel(inv.targetRole)}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold capitalize ${
                          inv.status === 'accepted'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : inv.status === 'pending'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Sent {new Date(inv.createdAt).toLocaleDateString()} · Expires{' '}
                      {new Date(inv.expiresAt).toLocaleDateString()}
                      {inv.acceptedAt ? ` · Accepted ${new Date(inv.acceptedAt).toLocaleDateString()}` : ''}
                    </div>
                  </div>

                  {inv.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => setRevokeInviteTarget(inv)}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Admin Activities */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#1454E8]" />
            <h3 className="font-heading text-sm font-bold text-[#102A66]">Recent Admin Activities</h3>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
            Immutable Append-Only Log
          </span>
        </div>

        {!overview?.recentActivities?.length ? (
          <div className="px-5 py-7 text-center text-xs text-slate-500">
            No administrative actions recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs max-h-80 overflow-y-auto">
            {overview.recentActivities.map((act) => (
              <div
                key={act.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5"
              >
                <div className="min-w-0 text-slate-700">
                  <span className="font-semibold text-[#102A66]">
                    {act.action.replace(/_/g, ' ')}
                  </span>{' '}
                  <span className="text-slate-500">
                    ({act.entityType}
                    {act.entityId ? ` #${act.entityId}` : ''})
                  </span>{' '}
                  · {act.actorName || act.actorEmail || 'System'}
                  {act.actorRole && (
                    <span className="ml-1.5 rounded-md bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1454E8]">
                      {getRoleDisplayLabel(act.actorRole)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      act.result === 'denied'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : act.result === 'failed'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {act.result || 'success'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* + Add Admin Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSendInvite}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 text-[#102A66] shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-[#102A66]">Invite New Administrator</h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#102A66]">
                  Registered User Email
                </label>
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="user@college.edu"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#102A66] placeholder:text-slate-400 focus:border-[#1454E8] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  The user must already have a registered Campus Life account. Role activates only after they accept securely.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#102A66]">Admin Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      handleInviteRoleChange(e.target.value as 'vice_admin' | 'assistant_admin')
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                  >
                    {DELEGATED_ADMIN_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        Level {opt.level} · {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#102A66]">Expires In (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={inviteDays}
                    onChange={(e) => setInviteDays(Number(e.target.value) || 7)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              {renderModulesMatrix(invitePerms, setInvitePerms, false)}

              <div>
                <div className="mb-2 font-semibold text-[#102A66]">Additional Capabilities</div>
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  {PERMISSION_METADATA.map((meta) => {
                    const disabled = inviteRole === 'assistant_admin' && Boolean(meta.viceOnly);
                    return (
                      <label
                        key={meta.key}
                        className={`flex items-start gap-2.5 ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={!disabled && Boolean(invitePerms[meta.key])}
                          onChange={(e) =>
                            setInvitePerms((prev) => ({
                              ...prev,
                              [meta.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#1454E8]"
                        />
                        <div>
                          <div className="font-semibold text-[#102A66]">{meta.label}</div>
                          <div className="text-[11px] text-slate-500">{meta.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {inviteRole === 'vice_admin' && (
                <div>
                  <div className="mb-1.5 font-semibold text-[#102A66]">
                    Assigned Categories <span className="font-normal text-slate-500">(leave empty for all)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PDF_CATEGORIES.map((cat) => {
                      const active = invitePerms.assignedCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            toggleCategory(invitePerms.assignedCategories, cat, (next) =>
                              setInvitePerms((prev) => ({ ...prev, assignedCategories: next })),
                            )
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {PDF_CATEGORY_LABELS[cat]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Send Invitation</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Permissions Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSavePermissions}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 text-[#102A66] shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-[#102A66]">Edit Permissions</h3>
                <p className="text-xs text-slate-500">
                  {editTarget.fullName} · {editTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#102A66]">Assigned Role</label>
                <select
                  value={editRole}
                  disabled={!isFounder}
                  onChange={(e) => {
                    const next = e.target.value as 'vice_admin' | 'assistant_admin';
                    setEditRole(next);
                    if (next === 'assistant_admin') {
                      setEditPerms((prev) => ({
                        ...prev,
                        canManageAcademic: false,
                        canManagePermissions: false,
                        canPublishDirectly: false,
                        canApproveContent: false,
                        canSendNotifications: false,
                      }));
                    }
                  }}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {DELEGATED_ADMIN_ROLE_OPTIONS.filter((opt) =>
                    isFounder ? true : opt.value === 'assistant_admin',
                  ).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Level {opt.level} · {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {renderModulesMatrix(editPerms, setEditPerms, !isFounder)}

              <div>
                <div className="mb-2 font-semibold text-[#102A66]">Additional Capabilities</div>
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  {PERMISSION_METADATA.map((meta) => {
                    const restrictedByRole =
                      editRole === 'assistant_admin' && Boolean(meta.viceOnly);
                    const restrictedByDelegation =
                      !isFounder &&
                      (Boolean(meta.viceOnly) ||
                        (meta.key === 'canDeletePublished' &&
                          !currentPermissions?.canDeletePublished) ||
                        (meta.key === 'canManageNotices' &&
                          !currentPermissions?.canManageNotices));
                    const disabled = restrictedByRole || restrictedByDelegation;
                    return (
                      <label
                        key={meta.key}
                        className={`flex items-start gap-2.5 ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={!disabled && Boolean(editPerms[meta.key])}
                          onChange={(e) =>
                            setEditPerms((prev) => ({
                              ...prev,
                              [meta.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#1454E8]"
                        />
                        <div>
                          <div className="font-semibold text-[#102A66]">{meta.label}</div>
                          <div className="text-[11px] text-slate-500">{meta.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-[#102A66]">
                  Assigned Categories <span className="font-normal text-slate-500">(empty = all)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PDF_CATEGORIES.map((cat) => {
                    const active = editPerms.assignedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          toggleCategory(editPerms.assignedCategories, cat, (next) =>
                            setEditPerms((prev) => ({ ...prev, assignedCategories: next })),
                          )
                        }
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          active
                            ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {PDF_CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Permissions</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activity Modal */}
      {activityTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-xl border border-slate-200 bg-white text-[#102A66] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="font-heading text-base font-bold text-[#102A66]">
                  Activity Log — {activityTarget.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {getRoleDisplayLabel(activityTarget.role)} · {activityTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivityTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 text-xs">
              {loadingActivity ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1454E8]" />
                </div>
              ) : activityLogs.length === 0 ? (
                <p className="px-5 py-10 text-center text-slate-500">
                  No actions recorded for this administrator yet.
                </p>
              ) : (
                activityLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div>
                      <span className="font-semibold text-[#102A66]">
                        {String(log.action).replace(/_/g, ' ')}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({log.entityType}
                        {log.entityId ? ` #${log.entityId}` : ''})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          log.result === 'denied'
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {log.result || 'success'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.accountStatus === 'active'
            ? 'Suspend Administrator?'
            : 'Reactivate Administrator?'
        }
        danger={suspendTarget?.accountStatus === 'active'}
        confirmLabel={suspendTarget?.accountStatus === 'active' ? 'Suspend Account' : 'Activate'}
        description={
          suspendTarget?.accountStatus === 'active'
            ? `Suspending ${suspendTarget?.fullName} immediately revokes all admin dashboard and API access.`
            : `Reactivating ${suspendTarget?.fullName} restores their ${getRoleDisplayLabel(suspendTarget?.role)} permissions.`
        }
        busy={busy}
        onConfirm={handleConfirmSuspendToggle}
        onCancel={() => setSuspendTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Administrator?"
        confirmLabel="Remove Admin"
        description={`Remove ${removeTarget?.fullName} (${removeTarget?.email}) from administrators? Their role will revert to Student and all admin access will end immediately.`}
        busy={busy}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(revokeInviteTarget)}
        title="Revoke Invitation?"
        confirmLabel="Revoke"
        description={`Revoke the pending ${getRoleDisplayLabel(revokeInviteTarget?.targetRole)} invitation sent to ${revokeInviteTarget?.email}?`}
        busy={busy}
        onConfirm={handleConfirmRevokeInvite}
        onCancel={() => setRevokeInviteTarget(null)}
      />

      <ConfirmDialog
        open={founderWarningOpen}
        infoOnly
        closeLabel="Close"
        title={FOUNDER_PROTECTED_TITLE}
        description={FOUNDER_PROTECTED_MESSAGE}
        onCancel={() => setFounderWarningOpen(false)}
      />
    </div>
  );
};
