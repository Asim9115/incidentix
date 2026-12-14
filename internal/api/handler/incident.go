package handler

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (h *Handler) DisplayAllIncidents(c *gin.Context) {
	incidents, err := h.events.DisplayIncidents(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusAccepted, incidents)
}

func (h *Handler) ResolveIncidentByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "incident id is required"})
		return
	}

	resolved, err := h.events.ResolveIncidentByID(c, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if !resolved {
		c.JSON(http.StatusNotFound, gin.H{"error": "open incident not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "solved"})
}
