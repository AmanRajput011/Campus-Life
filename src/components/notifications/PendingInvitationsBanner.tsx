import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { apiRequest, setInMemorySessionToken } from '../../lib/api.ts';
import { getRoleDisplayLabel } from '../../lib/rbac.ts';
import type { UserProfile } from '../../lib/types.ts';

interface PendingInvite {
  id: number;
  email: string;
  targetRole: 'vice_admin' | 'assistant_admin';
  permissions: Record<string, unknown> | null;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedById: number | null;
  invitedByName: string | null;
}

interface PendingInvitationsBannerProps {
  compact?: boolean;
}

export const PendingInvitationsBanner: React.FC<PendingInvitationsBannerProps> = ({
  compact = false,
}) => {
  const { profile, refreshProfile, refreshRole, setProfileState, showToast } = useAuth();
  const navigate = useNavigate();
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadInvites = useCallback(async () => {
    if (!profile) {
      setInvites([]);
      return;
    }
    try {
      const res = await apiRequest<{ invitations: PendingInvite[] }>(
        '/api/auth/invitations/mine',
        { cache: 'no-store' },
      );
      setInvites(Array.isArray(res.invitations) ? res.invitations : []);
    } catch {
      // Keep UI clean if transient error occurs
    }
  }, [profile]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleAccept = async (inv: PendingInvite) => {
    setBusyId(inv.id);
    try {
      const res = await apiRequest<{
        ok: boolean;
        profile: UserProfile | null;
        sessionToken?: string;
        message?: string;
      }>(`/api/auth/invitations/${inv.id}/accept`, {
        method: 'POST',
      });
      if (res.sessionToken) {
        setInMemorySessionToken(res.sessionToken);
      }
      if (res.profile) {
        setProfileState(res.profile);
      }
      await Promise.all([refreshProfile(), refreshRole()]);
      setInvites((prev) => prev.filter((item) => item.id !== inv.id));
      showToast(
        res.message || `You are now active as ${getRoleDisplayLabel(inv.targetRole)}.`,
        'success',
      );
      navigate('/admin');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept invitation.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (inv: PendingInvite) => {
    setBusyId(inv.id);
    try {
      await apiRequest(`/api/auth/invitations/${inv.id}/decline`, {
        method: 'POST',
      });
      setInvites((prev) => prev.filter((item) => item.id !== inv.id));
      showToast('Admin invitation declined.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not decline invitation.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!profile || invites.length === 0) return null;

  return (
    <div className="space-y-2.5" role="region" aria-label="Pending admin invitations">
      {invites.map((inv) => {
        const isBusy = busyId === inv.id;
        const roleLabel = getRoleDisplayLabel(inv.targetRole);
        return (
          <div
            key={inv.id}
            className={`campus-card rounded-2xl border border-[#1454E8]/20 bg-white ${
              compact ? 'p-3.5' : 'p-4 sm:p-5'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1454E8]/20 bg-[#EAF2FF] text-[#1454E8]">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-bold text-[#102A66]">
                      Admin Role Invitation
                    </span>
                    <span className="rounded-md border border-[#1454E8]/25 bg-[#EAF2FF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1454E8]">
                      {roleLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A608A]">
                    {inv.invitedByName ? (
                      <>
                        <strong className="text-[#102A66]">{inv.invitedByName}</strong> invited your
                        account ({inv.email}) to join as{' '}
                        <strong className="text-[#102A66]">{roleLabel}</strong>.
                      </>
                    ) : (
                      <>
                        Your account ({inv.email}) has been invited to join as{' '}
                        <strong className="text-[#102A66]">{roleLabel}</strong>.
                      </>
                    )}{' '}
                    <span className="text-slate-500 tabular-nums">
                      Expires {new Date(inv.expiresAt).toLocaleDateString()}.
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDecline(inv)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAccept(inv)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1454E8] px-3.5 text-xs font-bold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Accept Role</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
