package service

import (
	"context"
	"crypto/rand"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
)

type ServersService struct {
	repo *repository.ServerRepo
}

func NewServersService(repo *repository.ServerRepo) *ServersService {
	return &ServersService{
		repo: repo,
	}
}

func (s *ServersService) CreateServer(ctx context.Context, userID, name string, input ServerConfigInput) (*repository.Server, error) {
	cfg, err := ResolveServerConfig(input, nil)
	if err != nil {
		return nil, err
	}

	rawToken := GenerateToken()
	srv := &repository.Server{
		ID:           rand.Text()[:12],
		UserID:       userID,
		Name:         name,
		Token:        rawToken,
		TokenHash:    repository.HashToken(rawToken),
		ServerConfig: cfg,
	}
	if err := s.repo.AddServer(ctx, srv); err != nil {
		return nil, err
	}
	return srv, nil
}

func (s *ServersService) GetAllByUser(ctx context.Context, userID string, heartbeatTimeout time.Duration) ([]repository.Server, error) {
	servers, err := s.repo.GetAllByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	cutoff := time.Now().UTC().Add(-heartbeatTimeout)
	for i := range servers {
		if servers[i].LastSeenAt != nil && servers[i].LastSeenAt.After(cutoff) {
			servers[i].Online = true
		}
	}
	return servers, nil
}

func (s *ServersService) UpdateConfigByUser(ctx context.Context, id, userID string, input ServerConfigInput) (*repository.Server, error) {
	existing, err := s.repo.GetByIDAndUser(ctx, id, userID)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, nil
	}

	cfg, err := ResolveServerConfig(input, &existing.ServerConfig)
	if err != nil {
		return nil, err
	}
	return s.repo.UpdateConfigByUser(ctx, id, userID, cfg)
}

func (s *ServersService) RotateTokenByUser(ctx context.Context, id, userID string) (string, bool, error) {
	rawToken := GenerateToken()
	ok, err := s.repo.RotateTokenByUser(ctx, id, userID, repository.HashToken(rawToken))
	if err != nil || !ok {
		return "", ok, err
	}
	return rawToken, true, nil
}

func (s *ServersService) DeleteByUser(ctx context.Context, id, userID string) (bool, error) {
	return s.repo.DeleteByUser(ctx, id, userID)
}

func (s *ServersService) TouchLastSeen(ctx context.Context, serverID string, totalRAM, totalSpace int64) (int, error) {
	return s.repo.TouchLastSeen(ctx, serverID, totalRAM, totalSpace)
}

func (s *ServersService) ListStaleServers(ctx context.Context, cutoff time.Time) ([]repository.Server, error) {
	return s.repo.ListStaleServers(ctx, cutoff)
}

func GenerateToken() string {
	return "idx-" + rand.Text()
}
