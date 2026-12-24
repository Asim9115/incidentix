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

func (s *ServersService) CreateServer(ctx context.Context, server *repository.Server) error {
	server.ID = rand.Text()[:12]
	rawToken := GenerateToken()
	server.Token = rawToken
	server.TokenHash = repository.HashToken(rawToken)
	return s.repo.AddServer(ctx, server)
}

func (s *ServersService) GetAll(ctx context.Context, heartbeatTimeout time.Duration) ([]repository.Server, error) {
	servers, err := s.repo.GetAll(ctx)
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

func (s *ServersService) TouchLastSeen(ctx context.Context, serverID string) error {
	return s.repo.TouchLastSeen(ctx, serverID)
}

func (s *ServersService) ListStaleServers(ctx context.Context, cutoff time.Time) ([]repository.Server, error) {
	return s.repo.ListStaleServers(ctx, cutoff)
}

func GenerateToken() string {
	return "idx-" + rand.Text()
}
