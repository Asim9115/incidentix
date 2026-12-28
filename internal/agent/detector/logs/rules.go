package logs

import (
	"time"

	applogs "github.com/asim9115/incidentix/internal/agent/application/logs"
)

const defaultLogWindow = 2 * time.Minute

func checkErrorRange(entries []applogs.LogEvent, minCode, maxCode, maxCount int, kind Type, winDur time.Duration) *Incident {
	if maxCount <= 0 || len(entries) < maxCount {
		return nil
	}
	if winDur <= 0 {
		winDur = defaultLogWindow
	}

	cutoff := time.Now().Add(-winDur)
	var count int
	var sample applogs.LogEvent

	for _, entry := range entries {
		if !entry.Timestamp.IsZero() && entry.Timestamp.Before(cutoff) {
			continue
		}
		if entry.StatusCode < minCode || entry.StatusCode >= maxCode {
			continue
		}
		count++
		sample = entry
	}

	if count < maxCount {
		return nil
	}

	return &Incident{
		Type:       kind,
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
