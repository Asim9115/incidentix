package logs

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCursorSaveAndLoad(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "cursor.json")

	cursor, err := OpenCursor(path, "unit:payments-api.service")
	if err != nil {
		t.Fatal(err)
	}

	got, err := cursor.Load()
	if err != nil {
		t.Fatal(err)
	}
	if got != "" {
		t.Fatalf("cursor = %q, want empty before the first save", got)
	}

	if err := cursor.Save("s=1;i=2"); err != nil {
		t.Fatal(err)
	}
	got, err = cursor.Load()
	if err != nil {
		t.Fatal(err)
	}
	if got != "s=1;i=2" {
		t.Fatalf("cursor = %q", got)
	}

	if err := cursor.Save("s=1;i=3"); err != nil {
		t.Fatal(err)
	}
	got, err = cursor.Load()
	if err != nil {
		t.Fatal(err)
	}
	if got != "s=1;i=3" {
		t.Fatalf("cursor = %q, want the latest position", got)
	}

	other, err := OpenCursor(path, "identifier:other")
	if err != nil {
		t.Fatal(err)
	}
	got, err = other.Load()
	if err != nil {
		t.Fatal(err)
	}
	if got != "" {
		t.Fatalf("cursor for another source = %q, want empty", got)
	}

	if _, err := os.Stat(path); err != nil {
		t.Fatal(err)
	}
}
