# Plan 002: Update vulnerable dependencies (astro critical + high advisories) and keep the build green

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 549b15f..HEAD -- package.json package-lock.json publishoor/package.json publishoor/package-lock.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" notes against the live state before proceeding; on a
> mismatch, re-run `npm audit` to refresh the picture and treat large drift
> as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: MED (dependency bumps can break the build; verification gates catch that)
- **Depends on**: plans/001-verification-baseline.md (needs `npm run check` and a working build/test loop)
- **Category**: security / dependencies
- **Planned at**: commit `549b15f`, 2026-12-09

## Why this matters

`npm audit` at the repo root currently reports 19 vulnerabilities including
1 **critical** in `astro` itself (advisories cover XSS in view transitions,
RCE via AVIF image optimization, an authz bypass when stripping the base
path, and more) and 11 **high** across `vite`, `sharp`, `dompurify`,
`postcss`, `svgo`, `zod`, `devalue`, `js-yaml`, `nanoid`, `smol-toml`,
`source-map-js`. All have `fixAvailable: true` — meaning `npm audit fix`
can resolve them within the existing semver ranges or with bounded major
bumps. This is a static site on GitHub Pages: the main exposure is the build
pipeline (dev server + CI), but the astro critical advisories affect
rendering paths, so this should land soon.

No secret values are involved in this finding — nothing to rotate; this is
purely a dependency-hygiene update.

## Current state

- Root `package.json` dependencies include `astro: ^7.0.7`, `@astrojs/mdx`, `@astrojs/sitemap`, `@astrojs/rss`, `@astrojs/markdown-remark`, `sharp`, `satori`, `@resvg/resvg-js`, `playwright`, `pagefind`, `tailwindcss` v4, `vite` 7.
- CI (`.github/workflows/deploy.yml`) uses `withastro/action@v3` with `node-version: 22`; `engines` in package.json requires `node >=22.12.0`.
- `publishoor/` has its own `package.json` (deps: `@modelcontextprotocol/sdk ^1.0.0`; dev: typescript, tsx, vitest). Its lockfile was already modified in the working tree before this plan was written — run `npm audit` there separately and don't revert the pending change.
- Audit summary at planning time (root, `--omit=dev` still showed the astro critical because astro is a dependency):
  - critical: `astro` — fixAvailable: true
  - high: `devalue`, `dompurify`, `js-yaml`, `nanoid`, `postcss`, `sharp` (fix needs 0.35.x, a semver-major), `smol-toml`, `source-map-js`, `svgo`, `vite`, `zod` — all fixAvailable: true

## Commands you will need

| Purpose | Command | Expected on success |
|-----------|--------------------------|---------------------|
| Audit (read-only) | `npm audit` | lists vulnerabilities |
| Non-breaking fix | `npm audit fix` | updates lockfile within ranges |
| Build site | `npm run build` | exit 0 |
| Typecheck site | `npm run check` | exit 0 |
| publishoor audit | `cd publishoor && npm audit` | check output |

## Scope

**In scope**:
- `package.json` (root)
- `package-lock.json` (root)
- `publishoor/package.json`
- `publishoor/package-lock.json`

**Out of scope**:
- Any source files (`src/**`, `publishoor/src/**`) — this plan must be a pure dependency change. If a fix requires code changes, STOP.
- `.github/workflows/**` — CI config unchanged.
- Do not upgrade Node engines or major framework versions beyond what `npm audit fix` (and at most `npm audit fix --force` for the sharp major) does automatically.

## Git workflow

- Branch: `advisor/002-dependency-updates`
- Commit message convention (from `git log`): `chore: update dependencies to resolve npm audit advisories`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Refresh the audit picture

Run `npm audit` at the repo root and `cd publishoor && npm audit`. Record the counts. (If root `node_modules` is missing, run `npm install` first — plan 001's step 1 should have done this.)

**Verify**: both commands produce audit output (exit 0 or 1 — audit exits 1 when vulns remain, that's fine; you're reading the report).

### Step 2: Apply non-breaking fixes

Run `npm audit fix` at the repo root.

**Verify**: `npm audit` now reports 0 critical and 0 high vulnerabilities reachable via non-breaking fixes (some lows/moderates may remain — that's acceptable; record what remains).

### Step 3: Apply the sharp major bump if still flagged

If `npm audit` still lists `sharp` as high with a fix requiring 0.35.x:

```bash
npm install sharp@^0.35.6
```

sharp is used for image processing at build time only; a minor-API major bump is low-risk for a static site.

**Verify**: `npm audit` shows no high/critical remaining (or only items with no available fix — record them).

### Step 4: Verify the site still builds and typechecks

```bash
npm run build
npm run check
```

**Verify**: both exit 0. `dist/` is produced.

### Step 5: Repeat for publishoor

```bash
cd publishoor
npm audit fix
npm test
npm run build
```

**Verify**: `npm audit` in publishoor shows no high/critical; `npm test` passes (4 files); `npm run build` exits 0 with `dist/index.js` present.

If publishoor's test suite has pre-existing assertion failures unrelated to the update (plan 001's step 6 may have flagged these), compare against the pre-update state and report rather than fix.

### Step 6: Dev-server smoke check

Run `npm run dev` in the background, wait for it to be ready, then:

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:4321/
```

Then stop the dev server.

**Verify**: HTTP `200`.

## Test plan

No new tests. The regression gate is: build + typecheck + publishoor suite + dev-server 200. If a future plan adds link/route smoke tests, wire them here.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm audit` (root): 0 critical, 0 high (record any remaining medium/low in your report)
- [ ] `cd publishoor && npm audit`: 0 critical, 0 high
- [ ] `npm run build` exits 0
- [ ] `npm run check` exits 0
- [ ] `cd publishoor && npm test` exits 0 (or same pre-existing failures as before the update — note them)
- [ ] Dev server returns 200 on `/`
- [ ] Only `package.json` / `package-lock.json` files modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `npm audit fix --force` would be required to clear a high/critical (that flag can force breaking majors — only the explicit sharp bump in step 3 is pre-approved).
- The build or typecheck fails after step 2 or 3 and a targeted single-package revert (`git checkout -- package.json package-lock.json && npm install`) does not restore green — report the failing package/version instead of hunting.
- A dependency update requires source changes in `src/**` to keep building.
- The astro version jumps to a major version (e.g. 8.x) via audit fix — report and ask before proceeding.

## Maintenance notes

- `withastro/action@v3` in CI installs from the lockfile, so CI will pick these up automatically on the next push.
- If `sharp` moves to 0.35.x, watch for libvips behavior changes in generated images (OG images, `<Image>` output) on the next content addition.
- Remaining medium/low advisories recorded in your final report should be re-checked at the next monthly `npm audit` pass; don't re-audit them as new findings.