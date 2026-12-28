package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	POSTGRES_URL             string
	LISTEN_ADDR              string
	GIN_MODE                 string
	ADMIN_API_KEY            string
	ADMIN_EMAIL              string
	ALLOW_SIGNUP             bool
	CORS_ALLOWED_ORIGINS     []string
	HEARTBEAT_TIMEOUT        time.Duration
	RETENTION_METRICS_DAYS   int
	RETENTION_LOGS_DAYS      int
	RETENTION_INCIDENTS_DAYS int
	DISCORD_WEBHOOK_URL      string
	DISCORD_USER_ID          string
}

func Load() (*Config, error) {
	if envFile := strings.TrimSpace(os.Getenv("ENV_FILE")); envFile != "" {
		if err := godotenv.Load(envFile); err != nil {
			return nil, fmt.Errorf("load ENV_FILE %q: %w", envFile, err)
		}
	} else {
		// Optional local dev files; ignore if missing so systemd/Docker work directly from env.
		_ = godotenv.Load(".env")
		_ = godotenv.Load("../../.env")
	}

	postgresURL := strings.TrimSpace(os.Getenv("POSTGRES_URL"))
	if postgresURL == "" {
		return nil, fmt.Errorf("POSTGRES_URL is required")
	}

	listenAddr := strings.TrimSpace(os.Getenv("LISTEN_ADDR"))
	if listenAddr == "" {
		port := getInt("PORT", 8080)
		listenAddr = "127.0.0.1:" + strconv.Itoa(port)
	}

	ginMode := strings.TrimSpace(os.Getenv("GIN_MODE"))
	if ginMode == "" {
		ginMode = "release"
	}

	return &Config{
		POSTGRES_URL:             postgresURL,
		LISTEN_ADDR:              listenAddr,
		GIN_MODE:                 ginMode,
		ADMIN_API_KEY:            strings.TrimSpace(os.Getenv("ADMIN_API_KEY")),
		ADMIN_EMAIL:              strings.ToLower(strings.TrimSpace(os.Getenv("ADMIN_EMAIL"))),
		ALLOW_SIGNUP:             getBool("ALLOW_SIGNUP", false),
		CORS_ALLOWED_ORIGINS:     getCSV("CORS_ALLOWED_ORIGINS", []string{"https://incidentix.vercel.app"}),
		HEARTBEAT_TIMEOUT:        getDuration("HEARTBEAT_TIMEOUT", 90*time.Second),
		RETENTION_METRICS_DAYS:   getInt("RETENTION_METRICS_DAYS", 14),
		RETENTION_LOGS_DAYS:      getInt("RETENTION_LOGS_DAYS", 14),
		RETENTION_INCIDENTS_DAYS: getInt("RETENTION_INCIDENTS_DAYS", 90),
		DISCORD_WEBHOOK_URL:      strings.TrimSpace(os.Getenv("DISCORD_WEBHOOK_URL")),
		DISCORD_USER_ID:          strings.TrimSpace(os.Getenv("DISCORD_USER_ID")),
	}, nil
}

func getCSV(key string, fallback []string) []string {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	if len(out) == 0 {
		return fallback
	}
	return out
}

func getInt(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	vi, err := strconv.Atoi(v)
	if err != nil || vi <= 0 {
		return fallback
	}
	return vi
}

func getDuration(key string, fallback time.Duration) time.Duration {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	d, err := time.ParseDuration(v)
	if err != nil || d <= 0 {
		return fallback
	}
	return d
}

func getBool(key string, fallback bool) bool {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return fallback
	}
	return b
}
