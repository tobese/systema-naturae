#!/bin/sh
# Cross-runtime launcher for buildSubsets.ts (bun on cloud agents, npx tsx locally),
# with the same TMPDIR guard as buildData.sh.
script_dir="$(cd "$(dirname "$0")" && pwd)"
if [ ! -d "${TMPDIR:-/nonexistent}" ]; then
  TMPDIR=/tmp
fi
export TMPDIR
if command -v bun >/dev/null 2>&1; then
  bun "$script_dir/buildSubsets.ts"
else
  npx tsx "$script_dir/buildSubsets.ts"
fi
