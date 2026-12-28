package handler

import (
	"context"
	"strconv"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/service"
)

const HostUnreachableFingerprint = "HOST_UNREACHABLE"

type pinger interface {
	Ping(ctx context.Context) error
}

type Handler struct {
	auth             *service.AuthService
	metrics          *service.MetricsService
	servers          *service.ServersService
	events           *service.EventsService
	admin            *repository.AdminRepo
	db               pinger
	heartbeatTimeout time.Duration
	retention        service.RetentionConfig
	allowSignup      bool
}

func New(
	auth *service.AuthService,
	metrics *service.MetricsService,
	servers *service.ServersService,
	events *service.EventsService,
	admin *repository.AdminRepo,
	db pinger,
	heartbeatTimeout time.Duration,
	retention service.RetentionConfig,
	allowSignup bool,
) *Handler {
	if heartbeatTimeout <= 0 {
		heartbeatTimeout = 90 * time.Second
	}
	return &Handler{
		auth:             auth,
		metrics:          metrics,
		servers:          servers,
		events:           events,
		admin:            admin,
		db:               db,
		heartbeatTimeout: heartbeatTimeout,
		retention:        retention,
		allowSignup:      allowSignup,
	}
}

func parseLimit(raw string, fallback, max int) int {
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return fallback
	}
	if n > max {
		return max
	}
	return n
}

func parseTimeParam(raw string) (time.Time, error) {
	if raw == "" {
		return time.Time{}, nil
	}
	return time.Parse(time.RFC3339, raw)
}
