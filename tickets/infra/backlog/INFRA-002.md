# INFRA-002 — Dedicated German/EU VPS Production Deployment (Caddy TLS 1.3)

**Section:** `infra`
**Depends On:** `INFRA-001`
**Primary Artifacts:** `docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/README.md`

## Goal
Prepare the production Docker Compose override and Caddy reverse proxy for deploying ArbeitsZeit onto a dedicated German/EU VPS (Hetzner / IONOS / Netcup) with automatic Let's Encrypt TLS 1.3 and strict network isolation.

## Tasks
- [x] Create `docker-compose.prod.yml` removing external Postgres port `5432` and dev seed mounts.
- [x] Create `deploy/Caddyfile` with automatic HTTPS (TLS 1.3), HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and ready `/api/*` reverse proxy block.
- [ ] Provision dedicated Ubuntu 24.04 VPS in Germany/EU with UFW firewall (only ports `22`, `80`, `443` open) and SSH key-only login.
- [ ] Configure DNS `A`/`AAAA` records and verify automatic Let's Encrypt certificate issuance.
- [ ] Wire `api` container into `docker-compose.prod.yml` and `deploy/Caddyfile` once `BE-001` is finalized.

## Acceptance Criteria
- [ ] App is reachable exclusively over HTTPS (TLS 1.3) with valid Let's Encrypt cert.
- [ ] PostgreSQL port `5432` is NOT exposed to the public internet.
