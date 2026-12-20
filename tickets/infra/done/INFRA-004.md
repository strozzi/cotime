# INFRA-004 — CI/CD Container Build & VPS Deployment Pipeline

**Section:** `infra`
**Depends On:** `INFRA-001`, `INFRA-002`
**Primary Artifacts:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`

## Goal
Automate Docker image builds, `.NET 9` tests, PostgreSQL schema/RLS verification, and repeatable deployments to the dedicated VPS via GitHub Actions.

## Tasks
- [x] Add GitHub Actions CI workflow (`.github/workflows/ci.yml`) running `.NET 9` build & tests, PostgreSQL 16 schema + `database/verify_rls_and_immutability.sql` check, frontend `typecheck`/`build`, deploy script syntax checks, `docker compose config`, and `web` & `api` Docker image builds.
- [x] Add release workflow (`.github/workflows/release.yml`) publishing `linux/amd64` container images (`ghcr.io/strozzi/cotime/web` and `ghcr.io/strozzi/cotime/api`) on `v*` tags and manual dispatch.
- [x] Add tag/manual SSH VPS deploy job (`docker compose pull && docker compose up -d --remove-orphans`), gracefully skipped when `VPS_*` secrets are not yet configured.

## Acceptance Criteria
- [x] Every PR and push to `main` validates `.NET` tests, PostgreSQL RLS + audit immutability, frontend build, and Docker builds.
- [x] Tagged releases (`v*`) publish `linux/amd64` images to GHCR and support automated SSH VPS deployment.
