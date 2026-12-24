#!/usr/bin/env bash
set -euo pipefail

BIN_SRC="${1:-./bin/incidentix-agent}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root (e.g. sudo ./packaging/install.sh [path-to-incidentix-agent])" >&2
  exit 1
fi

if [[ ! -f "${BIN_SRC}" ]]; then
  echo "Agent binary not found: ${BIN_SRC}" >&2
  echo "Build it first with: make build-agent" >&2
  exit 1
fi

if ! id incidentix >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin incidentix
fi
usermod -aG systemd-journal incidentix

install -d -m 0750 -o root -g incidentix /etc/incidentix
install -d -m 0750 -o incidentix -g incidentix /var/lib/incidentix
install -m 0755 "${BIN_SRC}" /usr/local/bin/incidentix-agent
install -m 0644 "${SCRIPT_DIR}/incidentix-agent.service" /etc/systemd/system/incidentix-agent.service

systemctl daemon-reload

if [[ ! -f /etc/incidentix/agent.env ]]; then
  echo "Installed binary and systemd unit."
  echo "Next: create /etc/incidentix/agent.env (chmod 600, owned by root:incidentix), then run:"
  echo "  sudo systemctl enable --now incidentix-agent"
  exit 0
fi

chmod 0640 /etc/incidentix/agent.env
chown root:incidentix /etc/incidentix/agent.env

systemctl enable --now incidentix-agent
echo "incidentix-agent started. Check status with: systemctl status incidentix-agent"
