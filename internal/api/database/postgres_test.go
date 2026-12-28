package database

import (
	"os"
	"testing"

	"github.com/golang-migrate/migrate/v4/source/iofs"
	"github.com/joho/godotenv"
)

func TestPostGres(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping live database test in short mode")
	}
	err := godotenv.Load("../../../.env")
	if err != nil {
		t.Logf("no env found")
	}

	dbUrl := os.Getenv("POSTGRES_URL")
	if dbUrl == "" {
		t.Skip("POSTGRES_URL not set")
	}

	ctx := t.Context()
	db := New(dbUrl)
	err = db.Connect(ctx)
	if err != nil {
		t.Fatalf("failed to connect %v", err)
	}
	t.Log("connection established")
	defer db.Close()
}

func TestMigrationsManifest(t *testing.T) {
	src, err := iofs.New(migrationFiles, "migrations")
	if err != nil {
		t.Fatalf("iofs.New: %v", err)
	}
	defer src.Close()

	v, err := src.First()
	if err != nil {
		t.Fatalf("First: %v", err)
	}

	var versions []uint
	for {
		if _, _, err := src.ReadUp(v); err != nil {
			t.Fatalf("ReadUp(%d): %v", v, err)
		}
		if _, _, err := src.ReadDown(v); err != nil {
			t.Fatalf("ReadDown(%d): %v", v, err)
		}
		versions = append(versions, v)
		next, err := src.Next(v)
		if err != nil {
			break
		}
		v = next
	}

	want := []uint{1, 2, 3, 4, 5, 6, 7}
	if len(versions) != len(want) {
		t.Fatalf("migrations = %v, want %v", versions, want)
	}
	for i := range want {
		if versions[i] != want[i] {
			t.Fatalf("migrations = %v, want %v", versions, want)
		}
	}
}
