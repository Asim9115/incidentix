package logs

import (
	"context"
	"testing"
	"time"

)

func TestCcollector(t *testing.T) {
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