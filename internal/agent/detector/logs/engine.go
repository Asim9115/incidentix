package logs

import (
	applogs "github.com/asim9115/incidentix/internal/agent/application/logs"
)

type Detector interface {
	EvaluateLogs(window []applogs.LogEvent) []Incident
}

type LogDetector struct {
	threshold Threshold
}

func New(threshold Threshold) *LogDetector {
	return &LogDetector{threshold: threshold}
}

func (d *LogDetector) EvaluateLogs(window []applogs.LogEvent) []Incident {
	var incidents []Incident

	if incident := checkClientErrors(window, d.threshold.ClientErrorMax); incident != nil {
		incidents = append(incidents, *incident)
	}

	if incident := checkServerErrors(window, d.threshold.ServerErrorMax); incident != nil {
		incidents = append(incidents, *incident)
	}
	return incidents
}
