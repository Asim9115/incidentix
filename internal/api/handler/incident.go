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
