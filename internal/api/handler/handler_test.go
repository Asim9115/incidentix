package handler

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/asim9115/incidentix/internal/api/service"
	"github.com/gin-gonic/gin"
)

type stubPinger struct {
	err error
}

func (p stubPinger) Ping(_ context.Context) error {
	return p.err
}

func TestHealthAndReadyEndpoints(t *testing.T) {
	gin.SetMode(gin.TestMode)

	h := New(nil, nil, nil, nil, nil, stubPinger{}, time.Minute, service.RetentionConfig{}, false)
	r := gin.New()
	r.GET("/healthz", h.Healthz)
	r.GET("/readyz", h.Readyz)

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("/healthz status = %d, want 200", w.Code)
	}

	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("/readyz status = %d, want 200", w.Code)
	}

	hDown := New(nil, nil, nil, nil, nil, stubPinger{err: errors.New("db down")}, time.Minute, service.RetentionConfig{}, false)
	rDown := gin.New()
	rDown.GET("/readyz", hDown.Readyz)
	w = httptest.NewRecorder()
	rDown.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("/readyz down status = %d, want 503", w.Code)
	}
}

func TestRegisterServerRejectsEmptyName(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := New(nil, nil, nil, nil, nil, stubPinger{}, time.Minute, service.RetentionConfig{}, false)
	r := gin.New()
	r.POST("/v1/agents/server", h.RegisterServer)

	req := httptest.NewRequest(http.MethodPost, "/v1/agents/server", bytes.NewBufferString(`{"name":"   "}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", w.Code)
	}
}

func TestHandleHeartBeatsRejectsOutOfRangeMetric(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := New(nil, nil, nil, nil, nil, stubPinger{}, time.Minute, service.RetentionConfig{}, false)
	r := gin.New()
	r.POST("/v1/agents/metrics", h.HandleHeartBeats)

	req := httptest.NewRequest(http.MethodPost, "/v1/agents/metrics", bytes.NewBufferString(`{"cpu":{"usage_percent":120},"memory":{"usage_percent":50},"disk":{"usage_percent":50}}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", w.Code)
	}
}

func TestParseLimit(t *testing.T) {
	if got := parseLimit("", 100, 500); got != 100 {
		t.Fatalf("empty limit = %d, want 100", got)
	}
	if got := parseLimit("9999", 100, 500); got != 500 {
		t.Fatalf("capped limit = %d, want 500", got)
	}
	if got := parseLimit("-5", 100, 500); got != 100 {
		t.Fatalf("negative limit = %d, want 100", got)
	}
	if got := parseLimit("42", 100, 500); got != 42 {
		t.Fatalf("valid limit = %d, want 42", got)
	}
}

func TestSignupDisabledReturns403AndOptions(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := New(nil, nil, nil, nil, nil, stubPinger{}, time.Minute, service.RetentionConfig{}, false)
	r := gin.New()
	r.GET("/v1/auth/options", h.GetAuthOptions)
	r.POST("/v1/auth/signup", h.Signup)

	wOpt := httptest.NewRecorder()
	r.ServeHTTP(wOpt, httptest.NewRequest(http.MethodGet, "/v1/auth/options", nil))
	if wOpt.Code != http.StatusOK || wOpt.Body.String() != `{"signup_enabled":false}` {
		t.Fatalf("/v1/auth/options = (%d, %s)", wOpt.Code, wOpt.Body.String())
	}

	req := httptest.NewRequest(http.MethodPost, "/v1/auth/signup", bytes.NewBufferString(`{"email":"a@b.com","password":"password123"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("disabled signup status = %d, want 403", w.Code)
	}
}
