# INFRA-003 — Automated Encrypted PostgreSQL Backups & Restore Drill (DSGVO Art. 32)

**Section:** `infra`
**Depends On:** `INFRA-002`
**Primary Artifacts:** `deploy/backup-postgres.sh`, `deploy/restore-drill.sh`, `deploy/README.md`, `.env.example`

## Goal
Ensure daily encrypted PostgreSQL backups to EU-only storage with verified restore procedures to meet German DSGVO Art. 32 availability & resilience requirements.

## Tasks
- [x] Add automated daily `pg_dump` / `pg_dumpall --roles-only` script (`deploy/backup-postgres.sh`) backing up both `arbeitszeit` and `keycloak` databases with mandatory `age` (or AES-256 `gpg`) encryption before offsite upload and failure alert webhook.
- [x] Configure 14 daily + 8 weekly retention policy and optional EU offsite `rclone` sync (Hetzner Storage Box / EU S3).
- [x] Document (`deploy/README.md`) and run end-to-end restore drill (`deploy/restore-drill.sh`) into a fresh Docker PostgreSQL 16 container.

## Acceptance Criteria
- [x] Encrypted backup script enforces encryption, checksums, retention, and failure alerting.
- [x] End-to-end restore drill (`bash deploy/restore-drill.sh`) succeeded against fresh `postgres:16-alpine` and passed `database/verify_rls_and_immutability.sql` + `keycloak_svc` isolation check.
- [ ] *(Manual on live VPS)* Install cron schedule (`/etc/cron.d/arbeitszeit-backup`) and set `BACKUP_AGE_RECIPIENT` + `BACKUP_RCLONE_REMOTE` in VPS `.env`.
