# token

Solana program template — Anchor 1.0 / Jest / LiteSVM.

Solana vesting program — admin creates schedules locking tokens for beneficiaries with cliff and linear unlock. Airdrop functionality planned.

## Usage

```bash
anchor build   # compiles program + generates target/idl and target/types
pnpm jest      # runs tests via LiteSVM (no validator needed)
```

## Stack

**Rust 1.95.0** — pinned via `rust:1.95.0` Docker base. Anchor 1.0.2 requires ≥1.89.

**Anchor 1.0.2** — first stable 1.0 release. Key breaks from 0.31: TypeScript package renamed `@coral-xyz/anchor` → `@anchor-lang/core`, cleaner `Context` signatures, LiteSVM as the default test template. No arm64 binary exists — built from source.

**cargo-build-sbf + solana-keygen** — from agave v3.1.14. No arm64 binary; built from source. `cargo-build-sbf` compiles Rust to SBF bytecode; `solana-keygen` generates keypairs. The binary expects a `platform-tools-sdk/sbf` directory alongside it — copied from the agave repo at build time.

**LiteSVM** — in-process Solana VM. No validator process, tests run in milliseconds, clock can be warped (needed for vesting). Replaced bankrun, which was deprecated March 2025.

**Jest** — LiteSVM's own examples use Jest. Mocha requires `ts-mocha` which has recurring dependency issues; Jest ships TS support and an assertion library out of the box.

**pnpm** — officially supported in Anchor since 0.32. Faster installs, stricter isolation.

## Wallet keypair

`wallet.json` is a committed devnet-only test keypair with no real funds. Committed to the repo so the container works without manual setup. Default keygen output is `~/.config/solana/id.json` — `--outfile wallet.json` overrides that so it can be versioned and referenced from `Anchor.toml`.

The file is a 64-byte array: first 32 bytes are the private key, last 32 are the public key. To get the base58 public key (the format used in `declare_id!` and explorer URLs):

```bash
solana-keygen pubkey wallet.json
```

To generate a fresh one (replaces the committed keypair):

```bash
solana-keygen new --no-bip39-passphrase --silent --outfile wallet.json
```

## macOS (Apple Silicon)

Use [OrbStack](https://orbstack.dev) instead of Docker Desktop — runs `linux/arm64` natively without a heavyweight VM. Docker Desktop's Linux VM OOM-kills long Rust compilations like Anchor built from source.

Cursor (and other GUI apps) don't inherit shell environment variables on macOS. Tell it where the OrbStack socket is — once per login session:

```sh
launchctl setenv DOCKER_HOST "unix://$HOME/.orbstack/run/docker.sock"
```

To revert:

```sh
launchctl unsetenv DOCKER_HOST
```

### cursor-server

OrbStack's Docker API does not implement `putArchive` (Docker's file-copy-into-container endpoint). Cursor's devcontainer CLI always uses `putArchive` to inject a bootstrap script on first connection, so it hangs at "Opening Remote..." on a fresh container.

**How the image works around this:** cursor-server is pre-baked into the image at `/vscode/vscode-reh-linux-arm64` — the exact path Cursor checks. Since there is no volume mounted at `/vscode`, the image content is visible at runtime and Cursor finds the server immediately.

The tarball is not committed to the repo (~100MB). Fetch it before building:

```sh
make fetch-cursor-server
```

Re-run and rebuild the image when upgrading Cursor.

## Opening the devcontainer

Before the first build, or after upgrading Cursor:

```sh
make fetch-cursor-server
```

Then in Cursor: **Dev Containers: Rebuild and Reopen in Container**.

Cursor will hang at "Opening Remote..." — this is expected (OrbStack's missing `putArchive`). The container is running and cursor-server is already in place. Close the connection and reopen:

1. In Cursor: **Remote → Close Remote Connection**
2. In Cursor: **Dev Containers: Reopen in Container** (not Rebuild)

Done. Subsequent reconnects use **Reopen in Container** directly — no hang.

**Fallback** — if Reopen is still stuck, run from a host terminal:

```sh
make cursor-server
```

Then in Cursor: **Remote → Close Remote Connection → Reopen in Container**.
