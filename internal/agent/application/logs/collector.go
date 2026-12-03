package logs

import (
	"context"
	"fmt"
)

type Collector struct {
    config     Config
    reader     *Reader
    parser     *Parser
    normalizer *Normalizer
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

func (c *Collector)Start(ctx context.Context) (<-chan NormalizedLog, <-chan error) {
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

                select {
                case logCh <- normalized:
                case <- ctx.Done():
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