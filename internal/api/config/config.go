package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	POSTGRES_URL string
	PORT int
	ADMIN_API_KEY string
}

func Load() (*Config, error) {
	if err := godotenv.Load("../../.env"); err != nil {
		return nil, err
	}

	return &Config{
		POSTGRES_URL: getString("POSTGRES_URL", " "),
		PORT: getInt("PORT", 8080),
		ADMIN_API_KEY: getString("ADMIN_API_KEY", " "),
	}, nil
}

func getInt(key string, fallback int) int {
	v := os.Getenv(key)
	if v != "" {
		vi, err := strconv.Atoi(v)
		if err != nil {
			return fallback
		}
		return vi
	}
	return fallback
}

func getString(key, fallback string) string {
	v := os.Getenv(key)
	if v != "" {
		return v
	}
	return fallback
}
