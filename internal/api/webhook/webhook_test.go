package webhook

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/joho/godotenv"
)

func TestSendAlertUnit(t *testing.T) {
	var got DiscordPayload
	attempts := 0

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempts++
		if r.Method != http.MethodPost {
			t.Errorf("method = %s, want POST", r.Method)
		}
		if ct := r.Header.Get("Content-Type"); ct != "application/json" {
			t.Errorf("Content-Type = %q, want application/json", ct)
		}
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Fatalf("decode payload: %v", err)
		}
		if attempts == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	wh := New(srv.URL)
	if err := wh.SendAlert(context.Background(), "999", "CPU high on prod-01"); err != nil {
		t.Fatalf("SendAlert failed: %v", err)
	}
	if attempts != 2 {
		t.Fatalf("attempts = %d, want 2", attempts)
	}
	if got.Content != "<@999> CPU high on prod-01" {
		t.Fatalf("content = %q", got.Content)
	}
	if got.AllowedMentions == nil || len(got.AllowedMentions.Users) != 1 || got.AllowedMentions.Users[0] != "999" {
		t.Fatalf("allowed_mentions = %+v", got.AllowedMentions)
	}
}

func TestSendAlertDisabledNoop(t *testing.T) {
	wh := New("")
	if err := wh.SendAlert(context.Background(), "", "ignored"); err != nil {
		t.Fatalf("expected nil for empty webhook URL, got: %v", err)
	}

	var nilWh *Webhook
	if err := nilWh.SendAlert(context.Background(), "", "ignored"); err != nil {
		t.Fatalf("expected nil for nil webhook, got: %v", err)
	}
}

func TestValidateDiscordWebhookURL(t *testing.T) {
	valid := []string{
		"",
		"https://discord.com/api/webhooks/12345/abcdef",
		"https://discordapp.com/api/webhooks/12345/abcdef",
	}
	for _, u := range valid {
		if _, err := ValidateDiscordWebhookURL(u); err != nil {
			t.Fatalf("ValidateDiscordWebhookURL(%q) unexpected err: %v", u, err)
		}
	}

	invalid := []string{
		"http://discord.com/api/webhooks/123/abc",
		"https://169.254.169.254/latest/meta-data",
		"https://evil.com/api/webhooks/123/abc",
		"https://discord.com:8443/api/webhooks/123/abc",
		"https://discord.com/users/@me",
	}
	for _, u := range invalid {
		if _, err := ValidateDiscordWebhookURL(u); err == nil {
			t.Fatalf("ValidateDiscordWebhookURL(%q) expected error, got nil", u)
		}
	}
}

func Test_Webhook(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping live discord webhook test in short mode")
	}
	_ = godotenv.Load("../../../.env")
	webhookURL := strings.TrimSpace(os.Getenv("DISCORD_WEBHOOK_URL"))
	if webhookURL == "" {
		t.Skip("DISCORD_WEBHOOK_URL not set")
	}

	discord := New(webhookURL)

	ctx := t.Context()
	err := discord.SendAlert(
		ctx,
		strings.TrimSpace(os.Getenv("DISCORD_USER_ID")),
		"High CPU usage detected on server-01",
	)

	if err != nil {
		t.Fatalf("%v", err)
	}
}
