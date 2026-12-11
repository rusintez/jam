FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    bash \
    ca-certificates \
    curl \
    git \
    python3 \
    ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install --global pnpm@10.26.2

RUN mkdir -p /workspace
WORKDIR /workspace

CMD ["sleep", "infinity"]
