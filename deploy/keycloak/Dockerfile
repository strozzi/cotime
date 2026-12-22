# =============================================================================
# ArbeitsZeit Keycloak 26 (Self-Contained Realm Image for Dockge / Home LAN)
# =============================================================================
FROM quay.io/keycloak/keycloak:26.0

USER root
RUN install -d -o 1000 -g 0 -m 0755 /opt/keycloak/data/import
COPY --chown=1000:0 deploy/keycloak/arbeitszeit-realm.json /opt/keycloak/data/import/arbeitszeit-realm.json
RUN chmod 0644 /opt/keycloak/data/import/arbeitszeit-realm.json
USER 1000
