#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_PATH="/etc/incidentix/agent.env"
VERSION=""
BIN_SRC=""
SERVICE_SRC="${SCRIPT_DIR}/incidentix-agent.service"

usage() {
  cat <<'USAGE'
Usage:
  sudo bash install-agent.sh --version v0.1.0
  sudo ./packaging/install.sh [path-to-local-incidentix-agent]

The release form downloads the matching Linux binary and service unit,
verifies them against checksums.txt, then runs the guided configuration.
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)
      [[ $# -ge 2 ]] || { echo "--version needs a release tag, such as v0.1.0" >&2; exit 2; }
      VERSION="$2"
      shift 2
      ;;
    --binary)
      [[ $# -ge 2 ]] || { echo "--binary needs a local file path" >&2; exit 2; }
      BIN_SRC="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      if [[ -n "${BIN_SRC}" ]]; then
        echo "Unexpected argument: $1" >&2
        usage >&2
        exit 2
      fi
      BIN_SRC="$1"
      shift
      ;;
  esac
done

if [[ -n "${VERSION}" && -n "${BIN_SRC}" ]]; then
  echo "Choose either --version or a local binary path, not both." >&2
  exit 2
fi

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root (e.g. sudo ./packaging/install.sh [path-to-incidentix-agent])" >&2
  exit 1
fi

if [[ -n "${VERSION}" ]]; then
  if [[ ! "${VERSION}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ ]]; then
    echo "Invalid release tag '${VERSION}' (expected a tag such as v0.1.0)." >&2
    exit 1
  fi
  if ! command -v curl >/dev/null 2>&1 || ! command -v sha256sum >/dev/null 2>&1; then
    echo "This installer needs curl and sha256sum." >&2
    exit 1
  fi
  if [[ "$(uname -s)" != "Linux" ]]; then
    echo "Incidentix agent releases currently support Linux only." >&2
    exit 1
  fi
  case "$(uname -m)" in
    x86_64|amd64) RELEASE_ARCH="amd64" ;;
    aarch64|arm64) RELEASE_ARCH="arm64" ;;
    *) echo "Unsupported CPU architecture: $(uname -m)" >&2; exit 1 ;;
  esac

  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "${TMP_DIR}"' EXIT
  RELEASE_URL="https://github.com/asim9115/incidentix/releases/download/${VERSION}"
  BIN_SRC="${TMP_DIR}/incidentix-agent-linux-${RELEASE_ARCH}"
  SERVICE_SRC="${TMP_DIR}/incidentix-agent.service"
  curl --fail --location --silent --show-error "${RELEASE_URL}/incidentix-agent-linux-${RELEASE_ARCH}" -o "${BIN_SRC}"
  curl --fail --location --silent --show-error "${RELEASE_URL}/incidentix-agent.service" -o "${SERVICE_SRC}"
  curl --fail --location --silent --show-error "${RELEASE_URL}/checksums.txt" -o "${TMP_DIR}/checksums.txt"
  if ! (cd "${TMP_DIR}" && grep -E "  (incidentix-agent-linux-${RELEASE_ARCH}|incidentix-agent\\.service)$" checksums.txt | sha256sum --check --status); then
    echo "Release checksum verification failed." >&2
    exit 1
  fi
elif [[ -z "${BIN_SRC}" ]]; then
  echo "Provide --version vX.Y.Z for a GitHub Release or a local binary path." >&2
  usage >&2
  exit 2
elif [[ ! -f "${BIN_SRC}" ]]; then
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

if [[ -f "${ENV_PATH}" ]]; then
  echo "An agent config already exists at ${ENV_PATH}."
  read -r -p "Replace it with the guided setup? [y/N] " REPLACE_CONFIG
  if [[ ! "${REPLACE_CONFIG}" =~ ^[Yy]$ ]]; then
    echo "Keeping the existing config. The binary and systemd unit will still be updated."
    CONFIG_EXISTS=1
  else
    CONFIG_EXISTS=0
    cp -a "${ENV_PATH}" "${ENV_PATH}.backup.$(date +%Y%m%d%H%M%S)"
  fi
else
  CONFIG_EXISTS=0
fi

if [[ "${CONFIG_EXISTS}" -eq 0 ]]; then
  echo
  echo "Connect this agent to your Incidentix API. Create a server in the dashboard and copy its agent token first."
  read -r -p "API URL (for example https://api.example.com): " SERVER_URL
  SERVER_URL="${SERVER_URL%/}"
  if [[ ! "${SERVER_URL}" =~ ^https?://[^[:space:]]+$ ]] || [[ "${SERVER_URL}" == *\"* ]] || [[ "${SERVER_URL}" == *\\* ]]; then
    echo "API URL must start with http:// or https:// and contain no spaces." >&2
    exit 1
  fi

  read -r -s -p "Agent token: " AUTH_TOKEN
  echo
  if [[ ! "${AUTH_TOKEN}" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "Token is empty or contains unsupported characters. Copy the token from the dashboard and try again." >&2
    exit 1
  fi

  LOG_UNIT=""
  LOG_IDENTIFIER=""
  echo
  read -r -p "Collect logs from a systemd unit? [y/N] " ENABLE_LOGS
  if [[ "${ENABLE_LOGS}" =~ ^[Yy]$ ]]; then
    read -r -p "Unit name (for example nginx.service): " LOG_UNIT
    if [[ ! "${LOG_UNIT}" =~ ^[A-Za-z0-9_.@:-]+$ ]]; then
      echo "Invalid systemd unit name." >&2
      exit 1
    fi
  fi

  cat > "${ENV_PATH}" <<EOF
AUTH_TOKEN="${AUTH_TOKEN}"
SERVER_URL="${SERVER_URL}"
SCRAPE_INTERVAL="10s"
CPU_MAX="85"
MEMORY_MAX="90"
DISK_MAX="85"
DISK_PATH="/"
LOG_IDENTIFIER="${LOG_IDENTIFIER}"
LOG_UNIT="${LOG_UNIT}"
LOG_ENVIRONMENT="production"
LOG_CURSOR_PATH="/var/lib/incidentix/agent.cursor"
LOG_WINDOW="2m"
LOG_4XX_MAX="20"
LOG_5XX_MAX="5"
EOF
  chmod 0640 "${ENV_PATH}"
  chown root:incidentix "${ENV_PATH}"
fi

install -m 0755 "${BIN_SRC}" /usr/local/bin/incidentix-agent
install -m 0644 "${SERVICE_SRC}" /etc/systemd/system/incidentix-agent.service

systemctl daemon-reload

chmod 0640 "${ENV_PATH}"
chown root:incidentix "${ENV_PATH}"

systemctl enable --now incidentix-agent
echo
echo "Agent installed and started. Useful commands:"
echo "  sudo systemctl status incidentix-agent"
echo "  sudo journalctl -u incidentix-agent -f"
echo "  sudo systemctl restart incidentix-agent"
echo "Config: ${ENV_PATH}"
