#!/bin/sh
cd "$(dirname "$0")/.." || exit 1
if ! command -v node >/dev/null 2>&1; then
  PATH="$PWD/.tools/node-v22.23.2-darwin-arm64/bin:$PATH"
  export PATH
fi
exec npm run dev -- "$@"
