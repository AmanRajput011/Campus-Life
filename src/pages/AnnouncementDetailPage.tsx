import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  Globe,
  Loader2,
  Pin,
  ShieldCheck,
} from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { getNotificationCategoryMeta } from '../lib/notification-categories.ts';
import { getRoleDisplayLabel } from '../lib/rbac.ts';
import type { AnnouncementItem } from '../lib/types.ts';

export const AnnouncementDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { refreshUnreadCount } = useAuth();
  const [announcement, setAnnouncement] = useState<AnnouncementItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const annId = Number(id);
    if (!Number.isInteger(annId) || annId <= 0) {
      setError('This announcement link appears invalid.');
      setLoading(false);
      return;
    }

    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest<{ announcement: AnnouncementItem }>(
          `/api/announcements/${annId}`,
        );
        if (active) {
          setAnnouncement(res.announcement);
          void refreshUnreadCount();
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'This announcement could not be loaded.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id, refreshUnreadCount]);

  const meta = getNotificationCategoryMeta(announcement?.category);
  const isUrgent =
    announcement?.priority === 'urgent' || announcement?.category === 'urgent_alert';

  return (
    <CampusShell>
      <div className="cl-enter mx-auto w-full max-w-[760px] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-3.5 text-xs font-semibold text-[#102A66] hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <Link
            to="/notifications"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#1454E8] hover:bg-[#DCEAFF] whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>All Alerts</span>
          </Link>
        </div>

        {loading ? (
          <div className="campus-card flex h-56 items-center justify-center rounded-2xl bg-white">
            <Loader2 className="h-7 w-7 animate-spin text-[#1454E8]" />
          </div>
        ) : error || !announcement ? (
          <div className="campus-card rounded-2xl bg-white p-8 text-center">
            <h1 className="font-heading text-lg font-bold text-[#102A66]">
              Announcement Unavailable
            </h1>
            <p className="mt-1.5 text-sm text-[#4A608A]">
              {error || 'This announcement may have been removed or unpublished.'}
            </p>
            <Link
              to="/notifications"
              className="campus-btn-primary mt-5 inline-flex h-9 items-center rounded-full px-5 text-xs font-bold text-white"
            >
              View Notification History
            </Link>
          </div>
        ) : (
          <article
            className={`campus-card overflow-hidden rounded-2xl bg-white ${
              isUrgent ? 'border border-[#DC2626]/30' : ''
            }`}
          >
            <div
              className="h-1.5 w-full"
              style={{
                background: isUrgent
                  ? 'linear-gradient(90deg, #B91C1C 0%, #EF4444 100%)'
                  : `linear-gradient(90deg, #102A66 0%, ${meta.accentHex} 100%)`,
              }}
            />

            <div className="p-5 sm:p-7">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${meta.badgeClass}`}
                >
                  <span aria-hidden="true">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </span>

                {isUrgent && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white">
                    <AlertTriangle className="h-3 w-3" />
                    Urgent
                  </span>
                )}

                {announcement.isPinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5DC] px-2.5 py-1 text-[11px] font-semibold text-[#A16207]">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </span>
                )}

                {announcement.sendToAllUsers && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-semibold text-[#475569]">
                    <Globe className="h-3 w-3" />
                    All Users
                  </span>
                )}
              </div>

              <h1 className="mt-4 font-heading text-xl font-bold leading-snug text-[#102A66] sm:text-2xl break-words">
                {announcement.title}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A608A] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#1454E8]" />
                  Published{' '}
                  {new Date(
                    announcement.publishedAt || announcement.createdAt,
                  ).toLocaleString()}
                </span>
                {announcement.senderRole && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#102A66]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1454E8]" />
                    Sent by {getRoleDisplayLabel(announcement.senderRole)}
                  </span>
                )}
              </div>

              <div className="mt-5 border-t border-[#102A66]/8 pt-5">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#1E335C] sm:text-[15px]">
                  {announcement.body}
                </p>
              </div>
            </div>
          </article>
        )}
      </div>
    </CampusShell>
  );
};
