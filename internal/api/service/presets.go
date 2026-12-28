package service

import (
	"fmt"
	"strings"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/webhook"
)

type ServerConfigInput struct {
	Preset            string   `json:"preset"`
	ScrapeIntervalSec *int     `json:"scrape_interval_sec"`
	CPUMax            *float64 `json:"cpu_max"`
	MemoryMax         *float64 `json:"memory_max"`
	DiskMax           *float64 `json:"disk_max"`
	LogWindowSec      *int     `json:"log_window_sec"`
	Log4xxMax         *int     `json:"log_4xx_max"`
	Log5xxMax         *int     `json:"log_5xx_max"`
	DiscordWebhookURL *string  `json:"discord_webhook_url"`
}

var presetDefaults = map[string]repository.ServerConfig{
	"standard": {
		Preset:            "standard",
		ScrapeIntervalSec: 10,
		CPUMax:            85,
		MemoryMax:         90,
		DiskMax:           85,
		LogWindowSec:      120,
		Log4xxMax:         20,
		Log5xxMax:         5,
		ConfigVersion:     1,
	},
	"strict": {
		Preset:            "strict",
		ScrapeIntervalSec: 10,
		CPUMax:            75,
		MemoryMax:         85,
		DiskMax:           80,
		LogWindowSec:      120,
		Log4xxMax:         10,
		Log5xxMax:         3,
		ConfigVersion:     1,
	},
	"relaxed": {
		Preset:            "relaxed",
		ScrapeIntervalSec: 15,
		CPUMax:            95,
		MemoryMax:         95,
		DiskMax:           90,
		LogWindowSec:      300,
		Log4xxMax:         50,
		Log5xxMax:         15,
		ConfigVersion:     1,
	},
}

// ResolveServerConfig builds and validates a server's threshold configuration
// starting from a preset template and applying any explicit field overrides.
func ResolveServerConfig(in ServerConfigInput, base *repository.ServerConfig) (repository.ServerConfig, error) {
	preset := strings.ToLower(strings.TrimSpace(in.Preset))
	if preset == "" {
		if base != nil && base.Preset != "" {
			preset = base.Preset
		} else {
			preset = "standard"
		}
	}

	var cfg repository.ServerConfig
	if preset == "custom" {
		if base != nil {
			cfg = *base
		} else {
			cfg = presetDefaults["standard"]
		}
		cfg.Preset = "custom"
	} else {
		tmpl, ok := presetDefaults[preset]
		if !ok {
			return repository.ServerConfig{}, fmt.Errorf("%w: preset must be standard, strict, relaxed, or custom", ErrValidation)
		}
		cfg = tmpl
		if base != nil {
			cfg.ConfigVersion = base.ConfigVersion
			cfg.DiscordWebhookURL = base.DiscordWebhookURL
		}
	}

	if in.ScrapeIntervalSec != nil {
		cfg.ScrapeIntervalSec = *in.ScrapeIntervalSec
	}
	if in.CPUMax != nil {
		cfg.CPUMax = *in.CPUMax
	}
	if in.MemoryMax != nil {
		cfg.MemoryMax = *in.MemoryMax
	}
	if in.DiskMax != nil {
		cfg.DiskMax = *in.DiskMax
	}
	if in.LogWindowSec != nil {
		cfg.LogWindowSec = *in.LogWindowSec
	}
	if in.Log4xxMax != nil {
		cfg.Log4xxMax = *in.Log4xxMax
	}
	if in.Log5xxMax != nil {
		cfg.Log5xxMax = *in.Log5xxMax
	}
	if in.DiscordWebhookURL != nil {
		clean, err := webhook.ValidateDiscordWebhookURL(*in.DiscordWebhookURL)
		if err != nil {
			return repository.ServerConfig{}, fmt.Errorf("%w: %v", ErrValidation, err)
		}
		cfg.DiscordWebhookURL = clean
	}

	if err := validateServerConfig(cfg); err != nil {
		return repository.ServerConfig{}, err
	}
	return cfg, nil
}

func validateServerConfig(cfg repository.ServerConfig) error {
	if cfg.ScrapeIntervalSec < 5 || cfg.ScrapeIntervalSec > 3600 {
		return fmt.Errorf("%w: scrape_interval_sec must be between 5 and 3600", ErrValidation)
	}
	if cfg.CPUMax < 1 || cfg.CPUMax > 100 {
		return fmt.Errorf("%w: cpu_max must be between 1 and 100", ErrValidation)
	}
	if cfg.MemoryMax < 1 || cfg.MemoryMax > 100 {
		return fmt.Errorf("%w: memory_max must be between 1 and 100", ErrValidation)
	}
	if cfg.DiskMax < 1 || cfg.DiskMax > 100 {
		return fmt.Errorf("%w: disk_max must be between 1 and 100", ErrValidation)
	}
	if cfg.LogWindowSec < 10 || cfg.LogWindowSec > 3600 {
		return fmt.Errorf("%w: log_window_sec must be between 10 and 3600", ErrValidation)
	}
	if cfg.Log4xxMax < 1 {
		return fmt.Errorf("%w: log_4xx_max must be at least 1", ErrValidation)
	}
	if cfg.Log5xxMax < 1 {
		return fmt.Errorf("%w: log_5xx_max must be at least 1", ErrValidation)
	}
	return nil
}
