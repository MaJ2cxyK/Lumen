# Handover

Lumen is paused as of **2026-12-03**. This page is the restart point for the next maintainer.

## State at pause

- Branch `main`; the latest GitHub Actions run on `main` passes `hygiene`, `frontend`, and `backend`.
- Version `0.1.3`, SQLite schema `v8`.
- Latest release: [v0.1.3](https://github.com/MaJ2cxyK/Lumen/releases/tag/v0.1.3) with the Windows installer, `.exe.sig`, and `latest.json`.
- `main` is ahead of the release with internal refactors; see the `Unreleased` section in [CHANGELOG.md](CHANGELOG.md).
- The local checkout can be deleted. Everything needed to build is in Git except the ignored files listed below.

## Resume

1. Install Windows 10/11 x64, Node.js 22+, Rust stable with MSVC Build Tools, the WebView2 Runtime, and Git.
2. Run `npm ci`.
3. Run `npm run typecheck`, `npm test`, and `npm run contract:check`.
4. Run `cargo test --manifest-path src-tauri/Cargo.toml --all-targets`.
5. Run `npm run tauri dev`.
6. Read "Known limitations" in [README.md](README.md) and [AGENTS.md](AGENTS.md) before changing code.

## Before deleting the local checkout

These paths are git-ignored and are **not** in GitHub. Copy them to private, encrypted storage before deleting the project folder:

- `.keys/` — Tauri updater private key, public key, and password. If the GitHub Actions secrets are ever lost, releases can no longer be signed.
- `.certs/` — local test PFX and password, plus the internal audit copy. Do not publish.
- `.trae/documents/` — original design notes and the reference-project analysis. Do not publish.
- `.browser/` — saved browser sessions only; discard if not needed.

The repository already stores the release secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and `TAURI_SIGNING_PUBLIC_KEY`, plus the variable `SKIP_CODE_SIGN=true`. They survive local deletion, but keep an offline backup of the updater private key anyway.

Never commit or upload these paths. `npm run guard:public` must pass before every push.

Runtime data lives outside the repository in `%APPDATA%\Lumen`. Uninstall the application and delete that directory separately if a clean machine is required.

## Release procedure

1. Update the version in `package.json` and `src-tauri/tauri.conf.json`.
2. Add the matching section to `CHANGELOG.md`.
3. Commit and push `main`.
4. Push a tag `vX.Y.Z`.
5. `.github/workflows/release.yml` builds the NSIS installer and updater artifacts, then publishes the GitHub Release.
6. Confirm the release contains `Lumen_X.Y.Z_x64-setup.exe`, its `.exe.sig`, and `latest.json`, and that the signature in `latest.json` matches the `.sig` file.

The current policy is an unsigned Authenticode installer (`SKIP_CODE_SIGN=true`) with signed Tauri updates. SmartScreen warnings are expected until code signing is available.

## Next work

- Complete a `0.1.2 → 0.1.3` auto-update check; `0.1.0 → 0.1.1 → 0.1.2` is already verified.
- Reapply to SignPath Foundation after the repository reaches 50 stars or 500 installer downloads and has at least one external mention.
- Broaden frontend component and desktop end-to-end coverage.
- Cross-platform support is untested.
