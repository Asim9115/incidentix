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

type SignupRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type UpdateProfileRequest struct {
	Name              string `json:"name"`
	DiscordUserID     string `json:"discord_user_id"`
	DiscordWebhookURL string `json:"discord_webhook_url"`
}

func (h *Handler) GetAuthOptions(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"signup_enabled": h.allowSignup,
	})
}

func (h *Handler) Signup(c *gin.Context) {
	if !h.allowSignup {
		c.JSON(http.StatusForbidden, gin.H{"error": "public signup is disabled"})
		return
	}

	var req SignupRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	res, err := h.auth.Signup(c.Request.Context(), req.Email, req.Password, req.Name)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrValidation):
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
		case errors.Is(err, repository.ErrDuplicateEmail):
			c.JSON(http.StatusConflict, gin.H{"error": "an account with this email already exists"})
		default:
			log.Printf("signup failed: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		}
		return
	}

	c.JSON(http.StatusCreated, res)
}

func (h *Handler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	res, err := h.auth.Login(c.Request.Context(), req.Email, req.Password)
	if err != nil {
		if errors.Is(err, service.ErrInvalidCredentials) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid email or password"})
			return
		}
		log.Printf("login failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *Handler) Logout(c *gin.Context) {
	token, _ := c.Get(middleware.AuthToken)
	rawToken, _ := token.(string)
	if rawToken != "" {
		if err := h.auth.Logout(c.Request.Context(), rawToken); err != nil {
			log.Printf("logout failed: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
			return
		}
	}
	c.JSON(http.StatusOK, gin.H{"status": "logged_out"})
}

func (h *Handler) GetMe(c *gin.Context) {
	userID := c.GetString(middleware.UserID)
	user, err := h.auth.GetProfile(c.Request.Context(), userID)
	if err != nil {
		log.Printf("get profile failed (user=%s): %v", userID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *Handler) UpdateMe(c *gin.Context) {
	var req UpdateProfileRequest
	if err := c.ShouldBindBodyWithJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	userID := c.GetString(middleware.UserID)
	user, err := h.auth.UpdateProfile(c.Request.Context(), userID, req.Name, req.DiscordUserID, req.DiscordWebhookURL)
	if err != nil {
		if errors.Is(err, service.ErrValidation) {
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
			return
		}
		log.Printf("update profile failed (user=%s): %v", userID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}
	if user == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *Handler) TestWebhook(c *gin.Context) {
	userID := c.GetString(middleware.UserID)
	if err := h.auth.SendTestWebhook(c.Request.Context(), userID); err != nil {
		if errors.Is(err, service.ErrValidation) {
			c.JSON(http.StatusBadRequest, gin.H{"error": strings.TrimPrefix(err.Error(), service.ErrValidation.Error()+": ")})
			return
		}
		log.Printf("test webhook failed (user=%s): %v", userID, err)
		c.JSON(http.StatusBadGateway, gin.H{"error": "failed to deliver test alert to Discord"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "sent"})
}
