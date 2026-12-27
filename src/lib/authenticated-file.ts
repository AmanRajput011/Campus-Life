import { buildAuthHeaders } from './api.ts';

export class AuthenticatedFileError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthenticatedFileError';
    this.status = status;
  }
}

export interface FetchedDocumentResult {
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  isPdf: boolean;
  isImage: boolean;
  isText: boolean;
}

export interface FetchAuthenticatedFileOptions {
  expectedFileName?: string | null;
  fallbackTitle?: string | null;
  download?: boolean;
  onProgress?: (percent: number | null) => void;
  signal?: AbortSignal;
}

const activeDownloadKeys = new Set<string>();

export function isSafeDocumentUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('/api/files/') || url.startsWith('https://') || url.startsWith('http://');
}

function isProtectedAppFileUrl(url: string): boolean {
  if (url.startsWith('/api/files/')) return true;
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/files/');
  } catch {
    return false;
  }
}

function sanitizeFileName(raw: string): string {
  return raw
    .replace(/[\r\n\t/\\:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx).toLowerCase();
}

function inferExtensionFromMime(mime: string): string {
  const m = mime.toLowerCase().split(';')[0].trim();
  if (m === 'application/pdf') return '.pdf';
  if (m === 'image/png') return '.png';
  if (m === 'image/jpeg') return '.jpg';
  if (m === 'image/webp') return '.webp';
  if (m === 'image/gif') return '.gif';
  if (m === 'text/plain') return '.txt';
  if (m === 'application/msword') return '.doc';
  if (m === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return '.docx';
  if (m === 'application/vnd.ms-powerpoint') return '.ppt';
  if (m === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') return '.pptx';
  if (m === 'application/vnd.ms-excel') return '.xls';
  if (m === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return '.xlsx';
  if (m === 'application/zip') return '.zip';
  return '';
}

function parseFileNameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return sanitizeFileName(decodeURIComponent(utf8Match[1].trim()));
    } catch {
      // fall back to plain filename
    }
  }
  const plainMatch = disposition.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;]+)/i);
  const raw = plainMatch?.[1] || plainMatch?.[2];
  return raw ? sanitizeFileName(raw) : null;
}

function resolveFinalFileName(
  response: Response,
  fileUrl: string,
  expectedFileName?: string | null,
  fallbackTitle?: string | null,
  mimeType = '',
): string {
  const headerName = parseFileNameFromDisposition(response.headers.get('content-disposition'));
  const cleanExpected = expectedFileName ? sanitizeFileName(expectedFileName) : '';
  const cleanTitle = fallbackTitle ? sanitizeFileName(fallbackTitle) : '';

  let urlBase = '';
  try {
    const pathname = new URL(fileUrl, window.location.origin).pathname;
    urlBase = sanitizeFileName(decodeURIComponent(pathname.split('/').pop() || ''));
  } catch {
    // ignore
  }

  let baseName = cleanExpected || headerName || cleanTitle || urlBase || 'document';
  const inferredExt = inferExtensionFromMime(mimeType);
  if (!getExtension(baseName)) {
    const expectedExt = getExtension(cleanExpected) || getExtension(headerName || '') || getExtension(urlBase);
    baseName = `${baseName}${expectedExt || inferredExt || '.pdf'}`;
  }
  return baseName;
}

function mapHttpErrorMessage(status: number, serverMessage?: string): string {
  if (status === 401) {
    return 'Your session expired. Please sign in again to access this document.';
  }
  if (status === 403) {
    return serverMessage || 'You do not have permission to access this document.';
  }
  if (status === 404) {
    return serverMessage || 'This document could not be found.';
  }
  if (status >= 500) {
    return serverMessage || 'The server encountered an error while loading this document. Please try again.';
  }
  return serverMessage || `Unable to load document (HTTP ${status}).`;
}

async function hasPdfMagicBytes(blob: Blob): Promise<boolean> {
  if (blob.size < 5) return false;
  try {
    const slice = await blob.slice(0, 5).arrayBuffer();
    const bytes = new Uint8Array(slice);
    return (
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d    // -
    );
  } catch {
    return false;
  }
}

export async function fetchAuthenticatedFile(
  fileUrl: string,
  options: FetchAuthenticatedFileOptions = {},
): Promise<FetchedDocumentResult> {
  if (!isSafeDocumentUrl(fileUrl)) {
    throw new AuthenticatedFileError('Invalid or unsupported document URL.', 400);
  }

  const protectedInternal = isProtectedAppFileUrl(fileUrl);
  const requestUrl = (() => {
    if (!protectedInternal || !options.download) return fileUrl;
    const sep = fileUrl.includes('?') ? '&' : '?';
    return `${fileUrl}${sep}download=1`;
  })();

  let headers: Headers;
  if (protectedInternal) {
    // Only send Campus Life auth headers to our own protected /api/files/ endpoint (never to external domains)
    headers = await buildAuthHeaders();
  } else {
    headers = new Headers();
  }

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method: 'GET',
      headers,
      credentials: protectedInternal ? 'include' : 'omit',
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new AuthenticatedFileError(
      'Network error while loading this document. Check your connection and retry.',
      0,
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const baseMime = contentType.split(';')[0].trim();

  if (!response.ok) {
    let serverError: string | undefined;
    if (baseMime === 'application/json') {
      try {
        const data = (await response.json()) as { error?: unknown };
        if (typeof data?.error === 'string' && data.error.trim()) {
          serverError = data.error.trim();
        }
      } catch {
        // ignore JSON parse failure
      }
    }
    throw new AuthenticatedFileError(
      mapHttpErrorMessage(response.status, serverError),
      response.status,
    );
  }

  // Strictly reject unexpected JSON or HTML error responses masquerading as HTTP 200 documents
  if (baseMime === 'application/json') {
    let serverError: string | undefined;
    try {
      const data = (await response.json()) as { error?: unknown };
      if (typeof data?.error === 'string' && data.error.trim()) {
        serverError = data.error.trim();
      }
    } catch {
      // ignore
    }
    throw new AuthenticatedFileError(
      serverError || 'The server returned an unexpected response instead of the document.',
      401,
    );
  }

  if (baseMime === 'text/html') {
    throw new AuthenticatedFileError(
      'Unable to load the document file. Please sign in again or contact your administrator.',
      500,
    );
  }

  // Stream with real progress reporting when Content-Length is available
  const totalHeader = Number(response.headers.get('content-length') || 0);
  const totalBytes = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;
  let blob: Blob;

  if (response.body && options.onProgress) {
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (totalBytes > 0) {
            options.onProgress(Math.min(100, Math.round((received / totalBytes) * 100)));
          } else {
            options.onProgress(null);
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      throw new AuthenticatedFileError(
        'Connection interrupted while downloading this document. Please retry.',
        0,
      );
    }
    blob = new Blob(chunks, { type: baseMime || 'application/octet-stream' });
  } else {
    blob = await response.blob();
  }

  if (blob.size === 0) {
    throw new AuthenticatedFileError('The requested document file is empty.', 404);
  }

  const fileName = resolveFinalFileName(
    response,
    fileUrl,
    options.expectedFileName,
    options.fallbackTitle,
    baseMime,
  );
  const ext = getExtension(fileName);
  const looksLikePdf = baseMime === 'application/pdf' || ext === '.pdf';

  let isPdf = false;
  if (looksLikePdf) {
    const validMagic = await hasPdfMagicBytes(blob);
    if (!validMagic) {
      throw new AuthenticatedFileError(
        'The downloaded file is not a valid PDF document.',
        500,
      );
    }
    isPdf = true;
  }

  const finalMime = isPdf ? 'application/pdf' : baseMime || blob.type || 'application/octet-stream';
  const typedBlob = blob.type === finalMime ? blob : new Blob([blob], { type: finalMime });

  const isImage = finalMime.startsWith('image/');
  const isText = finalMime === 'text/plain';

  options.onProgress?.(100);
  return {
    blob: typedBlob,
    mimeType: finalMime,
    fileName,
    sizeBytes: typedBlob.size,
    isPdf,
    isImage,
    isText,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = sanitizeFileName(fileName) || 'document.pdf';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Defer revocation so Android/iOS browsers finish reading the blob before cleanup
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 15_000);
}

export async function downloadAuthenticatedFile(params: {
  dedupeKey?: string;
  fileUrl: string;
  fileName?: string | null;
  title?: string | null;
  onProgress?: (percent: number | null) => void;
  signal?: AbortSignal;
}): Promise<{ fileName: string; skippedDuplicate: boolean }> {
  const key = params.dedupeKey || params.fileUrl;
  if (activeDownloadKeys.has(key)) {
    return { fileName: params.fileName || params.title || 'document.pdf', skippedDuplicate: true };
  }
  activeDownloadKeys.add(key);
  try {
    const result = await fetchAuthenticatedFile(params.fileUrl, {
      expectedFileName: params.fileName,
      fallbackTitle: params.title,
      download: true,
      onProgress: params.onProgress,
      signal: params.signal,
    });
    triggerBlobDownload(result.blob, result.fileName);
    return { fileName: result.fileName, skippedDuplicate: false };
  } finally {
    activeDownloadKeys.delete(key);
  }
}
