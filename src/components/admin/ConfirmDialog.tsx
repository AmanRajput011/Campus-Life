import React from 'react';
import { AlertTriangle, Loader2, ShieldAlert, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  closeLabel?: string;
  infoOnly?: boolean;
  busy?: boolean;
  danger?: boolean;
  onConfirm?: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm Delete',
  closeLabel = 'Close',
  infoOnly = false,
  busy = false,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                infoOnly
                  ? 'bg-[#EAF2FF] text-[#1454E8]'
                  : danger
                    ? 'bg-red-50 text-red-600'
                    : 'bg-[#EAF2FF] text-[#1454E8]'
              }`}
            >
              {infoOnly ? (
                <ShieldAlert className="h-4.5 w-4.5" />
              ) : (
                <AlertTriangle className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h3 id="confirm-dialog-title" className="font-heading text-base font-bold text-[#102A66]">
                {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
          </div>
          {!infoOnly && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close confirmation dialog"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          {infoOnly ? (
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-lg bg-[#1454E8] px-5 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer whitespace-nowrap"
            >
              {closeLabel}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap disabled:opacity-70 ${
                  danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#1454E8] hover:bg-[#0E3EB5]'
                }`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{confirmLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
