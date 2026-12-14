package repository

import (
	"context"
	"encoding/json"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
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

func (r *EventsRepo) ResolveIncidentByFingerprint(ctx context.Context, serverID, fingerprint string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		UPDATE incidents
		SET status = 'solved', resolved_at = NOW(), last_seen_at = NOW()
		WHERE server_id = $1 AND fingerprint = $2 AND status <> 'solved'
	`, serverID, fingerprint)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *EventsRepo) ResolveIncidentByID(ctx context.Context, id string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		UPDATE incidents
		SET status = 'solved', resolved_at = NOW(), last_seen_at = NOW()
		WHERE id = $1 AND status <> 'solved'
	`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *EventsRepo) DisplayLogs(ctx context.Context) (*[]LogRecord, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, server_id, ts, source, service, severity, message, cursor, data
		FROM logs
		ORDER BY ts DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var logs []LogRecord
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
	return &logs, nil
}

func (r *EventsRepo) DisplayIncidents(ctx context.Context) (*[]IncidentRecord, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, server_id, ts, type, severity, status, COALESCE(fingerprint, ''), COALESCE(detected_at, ts), COALESCE(last_seen_at, ts), resolved_at, data
		FROM incidents
		ORDER BY ts DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var incidents []IncidentRecord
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
	return &incidents, nil
}
