
#!/bin/bash

set -e

echo "---------- Starting Incidentix setup ----------"

# Check OS package manager
if ! command -v apt-get >/dev/null 2>&1; then
    echo "Error: Debian/Ubuntu based system required."
    exit 1
fi

sudo apt-get update

setup_docker() {
    echo "Installing Docker..."

    sudo apt-get install -y docker.io
    sudo systemctl enable --now docker

    sudo usermod -aG docker "$USER"

    echo "Docker installed successfully"
}

check_docker() {
    if ! command -v docker >/dev/null 2>&1; then
        echo "Docker not installed"
        setup_docker
    fi

    echo "Checking Docker service..."

    if ! sudo systemctl is-active --quiet docker; then
        sudo systemctl enable --now docker
    fi

    sudo docker info >/dev/null 2>&1 || {
        echo "Error: Docker daemon is not responding"
        return 1
    }

    echo "Docker: $(docker --version)"
}

setup_docker_compose() {
    if ! sudo docker compose version >/dev/null 2>&1; then
        echo "Installing Docker Compose..."

        sudo apt-get install -y docker-compose-v2
    fi

    sudo docker compose version
}

main() {
    echo "Checking Docker..."
    check_docker

    echo "Checking Docker Compose..."
    setup_docker_compose

    echo "---------- Incidentix setup completed ----------"
}

main
