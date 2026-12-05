# Advisory applicability review — 2026-12-03

Tracking and review: [PR #2](https://github.com/David-Isaac-design/AgriSure/pull/2).
The exceptions below expire on 2027-01-02. They are scope assessments, not
claims that the upstream package versions have been patched.

## Contract host dependencies

`cargo tree --locked -i crypto-bigint` resolves 0.5.5 through elliptic-curve,
k256/p256 and soroban-env-host 28.0.2. `curve25519-dalek` 4.1.3 resolves through
ed25519-dalek and the same host SDK. Neither appears in
`cargo tree --locked --target wasm32v1-none --edges normal`. This repository
deploys the WASM contract; the native host build runs tests with fixture keys.
It is not a production signing service or a Stellar validator distribution.

[RUSTSEC-2026-0387](https://rustsec.org/advisories/RUSTSEC-2026-0387.html)
concerns timing leakage from operations on secret integers. The affected native
test tooling handles public fixture material; no production private keys are
used in these tests. A compatible Soroban update remains preferable to a major
transitive override that breaks the SDK's crypto types.

[RUSTSEC-2026-0620](https://rustsec.org/advisories/RUSTSEC-2026-0620.html)
affects the AVX-512 backend. For locked version 4.1.3 that backend requires
nightly Rust. CI runs stable Rust. `scripts/check-contract-audit-scope.sh`
enforces stable Rust and absence of both packages from the deployed dependency
graph. Revisit these assessments before using native builds with real secrets,
changing the target/compiler, or upgrading the affected crates.

## PostgreSQL image privilege helper

Trivy reports CVE-2025-68121 against Go 1.24.6 metadata in
`usr/local/bin/gosu` in `postgres:17-alpine`. This advisory concerns TLS session
resumption. Gosu changes UID/GID then executes a local program; its
[main](https://github.com/tianon/gosu/blob/master/main.go),
[user setup](https://github.com/tianon/gosu/blob/master/setup-user.go), and
[dependencies](https://github.com/tianon/gosu/blob/master/go.mod) do not use TLS.
The exception is restricted to that CVE and binary path in the PostgreSQL scan.
Other images and all other findings remain blocking. Remove the exception when
the upstream image rebuilds the helper with a patched Go toolchain.
