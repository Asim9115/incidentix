package logs

import (
	"testing"
	"time"

	applogs "github.com/asim9115/incidentix/internal/agent/application/logs"
)

var fakeLogs = []applogs.LogEvent{
	{Timestamp: time.Now().Add(-8 * time.Minute), Method: "GET", Route: "/v1/agents/metrics/all", StatusCode: 202, Service: "incidentix", Message: "ok"},
	{Timestamp: time.Now().Add(-7 * time.Minute), Method: "POST", Route: "/v1/agents/metrics", StatusCode: 400, Service: "incidentix", Message: "bad request"},
	{Timestamp: time.Now().Add(-6 * time.Minute), Method: "POST", Route: "/v1/agents/metrics", StatusCode: 400, Service: "incidentix", Message: "bad request"},
	{Timestamp: time.Now().Add(-5 * time.Minute), Method: "GET", Route: "/v1/agents/metrics/all", StatusCode: 404, Service: "incidentix", Message: "not found"},
	{Timestamp: time.Now().Add(-4 * time.Minute), Method: "POST", Route: "/v1/agents/metrics", StatusCode: 401, Service: "incidentix", Message: "unauthorized"},
	{Timestamp: time.Now().Add(-3 * time.Minute), Method: "POST", Route: "/v1/agents/metrics", StatusCode: 400, Service: "incidentix", Message: "bad request"},
	{Timestamp: time.Now().Add(-2 * time.Minute), Method: "GET", Route: "/v1/agents/server/all", StatusCode: 500, Service: "incidentix", Message: "server error"},
	{Timestamp: time.Now().Add(-1 * time.Minute), Method: "POST", Route: "/v1/agents/metrics", StatusCode: 400, Service: "incidentix", Message: "bad request"},
}

func TestEngine(t *testing.T) {
	threshold := Threshold{
		ClientErrorMax: 5,
		ServerErrorMax: 3,
	}
	detector := New(threshold)
	incidents := detector.EvaluateLogs(fakeLogs)
	for _, i := range incidents {
		t.Logf("incident: type=%s severity=%s status=%d count=%d route=%s", i.Type, i.Severity, i.StatusCode, i.Count, i.Route)
	}

	if !hasType(incidents, ClientErrorBurst) {
		t.Error("expected ClientErrorBurst incident, got none")
	}

	if hasType(incidents, ServerErrorBurst) {
		t.Error("expected no ServerErrorBurst incident, but one was raised")
	}
}

func TestEngineShortWindow(t *testing.T) {
	detector := New(Threshold{ClientErrorMax: 5, ServerErrorMax: 3})
	incidents := detector.EvaluateLogs(fakeLogs[:3])
	if len(incidents) != 0 {
		t.Errorf("expected no incidents for a short window, got %d", len(incidents))
	}
}

func hasType(incidents []Incident, kind Type) bool {
	for _, i := range incidents {
		if i.Type == kind {
			return true
		}
	}
	return false
}
