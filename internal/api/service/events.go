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

func (s *EventsService) StoreIncident(ctx context.Context, serverID, incidentType, severity, fingerprint string, detectedAt time.Time, data []byte) (*repository.IncidentUpsertResult, error) {
	return s.repo.InsertIncident(ctx, rand.Text(), serverID, incidentType, severity, fingerprint, detectedAt, time.Now().UTC(), data)
}

func (s *EventsService) ResolveIncidentByFingerprint(ctx context.Context, serverID, fingerprint string) (bool, error) {
	return s.repo.ResolveIncidentByFingerprint(ctx, serverID, fingerprint)
}

func (s *EventsService) ResolveIncidentByID(ctx context.Context, id string) (bool, error) {
	return s.repo.ResolveIncidentByID(ctx, id)
}

func (s *EventsService) ListLogs(ctx context.Context, f repository.LogsFilter) ([]repository.LogRecord, error) {
	return s.repo.ListLogs(ctx, f)
}

func (s *EventsService) ListIncidents(ctx context.Context, f repository.IncidentsFilter) ([]repository.IncidentRecord, error) {
	return s.repo.ListIncidents(ctx, f)
}

func (s *EventsService) GetIncidentByID(ctx context.Context, id string) (*repository.IncidentRecord, error) {
	return s.repo.GetIncidentByID(ctx, id)
}

func (s *EventsService) DeleteLogsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	return s.repo.DeleteLogsOlderThan(ctx, cutoff, batchSize)
}

func (s *EventsService) DeleteSolvedIncidentsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	return s.repo.DeleteSolvedIncidentsOlderThan(ctx, cutoff, batchSize)
}
