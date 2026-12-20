#!/bin/sh
# =============================================================================
# Creates the non-superuser login role inheriting `arbeitszeit_app` (NOBYPASSRLS)
# Executed automatically by Postgres Docker entrypoint after 001 & 002 SQL scripts.
# =============================================================================
set -eu

APP_USER="${APP_DB_USER:-arbeitszeit_svc}"
APP_PASS="${APP_DB_PASSWORD:-dev_change_me_arbeitszeit}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    DO \$\$
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_USER}') THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN PASSWORD %L NOBYPASSRLS IN ROLE arbeitszeit_app',
                '${APP_USER}',
                '${APP_PASS}'
            );
        END IF;
    END
    \$\$;
EOSQL
