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
	ID        string          `json:"id"`
	ServerID  string          `json:"server_id"`
	Timestamp time.Time       `json:"timestamp"`
	Type      string          `json:"type"`
	Severity  string          `json:"severity"`
	Data      json.RawMessage `json:"data"`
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

func (r *EventsRepo) InsertIncident(ctx context.Context, id, serverID, incidentType, severity string, ts time.Time, data []byte) error {
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO incidents (id, server_id, ts, type, severity, data)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, id, serverID, ts, incidentType, severity, data)
	return err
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
		SELECT id, server_id, ts, type, severity, data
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
		if err := rows.Scan(&incident.ID, &incident.ServerID, &incident.Timestamp, &incident.Type, &incident.Severity, &data); err != nil {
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
