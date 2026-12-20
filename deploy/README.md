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
| **PostgreSQL 16 (`postgres`)** | `localhost:5432` | DB `arbeitszeit` · Admin user `postgres` · App RLS role `arbeitszeit_svc` (passwords in `.env`) |
| **Open `psql` inside container** | `docker compose exec postgres psql -U postgres -d arbeitszeit` | Inspect tables, NRW holidays, and policies |
| **Verify RLS & Audit Immutability** | `docker compose exec -T postgres psql -U postgres -d arbeitszeit -v ON_ERROR_STOP=1 < database/verify_rls_and_immutability.sql` | Must output `PASS` |
| **View live logs** | `docker compose logs -f` | Ctrl+C to exit |
| **Stop stack** | `docker compose down` | Add `-v` only if you want to wipe local Postgres data and re-run init scripts |

---

## 2. Production Deployment on a Dedicated German/EU VPS

1. Provision a hardened Ubuntu 24.04 VPS in Germany/EU (e.g., Hetzner Nürnberg/Falkenstein, IONOS, Netcup) with Docker Engine + Compose plugin and firewall allowing only `22`, `80`, `443`.
2. Point your domain's DNS `A`/`AAAA` record (e.g., `app.arbeitszeit.de`) to the VPS IP.
3. Clone the repo on the VPS and configure strong production credentials in `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   # Set strong POSTGRES_PASSWORD, APP_DB_PASSWORD, and APP_DOMAIN=app.arbeitszeit.de
   ```
4. Launch the hardened production stack (Caddy automatic TLS 1.3 + private Postgres network):
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
5. Verify HTTPS at `https://<APP_DOMAIN>` and confirm port `5432` is NOT listening externally (`ss -tulpn | grep 5432` should show nothing on `0.0.0.0`).
