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
	events []logs.NormalizedLog
}

func (s stubLogSource) Start(ctx context.Context) (<-chan logs.NormalizedLog, <-chan error) {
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
	agent.WithLogs(stubLogSource{events: events}, logdet.New(logdet.Threshold{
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
