package router

import (
	"github.com/asim9115/incidentix/internal/api/config"
	"github.com/asim9115/incidentix/internal/api/database"
	"github.com/asim9115/incidentix/internal/api/handler"
	"github.com/asim9115/incidentix/internal/api/middleware"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/service"
	"github.com/asim9115/incidentix/internal/api/webhook"
	"github.com/gin-gonic/gin"
)

const (
	defaultBodyLimit  int64 = 1 << 20 // 1 MB
	incidentBodyLimit int64 = 5 << 20 // 5 MB
)

func New(db *database.DataBase, cfg *config.Config) *gin.Engine {
	r := gin.New()
	_ = r.SetTrustedProxies([]string{"127.0.0.1", "::1"})
	r.Use(gin.Logger(), gin.Recovery(), middleware.CORS(cfg.CORS_ALLOWED_ORIGINS))

	mrepo := repository.NewMetricsRepo(db)
	metrics := service.NewMetricsService(mrepo)
	srepo := repository.NewServerRepo(db)
	servers := service.NewServersService(srepo)
	erepo := repository.NewEventsRepo(db)
	wh := webhook.New(cfg.DISCORD_WEBHOOK_URL, cfg.DISCORD_USER_ID)
	events := service.NewEventsService(erepo, wh)
	adminRepo := repository.NewAdminRepo(db)

	h := handler.New(metrics, servers, events, db, cfg.HEARTBEAT_TIMEOUT)

	r.GET("/healthz", h.Healthz)
	r.GET("/readyz", h.Readyz)

	agent := r.Group("/")
	agent.Use(middleware.RateLimit(20, 60), middleware.ApiKeyAuth(srepo))
	{
		agent.POST("/v1/agents/metrics", middleware.MaxBodySize(defaultBodyLimit), h.HandleHeartBeats)
		agent.POST("/v1/agents/logs", middleware.MaxBodySize(defaultBodyLimit), h.HandleLogs)
		agent.POST("/v1/incidents", middleware.MaxBodySize(incidentBodyLimit), h.HandleIncidents)
		agent.POST("/v1/incidents/resolve", middleware.MaxBodySize(defaultBodyLimit), h.ResolveIncident)
	}

	admin := r.Group("/")
	admin.Use(middleware.RateLimit(10, 30), middleware.AdminMiddleware(adminRepo, cfg.ADMIN_API_KEY))
	{
		admin.GET("/v1/servers", h.ListServers)
		admin.POST("/v1/agents/server", middleware.MaxBodySize(defaultBodyLimit), h.RegisterServer)
		admin.GET("/v1/metrics", h.ListMetrics)
		admin.GET("/v1/logs", h.ListLogs)
		admin.GET("/v1/incidents", h.ListIncidents)
		admin.GET("/v1/incidents/:id", h.GetIncidentByID)
		admin.POST("/v1/incidents/:id/resolve", middleware.MaxBodySize(defaultBodyLimit), h.ResolveIncidentByID)
	}

	return r
}
