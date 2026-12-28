package transport

import (
	"context"
	"encoding/json"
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

	_, err := client.SendMetrics(context.Background(), metrics)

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

func TestResolveIncident(t *testing.T) {
	authToken := "test-secret-token"
	status := http.StatusOK

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("expected POST, got %s", r.Method)
		}
		if r.URL.Path != "/v1/incidents/resolve" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "Bearer "+authToken {
			t.Errorf("expected authorization bearer token, got %q", got)
		}
		var body map[string]string
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Fatalf("decode body: %v", err)
		}
		if body["fingerprint"] != "CPUHigh" {
			t.Errorf("fingerprint = %q, want CPUHigh", body["fingerprint"])
		}
		w.WriteHeader(status)
	}))
	defer server.Close()

	client := New(server.URL, authToken)
	if err := client.ResolveIncident(context.Background(), "CPUHigh"); err != nil {
		t.Fatalf("200 OK unexpected error: %v", err)
	}

	status = http.StatusNotFound
	if err := client.ResolveIncident(context.Background(), "CPUHigh"); err != nil {
		t.Fatalf("404 NotFound unexpected error: %v", err)
	}

	status = http.StatusInternalServerError
	if err := client.ResolveIncident(context.Background(), "CPUHigh"); err == nil {
		t.Fatal("expected error for 500 status, got nil")
	}
}

func TestRetriesOnServerErrorAndTrimsTrailingSlash(t *testing.T) {
	attempts := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempts++
		if r.URL.Path != "/v1/agents/metrics" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		if attempts < 2 {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	client := New(server.URL+"/", "token")
	if _, err := client.SendMetrics(context.Background(), collector.Metrics{}); err != nil {
		t.Fatalf("expected retry to succeed, got: %v", err)
	}
	if attempts != 2 {
		t.Fatalf("attempts = %d, want 2", attempts)
	}
}

func TestDoesNotRetryOnClientError(t *testing.T) {
	attempts := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempts++
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer server.Close()

	client := New(server.URL, "token")
	if _, err := client.SendMetrics(context.Background(), collector.Metrics{}); err == nil {
		t.Fatal("expected error for 401")
	}
	if attempts != 1 {
		t.Fatalf("attempts = %d, want 1", attempts)
	}
}

func TestGetConfig(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/agents/config" || r.Method != http.MethodGet {
			t.Fatalf("unexpected request: %s %s", r.Method, r.URL.Path)
		}
		_ = json.NewEncoder(w).Encode(AgentConfig{
			ServerID:          "srv-1",
			ConfigVersion:     3,
			ScrapeIntervalSec: 15,
			CPUMax:            80,
			OpenFingerprints:  []string{"CPUHigh"},
		})
	}))
	defer server.Close()

	client := New(server.URL, "token")
	cfg, err := client.GetConfig(context.Background())
	if err != nil {
		t.Fatalf("GetConfig: %v", err)
	}
	if cfg.ConfigVersion != 3 || cfg.ScrapeIntervalSec != 15 || len(cfg.OpenFingerprints) != 1 {
		t.Fatalf("unexpected config: %+v", cfg)
	}
}
