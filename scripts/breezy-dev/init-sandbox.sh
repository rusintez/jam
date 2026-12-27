#!/usr/bin/env bash
# Prepares the breezy-dev sandbox: toolchain, git/gh auth, repo clone and dependencies.
# Idempotent. Run inside the sandbox after putting secrets in /workspace/breezy-dev/secrets.env.
set -euo pipefail

DEV_HOME="${BREEZY_DEV_HOME:-/workspace/breezy-dev}"
REPO_DIR="${BREEZY_DEV_REPO_DIR:-/workspace/repo}"
REPO_URL="${BREEZY_DEV_REPO_URL:-https://github.com/brzy-dev/v5.git}"

export BUN_INSTALL="${BUN_INSTALL:-$HOME/.bun}"
export PATH="$HOME/.local/bin:$BUN_INSTALL/bin:/.sprite/bin:$PATH"
NODE_PREFIX="$(npm prefix -g 2>/dev/null || true)"
if [ -n "$NODE_PREFIX" ]; then
  export PATH="$NODE_PREFIX/bin:$PATH"
fi
if [ -f "$DEV_HOME/secrets.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$DEV_HOME/secrets.env"
  set +a
fi

mkdir -p "$DEV_HOME/worktrees" "$DEV_HOME/tmp" "$HOME/.local/bin"

gh_supports_events() {
  gh --version 2>/dev/null | awk 'NR==1 {
    split($3, v, ".");
    exit !(v[1] > 2 || (v[1] == 2 && v[2] >= 105));
  }'
}
if ! command -v gh >/dev/null 2>&1 || ! gh_supports_events; then
  arch="$(uname -m)"
  case "$arch" in
    x86_64) arch=amd64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) arch="" ;;
  esac
  if [ -n "$arch" ] && command -v wget >/dev/null 2>&1 && command -v tar >/dev/null 2>&1; then
    tmp="$(mktemp -d)"
    latest="$(wget -qO- https://api.github.com/repos/cli/cli/releases/latest 2>/dev/null |
      sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p' | head -n 1)"
    latest="${latest:-2.108.0}"
    if wget -q "https://github.com/cli/cli/releases/download/v${latest}/gh_${latest}_linux_${arch}.tar.gz" -O "$tmp/gh.tgz" 2>/dev/null &&
      tar -xzf "$tmp/gh.tgz" -C "$tmp" 2>/dev/null; then
      bin="$tmp/gh_${latest}_linux_${arch}/bin/gh"
      if [ -x "$bin" ]; then
        install -m 0755 "$bin" "$HOME/.local/bin/gh" 2>/dev/null || {
          cp "$bin" "$HOME/.local/bin/gh"
          chmod 0755 "$HOME/.local/bin/gh"
        }
        hash -r 2>/dev/null || true
        echo "Installed gh ${latest} to $HOME/.local/bin/gh"
      fi
    fi
    rm -rf "$tmp"
  else
    echo "warning: could not install gh >= 2.105.0 automatically" >&2
  fi
fi

if ! command -v bun >/dev/null 2>&1; then
  curl -fsSL https://bun.sh/install | BUN_INSTALL="$BUN_INSTALL" bash >/dev/null 2>&1 ||
    npm install -g bun@1.5.0 >/dev/null 2>&1
fi
if ! command -v linear >/dev/null 2>&1; then
  npm install -g @rusintez/linear@1.1.6 >/dev/null 2>&1 || true
fi
if ! command -v wrangler >/dev/null 2>&1; then
  npm install -g wrangler@4.151.0 >/dev/null 2>&1 || true
fi
if [ -n "$NODE_PREFIX" ]; then
  for tool in linear wrangler; do
    if [ -x "$NODE_PREFIX/bin/$tool" ]; then
      ln -sf "$NODE_PREFIX/bin/$tool" "$HOME/.local/bin/$tool"
    fi
  done
fi
for tool in bun; do
  if [ -x "$BUN_INSTALL/bin/$tool" ]; then
    ln -sf "$BUN_INSTALL/bin/$tool" "$HOME/.local/bin/$tool"
  fi
done

if [ -n "${GH_TOKEN:-}" ]; then
  printf '%s\n' "$GH_TOKEN" |
    env -u GH_TOKEN gh auth login --hostname github.com --with-token >/dev/null 2>&1 || true
fi
if env -u GH_TOKEN gh auth status >/dev/null 2>&1; then
  env -u GH_TOKEN gh auth setup-git >/dev/null 2>&1 || true
  if ! env -u GH_TOKEN gh extension list 2>/dev/null | grep -q 'gh-pr-artifact'; then
    env -u GH_TOKEN gh extension install github/gh-pr-artifact >/dev/null 2>&1 ||
      echo "warning: could not install gh-pr-artifact extension" >&2
  fi
else
  echo "warning: gh is not authenticated; set GH_TOKEN in $DEV_HOME/secrets.env" >&2
fi

git config --global user.name "${BREEZY_DEV_GIT_NAME:-Breezy Dev}"
git config --global user.email "${BREEZY_DEV_GIT_EMAIL:-breezy-dev@zsx.app}"
git config --global pull.rebase true
git config --global merge.ff only
git config --global init.defaultBranch main

if [ ! -d "$REPO_DIR/.git" ]; then
  gh repo clone "$REPO_URL" "$REPO_DIR" -- --branch main
else
  git -C "$REPO_DIR" fetch origin --prune --quiet
fi

cd "$REPO_DIR"
if [ "${BREEZY_SKIP_INSTALL:-0}" != "1" ] && [ ! -d node_modules ]; then
  bun install --frozen-lockfile
fi

cat <<EOF
breezy-dev sandbox ready.
  repo:      $REPO_DIR
  dev home:  $DEV_HOME
  worktrees: $DEV_HOME/worktrees
Next:
  cd $REPO_DIR
  bun run breezy:scaffold <slug> [--issue ENG-123]
EOF
