package logs

import (
	"context"
	"fmt"
	"log"
)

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

// UseCursor stores the journal position after each entry is delivered.
func (c *Collector) UseCursor(cursor *Cursor) {
	c.cursor = cursor
}

func (c *Collector) Start(ctx context.Context) (<-chan NormalizedLog, <-chan error) {
	logCh := make(chan NormalizedLog, c.config.BufferSize)
	errCh := make(chan error, 1)

	go func() {
		defer close(logCh)
		defer close(errCh)

		dataCh, readerErrCh := c.reader.Stream(ctx)

		for {
			select {
			case data, ok := <-dataCh:
				if !ok {
					return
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
					c.saveCursor(normalized.Cursor)
				case <-ctx.Done():
					return
				}

			case err, ok := <-readerErrCh:
				if !ok {
					return
				}
				if err != nil {
					errCh <- err
					return
				}
			case <-ctx.Done():
				return
			}
		}
	}()

	return logCh, errCh
}

func (c *Collector) saveCursor(cursor string) {
	if c.cursor == nil || cursor == "" {
		return
	}
	if err := c.cursor.Save(cursor); err != nil {
		log.Printf("failed to save log cursor: %v", err)
	}
}
