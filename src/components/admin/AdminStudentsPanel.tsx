import React, { useMemo, useState } from 'react';
import { Crown, Lock, Search } from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api.ts';
import {
  CANONICAL_ROLE_OPTIONS,
  FOUNDER_PROTECTED_MESSAGE,
  FOUNDER_PROTECTED_TITLE,
  getRoleDisplayLabel,
  isFounderAccount,
  normalizeRole,
} from '../../lib/rbac.ts';
import { type AcademicTree } from '../../lib/types.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

export interface AdminUserRow {
  id: number;
  fullName: string;
  email: string;
  username: string | null;
  role: string;
  isFounder?: boolean;
  authProvider: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  universityId: number | null;
  courseId: number | null;
  branchId: number | null;
  academicYearId: number | null;
  semesterId: number | null;
  createdAt: string;
  universityShortName: string | null;
  courseShortName: string | null;
  branchShortName: string | null;
  yearLabel: string | null;
  semesterLabel: string | null;
}

interface AdminStudentsPanelProps {
  users: AdminUserRow[];
  academicTree: AcademicTree | null;
  isSuperAdmin: boolean;
  isFounder?: boolean;
  currentUserId?: number;
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminStudentsPanel: React.FC<AdminStudentsPanelProps> = ({
  users,
  academicTree,
  isSuperAdmin,
  isFounder = false,
  currentUserId,
  onRefresh,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [filterUniv, setFilterUniv] = useState(0);
  const [filterCourse, setFilterCourse] = useState(0);
  const [filterRole, setFilterRole] = useState('all');
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AdminUserRow;
    nextRole: string;
  } | null>(null);
  const [founderWarningOpen, setFounderWarningOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const canManageRoles = isFounder;

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterUniv && u.universityId !== filterUniv) return false;
      if (filterCourse && u.courseId !== filterCourse) return false;
      if (filterRole !== 'all' && normalizeRole(u.role) !== filterRole) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, filterUniv, filterCourse, filterRole]);

  const requestRoleChange = (user: AdminUserRow, nextRole: string) => {
    if (isFounderAccount(user)) {
      setPendingRoleChange(null);
      setFounderWarningOpen(true);
      return;
    }
    if (nextRole === normalizeRole(user.role)) return;
    setPendingRoleChange({ user, nextRole });
  };

  const confirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    if (isFounderAccount(pendingRoleChange.user)) {
      setPendingRoleChange(null);
      setFounderWarningOpen(true);
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${pendingRoleChange.user.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: pendingRoleChange.nextRole }),
      });
      showToast('Account role updated.');
      setPendingRoleChange(null);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FOUNDER_PROTECTED') {
        setPendingRoleChange(null);
        setFounderWarningOpen(true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Unable to update role.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
        <div className="relative min-w-0 sm:col-span-2 lg:flex-1 lg:min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, email, or username..."
            className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-[#1454E8] focus:outline-none sm:h-9"
          />
        </div>
        <select
          value={filterUniv}
          onChange={(e) => {
            setFilterUniv(Number(e.target.value));
            setFilterCourse(0);
          }}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs sm:h-9 lg:w-auto"
        >
          <option value={0}>All Universities</option>
          {(academicTree?.universities || []).map((u) => (
            <option key={u.id} value={u.id}>{u.shortName}</option>
          ))}
        </select>
        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(Number(e.target.value))}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs sm:h-9 lg:w-auto"
        >
          <option value={0}>All Courses</option>
          {(academicTree?.courses || [])
            .filter((c) => !filterUniv || c.universityId === filterUniv)
            .map((c) => (
              <option key={c.id} value={c.id}>{c.shortName}</option>
            ))}
        </select>
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs sm:h-9 lg:w-auto"
        >
          <option value="all">All Roles</option>
          {CANONICAL_ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="font-heading text-sm font-bold text-[#102A66]">
            Registered Students & Staff
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredUsers.length} account(s)
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredUsers.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              No matching profiles found.
            </p>
          ) : (
            filteredUsers.map((u) => {
              const isRowFounder = isFounderAccount(u);
              return (
              <div key={u.id} className="space-y-2 p-4 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#102A66] break-words">{u.fullName}</span>
                    {isRowFounder && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1454E8]">
                        <Crown className="h-2.5 w-2.5" />
                        Founder
                      </span>
                    )}
                  </div>
                  <div className="break-all text-[11px] text-slate-500">{u.email}</div>
                </div>
                <div className="text-slate-600">
                  {[u.universityShortName, u.courseShortName, u.branchShortName, u.yearLabel, u.semesterLabel]
                    .filter(Boolean)
                    .join(' · ') || 'Academic profile not set'}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Joined {new Date(u.createdAt).toLocaleDateString()}
                  </span>
                  {isRowFounder ? (
                    <button
                      type="button"
                      onClick={() => setFounderWarningOpen(true)}
                      aria-label="Founder account is protected"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 text-xs font-semibold text-[#102A66] hover:bg-[#DCE9FF] cursor-pointer"
                    >
                      <Lock className="h-3 w-3 text-[#1454E8]" />
                      <span>{getRoleDisplayLabel(u.role)}</span>
                    </button>
                  ) : canManageRoles && u.id !== currentUserId ? (
                    <select
                      value={normalizeRole(u.role)}
                      onChange={(e) => requestRoleChange(u, e.target.value)}
                      aria-label={`Change role for ${u.fullName}`}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-[#102A66]"
                    >
                      {CANONICAL_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-semibold text-[#102A66]">
                      {getRoleDisplayLabel(u.role)}
                    </span>
                  )}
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
                <th className="px-4 py-2.5 font-semibold">Student / Name</th>
                <th className="px-4 py-2.5 font-semibold">University & Course</th>
                <th className="px-4 py-2.5 font-semibold">Branch / Year / Semester</th>
                <th className="px-4 py-2.5 font-semibold">Joined</th>
                <th className="px-4 py-2.5 font-semibold">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No matching profiles found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isRowFounder = isFounderAccount(u);
                  return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#102A66]">{u.fullName}</span>
                        {isRowFounder && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1454E8]">
                            <Crown className="h-2.5 w-2.5" />
                            Founder
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {[u.universityShortName, u.courseShortName].filter(Boolean).join(' · ') || 'Not set'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {[u.branchShortName, u.yearLabel, u.semesterLabel].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {isRowFounder ? (
                        <button
                          type="button"
                          onClick={() => setFounderWarningOpen(true)}
                          aria-label="Founder account is protected"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 text-xs font-semibold text-[#102A66] hover:bg-[#DCE9FF] cursor-pointer"
                        >
                          <Lock className="h-3 w-3 text-[#1454E8]" />
                          <span>{getRoleDisplayLabel(u.role)}</span>
                        </button>
                      ) : canManageRoles && u.id !== currentUserId ? (
                        <select
                          value={normalizeRole(u.role)}
                          onChange={(e) => requestRoleChange(u, e.target.value)}
                          aria-label={`Change role for ${u.fullName}`}
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-[#102A66]"
                        >
                          {CANONICAL_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-[#102A66]">
                          {getRoleDisplayLabel(u.role)}
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRoleChange) && !founderWarningOpen}
        title="Update Account Role?"
        danger={false}
        confirmLabel="Update Role"
        description={
          pendingRoleChange
            ? `Change ${pendingRoleChange.user.fullName}'s role from ${getRoleDisplayLabel(pendingRoleChange.user.role)} to ${getRoleDisplayLabel(pendingRoleChange.nextRole)}?`
            : ''
        }
        busy={busy}
        onConfirm={confirmRoleChange}
        onCancel={() => setPendingRoleChange(null)}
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
