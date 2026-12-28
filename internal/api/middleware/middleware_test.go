package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/gin-gonic/gin"
)

type stubAdminLookup struct {
	admin *repository.Admin
	err   error
}

func (s stubAdminLookup) GetByToken(_ context.Context, _ string) (*repository.Admin, error) {
	return s.admin, s.err
}

type stubServerLookup struct {
	server *repository.Server
	err    error
}

func (s stubServerLookup) GetServerByToken(_ context.Context, _ string) (*repository.Server, error) {
	return s.server, s.err
}

func TestAdminMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)

	tests := []struct {
		name       string
		authHeader string
		envKey     string
		lookup     stubAdminLookup
		wantStatus int
		wantID     string
	}{
		{
			name:       "missing header",
			envKey:     "secret-key",
			wantStatus: http.StatusUnauthorized,
		},
		{
			name:       "env key match",
			authHeader: "Bearer secret-key",
			envKey:     "secret-key",
			wantStatus: http.StatusOK,
			wantID:     "env-admin",
		},
		{
			name:       "db token match",
			authHeader: "Bearer db-token",
			lookup: stubAdminLookup{
				admin: &repository.Admin{Id: "adm-1", UserName: "alice"},
			},
			wantStatus: http.StatusOK,
			wantID:     "adm-1",
		},
		{
			name:       "invalid token returns 401",
			authHeader: "Bearer bad-token",
			envKey:     "secret-key",
			lookup:     stubAdminLookup{admin: nil},
			wantStatus: http.StatusUnauthorized,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.GET("/test", AdminMiddleware(tc.lookup, tc.envKey), func(c *gin.Context) {
				id, _ := c.Get(AdminID)
				c.JSON(http.StatusOK, gin.H{"id": id})
			})

			req := httptest.NewRequest(http.MethodGet, "/test", nil)
			if tc.authHeader != "" {
				req.Header.Set("Authorization", tc.authHeader)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			if w.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body=%s)", w.Code, tc.wantStatus, w.Body.String())
			}
			if tc.wantID != "" && w.Body.String() != `{"id":"`+tc.wantID+`"}` {
				t.Fatalf("body = %s, want id=%s", w.Body.String(), tc.wantID)
			}
		})
	}
}

func TestApiKeyAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.GET("/ok", ApiKeyAuth(stubServerLookup{
		server: &repository.Server{ID: "srv-1"},
	}), func(c *gin.Context) {
		id, _ := c.Get(ServerID)
		c.JSON(http.StatusOK, gin.H{"server_id": id})
	})
	r.GET("/deny", ApiKeyAuth(stubServerLookup{server: nil}), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest(http.MethodGet, "/ok", nil)
	req.Header.Set("Authorization", "Bearer idx-123")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("/ok status = %d, want 200", w.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/deny", nil)
	req.Header.Set("Authorization", "Bearer wrong")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("/deny status = %d, want 401", w.Code)
	}
}

func TestCORS(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.Use(CORS([]string{"https://incidentix.vercel.app/"}))
	r.GET("/v1/servers", func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	// Allowed preflight
	req := httptest.NewRequest(http.MethodOptions, "/v1/servers", nil)
	req.Header.Set("Origin", "https://incidentix.vercel.app")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNoContent {
		t.Fatalf("preflight status = %d, want 204", w.Code)
	}
	if got := w.Header().Get("Access-Control-Allow-Origin"); got != "https://incidentix.vercel.app" {
		t.Fatalf("allow-origin = %q, want https://incidentix.vercel.app", got)
	}

	// Disallowed origin preflight
	req = httptest.NewRequest(http.MethodOptions, "/v1/servers", nil)
	req.Header.Set("Origin", "https://evil.example.com")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("disallowed preflight status = %d, want 403", w.Code)
	}
	if got := w.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("unexpected allow-origin = %q", got)
	}
}

func TestRateLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.Use(RateLimit(1, 2))
	r.GET("/ping", func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.RemoteAddr = "203.0.113.10:1234"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("request %d status = %d, want 200", i+1, w.Code)
		}
	}

	req := httptest.NewRequest(http.MethodGet, "/ping", nil)
	req.RemoteAddr = "203.0.113.10:1234"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("3rd request status = %d, want 429", w.Code)
	}
	if w.Header().Get("Retry-After") != "1" {
		t.Fatalf("Retry-After = %q, want 1", w.Header().Get("Retry-After"))
	}

	// Different IP has its own bucket.
	reqOther := httptest.NewRequest(http.MethodGet, "/ping", nil)
	reqOther.RemoteAddr = "203.0.113.11:1234"
	wOther := httptest.NewRecorder()
	r.ServeHTTP(wOther, reqOther)
	if wOther.Code != http.StatusOK {
		t.Fatalf("other IP status = %d, want 200", wOther.Code)
	}
}

type stubSessionLookup struct {
	user *repository.User
	err  error
}

func (s stubSessionLookup) GetUserBySessionToken(_ context.Context, _ string) (*repository.User, error) {
	return s.user, s.err
}

func TestUserAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.GET("/ok", UserAuth(stubSessionLookup{
		user: &repository.User{ID: "usr-1", Email: "a@b.com"},
	}), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"user_id": c.GetString(UserID)})
	})
	r.GET("/deny", UserAuth(stubSessionLookup{user: nil}), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest(http.MethodGet, "/ok", nil)
	req.Header.Set("Authorization", "Bearer ixs-123")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK || w.Body.String() != `{"user_id":"usr-1"}` {
		t.Fatalf("/ok = (%d, %s)", w.Code, w.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/deny", nil)
	req.Header.Set("Authorization", "Bearer bad")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("/deny status = %d, want 401", w.Code)
	}
}

func TestAdminSessionOrKey(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.GET("/user", AdminSessionOrKey(stubSessionLookup{
		user: &repository.User{ID: "usr-1", Role: "user"},
	}, "adm-key"), func(c *gin.Context) { c.Status(http.StatusOK) })
	r.GET("/admin", AdminSessionOrKey(stubSessionLookup{
		user: &repository.User{ID: "usr-2", Role: "admin"},
	}, "adm-key"), func(c *gin.Context) { c.Status(http.StatusOK) })

	// Non-admin user gets 403.
	req := httptest.NewRequest(http.MethodGet, "/user", nil)
	req.Header.Set("Authorization", "Bearer ixs-1")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("non-admin status = %d, want 403", w.Code)
	}

	// Admin user session gets 200.
	req = httptest.NewRequest(http.MethodGet, "/admin", nil)
	req.Header.Set("Authorization", "Bearer ixs-2")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("admin session status = %d, want 200", w.Code)
	}

	// ADMIN_API_KEY also gets 200.
	req = httptest.NewRequest(http.MethodGet, "/user", nil)
	req.Header.Set("Authorization", "Bearer adm-key")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("admin key status = %d, want 200", w.Code)
	}
}
