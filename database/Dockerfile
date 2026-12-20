# =============================================================================
# ArbeitsZeit PostgreSQL 16 (Self-Contained Schema, RLS & NRW Demo Seed Image)
# =============================================================================
# Pre-bundles canonical init scripts so Dockge / home-lab deployments require
# zero host file mounts or git clones on the Raspberry Pi.
# =============================================================================
FROM postgres:16-alpine

COPY --chmod=0755 database/000_create_keycloak_db.sh /docker-entrypoint-initdb.d/00_create_keycloak_db.sh
COPY --chmod=0644 database/001_create_schema.sql /docker-entrypoint-initdb.d/01_create_schema.sql
COPY --chmod=0644 database/002_seed_nrw_dev.sql /docker-entrypoint-initdb.d/02_seed_nrw_dev.sql
COPY --chmod=0755 database/003_create_app_login.sh /docker-entrypoint-initdb.d/03_create_app_login.sh
COPY --chmod=0644 database/004_seed_demo_employees_dev.sql /docker-entrypoint-initdb.d/04_seed_demo_employees_dev.sql
