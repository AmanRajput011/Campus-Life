import { auth } from './firebase.ts';

let inMemorySessionToken: string | null = null;
let activeMutationsCount = 0;
const mutationListeners = new Set<(count: number) => void>();

function notifyMutationListeners() {
  for (const listener of mutationListeners) {
    listener(activeMutationsCount);
  }
}

export function getActiveMutationsCount(): number {
  return activeMutationsCount;
}

export function subscribeActiveMutations(listener: (count: number) => void): () => void {
  mutationListeners.add(listener);
  return () => {
    mutationListeners.delete(listener);
  };
}

export function setInMemorySessionToken(token: string | null) {
  inMemorySessionToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD';
  if (isMutation) {
    activeMutationsCount += 1;
    notifyMutationListeners();
  }

  try {
    const headers = new Headers(options.headers);

    if (inMemorySessionToken) {
      headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
    } else {
      try {
        await auth.authStateReady();
        if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          headers.set('Authorization', `Bearer ${idToken}`);
        }
      } catch {
        // fall back to cookie session if available
      }
    }

    if (
      options.body &&
      typeof options.body === 'string' &&
      !headers.has('Content-Type')
    ) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(path, {
      cache: options.cache ?? 'no-store',
      ...options,
      headers,
      credentials: 'include',
    });

    let data: unknown = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    }

    if (!response.ok) {
      const msg =
        data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
          ? (data as { error: string }).error
          : `Request failed (${response.status})`;
      throw new ApiError(msg, response.status);
    }

    return data as T;
  } finally {
    if (isMutation) {
      activeMutationsCount = Math.max(0, activeMutationsCount - 1);
      notifyMutationListeners();
    }
  }
}

export async function apiUploadFiles(files: File[]) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return apiRequest<{
    files: { fileUrl: string; fileName: string; fileSizeBytes: number; mimeType: string }[];
  }>('/api/admin/upload', {
    method: 'POST',
    body: formData,
  });
}
