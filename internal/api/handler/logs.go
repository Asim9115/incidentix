package handler

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/asim9115/incidentix/internal/api/middleware"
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
	Type     string          `json:"type"`
	Severity string          `json:"severity"`
	Metrics  json.RawMessage `json:"metrics,omitempty"`
	Logs     json.RawMessage `json:"logs,omitempty"`
}

func (h *Handler) HandleLogs(c *gin.Context) {
	var entry LogEntry
	if err := c.ShouldBindBodyWithJSON(&entry); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.events.StoreLog(c, serverID, entry.Timestamp, entry.Source, entry.Service, entry.Severity, entry.Message, entry.Cursor, data); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusAccepted, "stored")
}

func (h *Handler) DisplayAllLogs(c *gin.Context) {
	logs, err := h.events.DisplayLogs(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusAccepted, logs)
}

func (h *Handler) HandleIncidents(c *gin.Context) {
	var incident Incident
	if err := c.ShouldBindBodyWithJSON(&incident); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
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
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.events.StoreIncident(c, serverID, incident.Type, incident.Severity, data); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusAccepted, gin.H{"status": "accepted"})
}
