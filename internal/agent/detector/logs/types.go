package logs

import "time"

type Incident struct {
	Type       Type
	Severity   string
	DetectedAt time.Time
	StatusCode int
	Method     string
	Route      string
	Count      int
	Service    string
	Message    string
}

type Type string

const (
	ClientErrorBurst Type = "ClientErrorBurst"
	ServerErrorBurst Type = "ServerErrorBurst"
)

type Threshold struct {
	ClientErrorMax int
	ServerErrorMax int
	Window         time.Duration
}
