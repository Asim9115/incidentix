package middleware

import (
	"net/http"
	"strings"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const ServerID = "server_id"
const ServerToken = "server"

func extractAPIKey(c *gin.Context) string {
	bearer := c.GetHeader("Authorization")
	
	if strings.HasPrefix(bearer, "Bearer ") {
		return strings.TrimPrefix(bearer, "Bearer ")
	}

	if strings.HasPrefix(bearer, "Bearer") {
		return strings.TrimPrefix(bearer, "Bearer")
	}
	return ""
}

func ApiKeyAuth(repos *repository.ServerRepo) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawKey := extractAPIKey(c)

		if rawKey == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error":"missing API key, provide Bearer token",
			})
			return 
		}

		server, err := repos.GetServerByToken(c, rawKey)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error":"auth lookup failed"})
			return 
		}

		if server == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error":"invalid token"})
			return 
		}

		c.Set(ServerID, server.Name)
		c.Set(ServerToken, server.Token)
		c.Next()

	}
}