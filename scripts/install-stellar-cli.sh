#!/usr/bin/env bash
# Official pinned release, avoiding a repeated full Rust CLI build in every job.
set -euo pipefail
version=28.1.0
archive="stellar-cli-$version-x86_64-unknown-linux-gnu.tar.gz"
sha256=c1680deee94301d33ada7a17f98411e642a4248c727afbd2e43050d345746462
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
curl --fail --location --retry 3 \
  "https://github.com/stellar/stellar-cli/releases/download/v$version/$archive" \
  --output "$tmp_dir/$archive"
printf '%s  %s\n' "$sha256" "$tmp_dir/$archive" | sha256sum --check -
tar -xzf "$tmp_dir/$archive" -C "$tmp_dir"
mkdir -p "$HOME/.local/bin"
install -m 755 "$tmp_dir/stellar" "$HOME/.local/bin/stellar"
if [[ -n "${GITHUB_PATH:-}" ]]; then
  echo "$HOME/.local/bin" >> "$GITHUB_PATH"
fi
"$HOME/.local/bin/stellar" --version
