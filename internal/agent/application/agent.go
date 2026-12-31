package application

import (
	"context"
	"errors"
	"fmt"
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
	maxEvidenceMetrics    = 10
	maxEvidenceLogs       = 20
	topProcessCount       = 5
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
	configVersion  int
	logSource      logSource
	logDetector    logdet.Detector
	logsWindow     *LogsWindow
	pendingLogs    []logs.NormalizedLog
	onLogIncident  func(logdet.Incident)
	openIncidents  map[string]struct{}
	pendingQueue   *logs.PendingQueue
	fatalErr       error
}

type OperatorError struct{ message string }

func (e *OperatorError) Error() string { return e.message }

func IsOperatorError(err error) bool {
	_, ok := err.(*OperatorError)
	return ok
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

// WithPendingLogQueue enables durable delivery for collected log entries.
func (a *Agent) WithPendingLogQueue(queue *logs.PendingQueue) *Agent {
	a.pendingQueue = queue
	return a
}

func (a *Agent) Run(ctx context.Context) error {
	if a.transport != nil {
		if err := a.flushPendingLogs(ctx); err != nil {
			return err
		}
		if prev := a.scrapeInterval; a.syncConfig(ctx) && a.scrapeInterval != prev {
			log.Printf("loaded server config (version=%d interval=%s)", a.configVersion, a.scrapeInterval)
		}
		if a.fatalErr != nil {
			return a.fatalErr
		}
	}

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
			prevInterval := a.scrapeInterval
			if err := a.collectMetrics(ctx); err != nil {
				return err
			}
			if a.scrapeInterval != prevInterval {
				ticker.Reset(a.scrapeInterval)
			}
			if err := a.flushPendingLogs(ctx); err != nil {
				return err
			}
			if err := a.evaluateLogs(ctx); err != nil {
				return err
			}
		case entry, ok := <-logCh:
			if !ok {
				logCh = nil
				continue
			}
			if err := a.collectLog(ctx, entry); err != nil {
				return err
			}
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

func (a *Agent) syncConfig(ctx context.Context) bool {
	if a.transport == nil {
		return false
	}
	cfg, err := a.transport.GetConfig(ctx)
	if err != nil {
		log.Printf("config sync skipped (using current thresholds): %v", err)
		if transport.IsPermanentError(err) {
			a.fatalErr = operatorFailure(err)
		}
		return false
	}

	if cfg.ScrapeIntervalSec >= 5 {
		a.scrapeInterval = time.Duration(cfg.ScrapeIntervalSec) * time.Second
	}
	if sd, ok := a.detector.(*detector.SystemDetector); ok && cfg.CPUMax > 0 && cfg.MemoryMax > 0 && cfg.DiskMax > 0 {
		sd.SetThreshold(detector.MetricsThreshold{
			CpuMax:    cfg.CPUMax,
			MemoryMax: cfg.MemoryMax,
			DiskMax:   cfg.DiskMax,
		})
	}
	if ld, ok := a.logDetector.(*logdet.LogDetector); ok && cfg.Log4xxMax > 0 && cfg.Log5xxMax > 0 {
		win := time.Duration(cfg.LogWindowSec) * time.Second
		if win <= 0 {
			win = 2 * time.Minute
		}
		ld.SetThreshold(logdet.Threshold{
			ClientErrorMax: cfg.Log4xxMax,
			ServerErrorMax: cfg.Log5xxMax,
			Window:         win,
		})
	}
	for _, fp := range cfg.OpenFingerprints {
		if fp != "" {
			a.openIncidents[fp] = struct{}{}
		}
	}
	a.configVersion = cfg.ConfigVersion
	return true
}

func (a *Agent) collectMetrics(ctx context.Context) error {
	metrics, err := a.collector.Collect()
	if err != nil {
		log.Printf("failed to collect metrics: %v", err)
		return nil
	}
	a.window.Push(metrics)
	if a.transport != nil {
		cfgVersion, err := a.transport.SendMetrics(ctx, metrics)
		if err != nil {
			log.Printf("failed to send metrics: %v", err)
			if transport.IsPermanentError(err) {
				return operatorFailure(err)
			}
		} else if cfgVersion > 0 && cfgVersion != a.configVersion {
			if a.syncConfig(ctx) {
				log.Printf("reloaded server config (version=%d interval=%s)", a.configVersion, a.scrapeInterval)
			}
			if a.fatalErr != nil {
				return a.fatalErr
			}
		}
	}
	incidents := a.detector.EvaluateMetrics(a.window.Metrics)
	active := make(map[string]struct{}, len(incidents))
	for _, inc := range incidents {
		kind := string(inc.Type)
		active[kind] = struct{}{}
		log.Printf("[INCIDENT] type=%s severity=%s metric=%.2f", inc.Type, inc.Severity, inc.Metric)
		if err := a.postIncident(ctx, kind, inc.Severity, tailMetrics(a.window.Metrics, maxEvidenceMetrics), nil); err != nil {
			return err
		}
	}
	return a.closeMissing(ctx, active, []string{
		string(detector.CPUHigh),
		string(detector.MemoryPressure),
		string(detector.DiskFull),
	})
}

func (a *Agent) collectLog(ctx context.Context, entry logs.NormalizedLog) error {
	if a.logsWindow == nil {
		return nil
	}
	event := entry.Event()
	a.logsWindow.Push(event)
	if a.transport != nil {
		if err := a.sendLogContiguous(ctx, entry); err != nil {
			return err
		}
	}
	return a.evaluateLogs(ctx)
}

func (a *Agent) evaluateLogs(ctx context.Context) error {
	if a.logsWindow == nil || a.logDetector == nil {
		return nil
	}
	incidents := a.logDetector.EvaluateLogs(a.logsWindow.Logs)
	active := make(map[string]struct{}, len(incidents))
	for _, inc := range incidents {
		kind := string(inc.Type)
		active[kind] = struct{}{}
		log.Printf("[INCIDENT] type=%s severity=%s status=%d count=%d route=%s service=%s",
			inc.Type, inc.Severity, inc.StatusCode, inc.Count, inc.Route, inc.Service)
		if err := a.postIncident(ctx, kind, inc.Severity, nil, tailLogs(a.logsWindow.Logs, maxEvidenceLogs)); err != nil {
			return err
		}
		if a.onLogIncident != nil {
			a.onLogIncident(inc)
		}
	}
	return a.closeMissing(ctx, active, []string{
		string(logdet.ClientErrorBurst),
		string(logdet.ServerErrorBurst),
	})
}

// sendLogContiguous only advances the saved cursor after earlier logs succeed,
// so a failed entry N is never skipped by a later entry N+1.
func (a *Agent) sendLogContiguous(ctx context.Context, entry logs.NormalizedLog) error {
	if a.pendingQueue != nil {
		for {
			if err := a.pendingQueue.Append(entry); err == nil {
				return a.flushPendingLogs(ctx)
			} else if !errors.Is(err, logs.ErrPendingQueueFull) {
				return fmt.Errorf("persisting pending log: %w", err)
			}
			if err := a.flushPendingLogs(ctx); err != nil {
				return err
			}
			timer := time.NewTimer(5 * time.Second)
			select {
			case <-ctx.Done():
				timer.Stop()
				return nil
			case <-timer.C:
			}
		}
	}
	if len(a.pendingLogs) > 0 {
		a.enqueuePendingLog(entry)
		a.flushPendingLogs(ctx)
		return nil
	}
	if err := a.transport.SendLogs(ctx, entry); err != nil {
		log.Printf("failed to send log (queued for retry): %v", err)
		if transport.IsPermanentError(err) {
			return operatorFailure(err)
		}
		a.enqueuePendingLog(entry)
		return nil
	}
	if err := a.logSource.SaveCursor(entry.Cursor); err != nil {
		log.Printf("failed to save log cursor: %v", err)
	}
	return nil
}

func (a *Agent) enqueuePendingLog(entry logs.NormalizedLog) {
	if len(a.pendingLogs) >= maxPendingLogs {
		log.Printf("pending log buffer full (%d), dropping oldest entry", maxPendingLogs)
		a.pendingLogs = a.pendingLogs[1:]
	}
	a.pendingLogs = append(a.pendingLogs, entry)
}

func (a *Agent) flushPendingLogs(ctx context.Context) error {
	if a.pendingQueue != nil {
		for a.pendingQueue.Len() > 0 {
			entry := a.pendingQueue.Entries()[0]
			if err := a.transport.SendLogs(ctx, entry); err != nil {
				log.Printf("pending log delivery paused (will retry): %v", err)
				if transport.IsPermanentError(err) {
					return operatorFailure(err)
				}
				return nil
			}
			if err := a.pendingQueue.RemoveFirst(); err != nil {
				return fmt.Errorf("persisting pending log queue after delivery: %w", err)
			}
			if err := a.logSource.SaveCursor(entry.Cursor); err != nil {
				log.Printf("failed to save log cursor: %v", err)
			}
		}
		return nil
	}
	if a.transport == nil || len(a.pendingLogs) == 0 {
		return nil
	}
	sent := 0
	for _, entry := range a.pendingLogs {
		if err := a.transport.SendLogs(ctx, entry); err != nil {
			log.Printf("failed to flush pending log: %v", err)
			if transport.IsPermanentError(err) {
				return operatorFailure(err)
			}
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
	return nil
}

func (a *Agent) postIncident(ctx context.Context, kind, severity string, metrics []collector.Metrics, entries []logs.LogEvent) error {
	if _, open := a.openIncidents[kind]; open {
		return nil
	}
	a.openIncidents[kind] = struct{}{}
	if a.transport == nil {
		return nil
	}

	var procs []collector.ProcessStat
	if kind == string(detector.CPUHigh) {
		procs = collector.CollectTopProcesses(topProcessCount, false)
	} else if kind == string(detector.MemoryPressure) {
		procs = collector.CollectTopProcesses(topProcessCount, true)
	}

	err := a.transport.SendIncident(ctx, transport.Incident{
		Type:        kind,
		Severity:    severity,
		Fingerprint: generateFingerPrint(kind),
		DetectedAt:  time.Now().UTC(),
		Metrics:     metrics,
		Logs:        entries,
		Processes:   procs,
	})
	if err != nil {
		delete(a.openIncidents, kind)
		log.Printf("failed to send incident: %v", err)
		if transport.IsPermanentError(err) {
			return operatorFailure(err)
		}
	}
	return nil
}

func (a *Agent) closeMissing(ctx context.Context, active map[string]struct{}, known []string) error {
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
				if transport.IsPermanentError(err) {
					return operatorFailure(err)
				}
				continue // retry on next tick if API call failed
			}
		}
		delete(a.openIncidents, kind)
	}
	return nil
}

func operatorFailure(err error) error {
	if transport.IsAuthError(err) {
		return &OperatorError{message: fmt.Sprintf("agent authentication failed (%v); check AUTH_TOKEN in /etc/incidentix/agent.env, then restart incidentix-agent", err)}
	}
	return &OperatorError{message: fmt.Sprintf("API rejected the agent request (%v); check SERVER_URL and the agent/API configuration, then restart incidentix-agent", err)}
}

func tailMetrics(items []collector.Metrics, max int) []collector.Metrics {
	if len(items) <= max {
		return items
	}
	return items[len(items)-max:]
}

func tailLogs(items []logs.LogEvent, max int) []logs.LogEvent {
	if len(items) <= max {
		return items
	}
	return items[len(items)-max:]
}

func generateFingerPrint(s string) string {
	return s
}
