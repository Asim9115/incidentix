package logs

import (
	"time"

	applogs "github.com/asim9115/incidentix/internal/agent/application/logs"
)

func checkClientErrors(window []applogs.LogEvent, maxCount int) *Incident {
	if maxCount <= 0 || len(window) < maxCount {
		return nil
	}

	var count int
	var sample applogs.LogEvent
	for _, entry := range window {
		if entry.StatusCode < 400 || entry.StatusCode >= 500 {
			continue
		}
		count++
		sample = entry
	}

	if count < maxCount {
		return nil
	}

	return &Incident{
		Type:       ClientErrorBurst,
		Severity:   "High",
		DetectedAt: time.Now(),
		StatusCode: sample.StatusCode,
		Method:     sample.Method,
		Route:      sample.Route,
		Count:      count,
		Service:    sample.Service,
		Message:    sample.Message,
	}
}

func checkServerErrors(window []applogs.LogEvent, maxCount int) *Incident {
	if maxCount <= 0 || len(window) < maxCount {
		return nil
	}

	var count int
	var sample applogs.LogEvent
	for _, entry := range window {
		if entry.StatusCode < 500 || entry.StatusCode >= 600 {
			continue
		}
		count++
		sample = entry
	}

	if count < maxCount {
		return nil
	}

	return &Incident{
		Type:       ServerErrorBurst,
		Severity:   "High",
		DetectedAt: time.Now(),
		StatusCode: sample.StatusCode,
		Method:     sample.Method,
		Route:      sample.Route,
		Count:      count,
		Service:    sample.Service,
		Message:    sample.Message,
	}
}
