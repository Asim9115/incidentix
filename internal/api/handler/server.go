package handler

import (
	"errors"
	"log"
	"net/http"
	"strings"

	"github.com/asim9115/incidentix/internal/api/middleware"
	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/service"
	"github.com/gin-gonic/gin"
)

type ServerRegistration struct {
	Name string `json:"name"`
	service.ServerConfigInput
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

	userID := c.GetString(middleware.UserID)
	server, err := h.servers.CreateServer(c.Request.Context(), userID, name, s.ServerConfigInput)
	if err != nil {
		if errors.Is(err, service.ErrValidation) {
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
			return
		}
		log.Printf("create server failed (user=%s): %v", userID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"server_id": server.ID,
		"name":      server.Name,
		"token":     server.Token,
		"server":    server,
	})
}

func (h *Handler) ListServers(c *gin.Context) {
	userID := c.GetString(middleware.UserID)
	servers, err := h.servers.GetAllByUser(c.Request.Context(), userID, h.heartbeatTimeout)
	if err != nil {
		log.Printf("list servers failed (user=%s): %v", userID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, servers)
}

func (h *Handler) UpdateServerConfig(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "server id is required"})
		return
	}

	var input service.ServerConfigInput
	if err := c.ShouldBindBodyWithJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	userID := c.GetString(middleware.UserID)
	srv, err := h.servers.UpdateConfigByUser(c.Request.Context(), id, userID, input)
	if err != nil {
		if errors.Is(err, service.ErrValidation) {
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
			return
		}
		log.Printf("update server config failed (server=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if srv == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "server not found"})
		return
	}

	c.JSON(http.StatusOK, srv)
}

func (h *Handler) RotateServerToken(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "server id is required"})
		return
	}

	userID := c.GetString(middleware.UserID)
	token, ok, err := h.servers.RotateTokenByUser(c.Request.Context(), id, userID)
	if err != nil {
		log.Printf("rotate token failed (server=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !ok {
		c.JSON(http.StatusNotFound, gin.H{"error": "server not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"server_id": id,
		"token":     token,
	})
}

func (h *Handler) DeleteServer(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "server id is required"})
		return
	}

	userID := c.GetString(middleware.UserID)
	deleted, err := h.servers.DeleteByUser(c.Request.Context(), id, userID)
	if err != nil {
		log.Printf("delete server failed (server=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !deleted {
		c.JSON(http.StatusNotFound, gin.H{"error": "server not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *Handler) GetAgentConfig(c *gin.Context) {
	val, ok := c.Get(middleware.ServerRecord)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}
	srv, ok := val.(*repository.Server)
	if !ok || srv == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid server identity"})
		return
	}

	openFingerprints, err := h.events.ListOpenFingerprints(c.Request.Context(), srv.ID)
	if err != nil {
		log.Printf("list open fingerprints failed (server=%s): %v", srv.ID, err)
		openFingerprints = []string{}
	}

	c.JSON(http.StatusOK, gin.H{
		"server_id":           srv.ID,
		"config_version":      srv.ConfigVersion,
		"preset":              srv.Preset,
		"scrape_interval_sec": srv.ScrapeIntervalSec,
		"cpu_max":             srv.CPUMax,
		"memory_max":          srv.MemoryMax,
		"disk_max":            srv.DiskMax,
		"log_window_sec":      srv.LogWindowSec,
		"log_4xx_max":         srv.Log4xxMax,
		"log_5xx_max":         srv.Log5xxMax,
		"open_fingerprints":   openFingerprints,
	})
}
