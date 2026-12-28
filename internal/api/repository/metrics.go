package repository

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
)

type MetricsRepo struct {
	db *database.DataBase
}

type Metrics struct {
	ID       string    `json:"id"`
	ServerID string    `json:"server_id"`
	CPU      float64   `json:"cpu"`
	RAM      float64   `json:"ram"`
	SPACE    float64   `json:"space"`
	TS       time.Time `json:"ts"`
}

type MetricsFilter struct {
	UserID   string
	ServerID string
	From     time.Time
	To       time.Time
	Limit    int
}

func NewMetricsRepo(db *database.DataBase) *MetricsRepo {
	return &MetricsRepo{db: db}
}

func (r *MetricsRepo) Insert(ctx context.Context, id, serverID string, cpu, ram, space float64, ts time.Time) error {
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO metrics (id, server_id, ts, cpu, ram, space)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, id, serverID, ts, cpu, ram, space)
	return err
}

func (r *MetricsRepo) List(ctx context.Context, f MetricsFilter) ([]Metrics, error) {
	var conds []string
	var args []any

	if f.UserID != "" {
		args = append(args, f.UserID)
		conds = append(conds, fmt.Sprintf("s.user_id = $%d", len(args)))
	}
	if f.ServerID != "" {
		args = append(args, f.ServerID)
		conds = append(conds, fmt.Sprintf("m.server_id = $%d", len(args)))
	}
	if !f.From.IsZero() {
		args = append(args, f.From)
		conds = append(conds, fmt.Sprintf("m.ts >= $%d", len(args)))
	}
	if !f.To.IsZero() {
		args = append(args, f.To)
		conds = append(conds, fmt.Sprintf("m.ts <= $%d", len(args)))
	}

	limit := f.Limit
	if limit <= 0 {
		limit = 200
	}
	if limit > 1000 {
		limit = 1000
	}
	args = append(args, limit)

	query := "SELECT m.id, m.server_id, m.cpu, m.ram, m.space, m.ts FROM metrics m JOIN servers s ON s.id = m.server_id"
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += fmt.Sprintf(" ORDER BY m.ts DESC LIMIT $%d", len(args))

	rows, err := r.db.Pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	metrics := make([]Metrics, 0)
	for rows.Next() {
		var m Metrics
		if err := rows.Scan(&m.ID, &m.ServerID, &m.CPU, &m.RAM, &m.SPACE, &m.TS); err != nil {
			return nil, err
		}
		metrics = append(metrics, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return metrics, nil
}

func (r *MetricsRepo) DeleteOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		DELETE FROM metrics
		WHERE id IN (
			SELECT id FROM metrics WHERE ts < $1 LIMIT $2
		)
	`, cutoff, batchSize)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
