# AGENTS.md

## Key References

- `docs/architecture.md` — **Read this every session.** Technology choices, responsibilities and dependency direction, invariants, persistence and migration, and the ADR log (append-only).
- `docs/tests.md` — **Read this every session.** Test scope, test levels and tools, test environments and external boundaries, quality gates and CI design, exit criteria, and key risks and verification limits.
- `docs/requirements.md` / `docs/specification.md` — Why the product exists and what it must do. Read when a change touches scope, business rules, screens, state transitions, the data model, or input/output formats.
- There is no detailed-design document. When you need the current module/class structure or call flow, read the code and explain it from there; do not add such snapshots to the docs.
- `src/README.md` — Developer-facing build and test instructions.

When a design document and the code disagree, **the document is authoritative** — treat the mismatch as a code defect (users verify behavior against the docs, not the code).

## What This Project Is (and Is Not)

**Non-negotiables. Do not propose or implement anything that breaks these:**

- IFPUG standard difficulty rules and weight tables are **read-only**. Do not re-add UI for editing them — that UI existed once and was deliberately reverted in Issue #1 (see ADR-007).
- VAF (Value Adjustment Factor) is **intentionally excluded**. The tool counts UFP only. Do not add VAF calculation without an explicit user request (see ADR-002).
- All business data stays **local** (SQLite). No cloud sync. The update feed is the only outbound network call, and it never carries user data (see ADR-006).
- `analyze_function_point` in `src/crates/fp-studio-core/src/domain/fp.rs` is the **source of truth** for saved difficulty/FP. The form preview (`src/src/domain/fp.ts`) and the Excel export's formulas are deliberate duplicates — change all three together (see ADR-005, ADR-014).

## Commands

Run these Make targets from the repository root.

```bash
make setup    # Install Node dependencies from the lockfile
make install  # Install pinned Rust quality tools (cargo-mutants, cargo-audit) if missing
make dev      # Start the development app
make build    # Type-check and build the installers (bundles the CLI)
make check    # Check formatting, lint, types, and Rust docs without editing source files
make test     # Run unit and integration tests
make test-e2e # Run Playwright against the Angular dev server with a mocked Tauri IPC
```

Run individual pnpm and cargo commands from `src/` (the Cargo workspace root). See `src/package.json` for available scripts.

`make test-mutation` needs `cargo-mutants` and `make security` needs `cargo-audit`; run `make install` to install the pinned versions via `cargo install --locked` (matching `.github/workflows/test.yml`).

### Local Quality Gate

After every implementation, run `make quality` from the repository root. The `Makefile` defines the order and stops at the first failed command. Keep formatting-only changes separate from functional changes. See `docs/tests.md` (品質ゲートと基準) for pass criteria.

If earlier results are still valid, resume at the failed stage with `make quality FROM=<stage>`, for example `make quality FROM=test-e2e`. Rerun `make quality` from the beginning after editing source files.

Thresholds live only in `vitest.config.ts` and `stryker.config.json` (Rust mutation scope: `src/.cargo/mutants.toml`) — do not lower them to pass. When coverage or mutation score falls short, find the uncovered branches / surviving mutants in the reports (`coverage/`, `reports/mutation/`) and add boundary-value or branch tests.

### GitHub Actions

CI design is documented in `docs/tests.md` under 「CI での実行」.

- Run `pnpm format:check` from `src/` to check both `src/` and `.github/` with Oxfmt. Run `pnpm format` to fix both.
- `gh workflow run` only works once the workflow exists on the default branch.
- Coverage, mutation reports and E2E traces are in each run's Artifacts (kept 7 days).

## Releasing

Releases are run by `.github/workflows/release.yml` on a `release-*` tag push. Rationale and the unsigned-build trade-offs are in ADR-009 and ADR-015.

**One-time setup before the first Tauri release** (the workflow refuses to run without it): generate an updater key pair with `pnpm tauri signer generate -w <path outside the repository>`, put the public key in `plugins.updater.pubkey` of `src/src-tauri/tauri.conf.json`, and store the private key and its password in the `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` repository secrets. Never commit the private key. Losing it means installed apps can no longer be updated.

1. Bump `version` in `src/package.json` and `workspace.package.version` in `src/Cargo.toml` (then `cargo check` to refresh `Cargo.lock`), and get it merged to `main` (normal commit/PR rules apply). `tauri.conf.json` reads the version from `package.json`.
2. Push the tag `release-<version>` (e.g. `release-0.5.0`) from that commit. The workflow fails if the tag and `package.json` disagree. Keep the `release-` prefix: the release page URL opened on macOS depends on it.
   Alternatively run the workflow manually (Actions tab or `gh workflow run release.yml --ref main`): it tags `main`'s HEAD itself and refuses to run on other branches or if the tag already exists. Do not use the GitHub "Draft a new release" form — it only creates the tag on publish, which would ship an empty release.
3. The workflow runs the full Tests workflow, builds each OS, then uploads everything into a single **draft** release.
4. Before asking the user to publish, confirm the draft contains `latest.json`, each installer and its `.sig`, and that every `url` in `latest.json` matches an uploaded asset name. `gh release view <tag>` and `gh release download <tag> -p latest.json -O -` work on drafts.
5. **Promoting the draft to a published release ships an update to every user — get explicit user approval first.**

- Never build and upload release assets by hand: `latest.json` would be missing or stale and auto-update breaks silently.
- Builds are intentionally not OS-code-signed (cost). Do not add code signing or notarization unless the user asks. The updater's own signature is separate and required. macOS does not auto-install; it links to the release page.
- Users of the Electron version (0.4.x and earlier) cannot auto-update to the Tauri version; say so in the first Tauri release notes.
- To check packaging locally: `make build`, then `node e2e/package/check-unix-packages.cjs` from `src/`.

## Development Rules

- **Commit/push requires explicit user permission.**
- Follow the TDD cycle enforced by the `test-as-tdd` skill. Conventions for layering, naming, error handling, and test naming are in `docs/architecture.md` (共通規約).
- Keep the docs in sync when behavior changes: `docs/specification.md` for business rules, screens, states, data, input/output, or messages; `docs/architecture.md` for responsibilities, constraints, persistence, or a new architecture decision (append a new ADR for architecture decisions only — never edit an existing one, and do not add ADRs for test-plan or process changes); `docs/tests.md` for test scope, environments, quality gates, CI, exit criteria, or key risks.

## Gotchas

Things that have actually cost time. Not derivable from the code.

- `pnpm install`/`pnpm update` can fail with `ERR_PNPM_PUBLIC_HOIST_PATTERN_DIFF` (stale `node_modules` vs. `.npmrc`'s `shamefully-hoist=true`) or hang waiting on a TTY prompt to remove `node_modules`. Run `CI=true pnpm install` to resolve non-interactively.
- `tauri::generate_context!` needs `src/dist`, so build the frontend before any cargo command that compiles `src-tauri` (the Make targets do this).
- `externalBin` is only in `src-tauri/tauri.bundle.conf.json`, and `createUpdaterArtifacts` only in `tauri.release.conf.json`. Moving them into `tauri.conf.json` makes `cargo check` fail without a built CLI, and local builds fail without the signing key.
- `DifficultyRule.det` buckets with strict `<`, `reference` with `<=`. They look symmetric and are not. The Excel formula must mirror this exactly — the exact-string assertions in `src/crates/fp-studio-core/src/export/project_excel.rs` guard it; keep them when touching either side.
- Unit tests run on Windows in CI. Build expected file paths with `PathBuf::join` / `path.join()`, never a hardcoded `/`-separated literal (see `app_paths.rs`).
- Keep `noEmit: false` in `src/tsconfig.spec.json`; otherwise the Angular compiler emits nothing and component tests fail with `Failed to resolve import "@oxc-project/runtime/..."`.
- `data-testid` on `fui-input` / `fui-select` / `fui-textarea` lands on the host element; tests must target the inner `input, textarea, select`.
- In tests that start `AppStateService`, reset `TestBed` and wait one tick before `clearMocks()`, or `unlisten` throws.
- `fui-field` is itself a grid: inside a grid layout give it `grid-template-columns: minmax(0, 1fr)`, or inputs overflow their column (jsdom tests cannot catch this).
