package middleware

import (
	"context"
	"log"
	"net/http"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const (
	UserID    = "user_id"
	UserEmail = "user_email"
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
		c.Set(AuthToken, rawToken)
		c.Next()
	}
}
