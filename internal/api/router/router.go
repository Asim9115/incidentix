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
	urepo := repository.NewUserRepo(db)
	auth := service.NewAuthService(urepo, wh, cfg.ADMIN_EMAIL)
	adminRepo := repository.NewAdminRepo(db)

	h := handler.New(auth, metrics, servers, events, adminRepo, db, cfg.HEARTBEAT_TIMEOUT, service.RetentionConfig{
		MetricsDays:   cfg.RETENTION_METRICS_DAYS,
		LogsDays:      cfg.RETENTION_LOGS_DAYS,
		IncidentsDays: cfg.RETENTION_INCIDENTS_DAYS,
	}, cfg.ALLOW_SIGNUP)

	r.GET("/healthz", h.Healthz)
	r.GET("/readyz", h.Readyz)

	authPublic := r.Group("/v1/auth")
	authPublic.Use(middleware.RateLimit(5, 10), middleware.MaxBodySize(defaultBodyLimit))
	{
		authPublic.GET("/options", h.GetAuthOptions)
		authPublic.POST("/signup", h.Signup)
		authPublic.POST("/login", h.Login)
	}

	agent := r.Group("/")
	agent.Use(middleware.RateLimit(20, 60), middleware.ApiKeyAuth(srepo))
	{
		agent.GET("/v1/agents/config", h.GetAgentConfig)
		agent.POST("/v1/agents/metrics", middleware.MaxBodySize(defaultBodyLimit), h.HandleHeartBeats)
		agent.POST("/v1/agents/logs", middleware.MaxBodySize(defaultBodyLimit), h.HandleLogs)
		agent.POST("/v1/incidents", middleware.MaxBodySize(incidentBodyLimit), h.HandleIncidents)
		agent.POST("/v1/incidents/resolve", middleware.MaxBodySize(defaultBodyLimit), h.ResolveIncident)
	}

	user := r.Group("/")
	user.Use(middleware.RateLimit(10, 30), middleware.UserAuth(urepo))
	{
		user.POST("/v1/auth/logout", h.Logout)
		user.GET("/v1/auth/me", h.GetMe)
		user.PATCH("/v1/auth/me", middleware.MaxBodySize(defaultBodyLimit), h.UpdateMe)
		user.POST("/v1/auth/test-webhook", h.TestWebhook)

		user.GET("/v1/servers", h.ListServers)
		user.POST("/v1/agents/server", middleware.MaxBodySize(defaultBodyLimit), h.RegisterServer)
		user.PATCH("/v1/servers/:id/config", middleware.MaxBodySize(defaultBodyLimit), h.UpdateServerConfig)
		user.POST("/v1/servers/:id/rotate-token", middleware.MaxBodySize(defaultBodyLimit), h.RotateServerToken)
		user.DELETE("/v1/servers/:id", h.DeleteServer)

		user.GET("/v1/metrics", h.ListMetrics)
		user.GET("/v1/logs", h.ListLogs)
		user.GET("/v1/incidents", h.ListIncidents)
		user.GET("/v1/incidents/:id", h.GetIncidentByID)
		user.POST("/v1/incidents/:id/resolve", middleware.MaxBodySize(defaultBodyLimit), h.ResolveIncidentByID)
	}

	admin := r.Group("/v1/admin")
	admin.Use(middleware.RateLimit(10, 30), middleware.AdminSessionOrKey(urepo, cfg.ADMIN_API_KEY))
	{
		admin.GET("/overview", h.AdminOverview)
		admin.GET("/users", h.AdminListUsers)
		admin.POST("/users", middleware.MaxBodySize(defaultBodyLimit), h.AdminCreateUser)
		admin.PATCH("/users/:id/role", middleware.MaxBodySize(defaultBodyLimit), h.AdminUpdateUserRole)
		admin.DELETE("/users/:id", h.AdminDeleteUser)
		admin.GET("/servers", h.AdminListServers)
		admin.DELETE("/servers/:id", h.AdminDeleteServer)
		admin.GET("/incidents", h.AdminListIncidents)
		admin.POST("/incidents/:id/resolve", h.AdminResolveIncident)
		admin.POST("/retention/run", h.AdminRunRetention)
	}

	return r
}
