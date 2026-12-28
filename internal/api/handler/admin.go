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

type UpdateRoleRequest struct {
	Role string `json:"role"`
}

type AdminCreateUserRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
	Role     string `json:"role"`
}

func (h *Handler) AdminOverview(c *gin.Context) {
	overview, err := h.admin.GetDBOverview(c.Request.Context(), h.heartbeatTimeout)
	if err != nil {
		log.Printf("admin overview failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, overview)
}

func (h *Handler) AdminListUsers(c *gin.Context) {
	users, err := h.admin.ListUsers(c.Request.Context())
	if err != nil {
		log.Printf("admin list users failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, users)
}

func (h *Handler) AdminCreateUser(c *gin.Context) {
	var req AdminCreateUserRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	user, err := h.auth.CreateUserByAdmin(c.Request.Context(), req.Email, req.Password, req.Name, req.Role)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrValidation):
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
		case errors.Is(err, repository.ErrDuplicateEmail):
			c.JSON(http.StatusConflict, gin.H{"error": "an account with this email already exists"})
		default:
			log.Printf("admin create user failed: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		}
		return
	}

	c.JSON(http.StatusCreated, gin.H{"user": user})
}

func (h *Handler) AdminUpdateUserRole(c *gin.Context) {
	targetID := c.Param("id")
	if targetID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user id is required"})
		return
	}
	if targetID == c.GetString(middleware.UserID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cannot change your own role"})
		return
	}

	var req UpdateRoleRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	role := strings.ToLower(strings.TrimSpace(req.Role))
	if role != "user" && role != "admin" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "role must be user or admin"})
		return
	}

	updated, err := h.admin.UpdateUserRole(c.Request.Context(), targetID, role)
	if err != nil {
		log.Printf("admin update role failed (user=%s): %v", targetID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !updated {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "updated", "role": role})
}

func (h *Handler) AdminDeleteUser(c *gin.Context) {
	targetID := c.Param("id")
	if targetID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user id is required"})
		return
	}
	if targetID == c.GetString(middleware.UserID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cannot delete your own account"})
		return
	}

	deleted, err := h.admin.DeleteUser(c.Request.Context(), targetID)
	if err != nil {
		log.Printf("admin delete user failed (user=%s): %v", targetID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !deleted {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *Handler) AdminListServers(c *gin.Context) {
	servers, err := h.admin.ListAllServers(c.Request.Context(), h.heartbeatTimeout)
	if err != nil {
		log.Printf("admin list servers failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, servers)
}

func (h *Handler) AdminDeleteServer(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "server id is required"})
		return
	}

	deleted, err := h.admin.ForceDeleteServer(c.Request.Context(), id)
	if err != nil {
		log.Printf("admin delete server failed (server=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !deleted {
		c.JSON(http.StatusNotFound, gin.H{"error": "server not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *Handler) AdminListIncidents(c *gin.Context) {
	incidents, err := h.admin.ListAllIncidents(c.Request.Context(), parseLimit(c.Query("limit"), 100, 500))
	if err != nil {
		log.Printf("admin list incidents failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	c.JSON(http.StatusOK, incidents)
}

func (h *Handler) AdminResolveIncident(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "incident id is required"})
		return
	}

	resolved, err := h.events.ResolveIncidentByID(c.Request.Context(), id)
	if err != nil {
		log.Printf("admin resolve incident failed (id=%s): %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if !resolved {
		c.JSON(http.StatusNotFound, gin.H{"error": "open incident not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "solved"})
}

func (h *Handler) AdminRunRetention(c *gin.Context) {
	stats := service.RunRetentionOnce(c.Request.Context(), h.metrics, h.events, h.auth, h.retention)
	c.JSON(http.StatusOK, stats)
}
