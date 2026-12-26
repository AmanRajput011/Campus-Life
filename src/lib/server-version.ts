import fs from 'node:fs';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { appReleases, profiles } from '../db/schema.ts';
import {
  isNewerVersion,
  type AdminVersionStatusResponse,
  type AppReleaseRecord,
  type AppVersionPayload,
  type ReleaseStatus,
} from './version.ts';

const ROOT_VERSION_FILE = path.resolve(process.cwd(), 'version.json');
const DIST_VERSION_FILE = path.resolve(process.cwd(), 'dist', 'version.json');

export interface RawVersionManifest {
  version: string;
  buildId: string;
  deployedAt: string;
  channel: string;
  releaseNotes: string;
  changes: string[];
}

function normalizeStatus(value: string | null | undefined): ReleaseStatus {
  if (value === 'failed' || value === 'rolled_back') return value;
  return 'deployed';
}

function normalizeChanges(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => String(entry ?? '').trim())
    .filter(Boolean)
    .slice(0, 30);
}

/**
 * Always reads version.json directly from disk so runtime bumps are detected
 * immediately without stale process-memory caching.
 */
export function readDeployedVersionManifest(): RawVersionManifest {
  const isProd = process.env['NODE_ENV'] === 'production';
  const candidatePaths = isProd
    ? [DIST_VERSION_FILE, ROOT_VERSION_FILE]
    : [ROOT_VERSION_FILE, DIST_VERSION_FILE];

  for (const filePath of candidatePaths) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<RawVersionManifest>;
      return {
        version: String(parsed.version || '1.0.0').trim(),
        buildId: String(parsed.buildId || 'dev').trim(),
        deployedAt: String(parsed.deployedAt || new Date().toISOString()),
        channel: String(parsed.channel || 'production').trim(),
        releaseNotes: String(parsed.releaseNotes || '').trim(),
        changes: normalizeChanges(parsed.changes),
      };
    } catch {
      // Fall through to next candidate or safe default
    }
  }

  return {
    version: '1.0.0',
    buildId: 'dev',
    deployedAt: new Date().toISOString(),
    channel: 'production',
    releaseNotes: '',
    changes: [],
  };
}

export function getSwCacheVersion(manifest = readDeployedVersionManifest()): string {
  return `campus-life-app-v${manifest.version}-${manifest.buildId}`;
}

/**
 * Idempotently records the currently running deployed version in PostgreSQL
 * so release history is populated automatically on every deployment boot.
 * Never overwrites Admin-edited release notes or status for an existing version.
 */
export async function syncCurrentReleaseRecord(): Promise<void> {
  try {
    const manifest = readDeployedVersionManifest();
    const deployedAtDate = new Date(manifest.deployedAt);
    const safeDeployedAt = Number.isNaN(deployedAtDate.getTime()) ? new Date() : deployedAtDate;

    const [existing] = await db
      .select({ id: appReleases.id, buildId: appReleases.buildId })
      .from(appReleases)
      .where(eq(appReleases.version, manifest.version))
      .limit(1);

    if (!existing) {
      await db.insert(appReleases).values({
        version: manifest.version,
        buildId: manifest.buildId,
        status: 'deployed',
        releaseNotes: manifest.releaseNotes,
        changes: manifest.changes,
        deployedAt: safeDeployedAt,
      });
    } else if (existing.buildId !== manifest.buildId) {
      await db
        .update(appReleases)
        .set({
          buildId: manifest.buildId,
          deployedAt: safeDeployedAt,
        })
        .where(eq(appReleases.id, existing.id));
    }
  } catch (err) {
    console.warn('Could not sync current release record:', err instanceof Error ? err.message : err);
  }
}

export async function getPublicVersionPayload(): Promise<AppVersionPayload> {
  const manifest = readDeployedVersionManifest();
  let status: ReleaseStatus = 'deployed';
  let releaseNotes = manifest.releaseNotes;
  let changes = manifest.changes;
  let deployedAt = manifest.deployedAt;

  try {
    const [row] = await db
      .select({
        status: appReleases.status,
        releaseNotes: appReleases.releaseNotes,
        changes: appReleases.changes,
        deployedAt: appReleases.deployedAt,
      })
      .from(appReleases)
      .where(eq(appReleases.version, manifest.version))
      .limit(1);

    if (row) {
      status = normalizeStatus(row.status);
      if (row.releaseNotes && row.releaseNotes.trim().length > 0) {
        releaseNotes = row.releaseNotes;
      }
      if (Array.isArray(row.changes) && row.changes.length > 0) {
        changes = normalizeChanges(row.changes);
      }
      if (row.deployedAt) {
        deployedAt = new Date(row.deployedAt).toISOString();
      }
    }
  } catch {
    // Serve manifest metadata even if DB is temporarily unreachable
  }

  return {
    version: manifest.version,
    buildId: manifest.buildId,
    deployedAt,
    channel: manifest.channel,
    status,
    releaseNotes,
    changes,
  };
}

export async function getAdminVersionStatus(): Promise<AdminVersionStatusResponse> {
  const manifest = readDeployedVersionManifest();
  const rows = await db
    .select({
      id: appReleases.id,
      version: appReleases.version,
      buildId: appReleases.buildId,
      status: appReleases.status,
      releaseNotes: appReleases.releaseNotes,
      changes: appReleases.changes,
      deployedAt: appReleases.deployedAt,
      createdAt: appReleases.createdAt,
      deployedByName: profiles.fullName,
    })
    .from(appReleases)
    .leftJoin(profiles, eq(appReleases.deployedById, profiles.id))
    .orderBy(desc(appReleases.deployedAt), desc(appReleases.id))
    .limit(50);

  const releases: AppReleaseRecord[] = rows.map((r) => ({
    id: r.id,
    version: r.version,
    buildId: r.buildId,
    status: normalizeStatus(r.status),
    releaseNotes: r.releaseNotes || '',
    changes: normalizeChanges(r.changes),
    deployedAt: new Date(r.deployedAt).toISOString(),
    createdAt: new Date(r.createdAt).toISOString(),
    deployedByName: r.deployedByName || null,
  }));

  const currentRecord = releases.find((r) => r.version === manifest.version);
  const lastSuccessful = releases.find((r) => r.status === 'deployed') || null;
  const highestRelease = releases.reduce<AppReleaseRecord | null>((best, curr) => {
    if (!best) return curr;
    return isNewerVersion(curr.version, best.version) ? curr : best;
  }, null);

  const latestVersion = highestRelease && isNewerVersion(highestRelease.version, manifest.version)
    ? highestRelease.version
    : manifest.version;
  const latestBuildId =
    latestVersion === manifest.version
      ? manifest.buildId
      : highestRelease?.buildId || manifest.buildId;

  return {
    currentVersion: manifest.version,
    currentBuildId: manifest.buildId,
    latestVersion,
    latestBuildId,
    channel: manifest.channel,
    deploymentStatus: currentRecord?.status || 'deployed',
    lastSuccessfulUpdate: lastSuccessful?.deployedAt || manifest.deployedAt,
    activeReleaseNotes: currentRecord?.releaseNotes || manifest.releaseNotes,
    activeChanges:
      currentRecord && currentRecord.changes.length > 0
        ? currentRecord.changes
        : manifest.changes,
    updateAvailable: isNewerVersion(latestVersion, manifest.version),
    checkedAt: new Date().toISOString(),
    releases,
  };
}
