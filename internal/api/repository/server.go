package repository

import (
	"context"
	"errors"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/jackc/pgx/v5"
)

type ServerRepo struct {
	db *database.DataBase
}

func NewServerRepo(db *database.DataBase) *ServerRepo {
	return &ServerRepo{
		db: db,
	}
}

type Server struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Token       string     `json:"-"`
	TokenHash   string     `json:"-"`
	TotalCPU    int        `json:"total_cpu"`
	TotalMemory int        `json:"total_ram"`
	TotalSpace  int        `json:"total_space"`
	LastSeenAt  *time.Time `json:"last_seen_at,omitempty"`
	Online      bool       `json:"online"`
}

func (s *ServerRepo) AddServer(ctx context.Context, srv *Server) error {
	_, err := s.db.Pool.Exec(ctx, `INSERT INTO servers (id, name, token_hash, total_cpu, total_ram, total_space)
	VALUES ($1, $2, $3, $4, $5, $6)`, srv.ID, srv.Name, srv.TokenHash, srv.TotalCPU, srv.TotalMemory, srv.TotalSpace)
	return err
}

func (s *ServerRepo) GetServerByName(ctx context.Context, name string) (*Server, error) {
	row := s.db.Pool.QueryRow(ctx, `SELECT id, name, total_cpu, total_ram, total_space, last_seen_at
	FROM servers WHERE name = $1`, name)

	var server Server
	err := row.Scan(
		&server.ID,
		&server.Name,
		&server.TotalCPU,
		&server.TotalMemory,
		&server.TotalSpace,
		&server.LastSeenAt,
	)
	if err != nil {
		return nil, err
	}

	return &server, nil
}

func (s *ServerRepo) GetAll(ctx context.Context) ([]Server, error) {
	rows, err := s.db.Pool.Query(ctx, `SELECT id, name, total_cpu, total_ram, total_space, last_seen_at FROM servers ORDER BY name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	servers := make([]Server, 0)
	for rows.Next() {
		var server Server
		if err := rows.Scan(
			&server.ID, &server.Name, &server.TotalCPU, &server.TotalMemory, &server.TotalSpace, &server.LastSeenAt,
		); err != nil {
			return nil, err
		}
		servers = append(servers, server)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return servers, nil
}

func (s *ServerRepo) GetServerByToken(ctx context.Context, token string) (*Server, error) {
	row := s.db.Pool.QueryRow(ctx, `SELECT id, name, total_cpu, total_ram, total_space, last_seen_at
	FROM servers WHERE token_hash = $1`, HashToken(token))

	var server Server
	err := row.Scan(&server.ID, &server.Name, &server.TotalCPU, &server.TotalMemory, &server.TotalSpace, &server.LastSeenAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	return &server, nil
}

func (s *ServerRepo) TouchLastSeen(ctx context.Context, serverID string) error {
	_, err := s.db.Pool.Exec(ctx, `UPDATE servers SET last_seen_at = NOW() WHERE id = $1`, serverID)
	return err
}

func (s *ServerRepo) ListStaleServers(ctx context.Context, cutoff time.Time) ([]Server, error) {
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, name, last_seen_at
		FROM servers
		WHERE last_seen_at IS NOT NULL AND last_seen_at < $1
	`, cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var servers []Server
	for rows.Next() {
		var srv Server
		if err := rows.Scan(&srv.ID, &srv.Name, &srv.LastSeenAt); err != nil {
			return nil, err
		}
		servers = append(servers, srv)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return servers, nil
}
