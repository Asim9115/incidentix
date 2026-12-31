package logs

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

const defaultPendingQueueLimit = 500
const defaultPendingQueueBytes = 4 << 20

var ErrPendingQueueFull = errors.New("pending log queue is full")
var ErrPendingEntryTooLarge = errors.New("pending log entry exceeds the durable queue size limit")

// PendingQueue stores unacknowledged log entries across agent restarts.
// The queue is bounded so a long outage cannot consume unbounded disk space.
type PendingQueue struct {
	path    string
	maxSize int
	entries []NormalizedLog
}

func OpenPendingQueue(path string, maxSize int) (*PendingQueue, error) {
	if path == "" {
		return nil, fmt.Errorf("pending log queue path is required")
	}
	if maxSize <= 0 {
		maxSize = defaultPendingQueueLimit
	}
	if info, err := os.Stat(path); err == nil && info.Size() > defaultPendingQueueBytes {
		return nil, fmt.Errorf("pending log queue is %d bytes; limit is %d", info.Size(), defaultPendingQueueBytes)
	} else if err != nil && !os.IsNotExist(err) {
		return nil, fmt.Errorf("checking pending log queue: %w", err)
	}
	q := &PendingQueue{path: path, maxSize: maxSize, entries: make([]NormalizedLog, 0)}
	data, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		return nil, fmt.Errorf("reading pending log queue: %w", err)
	}
	if err == nil {
		if err := json.Unmarshal(data, &q.entries); err != nil {
			return nil, fmt.Errorf("parsing pending log queue: %w", err)
		}
		if len(q.entries) > q.maxSize {
			return nil, fmt.Errorf("pending log queue contains %d entries; configured limit is %d", len(q.entries), q.maxSize)
		}
	}
	return q, nil
}

func (q *PendingQueue) Len() int { return len(q.entries) }

func (q *PendingQueue) Entries() []NormalizedLog {
	return append([]NormalizedLog(nil), q.entries...)
}

func (q *PendingQueue) Append(entry NormalizedLog) error {
	if len(q.entries) >= q.maxSize {
		return fmt.Errorf("%w (%d entries); keeping journal cursor unchanged", ErrPendingQueueFull, q.maxSize)
	}
	q.entries = append(q.entries, entry)
	data, err := json.Marshal(q.entries)
	if err != nil {
		q.entries = q.entries[:len(q.entries)-1]
		return fmt.Errorf("encoding pending log queue: %w", err)
	}
	if len(data) > defaultPendingQueueBytes {
		q.entries = q.entries[:len(q.entries)-1]
		if len(q.entries) == 0 {
			return fmt.Errorf("%w (maximum queue size is %d bytes)", ErrPendingEntryTooLarge, defaultPendingQueueBytes)
		}
		return fmt.Errorf("%w (maximum queue size is %d bytes)", ErrPendingQueueFull, defaultPendingQueueBytes)
	}
	if err := q.save(); err != nil {
		q.entries = q.entries[:len(q.entries)-1]
		return err
	}
	return nil
}

func (q *PendingQueue) RemoveFirst() error {
	if len(q.entries) == 0 {
		return nil
	}
	previous := q.entries
	q.entries = q.entries[1:]
	if err := q.save(); err != nil {
		q.entries = previous
		return err
	}
	return nil
}

func (q *PendingQueue) save() error {
	data, err := json.Marshal(q.entries)
	if err != nil {
		return fmt.Errorf("encoding pending log queue: %w", err)
	}
	dir := filepath.Dir(q.path)
	if err := os.MkdirAll(dir, 0750); err != nil {
		return fmt.Errorf("creating pending log queue directory: %w", err)
	}
	file, err := os.CreateTemp(dir, ".pending-logs-*")
	if err != nil {
		return fmt.Errorf("creating pending log queue file: %w", err)
	}
	tmp := file.Name()
	defer os.Remove(tmp)
	if err := file.Chmod(0600); err != nil {
		file.Close()
		return fmt.Errorf("setting pending log queue permissions: %w", err)
	}
	if _, err := file.Write(data); err != nil {
		file.Close()
		return fmt.Errorf("writing pending log queue: %w", err)
	}
	if err := file.Sync(); err != nil {
		file.Close()
		return fmt.Errorf("syncing pending log queue: %w", err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("closing pending log queue: %w", err)
	}
	if err := os.Rename(tmp, q.path); err != nil {
		return fmt.Errorf("replacing pending log queue: %w", err)
	}
	return nil
}
