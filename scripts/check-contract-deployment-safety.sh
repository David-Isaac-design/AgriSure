#!/usr/bin/env bash
# Static deployment-safety gate for the Soroban escrow contract.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CRATE_DIR="$ROOT_DIR/contracts/amana_escrow"
CARGO_TOML="$CRATE_DIR/Cargo.toml"
LIB_RS="$CRATE_DIR/src/lib.rs"
ADMIN_RS="$CRATE_DIR/src/admin.rs"

fail() {
  echo "deployment safety check failed: $1" >&2
  exit 1
}

for required in "$CARGO_TOML" "$LIB_RS" "$ADMIN_RS"; do
  [ -f "$required" ] || fail "required contract source is missing: ${required#"$ROOT_DIR"/}"
done

grep -Eq 'crate-type\s*=\s*\[[^]]*"cdylib"[^]]*"rlib"|crate-type\s*=\s*\[[^]]*"rlib"[^]]*"cdylib"' "$CARGO_TOML" \
  || fail 'contract must build both cdylib and rlib artifacts'
grep -Eq '^wasm\s*=\s*\[\]' "$CARGO_TOML" \
  || fail 'Cargo.toml must declare the wasm feature'
grep -Eq '^#!\[no_std\]' "$LIB_RS" \
  || fail 'contract library must remain no_std'

grep -q 'pub fn initialize' "$ADMIN_RS" \
  || fail 'initialize entrypoint is missing'
grep -q 'has(&DataKey::Initialized)' "$ADMIN_RS" \
  || fail 'initialize must reject a second initialization'
grep -q 'admin.require_auth()' "$ADMIN_RS" \
  || fail 'initialize must require admin authorization'
grep -q 'set(&DataKey::Initialized, &true)' "$ADMIN_RS" \
  || fail 'initialize must persist its one-time guard'

if grep -RInE -- '-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|S[A-Z2-7]{55}' \
  "$CRATE_DIR/src" "$CRATE_DIR/tests" 2>/dev/null; then
  fail 'possible private key material found in contract source or tests'
fi

echo 'deployment safety check: contract build shape, initialization guards, and source secrets OK'
