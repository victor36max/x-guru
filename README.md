# X-Guru

Local-first, agent-native X writing and audience-growth operating system.

- **Local-first SQLite WAL:** All creator data lives locally at `~/.x-guru/xguru.db` (overridable via `XGURU_DATA_DIR`), keeping personal content and credentials out of git.
- **Credit-safe Read-Only X API:** X API defaults to `ON` (`xApiEnabled: true`) for live sync and read-only agent tools with zero background polling, SQLite response caching, and daily credit budget guardrails; deterministic linters and charts continue working offline.
- **Human authorship (strict HITL):** AI runs as 10 single-purpose research/interview/critique Robots inside the embedded Pi Agent Server (`apps/server`, 34 typed `xguru_*` tools), `xguru` CLI, and `SKILL.md`—zero auto-posting, zero auto-replying, zero auto-DMs.

---

## Monorepo Layout (Bun Workspaces + Turborepo)

| Path | Package | Description |
|---|---|---|
| `packages/core` | `@x-guru/core` | Drizzle ORM + SQLite WAL (`better-sqlite3@^13.2.0`), domain rules, credit-safe X API client, OSS-clean Playbook Chapter catalog + local overlay |
| `packages/charts` | `@x-guru/charts` | Deterministic `2,000×2,000px` SVG + `@resvg/resvg-js` PNG visual shape engine |
| `apps/server` | `@x-guru/server` | Hono `^4` API server + typed RPC + SSE stream + embedded Pi Provider/OAuth & Agent runtime (`@earendil-works/pi-ai`, `@earendil-works/pi-agent-core`, 34 typed `xguru_*` tools) |
| `apps/web` | `@x-guru/web` | Vite + React 19 + TanStack Router + TanStack Query + `@ui-sdk/react` + Tailwind CSS v4 |
| `apps/desktop` | `@x-guru/desktop` | Thin Electron 45 macOS wrapper (menu-bar Audition HUD, 80/day reply cap, native notifications, global quick-capture hotkey) |
| `apps/cli` | `@x-guru/cli` | `xguru` terminal CLI (including `xguru playbook status|import`) |
| `skills/` | — | 10 shippable Robot `SKILL.md` playbooks ([`skills/README.md`](./skills/README.md)) |

---

## Quick Start

Requires [Bun](https://bun.sh/) `1.4.5` and Node.js `22+`.

```bash
bun install --frozen-lockfile
bun run build

# Run API server + web app locally
bun run dev
```

---

## Quality Gates (6-Gate Verification)

Every PR must pass all 6 local and CI gates:

```bash
bun install --frozen-lockfile
bun run format:check    # Gate 1: oxfmt formatting check
bun run lint            # Gate 2: strict type-aware oxlint --type-aware --deny-warnings
bun run typecheck       # Gate 3: Turborepo package typecheck + root tsc --noEmit
bun run test:coverage   # Gate 4: per-package Vitest + v8 coverage (>80% lines/stmts/funcs/branches)
bun run build           # Gate 5: full Turborepo workspace build
bun run test:e2e        # Gate 6: ephemeral-port Playwright E2E
```

---

## Releases & Packaging

See [Release & Packaging Guide (`docs/release.md`)](./docs/release.md) for:

- Automated GitHub Release CD (`.github/workflows/release.yml`) for macOS Electron `.dmg`/`.zip` and Web/Server, CLI, and Skills tarballs with `SHA256SUMS.txt`
- Manual `workflow_dispatch` dry-run testing
- Optional Apple Developer code-signing & notarization secrets (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) and unsigned fallback behavior
- Local packaging (`bun run release:bundles`, `bun run release:verify`, `bun run release:desktop`)
