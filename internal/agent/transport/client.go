package transport

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
)

type Client struct {
	httpClient *http.Client
	baseUrl    string
	authtoken  string
}

func New(baseUrl string, authToken string) *Client {
	return &Client{
		baseUrl: baseUrl,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
		authtoken: authToken,
	}
}

func (c *Client) SendMetrics(ctx context.Context, metrics collector.Metrics) error {
	data, err := json.Marshal(metrics)
	if err != nil {
		return fmt.Errorf("failed converting to json : %v", err)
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
		return fmt.Errorf("failed converting to json : %v", err)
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

func (c *Client) SendLogs(ctx context.Context, logs logs.NormalizedLog) error {
	data, err := json.Marshal(logs)
	if err != nil {
		return fmt.Errorf("failed converting to json : %v", err)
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
	req, err := http.NewRequestWithContext(
		ctx,
		method,
		c.baseUrl+path,
		bytes.NewReader(body),
	)

	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.authtoken)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}

	return resp, nil
}
