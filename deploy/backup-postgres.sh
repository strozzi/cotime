#!/usr/bin/env bash
# =============================================================================
# ArbeitsZeit — Automated Encrypted PostgreSQL Backup Script (DSGVO Art. 32)
# =============================================================================
# Dumps global roles + `arbeitszeit` and `keycloak` databases from Docker
# PostgreSQL 16, encrypts locally with `age` (preferred) or AES-256 `gpg`,
# applies 14 daily / 8 weekly retention, optionally uploads to EU offsite
# storage via `rclone`, and alerts via webhook on failure.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Load .env only for variables not already set in the environment
if [[ -f "${REPO_ROOT}/.env" ]]; then
  while IFS='=' read -r key val; do
    [[ -z "${key}" || "${key}" =~ ^[[:space:]]*# ]] && continue
    key="${key// /}"
    if [[ -z "${!key+x}" ]]; then
      export "${key}=${val}"
    fi
  done < "${REPO_ROOT}/.env"
fi

POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-arbeitszeit-postgres}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_DB="${POSTGRES_DB:-arbeitszeit}"
KEYCLOAK_DB="${KEYCLOAK_DB:-keycloak}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/arbeitszeit}"
DAILY_RETENTION="${DAILY_RETENTION:-14}"
WEEKLY_RETENTION="${WEEKLY_RETENTION:-8}"
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"
BACKUP_GPG_PASSPHRASE="${BACKUP_GPG_PASSPHRASE:-}"
BACKUP_RCLONE_REMOTE="${BACKUP_RCLONE_REMOTE:-}"
BACKUP_ALERT_WEBHOOK_URL="${BACKUP_ALERT_WEBHOOK_URL:-}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DAY_OF_WEEK="$(date -u +%u)" # 7 = Sunday
WORK_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "${WORK_DIR}"
}

notify_failure() {
  local exit_code=$?
  local line_no=$1
  local msg="ArbeitsZeit PostgreSQL backup FAILED on $(hostname) at ${TIMESTAMP} (line ${line_no}, exit ${exit_code})"
  echo "ERROR: ${msg}" >&2
  if [[ -n "${BACKUP_ALERT_WEBHOOK_URL}" ]]; then
    curl -fsS -m 10 -X POST \
      -H "Content-Type: application/json" \
      -d "{\"text\":\"${msg}\"}" \
      "${BACKUP_ALERT_WEBHOOK_URL}" >/dev/null 2>&1 || true
  fi
  exit "${exit_code}"
}

trap cleanup EXIT
trap 'notify_failure ${LINENO}' ERR

if [[ -z "${BACKUP_AGE_RECIPIENT}" && -z "${BACKUP_GPG_PASSPHRASE}" ]]; then
  echo "ERROR: Refusing unencrypted backup. Set BACKUP_AGE_RECIPIENT (recommended) or BACKUP_GPG_PASSPHRASE." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}/daily" "${BACKUP_DIR}/weekly"
chmod 0700 "${BACKUP_DIR}" "${BACKUP_DIR}/daily" "${BACKUP_DIR}/weekly"

echo "[backup] Dumping roles and databases (${POSTGRES_DB}, ${KEYCLOAK_DB}) from container ${POSTGRES_CONTAINER}..."
docker exec "${POSTGRES_CONTAINER}" pg_dumpall -U "${POSTGRES_USER}" --roles-only > "${WORK_DIR}/roles.sql"
docker exec "${POSTGRES_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -Fc "${POSTGRES_DB}" > "${WORK_DIR}/${POSTGRES_DB}.dump"
docker exec "${POSTGRES_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -Fc "${KEYCLOAK_DB}" > "${WORK_DIR}/${KEYCLOAK_DB}.dump"

ARCHIVE_BASE="arbeitszeit-backup-${TIMESTAMP}.tar.gz"
tar -C "${WORK_DIR}" -czf "${WORK_DIR}/${ARCHIVE_BASE}" roles.sql "${POSTGRES_DB}.dump" "${KEYCLOAK_DB}.dump"

if [[ -n "${BACKUP_AGE_RECIPIENT}" ]]; then
  command -v age >/dev/null 2>&1 || { echo "ERROR: age is not installed." >&2; exit 1; }
  OUT_FILE="${BACKUP_DIR}/daily/${ARCHIVE_BASE}.age"
  age -r "${BACKUP_AGE_RECIPIENT}" -o "${OUT_FILE}" "${WORK_DIR}/${ARCHIVE_BASE}"
else
  command -v gpg >/dev/null 2>&1 || { echo "ERROR: gpg is not installed." >&2; exit 1; }
  OUT_FILE="${BACKUP_DIR}/daily/${ARCHIVE_BASE}.gpg"
  gpg --batch --yes --symmetric --cipher-algo AES256 --pinentry-mode loopback \
    --passphrase-fd 3 -o "${OUT_FILE}" "${WORK_DIR}/${ARCHIVE_BASE}" 3<<<"${BACKUP_GPG_PASSPHRASE}"
fi

chmod 0600 "${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
chmod 0600 "${OUT_FILE}.sha256"

# Copy Sunday backups into weekly retention bucket
if [[ "${DAY_OF_WEEK}" == "7" ]]; then
  cp "${OUT_FILE}" "${BACKUP_DIR}/weekly/"
  cp "${OUT_FILE}.sha256" "${BACKUP_DIR}/weekly/"
fi

# Enforce retention (14 daily, 8 weekly)
find "${BACKUP_DIR}/daily" -maxdepth 1 -type f -name 'arbeitszeit-backup-*.tar.gz.*' -mtime +"${DAILY_RETENTION}" -delete
find "${BACKUP_DIR}/weekly" -maxdepth 1 -type f -name 'arbeitszeit-backup-*.tar.gz.*' -mtime +$((WEEKLY_RETENTION * 7)) -delete

# Optional offsite EU sync (e.g. Hetzner Storage Box / EU S3 via rclone)
if [[ -n "${BACKUP_RCLONE_REMOTE}" ]]; then
  echo "[backup] Syncing encrypted archives to EU offsite remote: ${BACKUP_RCLONE_REMOTE}..."
  rclone copy "${BACKUP_DIR}/daily" "${BACKUP_RCLONE_REMOTE}/daily"
  rclone copy "${BACKUP_DIR}/weekly" "${BACKUP_RCLONE_REMOTE}/weekly"
fi

echo "[backup] SUCCESS: ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"
