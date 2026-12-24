package logs

import (
	"context"
	"path/filepath"
	"testing"
	"time"
)

func TestCcollector(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping live journalctl test in short mode")
	}
	config := Config{
		Identifier: "incidentix",
		BufferSize: 20,
		AfterCursor: "", 
	}

	collector, err := NewLogCollector(config, 
	NewReader(config), NewParser(), NewNormalizer() )

	if err != nil {
		t.Logf("%v", err.Error())
	}

	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	logCh, errd := collector.Start(ctx)

	for {
	select {
	case log, ok := <-logCh:
		if !ok {
			return
		}
		t.Logf("%v", log)
	case err, ok := <-errd:
		if ok && err != nil {
		t.Logf("%v", err)
			return 
		}
	case <-ctx.Done():
		return 
	}
	}
}

func TestSaveCursor(t *testing.T) {
	cursorPath := filepath.Join(t.TempDir(), "agent.cursor")
	cursor, err := OpenCursor(cursorPath, "api.service")
	if err != nil {
		t.Fatalf("OpenCursor: %v", err)
	}

	c := &Collector{cursor: cursor}
	if err := c.SaveCursor("cursor-001"); err != nil {
		t.Fatalf("SaveCursor: %v", err)
	}

	loaded, err := cursor.Load()
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if loaded != "cursor-001" {
		t.Fatalf("loaded cursor = %q, want cursor-001", loaded)
	}
}