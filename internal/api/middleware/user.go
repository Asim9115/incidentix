package middleware

import (
	"context"
	"crypto/subtle"
	"log"
	"net/http"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const (
	UserID    = "user_id"
	UserEmail = "user_email"
	UserRole  = "user_role"
	AuthToken = "auth_token"
)

type sessionLookup interface {
	GetUserBySessionToken(ctx context.Context, rawToken string) (*repository.User, error)
}

// UserAuth authenticates dashboard routes using a hashed opaque user session token.
func UserAuth(sessions sessionLookup) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawToken := extractAPIKey(c)
		if rawToken == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "provide Authorization: Bearer <token>",
			})
			return
		}

		user, err := sessions.GetUserBySessionToken(c.Request.Context(), rawToken)
		if err != nil {
			log.Printf("user session lookup failed: %v", err)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "internal server error",
			})
			return
		}
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid or expired session",
			})
			return
		}

		c.Set(UserID, user.ID)
		c.Set(UserEmail, user.Email)
		c.Set(UserRole, user.Role)
		c.Set(AuthToken, rawToken)
		c.Next()
	}
}

// AdminSessionOrKey allows either a valid user session with role="admin"
// or the configured ADMIN_API_KEY bearer token.
func AdminSessionOrKey(sessions sessionLookup, adminAPIKey string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawToken := extractAPIKey(c)
		if rawToken == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "provide Authorization: Bearer <token>",
			})
			return
		}

		if adminAPIKey != "" && subtle.ConstantTimeCompare([]byte(rawToken), []byte(adminAPIKey)) == 1 {
			c.Set(UserID, "env-admin")
			c.Set(UserRole, "admin")
			c.Next()
			return
		}

		if sessions == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token",
			})
			return
		}

		user, err := sessions.GetUserBySessionToken(c.Request.Context(), rawToken)
		if err != nil {
			log.Printf("admin session lookup failed: %v", err)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "internal server error",
			})
			return
		}
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid or expired session",
			})
			return
		}
		if user.Role != "admin" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error": "admin access required",
			})
			return
		}

		c.Set(UserID, user.ID)
		c.Set(UserEmail, user.Email)
		c.Set(UserRole, user.Role)
		c.Set(AuthToken, rawToken)
		c.Next()
	}
}
