package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/asim9115/incidentix/internal/agent/application"
	"github.com/asim9115/incidentix/internal/agent/collector"
	"github.com/asim9115/incidentix/internal/agent/detector"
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
		CpuMax: 50,
		MemoryMax: 90,
		DiskMax: 90,
	}
	t := transport.New(config.ServerUrl, config.AuthToken)
	d := detector.New(threshold)
	agent := application.New(c, d, t)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Printf("agent running...")
	if err := agent.Run(ctx); err != nil {
		log.Fatal(err)
	}
	log.Printf("agent stopped!")
}

type Config struct {
	AuthToken string
	ServerUrl string
}
func getEnv() (*Config, error) {
	if err := godotenv.Load("./../../agent.env"); err != nil {
		return  nil, err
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
		AuthToken: token,
		ServerUrl: url,
	}, nil
}