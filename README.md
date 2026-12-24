# Incidentix

Incidentix is an early-stage Linux monitoring and incident investigation project. A Go agent collects host metrics and journal logs, evaluates local rules, and sends metrics, logs, and detected incidents to a Go API backed by PostgreSQL.

The AI investigation workflow is planned. The current API does not yet provide the command queue, evidence request loop, or investigation report described in the original product direction.

## Current flow

1. The agent samples CPU, memory, and disk metrics.
2. The agent can read and normalize matching system journal entries, retaining a local journal cursor.
3. Local metric and log rules detect incidents.
4. The agent sends metrics, normalized log entries, and incidents to the API using bearer-token authentication.
5. The API stores metrics, logs, and incidents in PostgreSQL.

The agent runs locally and calls the API outbound. Log collection should be scoped to the application being monitored; collecting the agent or API's own logs can feed generated request and agent logs back into the collector.

## API routes

Agent ingestion routes require `Authorization: Bearer <token>`:

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/v1/agents/server` | Register a server and obtain its token |
| `POST` | `/v1/agents/metrics` | Store a metric sample |
| `POST` | `/v1/agents/logs` | Store one normalized journal entry |
| `POST` | `/v1/incidents` | Store a detected incident |

The following unauthenticated `GET` routes currently return all matching rows for local debugging. They are temporary and should be removed after the ingestion path is verified; they are not intended as production query APIs.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/v1/agents/metrics/all` | Inspect stored metric samples |
| `GET` | `/v1/agents/logs/all` | Inspect stored log entries |
| `GET` | `/v1/incidents/all` | Inspect stored incidents |

These debug routes currently have no pagination and can return an unbounded response. Do not expose them to an untrusted network.

## Repository layout

```text
cmd/
  agent/       agent executable
  api/         API executable
internal/
  agent/
    application/  agent run loop and rolling windows
    collector/    CPU, memory, and disk collection
    detector/     metric and log rules
    transport/    outbound metrics, logs, and incident requests
  api/
    database/     PostgreSQL setup and migrations
    handler/      HTTP handlers
    repository/   database access
    service/      application services
tools/
  log-test-server/  temporary synthetic journal/API test helper
```

## Development

Start the API:

```bash
go run ./cmd/api/main.go
```

Start the agent in a separate terminal:

```bash
go run ./cmd/agent/main.go
```

The API uses PostgreSQL configuration from the environment. Configure the agent with the API URL, registered server token, and intended journal source. Check `cmd/api/main.go` and `cmd/agent/main.go` for the current configuration names and defaults.

The temporary synthetic log test helper is in `tools/log-test-server`. It is intended for local testing, not deployment. Confirm its supported routes against the agent before using it as the ingestion target: the current helper does not implement the agent's `/v1/agents/logs` route.

## Implementation status

- [x] CPU, memory, and disk sampling
- [x] Metric rule evaluation and rolling metric window
- [x] Journal reading, parsing, normalization, and local cursor persistence
- [x] Log rule evaluation and rolling log window
- [x] Bearer-token authenticated metric, log, and incident ingestion routes
- [x] PostgreSQL persistence and migrations for metrics, logs, and incidents
- [x] Temporary `/all` debug routes for inspecting stored data
- [ ] Reliable log delivery with cursor advancement only after successful API persistence
- [ ] Prevent self-generated agent/API logs from entering the monitored source
- [ ] Align the temporary log test helper with the agent's log ingestion route
- [ ] Incident identity, lifecycle, deduplication across restarts, and resolution persistence
- [ ] AI investigation worker, evidence command queue, and report generation
- [ ] Production query APIs, access controls, pagination, and retention policies
- [ ] Dashboard and installation workflow

See [docs/progress.md](docs/progress.md) for the latest review notes and recommended next steps.
