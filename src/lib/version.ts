export type ReleaseStatus = 'deployed' | 'failed' | 'rolled_back';

export interface AppVersionPayload {
  version: string;
  buildId: string;
  deployedAt: string;
  channel?: string;
  status: ReleaseStatus;
  releaseNotes: string;
  changes: string[];
}

export interface AppReleaseRecord {
  id: number;
  version: string;
  buildId: string;
  status: ReleaseStatus;
  releaseNotes: string;
  changes: string[];
  deployedAt: string;
  createdAt: string;
  deployedByName: string | null;
}

export interface AdminVersionStatusResponse {
  currentVersion: string;
  currentBuildId: string;
  latestVersion: string;
  latestBuildId: string;
  channel: string;
  deploymentStatus: ReleaseStatus;
  lastSuccessfulUpdate: string | null;
  activeReleaseNotes: string;
  activeChanges: string[];
  updateAvailable: boolean;
  checkedAt: string;
  releases: AppReleaseRecord[];
}

export const CLIENT_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const CLIENT_APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

export const CLIENT_APP_DEPLOYED_AT: string =
  typeof __APP_DEPLOYED_AT__ !== 'undefined' ? __APP_DEPLOYED_AT__ : '';

export const RELOAD_GUARD_VERSION_KEY = 'campus_life_reloaded_version';
export const RELOAD_GUARD_TIME_KEY = 'campus_life_last_reload_at';
export const RELOAD_COOLDOWN_MS = 30_000;

const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

export function isValidSemver(value: string): boolean {
  return SEMVER_REGEX.test(value.trim());
}

export function parseSemver(value: string): [number, number, number] | null {
  const match = value.trim().match(SEMVER_REGEX);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return a.localeCompare(b);
  if (pa[0] !== pb[0]) return pa[0] - pb[0];
  if (pa[1] !== pb[1]) return pa[1] - pb[1];
  return pa[2] - pb[2];
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}

export function getVersionSignature(version: string, buildId: string): string {
  return `${version.trim()}+${buildId.trim()}`;
}

export function isUpdateAvailable(
  remote: { version: string; buildId: string },
  localVersion = CLIENT_APP_VERSION,
  localBuildId = CLIENT_APP_BUILD_ID,
): boolean {
  if (!remote.version) return false;
  if (isNewerVersion(remote.version, localVersion)) return true;
  if (remote.version === localVersion && remote.buildId && remote.buildId !== localBuildId) {
    return true;
  }
  return false;
}

export function canPerformAutoReload(
  targetSignature: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.sessionStorage : null,
  nowMs = Date.now(),
): boolean {
  if (!storage || !targetSignature) return false;
  try {
    const lastSig = storage.getItem(RELOAD_GUARD_VERSION_KEY);
    if (lastSig === targetSignature) return false;

    const lastTimeRaw = storage.getItem(RELOAD_GUARD_TIME_KEY);
    if (lastTimeRaw) {
      const lastTime = Number(lastTimeRaw);
      if (Number.isFinite(lastTime) && nowMs - lastTime < RELOAD_COOLDOWN_MS) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function recordAutoReloadAttempt(
  targetSignature: string,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.sessionStorage : null,
  nowMs = Date.now(),
): void {
  if (!storage || !targetSignature) return;
  try {
    storage.setItem(RELOAD_GUARD_VERSION_KEY, targetSignature);
    storage.setItem(RELOAD_GUARD_TIME_KEY, String(nowMs));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function clearAutoReloadGuardIfMatched(
  currentSignature: string,
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null =
    typeof window !== 'undefined' ? window.sessionStorage : null,
): void {
  if (!storage || !currentSignature) return;
  try {
    const lastSig = storage.getItem(RELOAD_GUARD_VERSION_KEY);
    if (lastSig === currentSignature) {
      storage.removeItem(RELOAD_GUARD_VERSION_KEY);
      storage.removeItem(RELOAD_GUARD_TIME_KEY);
    }
  } catch {
    // Ignore storage errors safely
  }
}
