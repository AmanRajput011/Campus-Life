import React, { useState } from 'react';
import {
  Bookmark,
  Download,
  Flag,
  Maximize2,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
  FileText,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';

interface PdfViewerModalProps {
  open: boolean;
  onClose: () => void;
  itemType: 'material' | 'pyq';
  id: number;
  title: string;
  subtitle?: string;
  fileUrl?: string | null;
  fileName?: string | null;
  contentBody?: string | null;
  isSaved?: boolean;
  onToggleSave?: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  open,
  onClose,
  itemType,
  id,
  title,
  subtitle,
  fileUrl,
  fileName,
  contentBody,
  isSaved,
  onToggleSave,
}) => {
  const { showToast } = useAuth();
  const [zoom, setZoom] = useState(100);
  const [fullScreen, setFullScreen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');

  if (!open) return null;

  const isSafeUrl = Boolean(
    fileUrl &&
      (fileUrl.startsWith('/api/files/') ||
        fileUrl.startsWith('https://') ||
        fileUrl.startsWith('http://')),
  );

  const handleDownload = async () => {
    if (!isSafeUrl || !fileUrl) return;
    if (itemType === 'material') {
      try {
        await apiRequest(`/api/materials/${id}/download`, { method: 'POST' });
      } catch {
        // non-blocking counter
      }
    } else if (itemType === 'pyq') {
      try {
        await apiRequest(`/api/pyqs/${id}/download`, { method: 'POST' });
      } catch {
        // non-blocking counter
      }
    }
    const anchor = document.createElement('a');
    anchor.href = fileUrl;
    anchor.download = fileName || `${title}.pdf`;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportReason.trim().length < 3) return;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ itemType, itemId: id, reason: reportReason.trim() }),
      });
      showToast('Thank you — this material has been flagged for review.');
      setReporting(false);
      setReportReason('');
    } catch {
      showToast('Unable to submit report right now.', 'error');
    }
  };

  return (
    <div
      className="safe-pt safe-pb fixed inset-0 z-50 flex items-center justify-center bg-[#102A66]/65 p-1.5 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`flex flex-col overflow-hidden bg-white shadow-2xl transition-all ${
          fullScreen ? 'h-dvh w-full rounded-none' : 'h-[92dvh] max-h-[92dvh] w-full max-w-5xl rounded-2xl sm:rounded-3xl'
        }`}
      >
        {/* Toolbar */}
        <div className="flex flex-col gap-2.5 border-b border-[#102A66]/10 bg-[#F8FAFF] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-sm font-bold text-[#102A66] sm:text-base">{title}</h2>
            {subtitle && <p className="truncate text-[11px] text-[#4A608A] sm:text-xs">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 15))}
              title="Zoom out"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[44px] text-center font-mono text-xs font-semibold text-[#102A66] tabular-nums">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(200, z + 15))}
              title="Zoom in"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                title={isSaved ? 'Remove bookmark' : 'Save material'}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer ${
                  isSaved
                    ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                    : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF]'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}

            {isSafeUrl && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1454E8] px-3 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setReporting((r) => !r)}
              title="Report issue"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] hover:text-[#DC2626] cursor-pointer"
            >
              <Flag className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setFullScreen((f) => !f)}
              title={fullScreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
            >
              {fullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Inline Report Form */}
        {reporting && (
          <form
            onSubmit={handleSubmitReport}
            className="flex flex-wrap items-center gap-2 border-b border-[#FFC83D]/40 bg-[#FFF8E1] px-4 py-2.5 sm:px-6"
          >
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the issue (e.g. outdated syllabus, unreadable page)..."
              className="h-9 w-full min-w-0 flex-1 rounded-xl border border-[#E5C158] bg-white px-3 text-xs text-[#102A66] sm:min-w-[200px]"
            />
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#102A66] px-4 text-xs font-semibold text-white cursor-pointer"
            >
              Submit Report
            </button>
          </form>
        )}

        {/* Document Body */}
        <div className="flex-1 overflow-auto bg-[#EDF2FA] p-2 sm:p-6">
          {isSafeUrl && fileUrl ? (
            <div className="mx-auto h-full w-full overflow-auto rounded-xl bg-white shadow-sm sm:rounded-2xl">
              <iframe
                src={fileUrl}
                title={title}
                className="h-full min-h-[420px] w-full border-0 sm:min-h-[600px]"
                style={zoom !== 100 ? { width: `${zoom}%`, minWidth: '100%' } : undefined}
              />
            </div>
          ) : contentBody ? (
            <article
              className="mx-auto max-w-3xl rounded-xl bg-white p-4 shadow-sm sm:rounded-2xl sm:p-10"
              style={{ fontSize: `${Math.max(12, Math.round(15 * (zoom / 100)))}px` }}
            >
              <div className="break-words whitespace-pre-wrap leading-relaxed text-[#102A66]">
                {contentBody}
              </div>
            </article>
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-2xl bg-white p-8 text-center">
              <FileText className="h-12 w-12 text-[#1454E8]/40" />
              <p className="mt-3 font-heading text-base font-bold text-[#102A66]">
                Document preview unavailable
              </p>
              <p className="mt-1 text-sm text-[#4A608A]">
                No downloadable file is attached to this entry yet.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
