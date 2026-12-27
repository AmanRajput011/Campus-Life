import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  AuthenticatedFileError,
  downloadAuthenticatedFile,
  fetchAuthenticatedFile,
  isSafeDocumentUrl,
  triggerBlobDownload,
  type FetchedDocumentResult,
} from '../../lib/authenticated-file.ts';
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

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  const [page, setPage] = useState(1);
  const [fullScreen, setFullScreen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const [loadingDoc, setLoadingDoc] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  const [docError, setDocError] = useState<{ message: string; status: number } | null>(null);
  const [fetchedDoc, setFetchedDoc] = useState<FetchedDocumentResult | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const objectUrlRef = useRef<string | null>(null);
  const isSafeUrl = isSafeDocumentUrl(fileUrl);

  const cleanupObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setObjectUrl(null);
  }, []);

  // Reset reader state when modal opens/switches documents
  useEffect(() => {
    if (!open) {
      cleanupObjectUrl();
      setFetchedDoc(null);
      setTextPreview(null);
      setDocError(null);
      setLoadingDoc(false);
      setLoadProgress(null);
      setPage(1);
      setZoom(100);
      setReporting(false);
      setReportReason('');
      return;
    }
    setPage(1);
  }, [open, fileUrl, id, cleanupObjectUrl]);

  // Fetch the protected document using the user's authenticated session/token (never exposing tokens in URLs)
  useEffect(() => {
    if (!open || !isSafeUrl || !fileUrl) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    cleanupObjectUrl();
    setFetchedDoc(null);
    setTextPreview(null);
    setDocError(null);
    setLoadingDoc(true);
    setLoadProgress(null);

    (async () => {
      try {
        const result = await fetchAuthenticatedFile(fileUrl, {
          expectedFileName: fileName,
          fallbackTitle: title,
          onProgress: (pct) => {
            if (!cancelled) setLoadProgress(pct);
          },
          signal: controller.signal,
        });
        if (cancelled) return;

        const nextUrl = URL.createObjectURL(result.blob);
        objectUrlRef.current = nextUrl;
        setFetchedDoc(result);
        setObjectUrl(nextUrl);

        if (result.isText) {
          const text = await result.blob.text();
          if (!cancelled) setTextPreview(text);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof AuthenticatedFileError) {
          setDocError({ message: err.message, status: err.status });
        } else {
          setDocError({
            message: 'Unable to load this document right now. Please retry.',
            status: 0,
          });
        }
      } finally {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, isSafeUrl, fileUrl, fileName, title, reloadNonce, cleanupObjectUrl]);

  // Ensure blob URL is freed on unmount
  useEffect(() => {
    return () => {
      cleanupObjectUrl();
    };
  }, [cleanupObjectUrl]);

  if (!open) return null;

  const trackDownloadCount = async () => {
    if (id <= 0) return;
    if (itemType === 'material') {
      await apiRequest(`/api/materials/${id}/download`, { method: 'POST' }).catch(() => {});
    } else if (itemType === 'pyq') {
      await apiRequest(`/api/pyqs/${id}/download`, { method: 'POST' }).catch(() => {});
    }
  };

  const handleDownload = async () => {
    if (!isSafeUrl || !fileUrl || downloading) return;
    setDownloading(true);
    setDownloadProgress(null);

    try {
      if (fetchedDoc) {
        // Reuse the already-verified authenticated Blob (zero extra request, preserves original filename/extension)
        triggerBlobDownload(fetchedDoc.blob, fetchedDoc.fileName);
        void trackDownloadCount();
        showToast(`Downloaded ${fetchedDoc.fileName}`);
      } else {
        const res = await downloadAuthenticatedFile({
          dedupeKey: `${itemType}:${id}:${fileUrl}`,
          fileUrl,
          fileName,
          title,
          onProgress: (pct) => setDownloadProgress(pct),
        });
        if (!res.skippedDuplicate) {
          void trackDownloadCount();
          showToast(`Downloaded ${res.fileName}`);
        }
      }
    } catch (err) {
      const msg =
        err instanceof AuthenticatedFileError
          ? err.message
          : 'Download failed. Please check your connection and try again.';
      showToast(msg, 'error');
      if (err instanceof AuthenticatedFileError && err.status === 401) {
        setDocError({ message: err.message, status: 401 });
      }
    } finally {
      setDownloading(false);
      setDownloadProgress(null);
    }
  };

  const handleOpenInTab = () => {
    if (!objectUrl) return;
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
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

  const pdfViewerSrc =
    fetchedDoc?.isPdf && objectUrl ? `${objectUrl}#page=${page}&zoom=${zoom}` : objectUrl || '';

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
            {fetchedDoc?.isPdf && (
              <div className="mr-0.5 flex items-center gap-1 rounded-xl border border-[#DCE5F5] bg-white px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  title="Previous page"
                  aria-label="Previous page"
                  className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-[#102A66] hover:bg-[#EAF2FF] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[38px] text-center font-mono text-xs font-semibold text-[#102A66] tabular-nums">
                  p.{page}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  title="Next page"
                  aria-label="Next page"
                  className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 15))}
              title="Zoom out"
              aria-label="Zoom out"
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
              aria-label="Zoom in"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF] cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                title={isSaved ? 'Remove bookmark' : 'Save material'}
                aria-label={isSaved ? 'Remove bookmark' : 'Save material'}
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
                onClick={() => void handleDownload()}
                disabled={downloading}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1454E8] px-3 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-65"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {downloading
                    ? downloadProgress !== null
                      ? `${downloadProgress}%`
                      : 'Downloading...'
                    : 'Download'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setReporting((r) => !r)}
              title="Report issue"
              aria-label="Report issue"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white text-[#4A608A] hover:text-[#DC2626] cursor-pointer"
            >
              <Flag className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setFullScreen((f) => !f)}
              title={fullScreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-label={fullScreen ? 'Exit fullscreen' : 'Fullscreen'}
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
            loadingDoc ? (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl bg-white p-8 text-center shadow-sm">
                <Loader2 className="h-9 w-9 animate-spin text-[#1454E8]" />
                <p className="mt-3 font-heading text-sm font-bold text-[#102A66]">
                  Loading document securely...
                </p>
                <p className="mt-1 text-xs text-[#4A608A]">
                  {loadProgress !== null ? `${loadProgress}% downloaded` : 'Verifying access and file format'}
                </p>
              </div>
            ) : docError ? (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl bg-white p-8 text-center shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <p className="mt-3 font-heading text-base font-bold text-[#102A66]">
                  {docError.status === 401
                    ? 'Sign in required'
                    : docError.status === 403
                      ? 'Access denied'
                      : docError.status === 404
                        ? 'Document not found'
                        : 'Could not load document'}
                </p>
                <p className="mt-1.5 max-w-sm text-sm text-[#4A608A]">{docError.message}</p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {docError.status === 401 ? (
                    <Link
                      to="/login"
                      onClick={onClose}
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-[#1454E8] px-5 text-xs font-bold text-white hover:bg-[#0E3EB5]"
                    >
                      Sign In Again
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1454E8] px-5 text-xs font-bold text-white hover:bg-[#0E3EB5] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] hover:bg-[#F3F7FF] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : fetchedDoc && objectUrl ? (
              fetchedDoc.isPdf ? (
                <div className="flex h-full flex-col gap-2">
                  <div className="mx-auto h-full min-h-[420px] w-full flex-1 overflow-auto rounded-xl bg-white shadow-sm sm:rounded-2xl">
                    <iframe
                      key={`${objectUrl}-${page}`}
                      src={pdfViewerSrc}
                      title={title}
                      className="h-full min-h-[420px] w-full border-0 sm:min-h-[600px]"
                      style={zoom !== 100 ? { width: `${zoom}%`, minWidth: '100%' } : undefined}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#4A608A]">
                    <span className="truncate">
                      {fetchedDoc.fileName} · {formatSize(fetchedDoc.sizeBytes)}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleOpenInTab}
                        className="inline-flex items-center gap-1 font-semibold text-[#1454E8] hover:underline cursor-pointer"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open externally</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : fetchedDoc.isImage ? (
                <div className="flex min-h-full items-start justify-center rounded-2xl bg-white p-4 shadow-sm">
                  <img
                    src={objectUrl}
                    alt={fetchedDoc.fileName}
                    className="rounded-xl object-contain transition-all"
                    style={{ width: `${zoom}%`, maxWidth: zoom <= 100 ? '100%' : 'none' }}
                  />
                </div>
              ) : fetchedDoc.isText && textPreview !== null ? (
                <article
                  className="mx-auto max-w-3xl rounded-xl bg-white p-4 shadow-sm sm:rounded-2xl sm:p-10"
                  style={{ fontSize: `${Math.max(12, Math.round(15 * (zoom / 100)))}px` }}
                >
                  <div className="break-words whitespace-pre-wrap leading-relaxed text-[#102A66]">
                    {textPreview}
                  </div>
                </article>
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl bg-white p-8 text-center shadow-sm">
                  <FileText className="h-12 w-12 text-[#1454E8]/70" />
                  <p className="mt-3 font-heading text-base font-bold text-[#102A66]">
                    {fetchedDoc.fileName}
                  </p>
                  <p className="mt-1 text-sm text-[#4A608A]">
                    Inline preview is not available for this file format ({formatSize(fetchedDoc.sizeBytes)}). Download it to read on your device.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={downloading}
                    className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#1454E8] px-5 text-xs font-bold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-65"
                  >
                    {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    <span>Download File</span>
                  </button>
                </div>
              )
            ) : null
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
