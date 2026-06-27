# token

Solana program template — Anchor 1.0 / Jest / LiteSVM.

## Overview

A token vesting program where an admin locks tokens for a beneficiary under a cliff-and-linear-unlock schedule. The beneficiary claims vested tokens incrementally over time. Once fully claimed, the admin can clean up the on-chain accounts and recover the rent.

### Program structure (`programs/token/src/`)

The program is split by role amongst others: `admin.rs` handles schedule creation (locking tokens into a per-beneficiary vault PDA) and cleanup (closing accounts and recovering rent once fully claimed); `beneficiary.rs` handles claiming vested tokens from the vault. `account.rs` holds the `VestingSchedule` struct and the `vested_amount` method — pure vesting math with no Anchor dependencies, unit-tested in isolation. `error.rs` defines the program error codes.

### SDK (`sdk/src/`)

The SDK mirrors the program's role split. `AdminClient` covers schedule creation, fetching, and cleanup. `BeneficiaryClient` covers claiming and reading state — notably `fetchVestingState`, which computes derived values (total, vested, claimed, claimable, unvested) client-side from the on-chain schedule. `util.ts` provides PDA derivation helpers shared by both clients, amongst other utilities.

The SDK is Phantom-compatible. Every mutating method has a `buildXxxTx` counterpart that returns an unsigned `Transaction` for use with `useWallet().sendTransaction(tx, connection)` — the standard wallet-adapter pattern in React apps. Constructors accept an optional `provider` so callers can pass a wallet-adapter provider without touching the global `anchor.setProvider`. `createReadonlyProgram(connection)` in `util.ts` supports pages that fetch data before a wallet is connected. `BeneficiaryClient.getSchedules()` and `AdminClient.getSchedules()` list all schedules for a given key via `getProgramAccounts` filtering — necessary because a beneficiary arriving at a webapp has no way to know which admin created their schedule.

### Tests (`tests/token.test.ts`)

Tests run against LiteSVM — an in-process Solana VM with no validator. This keeps execution in milliseconds and enables direct clock control via `svm.setClock()`, which is essential for testing time-dependent vesting logic without real delays. Amongst others, the test suite covers invalid schedule creation, on-chain field verification, cliff gating, progressive vesting at different %s with vault balance assertions at each step, zero-cliff immediate vesting, independent multi-beneficiary PDAs, and cleanup with rent reclaim verification.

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

## Usage

```bash
anchor build   # compiles program + generates target/idl and target/types
pnpm test      # runs tests via LiteSVM (no validator needed)
pnpm test:integration  # starts solana-test-validator, deploys, runs integration tests, tears down
```

`pnpm test` runs `tests/token.test.ts` against [LiteSVM](https://github.com/LiteSVM/litesvm) — an in-process Solana VM. No external process, no real time delays; the clock is warped directly via `svm.setClock()`. Suitable for fast iteration on program logic.

`pnpm test:integration` runs `tests/token.integration.test.ts` against a real `solana-test-validator`. The script starts the validator, airdrops SOL to the deploy wallet, deploys the program, runs the tests, then kills the validator. Time is not controllable here — vesting durations are kept short and tests use `sleep`. Use this to verify end-to-end behaviour against a full validator stack.

### Running integration tests manually (two terminals)

Useful when iterating — keep the validator alive between runs so you only redeploy as needed.

**Terminal 1** — start the validator and leave it running:
```bash
solana-test-validator --reset
```

**Terminal 2** — airdrop, build, deploy, then run tests:
```bash
solana airdrop 10 --url localhost --keypair ./wallet.json
anchor build
anchor program deploy --provider.cluster http://localhost:8899 --provider.wallet ./wallet.json
ANCHOR_PROVIDER_URL=http://localhost:8899 ANCHOR_WALLET=./wallet.json pnpm jest tests/token.integration.test.ts
```

On subsequent runs you can skip `anchor build` and `anchor program deploy` if the program hasn't changed — just re-run the jest line.

## Devcontainer and OrbStack (macOS / Apple Silicon)

Use [OrbStack](https://orbstack.dev) instead of Docker Desktop — runs `linux/arm64` natively without a heavyweight VM. Docker Desktop's Linux VM OOM-kills long Rust compilations like Anchor built from source.

### Environment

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

### Opening the devcontainer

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
