#!/usr/bin/env bash
# Double-click equivalent for Linux/macOS: installs on first run, builds if needed, opens the site.
set -euo pipefail
cd "$(dirname "$0")"

printf '\n  PeaPress - launching your website\n  ---------------------------------\n\n'

if ! command -v node >/dev/null 2>&1; then
  echo "  Node.js is not installed. Install it with one of these commands:"
  echo "    Ubuntu/Debian:  sudo apt update && sudo apt install -y nodejs npm"
  echo "    Fedora:         sudo dnf install -y nodejs npm"
  echo "    Arch:           sudo pacman -S nodejs npm"
  echo "    macOS:          brew install node"
  echo "  Or download the LTS installer from https://nodejs.org/"
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "  Node.js 18+ is required (found $(node -v)). Please update from https://nodejs.org/"
  exit 1
fi

echo "  Node.js $(node -v) detected."
exec node peapress.js start "$@"
