#!/usr/bin/env bash
# =============================================================================
# ArbeitsZeit — Idempotent Ubuntu 24.04 EU VPS Bootstrap & Hardening Script
# =============================================================================
# Run as root (or with sudo) on a fresh German/EU Ubuntu 24.04 VPS:
#   sudo bash deploy/vps-init.sh
#
# What this script configures (idempotently):
#   1. System updates + automatic security patches (unattended-upgrades)
#   2. UFW firewall: deny incoming by default; allow ONLY 22/tcp, 80/tcp, 443/tcp+udp
#   3. SSH hardening: key-only auth, no password login, no root password login
#   4. fail2ban for SSH brute-force protection
#   5. Official Docker Engine + Docker Compose v2 plugin
#   6. Encryption tooling (age + gnupg) for DSGVO Art. 32 encrypted DB backups
#   7. /opt/arbeitszeit and /var/backups/arbeitszeit (0700) directories
# =============================================================================
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Please run this script as root (e.g. sudo bash deploy/vps-init.sh)." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "[1/7] Installing base packages, security updates & backup encryption tools..."
apt-get update -qq
apt-get upgrade -y -qq
apt-get install -y -qq \
  ca-certificates \
  curl \
  gnupg \
  lsb-release \
  ufw \
  fail2ban \
  unattended-upgrades \
  apt-listchanges \
  age \
  rclone

echo "[2/7] Enabling automatic unattended security upgrades..."
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable --now unattended-upgrades

echo "[3/7] Configuring UFW firewall (ports 22, 80, 443 only)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP (ACME / TLS redirect)'
ufw allow 443/tcp comment 'HTTPS (Caddy TLS 1.3)'
ufw allow 443/udp comment 'HTTP/3 QUIC (Caddy)'
ufw --force enable

echo "[4/7] Hardening SSH (key-only authentication)..."
install -d -m 0755 /etc/ssh/sshd_config.d
cat >/etc/ssh/sshd_config.d/99-arbeitszeit-hardening.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PubkeyAuthentication yes
PermitRootLogin prohibit-password
X11Forwarding no
MaxAuthTries 4
EOF
sshd -t
systemctl reload ssh || systemctl reload sshd

echo "[5/7] Enabling fail2ban..."
systemctl enable --now fail2ban

echo "[6/7] Installing Docker Engine & Compose plugin (if missing)..."
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "[7/7] Preparing application & encrypted backup directories..."
install -d -m 0750 /opt/arbeitszeit
install -d -m 0700 /var/backups/arbeitszeit

echo "============================================================================="
echo "VPS bootstrap complete."
echo "Next steps:"
echo "  1. Verify UFW rules:        ufw status verbose"
echo "  2. Clone repo to:           /opt/arbeitszeit"
echo "  3. Configure .env with:     APP_DOMAIN, AUTH_DOMAIN & strong DB/KC secrets"
echo "  4. Start production stack:  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d"
echo "============================================================================="
