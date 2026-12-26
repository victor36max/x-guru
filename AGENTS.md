# AGENTS.md — X-Guru Engineering Guide

Read `PRODUCT.md` and `DESIGN_BRIEF.md` before changing product behavior, schema, or UI.

## UI Components (`@ui-sdk/react`)

This project uses React 19 and `ui-sdk` (`@ui-sdk/react@0.1.0-beta.26` and `@ui-sdk/core@0.1.0-beta.26`, exact pinned beta in `apps/web`).

- Load and follow the installed `ui-sdk` skill (`.agents/skills/ui-sdk/SKILL.md`, installed via `npx skills@latest add vercel-labs/ui --skill ui-sdk`).
- Read `node_modules/@ui-sdk/react/docs/llms.txt` (`apps/web/node_modules/@ui-sdk/react/docs/llms.txt` in this Bun workspace) first to see what components and APIs are available.
- For a custom component or behavior, read the relevant sections of `node_modules/@ui-sdk/react/docs/core.md` and `node_modules/@ui-sdk/react/docs/rendering.md` (`apps/web/node_modules/@ui-sdk/react/docs/core.md` and `apps/web/node_modules/@ui-sdk/react/docs/rendering.md`) in the same package.
- Import every component from its subpath entry (for example `@ui-sdk/react/dialog`), never from `@ui-sdk/react` root or `@ui-sdk/core/internal/*`.
- Keep `@import "@ui-sdk/core/layer.css";` above `@import "tailwindcss";` in `apps/web/src/index.css`.

## Monorepo Layout (Bun Workspaces + Turborepo)

- `packages/core` (`@x-guru/core`): Drizzle + SQLite WAL (`better-sqlite3@^13.2.0` N-API prebuilds — never downgrade to v12), domain rules, credit-safe X API client, optional BYOK helpers.
- `packages/charts` (`@x-guru/charts`): `2,000×2,000px` SVG + `@resvg/resvg-js` PNG visual shape engine.
- `apps/server` (`@x-guru/server`): Hono `^4` API server + typed RPC + SSE stream (`GET /health` returns `200 OK`).
- `apps/web` (`@x-guru/web`): Vite + React 19 + TanStack Router + TanStack Query + `@ui-sdk/react` + Tailwind CSS v4.
- `apps/desktop` (`@x-guru/desktop`): Thin Electron 45 macOS wrapper (menu-bar HUD, notifications, global quick-capture hotkey).
- `apps/cli` (`@x-guru/cli`): `xguru` CLI.
- `apps/mcp` (`@x-guru/mcp`): `xguru-mcp` MCP server.
- `skills/`: Shippable 10-Robot `SKILL.md` playbooks.

## Non-Negotiable Product & Runtime Invariants

- **Local-first SQLite WAL:** Default database path is `~/.x-guru/xguru.db`, overridable via `XGURU_DATA_DIR`. Tests must always use a temporary `XGURU_DATA_DIR` and ephemeral/env-overridable ports (`PORT`, `XGURU_SERVER_PORT`, `WEB_PORT`).
- **Credit-safe X API Master Toggle:** X API defaults to `OFF` with zero background polling; every feature must work 100% offline.
- **Human authorship (strict HITL):** Zero AI-written auto-posts, zero auto-replies, zero auto-DMs.
- **No Drafts graveyard:** Unfinished scratchpads expire/prompt Ship-or-Trash after 24 hours.
- **OSS hygiene:** Never commit personal creator data, local databases, or credentials to git.

## Verification Commands

Run from the repository root:

```bash
bun install
bun run typecheck
bun run build
```

(Full 6-gate governance — `oxfmt`, type-aware `oxlint --deny-warnings`, per-package Vitest `>80%` coverage, Playwright E2E, CI, and `/impeccable` verification — is added in `ENG-8`.)
