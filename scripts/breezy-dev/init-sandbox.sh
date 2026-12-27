#!/usr/bin/env bash
# Prepares the breezy-dev sandbox: toolchain, git/gh auth, repo clone and dependencies.
# Idempotent. Run inside the sandbox after putting secrets in /workspace/breezy-dev/secrets.env.
set -euo pipefail

DEV_HOME="${BREEZY_DEV_HOME:-/workspace/breezy-dev}"
REPO_DIR="${BREEZY_DEV_REPO_DIR:-/workspace/repo}"
REPO_URL="${BREEZY_DEV_REPO_URL:-https://github.com/brzy-dev/v5.git}"

export PATH="$HOME/.local/bin:/.sprite/bin:$PATH"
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

if ! command -v pnpm >/dev/null 2>&1; then
  corepack enable >/dev/null 2>&1 || true
  corepack prepare pnpm@12.11.2 --activate >/dev/null 2>&1 ||
    npm install -g pnpm@12.11.2
fi
if ! command -v linear >/dev/null 2>&1; then
  npm install -g @rusintez/linear@1.1.6 >/dev/null 2>&1 || true
fi
if ! command -v wrangler >/dev/null 2>&1; then
  npm install -g wrangler@4.151.0 >/dev/null 2>&1 || true
fi
if [ -n "$NODE_PREFIX" ]; then
  for tool in pnpm pnpx linear wrangler; do
    if [ -x "$NODE_PREFIX/bin/$tool" ]; then
      ln -sf "$NODE_PREFIX/bin/$tool" "$HOME/.local/bin/$tool"
    fi
  done
fi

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
  pnpm install --frozen-lockfile
fi

cat <<EOF
breezy-dev sandbox ready.
  repo:      $REPO_DIR
  dev home:  $DEV_HOME
  worktrees: $DEV_HOME/worktrees
Next:
  cd $REPO_DIR
  pnpm breezy:scaffold <slug> [--issue ENG-123]
EOF
