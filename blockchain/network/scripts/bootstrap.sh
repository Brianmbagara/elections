#!/usr/bin/env bash
set -euo pipefail

NETWORK_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$NETWORK_DIR/../.." && pwd)"
CHAINCODE_DIR="$ROOT_DIR/blockchain/chaincode/voter-token"
CONFIG_DIR="$NETWORK_DIR/config"
CRYPTO_DIR="$NETWORK_DIR/crypto"
CHANNEL_NAME="election-channel"
CC_NAME="voter-token"
CC_VERSION="1.0"
CC_SEQUENCE="1"

export PATH="${ROOT_DIR}/bin:$PATH"
export FABRIC_CFG_PATH="$CONFIG_DIR"

log() { echo -e "\n\033[1;34m[FABRIC]\033[0m $*"; }
err() { echo -e "\033[1;31m[ERROR]\033[0m $*" >&2; exit 1; }

# ── Step 1: Generate crypto material ─────────────────────────────────────
log "Generating crypto material..."
rm -rf "$CRYPTO_DIR"
cryptogen generate \
  --config="$CONFIG_DIR/crypto-config.yaml" \
  --output="$CRYPTO_DIR" \
  || err "cryptogen failed"

# ── Step 2: Start Fabric network ─────────────────────────────────────────
log "Starting Fabric network..."
docker-compose -f "$NETWORK_DIR/docker-compose.fabric.yml" up -d \
  ca.election.com orderer.election.com couchdb0 peer0.election.com
sleep 8

# ── Step 3: Create and join channel ──────────────────────────────────────
log "Creating channel: $CHANNEL_NAME"
docker exec peer0_election bash -c "
  export CORE_PEER_LOCALMSPID=ElectionMSP
  export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/tls/ca.crt
  export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/msp
  export CORE_PEER_ADDRESS=peer0.election.com:7051

  osnadmin channel join \
    --channelID $CHANNEL_NAME \
    --config-block /tmp/genesis.block \
    -o orderer.election.com:7053 \
    --ca-file /etc/hyperledger/fabric/tls/ca.crt \
    --client-cert /etc/hyperledger/fabric/tls/server.crt \
    --client-key /etc/hyperledger/fabric/tls/server.key
"

# ── Step 4: Package chaincode ─────────────────────────────────────────────
log "Packaging chaincode: $CC_NAME"
docker exec chaincode_builder bash -c "
  cd /opt/gopath/src/chaincode/voter-token
  go mod tidy
  go build ./...

  peer lifecycle chaincode package /tmp/${CC_NAME}.tar.gz \
    --path /opt/gopath/src/chaincode/voter-token/src \
    --lang golang \
    --label ${CC_NAME}_${CC_VERSION}
"

# ── Step 5: Install chaincode ─────────────────────────────────────────────
log "Installing chaincode on peer0..."
docker exec chaincode_builder bash -c "
  peer lifecycle chaincode install /tmp/${CC_NAME}.tar.gz
"

# ── Step 6: Get package ID ────────────────────────────────────────────────
log "Fetching package ID..."
PKG_ID=$(docker exec chaincode_builder bash -c "
  peer lifecycle chaincode queryinstalled 2>&1 | grep '${CC_NAME}_${CC_VERSION}' | awk '{print \$3}' | tr -d ','
")
log "Package ID: $PKG_ID"

# ── Step 7: Approve chaincode ─────────────────────────────────────────────
log "Approving chaincode for org..."
docker exec chaincode_builder bash -c "
  peer lifecycle chaincode approveformyorg \
    --channelID $CHANNEL_NAME \
    --name $CC_NAME \
    --version $CC_VERSION \
    --package-id $PKG_ID \
    --sequence $CC_SEQUENCE \
    --tls \
    --cafile /opt/gopath/src/crypto/ordererOrganizations/election.com/orderers/orderer.election.com/msp/tlscacerts/tlsca.election.com-cert.pem \
    -o orderer.election.com:7050
"

# ── Step 8: Commit chaincode ──────────────────────────────────────────────
log "Committing chaincode definition to channel..."
docker exec chaincode_builder bash -c "
  peer lifecycle chaincode commit \
    --channelID $CHANNEL_NAME \
    --name $CC_NAME \
    --version $CC_VERSION \
    --sequence $CC_SEQUENCE \
    --tls \
    --cafile /opt/gopath/src/crypto/ordererOrganizations/election.com/orderers/orderer.election.com/msp/tlscacerts/tlsca.election.com-cert.pem \
    -o orderer.election.com:7050 \
    --peerAddresses peer0.election.com:7051 \
    --tlsRootCertFiles /opt/gopath/src/crypto/peerOrganizations/election.com/peers/peer0.election.com/tls/ca.crt
"

log "Network bootstrap complete."
log "Channel:   $CHANNEL_NAME"
log "Chaincode: $CC_NAME v$CC_VERSION"
log "Peer:      peer0.election.com:7051"
