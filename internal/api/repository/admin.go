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
