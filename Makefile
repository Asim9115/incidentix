VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
BIN_DIR ?= bin
APP_NAME ?= app
DOCKER_COMPOSE := docker compose

.PHONY: build build-agent build-api agent-install up down logs build-local test vet clean

# Docker Compose targets
build:
	$(DOCKER_COMPOSE) build

build-agent:
	@mkdir -p $(BIN_DIR)
	CGO_ENABLED=0 GOOS=linux go build -trimpath -o $(BIN_DIR)/incidentix-agent ./cmd/agent

build-api:
	@mkdir -p $(BIN_DIR)
	CGO_ENABLED=0 GOOS=linux go build -trimpath -o $(BIN_DIR)/incidentix-api ./cmd/api

agent-install: build-agent
	sudo ./packaging/install.sh ./$(BIN_DIR)/incidentix-agent

up:
	$(DOCKER_COMPOSE) up -d

down:
	$(DOCKER_COMPOSE) down

logs:
	$(DOCKER_COMPOSE) logs -f --tail=100

# Local Go targets
build-local:
	@mkdir -p $(BIN_DIR)
	go build -ldflags="-X main.version=$(VERSION)" -o $(BIN_DIR)/$(APP_NAME) .

test:
	go test -short ./...

vet:
	go vet ./...

clean:
	rm -rf $(BIN_DIR)
