package repository

import (
	"context"
	"time"

	"github.com/asim9115/incidentix/internal/api/database"
)

type AdminRepo struct {
	db *database.DataBase
}

type Admin struct {
	Id string
	UserName string
	CreatedAt time.Time
}

func NewAdminRepo(db *database.DataBase) *AdminRepo {
	return &AdminRepo{
		db: db,
	}
}

func (r *AdminRepo) GetByToken(ctx context.Context, token string) (*Admin, error) {
	row := r.db.Pool.QueryRow(ctx, 
		`SELECT id, user_name, created_at from admin WHERE token=$1`,
		token,
	)

	var admin Admin
	err := row.Scan(&admin.Id, &admin.UserName, &admin.CreatedAt)
	if err != nil {
		return nil, err
	}

	return &admin, nil
}