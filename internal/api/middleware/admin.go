package middleware

import (
	"context"
	"crypto/subtle"
	"log"
	"net/http"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const AdminID = "admin_id"
const AdminUserName = "user_name"

type adminLookup interface {
	GetByToken(ctx context.Context, token string) (*repository.Admin, error)
}

// AdminMiddleware authenticates admin routes using ADMIN_API_KEY (constant-time)
// or a hashed token stored in the admin table.
func AdminMiddleware(repos adminLookup, adminAPIKey string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawKey := extractAPIKey(c)
		if rawKey == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "provide Authorization: Bearer <token>",
			})
			return
		}

		if adminAPIKey != "" && subtle.ConstantTimeCompare([]byte(rawKey), []byte(adminAPIKey)) == 1 {
			c.Set(AdminID, "env-admin")
			c.Set(AdminUserName, "env-admin")
			c.Next()
			return
		}

		if repos == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token",
			})
			return
		}

		admin, err := repos.GetByToken(c.Request.Context(), rawKey)
		if err != nil {
			log.Printf("admin auth lookup failed: %v", err)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "internal server error",
			})
			return
		}

		if admin == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token",
			})
			return
		}

		c.Set(AdminID, admin.Id)
		c.Set(AdminUserName, admin.UserName)
		c.Next()
	}
}
