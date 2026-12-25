# Backup & Restore Runbook (`app.decbricks.com`)

> **Important:** Supabase Postgres dumps and PITR restore database tables only. Files in the private `resumes` Storage bucket are **not** included in Postgres backups and must be backed up and restored separately.

## 1. Postgres Backup & Restore

### Production Plan Requirement
- Provision Supabase Production in `ap-south-1` on a plan with **automated daily backups / Point-in-Time Recovery (PITR)**.

### Logical Dump (Staging / Pre-Release Snapshot)
```bash
# Export schema + data using Supabase CLI or pg_dump against the direct DB URL
pg_dump "$SUPABASE_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --schema=private \
  --schema=auth \
  --file="backup-pg-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

### Restore to Clean Target
```bash
pg_restore \
  --dbname="$TARGET_DB_URL" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  backup-pg-YYYYMMDDTHHMMSSZ.dump
```

### Verification After Restore
1. Confirm row counts for `profiles`, `consents`, `projects`, `project_briefs`, `project_members`, `applications`, `reviews`, `notifications`, `audit_log`.
2. Verify RLS is still enabled on every table in `public` and `project_briefs` has zero policies and zero grants to `anon`/`authenticated`.
3. Run `npm run test:rls` against Staging to confirm the full access matrix passes.

## 2. Private `resumes` Storage Bucket Backup & Restore

Supabase Storage exposes an S3-compatible endpoint (`STORAGE_S3_URL` with `S3_PROTOCOL_ACCESS_KEY_ID` / `S3_PROTOCOL_ACCESS_KEY_SECRET` or Supabase Storage S3 credentials).

### Backup `resumes` Bucket
```bash
aws s3 sync s3://resumes ./backup-resumes-$(date -u +%Y%m%d)/ \
  --endpoint-url "$SUPABASE_STORAGE_S3_URL" \
  --region ap-south-1
```

### Restore `resumes` Bucket
```bash
aws s3 sync ./backup-resumes-YYYYMMDD/ s3://resumes \
  --endpoint-url "$SUPABASE_STORAGE_S3_URL" \
  --region ap-south-1
```

### Verification After Restore
1. Verify every row in `public.resumes` has a corresponding `{user_id}/resume.pdf` object in the `resumes` bucket.
2. Verify `sign-resume-url` returns a valid 60-second signed PDF URL for an authorized admin and writes a `resume.read` row to `audit_log`.
3. Verify an unauthorized user still receives `403 forbidden`.

## 3. Drill Log

| Date | Environment | Postgres Verified | `resumes` Storage Verified | Operator |
| --- | --- | --- | --- | --- |
| 2026-12-25 | Local Docker Supabase | Schema reset + 76/76 RLS tests pass | Bucket recreated + 5 MB PDF upload/download RLS pass | Automated pre-staging check |
| _Pending_ | Staging (`ap-south-1`) | _Run PITR + dump drill before production launch_ | _Run S3 sync drill before production launch_ | _Human operator_ |
