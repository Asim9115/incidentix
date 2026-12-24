package logs

import "testing"

func TestParseMessage(t *testing.T) {
	tests := []struct {
		name       string
		message    string
		status     int
		method     string
		route      string
		clientIP   string
		wantParsed bool
	}{
		{
			name:       "gin pipe",
			message:    `[GIN] 2026/12/07 - 22:10:03 | 202 | 661.758µs |             ::1 | GET      "/v1/agents/metrics/all"`,
			status:     202,
			method:     "GET",
			route:      "/v1/agents/metrics/all",
			clientIP:   "::1",
			wantParsed: true,
		},
		{
			name:       "json",
			message:    `{"method":"POST","path":"/v1/agents/metrics","status":400,"ip":"127.0.0.1"}`,
			status:     400,
			method:     "POST",
			route:      "/v1/agents/metrics",
			clientIP:   "127.0.0.1",
			wantParsed: true,
		},
		{
			name:       "logfmt",
			message:    `method=GET path=/v1/agents/server/all status=500 ip=172.17.0.1`,
			status:     500,
			method:     "GET",
			route:      "/v1/agents/server/all",
			clientIP:   "172.17.0.1",
			wantParsed: true,
		},
		{
			name:       "nginx",
			message:    `172.17.0.1 - - [07/Dec/2026:22:10:03 +0530] "POST /v1/agents/metrics?x=1 HTTP/1.1" 404 32`,
			status:     404,
			method:     "POST",
			route:      "/v1/agents/metrics",
			clientIP:   "172.17.0.1",
			wantParsed: true,
		},
		{
			name:       "startup line",
			message:    "server listening on :8080",
			wantParsed: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := ParseMessage(tt.message)
			if ok != tt.wantParsed {
				t.Fatalf("parsed=%v, want %v", ok, tt.wantParsed)
			}
			if !ok {
				return
			}
			if got.StatusCode != tt.status || got.Method != tt.method || got.Route != tt.route || got.ClientIP != tt.clientIP {
				t.Fatalf("got status=%d method=%s route=%s ip=%s", got.StatusCode, got.Method, got.Route, got.ClientIP)
			}
		})
	}
}
