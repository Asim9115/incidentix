package handler

import (
	"log"
	"net/http"
	"strings"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

type ServerRegistration struct {
	Name string `json:"name"`
}

func (h *Handler) RegisterServer(c *gin.Context) {
	var s ServerRegistration
	if err := c.ShouldBindBodyWithJSON(&s); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	name := strings.TrimSpace(s.Name)
	if name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name is required"})
		return
	}

	server := repository.Server{Name: name}
	if err := h.servers.CreateServer(c.Request.Context(), &server); err != nil {
		log.Printf("create server failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"server_id": server.ID,
		"name":      server.Name,
		"token":     server.Token,
	})
}

func (h *Handler) ListServers(c *gin.Context) {
	servers, err := h.servers.GetAll(c.Request.Context(), h.heartbeatTimeout)
	if err != nil {
		log.Printf("list servers failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, servers)
}
