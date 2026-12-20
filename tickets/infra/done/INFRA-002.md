# INFRA-002 — Dedicated German/EU VPS Production Deployment (Caddy TLS 1.3)

**Section:** `infra`
**Depends On:** `INFRA-001`
**Primary Artifacts:** `docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/vps-init.sh`, `deploy/README.md`

## Goal
Prepare the production Docker Compose override, Caddy reverse proxy, and Ubuntu 24.04 VPS hardening script for deploying ArbeitsZeit onto a dedicated German/EU VPS (Hetzner / IONOS / Netcup) with automatic Let's Encrypt TLS 1.3 and strict network isolation.

## Tasks
- [x] Create `docker-compose.prod.yml` removing external Postgres port `5432` and dev seed mounts.
- [x] Create `deploy/Caddyfile` with automatic HTTPS (TLS 1.3), HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `/api/*` → `api:5000`, and `{$AUTH_DOMAIN}` → `keycloak:8080`.
- [x] Wire `api` and `keycloak` containers into `docker-compose.prod.yml` (with GHCR image overrides & health dependencies) and validate with `docker compose config` and `caddy validate`.
- [x] Add idempotent Ubuntu 24.04 EU VPS bootstrap & hardening script (`deploy/vps-init.sh`: UFW allowing only `22`, `80`, `443`, SSH key-only login, `fail2ban`, `unattended-upgrades`, Docker Engine, `age`, `rclone`) and update `deploy/README.md` with DNS & Let's Encrypt steps.
- [ ] *(Manual — requires live German/EU VPS)* Run `sudo bash deploy/vps-init.sh` on the target Ubuntu 24.04 VPS.
- [ ] *(Manual — requires live DNS)* Point `APP_DOMAIN` and `AUTH_DOMAIN` `A`/`AAAA` records to the VPS IP and verify automatic Let's Encrypt TLS 1.3 certificate issuance.

## Acceptance Criteria
- [x] `docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet` passes and PostgreSQL port `5432` is NOT exposed externally.
- [x] `caddy validate` confirms valid TLS 1.3 configuration for both `APP_DOMAIN` and `AUTH_DOMAIN`.
- [ ] *(Manual on live VPS)* Live HTTPS endpoints respond over TLS 1.3 with valid Let's Encrypt certs.
