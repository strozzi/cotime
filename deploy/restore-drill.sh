#!/usr/bin/env bash
# =============================================================================
# ArbeitsZeit — End-to-End Encrypted Backup & Restore Drill (INFRA-003)
# =============================================================================
# Spins up a fresh source PostgreSQL 16 container with canonical schema + seeds,
# runs deploy/backup-postgres.sh with encryption, decrypts the archive, restores
# into a brand-new empty PostgreSQL 16 container, and verifies:
#   1. database/verify_rls_and_immutability.sql passes on restored `arbeitszeit`
#   2. `keycloak` database is restored and accessible by `keycloak_svc`
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

DRILL_ID="drill-$$"
SRC_CONTAINER="arbeitszeit-src-${DRILL_ID}"
DST_CONTAINER="arbeitszeit-dst-${DRILL_ID}"
TMP_DIR="$(mktemp -d)"

cleanup() {
  docker rm -f "${SRC_CONTAINER}" "${DST_CONTAINER}" >/dev/null 2>&1 || true
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

wait_pg() {
  local container="$1"
  for _ in $(seq 1 30); do
    if docker exec "${container}" pg_isready -U postgres >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "ERROR: ${container} did not become ready in time." >&2
  return 1
}

echo "[1/6] Starting source PostgreSQL 16 container with schema & seeds..."
docker run -d --name "${SRC_CONTAINER}" \
  -e POSTGRES_DB=arbeitszeit \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=drill_pg_pass \
  -e APP_DB_USER=arbeitszeit_svc \
  -e APP_DB_PASSWORD=drill_app_pass \
  -e KEYCLOAK_DB=keycloak \
  -e KEYCLOAK_DB_USER=keycloak_svc \
  -e KEYCLOAK_DB_PASSWORD=drill_kc_pass \
  -e TZ=UTC \
  -v "${REPO_ROOT}/database/000_create_keycloak_db.sh:/docker-entrypoint-initdb.d/00_create_keycloak_db.sh:ro" \
  -v "${REPO_ROOT}/database/001_create_schema.sql:/docker-entrypoint-initdb.d/01_create_schema.sql:ro" \
  -v "${REPO_ROOT}/database/002_seed_nrw_dev.sql:/docker-entrypoint-initdb.d/02_seed_nrw_dev.sql:ro" \
  -v "${REPO_ROOT}/database/003_create_app_login.sh:/docker-entrypoint-initdb.d/03_create_app_login.sh:ro" \
  -v "${REPO_ROOT}/database/004_seed_demo_employees_dev.sql:/docker-entrypoint-initdb.d/04_seed_demo_employees_dev.sql:ro" \
  postgres:16-alpine >/dev/null

wait_pg "${SRC_CONTAINER}"
# Wait until initdb finishes and second startup is ready
sleep 2
wait_pg "${SRC_CONTAINER}"

echo "[2/6] Running encrypted backup via deploy/backup-postgres.sh..."
DRILL_PASSPHRASE="drill-ephemeral-aes256-key-${DRILL_ID}"
POSTGRES_CONTAINER="${SRC_CONTAINER}" \
POSTGRES_USER=postgres \
POSTGRES_DB=arbeitszeit \
KEYCLOAK_DB=keycloak \
BACKUP_DIR="${TMP_DIR}/backups" \
BACKUP_AGE_RECIPIENT="" \
BACKUP_GPG_PASSPHRASE="${DRILL_PASSPHRASE}" \
BACKUP_RCLONE_REMOTE="" \
BACKUP_ALERT_WEBHOOK_URL="" \
  bash "${SCRIPT_DIR}/backup-postgres.sh"

ENC_FILE="$(find "${TMP_DIR}/backups/daily" -maxdepth 1 -name 'arbeitszeit-backup-*.tar.gz.gpg' | head -n 1)"
[[ -f "${ENC_FILE}" ]] || { echo "ERROR: Encrypted backup file not found." >&2; exit 1; }

echo "[3/6] Verifying SHA-256 checksum and decrypting archive..."
sha256sum -c "${ENC_FILE}.sha256"
mkdir -p "${TMP_DIR}/restored"
gpg --batch --yes --decrypt --pinentry-mode loopback --passphrase-fd 3 \
  -o "${TMP_DIR}/restored/backup.tar.gz" "${ENC_FILE}" 3<<<"${DRILL_PASSPHRASE}"
tar -xzf "${TMP_DIR}/restored/backup.tar.gz" -C "${TMP_DIR}/restored"

echo "[4/6] Starting brand-new empty target PostgreSQL 16 container..."
docker run -d --name "${DST_CONTAINER}" \
  -e POSTGRES_DB=postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=drill_pg_pass \
  -e TZ=UTC \
  postgres:16-alpine >/dev/null

wait_pg "${DST_CONTAINER}"
sleep 2
wait_pg "${DST_CONTAINER}"

echo "[5/6] Restoring roles, arbeitszeit DB, and keycloak DB..."
# Filter out CREATE ROLE postgres (already exists in fresh cluster)
grep -vE '^CREATE ROLE postgres;' "${TMP_DIR}/restored/roles.sql" | \
  docker exec -i "${DST_CONTAINER}" psql -U postgres -d postgres -v ON_ERROR_STOP=0 >/dev/null

docker exec "${DST_CONTAINER}" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE arbeitszeit;" \
  -c "CREATE DATABASE keycloak OWNER keycloak_svc;" >/dev/null

docker exec -i "${DST_CONTAINER}" pg_restore -U postgres -d arbeitszeit --exit-on-error < "${TMP_DIR}/restored/arbeitszeit.dump"
docker exec -i "${DST_CONTAINER}" pg_restore -U postgres -d keycloak --exit-on-error < "${TMP_DIR}/restored/keycloak.dump"

echo "[6/6] Running database/verify_rls_and_immutability.sql against restored DB..."
docker exec -i "${DST_CONTAINER}" psql -U postgres -d arbeitszeit -v ON_ERROR_STOP=1 < "${REPO_ROOT}/database/verify_rls_and_immutability.sql"

echo "[6/6] Verifying restored keycloak DB isolation..."
docker exec -e PGPASSWORD=drill_kc_pass "${DST_CONTAINER}" psql -U keycloak_svc -d keycloak -v ON_ERROR_STOP=1 -c "SELECT current_database(), current_user;" >/dev/null

echo "============================================================================="
echo "RESTORE DRILL PASS: Encrypted backup, decrypt, restore, RLS & audit verified!"
echo "============================================================================="
