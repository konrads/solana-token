FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git build-essential pkg-config \
    libssl-dev libudev-dev \
    llvm libclang-dev protobuf-compiler \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Rust 1.95.0
ENV RUSTUP_HOME=/root/.rustup \
    CARGO_HOME=/root/.cargo \
    PATH="/root/.cargo/bin:${PATH}"
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
    | sh -s -- -y --default-toolchain 1.95.0

# AVM + Anchor 1.0.2
# coral-xyz/avm is gone (404); otter-sec/anchor is the current home of the project
ENV CARGO_NET_GIT_FETCH_WITH_CLI=true
ENV GIT_TERMINAL_PROMPT=0
RUN cargo install --git https://github.com/otter-sec/anchor avm --force \
    && avm install 1.0.2 --from-source \
    && avm use 1.0.2

# Node 20 LTS
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# pnpm
RUN npm install -g pnpm

# cargo-build-sbf + solana-keygen from agave v3.1.14
# platform-tools-sdk/cargo-build-sbf defaults to v1.52, matching anchor 1.0.2
# The binary expects platform-tools-sdk/sbf alongside it — copy from the repo
RUN git clone --depth=1 --branch v3.1.14 https://github.com/anza-xyz/agave /tmp/agave \
    && cargo install --git https://github.com/anza-xyz/agave \
        --tag v3.1.14 solana-cargo-build-sbf solana-keygen --locked \
    && mkdir -p /root/.cargo/bin/platform-tools-sdk \
    && cp -r /tmp/agave/platform-tools-sdk/sbf /root/.cargo/bin/platform-tools-sdk/ \
    && rm -rf /tmp/agave

# Anchor's toolchain manager requires agave-install to exist in PATH.
# Anza publishes no linux/aarch64 installer, so provide stubs that satisfy
# the check without downloading anything.
RUN printf '#!/bin/bash\nexit 0\n' > /usr/local/bin/agave-install \
    && printf '#!/bin/bash\n[[ "$1" == "--version" ]] && echo "solana-cli 3.1.10" && exit 0\nexit 0\n' \
        > /usr/local/bin/solana \
    && chmod +x /usr/local/bin/agave-install /usr/local/bin/solana

# pnpm requires a TTY when purging node_modules; CI=true bypasses the prompt
ENV CI=true
