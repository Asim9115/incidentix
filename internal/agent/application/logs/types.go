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
	Attributes  map[string]string `json:"attributes,omitempty"`
}
