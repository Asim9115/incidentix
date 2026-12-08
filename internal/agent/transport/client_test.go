package transport

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/asim9115/incidentix/internal/agent/collector"
)

func TestSendMetrics(t *testing.T) {
	authToken := "test-secret-token"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {

		// Check HTTP method
		if r.Method != http.MethodPost {
			t.Errorf("expected POST, got %s", r.Method)
		}

		// Check endpoint
		if r.URL.Path != "/v1/agents/metrics" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}

		// Check authorization
		expectedAuth := "Bearer " + authToken
		if got := r.Header.Get("Authorization"); got != expectedAuth {
			t.Errorf("expected authorization %q, got %q", expectedAuth, got)
		}

		// Check content type
		if got := r.Header.Get("Content-Type"); got != "application/json" {
			t.Errorf("unexpected content type: %s", got)
		}

		// Check response
		w.WriteHeader(http.StatusAccepted)
	}))

	defer server.Close()

	client := New(server.URL, authToken)

	metrics := collector.Metrics{}

	err := client.SendMetrics(context.Background(), metrics)

	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
}

func TestSendIncident(t *testing.T) {
	authToken := "test-secret-token"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("expected POST, got %s", r.Method)
		}
		if r.URL.Path != "/v1/incidents" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "Bearer "+authToken {
			t.Errorf("expected authorization bearer token, got %q", got)
		}
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	client := New(server.URL, authToken)
	err := client.SendIncident(context.Background(), Incident{
		Type:     "CPUHigh",
		Severity: "High",
		Metrics:  []collector.Metrics{{}},
	})
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
}
