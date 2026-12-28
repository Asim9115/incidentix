package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/jackc/pgx/v5"
)

type EventsRepo struct {
	db *database.DataBase
}

type LogRecord struct {
	ID        string          `json:"id"`
	ServerID  string          `json:"server_id"`
	Timestamp time.Time       `json:"timestamp"`
	Source    string          `json:"source"`
	Service   string          `json:"service"`
	Severity  string          `json:"severity"`
	Message   string          `json:"message"`
	Cursor    string          `json:"cursor"`
	Data      json.RawMessage `json:"data"`
}

type IncidentRecord struct {
	ID          string          `json:"id"`
	ServerID    string          `json:"server_id"`
	Timestamp   time.Time       `json:"timestamp"`
	Type        string          `json:"type"`
	Severity    string          `json:"severity"`
	Data        json.RawMessage `json:"data"`
	Status      string          `json:"status"`
	Fingerprint string          `json:"fingerprint"`
	DetectedAt  time.Time       `json:"detected_at"`
	LastSeenAt  time.Time       `json:"last_seen_at"`
	ResolvedAt  *time.Time      `json:"resolved_at,omitempty"`
}

type IncidentUpsertResult struct {
	ID      string `json:"id"`
	Status  string `json:"status"`
	Created bool   `json:"created"`
}

type LogsFilter struct {
	ServerID string
	Severity string
	Service  string
	Query    string
	Before   time.Time
	Limit    int
}

type IncidentsFilter struct {
	ServerID string
	Status   string
	Severity string
	Limit    int
}

func NewEventsRepo(db *database.DataBase) *EventsRepo {
	return &EventsRepo{db: db}
}

func (r *EventsRepo) InsertLog(ctx context.Context, id, serverID string, ts time.Time, source, service, severity, message, cursor string, data []byte) error {
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO logs (id, server_id, ts, source, service, severity, message, cursor, data)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT DO NOTHING
	`, id, serverID, ts, source, service, severity, message, cursor, data)
	return err
}

func (r *EventsRepo) InsertIncident(ctx context.Context, id, serverID, incidentType, severity, fingerprint string, detectedAt, ts time.Time, data []byte) (*IncidentUpsertResult, error) {
	if detectedAt.IsZero() {
		detectedAt = ts
	}

	if fingerprint == "" {
		_, err := r.db.Pool.Exec(ctx, `
			INSERT INTO incidents (id, server_id, ts, type, severity, status, detected_at, last_seen_at, data)
			VALUES ($1, $2, $3, $4, $5, 'open', $6, $7, $8)
		`, id, serverID, ts, incidentType, severity, detectedAt, ts, data)
		if err != nil {
			return nil, err
		}
		return &IncidentUpsertResult{
			ID:      id,
			Status:  "open",
			Created: true,
		}, nil
	}

	var res IncidentUpsertResult
	err := r.db.Pool.QueryRow(ctx, `
		INSERT INTO incidents (id, server_id, ts, type, severity, status, fingerprint, detected_at, last_seen_at, data)
		VALUES ($1, $2, $3, $4, $5, 'open', $6, $7, $8, $9)
		ON CONFLICT (server_id, fingerprint)
		WHERE status <> 'solved' AND fingerprint IS NOT NULL AND fingerprint <> ''
		DO UPDATE SET
			last_seen_at = NOW(),
			severity = EXCLUDED.severity,
			data = EXCLUDED.data
		RETURNING id, status, (xmax = 0) AS created
	`, id, serverID, ts, incidentType, severity, fingerprint, detectedAt, ts, data).Scan(&res.ID, &res.Status, &res.Created)
	if err != nil {
		return nil, err
	}
	return &res, nil
}

func (r *EventsRepo) GetServerName(ctx context.Context, serverID string) string {
	var name string
	if err := r.db.Pool.QueryRow(ctx, `SELECT name FROM servers WHERE id = $1`, serverID).Scan(&name); err != nil {
		return ""
	}
	return name
}

func (r *EventsRepo) ResolveIncidentByFingerprint(ctx context.Context, serverID, fingerprint string) (*IncidentRecord, error) {
	var inc IncidentRecord
	err := r.db.Pool.QueryRow(ctx, `
		UPDATE incidents
		SET status = 'solved', resolved_at = NOW(), last_seen_at = NOW()
		WHERE server_id = $1 AND fingerprint = $2 AND status <> 'solved'
		RETURNING id, server_id, type, severity, COALESCE(fingerprint, ''), resolved_at
	`, serverID, fingerprint).Scan(&inc.ID, &inc.ServerID, &inc.Type, &inc.Severity, &inc.Fingerprint, &inc.ResolvedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &inc, nil
}

func (r *EventsRepo) ResolveIncidentByID(ctx context.Context, id string) (*IncidentRecord, error) {
	var inc IncidentRecord
	err := r.db.Pool.QueryRow(ctx, `
		UPDATE incidents
		SET status = 'solved', resolved_at = NOW(), last_seen_at = NOW()
		WHERE id = $1 AND status <> 'solved'
		RETURNING id, server_id, type, severity, COALESCE(fingerprint, ''), resolved_at
	`, id).Scan(&inc.ID, &inc.ServerID, &inc.Type, &inc.Severity, &inc.Fingerprint, &inc.ResolvedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &inc, nil
}

func (r *EventsRepo) ListLogs(ctx context.Context, f LogsFilter) ([]LogRecord, error) {
	var conds []string
	var args []any

	if f.ServerID != "" {
		args = append(args, f.ServerID)
		conds = append(conds, fmt.Sprintf("server_id = $%d", len(args)))
	}
	if f.Severity != "" {
		args = append(args, strings.ToLower(f.Severity))
		conds = append(conds, fmt.Sprintf("LOWER(severity) = $%d", len(args)))
	}
	if f.Service != "" {
		args = append(args, f.Service)
		conds = append(conds, fmt.Sprintf("service = $%d", len(args)))
	}
	if f.Query != "" {
		args = append(args, "%"+f.Query+"%")
		conds = append(conds, fmt.Sprintf("message ILIKE $%d", len(args)))
	}
	if !f.Before.IsZero() {
		args = append(args, f.Before)
		conds = append(conds, fmt.Sprintf("ts < $%d", len(args)))
	}

	limit := f.Limit
	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}
	args = append(args, limit)

	query := "SELECT id, server_id, ts, source, service, severity, message, cursor, data FROM logs"
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += fmt.Sprintf(" ORDER BY ts DESC LIMIT $%d", len(args))

	rows, err := r.db.Pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := make([]LogRecord, 0)
	for rows.Next() {
		var entry LogRecord
		var data []byte
		if err := rows.Scan(&entry.ID, &entry.ServerID, &entry.Timestamp, &entry.Source, &entry.Service, &entry.Severity, &entry.Message, &entry.Cursor, &data); err != nil {
			return nil, err
		}
		entry.Data = json.RawMessage(data)
		logs = append(logs, entry)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return logs, nil
}

func (r *EventsRepo) ListIncidents(ctx context.Context, f IncidentsFilter) ([]IncidentRecord, error) {
	var conds []string
	var args []any

	if f.ServerID != "" {
		args = append(args, f.ServerID)
		conds = append(conds, fmt.Sprintf("server_id = $%d", len(args)))
	}
	if f.Status != "" {
		args = append(args, f.Status)
		conds = append(conds, fmt.Sprintf("status = $%d", len(args)))
	}
	if f.Severity != "" {
		args = append(args, strings.ToLower(f.Severity))
		conds = append(conds, fmt.Sprintf("LOWER(severity) = $%d", len(args)))
	}

	limit := f.Limit
	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}
	args = append(args, limit)

	query := "SELECT id, server_id, ts, type, severity, status, COALESCE(fingerprint, ''), COALESCE(detected_at, ts), COALESCE(last_seen_at, ts), resolved_at, data FROM incidents"
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += fmt.Sprintf(" ORDER BY ts DESC LIMIT $%d", len(args))

	rows, err := r.db.Pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	incidents := make([]IncidentRecord, 0)
	for rows.Next() {
		var incident IncidentRecord
		var data []byte
		if err := rows.Scan(
			&incident.ID,
			&incident.ServerID,
			&incident.Timestamp,
			&incident.Type,
			&incident.Severity,
			&incident.Status,
			&incident.Fingerprint,
			&incident.DetectedAt,
			&incident.LastSeenAt,
			&incident.ResolvedAt,
			&data,
		); err != nil {
			return nil, err
		}
		incident.Data = json.RawMessage(data)
		incidents = append(incidents, incident)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return incidents, nil
}

func (r *EventsRepo) GetIncidentByID(ctx context.Context, id string) (*IncidentRecord, error) {
	var incident IncidentRecord
	var data []byte
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, server_id, ts, type, severity, status, COALESCE(fingerprint, ''), COALESCE(detected_at, ts), COALESCE(last_seen_at, ts), resolved_at, data
		FROM incidents
		WHERE id = $1
	`, id).Scan(
		&incident.ID,
		&incident.ServerID,
		&incident.Timestamp,
		&incident.Type,
		&incident.Severity,
		&incident.Status,
		&incident.Fingerprint,
		&incident.DetectedAt,
		&incident.LastSeenAt,
		&incident.ResolvedAt,
		&data,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	incident.Data = json.RawMessage(data)
	return &incident, nil
}

func (r *EventsRepo) DeleteLogsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		DELETE FROM logs
		WHERE id IN (
			SELECT id FROM logs WHERE ts < $1 LIMIT $2
		)
	`, cutoff, batchSize)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (r *EventsRepo) DeleteSolvedIncidentsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		DELETE FROM incidents
		WHERE id IN (
			SELECT id FROM incidents
			WHERE status = 'solved' AND COALESCE(resolved_at, ts) < $1
			LIMIT $2
		)
	`, cutoff, batchSize)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
