package logs

import (
	"fmt"
	"strconv"
	"time"
)

type Normalizer struct{}

func NewNormalizer() *Normalizer {
	return &Normalizer{}
}

func (n *Normalizer) Normalize(
	entry RawLog,
	cfg Config,
) (NormalizedLog, error) {

	timestamp, err := strconv.ParseInt(entry.Timestamp, 10, 64)
	if err != nil {
		return NormalizedLog{}, fmt.Errorf(
			"invalid journal timestamp: %w", err,
		)
	}

	pid := entry.PID
	service := entry.Unit
	if service == "" {
		service = entry.Process
	}

	return NormalizedLog{
		Timestamp:   time.UnixMicro(timestamp).UTC(),
		Hostname:    entry.Hostname,
		Service:     service,
		Environment: cfg.Environment,
		PID:         pid,
		Severity:    mapPriority(entry.Priority),
		Message:     entry.Message,
		Source:      "systemd",
		Cursor:      entry.Cursor,
		Attributes: map[string]string{
			"process":  entry.Process,
			"priority": entry.Priority,
		},
	}, nil
}

func mapPriority(priority string) string {
	priorities := map[string]string{
		"0": "emergency",
		"1": "alert",
		"2": "critical",
		"3": "error",
		"4": "warning",
		"5": "notice",
		"6": "info",
		"7": "debug",
	}

	if severity, ok := priorities[priority]; ok {
		return severity
	}

	return "unknown"
}
