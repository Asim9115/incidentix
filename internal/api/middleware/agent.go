package middleware

import (
	"context"
	"log"
	"net/http"
	"strings"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const ServerID = "server_id"
const ServerToken = "server"
const ServerRecord = "server_record"

type serverLookup interface {
	GetServerByToken(ctx context.Context, token string) (*repository.Server, error)
}

func extractAPIKey(c *gin.Context) string {
	parts := strings.Fields(c.GetHeader("Authorization"))
	if len(parts) != 2 || parts[0] != "Bearer" {
		return ""
	}
	return parts[1]
}

func ApiKeyAuth(repos serverLookup) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawKey := extractAPIKey(c)
		if rawKey == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "provide Authorization: Bearer <token>",
			})
			return
		}

		server, err := repos.GetServerByToken(c.Request.Context(), rawKey)
		if err != nil {
			log.Printf("agent auth lookup failed: %v", err)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "internal server error",
			})
			return
		}
		if server == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token",
			})
			return
		}

		c.Set(ServerID, server.ID)
		c.Set(ServerRecord, server)
		c.Next()
	}
}
