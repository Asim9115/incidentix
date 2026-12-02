package logs

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"os/exec"
)

type Reader struct {
	config Config
}

func NewReader(cfg Config) *Reader {
	if cfg.BufferSize <= 0 {
		cfg.BufferSize = 100
	}
	if cfg.MaxLineSize <= 0 {
		cfg.MaxLineSize = 10 * 1024 * 1024
	}

	return &Reader{
		config: cfg,
	}
}

func (r *Reader) Stream(ctx context.Context) (<-chan []byte, <-chan error) {
	logCh := make(chan []byte, r.config.BufferSize)
	errCh := make(chan error, 1)

	go func() {
		defer close(logCh)
		defer close(errCh)

		args := []string{"-f", "-o", "json"}
		switch {
		case r.config.Identifier != "":
			args = append(args, "-t", r.config.Identifier)
		case r.config.UnitName != "":
			args = append(args, "-u", r.config.UnitName)
		default:
			errCh <- fmt.Errorf("journal identifier or systemd unit is required")
			return
		}

		if r.config.AfterCursor != "" {
			args = append(args, "--after-cursor="+r.config.AfterCursor)
		} else {
			args = append(args, "-n", "0")
		}

		cmd := exec.CommandContext(ctx, "journalctl", args...)
		cmd.Stderr = os.Stderr

		stdout, err := cmd.StdoutPipe()
		if err != nil {
			errCh <- fmt.Errorf("stdout pipe: %w", err)
			return
		}

		if err := cmd.Start(); err != nil {
			errCh <- fmt.Errorf("starting journalctl: %w", err)
			return
		}

		scanner := bufio.NewScanner(stdout)
		scanner.Buffer(make([]byte, 64*1024), r.config.MaxLineSize)

		for scanner.Scan() {
			line := append([]byte(nil), scanner.Bytes()...)

			select {
			case logCh <- line:
			case <-ctx.Done():
				break
			}

			if ctx.Err() != nil {
				break
			}
		}
		scanErr := scanner.Err()

		// Always reap the subprocess.
		waitErr := cmd.Wait()

		if ctx.Err() != nil {
			return
		}

		if scanErr != nil {
			errCh <- fmt.Errorf("reading journal output: %w", scanErr)
			return
		}

		if waitErr != nil {
			errCh <- fmt.Errorf("journalctl exited: %w", waitErr)
			return
		}

		errCh <- fmt.Errorf("journalctl stopped unexpectedly")
	}()

	return logCh, errCh
}
