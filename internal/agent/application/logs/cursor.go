package logs

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

// Cursor is the journal position for one log source. The reader starts after
// the saved value, and each delivered entry advances it.
type Cursor struct {
	path   string
	source string
}

type cursorFile struct {
	Source string `json:"source"`
	Cursor string `json:"cursor"`
}

func OpenCursor(path, source string) (*Cursor, error) {
	if path == "" {
		return nil, fmt.Errorf("cursor path is required")
	}
	if source == "" {
		return nil, fmt.Errorf("cursor source is required")
	}
	return &Cursor{path: path, source: source}, nil
}

// Load returns the last cursor for this source. A missing file or a file
// written for a different source means the reader should start at the end.
func (c *Cursor) Load() (string, error) {
	data, err := os.ReadFile(c.path)
	if err != nil {
		if os.IsNotExist(err) {
			return "", nil
		}
		return "", fmt.Errorf("reading log cursor: %w", err)
	}

	var saved cursorFile
	if err := json.Unmarshal(data, &saved); err != nil {
		return "", fmt.Errorf("parsing log cursor: %w", err)
	}
	if saved.Source != c.source {
		return "", nil
	}
	return saved.Cursor, nil
}

// Save writes the cursor atomically so a restart resumes after this entry.
func (c *Cursor) Save(cursor string) error {
	if cursor == "" {
		return nil
	}

	data, err := json.Marshal(cursorFile{
		Source: c.source,
		Cursor: cursor,
	})
	if err != nil {
		return fmt.Errorf("encoding log cursor: %w", err)
	}

	dir := filepath.Dir(c.path)
	file, err := os.CreateTemp(dir, ".cursor-*")
	if err != nil {
		return fmt.Errorf("creating log cursor: %w", err)
	}
	tmp := file.Name()
	defer os.Remove(tmp)

	if _, err := file.Write(data); err != nil {
		file.Close()
		return fmt.Errorf("writing log cursor: %w", err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("closing log cursor: %w", err)
	}
	if err := os.Rename(tmp, c.path); err != nil {
		return fmt.Errorf("replacing log cursor: %w", err)
	}
	return nil
}
