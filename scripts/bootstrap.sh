#!/usr/bin/env bash

# bootstrap.sh — runs once when the devcontainer is first created.
set -euo pipefail

# 1. Generate a local Solana keypair if one doesn't already exist.
if [ ! -f "$HOME/.config/solana/id.json" ]; then
  echo "Generating Solana keypair..."
  solana-keygen new --no-bip39-passphrase --silent
fi

# 2. Sync the program ID in declare_id!() with the generated keypair.
#    This updates lib.rs and Anchor.toml to match target/deploy/token-keypair.json.
echo "Syncing program ID..."
anchor keys sync

# 3. Install Node dependencies and add LiteSVM test packages.
echo "Installing Node dependencies..."
CI=true pnpm install
CI=true pnpm add -D litesvm anchor-litesvm

echo "Bootstrap complete. Run 'anchor build' then 'anchor test --skip-local-validator'."

# setup git aliases
echo 'alias gs=\"git status\"' >> ~/.bashrc