package logs

import (
	"context"
	"os"
	"testing"
	"time"
)

func TestReaderStreamsJournalctlOutput(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping live journalctl test in short mode")
	}
	identifier := os.Getenv("LOGS_READER_TEST_IDENTIFIER")
	if identifier == "" {
		identifier = "incidentix"
	}

	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	reader := NewReader(Config{
		Identifier: identifier,
		BufferSize: 100,
	})
	dataCh, errCh := reader.Stream(ctx)
	t.Logf("streaming new journal logs with identifier %q (up to 10 seconds)", identifier)

	for {
		select {
		case data, ok := <-dataCh:
			if !ok {
				return
			}
			t.Logf("journal log: %s", data)
		case err, ok := <-errCh:
			if ok && err != nil {
				t.Fatalf("journal reader failed: %v", err)
			}
			errCh = nil
		case <-ctx.Done():
			if ctx.Err() == context.DeadlineExceeded {
				t.Log("finished 10-second journal stream")
			}
			return
		}
	}
}
