package service

import (
	"context"
	"crypto/rand"
	"fmt"
	"log"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
)

type alertSender interface {
	SendAlertTo(ctx context.Context, targetURL, userID, message string) error
}

type eventsStore interface {
	InsertLog(ctx context.Context, id, serverID string, ts time.Time, source, service, severity, message, cursor string, data []byte) error
	InsertIncident(ctx context.Context, id, serverID, incidentType, severity, fingerprint string, detectedAt, ts time.Time, data []byte) (*repository.IncidentUpsertResult, error)
	ResolveIncidentByFingerprint(ctx context.Context, serverID, fingerprint string) (*repository.IncidentRecord, error)
	ResolveIncidentByIDForUser(ctx context.Context, id, userID string) (*repository.IncidentRecord, error)
	ResolveIncidentByID(ctx context.Context, id string) (*repository.IncidentRecord, error)
	GetAlertTarget(ctx context.Context, serverID string) repository.AlertTarget
	ListOpenFingerprints(ctx context.Context, serverID string) ([]string, error)
	ListLogs(ctx context.Context, f repository.LogsFilter) ([]repository.LogRecord, error)
	ListIncidents(ctx context.Context, f repository.IncidentsFilter) ([]repository.IncidentRecord, error)
	GetIncidentByIDForUser(ctx context.Context, id, userID string) (*repository.IncidentRecord, error)
	DeleteLogsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error)
	DeleteSolvedIncidentsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error)
}

type EventsService struct {
	repo     eventsStore
	notifier alertSender
}

func NewEventsService(repo eventsStore, notifier alertSender) *EventsService {
	return &EventsService{
		repo:     repo,
		notifier: notifier,
	}
}

func (s *EventsService) StoreLog(ctx context.Context, serverID string, ts time.Time, source, service, severity, message, cursor string, data []byte) error {
	return s.repo.InsertLog(ctx, rand.Text(), serverID, ts, source, service, severity, message, cursor, data)
}

func (s *EventsService) StoreIncident(ctx context.Context, serverID, incidentType, severity, fingerprint string, detectedAt time.Time, data []byte) (*repository.IncidentUpsertResult, error) {
	now := time.Now().UTC()
	if detectedAt.IsZero() {
		detectedAt = now
	}
	res, err := s.repo.InsertIncident(ctx, rand.Text(), serverID, incidentType, severity, fingerprint, detectedAt, now, data)
	if err != nil {
		return nil, err
	}
	if res.Created && s.notifier != nil {
		target := s.repo.GetAlertTarget(ctx, serverID)
		serverLabel := formatServerLabel(serverID, target.ServerName)
		msg := formatOpenIncidentAlert(serverLabel, res.ID, incidentType, severity, detectedAt)
		s.notifyAsync(target.DiscordWebhookURL, target.DiscordUserID, msg)
	}
	return res, nil
}

func (s *EventsService) ResolveIncidentByFingerprint(ctx context.Context, serverID, fingerprint string) (bool, error) {
	inc, err := s.repo.ResolveIncidentByFingerprint(ctx, serverID, fingerprint)
	if err != nil {
		return false, err
	}
	if inc == nil {
		return false, nil
	}
	if s.notifier != nil {
		target := s.repo.GetAlertTarget(ctx, inc.ServerID)
		serverLabel := formatServerLabel(inc.ServerID, target.ServerName)
		s.notifyAsync(target.DiscordWebhookURL, target.DiscordUserID, formatResolvedIncidentAlert(serverLabel, inc))
	}
	return true, nil
}

func (s *EventsService) ResolveIncidentByIDForUser(ctx context.Context, id, userID string) (bool, error) {
	inc, err := s.repo.ResolveIncidentByIDForUser(ctx, id, userID)
	if err != nil {
		return false, err
	}
	if inc == nil {
		return false, nil
	}
	if s.notifier != nil {
		target := s.repo.GetAlertTarget(ctx, inc.ServerID)
		serverLabel := formatServerLabel(inc.ServerID, target.ServerName)
		s.notifyAsync(target.DiscordWebhookURL, target.DiscordUserID, formatResolvedIncidentAlert(serverLabel, inc))
	}
	return true, nil
}

func (s *EventsService) ResolveIncidentByID(ctx context.Context, id string) (bool, error) {
	inc, err := s.repo.ResolveIncidentByID(ctx, id)
	if err != nil {
		return false, err
	}
	if inc == nil {
		return false, nil
	}
	if s.notifier != nil {
		target := s.repo.GetAlertTarget(ctx, inc.ServerID)
		serverLabel := formatServerLabel(inc.ServerID, target.ServerName)
		s.notifyAsync(target.DiscordWebhookURL, target.DiscordUserID, formatResolvedIncidentAlert(serverLabel, inc))
	}
	return true, nil
}

func (s *EventsService) ListOpenFingerprints(ctx context.Context, serverID string) ([]string, error) {
	return s.repo.ListOpenFingerprints(ctx, serverID)
}

func (s *EventsService) ListLogs(ctx context.Context, f repository.LogsFilter) ([]repository.LogRecord, error) {
	return s.repo.ListLogs(ctx, f)
}

func (s *EventsService) ListIncidents(ctx context.Context, f repository.IncidentsFilter) ([]repository.IncidentRecord, error) {
	return s.repo.ListIncidents(ctx, f)
}

func (s *EventsService) GetIncidentByIDForUser(ctx context.Context, id, userID string) (*repository.IncidentRecord, error) {
	return s.repo.GetIncidentByIDForUser(ctx, id, userID)
}

func (s *EventsService) DeleteLogsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	return s.repo.DeleteLogsOlderThan(ctx, cutoff, batchSize)
}

func (s *EventsService) DeleteSolvedIncidentsOlderThan(ctx context.Context, cutoff time.Time, batchSize int) (int64, error) {
	return s.repo.DeleteSolvedIncidentsOlderThan(ctx, cutoff, batchSize)
}

func (s *EventsService) notifyAsync(targetURL, userID, message string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := s.notifier.SendAlertTo(ctx, targetURL, userID, message); err != nil {
			log.Printf("alert webhook failed: %v", err)
		}
	}()
}

func formatServerLabel(serverID, serverName string) string {
	if serverName != "" {
		return fmt.Sprintf("%s (`%s`)", serverName, serverID)
	}
	return fmt.Sprintf("`%s`", serverID)
}

func formatOpenIncidentAlert(serverLabel, id, incidentType, severity string, detectedAt time.Time) string {
	return fmt.Sprintf(
		"🚨 **[OPEN] %s · %s**\nHost: %s\nTime: %s\nID: `%s`",
		severity,
		incidentType,
		serverLabel,
		detectedAt.UTC().Format("2006-01-02 15:04:05 UTC"),
		id,
	)
}

func formatResolvedIncidentAlert(serverLabel string, inc *repository.IncidentRecord) string {
	resolvedAt := time.Now().UTC()
	if inc.ResolvedAt != nil {
		resolvedAt = inc.ResolvedAt.UTC()
	}
	return fmt.Sprintf(
		"✅ **[RESOLVED] %s · %s**\nHost: %s\nTime: %s\nID: `%s`",
		inc.Severity,
		inc.Type,
		serverLabel,
		resolvedAt.Format("2006-01-02 15:04:05 UTC"),
		inc.ID,
	)
}
