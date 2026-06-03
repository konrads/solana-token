#!/usr/bin/env bash
set -euo pipefail

WALLET="./wallet.json"
RPC="http://localhost:8899"

# Generate wallet if missing
if [[ ! -f "$WALLET" ]]; then
  solana-keygen new --no-bip39-passphrase --outfile "$WALLET"
fi

# Kill any pre-existing validator so we own the port cleanly
pkill -f solana-test-validator 2>/dev/null || true
sleep 1

# Start validator in background, kill it on exit (success or failure)
solana-test-validator --reset --quiet &
VALIDATOR_PID=$!
trap 'SAVED=$?; kill "$VALIDATOR_PID" 2>/dev/null; wait "$VALIDATOR_PID" 2>/dev/null || true; exit $SAVED' EXIT

echo "Waiting for validator..."
until solana cluster-version --url "$RPC" &>/dev/null; do sleep 1; done

solana airdrop 10 --url "$RPC" --keypair "$WALLET"
anchor program deploy --provider.cluster "$RPC" --provider.wallet "$WALLET"

ANCHOR_PROVIDER_URL="$RPC" ANCHOR_WALLET="$WALLET" \
  pnpm jest tests/token.integration.test.ts
