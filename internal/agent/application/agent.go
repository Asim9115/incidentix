package application

import (
	"context"
	"log"
	"time"

	"github.com/asim9115/incidentix/internal/agent/application/logs"
	"github.com/asim9115/incidentix/internal/agent/collector"
	"github.com/asim9115/incidentix/internal/agent/detector"
	logdet "github.com/asim9115/incidentix/internal/agent/detector/logs"
	"github.com/asim9115/incidentix/internal/agent/transport"
)

const (
	defaultScrapeInterval = 10 * time.Second
	maxPendingLogs        = 500
)

// logSource streams normalized journal entries. *logs.Collector implements it.
type logSource interface {
	Start(ctx context.Context) (<-chan logs.NormalizedLog, <-chan error)
	SaveCursor(cursor string) error
}

// MetricsWindow is a rolling in-memory window of recent metric samples.
type MetricsWindow struct {
	Metrics []collector.Metrics
	maxSize int
}

type LogsWindow struct {
	Logs    []logs.LogEvent
	maxSize int
}

func NewMetricWindow(maxSize int) *MetricsWindow {
	return &MetricsWindow{
		Metrics: make([]collector.Metrics, 0, maxSize),
		maxSize: maxSize,
	}
}

func (m *MetricsWindow) Push(metric collector.Metrics) {
	m.Metrics = append(m.Metrics, metric)
	if len(m.Metrics) > m.maxSize {
		m.Metrics = m.Metrics[1:]
	}
}

func NewLogsWindow(maxSize int) *LogsWindow {
	return &LogsWindow{
		Logs:    make([]logs.LogEvent, 0, maxSize),
		maxSize: maxSize,
	}
}

func (l *LogsWindow) Push(entry logs.LogEvent) {
	l.Logs = append(l.Logs, entry)
	if len(l.Logs) > l.maxSize {
		l.Logs = l.Logs[1:]
	}
}

// Agent runs metric collection, log collection, detection, and transport.
type Agent struct {
	collector      collector.Collector
	detector       detector.Detector
	window         *MetricsWindow
	transport      *transport.Client
	scrapeInterval time.Duration
	logSource      logSource
	logDetector    logdet.Detector
	logsWindow     *LogsWindow
	pendingLogs    []logs.NormalizedLog
	onLogIncident  func(logdet.Incident)
	openIncidents  map[string]struct{}
}

func New(c collector.Collector, d detector.Detector, t *transport.Client) *Agent {
	return &Agent{
		collector:      c,
		detector:       d,
		window:         NewMetricWindow(24),
		transport:      t,
		scrapeInterval: defaultScrapeInterval,
		openIncidents:  make(map[string]struct{}),
	}
}

// WithScrapeInterval configures how often host metrics are sampled.
func (a *Agent) WithScrapeInterval(d time.Duration) *Agent {
	if d > 0 {
		a.scrapeInterval = d
	}
	return a
}

// WithLogs attaches journal collection and log evaluation to the run loop.
// windowSize is the number of recent log events kept for rule checks.
func (a *Agent) WithLogs(source logSource, d logdet.Detector, windowSize int) *Agent {
	if windowSize <= 0 {
		windowSize = 100
	}
	a.logSource = source
	a.logDetector = d
	a.logsWindow = NewLogsWindow(windowSize)
	return a
}

func (a *Agent) Run(ctx context.Context) error {
	ticker := time.NewTicker(a.scrapeInterval)
	defer ticker.Stop()

	var logCh <-chan logs.NormalizedLog
	var logErrCh <-chan error
	if a.logSource != nil {
		logCh, logErrCh = a.logSource.Start(ctx)
	}

	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			a.collectMetrics(ctx)
			a.flushPendingLogs(ctx)
		case entry, ok := <-logCh:
			if !ok {
				logCh = nil
				continue
			}
			a.collectLog(ctx, entry)
		case err, ok := <-logErrCh:
			if !ok {
				logErrCh = nil
				continue
			}
			if err != nil {
				log.Printf("log collection error (will retry): %v", err)
			}
		}
	}
}

func (a *Agent) collectMetrics(ctx context.Context) {
	metrics, err := a.collector.Collect()
	if err != nil {
		log.Printf("failed to collect metrics: %v", err)
		return
	}
	a.window.Push(metrics)
	if a.transport != nil {
		if err := a.transport.SendMetrics(ctx, metrics); err != nil {
			log.Printf("failed to send metrics: %v", err)
		}
	}
	incidents := a.detector.EvaluateMetrics(a.window.Metrics)
	active := make(map[string]struct{}, len(incidents))
	for _, inc := range incidents {
		kind := string(inc.Type)
		active[kind] = struct{}{}
		log.Printf("[INCIDENT] type=%s severity=%s metric=%.2f", inc.Type, inc.Severity, inc.Metric)
		a.postIncident(ctx, kind, inc.Severity, a.window.Metrics, nil)
	}
	a.closeMissing(ctx, active, []string{
		string(detector.CPUHigh),
		string(detector.MemoryPressure),
		string(detector.DiskFull),
	})
}

func (a *Agent) collectLog(ctx context.Context, entry logs.NormalizedLog) {
	if a.logsWindow == nil {
		return
	}
	event := entry.Event()
	a.logsWindow.Push(event)
	if a.transport != nil {
		a.sendLogContiguous(ctx, entry)
	}
	if a.logDetector == nil {
		return
	}
	incidents := a.logDetector.EvaluateLogs(a.logsWindow.Logs)
	active := make(map[string]struct{}, len(incidents))
	for _, inc := range incidents {
		kind := string(inc.Type)
		active[kind] = struct{}{}
		log.Printf("[INCIDENT] type=%s severity=%s status=%d count=%d route=%s service=%s",
			inc.Type, inc.Severity, inc.StatusCode, inc.Count, inc.Route, inc.Service)
		a.postIncident(ctx, kind, inc.Severity, nil, a.logsWindow.Logs)
		if a.onLogIncident != nil {
			a.onLogIncident(inc)
		}
	}
	a.closeMissing(ctx, active, []string{
		string(logdet.ClientErrorBurst),
		string(logdet.ServerErrorBurst),
	})
}

// sendLogContiguous only advances the saved cursor after earlier logs succeed,
// so a failed entry N is never skipped by a later entry N+1.
func (a *Agent) sendLogContiguous(ctx context.Context, entry logs.NormalizedLog) {
	if len(a.pendingLogs) > 0 {
		a.enqueuePendingLog(entry)
		a.flushPendingLogs(ctx)
		return
	}
	if err := a.transport.SendLogs(ctx, entry); err != nil {
		log.Printf("failed to send log (queued for retry): %v", err)
		a.enqueuePendingLog(entry)
		return
	}
	if err := a.logSource.SaveCursor(entry.Cursor); err != nil {
		log.Printf("failed to save log cursor: %v", err)
	}
}

func (a *Agent) enqueuePendingLog(entry logs.NormalizedLog) {
	if len(a.pendingLogs) >= maxPendingLogs {
		log.Printf("pending log buffer full (%d), dropping oldest entry", maxPendingLogs)
		a.pendingLogs = a.pendingLogs[1:]
	}
	a.pendingLogs = append(a.pendingLogs, entry)
}

func (a *Agent) flushPendingLogs(ctx context.Context) {
	if a.transport == nil || len(a.pendingLogs) == 0 {
		return
	}
	sent := 0
	for _, entry := range a.pendingLogs {
		if err := a.transport.SendLogs(ctx, entry); err != nil {
			log.Printf("failed to flush pending log: %v", err)
			break
		}
		if err := a.logSource.SaveCursor(entry.Cursor); err != nil {
			log.Printf("failed to save log cursor: %v", err)
		}
		sent++
	}
	if sent > 0 {
		a.pendingLogs = a.pendingLogs[sent:]
	}
}

func (a *Agent) postIncident(ctx context.Context, kind, severity string, metrics []collector.Metrics, entries []logs.LogEvent) {
	if _, open := a.openIncidents[kind]; open {
		return
	}
	a.openIncidents[kind] = struct{}{}
	if a.transport == nil {
		return
	}
	err := a.transport.SendIncident(ctx, transport.Incident{
		Type:        kind,
		Severity:    severity,
		Fingerprint: generateFingerPrint(kind),
		DetectedAt:  time.Now().UTC(),
		Metrics:     metrics,
		Logs:        entries,
	})
	if err != nil {
		delete(a.openIncidents, kind)
		log.Printf("failed to send incident: %v", err)
	}
}

func (a *Agent) closeMissing(ctx context.Context, active map[string]struct{}, known []string) {
	for _, kind := range known {
		if _, ok := active[kind]; ok {
			continue
		}
		if _, wasOpen := a.openIncidents[kind]; !wasOpen {
			continue
		}
		if a.transport != nil {
			if err := a.transport.ResolveIncident(ctx, kind); err != nil {
				log.Printf("failed to resolve incident %s: %v", kind, err)
				continue // retry on next tick if API call failed
			}
		}
		delete(a.openIncidents, kind)
	}
}

func generateFingerPrint(s string) string {
	return s
}
