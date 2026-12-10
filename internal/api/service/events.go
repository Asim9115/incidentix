package service

import (
	"context"
	"crypto/rand"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
)

type EventsService struct {
	repo *repository.EventsRepo
}

func NewEventsService(repo *repository.EventsRepo) *EventsService {
	return &EventsService{repo: repo}
}

func (s *EventsService) StoreLog(ctx context.Context, serverID string, ts time.Time, source, service, severity, message, cursor string, data []byte) error {
	return s.repo.InsertLog(ctx, rand.Text(), serverID, ts, source, service, severity, message, cursor, data)
}

func (s *EventsService) StoreIncident(ctx context.Context, serverID, incidentType, severity string, data []byte) error {
	return s.repo.InsertIncident(ctx, rand.Text(), serverID, incidentType, severity, time.Now(), data)
}

func (s *EventsService) DisplayLogs(ctx context.Context) (*[]repository.LogRecord, error) {
	return s.repo.DisplayLogs(ctx)
}

func (s *EventsService) DisplayIncidents(ctx context.Context) (*[]repository.IncidentRecord, error) {
	return s.repo.DisplayIncidents(ctx)
}
