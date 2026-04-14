#!/usr/bin/env bash
set -euo pipefail

NETWORK_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "[FABRIC] Stopping and removing Fabric network..."
docker-compose -f "$NETWORK_DIR/docker-compose.fabric.yml" down --volumes --remove-orphans

echo "[FABRIC] Removing chaincode containers..."
docker ps -a | grep "dev-peer0" | awk '{print $1}' | xargs -r docker rm -f

echo "[FABRIC] Removing chaincode images..."
docker images | grep "dev-peer0" | awk '{print $3}' | xargs -r docker rmi -f

echo "[FABRIC] Removing crypto material..."
rm -rf "$NETWORK_DIR/crypto"

echo "[FABRIC] Network torn down cleanly."
