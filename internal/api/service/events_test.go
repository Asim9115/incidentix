package service

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
)

type stubEventsStore struct {
	upsertRes  *repository.IncidentUpsertResult
	resolveInc *repository.IncidentRecord
	target     repository.AlertTarget
}

func (s *stubEventsStore) InsertLog(_ context.Context, _, _ string, _ time.Time, _, _, _, _, _ string, _ []byte) error {
	return nil
}

func (s *stubEventsStore) InsertIncident(_ context.Context, _, _, _, _, _ string, _, _ time.Time, _ []byte) (*repository.IncidentUpsertResult, error) {
	return s.upsertRes, nil
}

func (s *stubEventsStore) ResolveIncidentByFingerprint(_ context.Context, _, _ string) (*repository.IncidentRecord, error) {
	return s.resolveInc, nil
}

func (s *stubEventsStore) ResolveIncidentByIDForUser(_ context.Context, _, _ string) (*repository.IncidentRecord, error) {
	return s.resolveInc, nil
}

func (s *stubEventsStore) ResolveIncidentByID(_ context.Context, _ string) (*repository.IncidentRecord, error) {
	return s.resolveInc, nil
}

func (s *stubEventsStore) GetAlertTarget(_ context.Context, _ string) repository.AlertTarget {
	return s.target
}

func (s *stubEventsStore) ListOpenFingerprints(_ context.Context, _ string) ([]string, error) {
	return nil, nil
}

func (s *stubEventsStore) ListLogs(_ context.Context, _ repository.LogsFilter) ([]repository.LogRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) ListIncidents(_ context.Context, _ repository.IncidentsFilter) ([]repository.IncidentRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) GetIncidentByIDForUser(_ context.Context, _, _ string) (*repository.IncidentRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) DeleteLogsOlderThan(_ context.Context, _ time.Time, _ int) (int64, error) {
	return 0, nil
}

func (s *stubEventsStore) DeleteSolvedIncidentsOlderThan(_ context.Context, _ time.Time, _ int) (int64, error) {
	return 0, nil
}

type sentAlert struct {
	targetURL string
	userID    string
	message   string
}

type stubAlertSender struct {
	alerts chan sentAlert
}

func (s *stubAlertSender) SendAlertTo(_ context.Context, targetURL, userID, message string) error {
	s.alerts <- sentAlert{targetURL: targetURL, userID: userID, message: message}
	return nil
}

func TestEventsServiceNotifiesOnlyOnStateTransitions(t *testing.T) {
	store := &stubEventsStore{
		target: repository.AlertTarget{
			ServerName:        "prod-api-01",
			DiscordWebhookURL: "https://discord.com/api/webhooks/1/abc",
			DiscordUserID:     "777",
		},
		upsertRes: &repository.IncidentUpsertResult{ID: "inc-1", Status: "open", Created: true},
	}
	alerts := &stubAlertSender{alerts: make(chan sentAlert, 4)}
	svc := NewEventsService(store, alerts)

	// New incident -> fires [OPEN] alert to server owner's webhook.
	if _, err := svc.StoreIncident(context.Background(), "srv-1", "CPUHigh", "High", "CPUHigh", time.Now().UTC(), nil); err != nil {
		t.Fatalf("StoreIncident: %v", err)
	}
	select {
	case got := <-alerts.alerts:
		if got.targetURL != "https://discord.com/api/webhooks/1/abc" || got.userID != "777" {
			t.Fatalf("unexpected alert target: %+v", got)
		}
		if !strings.Contains(got.message, "[OPEN]") || !strings.Contains(got.message, "prod-api-01") || !strings.Contains(got.message, "CPUHigh") {
			t.Fatalf("unexpected open alert: %q", got.message)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for open alert")
	}

	// Deduplicated incident -> must NOT fire another alert.
	store.upsertRes = &repository.IncidentUpsertResult{ID: "inc-1", Status: "open", Created: false}
	if _, err := svc.StoreIncident(context.Background(), "srv-1", "CPUHigh", "High", "CPUHigh", time.Now().UTC(), nil); err != nil {
		t.Fatalf("StoreIncident dedupe: %v", err)
	}
	select {
	case got := <-alerts.alerts:
		t.Fatalf("unexpected alert on deduplicated incident: %+v", got)
	case <-time.After(50 * time.Millisecond):
	}

	// Resolve -> fires [RESOLVED] alert.
	now := time.Now().UTC()
	store.resolveInc = &repository.IncidentRecord{
		ID:         "inc-1",
		ServerID:   "srv-1",
		Type:       "CPUHigh",
		Severity:   "High",
		ResolvedAt: &now,
	}
	resolved, err := svc.ResolveIncidentByFingerprint(context.Background(), "srv-1", "CPUHigh")
	if err != nil || !resolved {
		t.Fatalf("ResolveIncidentByFingerprint = (%v, %v), want (true, nil)", resolved, err)
	}
	select {
	case got := <-alerts.alerts:
		if !strings.Contains(got.message, "[RESOLVED]") || !strings.Contains(got.message, "prod-api-01") {
			t.Fatalf("unexpected resolved alert: %q", got.message)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for resolved alert")
	}

	// Already resolved -> no alert.
	store.resolveInc = nil
	resolved, err = svc.ResolveIncidentByIDForUser(context.Background(), "inc-1", "usr-1")
	if err != nil || resolved {
		t.Fatalf("ResolveIncidentByIDForUser = (%v, %v), want (false, nil)", resolved, err)
	}
	select {
	case got := <-alerts.alerts:
		t.Fatalf("unexpected alert when nothing resolved: %+v", got)
	case <-time.After(50 * time.Millisecond):
	}
}
