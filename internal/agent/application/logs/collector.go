package logs

import (
	"context"
	"fmt"
	"time"
)

var restartBackoffs = []time.Duration{
	1 * time.Second,
	2 * time.Second,
	5 * time.Second,
	15 * time.Second,
	30 * time.Second,
}

type Collector struct {
	config     Config
	reader     *Reader
	parser     *Parser
	normalizer *Normalizer
	cursor     *Cursor
}

func NewLogCollector(cfg Config, reader *Reader, parser *Parser, normalizer *Normalizer) (*Collector, error) {
	if reader == nil {
		return nil, fmt.Errorf("reader is required")
	}
	if parser == nil {
		return nil, fmt.Errorf("parser is required")
	}
	if normalizer == nil {
		return nil, fmt.Errorf("normalizer is required")
	}
	if cfg.Identifier == "" && cfg.UnitName == "" {
		return nil, fmt.Errorf("journal identifier or systemd unit is required")
	}
	if cfg.BufferSize <= 0 {
		cfg.BufferSize = 100
	}

	return &Collector{
		config:     cfg,
		reader:     reader,
		parser:     parser,
		normalizer: normalizer,
	}, nil
}

// UseCursor configures the cursor store for this collector.
func (c *Collector) UseCursor(cursor *Cursor) {
	c.cursor = cursor
}

// SaveCursor saves the journal cursor after the entry is handled.
func (c *Collector) SaveCursor(cursor string) error {
	if c.cursor == nil || cursor == "" {
		return nil
	}
	return c.cursor.Save(cursor)
}

func (c *Collector) Start(ctx context.Context) (<-chan NormalizedLog, <-chan error) {
	logCh := make(chan NormalizedLog, c.config.BufferSize)
	errCh := make(chan error, 1)

	go func() {
		defer close(logCh)
		defer close(errCh)

		attempts := 0
		for {
			if ctx.Err() != nil {
				return
			}

			// Refresh cursor before (re)starting journalctl so we resume after the last acked entry.
			if c.cursor != nil {
				if saved, err := c.cursor.Load(); err == nil && saved != "" {
					c.reader.config.AfterCursor = saved
				}
			}

			streamErr := c.streamOnce(ctx, logCh)
			if ctx.Err() != nil {
				return
			}
			if streamErr != nil {
				select {
				case errCh <- streamErr:
				default:
				}
			}

			delay := restartBackoffs[len(restartBackoffs)-1]
			if attempts < len(restartBackoffs) {
				delay = restartBackoffs[attempts]
			}
			attempts++

			timer := time.NewTimer(delay)
			select {
			case <-ctx.Done():
				timer.Stop()
				return
			case <-timer.C:
			}
		}
	}()

	return logCh, errCh
}

func (c *Collector) streamOnce(ctx context.Context, logCh chan<- NormalizedLog) error {
	dataCh, readerErrCh := c.reader.Stream(ctx)

	for {
		select {
		case data, ok := <-dataCh:
			if !ok {
				return nil
			}
			rawLog, err := c.parser.Parse(data)
			if err != nil {
				continue
			}

			normalized, err := c.normalizer.Normalize(rawLog, c.config)
			if err != nil {
				continue
			}
			normalized = applyMessage(normalized)

			select {
			case logCh <- normalized:
			case <-ctx.Done():
				return nil
			}

		case err, ok := <-readerErrCh:
			if !ok {
				return nil
			}
			if err != nil {
				return err
			}
		case <-ctx.Done():
			return nil
		}
	}
}
