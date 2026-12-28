import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import authRoutes, { cleanupExpiredAuthRecords } from './src/routes/auth.ts';
import academicRoutes from './src/routes/academic.ts';
import notificationsRoutes from './src/routes/notifications.ts';
import adminRoutes, { UPLOADS_DIR } from './src/routes/admin.ts';
import { eq, inArray, sql } from 'drizzle-orm';
import { db, warmupDbConnection } from './src/db/index.ts';
import {
  academicYears,
  previousYearPapers,
  semesters,
  storedFiles,
  studyMaterials,
  subjects,
} from './src/db/schema.ts';
import {
  ADMIN_ROLES,
  getActiveAccessRole,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { securityHeaders } from './src/middleware/security.ts';
import { isSessionSecretConfigured } from './src/lib/auth-security.ts';
import {
  getPublicVersionPayload,
  getSwCacheVersion,
  readDeployedVersionManifest,
  syncCurrentReleaseRecord,
} from './src/lib/server-version.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Operational health check endpoint (verifies database connectivity without exposing secrets)
  app.get('/api/health', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      await db.execute(sql`SELECT 1`);
      res.status(200).json({
        status: 'ok',
        database: 'connected',
        uptimeSeconds: Math.floor(process.uptime()),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        database: 'unavailable',
      });
    }
  });

  // Public read-only version endpoint (never cached, zero sensitive data)
  app.get('/api/version', async (_req, res) => {
    try {
      const payload = await getPublicVersionPayload();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Surrogate-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to determine application version.' });
    }
  });

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api', notificationsRoutes);
  app.use('/api', academicRoutes);
  app.use('/api/admin', adminRoutes);

  // Explicit PWA headers for manifest.webmanifest, version.json, and sw.js in both dev and production
  const pwaAssetDir = isProduction
    ? path.resolve(process.cwd(), 'dist')
    : path.resolve(process.cwd(), 'public');

  app.get('/version.json', async (_req, res) => {
    try {
      const payload = await getPublicVersionPayload();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Surrogate-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.send(JSON.stringify(payload, null, 2));
    } catch {
      res.status(500).json({ error: 'Version manifest unavailable.' });
    }
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    const manifestPath = path.join(pwaAssetDir, 'manifest.webmanifest');
    if (!fs.existsSync(manifestPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(manifestPath);
  });

  app.get('/google31a65208eaf0efb3.html', (_req, res) => {
    const verificationPath = path.join(pwaAssetDir, 'google31a65208eaf0efb3.html');
    if (!fs.existsSync(verificationPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.sendFile(verificationPath, { etag: false });
  });

  app.get('/sitemap.xml', (_req, res) => {
    const sitemapPath = path.join(pwaAssetDir, 'sitemap.xml');
    if (!fs.existsSync(sitemapPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(sitemapPath);
  });

  app.get('/robots.txt', (_req, res) => {
    const robotsPath = path.join(pwaAssetDir, 'robots.txt');
    if (!fs.existsSync(robotsPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(robotsPath);
  });

  app.get('/sw.js', (_req, res) => {
    const swPath = path.join(pwaAssetDir, 'sw.js');
    if (!fs.existsSync(swPath)) {
      res.status(404).end();
      return;
    }
    const manifest = readDeployedVersionManifest();
    const cacheStamp = getSwCacheVersion(manifest);
    const swSource = fs
      .readFileSync(swPath, 'utf8')
      .replaceAll('__SW_CACHE_VERSION__', cacheStamp)
      .replaceAll('__SW_APP_VERSION__', manifest.version)
      .replaceAll('__SW_BUILD_ID__', manifest.buildId);

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.send(swSource);
  });

  // Safe confined & authorized file serving for uploaded study materials, syllabi, and PYQs
  app.get('/api/files/:filename', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawName = String(req.params['filename'] ?? '');
      if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }
      const resolvedPath = path.resolve(UPLOADS_DIR, rawName);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const existsOnDisk = fs.existsSync(resolvedPath);
      let dbFileRow: { mimeType: string; dataBase64: string } | undefined;
      if (!existsOnDisk) {
        const rows = await db
          .select({ mimeType: storedFiles.mimeType, dataBase64: storedFiles.dataBase64 })
          .from(storedFiles)
          .where(eq(storedFiles.filename, rawName))
          .limit(1);
        dbFileRow = rows[0];
        if (!dbFileRow) {
          res.status(404).json({ error: 'File not found.' });
          return;
        }
      }

      const fileUrl = `/api/files/${rawName}`;
      const [matRows, pyqRows] = await Promise.all([
        db
          .select({
            publicationStatus: studyMaterials.publicationStatus,
            materialType: studyMaterials.materialType,
            universityId: studyMaterials.universityId,
            courseId: studyMaterials.courseId,
            branchId: studyMaterials.branchId,
            academicYearId: studyMaterials.academicYearId,
            semesterId: studyMaterials.semesterId,
            subjectId: studyMaterials.subjectId,
            firstYearGroup: studyMaterials.firstYearGroup,
            fileName: studyMaterials.fileName,
            mimeType: studyMaterials.mimeType,
          })
          .from(studyMaterials)
          .where(eq(studyMaterials.fileUrl, fileUrl))
          .limit(5),
        db
          .select({
            publicationStatus: previousYearPapers.publicationStatus,
            universityId: previousYearPapers.universityId,
            courseId: previousYearPapers.courseId,
            branchId: previousYearPapers.branchId,
            semesterId: previousYearPapers.semesterId,
            subjectId: previousYearPapers.subjectId,
            firstYearGroup: previousYearPapers.firstYearGroup,
            fileName: previousYearPapers.fileName,
          })
          .from(previousYearPapers)
          .where(eq(previousYearPapers.fileUrl, fileUrl))
          .limit(5),
      ]);

      const profile = req.profile!;
      const isAdmin = ADMIN_ROLES.includes(getActiveAccessRole(profile));
      let matchedMeta: { fileName: string | null; mimeType?: string | null } | undefined =
        matRows[0] || pyqRows[0];

      if (!isAdmin) {
        const subjectIds = Array.from(
          new Set(
            [...matRows, ...pyqRows]
              .map((r) => r.subjectId)
              .filter((v): v is number => typeof v === 'number' && v > 0),
          ),
        );
        const semIdsToCheck = Array.from(
          new Set(
            [
              ...matRows.map((r) => r.semesterId),
              ...pyqRows.map((r) => r.semesterId),
              profile.semesterId,
            ].filter((v): v is number => typeof v === 'number' && v > 0),
          ),
        );
        const yearIdsToCheck = Array.from(
          new Set(
            [...matRows.map((r) => r.academicYearId), profile.academicYearId].filter(
              (v): v is number => typeof v === 'number' && v > 0,
            ),
          ),
        );

        const [subjRows, semRows] = await Promise.all([
          subjectIds.length
            ? db
                .select({
                  id: subjects.id,
                  semesterId: subjects.semesterId,
                  firstYearGroup: subjects.firstYearGroup,
                })
                .from(subjects)
                .where(inArray(subjects.id, subjectIds))
            : Promise.resolve([]),
          semIdsToCheck.length
            ? db
                .select({
                  id: semesters.id,
                  academicYearId: semesters.academicYearId,
                })
                .from(semesters)
                .where(inArray(semesters.id, semIdsToCheck))
            : Promise.resolve([]),
        ]);

        const allYearIds = Array.from(
          new Set([
            ...yearIdsToCheck,
            ...semRows.map((s) => s.academicYearId),
          ]),
        );
        const yearRows = allYearIds.length
          ? await db
              .select({ id: academicYears.id, yearNumber: academicYears.yearNumber })
              .from(academicYears)
              .where(inArray(academicYears.id, allYearIds))
          : [];

        const yearNumberMap = new Map(yearRows.map((y) => [y.id, y.yearNumber]));
        const semYearMap = new Map(semRows.map((s) => [s.id, s.academicYearId]));
        const subjMap = new Map(subjRows.map((s) => [s.id, s]));

        const studentYearId =
          profile.academicYearId ||
          (profile.semesterId ? semYearMap.get(profile.semesterId) ?? null : null);
        const isStudentFirstYear = Boolean(
          studentYearId && yearNumberMap.get(studentYearId) === 1,
        );
        const studentGroup =
          isStudentFirstYear &&
          (profile.firstYearGroup === 'group_a' || profile.firstYearGroup === 'group_b')
            ? profile.firstYearGroup
            : null;

        const isGroupAllowed = (rec: {
          academicYearId?: number | null;
          semesterId?: number | null;
          subjectId?: number | null;
          firstYearGroup?: string | null;
        }): boolean => {
          const subj = rec.subjectId ? subjMap.get(rec.subjectId) : undefined;
          const recYearId =
            rec.academicYearId ??
            (rec.semesterId ? semYearMap.get(rec.semesterId) ?? null : null) ??
            (subj ? semYearMap.get(subj.semesterId) ?? null : null);
          const isRecordFirstYear = Boolean(recYearId && yearNumberMap.get(recYearId) === 1);
          if (!isRecordFirstYear) return true;

          if (!isStudentFirstYear || !studentGroup) return false;
          if (rec.firstYearGroup !== studentGroup) return false;
          if (subj && subj.firstYearGroup !== studentGroup) return false;
          return true;
        };

        const allowedMat = matRows.find((m) => {
          if (m.publicationStatus !== 'published') return false;
          if (!isGroupAllowed(m)) return false;
          if (m.materialType === 'syllabus') {
            if (m.universityId && profile.universityId && m.universityId !== profile.universityId) return false;
            if (m.courseId && profile.courseId && m.courseId !== profile.courseId) return false;
            return true;
          }
          if (!profile.universityId || m.universityId !== profile.universityId) return false;
          if (profile.courseId && m.courseId !== profile.courseId) return false;
          if (m.branchId && profile.branchId && m.branchId !== profile.branchId) return false;
          return true;
        });

        const allowedPyq = pyqRows.find((p) => {
          if (p.publicationStatus !== 'published') return false;
          if (!isGroupAllowed(p)) return false;
          if (!profile.universityId || p.universityId !== profile.universityId) return false;
          if (profile.courseId && p.courseId !== profile.courseId) return false;
          if (p.branchId && profile.branchId && p.branchId !== profile.branchId) return false;
          return true;
        });

        if (!allowedMat && !allowedPyq) {
          res.status(403).json({ error: 'Access denied.' });
          return;
        }
        matchedMeta = allowedMat || allowedPyq;
      }

      const ext = path.extname(rawName).toLowerCase();
      const extMimeMap: Record<string, string> = {
        '.pdf': 'application/pdf',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.txt': 'text/plain; charset=utf-8',
        '.doc': 'application/msword',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '.ppt': 'application/vnd.ms-powerpoint',
        '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        '.xls': 'application/vnd.ms-excel',
        '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        '.zip': 'application/zip',
      };
      const dbMime = matchedMeta?.mimeType?.trim() || '';
      const contentType =
        dbMime && dbMime !== 'application/octet-stream'
          ? dbMime
          : extMimeMap[ext] || 'application/octet-stream';

      const originalName = (matchedMeta?.fileName || rawName)
        .replace(/[\r\n"]/g, '')
        .trim() || rawName;
      const asciiFallback = originalName.replace(/[^\x20-\x7E]/g, '_') || rawName;
      const encodedName = encodeURIComponent(originalName);
      const disposition = req.query['download'] === '1' ? 'attachment' : 'inline';

      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`,
      );
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (dbFileRow) {
        const fileBuf = Buffer.from(dbFileRow.dataBase64, 'base64');
        try {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
          fs.writeFileSync(resolvedPath, fileBuf);
        } catch {
          // Warm cache write failure is non-fatal
        }
        res.setHeader('Content-Length', String(fileBuf.length));
        res.send(fileBuf);
        return;
      }

      res.sendFile(resolvedPath, { etag: false }, (err) => {
        if (err && !res.headersSent) {
          console.error('File sendFile error:', err);
          res.status(500).json({ error: 'Unable to serve file.' });
        }
      });
    } catch (err) {
      console.error('File serving error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to serve file.' });
      }
    }
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        etag: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/index.html') || normalized.endsWith('/version.json') || normalized.endsWith('/sw.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Surrogate-Control', 'no-store');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Surrogate-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distDir, 'index.html'), { etag: false });
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Life server listening on http://0.0.0.0:${PORT}`);
    if (isProduction && !isSessionSecretConfigured()) {
      console.error(
        'CRITICAL SECURITY WARNING: SESSION_SECRET is not configured with 32+ characters in production. Set SESSION_SECRET in environment secrets immediately.',
      );
    }
    void warmupDbConnection();
    void syncCurrentReleaseRecord();
    void cleanupExpiredAuthRecords();
    const cleanupTimer = setInterval(() => {
      void cleanupExpiredAuthRecords();
    }, 6 * 60 * 60 * 1000);
    if (typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start Campus Life server:', err);
  process.exit(1);
});
