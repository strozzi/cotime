# INFRA-003 — Automated Encrypted PostgreSQL Backups & Restore Drill (DSGVO Art. 32)

**Section:** `infra`
**Depends On:** `INFRA-002`

## Goal
Ensure daily encrypted PostgreSQL backups to EU-only storage with verified restore procedures to meet German DSGVO Art. 32 availability & resilience requirements.

## Tasks
- [ ] Add automated daily `pg_dump` script running on the VPS with age/GPG encryption before offsite upload.
- [ ] Configure retention policy (e.g., 14 daily, 8 weekly) in German/EU object storage (e.g., Hetzner Storage Box / EU S3).
- [ ] Document and test full restore drill into a fresh Docker PostgreSQL 16 container.

## Acceptance Criteria
- [ ] Encrypted backup runs automatically on schedule and alerts on failure.
- [ ] Restore drill succeeds end-to-end and passes `database/verify_rls_and_immutability.sql`.
