package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/asim9115/incidentix/internal/api/config"
	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/router"
	"github.com/asim9115/incidentix/internal/api/service"
	"github.com/asim9115/incidentix/internal/api/webhook"
	"github.com/gin-gonic/gin"
)

func main() {
	if err := run(); err != nil {
		log.Printf("application stopped: %v", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(
		context.Background(),
		syscall.SIGINT,
		syscall.SIGTERM,
	)
	defer stop()

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("failed to load config: %w", err)
	}

	gin.SetMode(cfg.GIN_MODE)

	// Database
	db := database.New(cfg.POSTGRES_URL)
	if err := db.Connect(ctx); err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}
	defer db.Close()

	// Migrations
	if err := db.RunMigrations(); err != nil {
		return fmt.Errorf("failed to run migrations: %w", err)
	}

	// Background jobs
	mrepo := repository.NewMetricsRepo(db)
	metricsSvc := service.NewMetricsService(mrepo)
	srepo := repository.NewServerRepo(db)
	serversSvc := service.NewServersService(srepo)
	erepo := repository.NewEventsRepo(db)
	wh := webhook.New(cfg.DISCORD_WEBHOOK_URL, cfg.DISCORD_USER_ID)
	eventsSvc := service.NewEventsService(erepo, wh)
	urepo := repository.NewUserRepo(db)
	authSvc := service.NewAuthService(urepo, wh, cfg.ADMIN_EMAIL)

	go service.RunHeartbeatMonitor(ctx, serversSvc, eventsSvc, cfg.HEARTBEAT_TIMEOUT, 30*time.Second)
	go service.RunRetention(ctx, metricsSvc, eventsSvc, authSvc, service.RetentionConfig{
		MetricsDays:   cfg.RETENTION_METRICS_DAYS,
		LogsDays:      cfg.RETENTION_LOGS_DAYS,
		IncidentsDays: cfg.RETENTION_INCIDENTS_DAYS,
	}, time.Hour)

	// Router
	r := router.New(db, cfg)

	// HTTP server
	server := &http.Server{
		Addr:         cfg.LISTEN_ADDR,
		Handler:      r,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	serverErr := make(chan error, 1)

	go func() {
		log.Printf("server listening on %s (mode=%s)", cfg.LISTEN_ADDR, cfg.GIN_MODE)

		if err := server.ListenAndServe(); err != nil &&
			!errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
		}
	}()

	// Wait for shutdown signal or server failure
	var runErr error

	select {
	case <-ctx.Done():
		log.Println("shutdown signal received")

	case err := <-serverErr:
		runErr = fmt.Errorf("server failed: %w", err)
	}

	// Graceful shutdown
	shutdownCtx, cancel := context.WithTimeout(
		context.Background(),
		5*time.Second,
	)
	defer cancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown failed: %v", err)
		if closeErr := server.Close(); closeErr != nil {
			log.Printf("forced shutdown failed: %v", closeErr)
		}
	}

	return runErr
}
