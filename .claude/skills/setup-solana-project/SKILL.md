# Setup Solana Project

Step-by-step workflow for scaffolding a new Solana / Anchor project. Ask all questions before generating any files. Reference the `solana-toolchain` skill for Dockerfile and environment details.

## Step 1 — Platform

Ask: **"What platform are you developing on?"**

- **macOS (Apple Silicon)** →
  - Recommend OrbStack over Docker Desktop. Docker Desktop's Linux VM OOM-kills long Rust compilations. OrbStack runs `linux/arm64` natively.
  - Set `DOCKER_HOST` env var for Cursor: `launchctl setenv DOCKER_HOST "unix://$HOME/.orbstack/run/docker.sock"`
  - cursor-server must be pre-baked into the image (OrbStack's `putArchive` limitation). Include `Makefile` with `fetch-cursor-server` target. See `solana-toolchain` skill.
- **Linux** → standard devcontainer, no OrbStack workarounds needed.

## Step 2 — Versions

Ask: **"Which versions of Anchor and agave should we pin?"**

Check current releases:
- Anchor: https://github.com/otter-sec/anchor/releases
- agave: https://github.com/anza-xyz/agave/releases

These go into the Dockerfile. Anchor version also drives `anchor-lang` / `anchor-spl` / `@anchor-lang/core` dependency versions.

## Step 3 — Program name and purpose

Ask: **"What is the program called, and what does it do in one sentence?"**

Use the answer to name the crate, module, IDL, and SDK.

## Step 4 — Roles and instructions

Ask: **"Who are the actors in this program, and what can each one do?"**

Examples: admin creates/manages, beneficiary claims, operator configures — but use whatever names fit the domain.

For each role, ask: **"What instructions does [role] need?"**

One role → single instruction file. Two or more → one file per role, named after the role (e.g. `issuer.rs`, `holder.rs`, `operator.rs`).

## Step 5 — Account structure

Ask: **"What state needs to live on-chain? Describe the data each account holds."**

Design `account.rs` with:
- `#[account]` + `#[derive(InitSpace)]` structs
- Business logic as `impl` methods (keep free of Anchor types — unit-testable in isolation)
- `#[cfg_attr(test, derive(Default))]` for test convenience

## Step 6 — SDK shape

Based on roles from Step 4, propose the client split:

- One client class per role, named after the role: e.g. `IssuerClient(issuer)`, `HolderClient(holder, issuer, mint)` — adapt to the domain
- Store all stable context (role pubkey, mint, etc.) in the constructor
- Method params: `number` (wrap to `BN` internally via `toBN` in `util.ts`)
- Return types: token amounts → `BN`, time fields → `number`
- Auto-derive ATAs internally; expose as optional override

Confirm the proposed split before implementing.

## Step 7 — Testing approach

Confirm LiteSVM. Propose test groups based on instructions from Step 4:

- Failure cases for each instruction (invalid params, wrong signer, etc.)
- Happy path for each instruction
- Time-based scenarios via `svm.setClock()` for any time-dependent logic
- Multi-actor scenarios if multiple roles interact

## Step 8 — Scaffold

Only after all questions are answered and the design is confirmed, generate:

### Devcontainer
- `.devcontainer/Dockerfile` — see `solana-toolchain/Dockerfile.example`
- `.devcontainer/devcontainer.json` — see `solana-toolchain/devcontainer.json.example`
- `Makefile` — cursor-server targets if macOS (see `solana-toolchain/Makefile.example`)

### Rust program
- `Cargo.toml` (workspace) — see `solana-toolchain/Cargo.workspace.toml.example`
- `programs/<name>/Cargo.toml` — see `solana-toolchain/Cargo.program.toml.example`
- `programs/<name>/src/lib.rs` — `declare_id!`, mod declarations, thin `#[program]` delegation
- `programs/<name>/src/<role1>.rs` — role 1 instructions + context structs
- `programs/<name>/src/<role2>.rs` — role 2 instructions + context structs (if applicable)
- `programs/<name>/src/account.rs` — account structs + impl business logic
- `programs/<name>/src/error.rs` — error enum

### SDK
- `sdk/src/util.ts` — `PROGRAM_ID`, `toBN`, PDA helpers
- `sdk/src/types.ts` — `TransactionSignature`, `VestingSchedule`, `VestingState` (adapt to program)
- `sdk/src/<role1>.ts` — `<Role1>Client`
- `sdk/src/<role2>.ts` — `<Role2>Client` (if applicable)
- `sdk/src/index.ts` — barrel exports only
- `sdk/src/idl.json` — symlink to `target/idl/<name>.json`
- `sdk/src/<name>.ts` — symlink to `target/types/<name>.ts`

### Config and tests
- `Anchor.toml` — see `solana-toolchain/Anchor.toml.example`
- `package.json` — see `solana-toolchain/package.json.example`
- `.gitignore` — see `solana-toolchain/.gitignore.example`
- `tests/<name>.test.ts` — LiteSVM test suite
- `wallet.json` — generate with `solana-keygen new --no-bip39-passphrase --silent --outfile wallet.json`
- `CLAUDE.md` — project conventions

### Post-scaffold
1. Run `anchor build` to generate IDL and verify symlinks resolve
2. Run `pnpm install`
3. Run `pnpm jest` to confirm the test harness works
