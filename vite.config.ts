import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

interface VersionManifest {
  version: string;
  buildId: string;
  deployedAt: string;
  channel?: string;
  releaseNotes?: string;
  changes?: string[];
}

function loadVersionManifest(): VersionManifest {
  const versionPath = path.resolve(__dirname, 'version.json');
  try {
    const raw = JSON.parse(fs.readFileSync(versionPath, 'utf8')) as Partial<VersionManifest>;
    return {
      version: String(raw.version || '1.0.0'),
      buildId: String(raw.buildId || 'dev'),
      deployedAt: String(raw.deployedAt || new Date().toISOString()),
      channel: String(raw.channel || 'production'),
      releaseNotes: String(raw.releaseNotes || ''),
      changes: Array.isArray(raw.changes) ? raw.changes.map(String) : [],
    };
  } catch {
    return {
      version: '1.0.0',
      buildId: 'dev',
      deployedAt: new Date().toISOString(),
      channel: 'production',
      releaseNotes: '',
      changes: [],
    };
  }
}

export default defineConfig(({command}) => {
  const manifest = loadVersionManifest();
  const isBuild = command === 'build';
  const autoBuildStamp = new Date()
    .toISOString()
    .replace(/[-:TZ.]/g, '')
    .slice(0, 14);
  const effectiveBuildId = isBuild
    ? process.env.BUILD_ID?.trim() || `${manifest.buildId}-${autoBuildStamp}`
    : manifest.buildId;
  const effectiveDeployedAt = isBuild
    ? new Date().toISOString()
    : manifest.deployedAt;

  return {
    define: {
      __APP_VERSION__: JSON.stringify(manifest.version),
      __APP_BUILD_ID__: JSON.stringify(effectiveBuildId),
      __APP_DEPLOYED_AT__: JSON.stringify(effectiveDeployedAt),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Stamps dist/version.json and dist/sw.js with the active release version & buildId on every build
      {
        name: 'stamp-app-version',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const latestManifest: VersionManifest = {
            ...loadVersionManifest(),
            buildId: effectiveBuildId,
            deployedAt: effectiveDeployedAt,
          };
          const cacheStamp = `campus-life-app-v${latestManifest.version}-${latestManifest.buildId}`;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          fs.writeFileSync(
            path.join(distDir, 'version.json'),
            `${JSON.stringify(latestManifest, null, 2)}\n`,
            'utf8',
          );
          const distSwPath = path.join(distDir, 'sw.js');
          if (fs.existsSync(distSwPath)) {
            const stampedSw = fs
              .readFileSync(distSwPath, 'utf8')
              .replaceAll('__SW_CACHE_VERSION__', cacheStamp)
              .replaceAll('__SW_APP_VERSION__', latestManifest.version)
              .replaceAll('__SW_BUILD_ID__', latestManifest.buildId);
            fs.writeFileSync(distSwPath, stampedSw, 'utf8');
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
