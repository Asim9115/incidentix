package application

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
	"github.com/asim9115/incidentix/internal/agent/detector"
	logdet "github.com/asim9115/incidentix/internal/agent/detector/logs"
	"github.com/asim9115/incidentix/internal/agent/transport"
)

type stubCollector struct{}

func (stubCollector) Collect() (collector.Metrics, error) {
	return collector.Metrics{Timestamp: time.Now()}, nil
}

type stubLogSource struct {
	events  []logs.NormalizedLog
	cursors []string
}

func (s *stubLogSource) Start(ctx context.Context) (<-chan logs.NormalizedLog, <-chan error) {
	ch := make(chan logs.NormalizedLog)
	errCh := make(chan error)
	go func() {
		defer close(ch)
		defer close(errCh)
		for _, event := range s.events {
			select {
			case ch <- event:
			case <-ctx.Done():
				return
			}
		}
	}()
	return ch, errCh
}

func (s *stubLogSource) SaveCursor(cursor string) error {
	s.cursors = append(s.cursors, cursor)
	return nil
}

func TestRunCollectsAndEvaluatesLogs(t *testing.T) {
	events := make([]logs.NormalizedLog, 3)
	for i := range events {
		events[i] = logs.NormalizedLog{
			Timestamp:  time.Now(),
			Service:    "payments-api",
			Severity:   "error",
			Message:    "upstream failed",
			Method:     "POST",
			Route:      "/v1/charges",
			StatusCode: 500,
		}
	}

	agent := New(stubCollector{}, detector.New(detector.MetricsThreshold{
		CpuMax:    99,
		MemoryMax: 99,
		DiskMax:   99,
	}), nil)
	agent.WithLogs(&stubLogSource{events: events}, logdet.New(logdet.Threshold{
		ClientErrorMax: 10,
		ServerErrorMax: 3,
	}), 20)

	found := make(chan logdet.Incident, 1)
	agent.onLogIncident = func(inc logdet.Incident) {
		select {
		case found <- inc:
		default:
		}
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	done := make(chan struct{})
	go func() {
		defer close(done)
		if err := agent.Run(ctx); err != nil {
			t.Errorf("run: %v", err)
		}
	}()

	select {
	case inc := <-found:
		if inc.Type != logdet.ServerErrorBurst {
			t.Fatalf("incident type = %s, want %s", inc.Type, logdet.ServerErrorBurst)
		}
		if inc.Count != 3 || inc.Route != "/v1/charges" || inc.Service != "payments-api" {
			t.Fatalf("incident = %+v", inc)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for log evaluation")
	}

	cancel()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("agent did not stop")
	}

	if len(agent.logsWindow.Logs) != 3 {
		t.Fatalf("log window size = %d, want 3", len(agent.logsWindow.Logs))
	}
}

type highCPU struct{}

func (highCPU) Collect() (collector.Metrics, error) {
	return collector.Metrics{
		CPU:       collector.CPU{Usage: 95},
		Timestamp: time.Now(),
	}, nil
}

func TestCollectMetricsPostsIncidentOnce(t *testing.T) {
	var mu sync.Mutex
	var posts []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mu.Lock()
		if r.URL.Path == "/v1/incidents" {
			var payload struct {
				Type string `json:"type"`
			}
			_ = json.Unmarshal(body, &payload)
			posts = append(posts, payload.Type)
		}
		mu.Unlock()
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	agent := New(highCPU{}, detector.New(detector.MetricsThreshold{
		CpuMax:    50,
		MemoryMax: 99,
		DiskMax:   99,
	}), transport.New(server.URL, "token"))

	ctx := context.Background()
	for i := 0; i < 6; i++ {
		agent.collectMetrics(ctx)
	}

	mu.Lock()
	defer mu.Unlock()
	if len(posts) != 1 || posts[0] != string(detector.CPUHigh) {
		t.Fatalf("incident posts = %v, want one CPUHigh", posts)
	}
}

func TestCollectLogSavesCursorOnlyAfterSendSuccess(t *testing.T) {
	fail := true
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/agents/logs" && fail {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	source := &stubLogSource{}
	agent := New(stubCollector{}, detector.New(detector.MetricsThreshold{
		CpuMax: 99, MemoryMax: 99, DiskMax: 99,
	}), transport.New(server.URL, "token"))
	agent.WithLogs(source, logdet.New(logdet.Threshold{
		ClientErrorMax: 10,
		ServerErrorMax: 10,
	}), 20)

	entry := logs.NormalizedLog{
		Timestamp: time.Now().UTC(),
		Service:   "auth",
		Severity:  "error",
		Message:   "database timeout",
		Cursor:    "cursor-42",
	}

	agent.collectLog(context.Background(), entry)
	if len(source.cursors) != 0 {
		t.Fatalf("cursor saved on failed send: %v", source.cursors)
	}

	fail = false
	agent.flushPendingLogs(context.Background())
	if len(source.cursors) != 1 || source.cursors[0] != "cursor-42" {
		t.Fatalf("saved cursors = %v, want [cursor-42]", source.cursors)
	}
}

func TestCollectLogAdvancesCursorContiguously(t *testing.T) {
	fail := true
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/agents/logs" && fail {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	source := &stubLogSource{}
	agent := New(stubCollector{}, detector.New(detector.MetricsThreshold{
		CpuMax: 99, MemoryMax: 99, DiskMax: 99,
	}), transport.New(server.URL, "token"))
	agent.WithLogs(source, logdet.New(logdet.Threshold{
		ClientErrorMax: 10,
		ServerErrorMax: 10,
	}), 20)

	entry1 := logs.NormalizedLog{Timestamp: time.Now().UTC(), Service: "auth", Severity: "error", Message: "first", Cursor: "c1"}
	entry2 := logs.NormalizedLog{Timestamp: time.Now().UTC(), Service: "auth", Severity: "error", Message: "second", Cursor: "c2"}

	// Entry 1 fails -> cursor must not advance.
	agent.collectLog(context.Background(), entry1)
	if len(source.cursors) != 0 {
		t.Fatalf("cursor saved after entry1 failure: %v", source.cursors)
	}

	// Entry 2 arrives while entry 1 is still pending -> API recovers and BOTH flush in order.
	fail = false
	agent.collectLog(context.Background(), entry2)
	if len(source.cursors) != 2 || source.cursors[0] != "c1" || source.cursors[1] != "c2" {
		t.Fatalf("saved cursors = %v, want [c1 c2]", source.cursors)
	}
}

type switchCPU struct {
	usage float64
}

func (s *switchCPU) Collect() (collector.Metrics, error) {
	return collector.Metrics{
		CPU:       collector.CPU{Usage: s.usage},
		Timestamp: time.Now(),
	}, nil
}

func TestCollectMetricsResolvesWhenRecovered(t *testing.T) {
	var mu sync.Mutex
	var postedFingerprints []string
	var resolvedFingerprints []string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		switch r.URL.Path {
		case "/v1/incidents":
			var body struct {
				Fingerprint string    `json:"fingerprint"`
				DetectedAt  time.Time `json:"detected_at"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body.DetectedAt.IsZero() {
				t.Error("expected non-zero detected_at")
			}
			postedFingerprints = append(postedFingerprints, body.Fingerprint)
			w.WriteHeader(http.StatusAccepted)
		case "/v1/incidents/resolve":
			var body struct {
				Fingerprint string `json:"fingerprint"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			resolvedFingerprints = append(resolvedFingerprints, body.Fingerprint)
			w.WriteHeader(http.StatusOK)
		default:
			w.WriteHeader(http.StatusAccepted)
		}
	}))
	defer server.Close()

	cpu := &switchCPU{usage: 95}
	agent := New(cpu, detector.New(detector.MetricsThreshold{
		CpuMax: 50, MemoryMax: 99, DiskMax: 99,
	}), transport.New(server.URL, "token"))

	ctx := context.Background()
	for i := 0; i < 6; i++ {
		agent.collectMetrics(ctx)
	}

	cpu.usage = 10
	agent.collectMetrics(ctx)
	agent.collectMetrics(ctx)

	mu.Lock()
	defer mu.Unlock()
	if len(postedFingerprints) != 1 || postedFingerprints[0] != string(detector.CPUHigh) {
		t.Fatalf("posted fingerprints = %v, want [CPUHigh]", postedFingerprints)
	}
	if len(resolvedFingerprints) != 1 || resolvedFingerprints[0] != string(detector.CPUHigh) {
		t.Fatalf("resolved fingerprints = %v, want [CPUHigh]", resolvedFingerprints)
	}
}

func TestSyncConfigHydratesAndHotReloads(t *testing.T) {
	var mu sync.Mutex
	configCalls := 0
	version := 1
	resolved := false

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		switch r.URL.Path {
		case "/v1/agents/config":
			configCalls++
			_ = json.NewEncoder(w).Encode(transport.AgentConfig{
				ConfigVersion:     version,
				ScrapeIntervalSec: 15,
				CPUMax:            75,
				MemoryMax:         85,
				DiskMax:           80,
				LogWindowSec:      180,
				Log4xxMax:         10,
				Log5xxMax:         3,
				OpenFingerprints:  []string{string(detector.CPUHigh)},
			})
		case "/v1/agents/metrics":
			w.WriteHeader(http.StatusAccepted)
			_ = json.NewEncoder(w).Encode(map[string]int{"config_version": version})
		case "/v1/incidents/resolve":
			resolved = true
			w.WriteHeader(http.StatusOK)
		default:
			w.WriteHeader(http.StatusAccepted)
		}
	}))
	defer server.Close()

	sd := detector.New(detector.MetricsThreshold{CpuMax: 85, MemoryMax: 90, DiskMax: 85})
	ld := logdet.New(logdet.Threshold{ClientErrorMax: 20, ServerErrorMax: 5, Window: 2 * time.Minute})
	agent := New(stubCollector{}, sd, transport.New(server.URL, "token"))
	agent.WithLogs(&stubLogSource{}, ld, 50)

	// Startup sync hydrates open_fingerprints and applies initial config.
	if !agent.syncConfig(context.Background()) {
		t.Fatal("expected initial syncConfig to succeed")
	}
	if _, ok := agent.openIncidents[string(detector.CPUHigh)]; !ok {
		t.Fatal("expected CPUHigh hydrated into openIncidents")
	}

	// Bump server config_version and collect normal metrics -> resolves CPUHigh and reloads v2.
	mu.Lock()
	version = 2
	mu.Unlock()

	agent.collectMetrics(context.Background())

	mu.Lock()
	defer mu.Unlock()
	if configCalls != 2 {
		t.Fatalf("configCalls = %d, want 2", configCalls)
	}
	if !resolved {
		t.Fatal("expected hydrated CPUHigh incident to resolve on healthy metric")
	}
	if agent.scrapeInterval != 15*time.Second || agent.configVersion != 2 {
		t.Fatalf("interval=%s version=%d, want 15s/2", agent.scrapeInterval, agent.configVersion)
	}
}

// import (
// 	"context"
// 	"testing"
// 	"time"

// 	"github.com/asim9115/incidentix/internal/agent/collector"
// 	"github.com/asim9115/incidentix/internal/agent/detector"
// )

// // func TestAgentIntegration(t *testing.T) {
// //     detector := detector.New(detector.MetricsThreshold{
// //         CpuMax: 90,
// //         MemoryMax: 92,
// //         DiskMax: 90,
// //     })
// //     agent := New(collector.NewSystemCollector(), detector)

// //     ctx, cancel := context.WithTimeout(context.Background(), 17*time.Second)
// //     defer cancel()

// //     agent.Run(ctx)

// //     for _, m := range agent.window.Metrics {
// //         t.Logf("ts: %v | cpu: %.2f%% | mem: %.2f%% | disk: %.2f%%",
// //             m.Timestamp,
// //             m.CPU.Usage,
// //             m.Memory.Usage,
// //             m.Disk.Usage,
// //         )
// //     }

// //     if len(agent.window.Metrics) == 0 {
// //         t.Error("expected at least one real metric sample")
// //     }
// // }
