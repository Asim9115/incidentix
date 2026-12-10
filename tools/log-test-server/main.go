// log-test-server emits sample entries to journald under a dedicated
// identifier and quietly accepts the agent's outbound requests.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"sync/atomic"
	"time"
)

type receiver struct {
	metrics   atomic.Uint64
	logs      atomic.Uint64
	incidents atomic.Uint64
}

func main() {
	addr := envOr("TEST_SERVER_ADDR", ":8081")
	tag := envOr("TEST_LOG_IDENTIFIER", "incidentix-test-source")
	interval, err := time.ParseDuration(envOr("TEST_LOG_INTERVAL", "3s"))
	if err != nil || interval <= 0 {
		log.Fatalf("invalid TEST_LOG_INTERVAL: %q", os.Getenv("TEST_LOG_INTERVAL"))
	}

	r := &receiver{}
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, req *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "ok\n")
	})
	mux.HandleFunc("/stats", r.stats)
	mux.HandleFunc("/v1/agents/metrics", r.metricsOrLog)
	mux.HandleFunc("/v1/incidents", r.incident)

	go emitJournalLogs(tag, interval)
	log.Printf("temporary log test server listening at http://localhost%s", addr)
	log.Printf("sample logs are written to journald with identifier %q", tag)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func emitJournalLogs(tag string, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	var sequence uint64
	for range ticker.C {
		sequence++
		message := fmt.Sprintf(`{"status":500,"method":"GET","path":"/checkout","ip":"127.0.0.1","message":"temporary test server error %d"}`, sequence)
		cmd := exec.Command("logger", "-p", "user.err", "-t", tag, message)
		if output, err := cmd.CombinedOutput(); err != nil {
			log.Printf("could not write test log to journald: %v %s", err, output)
			return
		}
	}
}

func (r *receiver) metricsOrLog(w http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodPost {
		http.Error(w, "POST required", http.StatusMethodNotAllowed)
		return
	}
	body, err := readJSON(req)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(body, &fields); err != nil {
		http.Error(w, "JSON object required", http.StatusBadRequest)
		return
	}
	if _, ok := fields["message"]; ok {
		r.logs.Add(1)
	} else {
		r.metrics.Add(1)
	}
	w.WriteHeader(http.StatusAccepted)
	_, _ = io.WriteString(w, `"stored"`)
}

func (r *receiver) incident(w http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodPost {
		http.Error(w, "POST required", http.StatusMethodNotAllowed)
		return
	}
	if _, err := readJSON(req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	r.incidents.Add(1)
	w.WriteHeader(http.StatusAccepted)
	_, _ = io.WriteString(w, `{"status":"accepted"}`)
}

func readJSON(req *http.Request) ([]byte, error) {
	defer req.Body.Close()
	body, err := io.ReadAll(io.LimitReader(req.Body, 10<<20))
	if err != nil {
		return nil, fmt.Errorf("reading request: %w", err)
	}
	if !json.Valid(body) {
		return nil, fmt.Errorf("invalid JSON payload")
	}
	return body, nil
}

func (r *receiver) stats(w http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodGet {
		http.Error(w, "GET required", http.StatusMethodNotAllowed)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]uint64{
		"metrics":   r.metrics.Load(),
		"logs":      r.logs.Load(),
		"incidents": r.incidents.Load(),
	})
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
