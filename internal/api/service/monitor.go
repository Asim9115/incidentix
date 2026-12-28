package service

import (
	"context"
	"encoding/json"
	"log"
	"time"
)

const (
	hostUnreachableType        = "HOST_UNREACHABLE"
	hostUnreachableSeverity    = "Critical"
	hostUnreachableFingerprint = "HOST_UNREACHABLE"
	retentionBatchSize         = 10000
)

// RunHeartbeatMonitor checks for servers that stopped sending heartbeats and
// opens a deduplicated HOST_UNREACHABLE incident for each.
func RunHeartbeatMonitor(ctx context.Context, servers *ServersService, events *EventsService, timeout, interval time.Duration) {
	if timeout <= 0 {
		timeout = 90 * time.Second
	}
	if interval <= 0 {
		interval = 30 * time.Second
	}

	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			checkStaleServers(ctx, servers, events, timeout)
		}
	}
}

func checkStaleServers(ctx context.Context, servers *ServersService, events *EventsService, timeout time.Duration) {
	cutoff := time.Now().UTC().Add(-timeout)
	stale, err := servers.ListStaleServers(ctx, cutoff)
	if err != nil {
		log.Printf("heartbeat monitor query failed: %v", err)
		return
	}

	now := time.Now().UTC()
	for _, srv := range stale {
		payload, err := json.Marshal(map[string]any{
			"type":         hostUnreachableType,
			"severity":     hostUnreachableSeverity,
			"fingerprint":  hostUnreachableFingerprint,
			"server_id":    srv.ID,
			"server_name":  srv.Name,
			"last_seen_at": srv.LastSeenAt,
			"detected_at":  now,
		})
		if err != nil {
			log.Printf("heartbeat monitor marshal failed (server=%s): %v", srv.ID, err)
			continue
		}
		if _, err := events.StoreIncident(ctx, srv.ID, hostUnreachableType, hostUnreachableSeverity, hostUnreachableFingerprint, now, payload); err != nil {
			log.Printf("heartbeat monitor upsert failed (server=%s): %v", srv.ID, err)
		}
	}
}

type RetentionConfig struct {
	MetricsDays   int
	LogsDays      int
	IncidentsDays int
}

type RetentionStats struct {
	MetricsDeleted   int64 `json:"metrics_deleted"`
	LogsDeleted      int64 `json:"logs_deleted"`
	IncidentsDeleted int64 `json:"incidents_deleted"`
	SessionsDeleted  int64 `json:"sessions_deleted"`
}

// RunRetention periodically deletes expired metrics, logs, solved incidents, and expired user sessions.
func RunRetention(ctx context.Context, metrics *MetricsService, events *EventsService, auth *AuthService, cfg RetentionConfig, interval time.Duration) {
	if interval <= 0 {
		interval = time.Hour
	}

	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			RunRetentionOnce(ctx, metrics, events, auth, cfg)
		}
	}
}

func RunRetentionOnce(ctx context.Context, metrics *MetricsService, events *EventsService, auth *AuthService, cfg RetentionConfig) RetentionStats {
	now := time.Now().UTC()
	var stats RetentionStats

	if auth != nil {
		if n, err := auth.DeleteExpiredSessions(ctx); err != nil {
			log.Printf("retention delete failed (user_sessions): %v", err)
		} else {
			stats.SessionsDeleted = n
			if n > 0 {
				log.Printf("retention deleted %d expired session rows", n)
			}
		}
	}

	if cfg.MetricsDays > 0 {
		cutoff := now.AddDate(0, 0, -cfg.MetricsDays)
		n := deleteBatched(ctx, func(ctx context.Context) (int64, error) {
			return metrics.DeleteOlderThan(ctx, cutoff, retentionBatchSize)
		}, "metrics")
		stats.MetricsDeleted = n
		if n > 0 {
			log.Printf("retention deleted %d metric rows", n)
		}
	}

	if cfg.LogsDays > 0 {
		cutoff := now.AddDate(0, 0, -cfg.LogsDays)
		n := deleteBatched(ctx, func(ctx context.Context) (int64, error) {
			return events.DeleteLogsOlderThan(ctx, cutoff, retentionBatchSize)
		}, "logs")
		stats.LogsDeleted = n
		if n > 0 {
			log.Printf("retention deleted %d log rows", n)
		}
	}

	if cfg.IncidentsDays > 0 {
		cutoff := now.AddDate(0, 0, -cfg.IncidentsDays)
		n := deleteBatched(ctx, func(ctx context.Context) (int64, error) {
			return events.DeleteSolvedIncidentsOlderThan(ctx, cutoff, retentionBatchSize)
		}, "incidents")
		stats.IncidentsDeleted = n
		if n > 0 {
			log.Printf("retention deleted %d solved incident rows", n)
		}
	}
	return stats
}

func deleteBatched(ctx context.Context, deleteFn func(context.Context) (int64, error), table string) int64 {
	var total int64
	for {
		if ctx.Err() != nil {
			return total
		}
		deleted, err := deleteFn(ctx)
		if err != nil {
			log.Printf("retention delete failed (%s): %v", table, err)
			return total
		}
		total += deleted
		if deleted < retentionBatchSize {
			return total
		}
	}
}
