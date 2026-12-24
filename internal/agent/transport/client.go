package transport

import (
	"bytes"
	"context"
	"encoding/json"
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
	maxRetries    = 4
	baseBackoff   = 200 * time.Millisecond
	maxBackoff    = 5 * time.Second
)

type Client struct {
	httpClient *http.Client
	baseUrl    string
	authtoken  string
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

func (c *Client) SendMetrics(ctx context.Context, metrics collector.Metrics) error {
	data, err := json.Marshal(metrics)
	if err != nil {
		return fmt.Errorf("failed converting to json: %w", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/agents/metrics", data)
	if err != nil {
		return fmt.Errorf("failed sending metrics: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusAccepted {
		return fmt.Errorf("unexpected status: %d", resp.StatusCode)
	}
	return nil
}

type Incident struct {
	Type        string              `json:"type"`
	Severity    string              `json:"severity"`
	Fingerprint string              `json:"fingerprint,omitempty"`
	DetectedAt  time.Time           `json:"detected_at,omitempty"`
	Metrics     []collector.Metrics `json:"metrics,omitempty"`
	Logs        []logs.LogEvent     `json:"logs,omitempty"`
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
		return fmt.Errorf("unexpected status: %d", resp.StatusCode)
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
		return fmt.Errorf("unexpected status: %d", resp.StatusCode)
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
		return fmt.Errorf("unexpected status: %d", resp.StatusCode)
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

		req, err := http.NewRequestWithContext(ctx, method, c.baseUrl+path, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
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
