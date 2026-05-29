FROM rust:1.95.0

ENV DEBIAN_FRONTEND=noninteractive
ENV CARGO_NET_GIT_FETCH_WITH_CLI=true
ENV GIT_TERMINAL_PROMPT=0

# System deps — prereq for all Rust compilation below
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev libudev-dev \
    llvm libclang-dev protobuf-compiler \
    ca-certificates \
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

# cargo-build-sbf + solana-keygen from agave v3.1.14
# Clone once; install from local path to avoid double-fetching the repo.
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    git clone --depth=1 --branch v3.1.14 https://github.com/anza-xyz/agave /tmp/agave \
    && cargo install --path /tmp/agave/platform-tools-sdk/cargo-build-sbf --locked \
    && cargo install --path /tmp/agave/keygen --locked \
    && mkdir -p /usr/local/cargo/bin/platform-tools-sdk \
    && cp -r /tmp/agave/platform-tools-sdk/sbf /usr/local/cargo/bin/platform-tools-sdk/ \
    && rm -rf /tmp/agave

# Node 20 LTS
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# pnpm 9
RUN npm install -g pnpm@9

# Anchor's toolchain manager requires agave-install and solana stubs in PATH.
# Anza publishes no linux/aarch64 installer, so stubs satisfy the check without downloading.
RUN printf '#!/bin/bash\nexit 0\n' > /usr/local/bin/agave-install \
    && printf '#!/bin/bash\n[[ "$1" == "--version" ]] && echo "solana-cli 3.1.10" && exit 0\nexit 0\n' \
        > /usr/local/bin/solana \
    && chmod +x /usr/local/bin/agave-install /usr/local/bin/solana

# Git aliases
RUN echo 'alias gs="git status"' > /etc/profile.d/aliases.sh

# pnpm requires a TTY when purging node_modules; CI=true bypasses the prompt
ENV CI=true
