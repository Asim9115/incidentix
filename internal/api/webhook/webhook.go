package webhook

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	maxRetries    = 4
	baseBackoff   = 200 * time.Millisecond
	maxBackoff    = 5 * time.Second
	maxContentLen = 2000
)

type Webhook struct {
	WebhookURL string
	UserID     string
	client     *http.Client
}

type DiscordPayload struct {
	Content         string                  `json:"content"`
	AllowedMentions *DiscordAllowedMentions `json:"allowed_mentions,omitempty"`
}

type DiscordAllowedMentions struct {
	Users []string `json:"users,omitempty"`
}

func New(rawURL string, userID ...string) *Webhook {
	uid := ""
	if len(userID) > 0 {
		uid = strings.TrimSpace(userID[0])
	}
	return &Webhook{
		WebhookURL: strings.TrimSpace(rawURL),
		UserID:     uid,
		client: &http.Client{
			Timeout: 10 * time.Second,
			// Prevent open redirects from hitting internal/metadata addresses.
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
	}
}

func (w *Webhook) Enabled() bool {
	return w != nil && w.WebhookURL != ""
}

// ValidateDiscordWebhookURL ensures user-supplied URLs only target Discord webhook endpoints over HTTPS.
func ValidateDiscordWebhookURL(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", nil
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return "", fmt.Errorf("invalid webhook URL")
	}
	if u.Scheme != "https" || u.User != nil {
		return "", fmt.Errorf("discord webhook must use https")
	}
	host := strings.ToLower(u.Hostname())
	if host != "discord.com" && host != "discordapp.com" {
		return "", fmt.Errorf("webhook host must be discord.com or discordapp.com")
	}
	if u.Port() != "" {
		return "", fmt.Errorf("custom ports are not allowed on discord webhook URLs")
	}
	if !strings.HasPrefix(u.Path, "/api/webhooks/") || len(u.Path) <= len("/api/webhooks/") {
		return "", fmt.Errorf("webhook path must start with /api/webhooks/")
	}
	return u.String(), nil
}

func (w *Webhook) SendAlert(ctx context.Context, userID, message string) error {
	if !w.Enabled() {
		return nil
	}
	if userID == "" {
		userID = w.UserID
	}
	return w.SendAlertTo(ctx, w.WebhookURL, userID, message)
}

func (w *Webhook) SendAlertTo(ctx context.Context, targetURL, userID, message string) error {
	if w == nil {
		return nil
	}
	target := strings.TrimSpace(targetURL)
	if target == "" {
		target = w.WebhookURL
		if userID == "" {
			userID = w.UserID
		}
	}
	if target == "" {
		return nil
	}

	payload := DiscordPayload{
		Content: message,
	}
	if userID != "" {
		payload.Content = fmt.Sprintf("<@%s> %s", userID, message)
		payload.AllowedMentions = &DiscordAllowedMentions{
			Users: []string{userID},
		}
	}
	payload.Content = truncateRunes(payload.Content, maxContentLen)

	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("failed to marshal discord payload: %w", err)
	}

	resp, err := w.doRequest(ctx, http.MethodPost, target, body)
	if err != nil {
		return fmt.Errorf("failed to send discord alert: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return fmt.Errorf("discord returned status %d: %s", resp.StatusCode, string(responseBody))
	}

	return nil
}

func truncateRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	if max <= 3 {
		return string(runes[:max])
	}
	return string(runes[:max-3]) + "..."
}

func (w *Webhook) doRequest(ctx context.Context, method, targetURL string, body []byte) (*http.Response, error) {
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

		req, err := http.NewRequestWithContext(ctx, method, targetURL, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}

		req.Header.Set("Content-Type", "application/json")

		resp, err := w.client.Do(req)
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
