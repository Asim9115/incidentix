VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
BIN_DIR ?= bin

.PHONY: build build-api build-agent test vet clean

build: build-api build-agent

build-api:
	mkdir -p $(BIN_DIR)
	CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags "-s -w" -o $(BIN_DIR)/incidentix-api ./cmd/api

build-agent:
	mkdir -p $(BIN_DIR)
	CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags "-s -w" -o $(BIN_DIR)/incidentix-agent ./cmd/agent

test:
	go test -short ./...

vet:
	go vet ./...

clean:
	rm -rf $(BIN_DIR)
