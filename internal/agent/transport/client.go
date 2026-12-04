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
	baseUrl string
	authtoken string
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

func (c *Client) SendLogs(ctx context.Context, logs logs.NormalizedLog) error {
	data, err := json.Marshal(logs)
	if err != nil {
		return fmt.Errorf("failed converting to json : %v", err)
	}

	resp, err := c.doRequest(ctx, http.MethodPost, "/v1/agents/metrics", data)
	if err != nil {
		return fmt.Errorf("failed sending logs: %w", err)
	}

	if resp.StatusCode != http.StatusAccepted {
    	return fmt.Errorf("unexpected status: %d", resp.StatusCode)
	}
	return nil
}

func (c *Client)doRequest(ctx context.Context, method, path string, body []byte) (*http.Response, error) {
	req, err := http.NewRequestWithContext(
		ctx,
		method,
		c.baseUrl+path,
		bytes.NewReader(body),
	)

	if err != nil{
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