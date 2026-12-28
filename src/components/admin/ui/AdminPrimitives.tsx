import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export const ADMIN_STATUS_META: Record<
  string,
  { label: string; dotClass: string; textClass: string; barClass: string }
> = {
  published: {
    label: 'Published',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
    barClass: 'bg-emerald-500',
  },
  approved: {
    label: 'Approved',
    dotClass: 'bg-[#1955DC]',
    textClass: 'text-[#1955DC]',
    barClass: 'bg-[#1955DC]',
  },
  pending_approval: {
    label: 'Pending Approval',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
  },
  pending_review: {
    label: 'Pending Approval',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
  },
  pending: {
    label: 'Pending Approval',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
  },
  rejected: {
    label: 'Rejected',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700',
    barClass: 'bg-rose-500',
  },
  draft: {
    label: 'Draft',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
    barClass: 'bg-slate-400',
  },
  archived: {
    label: 'Archived',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-500',
    barClass: 'bg-slate-300',
  },
};

export const AdminCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <section
    className={`rounded-2xl border border-[#DCE5F5] bg-white shadow-[0_8px_24px_-18px_rgba(16,35,75,0.2)] ${className}`}
  >
    {children}
  </section>
);

export const AdminCardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = '' }) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#E7EEF9] px-4 py-3.5 sm:px-5 ${className}`}
  >
    <div className="min-w-0">
      <h2 className="font-heading text-sm font-bold text-[#10234B] sm:text-[15px]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-[#546B94]">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const AdminPageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h1 className="font-heading text-xl font-bold tracking-tight text-[#10234B] sm:text-2xl">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#546B94] sm:text-sm">
          {subtitle}
        </p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

interface AdminKpiCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'blue' | 'navy' | 'emerald' | 'amber' | 'slate';
  onClick?: () => void;
}

const KPI_ICON_TONES: Record<NonNullable<AdminKpiCardProps['tone']>, string> = {
  blue: 'bg-[#EAF2FF] text-[#1955DC]',
  navy: 'bg-[#E9EEF7] text-[#10234B]',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  slate: 'bg-slate-100 text-slate-600',
};

export const AdminKpiCard: React.FC<AdminKpiCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'blue',
  onClick,
}) => {
  const baseClasses =
    'group flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#DCE5F5] bg-white p-4 text-left shadow-[0_8px_22px_-18px_rgba(16,35,75,0.2)] transition-all duration-150';

  const content = (
    <>
      <div className="flex items-start justify-between gap-2.5">
        <span className="text-xs font-semibold leading-snug text-[#546B94]">{label}</span>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 ${
            onClick ? 'group-hover:scale-105' : ''
          } ${KPI_ICON_TONES[tone]}`}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <div className="mt-3 min-w-0">
        <div className="font-heading text-2xl font-bold tracking-tight text-[#10234B] tabular-nums sm:text-[26px]">
          {value}
        </div>
        {hint && <p className="mt-0.5 truncate text-[11px] font-medium text-[#6B80A6]">{hint}</p>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClasses} cursor-pointer hover:border-[#B4CCF7] hover:bg-[#FAFDFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1955DC]/40`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClasses}>{content}</div>;
};

export const AdminStatusLabel: React.FC<{ status?: string | null }> = ({ status }) => {
  const key = String(status || 'draft').toLowerCase();
  const meta = ADMIN_STATUS_META[key] || {
    label: key.replace(/_/g, ' '),
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
    barClass: 'bg-slate-400',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span className="capitalize">{meta.label}</span>
    </span>
  );
};

export const AdminEmptyState: React.FC<{
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}> = ({ title, description, icon: Icon = Inbox, action }) => (
  <div className="flex flex-col items-center justify-center px-5 py-9 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF2FF] text-[#1955DC]">
      <Icon className="h-5 w-5" />
    </div>
    <h3 className="mt-3 font-heading text-sm font-bold text-[#10234B]">{title}</h3>
    {description && (
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#546B94]">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const AdminErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-8 text-center"
  >
    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
      <AlertCircle className="h-5 w-5" />
    </div>
    <h3 className="mt-3 font-heading text-sm font-bold text-rose-900">Unable to load data</h3>
    <p className="mt-1 max-w-md text-xs text-rose-700">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition hover:bg-rose-700 cursor-pointer"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>Retry</span>
      </button>
    )}
  </div>
);
