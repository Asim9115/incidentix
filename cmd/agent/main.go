package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/asim9115/incidentix/internal/agent/application"
	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
	"github.com/asim9115/incidentix/internal/agent/detector"
	logdet "github.com/asim9115/incidentix/internal/agent/detector/logs"
	"github.com/asim9115/incidentix/internal/agent/transport"
	"github.com/joho/godotenv"
)

func main() {
	cfg, err := getEnv()
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	c := collector.NewSystemCollectorWithPath(cfg.DiskPath)
	threshold := detector.MetricsThreshold{
		CpuMax:    cfg.CPUMax,
		MemoryMax: cfg.MemoryMax,
		DiskMax:   cfg.DiskMax,
	}
	t := transport.New(cfg.ServerUrl, cfg.AuthToken)
	d := detector.New(threshold)
	agent := application.New(c, d, t).WithScrapeInterval(cfg.ScrapeInterval)

	if source, err := newLogCollector(cfg); err != nil {
		log.Fatalf("failed to start log collection: %v", err)
	} else if source != nil {
		agent.WithLogs(source, logdet.New(logdet.Threshold{
			ClientErrorMax: cfg.Log4xxMax,
			ServerErrorMax: cfg.Log5xxMax,
			Window:         cfg.LogWindow,
		}), 100)
		cursorPath := cfg.LogCursorPath
		if cursorPath == "" {
			cursorPath = ".incidentix.cursor"
		}
		queue, err := logs.OpenPendingQueue(cursorPath+".pending", 500)
		if err != nil {
			log.Fatalf("failed to open pending log queue: %v", err)
		}
		agent.WithPendingLogQueue(queue)
		log.Printf("log collection enabled (identifier=%q unit=%q)", cfg.LogIdentifier, cfg.LogUnit)
	} else {
		log.Printf("log collection disabled: set LOG_IDENTIFIER or LOG_UNIT")
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Printf("agent running (server=%s interval=%s cpu=%.0f mem=%.0f disk=%.0f)",
		cfg.ServerUrl, cfg.ScrapeInterval, cfg.CPUMax, cfg.MemoryMax, cfg.DiskMax)
	if err := agent.Run(ctx); err != nil {
		log.Printf("agent stopped: %v", err)
		if application.IsOperatorError(err) {
			os.Exit(78)
		}
		os.Exit(1)
	}
	log.Printf("agent stopped!")
}

type Config struct {
	AuthToken      string
	ServerUrl      string
	ScrapeInterval time.Duration
	CPUMax         float64
	MemoryMax      float64
	DiskMax        float64
	DiskPath       string
	LogIdentifier  string
	LogUnit        string
	LogEnvironment string
	LogCursorPath  string
	LogWindow      time.Duration
	Log4xxMax      int
	Log5xxMax      int
}

func getEnv() (*Config, error) {
	if envFile := strings.TrimSpace(os.Getenv("ENV_FILE")); envFile != "" {
		if err := godotenv.Load(envFile); err != nil {
			return nil, fmt.Errorf("load ENV_FILE %q: %w", envFile, err)
		}
	} else {
		// Optional local dev files; ignore if missing so systemd/Docker work directly from env.
		_ = godotenv.Load("agent.env")
		_ = godotenv.Load("./../../agent.env")
	}

	token := strings.TrimSpace(os.Getenv("AUTH_TOKEN"))
	if token == "" {
		return nil, fmt.Errorf("AUTH_TOKEN is required")
	}
	url := strings.TrimSpace(os.Getenv("SERVER_URL"))
	if url == "" {
		url = "http://127.0.0.1:8080"
	}

	logUnit := strings.TrimSpace(os.Getenv("LOG_UNIT"))
	if isSelfUnit(logUnit) {
		return nil, fmt.Errorf("LOG_UNIT %q cannot monitor incidentix itself (causes log feedback loop)", logUnit)
	}

	diskPath := strings.TrimSpace(os.Getenv("DISK_PATH"))
	if diskPath == "" {
		diskPath = "/"
	}

	logEnv := strings.TrimSpace(os.Getenv("LOG_ENVIRONMENT"))
	if logEnv == "" {
		logEnv = "production"
	}

	return &Config{
		AuthToken:      token,
		ServerUrl:      url,
		ScrapeInterval: getDuration("SCRAPE_INTERVAL", 10*time.Second),
		CPUMax:         getFloat("CPU_MAX", 85),
		MemoryMax:      getFloat("MEMORY_MAX", 90),
		DiskMax:        getFloat("DISK_MAX", 85),
		DiskPath:       diskPath,
		LogIdentifier:  strings.TrimSpace(os.Getenv("LOG_IDENTIFIER")),
		LogUnit:        logUnit,
		LogEnvironment: logEnv,
		LogCursorPath:  strings.TrimSpace(os.Getenv("LOG_CURSOR_PATH")),
		LogWindow:      getDuration("LOG_WINDOW", 2*time.Minute),
		Log4xxMax:      getInt("LOG_4XX_MAX", 20),
		Log5xxMax:      getInt("LOG_5XX_MAX", 5),
	}, nil
}

func isSelfUnit(unit string) bool {
	u := strings.ToLower(strings.TrimSpace(unit))
	return u == "incidentix-agent" || u == "incidentix-agent.service" ||
		u == "incidentix-api" || u == "incidentix-api.service"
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

func getFloat(key string, fallback float64) float64 {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil || f <= 0 || f > 100 {
		return fallback
	}
	return f
}

func getInt(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	i, err := strconv.Atoi(v)
	if err != nil || i <= 0 {
		return fallback
	}
	return i
}

func newLogCollector(config *Config) (*logs.Collector, error) {
	if config.LogIdentifier == "" && config.LogUnit == "" {
		return nil, nil
	}

	source := config.LogIdentifier
	if source == "" {
		source = config.LogUnit
	}
	path := config.LogCursorPath
	if path == "" {
		path = ".incidentix.cursor"
	}
	cursor, err := logs.OpenCursor(path, source)
	if err != nil {
		return nil, err
	}
	after, err := cursor.Load()
	if err != nil {
		return nil, err
	}

	cfg := logs.Config{
		Identifier:  config.LogIdentifier,
		UnitName:    config.LogUnit,
		Environment: config.LogEnvironment,
		BufferSize:  100,
		AfterCursor: after,
	}
	collector, err := logs.NewLogCollector(cfg, logs.NewReader(cfg), logs.NewParser(), logs.NewNormalizer())
	if err != nil {
		return nil, err
	}
	collector.UseCursor(cursor)
	return collector, nil
}
