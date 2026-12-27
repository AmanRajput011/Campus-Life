import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { apiRequest } from '../../lib/api.ts';
import {
  TEAM_CONTRIBUTION_SUGGESTIONS,
  TEAM_GROUP_LABELS,
  type TeamMemberGroup,
  type TeamMemberItem,
} from '../../lib/types.ts';

interface AdminTeamPanelProps {
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface TeamFormState {
  name: string;
  role: string;
  contribution: string;
  memberGroup: TeamMemberGroup;
  avatarUrl: string;
  socialUrl: string;
  isActive: boolean;
}

const EMPTY_FORM: TeamFormState = {
  name: '',
  role: '',
  contribution: '',
  memberGroup: 'team',
  avatarUrl: '',
  socialUrl: '',
  isActive: true,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AdminAvatarPreview: React.FC<{
  src: string;
  name: string;
  isFounder?: boolean;
  className?: string;
}> = ({ src, name, isFounder = false, className = 'h-12 w-12 rounded-2xl' }) => {
  const [failed, setFailed] = useState(false);
  const cleaned = src.trim();

  useEffect(() => {
    setFailed(false);
  }, [cleaned]);

  if (cleaned && !failed) {
    return (
      <img
        src={cleaned}
        alt={name || 'Team member photo'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 object-cover object-top ring-2 ring-[#EAF2FF]`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center font-display text-sm font-bold text-white ${
        isFounder
          ? 'bg-gradient-to-br from-[#1454E8] to-[#102A66]'
          : 'bg-gradient-to-br from-[#256BF8] to-[#1D4ED8]'
      }`}
    >
      {getInitials(name)}
    </div>
  );
};

export const AdminTeamPanel: React.FC<AdminTeamPanelProps> = ({ showToast }) => {
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<TeamFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<TeamMemberItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ members: TeamMemberItem[] }>('/api/admin/team');
      setMembers(Array.isArray(data.members) ? data.members : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load team members.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const openAddForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditForm = (member: TeamMemberItem) => {
    setEditingId(member.id);
    setForm({
      name: member.name,
      role: member.role,
      contribution: member.contribution,
      memberGroup: member.memberGroup,
      avatarUrl: member.avatarUrl || '',
      socialUrl: member.socialUrl || '',
      isActive: member.isActive,
    });
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving || uploadingPhoto) return;
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const data = await apiRequest<{ avatarUrl: string }>('/api/admin/team/photo', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, avatarUrl: data.avatarUrl }));
      showToast('Profile photo uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAppendContribution = (label: string) => {
    setForm((prev) => {
      const existing = prev.contribution.trim();
      if (!existing) return { ...prev, contribution: label };
      if (existing.toLowerCase().includes(label.toLowerCase())) return prev;
      return { ...prev, contribution: `${existing} • ${label}` };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.role.trim() || !form.contribution.trim()) {
      showToast('Please enter name, role, and contribution.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        role: form.role.trim(),
        contribution: form.contribution.trim(),
        memberGroup: form.memberGroup,
        avatarUrl: form.avatarUrl.trim(),
        socialUrl: form.socialUrl.trim(),
        isActive: form.isActive,
      };
      if (editingId !== null) {
        await apiRequest(`/api/admin/team/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(`${payload.name} updated.`);
      } else {
        await apiRequest('/api/admin/team', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`${payload.name} added to Campus Life team.`);
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save team member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: TeamMemberItem) => {
    try {
      await apiRequest(`/api/admin/team/${member.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      showToast(`${member.name} ${member.isActive ? 'hidden' : 'shown'} on Welcome & Team pages.`);
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update visibility.', 'error');
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= members.length) return;
    if (members[index].memberGroup !== members[targetIdx].memberGroup) return;

    const reordered = [...members];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setMembers(reordered);
    setReordering(true);
    try {
      const data = await apiRequest<{ members: TeamMemberItem[] }>('/api/admin/team/reorder', {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: reordered.map((m) => m.id) }),
      });
      setMembers(Array.isArray(data.members) ? data.members : reordered);
      showToast('Team display order updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reorder team.', 'error');
      await loadMembers();
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/team/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`${deleteTarget.name} removed.`);
      setDeleteTarget(null);
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove team member.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE5F5] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-bold text-[#10234B]">
            Team &amp; Contributors
          </h2>
          <p className="mt-0.5 text-xs text-[#546B94]">
            Manage everyone shown on the Welcome screen, About Us modal, and public Team page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/team"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] transition hover:bg-[#F4F7FC]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#1454E8]" />
            <span>View Public Page</span>
          </a>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1454E8] px-4 text-xs font-bold text-white transition hover:bg-[#0E3EB5] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Drawer Card */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-[#B4CCF7] bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[#EDF2FA] pb-3">
            <h3 className="font-heading text-base font-bold text-[#10234B]">
              {editingId !== null ? 'Edit Team Member' : 'Add Team Member'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close form"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#546B94] hover:bg-[#F4F7FC] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10234B]">Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Aman Thakur"
                className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10234B]">Role *</label>
              <input
                type="text"
                required
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                placeholder="e.g. UI/UX Designer"
                className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10234B]">Section Group</label>
              <select
                value={form.memberGroup}
                onChange={(e) =>
                  setForm((p) => ({ ...p, memberGroup: e.target.value as TeamMemberGroup }))
                }
                className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
              >
                <option value="founder">{TEAM_GROUP_LABELS.founder}</option>
                <option value="team">{TEAM_GROUP_LABELS.team}</option>
                <option value="contributor">{TEAM_GROUP_LABELS.contributor}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                Social Profile Link (optional)
              </label>
              <input
                type="url"
                value={form.socialUrl}
                onChange={(e) => setForm((p) => ({ ...p, socialUrl: e.target.value }))}
                placeholder="https://github.com/username"
                className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#10234B]">Contribution *</label>
            <input
              type="text"
              required
              value={form.contribution}
              onChange={(e) => setForm((p) => ({ ...p, contribution: e.target.value }))}
              placeholder="e.g. UI/UX Design • Testing & Quality Assurance"
              className="h-10 w-full rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TEAM_CONTRIBUTION_SUGGESTIONS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleAppendContribution(label)}
                  className="rounded-lg border border-[#DCE5F5] bg-[#F8FAFF] px-2.5 py-1 text-[11px] font-medium text-[#4A608A] transition hover:border-[#1454E8] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
                >
                  + {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-semibold text-[#10234B]">
                Profile Photo URL or Upload (optional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <AdminAvatarPreview
                  src={form.avatarUrl}
                  name={form.name}
                  isFounder={form.memberGroup === 'founder'}
                  className="h-10 w-10 rounded-full"
                />
                <input
                  type="text"
                  value={form.avatarUrl}
                  onChange={(e) => setForm((p) => ({ ...p, avatarUrl: e.target.value }))}
                  placeholder="/api/auth/avatars/... or https://..."
                  className="h-10 min-w-[200px] flex-1 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-sm text-[#10234B] focus:border-[#1454E8] focus:bg-white focus:outline-none"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#10234B] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer disabled:opacity-60"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Upload Photo</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3 text-xs font-semibold text-[#10234B]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 accent-[#1454E8]"
                />
                <span>Visible to students</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#EDF2FA] pt-3">
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="h-10 rounded-xl border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#4A608A] hover:bg-[#F4F7FC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1454E8] px-5 text-xs font-bold text-white transition hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editingId !== null ? 'Save Changes' : 'Add Member'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Team Members List */}
      {loading ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-[#DCE5F5] bg-white text-[#546B94]">
          <Loader2 className="h-6 w-6 animate-spin text-[#1454E8]" />
          <span className="text-xs font-medium">Loading team members...</span>
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7EC] bg-white p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-[#8BA2C9]" />
          <h3 className="mt-3 font-heading text-sm font-bold text-[#10234B]">
            No team members yet
          </h3>
          <p className="mt-1 text-xs text-[#546B94]">
            Add your founder, project team members, and contributors to display them on the
            Welcome screen and About Us section.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1454E8] px-4 text-xs font-bold text-white hover:bg-[#0E3EB5] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add First Member</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {members.map((member, index) => {
            const canMoveUp =
              index > 0 && members[index - 1].memberGroup === member.memberGroup;
            const canMoveDown =
              index < members.length - 1 && members[index + 1].memberGroup === member.memberGroup;

            return (
              <div
                key={member.id}
                className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 transition sm:flex-row sm:items-center sm:justify-between ${
                  member.isActive ? 'border-[#DCE5F5]' : 'border-dashed border-slate-300 opacity-75'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <AdminAvatarPreview
                    src={member.avatarUrl}
                    name={member.name}
                    isFounder={member.memberGroup === 'founder'}
                    className="h-12 w-12 rounded-2xl"
                  />

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate font-heading text-sm font-bold text-[#10234B]">
                        {member.name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1454E8]">
                        {member.memberGroup === 'founder' ? (
                          <Crown className="h-3 w-3 text-[#C28600]" />
                        ) : member.memberGroup === 'contributor' ? (
                          <Heart className="h-3 w-3 text-[#C28600]" />
                        ) : null}
                        {TEAM_GROUP_LABELS[member.memberGroup]}
                      </span>
                      {!member.isActive && (
                        <span className="text-[11px] font-semibold text-slate-500">· Hidden</span>
                      )}
                    </div>
                    <div className="truncate text-xs font-medium text-[#4A608A]">{member.role}</div>
                    <div className="truncate text-xs text-[#6B82AC]">{member.contribution}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                  <button
                    type="button"
                    disabled={!canMoveUp || reordering}
                    onClick={() => void handleMove(index, 'up')}
                    aria-label={`Move ${member.name} up`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown || reordering}
                    onClick={() => void handleMove(index, 'down')}
                    aria-label={`Move ${member.name} down`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(member)}
                    aria-label={member.isActive ? `Hide ${member.name}` : `Show ${member.name}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
                  >
                    {member.isActive ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(member)}
                    aria-label={`Edit ${member.name}`}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#DCE5F5] bg-white px-3 text-xs font-semibold text-[#10234B] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(member)}
                    aria-label={`Remove ${member.name}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#546B94] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Team Member?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} from the Campus Life Welcome screen, About Us section, and Team page?`
            : ''
        }
        confirmLabel="Remove Member"
        busy={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
