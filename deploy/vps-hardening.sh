#!/usr/bin/env bash
# GMG TRANSPORT LLC - Ubuntu/Debian VPS Baseline Hardening Script
# Run as root on a dedicated VPS host before deploying the Express application.

set -euo pipefail

echo "[1/6] Applying OS security updates..."
apt-get update && apt-get upgrade -y
apt-get install -y ufw fail2ban clamav clamav-daemon unattended-upgrades nginx

echo "[2/6] Configuring UFW firewall (SSH, HTTP, HTTPS only)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo "[3/6] Hardening SSH daemon..."
cat >/etc/ssh/sshd_config.d/99-gmg-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
X11Forwarding no
ClientAliveInterval 300
ClientAliveCountMax 2
EOF
systemctl reload ssh || systemctl reload sshd

echo "[4/6] Configuring Fail2Ban intrusion blocking..."
cat >/etc/fail2ban/jail.d/gmg.local <<'EOF'
[sshd]
enabled = true
maxretry = 4
bantime = 1h

[nginx-http-auth]
enabled = true
maxretry = 5
bantime = 1h
EOF
systemctl enable --now fail2ban

echo "[5/6] Updating ClamAV malware signatures & starting clamd..."
systemctl stop clamav-freshclam || true
freshclam
systemctl enable --now clamav-freshclam clamav-daemon

echo "[6/6] Enabling unattended security upgrades..."
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "Done. Set ENABLE_CLAMAV=true and STANDALONE_STRICT_FRAME=true in your VPS .env."
echo "Add a daily cron job for verified encrypted backups:"
echo "  0 2 * * * cd /srv/gmg-transport && npm run backup:verify >> /var/log/gmg-backup.log 2>&1"
