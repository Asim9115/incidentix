package repository

import (
	"context"
	"errors"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var ErrDuplicateEmail = errors.New("email already registered")

type User struct {
	ID                string    `json:"id"`
	Email             string    `json:"email"`
	PasswordHash      string    `json:"-"`
	Name              string    `json:"name"`
	Role              string    `json:"role"`
	DiscordUserID     string    `json:"discord_user_id"`
	DiscordWebhookURL string    `json:"discord_webhook_url"`
	CreatedAt         time.Time `json:"created_at"`
}

type UserRepo struct {
	db *database.DataBase
}

func NewUserRepo(db *database.DataBase) *UserRepo {
	return &UserRepo{db: db}
}

func (r *UserRepo) CreateUser(ctx context.Context, user *User) error {
	if user.Role == "" {
		user.Role = "user"
	}
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO users (id, email, password_hash, name, role, discord_user_id, discord_webhook_url)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, user.ID, user.Email, user.PasswordHash, user.Name, user.Role, user.DiscordUserID, user.DiscordWebhookURL)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return ErrDuplicateEmail
		}
		return err
	}
	return nil
}

func (r *UserRepo) GetUserByEmail(ctx context.Context, email string) (*User, error) {
	var u User
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, email, password_hash, name, role, discord_user_id, discord_webhook_url, created_at
		FROM users
		WHERE email = $1
	`, email).Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Name, &u.Role, &u.DiscordUserID, &u.DiscordWebhookURL, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (r *UserRepo) GetUserByID(ctx context.Context, id string) (*User, error) {
	var u User
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, email, password_hash, name, role, discord_user_id, discord_webhook_url, created_at
		FROM users
		WHERE id = $1
	`, id).Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Name, &u.Role, &u.DiscordUserID, &u.DiscordWebhookURL, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (r *UserRepo) SetUserRole(ctx context.Context, id, role string) error {
	_, err := r.db.Pool.Exec(ctx, `UPDATE users SET role = $2 WHERE id = $1`, id, role)
	return err
}

func (r *UserRepo) UpdateUserProfile(ctx context.Context, id, name, discordUserID, discordWebhookURL string) (*User, error) {
	var u User
	err := r.db.Pool.QueryRow(ctx, `
		UPDATE users
		SET name = $2, discord_user_id = $3, discord_webhook_url = $4
		WHERE id = $1
		RETURNING id, email, name, role, discord_user_id, discord_webhook_url, created_at
	`, id, name, discordUserID, discordWebhookURL).Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.DiscordUserID, &u.DiscordWebhookURL, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (r *UserRepo) CreateSession(ctx context.Context, id, userID, tokenHash string, expiresAt time.Time) error {
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO user_sessions (id, user_id, token_hash, expires_at)
		VALUES ($1, $2, $3, $4)
	`, id, userID, tokenHash, expiresAt)
	return err
}

func (r *UserRepo) GetUserBySessionToken(ctx context.Context, rawToken string) (*User, error) {
	var u User
	err := r.db.Pool.QueryRow(ctx, `
		SELECT u.id, u.email, u.name, u.role, u.discord_user_id, u.discord_webhook_url, u.created_at
		FROM user_sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1 AND s.expires_at > NOW()
	`, HashToken(rawToken)).Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.DiscordUserID, &u.DiscordWebhookURL, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (r *UserRepo) DeleteSessionByToken(ctx context.Context, rawToken string) error {
	_, err := r.db.Pool.Exec(ctx, `
		DELETE FROM user_sessions WHERE token_hash = $1
	`, HashToken(rawToken))
	return err
}

func (r *UserRepo) DeleteExpiredSessions(ctx context.Context) (int64, error) {
	tag, err := r.db.Pool.Exec(ctx, `DELETE FROM user_sessions WHERE expires_at < NOW()`)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
