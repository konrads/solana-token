# Solana Toolchain Knowledge

Reference for setting up a Solana / Anchor development environment, with focus on Apple Silicon (arm64) constraints.

## Key components

### Rust base image

Use `rust:<version>` as the Docker base. Add `rustfmt` and `clippy` immediately after:

```dockerfile
FROM rust:1.95.0
RUN rustup component add rustfmt clippy
```

Anchor 1.0.x requires Rust ≥ 1.89.

### Anchor CLI

**No pre-built arm64 binary exists.** Must build from source. The official `coral-xyz/anchor` AVM is broken (404); use the `otter-sec/anchor` fork which tracks the same releases:

```dockerfile
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    cargo install --git https://github.com/otter-sec/anchor anchor-cli \
        --tag v1.0.2 --locked
```

Build time: ~10–15 minutes cached, longer on first build. Use `--mount=type=cache` to avoid re-downloading crates.

### cargo-build-sbf + solana-keygen

From `anza-xyz/agave`. **No arm64 binary.** Build from source. Clone once, install both tools from local paths, copy `platform-tools-sdk/sbf` alongside the binary (required at runtime):

```dockerfile
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    git clone --depth=1 --branch v3.1.14 https://github.com/anza-xyz/agave /tmp/agave \
    && cargo install --path /tmp/agave/platform-tools-sdk/cargo-build-sbf --locked \
    && cargo install --path /tmp/agave/keygen --locked \
    && mkdir -p /usr/local/cargo/bin/platform-tools-sdk \
    && cp -r /tmp/agave/platform-tools-sdk/sbf /usr/local/cargo/bin/platform-tools-sdk/ \
    && rm -rf /tmp/agave
```

### Solana / agave-install stubs

Anchor's toolchain manager checks for `agave-install` and `solana` in PATH. Anza publishes no arm64 installer. Create stubs that satisfy the check without downloading anything:

```dockerfile
RUN printf '#!/bin/bash\nexit 0\n' > /usr/local/bin/agave-install \
    && printf '#!/bin/bash\n[[ "$1" == "--version" ]] && echo "solana-cli 3.1.10" && exit 0\nexit 0\n' \
        > /usr/local/bin/solana \
    && chmod +x /usr/local/bin/agave-install /usr/local/bin/solana
```

### Node.js, pnpm, node-gyp

Node 20 LTS via NodeSource. pnpm is officially supported by Anchor since 0.32. `node-gyp` is required to build native addons (e.g. `bigint-buffer` from `@solana/spl-token`):

```dockerfile
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@9 node-gyp
```

In `package.json`, add `bigint-buffer` to `onlyBuiltDependencies` so pnpm compiles it on install:

```json
"pnpm": {
  "onlyBuiltDependencies": ["bigint-buffer", "bufferutil", "utf-8-validate"]
}
```

### cursor-server (macOS + OrbStack only)

OrbStack's Docker API does not implement `putArchive` — the endpoint Cursor uses to inject cursor-server at container startup. Without a workaround, Cursor hangs at "Opening Remote..." indefinitely.

**Fix:** pre-bake cursor-server into the image at the path Cursor checks:

```dockerfile
RUN --mount=type=bind,source=cursor-server.tar.gz,target=/tmp/cursor-server.tar.gz \
    tar -xzf /tmp/cursor-server.tar.gz -C /tmp && \
    mkdir -p /vscode && \
    mv /tmp/vscode-reh-linux-arm64 /vscode/vscode-reh-linux-arm64 && \
    touch /vscode/vscode-reh-linux-arm64/READY
```

The tarball is not committed (~100MB). Provide a `Makefile` with a `fetch-cursor-server` target to download it before building. See `Makefile.example`.

### LiteSVM

Test dependency only — no system install. Add to `package.json` devDependencies:

```json
"anchor-litesvm": "^0.2.1",
"litesvm": "^0.3.0"
```

The `litesvm` override in pnpm ensures the newer version is used:

```json
"pnpm": {
  "overrides": { "litesvm": "^0.8.0" }
}
```

## System deps

Required for Rust native compilation:

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev libudev-dev \
    llvm libclang-dev protobuf-compiler \
    procps ca-certificates \
    && rm -rf /var/lib/apt/lists/*
```

## Example files

The following have non-obvious content and are provided in full:
- `Dockerfile.example` — arm64-specific, with cache mounts, otter-sec fork, stubs, cursor-server prebaking
- `Makefile.example` — cursor-server fetch + OrbStack fallback targets
- `Cargo.program.toml.example` — features, lint suppressions for Anchor macro warnings
- `package.json.example` — pnpm overrides, `onlyBuiltDependencies`, Jest/ts-jest config

The following are straightforward — generate from context:

**`Cargo.toml` (workspace)** — `members = ["programs/*"]`, `resolver = "2"`. Release profile: `overflow-checks = true`, `lto = "fat"`, `codegen-units = 1`. Build override: `opt-level = 3`, `incremental = false`, `codegen-units = 1`.

**`Anchor.toml`** — set `package_manager = "pnpm"`, `[programs.localnet]` with program name and ID placeholder, `wallet = "./wallet.json"`, `[scripts] test = "pnpm jest"`.

**`devcontainer.json`** — `postCreateCommand = "CI=true pnpm install"`, forward ports 8899/8900 (RPC and WebSocket), add `rust-lang.rust-analyzer`, `tamasfe.even-better-toml`, and `anthropic.claude-code` extensions.

**`.gitignore`** — `target`, `.pnpm-store/`, `node_modules/`, `*.bk`, `.devcontainer/cursor-server.tar.gz`.
