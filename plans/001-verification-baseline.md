# Plan 001: Establish a working verification baseline (root typecheck + publishoor tests run)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 549b15f..HEAD -- package.json tsconfig.json src/pages src/layouts publishoor/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none — this plan unblocks plans 002–005
- **Category**: tests / dx
- **Planned at**: commit `549b15f`, 2026-12-09

## Why this matters

The repo has no way to verify itself. The root Astro site has no typecheck
script (so stale type references like `CollectionEntry<'blog'>` — the
collection is actually named `writing` — go unnoticed), and the
`publishoor/` MCP subproject has four test files that cannot run at all:
vitest 4's oxc transformer fails with `Tsconfig not found` because
`publishoor/tsconfig.json` only includes `src/**/*` while tests live in
`publishoor/tests/`. Every other plan in this series uses these commands as
its verification gate, so this must land first.

## Current state

- `package.json` (repo root) — scripts are `dev`, `build` (`astro build && pagefind --site dist`), `preview`, `new:blog`, `new:portfolio`, `astro`. No `check`, no `test`, no lint. No `typescript` or `@astrojs/check` dependency.
- `tsconfig.json` (root) extends `astro/tsconfigs/strict`, includes `**/*`, excludes `dist`.
- Known bad type references (will be flagged once `astro check` exists):
  - `src/pages/writing/[...slug].astro:12` — `type Props = CollectionEntry<'blog'>;` (collection is `writing`)
  - `src/layouts/BlogPost.astro:17` — `type Props = CollectionEntry<'blog'>['data'] & { slug?: string; rawContent?: string };`
  - `src/pages/work/[...slug].astro:12` — `type Props = CollectionEntry<'portfolio'>;` (collection is `work`)
  - `src/layouts/PortfolioPost.astro:10` — `type Props = CollectionEntry<'portfolio'>['data'];`
  The valid collection names are defined in `src/content.config.ts`: `writing` and `work`.
- `publishoor/tsconfig.json`:
  ```json
  {
    "compilerOptions": {
      "target": "ES2022",
      "module": "Node16",
      "moduleResolution": "Node16",
      "esModuleInterop": true,
      "strict": true,
      "outDir": "./dist",
      "rootDir": "./src",
      "skipLibCheck": true,
      "forceConsistentCasingInFileNames": true
    },
    "include": ["src/**/*"],
    "exclude": ["node_modules", "dist"]
  }
  ```
- `publishoor/package.json` scripts: `build` (`tsc`), `dev` (`tsx src/index.ts`), `start` (`node dist/index.js`). No `test` script despite vitest being a devDependency (`"vitest": "^4.1.10"`).
- `publishoor/tests/` contains `content-service.test.ts`, `integration.test.ts`, `slug.test.ts`, `templates.test.ts` (vitest style: `describe`/`it`/`expect` from `vitest`).
- Running `npx vitest run` inside `publishoor/` today fails all 4 files with `[TSCONFIG_ERROR] Failed to load tsconfig for 'tests/…': Tsconfig not found`.
- Root `node_modules/` may not be installed on a fresh checkout — install first (step 1).
- Note: `publishoor/package-lock.json` was already modified in the working tree before this plan was written (from an `npm install` run). Leave it as-is; do not revert it.

## Commands you will need

| Purpose | Command | Expected on success |
|-----------|--------------------------|---------------------|
| Install root deps | `npm install` (repo root) | exit 0, `node_modules/` created |
| Build site | `npm run build` | exit 0, `dist/` produced |
| Typecheck site | `npm run check` | exit 0 (after fixes) |
| publishoor tests | `cd publishoor && npx vitest run` | all 4 test files pass |
| publishoor build | `cd publishoor && npm run build` | exit 0, `dist/index.js` exists |

## Scope

**In scope** (the only files you should modify):
- `package.json` (repo root)
- `publishoor/package.json`
- `publishoor/tsconfig.json`
- `publishoor/tsconfig.build.json` (create)
- `src/pages/writing/[...slug].astro`
- `src/layouts/BlogPost.astro`
- `src/pages/work/[...slug].astro`
- `src/layouts/PortfolioPost.astro`

**Out of scope** (do NOT touch, even though they look related):
- `src/utils/og-image.ts`, `src/layouts/BlogPost.astro`'s OG-image logic, `scripts/scaffold.mjs`, `publishoor/src/**` — other plans cover those. In `BlogPost.astro` change ONLY the `type Props` line.
- Do not fix unrelated lint/type errors beyond the four listed above — report extras instead of fixing.

## Git workflow

- Branch: `advisor/001-verification-baseline`
- Commit per logical unit. Repo convention is conventional commits — examples from `git log`: `fix: use post.id for related posts URLs`, `polish: refine Table of Contents…`. Use e.g. `chore: add astro check typecheck script`, `fix: correct collection type names`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Install root dependencies

Run `npm install` at the repo root (not inside `publishoor/`).

**Verify**: `ls node_modules/.bin/astro` → file exists.

### Step 2: Confirm the build works

Run `npm run build`.

**Verify**: exit 0 and `dist/index.html` exists. (If this fails, STOP — the baseline itself is broken beyond typecheck.)

### Step 3: Add `astro check` to the root project

Install `@astrojs/check` and `typescript` as devDependencies (`npm install -D @astrojs/check typescript`), and add a script to root `package.json`:

```json
"check": "astro check"
```

Astro 7 requires the external `@astrojs/check` package for this command (built-in `astro check` was removed in Astro 3).

**Verify**: `npm run check` → runs and reports diagnostics (expect errors from step 4's known-bad files; non-zero exit is expected here).

### Step 4: Fix the four known stale collection type names

The content collections are `writing` and `work` (see `src/content.config.ts`). Replace:

- `src/pages/writing/[...slug].astro:12`: `type Props = CollectionEntry<'blog'>;` → `type Props = CollectionEntry<'writing'>;`
- `src/layouts/BlogPost.astro:17`: `CollectionEntry<'blog'>['data']` → `CollectionEntry<'writing'>['data']`
- `src/pages/work/[...slug].astro:12`: `type Props = CollectionEntry<'portfolio'>;` → `type Props = CollectionEntry<'work'>;`
- `src/layouts/PortfolioPost.astro:10`: `CollectionEntry<'portfolio'>['data']` → `CollectionEntry<'work'>['data']`

After these edits, run `npm run check` again.

**Verify**: `npm run check` exits 0 with zero errors.

If `astro check` reports errors in OTHER files, do not fix them — record the file, symbol, and error text in your final report and continue. Only if errors block the build in step 2's command should you STOP.

### Step 5: Make publishoor's tsconfig cover the tests

Split the config so the build stays `src`-only while the editor/vitest see tests too.

1. Create `publishoor/tsconfig.build.json`:
   ```json
   {
     "extends": "./tsconfig.json",
     "include": ["src/**/*"],
     "compilerOptions": {
       "rootDir": "./src",
       "outDir": "./dist"
     }
   }
   ```
2. Edit `publishoor/tsconfig.json`: change `"include": ["src/**/*"]` to `"include": ["src/**/*", "tests/**/*"]`, and remove the `rootDir` and `outDir` compiler options from it (they move to the build config). Keep everything else.
3. Edit `publishoor/package.json` scripts:
   - `"build": "tsc -p tsconfig.build.json"`
   - `"test": "vitest run"`
   - `"typecheck": "tsc --noEmit"`

**Verify**: `cd publishoor && npm run typecheck` → exit 0.

### Step 6: Run the publishoor test suite

Run `cd publishoor && npm test` (i.e. `npx vitest run`).

**Verify**: all 4 test files (`content-service.test.ts`, `integration.test.ts`, `slug.test.ts`, `templates.test.ts`) pass; summary line shows `Test Files  4 passed`.

If individual tests fail on assertions (not on the tsconfig transform error), report which tests fail and why — do not change test files or source to make them pass. The goal of this plan is that the suite *runs*; fixing failing assertions is follow-up work.

### Step 7: Confirm publishoor still builds after the tsconfig split

Run `cd publishoor && npm run build`.

**Verify**: exit 0 and `publishoor/dist/index.js` exists at that exact path (the root `.mcp.json` launches `node publishoor/dist/index.js`, so the output layout must not change).

## Test plan

No new test files in this plan — the deliverable IS a runnable suite. Done criteria below are the tests.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm run check` (repo root) exits 0
- [ ] `npm run build` (repo root) exits 0
- [ ] `cd publishoor && npm test` exits 0 with 4 passed test files
- [ ] `cd publishoor && npm run build` exits 0 and `publishoor/dist/index.js` exists
- [ ] `grep -rn "CollectionEntry<'blog'>\|CollectionEntry<'portfolio'>" src/` returns no matches
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `npm run build` fails at step 2 before any changes (baseline is broken beyond typecheck).
- `npm run check` still exits non-zero after step 4 with errors in the four listed files (assumption that these are the only type errors is false).
- The publishoor suite still fails with the tsconfig transform error after step 5 (vitest version behaves differently than documented here).
- `publishoor/dist/index.js` is not the output path after step 7.

## Maintenance notes

- Future CI work should wire `npm run check` and `cd publishoor && npm test` into GitHub Actions (`.github/workflows/deploy.yml` currently runs no checks).
- If new collections are added to `src/content.config.ts`, the `CollectionEntry<…>` names in pages/layouts must match — `astro check` now catches mismatches.
- The publishoor suite running green-but-with-failing-assertions (if step 6 reports that) is deferred follow-up: triage those tests separately.