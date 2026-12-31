package transport

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"strings"
	"time"

	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
)

const (
	maxRetries  = 4
	baseBackoff = 200 * time.Millisecond
	maxBackoff  = 5 * time.Second
)

type Client struct {
	httpClient *http.Client
	baseUrl    string
	authtoken  string
}

type StatusError struct {
	Code int
}

func (e *StatusError) Error() string { return fmt.Sprintf("unexpected status: %d", e.Code) }

func IsAuthError(err error) bool {
	var statusErr *StatusError
	return errors.As(err, &statusErr) && (statusErr.Code == http.StatusUnauthorized || statusErr.Code == http.StatusForbidden)
}

func IsPermanentError(err error) bool {
	var statusErr *StatusError
	return errors.As(err, &statusErr) && statusErr.Code >= 400 && statusErr.Code < 500 && statusErr.Code != http.StatusTooManyRequests
}

type AgentConfig struct {
	ServerID          string   `json:"server_id"`
	ConfigVersion     int      `json:"config_version"`
	Preset            string   `json:"preset"`
	ScrapeIntervalSec int      `json:"scrape_interval_sec"`
	CPUMax            float64  `json:"cpu_max"`
	MemoryMax         float64  `json:"memory_max"`
	DiskMax           float64  `json:"disk_max"`
	LogWindowSec      int      `json:"log_window_sec"`
	Log4xxMax         int      `json:"log_4xx_max"`
	Log5xxMax         int      `json:"log_5xx_max"`
	OpenFingerprints  []string `json:"open_fingerprints"`
}

func New(baseUrl string, authToken string) *Client {
	return &Client{
		baseUrl: strings.TrimRight(baseUrl, "/"),
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
		authtoken: authToken,
	}
}

func (c *Client) GetConfig(ctx context.Context) (*AgentConfig, error) {
	resp, err := c.doRequest(ctx, http.MethodGet, "/v1/agents/config", nil)
	if err != nil {
		return nil, fmt.Errorf("failed fetching config: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, &StatusError{Code: resp.StatusCode}
	}

	var cfg AgentConfig
	if err := json.NewDecoder(resp.Body).Decode(&cfg); err != nil {
		return nil, fmt.Errorf("failed decoding config: %w", err)
	}
	return &cfg, nil
}

func (c *Client) SendMetrics(ctx context.Context, metrics collector.Metrics) (int, error) {
	data, err := json.Marshal(metrics)
	if err != nil {
		return 0, fmt.Errorf("failed converting to json: %w", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/agents/metrics", data)
	if err != nil {
		return 0, fmt.Errorf("failed sending metrics: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusAccepted {
		return 0, &StatusError{Code: resp.StatusCode}
	}

	var ack struct {
		ConfigVersion int `json:"config_version"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 4096)).Decode(&ack)
	return ack.ConfigVersion, nil
}

type Incident struct {
	Type        string                  `json:"type"`
	Severity    string                  `json:"severity"`
	Fingerprint string                  `json:"fingerprint,omitempty"`
	DetectedAt  time.Time               `json:"detected_at,omitempty"`
	Metrics     []collector.Metrics     `json:"metrics,omitempty"`
	Logs        []logs.LogEvent         `json:"logs,omitempty"`
	Processes   []collector.ProcessStat `json:"processes,omitempty"`
}

func (c *Client) SendIncident(ctx context.Context, incident Incident) error {
	data, err := json.Marshal(incident)
	if err != nil {
		return fmt.Errorf("failed converting to json: %w", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/incidents", data)
	if err != nil {
		return fmt.Errorf("failed sending incident: %w", err)
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusOK, http.StatusCreated, http.StatusAccepted:
		return nil
	default:
		return &StatusError{Code: resp.StatusCode}
	}
}

func (c *Client) SendLogs(ctx context.Context, entry logs.NormalizedLog) error {
	data, err := json.Marshal(entry)
	if err != nil {
		return fmt.Errorf("failed converting to json: %w", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/agents/logs", data)
	if err != nil {
		return fmt.Errorf("failed sending logs: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusAccepted {
		return &StatusError{Code: resp.StatusCode}
	}
	return nil
}

func (c *Client) ResolveIncident(ctx context.Context, fingerprint string) error {
	data, err := json.Marshal(map[string]string{"fingerprint": fingerprint})
	if err != nil {
		return fmt.Errorf("failed converting resolve request to json: %w", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/incidents/resolve", data)
	if err != nil {
		return fmt.Errorf("failed resolving incident: %w", err)
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusOK, http.StatusAccepted, http.StatusNotFound:
		return nil
	default:
		return &StatusError{Code: resp.StatusCode}
	}
}

func (c *Client) doRequest(ctx context.Context, method, path string, body []byte) (*http.Response, error) {
	backoff := baseBackoff
	var lastErr error

	for attempt := 0; attempt < maxRetries; attempt++ {
		if attempt > 0 {
			jitter := time.Duration(rand.Int64N(int64(backoff / 2)))
			timer := time.NewTimer(backoff + jitter)
			select {
			case <-ctx.Done():
				timer.Stop()
				return nil, ctx.Err()
			case <-timer.C:
			}
			backoff *= 2
			if backoff > maxBackoff {
				backoff = maxBackoff
			}
		}

		var bodyReader io.Reader
		if body != nil {
			bodyReader = bytes.NewReader(body)
		}
		req, err := http.NewRequestWithContext(ctx, method, c.baseUrl+path, bodyReader)
		if err != nil {
			return nil, err
		}
		if body != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		req.Header.Set("Authorization", "Bearer "+c.authtoken)

		resp, err := c.httpClient.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			lastErr = err
			continue
		}

		if shouldRetryStatus(resp.StatusCode) && attempt < maxRetries-1 {
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			lastErr = fmt.Errorf("unexpected status: %d", resp.StatusCode)
			continue
		}

		return resp, nil
	}

	return nil, fmt.Errorf("request failed after %d attempts: %w", maxRetries, lastErr)
}

func shouldRetryStatus(code int) bool {
	return code == http.StatusTooManyRequests || code >= http.StatusInternalServerError
}
