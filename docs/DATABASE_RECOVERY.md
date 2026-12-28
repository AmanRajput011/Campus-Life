# Campus Life — Database Reliability, Backup & Recovery Runbook

## 1. Schema Management
- **Source of truth**: `src/db/schema.ts` (38 tables in PostgreSQL `public` schema, including `stored_avatars`, `stored_files`, and `revoked_sessions`).
- **Drizzle config**: `src/db/drizzle.config.ts`.
- **Safe workflow**:
  1. Never run destructive `DROP TABLE` / `TRUNCATE` statements in production.
  2. Check for duplicates before adding any new `UNIQUE` index.
  3. Apply schema updates via `drizzle-kit push --config=src/db/drizzle.config.ts --force` (or AI Studio's Cloud SQL `UpdateSchema` action).
  4. Generate versioned SQL migration snapshots when preparing release tags (`npx drizzle-kit generate --config=src/db/drizzle.config.ts`).
  5. Verify live schema via `information_schema.columns`, `information_schema.table_constraints`, and `pg_indexes`.

## 2. Backup Procedure (Cloud SQL PostgreSQL)
1. **Automated Daily Backups (Recommended)**:
   - Enable automated daily backups and Point-in-Time Recovery (PITR) on the Cloud SQL instance.
   - Retain at least 7–14 days of automated backups.
2. **Manual Logical Backup (`pg_dump`)**:
   ```bash
   pg_dump \
     --host="$SQL_HOST" \
     --username="$SQL_ADMIN_USER" \
     --dbname="$SQL_DB_NAME" \
     --format=custom \
     --no-owner \
     --no-acl \
     --file="campus_life_$(date +%Y%m%d_%H%M%S).dump"
   ```
   Store backups outside the app container in encrypted object storage with restricted IAM access.

## 3. Recovery Procedure
1. **Restore into a staging database first** to verify row counts and constraints before touching production:
   ```bash
   pg_restore \
     --host="$SQL_HOST" \
     --username="$SQL_ADMIN_USER" \
     --dbname="campus_life_restore_check" \
     --clean \
     --if-exists \
     --no-owner \
     "campus_life_YYYYMMDD_HHMMSS.dump"
   ```
2. Verify key tables (`profiles`, `user_roles`, `universities`, `courses`, `branches`, `semesters`, `study_materials`, `stored_files`, `stored_avatars`, `revoked_sessions`, `announcements`, `audit_logs`) and test login + read routes + `/api/health`.
3. For Cloud SQL point-in-time recovery, clone the instance to the target timestamp, verify, and cut over connection variables.

## 4. Production Launch Security Checklist
- [ ] Set a random 32+ character `SESSION_SECRET` (`openssl rand -hex 32`).
- [ ] Configure `RESEND_API_KEY`, `SENDGRID_API_KEY`, or `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` + `EMAIL_FROM` for email verification & password resets.
- [ ] Set `ALLOW_DEV_AUTH_TOKENS=false` and `NODE_ENV=production`.
- [x] Persist uploaded PDFs and avatars in PostgreSQL (`stored_files` / `stored_avatars`) so container restarts never lose documents or team photos. (For very high storage volume at scale, consider migrating `stored_files` to GCS/S3.)
- [x] Persist revoked session JTIs in PostgreSQL (`revoked_sessions`) for cross-instance logout durability.
- [ ] Schedule periodic restore drills and retain encrypted backups off-instance.

