package logs

import "time"

type Config struct {
	UnitName    string
	Identifier  string
	Environment string
	BufferSize  int
	MaxLineSize int
	AfterCursor string
}

type RawLog struct {
	Cursor    string `json:"__CURSOR"`
	Timestamp string `json:"__REALTIME_TIMESTAMP"`
	Unit      string `json:"_SYSTEMD_UNIT"`
	PID       string `json:"_PID"`
	Priority  string `json:"PRIORITY"`
	Message   string `json:"MESSAGE"`
	Hostname  string `json:"_HOSTNAME"`
	Process   string `json:"SYSLOG_IDENTIFIER"`
}

type NormalizedLog struct {
	Timestamp   time.Time         `json:"timestamp"`
	Hostname    string            `json:"hostname"`
	Service     string            `json:"service"`
	Environment string            `json:"environment"`
	PID         string            `json:"pid"`
	Severity    string            `json:"severity"`
	Message     string            `json:"message"`
	Source      string            `json:"source"`
	Cursor      string            `json:"cursor"`
	ClientIP    string            `json:"client_ip,omitempty"`
	Method      string            `json:"method,omitempty"`
	Route       string            `json:"route,omitempty"`
	StatusCode  int               `json:"status_code,omitempty"`
	Attributes  map[string]string `json:"attributes,omitempty"`
}

type LogEvent struct {
	Timestamp time.Time `json:"timestamp"`

	// Request information
	ClientIP   string `json:"client_ip,omitempty"`
	Method     string `json:"method,omitempty"`
	Route      string `json:"route,omitempty"`
	StatusCode int    `json:"status_code,omitempty"`

	// Log information
	Level   string `json:"level"`
	Message string `json:"message,omitempty"`

	// Correlation
	RequestID string `json:"request_id,omitempty"`

	// Application / source
	Service string `json:"service"`
}
