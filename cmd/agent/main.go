package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/asim9115/incidentix/internal/agent/application"
	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
	"github.com/asim9115/incidentix/internal/agent/detector"
	logdet "github.com/asim9115/incidentix/internal/agent/detector/logs"
	"github.com/asim9115/incidentix/internal/agent/transport"
	"github.com/joho/godotenv"
)

func main() {

	config, err := getEnv()
	if err != nil {
		log.Fatalf("failed to load config : %v", err)
	}

	c := collector.NewSystemCollector()
	threshold := detector.MetricsThreshold{
		CpuMax:    50,
		MemoryMax: 90,
		DiskMax:   90,
	}
	t := transport.New(config.ServerUrl, config.AuthToken)
	d := detector.New(threshold)
	agent := application.New(c, d, t)
	if source, err := newLogCollector(config); err != nil {
		log.Fatalf("failed to start log collection: %v", err)
	} else if source != nil {
		agent.WithLogs(source, logdet.New(logdet.Threshold{
			ClientErrorMax: 5,
			ServerErrorMax: 3,
		}), 100)
		log.Printf("log collection enabled (identifier=%q unit=%q)", config.LogIdentifier, config.LogUnit)
	} else {
		log.Printf("log collection disabled: set LOG_IDENTIFIER or LOG_UNIT")
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Printf("agent running...")
	if err := agent.Run(ctx); err != nil {
		log.Fatal(err)
	}
	log.Printf("agent stopped!")
}

type Config struct {
	AuthToken      string
	ServerUrl      string
	LogIdentifier  string
	LogUnit        string
	LogEnvironment string
	LogCursorPath  string
}

func getEnv() (*Config, error) {
	if err := godotenv.Load("./../../agent.env"); err != nil {
		return nil, err
	}

	token := os.Getenv("AUTH_TOKEN")
	if token == "" {
		return nil, fmt.Errorf("add the auth token in agent.env")
	}
	url := os.Getenv("SERVER_URL")
	if url == "" {
		url = "http://localhost:8080"
	}

	return &Config{
		AuthToken:      token,
		ServerUrl:      url,
		LogIdentifier:  os.Getenv("LOG_IDENTIFIER"),
		LogUnit:        os.Getenv("LOG_UNIT"),
		LogEnvironment: os.Getenv("LOG_ENVIRONMENT"),
		LogCursorPath:  os.Getenv("LOG_CURSOR_PATH"),
	}, nil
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
