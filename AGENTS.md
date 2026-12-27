# AGENTS.md — X-Guru Engineering Guide

Read `PRODUCT.md`, `DESIGN_BRIEF.md`, and `DESIGN.md` before changing product behavior, schema, or UI.

---

## 1. Visual Craft & `/impeccable` Workflow

- **Source of design truth:** Follow `PRODUCT.md`, `DESIGN_BRIEF.md`, and `DESIGN.md` (Midnight Transit Operate-mode visual direction locked in `DESIGN.md` and `.impeccable/design.json`).
- **Operate-mode interaction states:** Every interactive control must ship complete states (`default`, `hover`, `focus`, `active`, `disabled`, `loading`, `error`), skeleton loaders, and instructive empty states tied to the user's current stage/quest day.
- **Visual verification before UI PR handoff:** Verify all UI changes with `impeccable shot` at both **desktop (`1440×900`)** and **mobile (`390×844`)** viewports and check zero console/page errors, layout stability, and WCAG AA contrast.

---

## 2. UI Components (`@ui-sdk/react`)

This project uses React 19 and `ui-sdk` (`@ui-sdk/react@0.1.0-beta.26` and `@ui-sdk/core@0.1.0-beta.26`, exact pinned beta in `apps/web`).

- Load and follow the installed `ui-sdk` skill (`.agents/skills/ui-sdk/SKILL.md`, installed via `npx skills@latest add vercel-labs/ui --skill ui-sdk`).
- Read `node_modules/@ui-sdk/react/docs/llms.txt` (`apps/web/node_modules/@ui-sdk/react/docs/llms.txt` in this Bun workspace) first to see what components and APIs are available.
- For any custom component or behavior, read the relevant sections of `node_modules/@ui-sdk/react/docs/core.md` and `node_modules/@ui-sdk/react/docs/rendering.md` (`apps/web/node_modules/@ui-sdk/react/docs/core.md` and `apps/web/node_modules/@ui-sdk/react/docs/rendering.md`) in the same package.
- Import every component from its subpath entry (for example `@ui-sdk/react/dialog`), never from `@ui-sdk/react` root or `@ui-sdk/core/internal/*`.
- Keep `@import "@ui-sdk/core/layer.css";` above `@import "tailwindcss";` in `apps/web/src/index.css`.

---

## 3. Monorepo Layout (Bun Workspaces + Turborepo)

- `packages/core` (`@x-guru/core`): Drizzle + SQLite WAL (`better-sqlite3@^13.2.0` N-API prebuilds — never downgrade to v12), domain rules, credit-safe X API client, OSS-clean Playbook Chapter catalog + local overlay (`packages/core/src/playbook/`), deterministic offline writing/mining helpers.
- `packages/charts` (`@x-guru/charts`): `2,000×2,000px` SVG + `@resvg/resvg-js` PNG visual shape engine.
- `apps/server` (`@x-guru/server`): Hono `^4` API server + typed RPC + SSE stream + embedded Pi Provider/OAuth & Agent runtime (`@earendil-works/pi-ai@1.12.0`, `@earendil-works/pi-agent-core@1.12.0`, `@earendil-works/pi-schema@1.12.0`, `proper-lockfile`, `<XGURU_DATA_DIR>/{auth,models,ai-settings}.json`, `<XGURU_DATA_DIR>/agent-sessions/`, 34 typed `xguru_*` tools: 27 domain + 4 live read-only X API + 3 Playbook Chapter tools) (`GET /health` returns `200 OK`).
- `apps/web` (`@x-guru/web`): Vite + React 19 + TanStack Router + TanStack Query + `@ui-sdk/react` + Tailwind CSS v4.
- `apps/desktop` (`@x-guru/desktop`): Thin Electron 45 macOS wrapper (menu-bar HUD, notifications, global quick-capture hotkey).
- `apps/cli` (`@x-guru/cli`): `xguru` CLI (including `xguru playbook status|import`).
- `skills/`: Shippable 10-Robot `SKILL.md` playbooks loaded directly into the embedded Pi agent.

---

## 4. Non-Negotiable Product & Runtime Invariants

- **Local-first SQLite WAL:** Default database path is `~/.x-guru/xguru.db`, overridable via `XGURU_DATA_DIR`.
- **Parallel-worktree-safe testing:** All unit, integration, and Playwright E2E tests MUST use a temporary `XGURU_DATA_DIR` and ephemeral or env-overridable ports (`PORT`, `XGURU_SERVER_PORT`, `WEB_PORT`) — never hardcoded `3000`/`5173` or `~/.x-guru/`.
- **Mandatory credit-safe X API (read-only default):** X API defaults to `ON` (`xApiEnabled: true`) for live sync & agent read-only X tools, with zero background polling, SQLite response caching, daily credit budget guardrails, and clear `x_api_credentials_missing` setup guidance when unconfigured (while deterministic linters/charts still work offline).
- **Embedded Pi Provider/OAuth & "Ask Agent" (strict HITL):** AI runs via `@earendil-works/pi-ai` server-side OAuth subscriptions, API keys, and custom `models.json` endpoints (tokens never enter the browser) with stage-focused progressive onboarding (`stage_0_foundation` -> `stage_1_signal` -> `stage_2_winners` -> `stage_3_scale`). Zero AI-written auto-posts, zero auto-replies, zero auto-DMs.
- **No Drafts graveyard:** Unfinished scratchpads expire/prompt Ship-or-Trash after 24 hours.
- **OSS hygiene:** Never commit personal creator data, local databases, or credentials to git.

---

## 5. Mandatory 6-Gate Pre-PR Verification

Every PR MUST pass all 6 quality gates locally from the repository root before handoff to `Review`, and must be green in GitHub Actions CI (`.github/workflows/ci.yml`):

```bash
bun install --frozen-lockfile
bun run format:check    # Gate 1: oxfmt formatting check (run `bun run format` to fix)
bun run lint            # Gate 2: strict type-aware oxlint --type-aware --deny-warnings (zero warnings)
bun run typecheck       # Gate 3: Turborepo package typecheck + root config/E2E tsc --noEmit
bun run test:coverage   # Gate 4: per-package Vitest + @vitest/coverage-v8 (> 80% lines/stmts/funcs/branches)
bun run build           # Gate 5: full Turborepo workspace build
bun run test:e2e        # Gate 6: ephemeral-port Playwright E2E against apps/web + apps/server
```

### Coverage & Lint Rules

- **Strict `> 80%` per-package coverage:** `vitest.shared.mjs` enforces `80.01%` minimum across `lines`, `statements`, `functions`, and `branches` independently in every workspace package. Only generated `apps/web/src/routeTree.gen.ts`, Drizzle SQL migrations (`src/db/migrations/**`, `**/*.sql`), type declarations, test files, and build/test config files are excluded.
- **Zero-warning strict type-aware linting:** `.oxlintrc.json` enables `oxc`, `typescript`, `react`, `react-perf`, `jsx-a11y`, `import`, `unicorn`, `promise`, and `vitest` plugins across `correctness`, `suspicious`, `pedantic`, and `perf`, plus strict type-aware rules (`no-floating-promises`, `no-misused-promises`, `no-unsafe-*`, `strict-boolean-expressions`, `switch-exhaustiveness-check`, `await-thenable`, `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`). Any intentionally disabled rule must be documented inline with rationale.
- **CI vs. macOS Electron scope:** Linux CI (`ubuntu-latest`) runs all 6 gates across web, server, core, charts, and CLI packages; native macOS Electron verification runs locally on macOS and on `macos-latest` release CD.

---

## 6. PR, Worktree & Merge Governance

- **Branch naming:** Create one branch per task named `eng-<N>/<slug>` (for example `eng-8/quality-ci-governance`).
- **Rework continuity:** When a task returns from `Review` to `Ready` for changes, resume and push fixes to the **existing PR branch** recorded in the task checkpoint — **never open a duplicate PR**.
- **Rebase before review:** Before handing off to `Review` (and whenever touching shared navigation shells or generated files such as `apps/web/src/routeTree.gen.ts`), rebase onto the latest `origin/main` and re-run all 6 gates so PRs stay conflict-free.
- **Autonomous `reviewer` squash-merge authority:** Once the `reviewer` role verifies spec alignment, standards compliance, and green CI via `gh pr checks --watch`, the reviewer autonomously merges the PR with:
  ```bash
  gh pr merge --squash --delete-branch
  ```
  and moves the Supersonic task to `Done` with the merge commit SHA recorded in the handoff checkpoint.
- **Clean process teardown:** Stop all background dev servers, watchers, preview servers, or tunnels before handing off or exiting a worktree session.
