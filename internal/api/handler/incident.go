package handler

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/asim9115/incidentix/internal/api/middleware"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

func (h *Handler) ListIncidents(c *gin.Context) {
	status := c.Query("status")
	if status != "" && status != "open" && status != "solved" && status != "investigating" && status != "reported" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid status filter"})
		return
	}

	incidents, err := h.events.ListIncidents(c.Request.Context(), repository.IncidentsFilter{
		UserID:   c.GetString(middleware.UserID),
		ServerID: c.Query("server_id"),
		Status:   status,
		Severity: c.Query("severity"),
		Limit:    parseLimit(c.Query("limit"), 100, 500),
	})
	if err != nil {
		log.Printf("list incidents failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, incidents)
}

func (h *Handler) GetIncidentByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "incident id is required"})
		return
	}

	userID := c.GetString(middleware.UserID)
	incident, err := h.events.GetIncidentByIDForUser(c.Request.Context(), id, userID)
	if err != nil {
		log.Printf("get incident failed (id=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if incident == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "incident not found"})
		return
	}
	c.JSON(http.StatusOK, incident)
}

func (h *Handler) ResolveIncidentByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "incident id is required"})
		return
	}

	userID := c.GetString(middleware.UserID)
	resolved, err := h.events.ResolveIncidentByIDForUser(c.Request.Context(), id, userID)
	if err != nil {
		log.Printf("resolve incident by id failed (id=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !resolved {
		c.JSON(http.StatusNotFound, gin.H{"error": "open incident not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "solved"})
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

