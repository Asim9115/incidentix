package handler

import (
	"log"
	"net/http"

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

	incident, err := h.events.GetIncidentByID(c.Request.Context(), id)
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

	resolved, err := h.events.ResolveIncidentByID(c.Request.Context(), id)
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
