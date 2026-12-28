package logs

import (
	"sync"

	applogs "github.com/asim9115/incidentix/internal/agent/application/logs"
)

type Detector interface {
	EvaluateLogs(window []applogs.LogEvent) []Incident
}

type LogDetector struct {
	mu        sync.RWMutex
	threshold Threshold
}

func New(threshold Threshold) *LogDetector {
	return &LogDetector{threshold: threshold}
}

func (d *LogDetector) SetThreshold(threshold Threshold) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.threshold = threshold
}

func (d *LogDetector) EvaluateLogs(window []applogs.LogEvent) []Incident {
	d.mu.RLock()
	t := d.threshold
	d.mu.RUnlock()

	var incidents []Incident

	if incident := checkErrorRange(window, 400, 500, t.ClientErrorMax, ClientErrorBurst, t.Window); incident != nil {
		incidents = append(incidents, *incident)
	}

	if incident := checkErrorRange(window, 500, 600, t.ServerErrorMax, ServerErrorBurst, t.Window); incident != nil {
		incidents = append(incidents, *incident)
	}
	return incidents
}
