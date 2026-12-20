# INFRA-004 — CI/CD Container Build & VPS Deployment Pipeline

**Section:** `infra`
**Depends On:** `INFRA-001`, `INFRA-002`

## Goal
Automate Docker image builds, PostgreSQL schema/RLS verification, and repeatable deployments to the dedicated VPS via GitHub Actions.

## Tasks
- [ ] Add GitHub Actions CI workflow running frontend `typecheck`/`build`, Docker image build, and PostgreSQL 16 `verify_rls_and_immutability.sql` check.
- [ ] Publish versioned container images (`web`, and later `api`) to GitHub Container Registry (`ghcr.io/strozzi/cotime/*`).
- [ ] Add manual/tag-triggered VPS deploy workflow over SSH (`docker compose pull && docker compose up -d`).

## Acceptance Criteria
- [ ] Every PR validates frontend build, Docker build, and PostgreSQL RLS + audit immutability checks.
- [ ] Tagged releases publish clean multi-arch or `linux/amd64` VPS images to GHCR.
