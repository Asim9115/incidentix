package repository

import (
	"context"
	"errors"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/jackc/pgx/v5"
)

type AdminRepo struct {
	db *database.DataBase
}

type Admin struct {
	Id        string
	UserName  string
	CreatedAt time.Time
}

type DBOverview struct {
	Users         int64 `json:"users"`
	Sessions      int64 `json:"sessions"`
	Servers       int64 `json:"servers"`
	OnlineServers int64 `json:"online_servers"`
	Metrics       int64 `json:"metrics"`
	Logs          int64 `json:"logs"`
	OpenIncidents int64 `json:"open_incidents"`
	Incidents     int64 `json:"incidents"`
	DBSizeBytes   int64 `json:"db_size_bytes"`
}

type AdminUserView struct {
	ID                string    `json:"id"`
	Email             string    `json:"email"`
	Name              string    `json:"name"`
	Role              string    `json:"role"`
	DiscordConfigured bool      `json:"discord_configured"`
	ServerCount       int       `json:"server_count"`
	OpenIncidentCount int       `json:"open_incident_count"`
	CreatedAt         time.Time `json:"created_at"`
}

type AdminServerView struct {
	ID                string     `json:"id"`
	Name              string     `json:"name"`
	OwnerEmail        string     `json:"owner_email"`
	Preset            string     `json:"preset"`
	ConfigVersion     int        `json:"config_version"`
	LastSeenAt        *time.Time `json:"last_seen_at,omitempty"`
	Online            bool       `json:"online"`
	OpenIncidentCount int        `json:"open_incident_count"`
}

type AdminIncidentView struct {
	ID         string     `json:"id"`
	ServerID   string     `json:"server_id"`
	ServerName string     `json:"server_name"`
	OwnerEmail string     `json:"owner_email"`
	Type       string     `json:"type"`
	Severity   string     `json:"severity"`
	Status     string     `json:"status"`
	DetectedAt time.Time  `json:"detected_at"`
	LastSeenAt time.Time  `json:"last_seen_at"`
	ResolvedAt *time.Time `json:"resolved_at,omitempty"`
}

func NewAdminRepo(db *database.DataBase) *AdminRepo {
	return &AdminRepo{
		db: db,
	}
}

func (r *AdminRepo) GetByToken(ctx context.Context, token string) (*Admin, error) {
	row := r.db.Pool.QueryRow(ctx,
		`SELECT id, user_name, created_at FROM admin WHERE token_hash = $1`,
		HashToken(token),
	)

	var admin Admin
	err := row.Scan(&admin.Id, &admin.UserName, &admin.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	return &admin, nil
}

func (r *AdminRepo) GetDBOverview(ctx context.Context, heartbeatTimeout time.Duration) (*DBOverview, error) {
	cutoff := time.Now().UTC().Add(-heartbeatTimeout)
	var out DBOverview
	err := r.db.Pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM users),
			(SELECT COUNT(*) FROM user_sessions WHERE expires_at > NOW()),
			(SELECT COUNT(*) FROM servers),
			(SELECT COUNT(*) FROM servers WHERE last_seen_at IS NOT NULL AND last_seen_at > $1),
			(SELECT COUNT(*) FROM metrics),
			(SELECT COUNT(*) FROM logs),
			(SELECT COUNT(*) FROM incidents WHERE status <> 'solved'),
			(SELECT COUNT(*) FROM incidents),
			pg_database_size(current_database())
	`, cutoff).Scan(
		&out.Users,
		&out.Sessions,
		&out.Servers,
		&out.OnlineServers,
		&out.Metrics,
		&out.Logs,
		&out.OpenIncidents,
		&out.Incidents,
		&out.DBSizeBytes,
	)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *AdminRepo) ListUsers(ctx context.Context) ([]AdminUserView, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT
			u.id,
			u.email,
			u.name,
			u.role,
			(u.discord_webhook_url <> '') AS discord_configured,
			COUNT(DISTINCT s.id) AS server_count,
			COUNT(DISTINCT i.id) FILTER (WHERE i.status <> 'solved') AS open_incident_count,
			u.created_at
		FROM users u
		LEFT JOIN servers s ON s.user_id = u.id
		LEFT JOIN incidents i ON i.server_id = s.id
		GROUP BY u.id
		ORDER BY u.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	users := make([]AdminUserView, 0)
	for rows.Next() {
		var u AdminUserView
		if err := rows.Scan(
			&u.ID, &u.Email, &u.Name, &u.Role, &u.DiscordConfigured,
			&u.ServerCount, &u.OpenIncidentCount, &u.CreatedAt,
		); err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, rows.Err()
}

func (r *AdminRepo) UpdateUserRole(ctx context.Context, id, role string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `UPDATE users SET role = $2 WHERE id = $1`, id, role)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *AdminRepo) DeleteUser(ctx context.Context, id string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `DELETE FROM users WHERE id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *AdminRepo) ListAllServers(ctx context.Context, heartbeatTimeout time.Duration) ([]AdminServerView, error) {
	cutoff := time.Now().UTC().Add(-heartbeatTimeout)
	rows, err := r.db.Pool.Query(ctx, `
		SELECT
			s.id,
			s.name,
			COALESCE(u.email, 'unassigned'),
			s.preset,
			s.config_version,
			s.last_seen_at,
			COUNT(i.id) FILTER (WHERE i.status <> 'solved') AS open_incident_count
		FROM servers s
		LEFT JOIN users u ON u.id = s.user_id
		LEFT JOIN incidents i ON i.server_id = s.id
		GROUP BY s.id, u.email
		ORDER BY s.name ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	servers := make([]AdminServerView, 0)
	for rows.Next() {
		var s AdminServerView
		if err := rows.Scan(
			&s.ID, &s.Name, &s.OwnerEmail, &s.Preset, &s.ConfigVersion,
			&s.LastSeenAt, &s.OpenIncidentCount,
		); err != nil {
			return nil, err
		}
		if s.LastSeenAt != nil && s.LastSeenAt.After(cutoff) {
			s.Online = true
		}
		servers = append(servers, s)
	}
	return servers, rows.Err()
}

func (r *AdminRepo) ForceDeleteServer(ctx context.Context, id string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `DELETE FROM servers WHERE id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *AdminRepo) ListAllIncidents(ctx context.Context, limit int) ([]AdminIncidentView, error) {
	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}
	rows, err := r.db.Pool.Query(ctx, `
		SELECT
			i.id,
			i.server_id,
			s.name,
			COALESCE(u.email, 'unassigned'),
			i.type,
			i.severity,
			i.status,
			COALESCE(i.detected_at, i.ts),
			COALESCE(i.last_seen_at, i.ts),
			i.resolved_at
		FROM incidents i
		JOIN servers s ON s.id = i.server_id
		LEFT JOIN users u ON u.id = s.user_id
		ORDER BY i.ts DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	incidents := make([]AdminIncidentView, 0)
	for rows.Next() {
		var inc AdminIncidentView
		if err := rows.Scan(
			&inc.ID, &inc.ServerID, &inc.ServerName, &inc.OwnerEmail,
			&inc.Type, &inc.Severity, &inc.Status,
			&inc.DetectedAt, &inc.LastSeenAt, &inc.ResolvedAt,
		); err != nil {
			return nil, err
		}
		incidents = append(incidents, inc)
	}
	return incidents, rows.Err()
}
