#!/bin/sh
# =============================================================================
# Provisions an isolated `keycloak` PostgreSQL database and `keycloak_svc` role.
# Strictly separated from the RLS-enforced `arbeitszeit` database:
# `arbeitszeit_svc` has ZERO CONNECT/table permissions on `keycloak`.
# =============================================================================
set -eu

KC_DB="${KEYCLOAK_DB:-keycloak}"
KC_USER="${KEYCLOAK_DB_USER:-keycloak_svc}"
KC_PASS="${KEYCLOAK_DB_PASSWORD:-dev_keycloak_db_password}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL
    SELECT format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS', '${KC_USER}', '${KC_PASS}')
    WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${KC_USER}')\gexec

    SELECT format('CREATE DATABASE %I OWNER %I', '${KC_DB}', '${KC_USER}')
    WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${KC_DB}')\gexec

    REVOKE ALL ON DATABASE ${KC_DB} FROM PUBLIC;
    GRANT ALL PRIVILEGES ON DATABASE ${KC_DB} TO ${KC_USER};
EOSQL

# Ensure `arbeitszeit_svc` cannot access Keycloak DB even if role already exists
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL
    DO \$\$
    BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_DB_USER:-arbeitszeit_svc}') THEN
            EXECUTE format('REVOKE ALL ON DATABASE %I FROM %I', '${KC_DB}', '${APP_DB_USER:-arbeitszeit_svc}');
        END IF;
    END
    \$\$;
EOSQL
