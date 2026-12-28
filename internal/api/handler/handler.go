package handler

import (
	"context"
	"strconv"
	"time"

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
	db               pinger
	heartbeatTimeout time.Duration
}

func New(auth *service.AuthService, metrics *service.MetricsService, servers *service.ServersService, events *service.EventsService, db pinger, heartbeatTimeout time.Duration) *Handler {
	if heartbeatTimeout <= 0 {
		heartbeatTimeout = 90 * time.Second
	}
	return &Handler{
		auth:             auth,
		metrics:          metrics,
		servers:          servers,
		events:           events,
		db:               db,
		heartbeatTimeout: heartbeatTimeout,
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
