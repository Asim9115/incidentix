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

type ServerConfig struct {
	Preset            string  `json:"preset"`
	ScrapeIntervalSec int     `json:"scrape_interval_sec"`
	CPUMax            float64 `json:"cpu_max"`
	MemoryMax         float64 `json:"memory_max"`
	DiskMax           float64 `json:"disk_max"`
	LogWindowSec      int     `json:"log_window_sec"`
	Log4xxMax         int     `json:"log_4xx_max"`
	Log5xxMax         int     `json:"log_5xx_max"`
	ConfigVersion     int     `json:"config_version"`
	DiscordWebhookURL string  `json:"discord_webhook_url"`
}

type Server struct {
	ID          string     `json:"id"`
	UserID      string     `json:"user_id,omitempty"`
	Name        string     `json:"name"`
	Token       string     `json:"-"`
	TokenHash   string     `json:"-"`
	TotalCPU    int64      `json:"total_cpu"`
	TotalMemory int64      `json:"total_ram"`
	TotalSpace  int64      `json:"total_space"`
	LastSeenAt  *time.Time `json:"last_seen_at,omitempty"`
	Online      bool       `json:"online"`
	ServerConfig
}

const serverSelectCols = `id, COALESCE(user_id, ''), name, total_cpu, total_ram, total_space, last_seen_at,
	preset, scrape_interval_sec, cpu_max, memory_max, disk_max, log_window_sec, log_4xx_max, log_5xx_max, config_version, discord_webhook_url`

func scanServer(row pgx.Row, srv *Server) error {
	return row.Scan(
		&srv.ID,
		&srv.UserID,
		&srv.Name,
		&srv.TotalCPU,
		&srv.TotalMemory,
		&srv.TotalSpace,
		&srv.LastSeenAt,
		&srv.Preset,
		&srv.ScrapeIntervalSec,
		&srv.CPUMax,
		&srv.MemoryMax,
		&srv.DiskMax,
		&srv.LogWindowSec,
		&srv.Log4xxMax,
		&srv.Log5xxMax,
		&srv.ConfigVersion,
		&srv.DiscordWebhookURL,
	)
}

func (s *ServerRepo) AddServer(ctx context.Context, srv *Server) error {
	var userID any
	if srv.UserID != "" {
		userID = srv.UserID
	}
	_, err := s.db.Pool.Exec(ctx, `
		INSERT INTO servers (
			id, user_id, name, token_hash, total_cpu, total_ram, total_space,
			preset, scrape_interval_sec, cpu_max, memory_max, disk_max,
			log_window_sec, log_4xx_max, log_5xx_max, config_version, discord_webhook_url
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
	`,
		srv.ID, userID, srv.Name, srv.TokenHash, srv.TotalCPU, srv.TotalMemory, srv.TotalSpace,
		srv.Preset, srv.ScrapeIntervalSec, srv.CPUMax, srv.MemoryMax, srv.DiskMax,
		srv.LogWindowSec, srv.Log4xxMax, srv.Log5xxMax, srv.ConfigVersion, srv.DiscordWebhookURL,
	)
	return err
}

func (s *ServerRepo) GetAllByUser(ctx context.Context, userID string) ([]Server, error) {
	rows, err := s.db.Pool.Query(ctx, `
		SELECT `+serverSelectCols+`
		FROM servers
		WHERE user_id = $1
		ORDER BY name ASC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	servers := make([]Server, 0)
	for rows.Next() {
		var srv Server
		if err := scanServer(rows, &srv); err != nil {
			return nil, err
		}
		servers = append(servers, srv)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return servers, nil
}

func (s *ServerRepo) GetByIDAndUser(ctx context.Context, id, userID string) (*Server, error) {
	row := s.db.Pool.QueryRow(ctx, `
		SELECT `+serverSelectCols+`
		FROM servers
		WHERE id = $1 AND user_id = $2
	`, id, userID)

	var srv Server
	err := scanServer(row, &srv)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &srv, nil
}

func (s *ServerRepo) GetServerByToken(ctx context.Context, token string) (*Server, error) {
	row := s.db.Pool.QueryRow(ctx, `
		SELECT `+serverSelectCols+`
		FROM servers
		WHERE token_hash = $1
	`, HashToken(token))

	var srv Server
	err := scanServer(row, &srv)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &srv, nil
}

func (s *ServerRepo) UpdateConfigByUser(ctx context.Context, id, userID string, cfg ServerConfig) (*Server, error) {
	row := s.db.Pool.QueryRow(ctx, `
		UPDATE servers
		SET preset = $3,
			scrape_interval_sec = $4,
			cpu_max = $5,
			memory_max = $6,
			disk_max = $7,
			log_window_sec = $8,
			log_4xx_max = $9,
			log_5xx_max = $10,
			discord_webhook_url = $11,
			config_version = config_version + 1
		WHERE id = $1 AND user_id = $2
		RETURNING `+serverSelectCols,
		id, userID, cfg.Preset, cfg.ScrapeIntervalSec, cfg.CPUMax, cfg.MemoryMax, cfg.DiskMax,
		cfg.LogWindowSec, cfg.Log4xxMax, cfg.Log5xxMax, cfg.DiscordWebhookURL,
	)

	var srv Server
	err := scanServer(row, &srv)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &srv, nil
}

func (s *ServerRepo) RotateTokenByUser(ctx context.Context, id, userID, tokenHash string) (bool, error) {
	tag, err := s.db.Pool.Exec(ctx, `
		UPDATE servers
		SET token_hash = $3
		WHERE id = $1 AND user_id = $2
	`, id, userID, tokenHash)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (s *ServerRepo) DeleteByUser(ctx context.Context, id, userID string) (bool, error) {
	tag, err := s.db.Pool.Exec(ctx, `
		DELETE FROM servers
		WHERE id = $1 AND user_id = $2
	`, id, userID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (s *ServerRepo) TouchLastSeen(ctx context.Context, serverID string, totalRAM, totalSpace int64) (int, error) {
	var version int
	err := s.db.Pool.QueryRow(ctx, `
		UPDATE servers
		SET last_seen_at = NOW(),
			total_ram = CASE WHEN $2 > 0 THEN $2 ELSE total_ram END,
			total_space = CASE WHEN $3 > 0 THEN $3 ELSE total_space END
		WHERE id = $1
		RETURNING config_version
	`, serverID, totalRAM, totalSpace).Scan(&version)
	if err != nil {
		return 0, err
	}
	return version, nil
}

func (s *ServerRepo) ListStaleServers(ctx context.Context, cutoff time.Time) ([]Server, error) {
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, COALESCE(user_id, ''), name, last_seen_at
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
		if err := rows.Scan(&srv.ID, &srv.UserID, &srv.Name, &srv.LastSeenAt); err != nil {
			return nil, err
		}
		servers = append(servers, srv)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return servers, nil
}
