package middleware

import (
	"net/http"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

const AdminID = "admin_id"
const AdminUserName = "user_name"

func AdminMiddleware(repos *repository.AdminRepo) gin.HandlerFunc {
	return func (c *gin.Context)  {
		rawKey := extractAPIKey(c)
		if rawKey == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "provide Authorization: Bearer <token>",
			})
			return
		}

		admin, err := repos.GetByToken(c, rawKey)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "auth lookup failed",
			})
			return
		}

		if admin == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token",
			})
			return
		}

		c.Set(admin.Id, admin.UserName)
		c.Next()
	}
}