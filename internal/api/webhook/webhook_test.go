package webhook

import (
	"os"
	"strings"
	"testing"

	"github.com/joho/godotenv"
)

func Test_Webhook(t *testing.T) {

	if testing.Short() {
		t.Skip("skipping live discord webhook test in short mode")
	}
	_ = godotenv.Load("../../../.env")
	webhookURL := strings.TrimSpace(os.Getenv("DISCORD_WEBHOOK_URL"))

	discord := New(webhookURL)

	ctx := t.Context()
	err := discord.SendAlert(
		ctx,
		"123456789012345678",
		"High CPU usage detected on server-01",
	)

	if err != nil {
		t.Fatalf("%v", err)
	}
}