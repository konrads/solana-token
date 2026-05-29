# token

Solana program template — Anchor 1.0 / Jest / LiteSVM.

Counter program used as a foundation for vesting and airdrop program development.

## Usage

```bash
anchor build   # compiles program + generates target/types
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

OrbStack's Docker API does not implement the endpoint Cursor uses to inject `cursor-server` into the container, causing it to hang at "Opening Remote..." indefinitely. After every container rebuild, run this once from a host terminal:

```sh
make cursor-server
```

Then in Cursor: **Remote → Close Remote Connection → Reopen in Container**.

The `cursor-server` binary is pre-downloaded into the image at `/opt/cursor-server/` so the `make` target does a local copy only — no network download. When upgrading Cursor, update `CURSOR_COMMIT` in `.devcontainer/Dockerfile`:

```sh
python3 -c "import json; print(json.load(open('/Applications/Cursor.app/Contents/Resources/app/product.json'))['commit'])"
```

Then rebuild the image.

## Opening the devcontainer

1. Open the `token` folder in Cursor
2. When prompted, choose **Reopen in Container** — or run **Dev Containers: Rebuild and Reopen in Container** from the command palette
3. Wait until Cursor shows "Opening Remote..." in the status bar and stops progressing
4. In a local (host) terminal, from the project directory: `make cursor-server`
5. In Cursor: **Remote → Close Remote Connection**
6. In Cursor: **Dev Containers: Reopen in Container**

Steps 3–6 are required after every container rebuild due to the OrbStack limitation described above.
