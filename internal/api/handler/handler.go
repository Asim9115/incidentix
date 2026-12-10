package handler

import (
	"github.com/asim9115/incidentix/internal/api/service"
)

type Handler struct {
	metrics *service.MetricsService
	servers *service.ServersService
	events  *service.EventsService
}

func New(metrics *service.MetricsService, servers *service.ServersService, events *service.EventsService) *Handler {
	return &Handler{
		metrics: metrics,
		servers: servers,
		events:  events,
	}
}
