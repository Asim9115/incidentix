VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
BIN_DIR ?= bin
APP_NAME ?= app
DOCKER_COMPOSE := docker compose

.PHONY: build up down logs build-local test vet clean

# Docker Compose targets
build:
	$(DOCKER_COMPOSE) build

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
