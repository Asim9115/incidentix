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
	serverName string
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

func (s *stubEventsStore) ResolveIncidentByID(_ context.Context, _ string) (*repository.IncidentRecord, error) {
	return s.resolveInc, nil
}

func (s *stubEventsStore) GetServerName(_ context.Context, _ string) string {
	return s.serverName
}

func (s *stubEventsStore) ListLogs(_ context.Context, _ repository.LogsFilter) ([]repository.LogRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) ListIncidents(_ context.Context, _ repository.IncidentsFilter) ([]repository.IncidentRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) GetIncidentByID(_ context.Context, _ string) (*repository.IncidentRecord, error) {
	return nil, nil
}

func (s *stubEventsStore) DeleteLogsOlderThan(_ context.Context, _ time.Time, _ int) (int64, error) {
	return 0, nil
}

func (s *stubEventsStore) DeleteSolvedIncidentsOlderThan(_ context.Context, _ time.Time, _ int) (int64, error) {
	return 0, nil
}

type stubAlertSender struct {
	messages chan string
}

func (s *stubAlertSender) SendAlert(_ context.Context, _, message string) error {
	s.messages <- message
	return nil
}

func TestEventsServiceNotifiesOnlyOnStateTransitions(t *testing.T) {
	store := &stubEventsStore{
		serverName: "prod-api-01",
		upsertRes:  &repository.IncidentUpsertResult{ID: "inc-1", Status: "open", Created: true},
	}
	alerts := &stubAlertSender{messages: make(chan string, 4)}
	svc := NewEventsService(store, alerts)

	// New incident -> fires [OPEN] alert.
	if _, err := svc.StoreIncident(context.Background(), "srv-1", "CPUHigh", "High", "CPUHigh", time.Now().UTC(), nil); err != nil {
		t.Fatalf("StoreIncident: %v", err)
	}
	select {
	case msg := <-alerts.messages:
		if !strings.Contains(msg, "[OPEN]") || !strings.Contains(msg, "prod-api-01") || !strings.Contains(msg, "CPUHigh") {
			t.Fatalf("unexpected open alert: %q", msg)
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
	case msg := <-alerts.messages:
		t.Fatalf("unexpected alert on deduplicated incident: %q", msg)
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
	case msg := <-alerts.messages:
		if !strings.Contains(msg, "[RESOLVED]") || !strings.Contains(msg, "prod-api-01") {
			t.Fatalf("unexpected resolved alert: %q", msg)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for resolved alert")
	}

	// Already resolved -> no alert.
	store.resolveInc = nil
	resolved, err = svc.ResolveIncidentByID(context.Background(), "inc-1")
	if err != nil || resolved {
		t.Fatalf("ResolveIncidentByID = (%v, %v), want (false, nil)", resolved, err)
	}
	select {
	case msg := <-alerts.messages:
		t.Fatalf("unexpected alert when nothing resolved: %q", msg)
	case <-time.After(50 * time.Millisecond):
	}
}
