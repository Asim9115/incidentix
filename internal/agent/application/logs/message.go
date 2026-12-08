package logs

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
)

var (
	httpMethods = map[string]struct{}{
		"GET":     {},
		"POST":    {},
		"PUT":     {},
		"PATCH":   {},
		"DELETE":  {},
		"HEAD":    {},
		"OPTIONS": {},
		"CONNECT": {},
		"TRACE":   {},
	}

	nginxAccess = regexp.MustCompile(`^(\S+)\s+\S+\s+\S+\s+\[[^\]]+\]\s+"([A-Z]+)\s+(\S+)\s+[^"]+"\s+(\d{3})\b`)
)

func (n NormalizedLog) Event() LogEvent {
	return LogEvent{
		Timestamp:  n.Timestamp,
		ClientIP:   n.ClientIP,
		Method:     n.Method,
		Route:      n.Route,
		StatusCode: n.StatusCode,
		Level:      n.Severity,
		Message:    n.Message,
		Service:    n.Service,
	}
}

func applyMessage(entry NormalizedLog) NormalizedLog {
	fields, ok := ParseMessage(entry.Message)
	if !ok {
		return entry
	}

	entry.ClientIP = fields.ClientIP
	entry.Method = fields.Method
	entry.Route = fields.Route
	entry.StatusCode = fields.StatusCode
	return entry
}

func ParseMessage(message string) (LogEvent, bool) {
	message = strings.TrimSpace(message)
	if message == "" {
		return LogEvent{}, false
	}

	if event, ok := parseJSONMessage(message); ok {
		return event, true
	}
	if event, ok := parseNginxMessage(message); ok {
		return event, true
	}
	if event, ok := parseLogfmtMessage(message); ok {
		return event, true
	}
	if event, ok := parsePipeMessage(message); ok {
		return event, true
	}
	return LogEvent{}, false
}

func parseJSONMessage(message string) (LogEvent, bool) {
	start := strings.IndexByte(message, '{')
	end := strings.LastIndexByte(message, '}')
	if start == -1 || end <= start {
		return LogEvent{}, false
	}

	var payload map[string]any
	if err := json.Unmarshal([]byte(message[start:end+1]), &payload); err != nil {
		return LogEvent{}, false
	}

	status, ok := statusFromMap(payload)
	if !ok {
		return LogEvent{}, false
	}
	route, ok := stringFromMap(payload, "path", "route", "url", "uri")
	if !ok {
		return LogEvent{}, false
	}

	event := LogEvent{
		StatusCode: status,
		Route:      stripQuery(route),
	}
	if method, ok := stringFromMap(payload, "method", "http_method"); ok {
		event.Method = strings.ToUpper(method)
	}
	if ip, ok := stringFromMap(payload, "ip", "client_ip", "remote_addr", "client"); ok {
		event.ClientIP = ip
	}
	return event, true
}

func parseNginxMessage(message string) (LogEvent, bool) {
	match := nginxAccess.FindStringSubmatch(message)
	if match == nil {
		return LogEvent{}, false
	}

	status, ok := parseStatus(match[4])
	if !ok {
		return LogEvent{}, false
	}
	if _, known := httpMethods[match[2]]; !known {
		return LogEvent{}, false
	}

	return LogEvent{
		ClientIP:   match[1],
		Method:     match[2],
		Route:      stripQuery(match[3]),
		StatusCode: status,
	}, true
}

func parseLogfmtMessage(message string) (LogEvent, bool) {
	if !strings.Contains(message, "=") {
		return LogEvent{}, false
	}

	fields := scanLogfmt(message)
	statusText, ok := firstField(fields, "status", "status_code", "code")
	if !ok {
		return LogEvent{}, false
	}
	status, ok := parseStatus(statusText)
	if !ok {
		return LogEvent{}, false
	}
	route, ok := firstField(fields, "path", "route", "url", "uri")
	if !ok {
		return LogEvent{}, false
	}

	event := LogEvent{
		StatusCode: status,
		Route:      stripQuery(route),
	}
	if method, ok := firstField(fields, "method", "http_method"); ok {
		event.Method = strings.ToUpper(method)
	}
	if ip, ok := firstField(fields, "ip", "client_ip", "remote_addr", "client"); ok {
		event.ClientIP = ip
	}
	return event, true
}

func parsePipeMessage(message string) (LogEvent, bool) {
	if !strings.Contains(message, "|") {
		return LogEvent{}, false
	}

	parts := strings.Split(message, "|")
	var event LogEvent
	var sawStatus bool
	var sawRoute bool

	for _, part := range parts {
		field := strings.TrimSpace(part)
		if field == "" {
			continue
		}
		if !sawStatus {
			if status, ok := parseStatus(field); ok {
				event.StatusCode = status
				sawStatus = true
				continue
			}
		}
		if event.ClientIP == "" && looksLikeIP(field) {
			event.ClientIP = field
			continue
		}
		if method, route, ok := methodAndRoute(field); ok {
			event.Method = method
			event.Route = stripQuery(route)
			sawRoute = true
		}
	}

	if !sawStatus || !sawRoute {
		return LogEvent{}, false
	}
	return event, true
}

func statusFromMap(payload map[string]any) (int, bool) {
	if status, ok := valueFromMap(payload, "status", "status_code", "statusCode", "code"); ok {
		if code, ok := parseStatus(status); ok {
			return code, true
		}
	}

	for _, key := range []string{"http", "request", "res", "response"} {
		nested, ok := payload[key].(map[string]any)
		if !ok {
			continue
		}
		if status, ok := valueFromMap(nested, "status", "status_code", "statusCode", "code"); ok {
			if code, ok := parseStatus(status); ok {
				return code, true
			}
		}
	}
	return 0, false
}

func stringFromMap(payload map[string]any, keys ...string) (string, bool) {
	if value, ok := valueFromMap(payload, keys...); ok {
		if text, ok := value.(string); ok && text != "" {
			return text, true
		}
	}

	for _, key := range []string{"http", "request", "req"} {
		nested, ok := payload[key].(map[string]any)
		if !ok {
			continue
		}
		if value, ok := valueFromMap(nested, keys...); ok {
			if text, ok := value.(string); ok && text != "" {
				return text, true
			}
		}
	}
	return "", false
}

func valueFromMap(payload map[string]any, keys ...string) (any, bool) {
	folded := make(map[string]any, len(payload))
	for key, value := range payload {
		folded[strings.ToLower(key)] = value
	}
	for _, key := range keys {
		value, ok := folded[strings.ToLower(key)]
		if ok && value != nil {
			return value, true
		}
	}
	return nil, false
}

func scanLogfmt(message string) map[string]string {
	fields := make(map[string]string)
	for i := 0; i < len(message); {
		for i < len(message) && message[i] == ' ' {
			i++
		}
		keyStart := i
		for i < len(message) && message[i] != '=' && message[i] != ' ' {
			i++
		}
		if i >= len(message) || message[i] != '=' {
			for i < len(message) && message[i] != ' ' {
				i++
			}
			continue
		}
		key := strings.ToLower(message[keyStart:i])
		i++
		if i < len(message) && message[i] == '"' {
			i++
			valueStart := i
			for i < len(message) && message[i] != '"' {
				i++
			}
			fields[key] = message[valueStart:i]
			if i < len(message) {
				i++
			}
			continue
		}
		valueStart := i
		for i < len(message) && message[i] != ' ' {
			i++
		}
		fields[key] = message[valueStart:i]
	}
	return fields
}

func firstField(fields map[string]string, keys ...string) (string, bool) {
	for _, key := range keys {
		value := fields[key]
		if value != "" {
			return value, true
		}
	}
	return "", false
}

func methodAndRoute(field string) (string, string, bool) {
	tokens := strings.Fields(field)
	for i, token := range tokens {
		method := strings.ToUpper(strings.Trim(token, `"`))
		if _, ok := httpMethods[method]; !ok || i+1 >= len(tokens) {
			continue
		}
		route := strings.Trim(tokens[i+1], `"`)
		if strings.HasPrefix(route, "/") {
			return method, route, true
		}
	}
	return "", "", false
}

func looksLikeIP(field string) bool {
	if strings.ContainsAny(field, " /\"") {
		return false
	}
	if strings.Count(field, ".") == 3 {
		return true
	}
	return strings.Count(field, ":") >= 2
}

func parseStatus(value any) (int, bool) {
	switch typed := value.(type) {
	case float64:
		code := int(typed)
		if code >= 100 && code <= 599 {
			return code, true
		}
	case string:
		code, err := strconv.Atoi(strings.TrimSpace(typed))
		if err == nil && code >= 100 && code <= 599 {
			return code, true
		}
	}
	return 0, false
}

func stripQuery(route string) string {
	route, _, _ = strings.Cut(route, "?")
	return route
}
