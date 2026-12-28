import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const versionPath = path.join(rootDir, 'version.json');
const pkgPath = path.join(rootDir, 'package.json');

const args = process.argv.slice(2);
const bumpType = args.find((a) => ['patch', 'minor', 'major', 'stamp'].includes(a)) || 'patch';
const notesArg = args.find((a) => a.startsWith('--notes='));
const changesArg = args.find((a) => a.startsWith('--changes='));

const current = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

function bumpSemver(version, type) {
  const parts = String(version || '1.0.0').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [major = 1, minor = 0, patch = 0] = parts;
  if (type === 'major') return `${major + 1}.0.0`;
  if (type === 'minor') return `${major}.${minor + 1}.0`;
  if (type === 'patch') return `${major}.${minor}.${patch + 1}`;
  return `${major}.${minor}.${patch}`;
}

function makeBuildId() {
  const now = new Date();
  const pad = (v) => String(v).padStart(2, '0');
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return stamp;
}

const nextVersion = bumpSemver(current.version, bumpType);
const nextBuildId = makeBuildId();
const nextDeployedAt = new Date().toISOString();

const nextChanges = changesArg
  ? changesArg
      .slice('--changes='.length)
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
  : Array.isArray(current.changes)
    ? current.changes
    : [];

const nextManifest = {
  version: nextVersion,
  buildId: nextBuildId,
  deployedAt: nextDeployedAt,
  channel: current.channel || 'production',
  releaseNotes: notesArg ? notesArg.slice('--notes='.length).trim() : current.releaseNotes || '',
  changes: nextChanges,
};

fs.writeFileSync(versionPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');

if (pkg.version !== nextVersion) {
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

console.log(`Updated Campus Life version to ${nextVersion} (build ${nextBuildId})`);
