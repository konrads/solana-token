FROM rust:1.95.0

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
RUN echo 'alias gst="git status"' >> /etc/bash.bashrc

# Pre-install cursor-server (linux/arm64) into the image.
#
# OrbStack's Docker API does not implement the putArchive endpoint that Cursor
# uses to inject cursor-server at container startup, causing it to hang at
# "Opening Remote..." indefinitely. Pre-downloading here bypasses that step.
# Safe to include for Docker Desktop too — it just avoids the runtime download.
#
# Update CURSOR_COMMIT when upgrading Cursor:
#   python3 -c "import json; print(json.load(open('/Applications/Cursor.app/Contents/Resources/app/product.json'))['commit'])"
ARG CURSOR_COMMIT=009bb5a3600dd98fe1c1f25798f767f686e14750
RUN mkdir -p /opt/cursor-server && \
    curl -fsSL "https://cursor.blob.core.windows.net/remote-releases/${CURSOR_COMMIT}/vscode-reh-linux-arm64.tar.gz" | \
    tar -xz -C /opt/cursor-server

# pnpm requires a TTY when purging node_modules; CI=true bypasses the prompt
ENV CI=true
