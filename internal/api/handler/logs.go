package handler

import (
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/asim9115/incidentix/internal/api/middleware"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

type LogEntry struct {
	Timestamp   time.Time         `json:"timestamp"`
	Hostname    string            `json:"hostname"`
	Service     string            `json:"service"`
	Environment string            `json:"environment"`
	PID         string            `json:"pid"`
	Severity    string            `json:"severity"`
	Message     string            `json:"message"`
	Source      string            `json:"source"`
	Cursor      string            `json:"cursor"`
	ClientIP    string            `json:"client_ip,omitempty"`
	Method      string            `json:"method,omitempty"`
	Route       string            `json:"route,omitempty"`
	StatusCode  int               `json:"status_code,omitempty"`
	Attributes  map[string]string `json:"attributes,omitempty"`
}

type Incident struct {
	Type        string          `json:"type"`
	Severity    string          `json:"severity"`
	Fingerprint string          `json:"fingerprint,omitempty"`
	DetectedAt  time.Time       `json:"detected_at,omitempty"`
	Metrics     json.RawMessage `json:"metrics,omitempty"`
	Logs        json.RawMessage `json:"logs,omitempty"`
}

type ResolveIncidentRequest struct {
	Fingerprint string `json:"fingerprint"`
}

func (h *Handler) HandleLogs(c *gin.Context) {
	var entry LogEntry
	if err := c.ShouldBindBodyWithJSON(&entry); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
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
	if entry.Timestamp.IsZero() || entry.Message == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "timestamp and message are required"})
		return
	}

	data, err := json.Marshal(entry)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid log payload"})
		return
	}
	if err := h.events.StoreLog(c.Request.Context(), serverID, entry.Timestamp.UTC(), entry.Source, entry.Service, entry.Severity, entry.Message, entry.Cursor, data); err != nil {
		log.Printf("store log failed (server=%s): %v", serverID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusAccepted, "stored")
}

func (h *Handler) ListLogs(c *gin.Context) {
	before, err := parseTimeParam(c.Query("before"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid before timestamp (use RFC3339)"})
		return
	}

	logs, err := h.events.ListLogs(c.Request.Context(), repository.LogsFilter{
		ServerID: c.Query("server_id"),
		Severity: c.Query("severity"),
		Service:  c.Query("service"),
		Query:    c.Query("q"),
		Before:   before,
		Limit:    parseLimit(c.Query("limit"), 100, 500),
	})
	if err != nil {
		log.Printf("list logs failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, logs)
}

func (h *Handler) HandleIncidents(c *gin.Context) {
	var incident Incident
	if err := c.ShouldBindBodyWithJSON(&incident); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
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
	if incident.Type == "" || incident.Severity == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "type and severity are required"})
		return
	}

	data, err := json.Marshal(incident)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid incident payload"})
		return
	}
	res, err := h.events.StoreIncident(c.Request.Context(), serverID, incident.Type, incident.Severity, incident.Fingerprint, incident.DetectedAt, data)
	if err != nil {
		log.Printf("store incident failed (server=%s): %v", serverID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusAccepted, gin.H{
		"id":           res.ID,
		"status":       res.Status,
		"deduplicated": !res.Created,
	})
}

func (h *Handler) ResolveIncident(c *gin.Context) {
	var req ResolveIncidentRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.Fingerprint == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "fingerprint is required"})
		return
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

	resolved, err := h.events.ResolveIncidentByFingerprint(c.Request.Context(), serverID, req.Fingerprint)
	if err != nil {
		log.Printf("resolve incident failed (server=%s): %v", serverID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !resolved {
		c.JSON(http.StatusNotFound, gin.H{"status": "not_found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "solved"})
}
