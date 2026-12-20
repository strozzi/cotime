# ArbeitsZeit — Docker Local Dev (OrbStack) & Dedicated VPS Guide

## 1. Local Development on macOS (OrbStack)

### Install OrbStack
```bash
brew install --cask orbstack
open -a OrbStack
```
*(Or download from https://orbstack.dev and open it once to initialize the Docker engine.)*

Verify Docker is ready:
```bash
docker version
docker compose version
```

### Start ArbeitsZeit Locally
```bash
cd /Users/jerry/DEV/github/arbeitszeit
git pull origin main
cp -n .env.example .env
docker compose up -d --build
```

### How to Access Locally
| Service | Address / Command | Notes |
|---|---|---|
| **Frontend PWA (`web`)** | `http://localhost:8080` | Fresh Botanical UI served by Nginx container (`arbeitszeit-web`) |
| **Backend API (`api`)** | `http://localhost:5000` | `.NET 9` API + OpenAPI 3.1 (`/openapi/v1.json`, `/health`) |
| **Keycloak EU (`keycloak`)** | `http://localhost:8081` | Pre-imported `arbeitszeit` realm |
| **PostgreSQL 16 (`postgres`)** | `localhost:5432` | DB `arbeitszeit` · App RLS role `arbeitszeit_svc` · Isolated `keycloak` DB |
| **Verify RLS & Audit Immutability** | `docker compose exec -T postgres psql -U postgres -d arbeitszeit -v ON_ERROR_STOP=1 < database/verify_rls_and_immutability.sql` | Must output `PASS` |
| **Stop stack** | `docker compose down` | Add `-v` only to wipe local Postgres data and re-run init scripts |

---

## 2. Production Deployment on a Dedicated German/EU VPS (`INFRA-002`)

1. **Provision & Harden Ubuntu 24.04 VPS** (Hetzner Nürnberg/Falkenstein, IONOS, or Netcup in Germany/EU) with SSH key login:
   ```bash
   sudo bash deploy/vps-init.sh
   ```
   This enables `ufw` (only `22/tcp`, `80/tcp`, `443/tcp+udp`), key-only SSH, `fail2ban`, `unattended-upgrades`, Docker Engine, `age`, and `rclone`.
2. **Configure DNS (`A` / `AAAA` records):**
   - `APP_DOMAIN` (e.g. `app.arbeitszeit.de`) → VPS IPv4/IPv6
   - `AUTH_DOMAIN` (e.g. `auth.arbeitszeit.de`) → VPS IPv4/IPv6
3. **Configure Production Secrets** in `/opt/arbeitszeit/.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   chmod 600 .env
   # Set strong POSTGRES_PASSWORD, APP_DB_PASSWORD, KEYCLOAK_DB_PASSWORD, KEYCLOAK_ADMIN_PASSWORD
   # Set APP_DOMAIN=app.arbeitszeit.de and AUTH_DOMAIN=auth.arbeitszeit.de
   ```
4. **Launch Production Stack (Caddy Automatic Let's Encrypt TLS 1.3):**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
   ```
5. **Verify Hardening & TLS 1.3:**
   - `curl -Iv --tlsv1.3 https://<APP_DOMAIN>/health` (must return HTTP 200 over TLS 1.3 with HSTS & CSP headers)
   - `curl -Iv --tlsv1.3 https://<AUTH_DOMAIN>/realms/arbeitszeit/.well-known/openid-configuration`
   - `ss -tulpn | grep 5432` must show **nothing** bound on `0.0.0.0` (PostgreSQL is internal-only).

---

## 3. Automated Encrypted Backups & Restore Drill (`INFRA-003` — DSGVO Art. 32)

### Configure Encryption Key & Daily Schedule
Generate an `age` keypair (store the private key offline in a password manager; keep only the public recipient on the VPS):
```bash
age-keygen -o /root/arbeitszeit-backup.agekey
chmod 600 /root/arbeitszeit-backup.agekey
# Copy the `public key: age1...` line into BACKUP_AGE_RECIPIENT in .env
```

Run a manual backup or schedule daily at 02:30 UTC via cron (`/etc/cron.d/arbeitszeit-backup`):
```cron
30 2 * * * root cd /opt/arbeitszeit && /opt/arbeitszeit/deploy/backup-postgres.sh >> /var/log/arbeitszeit-backup.log 2>&1
```

Key features of `deploy/backup-postgres.sh`:
- Dumps global roles (`pg_dumpall --roles-only`) + both `arbeitszeit` and `keycloak` databases (`pg_dump -Fc`)
- Encrypts locally with **`age`** (preferred) or **`gpg`** before any offsite EU transfer (`rclone` to Hetzner Storage Box / EU S3)
- Enforces **14 daily + 8 weekly** retention automatically
- Fires optional `BACKUP_ALERT_WEBHOOK_URL` on failure

### Run End-to-End Restore Drill
```bash
bash deploy/restore-drill.sh
```
Spins up a fresh `postgres:16-alpine` container, runs a full encrypted backup → decrypt → restore of both databases, and verifies `database/verify_rls_and_immutability.sql` passes 100%.

---

## 4. Home Network Testing on Raspberry Pi + Dockge (`linux/arm64`)

Multi-arch (`linux/amd64` + `linux/arm64`) self-contained images are published to GitHub Container Registry (`ghcr.io/strozzi/cotime/{web,api,postgres,keycloak}:latest`) so you do **not** need to clone the repository onto the Raspberry Pi.

1. Open **Dockge** in your browser (`http://<raspberry-pi-ip>:5001`).
2. Click **`+ Compose`**, set Stack Name to **`arbeitszeit`**.
3. Paste the contents of [`deploy/dockge/compose.yaml`](./dockge/compose.yaml) into the YAML editor.
4. *(Optional)* In Dockge's `.env` panel, set `PI_HOST=<raspberry-pi-ip>` (e.g. `PI_HOST=192.168.178.50`).
5. Click **`Deploy`**.
6. Open from any phone, tablet, or computer on your home Wi-Fi:
   - **ArbeitsZeit App (PWA + `/api/*` proxy):** `http://<raspberry-pi-ip>:8080`
   - **Direct `.NET 9` API & Scalar OpenAPI UI:** `http://<raspberry-pi-ip>:5000/scalar/v1`
   - **Keycloak Auth Console:** `http://<raspberry-pi-ip>:8081` (Demo login: `anna.becker@lindenpark.de` / `DevPass!2026`)
