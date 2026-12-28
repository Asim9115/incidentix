# Incidentix

Incidentix is a lightweight Linux server monitoring and incident alerting system. A Go agent (`cmd/agent`) collects host CPU, memory, and disk metrics plus `systemd`/`journald` logs, detects threshold breaches and HTTP error bursts, and ships telemetry to a Go API (`cmd/api`) backed by PostgreSQL with Discord webhook alerts and a React console (`web/incidentix-frontend`).

---

## Features

- **Host & log telemetry:** Samples CPU, RAM, and disk usage and streams `journalctl -f -o json` entries with atomic cursor persistence and contiguous delivery retries.
- **Server-driven thresholds & presets:** Configure `standard`, `strict`, `relaxed`, or `custom` thresholds in the UI; agents sync config at boot and hot-reload whenever `config_version` changes on heartbeats.
- **Incident lifecycle & deduplication:** Deduplicates active incidents by fingerprint, captures top-5 processes on CPU/memory spikes, expires time-windowed log bursts, and detects missing heartbeats (`HOST_UNREACHABLE`).
- **Multi-user & Admin panel:** Email/password auth with SHA-256 hashed session tokens, `ALLOW_SIGNUP` toggle, tenant-isolated server views, per-user Discord webhooks, and a role-gated `/admin` panel.
- **Production hardening:** SHA-256 hashed agent tokens, SSRF-guarded Discord webhooks, per-IP in-memory rate limiting, request body limits, `/healthz` + `/readyz`, and automated retention cleanup.

---

## Repository Layout

```text
cmd/
  agent/                   Linux monitoring agent
  api/                     HTTP API & background monitors
internal/
  agent/                   Collectors, detectors, journald reader, transport client
  api/
    config/                Env configuration loader
    database/              pgxpool setup & embedded SQL migrations (0000001–0000007)
    handler/               REST handlers
    middleware/            Bearer auth, user/admin auth, CORS, rate limit, body limit
    repository/            PostgreSQL queries
    router/                Gin router & route groups
    service/               Auth, presets, incident/alerting, heartbeat monitor, retention
    webhook/               Discord webhook client
packaging/
  incidentix-agent.service systemd unit for monitored VMs
  incidentix-api.service   systemd unit for non-Docker API hosts
  install.sh               Agent installer script
tools/
  log-test-server/         Local synthetic journald log emitter for dev testing
web/
  incidentix-frontend/     React + Vite + Tailwind CSS + RTK Query dashboard
```

---

## Quick Local Setup (Full Stack)

### Prerequisites
- Go `1.26+`
- Docker & Docker Compose
- Node.js `20+` & npm
- Linux `systemd`/`journalctl` + `logger` (for local journald log testing)

### 1. Configure `.env`

```bash
cp .env.example .env
```

Edit `.env` for local Docker Compose:
- Set `POSTGRES_PASSWORD` and matching password in `POSTGRES_URL` (keep `@database:5432` when running API inside Docker Compose).
- Set `ADMIN_API_KEY` (any random string locally, e.g. `openssl rand -hex 32`).
- Set `ADMIN_EMAIL` (optional) and `ALLOW_SIGNUP=true` (or keep `false` and use `ADMIN_API_KEY`).

### 2. Run everything with one script

```bash
./test-all.sh
```

This starts PostgreSQL + the Go API (`docker compose up -d --build`), ensures a dev admin account (`dev@incidentix.local` / `password123`) and server token exist, runs `tools/log-test-server` (emitting synthetic `500` logs to `journald`), starts `cmd/agent`, and launches the frontend at `http://localhost:5173`.

### Or run services manually

```bash
# Terminal 1: Postgres + API
docker compose up --build

# Terminal 2: Frontend (proxies /v1 to 127.0.0.1:8080)
cd web/incidentix-frontend && npm install && npm run dev

# Terminal 3: Agent (after creating a server in the UI to get AUTH_TOKEN)
AUTH_TOKEN="idx-..." SERVER_URL="http://127.0.0.1:8080" LOG_UNIT="your-app.service" go run ./cmd/agent
```

---

## Production Deployment (EC2 + Vercel)

### 1. Backend on AWS EC2 (Docker Compose + Caddy)

1. Provision an Ubuntu EC2 instance (`t4g.small` / `t3.small`, or `t3.micro` with swap) with Docker, Compose, and Caddy installed.
2. **Security Group:** Allow inbound `443/tcp` (anywhere) and `22/tcp` (your IP only). Keep `8080` and `5432` closed.
3. Configure `.env` from `.env.example`:
   - Generate strong `ADMIN_API_KEY` and `POSTGRES_PASSWORD` (`openssl rand -hex 32`).
   - Set `POSTGRES_URL=postgres://postgres:<password>@database:5432/incidentix?sslmode=disable`.
   - Set `CORS_ALLOWED_ORIGINS=https://incidentix.vercel.app` (or your frontend origin).
   - Set `ALLOW_SIGNUP=false` for invite-only / admin-created accounts.
4. Start the stack:
   ```bash
   docker compose up -d --build
   ```
5. Put Caddy in front on `:443`:
   ```caddy
   api.your-domain.com {
       reverse_proxy 127.0.0.1:8080
   }
   ```
6. Verify health:
   ```bash
   curl -fsS https://api.your-domain.com/readyz
   ```
7. If `ALLOW_SIGNUP=false`, create your first admin account:
   ```bash
   curl -X POST https://api.your-domain.com/v1/admin/users \
     -H "Authorization: Bearer $ADMIN_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{"email":"you@example.com","password":"strong-password","name":"Admin","role":"admin"}'
   ```

### 2. Frontend on Vercel

- Set **Root Directory** to `web/incidentix-frontend`.
- Set environment variable `VITE_API_BASE_URL=https://api.your-domain.com`.
- `web/incidentix-frontend/vercel.json` handles SPA route rewrites.

### 3. Monitored Linux VMs (Agent)

Build the static Linux binary:

```bash
make build-agent
```

Copy `bin/incidentix-agent` and `packaging/` to the target VM and install as a `systemd` service:

```bash
sudo ./packaging/install.sh ./bin/incidentix-agent
```

Create `/etc/incidentix/agent.env` (`chmod 640`, owned by `root:incidentix`) using `agent.env.example`:

```dotenv
AUTH_TOKEN="idx-..."
SERVER_URL="https://api.your-domain.com"
LOG_UNIT="your-app.service"
LOG_ENVIRONMENT="production"
LOG_CURSOR_PATH="/var/lib/incidentix/agent.cursor"
```

Then start the agent:

```bash
sudo systemctl enable --now incidentix-agent
sudo systemctl status incidentix-agent
```

> **Note:** Scope `LOG_UNIT` / `LOG_IDENTIFIER` strictly to your application service. `cmd/agent` rejects `incidentix-agent` and `incidentix-api` units to prevent self-log feedback loops.

---

## Environment Variables

### API (`.env` / [`.env.example`](.env.example))

| Variable | Default | Description |
|---|---|---|
| `POSTGRES_URL` | *(required)* | PostgreSQL connection string (`@database:5432` in Compose) |
| `ADMIN_API_KEY` | `""` | Bearer token for `/v1/admin/*` CLI/bootstrap access |
| `ADMIN_EMAIL` | `""` | Email auto-promoted to `admin` on signup/login |
| `ALLOW_SIGNUP` | `false` | Enables `POST /v1/auth/signup` and UI signup tab |
| `CORS_ALLOWED_ORIGINS` | `https://incidentix.vercel.app` | Comma-separated allowed browser origins |
| `LISTEN_ADDR` | `127.0.0.1:8080` | HTTP bind address (`:8080` inside Docker) |
| `GIN_MODE` | `release` | Gin runtime mode |
| `HEARTBEAT_TIMEOUT` | `90s` | Silence duration before opening `HOST_UNREACHABLE` |
| `RETENTION_METRICS_DAYS` | `14` | Metric retention window |
| `RETENTION_LOGS_DAYS` | `14` | Log retention window |
| `RETENTION_INCIDENTS_DAYS` | `90` | Solved incident retention window |
| `DISCORD_WEBHOOK_URL` | `""` | Optional global fallback Discord webhook |
| `DISCORD_USER_ID` | `""` | Optional fallback Discord user ID mention |

### Agent (`agent.env` / [`agent.env.example`](agent.env.example))

| Variable | Default | Description |
|---|---|---|
| `AUTH_TOKEN` | *(required)* | Server bearer token (`idx-...`) |
| `SERVER_URL` | `http://127.0.0.1:8080` | Base URL of the Incidentix API |
| `DISK_PATH` | `/` | Filesystem mount path to monitor |
| `LOG_IDENTIFIER` | `""` | `journalctl -t <id>` filter |
| `LOG_UNIT` | `""` | `journalctl -u <unit>` filter |
| `LOG_ENVIRONMENT` | `production` | Environment label attached to normalized logs |
| `LOG_CURSOR_PATH` | `.incidentix.cursor` | Cursor file path (`/var/lib/incidentix/agent.cursor` in systemd) |
| `SCRAPE_INTERVAL` | `10s` | Fallback scrape interval before server sync |
| `CPU_MAX` / `MEMORY_MAX` / `DISK_MAX` | `85` / `90` / `85` | Fallback metric thresholds before server sync |
| `LOG_WINDOW` / `LOG_4XX_MAX` / `LOG_5XX_MAX` | `2m` / `20` / `5` | Fallback log burst rules before server sync |

---

## API Routes

### Public & Health
- `GET /healthz`, `GET /readyz`
- `GET /v1/auth/options`, `POST /v1/auth/signup`, `POST /v1/auth/login`

### Agent (`Authorization: Bearer <server-token>`)
- `GET /v1/agents/config` — fetch active thresholds and open incident fingerprints
- `POST /v1/agents/metrics` — ingest metric sample and receive `config_version`
- `POST /v1/agents/logs` — ingest normalized journal entry
- `POST /v1/incidents`, `POST /v1/incidents/resolve` — open/dedupe or resolve incident

### User (`Authorization: Bearer <session-token>`)
- `POST /v1/auth/logout`, `GET /v1/auth/me`, `PATCH /v1/auth/me`, `POST /v1/auth/test-webhook`
- `GET /v1/servers`, `POST /v1/agents/server`, `PATCH /v1/servers/:id/config`, `POST /v1/servers/:id/rotate-token`, `DELETE /v1/servers/:id`
- `GET /v1/metrics`, `GET /v1/logs`, `GET /v1/incidents`, `GET /v1/incidents/:id`, `POST /v1/incidents/:id/resolve`

### Admin (`role=admin` session or `ADMIN_API_KEY`)
- `GET /v1/admin/overview`, `POST /v1/admin/retention/run`
- `GET /v1/admin/users`, `POST /v1/admin/users`, `PATCH /v1/admin/users/:id/role`, `DELETE /v1/admin/users/:id`
- `GET /v1/admin/servers`, `DELETE /v1/admin/servers/:id`
- `GET /v1/admin/incidents`, `POST /v1/admin/incidents/:id/resolve`

---

## Testing & Builds

```bash
make vet
make test          # runs go test -short ./...
make build         # builds bin/incidentix-api and bin/incidentix-agent

# Frontend build
cd web/incidentix-frontend && npm run build
```
