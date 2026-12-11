#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$repo_root/contracts"
# The temporary host-only advisory assessments require a stable compiler and
# absence of these crates from the deployed target's normal dependency graph.
if rustc --version | grep -Eq 'nightly|dev'; then
  echo 'Host crypto advisory assessment requires stable Rust' >&2
  exit 1
fi
tree=$(cargo tree --locked --target wasm32v1-none --edges normal --prefix none --format '{p}')
if grep -Eq '^(crypto-bigint|curve25519-dalek) ' <<<"$tree"; then
  echo 'Host-only crypto advisory scope changed: affected crate is now in WASM' >&2
  exit 1
fi
echo 'Audit scope verified: affected host crates absent from deployed WASM graph'
