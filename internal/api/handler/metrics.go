package handler

import (
	"crypto/rand"
	"log"
	"math"
	"net/http"
	"time"

	"github.com/asim9115/incidentix/internal/api/middleware"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

type TempMetrics struct {
	CPU       CPU       `json:"cpu"`
	Memory    Memory    `json:"memory"`
	Disk      Disk      `json:"disk"`
	Timestamp time.Time `json:"timestamp"`
}

type CPU struct {
	Valid bool    `json:"-"`
	Usage float64 `json:"usage_percent"`
}

type Memory struct {
	Total uint64  `json:"total_bytes"`
	Used  uint64  `json:"used_bytes"`
	Usage float64 `json:"usage_percent"`
}

type Disk struct {
	Total uint64  `json:"total_bytes"`
	Used  uint64  `json:"used_bytes"`
	Usage float64 `json:"usage_percent"`
}

func validPercent(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0) && v >= 0 && v <= 100
}

func (h *Handler) HandleHeartBeats(c *gin.Context) {
	var m TempMetrics
	if err := c.ShouldBindBodyWithJSON(&m); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	if !validPercent(m.CPU.Usage) || !validPercent(m.Memory.Usage) || !validPercent(m.Disk.Usage) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "usage_percent values must be between 0 and 100"})
		return
	}

	if m.Timestamp.IsZero() {
		m.Timestamp = time.Now().UTC()
	}

	serverValue, ok := c.Get(middleware.ServerID)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}
	serverID, ok := serverValue.(string)
	if !ok || serverID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid server identity"})
		return
	}

	ctx := c.Request.Context()
	if err := h.metrics.StoreMetrics(ctx, rand.Text(), serverID, m.CPU.Usage, m.Memory.Usage, m.Disk.Usage, m.Timestamp.UTC()); err != nil {
		log.Printf("store metrics failed (server=%s): %v", serverID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	cfgVersion, err := h.servers.TouchLastSeen(ctx, serverID, int64(m.Memory.Total), int64(m.Disk.Total))
	if err != nil {
		log.Printf("touch last_seen_at failed (server=%s): %v", serverID, err)
	}
	if _, err := h.events.ResolveIncidentByFingerprint(ctx, serverID, HostUnreachableFingerprint); err != nil {
		log.Printf("resolve HOST_UNREACHABLE failed (server=%s): %v", serverID, err)
	}

	c.JSON(http.StatusAccepted, gin.H{
		"status":         "stored",
		"config_version": cfgVersion,
	})
}

func (h *Handler) ListMetrics(c *gin.Context) {
	from, err := parseTimeParam(c.Query("from"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid from timestamp (use RFC3339)"})
		return
	}
	to, err := parseTimeParam(c.Query("to"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid to timestamp (use RFC3339)"})
		return
	}

	metrics, err := h.metrics.List(c.Request.Context(), repository.MetricsFilter{
		UserID:   c.GetString(middleware.UserID),
		ServerID: c.Query("server_id"),
		From:     from,
		To:       to,
		Limit:    parseLimit(c.Query("limit"), 200, 1000),
	})
	if err != nil {
		log.Printf("list metrics failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, metrics)
}
