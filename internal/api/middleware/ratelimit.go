package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

type clientLimiter struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

const (
	limiterTTL      = 10 * time.Minute
	cleanupInterval = 5 * time.Minute
	maxTrackedIPs   = 10000
)

// RateLimit enforces an in-memory per-IP token bucket using golang.org/x/time/rate.
func RateLimit(rps float64, burst int) gin.HandlerFunc {
	if rps <= 0 || burst <= 0 {
		return func(c *gin.Context) { c.Next() }
	}

	var (
		mu          sync.Mutex
		clients     = make(map[string]*clientLimiter)
		lastCleanup = time.Now()
	)

	return func(c *gin.Context) {
		if c.Request.Method == http.MethodOptions {
			c.Next()
			return
		}

		ip := c.ClientIP()
		now := time.Now()

		mu.Lock()
		if now.Sub(lastCleanup) > cleanupInterval || len(clients) >= maxTrackedIPs {
			for k, v := range clients {
				if now.Sub(v.lastSeen) > limiterTTL {
					delete(clients, k)
				}
			}
			lastCleanup = now
			// Hard cap fallback if an IP-spoofing flood fills the map before TTL expires.
			if len(clients) >= maxTrackedIPs {
				clients = make(map[string]*clientLimiter)
			}
		}

		entry, exists := clients[ip]
		if !exists {
			entry = &clientLimiter{
				limiter: rate.NewLimiter(rate.Limit(rps), burst),
			}
			clients[ip] = entry
		}
		entry.lastSeen = now
		allowed := entry.limiter.Allow()
		mu.Unlock()

		if !allowed {
			c.Header("Retry-After", "1")
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error": "rate limit exceeded",
			})
			return
		}

		c.Next()
	}
}
