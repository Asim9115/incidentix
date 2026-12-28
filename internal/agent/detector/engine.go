package detector

import (
	"sync"

	"github.com/asim9115/incidentix/internal/agent/collector"
)

type Detector interface {
	EvaluateMetrics(window []collector.Metrics) []Incident
}

type SystemDetector struct {
	mu        sync.RWMutex
	threshold MetricsThreshold
}

func New(threshold MetricsThreshold) *SystemDetector {
	return &SystemDetector{threshold: threshold}
}

func (d *SystemDetector) SetThreshold(threshold MetricsThreshold) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.threshold = threshold
}

func (d *SystemDetector) EvaluateMetrics(window []collector.Metrics) []Incident {
	d.mu.RLock()
	t := d.threshold
	d.mu.RUnlock()

	var incidents []Incident

	if incident := checkCPU(window, t.CpuMax); incident != nil {
		incidents = append(incidents, *incident)
	}

	if incident := checkMemory(window, t.MemoryMax); incident != nil {
		incidents = append(incidents, *incident)
	}

	if incident := checkDisk(window, t.DiskMax); incident != nil {
		incidents = append(incidents, *incident)
	}
	return incidents
}
