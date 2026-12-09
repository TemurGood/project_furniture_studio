#!/usr/bin/env bash
# Load GITHUB_ACCESS_TOKEN from the project .env and run the official GitHub MCP server.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

TOKEN="${GITHUB_ACCESS_TOKEN:-${GITHUB_PERSONAL_ACCESS_TOKEN:-}}"
if [[ -z "${TOKEN}" ]]; then
  echo "GitHub MCP: set GITHUB_ACCESS_TOKEN in .env (copy from .env.example)." >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "GitHub MCP: install Docker Desktop and start it, then restart Cursor." >&2
  exit 1
fi

export GITHUB_PERSONAL_ACCESS_TOKEN="${TOKEN}"
exec docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server
