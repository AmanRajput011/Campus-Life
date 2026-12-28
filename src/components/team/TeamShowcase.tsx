import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Heart,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { FOUNDER_BADGE_LABEL, FOUNDER_TITLE } from '../../lib/rbac.ts';
import type { AdminHierarchyMember, TeamMemberItem } from '../../lib/types.ts';

interface TeamShowcaseProps {
  variant?: 'carousel' | 'compact';
  showContributorsCard?: boolean;
  className?: string;
}

const AVATAR_GRADIENTS = [
  'from-[#1454E8] to-[#102A66]',
  'from-[#256BF8] to-[#0E3EB5]',
  'from-[#1E40AF] to-[#3B82F6]',
  'from-[#0F347A] to-[#1D4ED8]',
  'from-[#2C5282] to-[#1454E8]',
] as const;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getGradientForSeed(seed: number): string {
  return AVATAR_GRADIENTS[Math.abs(seed) % AVATAR_GRADIENTS.length];
}

const MemberAvatar: React.FC<{
  member: TeamMemberItem;
  sizeClass: string;
  textClass: string;
  ringClass?: string;
}> = ({ member, sizeClass, textClass, ringClass = 'ring-2 ring-white' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const retryTimerRef = useRef<number | null>(null);
  const rawUrl = member.avatarUrl?.trim() || '';

  useEffect(() => {
    setImgFailed(false);
    setRetryCount(0);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [rawUrl]);

  const handleImgError = () => {
    if (retryCount < 1 && rawUrl) {
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = window.setTimeout(() => {
        setRetryCount((c) => c + 1);
      }, 1000);
      return;
    }
    setImgFailed(true);
  };

  const showImage = Boolean(rawUrl) && !imgFailed;

  if (showImage) {
    const resolvedSrc =
      retryCount > 0 ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}retry=${retryCount}` : rawUrl;
    return (
      <img
        src={resolvedSrc}
        alt={member.name}
        referrerPolicy="no-referrer"
        onError={handleImgError}
        className={`${sizeClass} ${ringClass} shrink-0 rounded-2xl object-cover object-top shadow-sm`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${ringClass} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${getGradientForSeed(member.id)} font-display font-bold text-white shadow-sm ${textClass}`}
    >
      {getInitials(member.name)}
    </div>
  );
};

const SafeSocialLink: React.FC<{ url: string; name: string; light?: boolean }> = ({
  url,
  name,
  light = false,
}) => {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Visit ${name}'s profile`}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition ${
        light
          ? 'bg-white/15 text-white hover:bg-white/25'
          : 'bg-[#EAF2FF] text-[#1454E8] hover:bg-[#DCE8FF]'
      }`}
    >
      <span>Profile</span>
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  );
};

const AdminAvatar: React.FC<{
  admin: AdminHierarchyMember;
  sizeClass: string;
  textClass: string;
}> = ({ admin, sizeClass, textClass }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const rawUrl = admin.avatarUrl?.trim() || '';

  useEffect(() => {
    setImgFailed(false);
  }, [rawUrl]);

  if (rawUrl && !imgFailed) {
    return (
      <img
        src={rawUrl}
        alt={admin.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-2xl object-cover object-top shadow-sm ring-2 ring-[#EAF2FF]`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${getGradientForSeed(admin.id)} font-display font-bold text-white shadow-sm ring-2 ring-[#EAF2FF] ${textClass}`}
    >
      {getInitials(admin.name)}
    </div>
  );
};

export const TeamShowcase: React.FC<TeamShowcaseProps> = ({
  variant = 'carousel',
  showContributorsCard = true,
  className = '',
}) => {
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [adminTeam, setAdminTeam] = useState<AdminHierarchyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contribImgFailed, setContribImgFailed] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch('/api/team', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load team information.');
        return res.json() as Promise<{
          members?: TeamMemberItem[];
          adminTeam?: AdminHierarchyMember[];
        }>;
      })
      .then((data) => {
        if (!active) return;
        setMembers(Array.isArray(data.members) ? data.members : []);
        setAdminTeam(Array.isArray(data.adminTeam) ? data.adminTeam : []);
      })
      .catch(() => {
        if (!active) return;
        setError('Team details are temporarily unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const { founders, team, contributors, delegatedAdmins } = useMemo(() => {
    const founderRows = members.filter((m) => m.memberGroup === 'founder');
    const canonicalFounder = founderRows.length > 0 ? [founderRows[0]] : [];
    return {
      founders: canonicalFounder,
      team: members.filter((m) => m.memberGroup === 'team'),
      contributors: members.filter((m) => m.memberGroup === 'contributor'),
      // Strictly non-founder admins (Vice Admin & Assistant Admin)
      delegatedAdmins: adminTeam.filter((a) => !a.isFounder),
    };
  }, [members, adminTeam]);

  const scrollTrack = (dir: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir === 'next' ? distance : -distance, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className={`space-y-4 ${className}`} aria-busy="true" aria-label="Loading team members">
        <div className="h-28 w-full animate-pulse rounded-3xl bg-[#EAF2FF]/80" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="h-24 animate-pulse rounded-2xl bg-[#EAF2FF]/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#EAF2FF]/70" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`rounded-2xl border border-[#DCE5F5] bg-[#F8FAFF] p-5 text-center text-xs text-[#4A608A] ${className}`}
      >
        {error}
      </div>
    );
  }

  if (members.length === 0 && !showContributorsCard) {
    return (
      <div
        className={`rounded-2xl border border-[#DCE5F5] bg-[#F8FAFF] p-5 text-center text-xs text-[#4A608A] ${className}`}
      >
        Team profiles will appear here once added by administrators.
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={`space-y-4 ${className}`}>
        {/* Founder Spotlight */}
        {founders.map((founder) => (
          <div
            key={founder.id}
            className="flex flex-col gap-3 rounded-2xl bg-gradient-to-br from-[#1454E8] via-[#123EAB] to-[#102A66] p-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <MemberAvatar
                member={founder}
                sizeClass="h-14 w-14"
                textClass="text-lg"
                ringClass="ring-2 ring-[#FFC83D]/90"
              />
              <div className="min-w-0 space-y-1">
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-[#FFC83D]/60 bg-[#FFC83D]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFE28A]">
                  <Crown className="h-3 w-3 shrink-0" />
                  <span>{FOUNDER_BADGE_LABEL}</span>
                  <span aria-hidden="true" className="text-[#FFE28A]/50">|</span>
                  <span className="text-white">Main Admin</span>
                </div>
                <div className="truncate font-display text-lg font-bold leading-snug">
                  {founder.name}
                </div>
                <div className="text-[11px] font-semibold text-[#FFE28A]">
                  {FOUNDER_TITLE}
                </div>
                <p className="text-xs leading-relaxed text-white/85">{founder.contribution}</p>
              </div>
            </div>
            <div className="shrink-0">
              <SafeSocialLink url={founder.socialUrl} name={founder.name} light />
            </div>
          </div>
        ))}

        {/* Team Members with Role Badges Only (no permissions or system access exposed) */}
        {delegatedAdmins.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4A608A]">
              <Shield className="h-3.5 w-3.5 text-[#1454E8]" />
              <span>Team Leadership</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {delegatedAdmins.map((admin) => (
                <div
                  key={admin.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#DCE5F5] bg-white p-3"
                >
                  <AdminAvatar admin={admin} sizeClass="h-11 w-11" textClass="text-sm" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate font-heading text-sm font-bold text-[#102A66]">
                      {admin.name}
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/20 bg-[#EAF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1454E8]">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span>{admin.roleLabel}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Project Team (Separate from Admin Hierarchy) */}
        {team.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4A608A]">
              <Users className="h-3.5 w-3.5 text-[#1454E8]" />
              <span>Project Team</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {team.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5F5] bg-white p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar
                      member={member}
                      sizeClass="h-11 w-11"
                      textClass="text-sm"
                      ringClass="ring-2 ring-[#EAF2FF]"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-heading text-sm font-bold text-[#102A66]">
                        {member.name}
                      </div>
                      <div className="truncate text-[11px] font-semibold text-[#1454E8]">
                        {member.role}
                      </div>
                      <div className="truncate text-[11px] text-[#4A608A]">{member.contribution}</div>
                    </div>
                  </div>
                  {member.socialUrl && (
                    <a
                      href={member.socialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Visit ${member.name}'s profile`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8] transition hover:bg-[#DCE8FF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contributors (Strictly Separate from Administrative Hierarchy) */}
        {(contributors.length > 0 || showContributorsCard) && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9A6700]">
              <Heart className="h-3.5 w-3.5 fill-[#FFC83D] text-[#FFC83D]" />
              <span>Contributors</span>
            </div>
            {contributors.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {contributors.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFC83D]/40 bg-[#FFFDF5] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MemberAvatar
                        member={member}
                        sizeClass="h-10 w-10"
                        textClass="text-xs"
                        ringClass="ring-2 ring-[#FFC83D]/40"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-heading text-sm font-bold text-[#102A66]">
                          {member.name}
                        </div>
                        <div className="truncate text-[11px] font-semibold text-[#9A6700]">
                          {member.role}
                        </div>
                        <div className="truncate text-[11px] text-[#4A608A]">{member.contribution}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {showContributorsCard && (
              <div className="flex items-center gap-3 rounded-2xl border border-[#FFC83D]/40 bg-[#FFFDF5] p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFC83D]/25 text-[#9A6700]">
                  <Heart className="h-4.5 w-4.5" />
                </div>
                <p className="text-xs leading-relaxed text-[#4A608A]">
                  <span className="font-bold text-[#102A66]">Community Contributors — </span>
                  Special thanks to every student, tester, and mentor who shared notes, ideas, and
                  encouragement to make Campus Life better.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Full showcase for public /team page — clear separation:
  // 1) Founder & Administrative Leadership (Main Admin/Founder, Vice Admin, Assistant Admin)
  // 2) Project Team & Contributors (strictly separate from admin hierarchy)
  const contributorTrackItems = [...team, ...contributors];

  return (
    <div className={`space-y-8 ${className}`}>
      {/* Team Leadership Section (role badges only — zero permissions or management controls) */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Campus Life Leadership</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Founder Spotlight Card */}
          {founders.map((founder) => (
            <article
              key={founder.id}
              className={`relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#1454E8] via-[#1240AE] to-[#102A66] p-6 text-white shadow-[0_18px_40px_-14px_rgba(16,42,102,0.45)] ${
                delegatedAdmins.length > 0 ? 'lg:col-span-6' : 'lg:col-span-7'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#FFC83D]/20 blur-2xl"
              />
              <div className="relative space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-[#FFC83D]/60 bg-[#FFC83D]/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#FFE28A]">
                    <Crown className="h-3.5 w-3.5 shrink-0" />
                    <span>{FOUNDER_BADGE_LABEL}</span>
                    <span aria-hidden="true" className="text-[#FFE28A]/50">|</span>
                    <span className="text-white">Main Admin</span>
                  </span>
                  <Sparkles className="h-4 w-4 shrink-0 text-[#FFC83D]" />
                </div>

                <div className="flex items-center gap-4">
                  <MemberAvatar
                    member={founder}
                    sizeClass="h-18 w-18"
                    textClass="text-2xl"
                    ringClass="ring-2 ring-[#FFC83D]/90"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl font-bold leading-tight text-white">
                      {founder.name}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-[#FFE28A]">
                      {FOUNDER_TITLE}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                      {founder.contribution}
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative mt-5 flex items-center justify-between border-t border-white/15 pt-3.5">
                <span className="text-[11px] font-medium text-white/75">
                  Original Founder &amp; Lead Architecture
                </span>
                <SafeSocialLink url={founder.socialUrl} name={founder.name} light />
              </div>
            </article>
          ))}

          {/* Team Members (Vice Admins & Assistant Admins — photos, names & role badges only) */}
          {delegatedAdmins.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6 lg:grid-cols-1">
              {delegatedAdmins.map((admin) => (
                <article
                  key={admin.id}
                  className="flex items-center rounded-3xl border border-[#DCE5F5] bg-white p-5 shadow-[0_12px_30px_-14px_rgba(20,84,232,0.14)]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AdminAvatar admin={admin} sizeClass="h-14 w-14" textClass="text-base" />
                    <div className="min-w-0 space-y-1.5">
                      <h3 className="truncate font-display text-lg font-bold leading-tight text-[#102A66]">
                        {admin.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#1454E8]/25 bg-[#EAF2FF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1454E8]">
                        <Shield className="h-3 w-3 shrink-0" />
                        {admin.roleLabel}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Separate Contributors & Project Team Section */}
      {(contributorTrackItems.length > 0 || showContributorsCard) && (
        <section className="space-y-3 border-t border-[#DCE5F5]/80 pt-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4A608A]">
              <Heart className="h-4 w-4 fill-[#FFC83D] text-[#FFC83D]" />
              <span>Project Team &amp; Contributors</span>
            </div>
            {contributorTrackItems.length > 0 && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  onClick={() => scrollTrack('prev')}
                  aria-label="Scroll contributors left"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white text-[#102A66] transition hover:border-[#1454E8] hover:text-[#1454E8] cursor-pointer"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTrack('next')}
                  aria-label="Scroll contributors right"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white text-[#102A66] transition hover:border-[#1454E8] hover:text-[#1454E8] cursor-pointer"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={trackRef}
            className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-1"
          >
            {contributorTrackItems.map((member) => {
              const isContrib = member.memberGroup === 'contributor';
              return (
                <article
                  key={member.id}
                  className="flex w-[78vw] max-w-[300px] shrink-0 snap-start flex-col justify-between rounded-3xl border border-[#DCE5F5] bg-white p-5 shadow-[0_12px_30px_-14px_rgba(20,84,232,0.18)] sm:w-[290px]"
                >
                  <div className="space-y-4">
                    <div className="text-[11px] font-bold tracking-wider text-[#1454E8] uppercase">
                      {isContrib ? 'Contributor' : 'Project Team & Helper'}
                    </div>

                    <div className="flex items-center gap-3.5">
                      <MemberAvatar
                        member={member}
                        sizeClass="h-14 w-14"
                        textClass="text-base"
                        ringClass="ring-2 ring-[#EAF2FF]"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg font-bold leading-tight text-[#102A66]">
                          {member.name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs font-semibold text-[#1454E8]">
                          {member.role}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#4A608A]">{member.contribution}</p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#EDF2FA] pt-3">
                    <span className="text-[11px] font-medium text-[#6B82AC]">Campus Life</span>
                    <SafeSocialLink url={member.socialUrl} name={member.name} />
                  </div>
                </article>
              );
            })}

            {showContributorsCard && (
              <article className="flex w-[84vw] max-w-[330px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl border border-[#FFC83D]/55 bg-gradient-to-br from-[#FFFDF4] via-white to-[#F2F6FF] p-5 shadow-[0_14px_34px_-14px_rgba(16,42,102,0.16)] sm:w-[320px]">
                <div className="space-y-3.5">
                  <div className="overflow-hidden rounded-2xl border border-[#DCE5F5]/70 bg-[#EAF2FF]">
                    {!contribImgFailed ? (
                      <img
                        src={CAMPUS_ASSETS.contributorsTeam3d}
                        alt="Students collaborating on Campus Life"
                        referrerPolicy="no-referrer"
                        onError={() => setContribImgFailed(true)}
                        className="aspect-[16/9] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-[#1454E8]/10 to-[#FFC83D]/20 text-[#1454E8]">
                        <Users className="h-10 w-10" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#9A6700] uppercase">
                      <Heart className="h-3.5 w-3.5 shrink-0 fill-[#FFC83D] text-[#FFC83D]" />
                      <span>Contributors</span>
                    </div>
                    <h3 className="mt-1 font-display text-lg font-bold leading-snug text-[#102A66]">
                      Every Helping Hand Matters
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A608A]">
                      Grateful to the students, designers, testers, and friends who shared ideas,
                      notes, and honest feedback along the way.
                    </p>
                  </div>
                </div>
              </article>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
