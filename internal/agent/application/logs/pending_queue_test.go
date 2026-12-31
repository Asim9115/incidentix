package logs

import (
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestPendingQueuePersistsAndRemovesEntries(t *testing.T) {
	path := filepath.Join(t.TempDir(), "pending.json")
	queue, err := OpenPendingQueue(path, 2)
	if err != nil {
		t.Fatal(err)
	}
	want := NormalizedLog{Cursor: "cursor-1", Message: "queued", Timestamp: time.Now().UTC()}
	if err := queue.Append(want); err != nil {
		t.Fatal(err)
	}

	reopened, err := OpenPendingQueue(path, 2)
	if err != nil {
		t.Fatal(err)
	}
	entries := reopened.Entries()
	if len(entries) != 1 || entries[0].Cursor != want.Cursor || entries[0].Message != want.Message {
		t.Fatalf("reopened queue entries = %+v, want one persisted entry", entries)
	}
	if err := reopened.RemoveFirst(); err != nil {
		t.Fatal(err)
	}
	if reopened.Len() != 0 {
		t.Fatalf("queue length = %d, want 0", reopened.Len())
	}
}

func TestPendingQueueRejectsEntriesBeyondLimit(t *testing.T) {
	queue, err := OpenPendingQueue(filepath.Join(t.TempDir(), "pending.json"), 1)
	if err != nil {
		t.Fatal(err)
	}
	if err := queue.Append(NormalizedLog{Cursor: "cursor-1"}); err != nil {
		t.Fatal(err)
	}
	if err := queue.Append(NormalizedLog{Cursor: "cursor-2"}); !errors.Is(err, ErrPendingQueueFull) {
		t.Fatalf("second append error = %v, want ErrPendingQueueFull", err)
	}
}
