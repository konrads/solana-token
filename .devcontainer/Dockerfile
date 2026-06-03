FROM rust:1.95.0

RUN rustup component add rustfmt clippy

ENV DEBIAN_FRONTEND=noninteractive
ENV CARGO_NET_GIT_FETCH_WITH_CLI=true
ENV GIT_TERMINAL_PROMPT=0

# System deps — prereq for all Rust compilation below
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev libudev-dev \
    llvm libclang-dev protobuf-compiler \
    procps ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Anchor 1.0.2 — direct install
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    cargo install --git https://github.com/otter-sec/anchor anchor-cli \
        --tag v1.0.2 --locked
# Alternative: AVM (Anchor Version Manager) — useful if you need to switch Anchor
# versions without rebuilding the image. coral-xyz/avm is 404; use otter-sec/anchor.
# RUN cargo install --git https://github.com/otter-sec/anchor avm --force \
#     && avm install 1.0.2 --from-source \
#     && avm use 1.0.2

# cargo-build-sbf + solana-keygen + solana CLI + solana-test-validator from agave v3.1.14
# Clone once; install from local path to avoid double-fetching the repo.
# RUSTFLAGS=--cap-lints=warn: agave workspace sets warnings=deny; newer Rust versions
# emit additional warnings that would otherwise break the build.
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    git clone --depth=1 --branch v3.1.14 https://github.com/anza-xyz/agave /tmp/agave \
    && cargo install --path /tmp/agave/platform-tools-sdk/cargo-build-sbf --locked \
    && cargo install --path /tmp/agave/keygen --locked \
    && cargo install --path /tmp/agave/cli --locked \
    && RUSTFLAGS="--cap-lints=warn" cargo install --path /tmp/agave/validator --locked \
    && mkdir -p /usr/local/cargo/bin/platform-tools-sdk \
    && cp -r /tmp/agave/platform-tools-sdk/sbf /usr/local/cargo/bin/platform-tools-sdk/ \
    && rm -rf /tmp/agave

# Node 20 LTS
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# pnpm 9 + node-gyp (required to build native addons e.g. bigint-buffer)
RUN npm install -g pnpm@9 node-gyp

# Anchor's toolchain manager requires agave-install in PATH.
# Anza publishes no linux/aarch64 installer, so a stub satisfies the check without downloading.
# The real solana CLI is now installed from source above — no stub needed.
RUN printf '#!/bin/bash\nexit 0\n' > /usr/local/bin/agave-install \
    && chmod +x /usr/local/bin/agave-install

# Git aliases
RUN echo 'alias gst="git status"' >> /etc/bash.bashrc

# Pre-install cursor-server (linux/arm64) into the image.
#
# OrbStack's Docker API does not implement the putArchive endpoint that Cursor
# uses to inject cursor-server at container startup, causing it to hang at
# "Opening Remote..." indefinitely. Installing here places cursor-server at
# the path Cursor checks, with a READY marker so it is treated as already
# installed and putArchive is skipped.
#
# Requires the tarball to be fetched first on the host: make fetch-cursor-server
# Re-run and rebuild when upgrading Cursor.
RUN --mount=type=bind,source=cursor-server.tar.gz,target=/tmp/cursor-server.tar.gz \
    tar -xzf /tmp/cursor-server.tar.gz -C /tmp && \
    mkdir -p /vscode && \
    mv /tmp/vscode-reh-linux-arm64 /vscode/vscode-reh-linux-arm64 && \
    touch /vscode/vscode-reh-linux-arm64/READY

# pnpm requires a TTY when purging node_modules; CI=true bypasses the prompt
ENV CI=true
