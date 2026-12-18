package tools

import "testing"

func TestListFiles(t *testing.T) {
	p := "../../"

	files, err := ListFiles(p)
	if err != nil {
		t.Fatalf("err: %v", err)
	}

	for _, f := range files {
		t.Logf("%v", f)
	}
}