# Database Backup & Disaster Recovery Procedure — REALTIME

## 1. Automated Backups
- Managed PostgreSQL (Render / Neon / Supabase) automated daily snapshots enabled.
- Never run `prisma migrate reset` or destructive SQL against production.

## 2. Manual Logical Backup
```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --file="realtime_backup_$(date +%Y%m%d_%H%M%S).dump"
```

## 3. Restore Verification (Staging Only)
```bash
pg_restore --dbname="$STAGING_DATABASE_URL" --no-owner realtime_backup_*.dump
npx prisma migrate status --schema=apps/api/prisma/schema.prisma
```
