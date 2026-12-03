#!/usr/bin/env bash
# Regenerate the Soroban contract ABI (interface) snapshot.
#
# Usage:
#   ./scripts/update-abi-snapshot.sh            # writes contracts/snapshots/amana_escrow.abi.json
#   ./scripts/update-abi-snapshot.sh <out.json> # writes to a custom path (used by CI)
#
# Requires: cargo with the wasm32v1-none target, Node.js, and stellar-cli 28+
#   rustup target add wasm32v1-none
#   cargo install --locked stellar-cli
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CRATE_DIR="$REPO_ROOT/contracts/amana_escrow"
CRATE_NAME="amana_escrow"
OUT="${1:-$REPO_ROOT/contracts/snapshots/$CRATE_NAME.abi.json}"

for bin in cargo node stellar; do
  command -v "$bin" >/dev/null 2>&1 || { echo "error: '$bin' is required but not installed" >&2; exit 1; }
done

echo "Building $CRATE_NAME WASM..."
(cd "$CRATE_DIR" && stellar contract build --locked --profile release --features wasm)

TARGET_DIR="$(cd "$CRATE_DIR" && cargo metadata --format-version 1 --no-deps | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).target_directory')"
WASM="$TARGET_DIR/wasm32v1-none/release/$CRATE_NAME.wasm"
[ -f "$WASM" ] || { echo "error: WASM not found at $WASM" >&2; exit 1; }

mkdir -p "$(dirname "$OUT")"

# Sort keys so the snapshot is stable and diffs stay readable.
stellar contract info interface --wasm "$WASM" --output json \
  | node -e '
    let input = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { input += chunk; });
    process.stdin.on("end", () => {
      const sortKeys = (value) => {
        if (Array.isArray(value)) return value.map(sortKeys);
        if (value && typeof value === "object") {
          return Object.fromEntries(
            Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]),
          );
        }
        return value;
      };
      process.stdout.write(`${JSON.stringify(sortKeys(JSON.parse(input)), null, 2)}\n`);
    });
  ' > "$OUT"

echo "ABI written to $OUT"
