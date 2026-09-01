#!/usr/bin/env bash
# Rora VPS — Phase B host bootstrap. Ubuntu 24.04 LTS, run as root once.
#
#   sudo infra/vps/bootstrap-host.sh <operator-username>
#
# Installs only what the data plane needs. No desktop, no database on the host,
# nothing listening on the public interface. Idempotent: safe to re-run.
#
# It deliberately does NOT join the Tailnet or start Supabase. Joining needs an
# auth key, and a bootstrap script that takes a secret on its command line is how
# secrets end up in shell history — see install-rora-data.sh for the join, which
# reads the key from a file.
set -euo pipefail

OPERATOR="${1:-}"
[ -n "$OPERATOR" ] || { echo "usage: $0 <operator-username>"; exit 2; }
[ "$(id -u)" -eq 0 ] || { echo "must run as root"; exit 1; }

# Created only after private Tailnet administration has been proved. Keeping
# this state outside UFW matters because this bootstrap intentionally resets
# UFW on every run; without the marker, a maintenance re-run would silently
# restore public SSH after the operator had closed it.
PUBLIC_SSH_CLOSED_MARKER="/etc/rora/public-ssh-closed"

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

say "system update"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq

say "base tooling"
apt-get install -y -qq \
  ca-certificates curl gnupg lsb-release \
  git rsync tar zstd xz-utils jq \
  openssh-server ufw unattended-upgrades \
  postgresql-client-common postgresql-client

say "operator account"
if ! id -u "$OPERATOR" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$OPERATOR"
  echo "  created $OPERATOR"
fi
usermod -aG sudo "$OPERATOR"
install -d -m 0700 -o "$OPERATOR" -g "$OPERATOR" "/home/$OPERATOR/.ssh"
if [ -f /root/.ssh/authorized_keys ] && [ ! -s "/home/$OPERATOR/.ssh/authorized_keys" ]; then
  install -m 0600 -o "$OPERATOR" -g "$OPERATOR" /root/.ssh/authorized_keys \
    "/home/$OPERATOR/.ssh/authorized_keys"
  echo "  copied root's authorized_keys to $OPERATOR"
fi

say "sshd: keys only"
# Password authentication off before the firewall opens. A VPS with a public
# SSH port and password auth is found by scanners within minutes.
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
sed -i 's/^#\?PermitRootLogin .*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config
systemctl reload ssh || systemctl reload sshd || true

say "docker engine + compose plugin"
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
    | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io \
    docker-buildx-plugin docker-compose-plugin
fi
usermod -aG docker "$OPERATOR"
systemctl enable --now docker

say "docker IPv6 — required for logical replication to managed Supabase"
# The managed direct endpoint (db.<ref>.supabase.co) publishes ONLY an AAAA
# record. A subscription is opened by the PostgreSQL server itself, so the
# supabase-db CONTAINER needs a working IPv6 route — not just the host. This is
# precisely what the old WSL host could not do, and it is the reason this VPS
# exists. Configuring it here, at bootstrap, means it is true before Supabase is
# ever started rather than discovered missing later.
if [ ! -f /etc/docker/daemon.json ]; then
  install -d -m 0755 /etc/docker
  # fd00::/8 is ULA — private, non-routable addresses. Egress to the public
  # IPv6 internet happens by NAT66 via ip6tables, which keeps container
  # addresses private while giving them real outbound reachability. That is
  # exactly what the subscription initiator needs and nothing more.
  cat > /etc/docker/daemon.json <<'JSON'
{
  "ipv6": true,
  "fixed-cidr-v6": "fd00:d0c::/64",
  "experimental": true,
  "ip6tables": true,
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
  systemctl restart docker
  echo "  docker IPv6 enabled"
else
  echo "  /etc/docker/daemon.json already exists — NOT overwritten."
  echo "  Ensure it sets: ipv6 true, fixed-cidr-v6, ip6tables true"
fi

say "tailscale"
if ! command -v tailscale >/dev/null 2>&1; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi
systemctl enable --now tailscaled

say "firewall"
# Default deny inbound. A first bootstrap allows public SSH only until Tailnet
# administration is proved. Once /etc/rora/public-ssh-closed exists, re-running
# this script preserves the private-only posture instead of reopening :22.
#
# No public data port is ever opened here. :8000 and :6543 bind directly to the
# node's Tailnet IPv4; the tailscale0 rule and Tailnet policy are their only
# inbound path. Tailscale Serve remains disabled.
ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
if [ -e "$PUBLIC_SSH_CLOSED_MARKER" ]; then
  echo "  public SSH closure marker present — not allowing OpenSSH publicly"
else
  ufw allow OpenSSH
fi
ufw allow in on tailscale0
ufw --force enable
ufw status verbose | sed 's/^/  /'

say "unattended security updates"
dpkg-reconfigure -f noninteractive unattended-upgrades || true

say "done"
cat <<NEXT

  Next:
    1. join the tailnet     infra/vps/install-rora-data.sh <authkey-file>
    2. restore the database infra/vps/restore-database.sh
    3. restore storage      infra/vps/restore-storage.sh
    4. verify               infra/vps/verify-rora-data.sh

  Log out and back in for the docker group to apply to $OPERATOR.
NEXT
