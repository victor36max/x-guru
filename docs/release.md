# Releasing X-Guru

X-Guru uses a Continuous Delivery GitHub Actions workflow ([`.github/workflows/release.yml`](../.github/workflows/release.yml)) powered by `oven-sh/setup-bun@v2` to verify, build, checksum, and publish all production artifacts whenever a GitHub Release is published.

---

## Published Release Artifacts

Every release produces 6 versioned artifacts plus a unified GNU `sha256sum`-compatible `SHA256SUMS.txt`:

| Artifact | Target / Contents |
|---|---|
| `X-Guru-<version>-arm64.dmg` | Electron 45 macOS (`arm64`) installer bundling `apps/web`, `apps/server`, Drizzle migrations, and unpacked `better-sqlite3@^13.2.0` N-API prebuilds |
| `X-Guru-<version>-arm64.zip` | Electron 45 macOS (`arm64`) portable archive (`X-Guru.app`) |
| `x-guru-web-server-<version>.tar.gz` | Production `apps/web` static build + `apps/server` Hono API + `@x-guru/core` (with migrations) + `start.mjs` launcher |
| `x-guru-cli-<version>.tar.gz` | Production `xguru` CLI (`apps/cli` + `@x-guru/core` + `@x-guru/charts` + `bin/xguru.mjs`) |
| `x-guru-mcp-<version>.tar.gz` | Production `xguru-mcp` MCP server (`apps/mcp` + `@x-guru/core` + `@x-guru/charts` + `bin/xguru-mcp.mjs`, stdio & Streamable HTTP) |
| `x-guru-skills-<version>.tar.gz` | All 10 shippable single-purpose Robot `SKILL.md` playbooks (`skills/`) + `manifest.json` |
| `SHA256SUMS.txt` | Sorted SHA-256 digests covering every `.dmg`, `.zip`, and `.tar.gz` artifact |

### Verifying Downloaded Artifacts

```bash
# Linux
sha256sum -c SHA256SUMS.txt

# macOS
shasum -a 256 -c SHA256SUMS.txt
```

---

## How to Cut a Release

1. **Bump versions & ensure `main` is green:**
   - Ensure the latest `main` commit passes all 6 CI gates in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
   - Update `version` in `package.json`, workspace `package.json` manifests, and `APP_VERSION` in `packages/core/src/index.ts` to match your target semver (e.g. `0.1.0`), then merge to `main`.
2. **Create and publish a GitHub Release:**
   - Tag format must be valid semver with an optional leading `v` (e.g. `v0.1.0` or `v0.1.0-rc.1`).
   - Using GitHub CLI:
     ```bash
     gh release create v0.1.0 --title "X-Guru v0.1.0" --generate-notes
     ```
   - Or publish a release from the GitHub **Releases -> Draft a new release** UI.
3. **Monitor the `Release CD` workflow:**
   - `quality-gates` (`ubuntu-latest`) runs the full 6-gate harness (`format:check`, strict type-aware `lint`, `typecheck`, `test:coverage > 80%`, `build`, Playwright E2E) first. No broken build can publish assets.
   - `package-bundles` (`ubuntu-latest`) builds the 4 production tarballs, generates `SHA256SUMS.txt`, extracts every tarball into a clean temp directory, installs production deps, and smoke-tests Web+Server, CLI, MCP, and Skills.
   - `package-macos` (`macos-latest`, `arm64`) runs the native Electron 45 smoke test, packages `.dmg` + `.zip` + `SHA256SUMS.txt`, verifies unpacked `better-sqlite3` `.node` prebuilds, and smoke-tests the packaged `X-Guru.app` binary.
   - `publish-release` (`ubuntu-latest`, minimal `contents: write` permission) verifies per-job checksums, builds the unified `SHA256SUMS.txt`, and attaches all assets directly to the GitHub Release via `gh release upload --clobber`.

---

## Manual Dry-Run Testing (`workflow_dispatch`)

After merging changes to `main`, you can test the entire release pipeline without creating or mutating a GitHub Release:

```bash
gh workflow run release.yml -f dry_run=true
# Optional semver override:
gh workflow run release.yml -f dry_run=true -f version=0.1.0-rc.1
```

In dry-run mode (`dry_run: true`, the default):
- All 6 quality gates, bundle builds/smoke checks, and macOS `.dmg`/`.zip` builds execute end-to-end.
- Instead of calling `gh release upload`, the combined `release-assets/*` bundle (including `SHA256SUMS.txt`) is uploaded as a GitHub Actions workflow artifact named `x-guru-release-dry-run-<version>` (retained for 14 days).

---

## Optional Apple Code-Signing & Notarization Secrets

The macOS build works out of the box with **zero secrets configured** by gracefully falling back to unsigned `.dmg`/`.zip` builds (`CSC_IDENTITY_AUTO_DISCOVERY=false`, `mac.identity=null`, `mac.notarize=false`).

To produce Gatekeeper-trusted signed and notarized macOS builds, add the following repository **Actions Secrets** under **Settings -> Secrets and variables -> Actions**:

| Secret | Required For | Description |
|---|---|---|
| `CSC_LINK` | Code signing | Base64-encoded Developer ID Application `.p12` certificate (or `https://` URL accepted by `electron-builder`) |
| `CSC_KEY_PASSWORD` | Code signing | Password protecting the `.p12` certificate |
| `APPLE_ID` | Notarization | Apple ID email enrolled in the Apple Developer Program |
| `APPLE_APP_SPECIFIC_PASSWORD` | Notarization | App-specific password generated at [appleid.apple.com](https://appleid.apple.com) |
| `APPLE_TEAM_ID` | Notarization | 10-character Apple Developer Team ID |

### Signing Mode Matrix

- **No `CSC_LINK` or `CSC_KEY_PASSWORD`:** Builds unsigned macOS artifacts gracefully (users opening unsigned builds locally can bypass Gatekeeper via **Right-click -> Open** or `xattr -dr com.apple.quarantine /Applications/X-Guru.app`).
- **`CSC_LINK` + `CSC_KEY_PASSWORD` only:** Signs `X-Guru.app` with Hardened Runtime (`hardenedRuntime: true`) and skips notarization cleanly.
- **All 5 secrets set:** Signs `X-Guru.app` with Hardened Runtime and submits to Apple's `notarytool` via `@electron/notarize` before creating the `.dmg` and `.zip`.

---

## Local Packaging & Verification

You can run the exact same packaging and verification scripts locally from the repository root:

```bash
bun install --frozen-lockfile
bun run build

# Package and smoke-verify Web+Server, CLI, MCP, and Skills tarballs -> out/release/bundles/
bun run release:bundles -- --version 0.0.1
bun run release:verify

# Package macOS Electron 45 .dmg, .zip, and SHA256SUMS.txt (macOS arm64) -> apps/desktop/out/release/
bun run release:desktop -- --version 0.0.1
```

### Running Extracted Production Tarballs

- **Web + Server (`x-guru-web-server-<version>.tar.gz`):**
  ```bash
  tar -xzf x-guru-web-server-0.0.1.tar.gz && cd x-guru-web-server-0.0.1
  bun install --production   # or: npm install --omit=dev
  bun run start              # serves UI + API at http://127.0.0.1:3001
  ```
- **CLI (`x-guru-cli-<version>.tar.gz`):**
  ```bash
  tar -xzf x-guru-cli-0.0.1.tar.gz && cd x-guru-cli-0.0.1
  bun install --production
  ./bin/xguru.mjs --help
  ./bin/xguru.mjs --json status
  ```
- **MCP Server (`x-guru-mcp-<version>.tar.gz`):**
  ```bash
  tar -xzf x-guru-mcp-0.0.1.tar.gz && cd x-guru-mcp-0.0.1
  bun install --production
  ./bin/xguru-mcp.mjs                    # stdio transport
  ./bin/xguru-mcp.mjs --http --port 3031 # Streamable HTTP transport
  ```
- **10-Robot Skills (`x-guru-skills-<version>.tar.gz`):**
  ```bash
  tar -xzf x-guru-skills-0.0.1.tar.gz
  # Copy x-guru-skills-0.0.1/xguru-* into your agent host's skills directory
  ```
