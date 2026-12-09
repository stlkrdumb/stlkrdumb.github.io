# Plan 005: Make blog OG images real — every post gets a generated 1200×630 social card at a URL that exists

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 549b15f..HEAD -- src/utils/og-image.ts src/pages/og-default.png.ts src/layouts/BlogPost.astro src/components/BaseHead.astro`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: plans/001-verification-baseline.md (use its `npm run check` as a gate)
- **Category**: bug / SEO
- **Planned at**: commit `549b15f`, 2026-12-09

## Why this matters

Every blog post page emits `<meta property="og:image" content="https://byrai.xyz/blog/<slug>/og-image.png">` (built in `src/layouts/BlogPost.astro:24`), but **no route at `/blog/...` exists** — there is no `src/pages/blog/` directory at all. Every social share card (X, LinkedIn, Discord, Slack) for every blog post is therefore a 404 image. Meanwhile the site already contains all the machinery: `src/utils/og-image.ts` renders per-post PNG cards with Satori + resvg (title, description, author, brand), and `src/pages/og-default.png.ts` serves a default card at `/og-default.png`. The fix is to expose the generator at a real route and point `BlogPost.astro` at it.

One known landmine to verify (step 2): `generateOgImage` currently ends with `return resvg.render();` which returns a **RenderResult object, not image bytes**, and `og-default.png.ts` passes that straight into `new Response(...)`. Whether that produces a valid PNG must be checked against the build output; the plan includes the exact fix if it's broken.

## Current state

- `src/layouts/BlogPost.astro:24`:
  ```ts
  const ogImageUrl = slug ? `/blog/${slug}/og-image.png` : '/og-default.png';
  ```
  and it is passed to `<BaseHead … ogImageUrl={ogImageUrl} … />`.
- `src/components/BaseHead.astro` consumes it:
  ```ts
  const finalOgImage = ogImageUrl ? new URL(ogImageUrl, SITE_URL).toString() : new URL(imageUrl, Astro.url).toString();
  ```
  emitted as both `og:image` and `twitter:image`.
- `src/utils/og-image.ts` — exports `generateOgImage({ title, description, type })` which builds a 1200×630 SVG via Satori and renders it with `Resvg`. Its tail:
  ```ts
  const resvg = new Resvg(svg, { fitTo: { type: 'width', value: 1200 } });
  return resvg.render();
  ```
  It also exports a **dead** `getStaticPaths()` (utils files are not pages; Astro never calls it) iterating `getCollection('writing')` — that logic is what the new page route needs.
  Fonts are read at module top level from `public/fonts/Inter-Regular.ttf` and `public/fonts/Spectral-Regular.ttf` (both exist — verified).
- `src/pages/og-default.png.ts` — existing working pattern for an image endpoint:
  ```ts
  export async function GET() {
    const pngBuffer = await generateOgImage({ title: SITE_TITLE, description: SITE_DESCRIPTION, type: 'page' });
    return new Response(pngBuffer, { headers: { 'Content-Type': 'image/png', … } });
  }
  ```
  Route name comes from the file name (`og-default.png.ts` → `/og-default.png`).
- There is **no** `src/pages/blog/` directory. Blog post pages live at `/writing/<post.id>/` (see `src/pages/writing/[...slug].astro`).
- The repo's README documents a route `src/pages/blog/[slug]/og-image.png.ts` that does not exist — README is stale; a separate docs plan covers it. Do not fix README in this plan.
- Repo conventions: pages in `src/pages/`, utils in `src/utils/`, kebab-case file names, tabs in `.astro`/page files, 2-space in `.ts` util files (match each file you touch).

## Commands you will need

| Purpose | Command | Expected on success |
|-----------|--------------------------|---------------------|
| Typecheck | `npm run check` | exit 0 (added by plan 001; if 001 hasn't landed, run `npx astro check` after `npm install -D @astrojs/check typescript`) |
| Build | `npm run build` | exit 0 |
| Inspect output | `ls dist/og/` | one PNG per writing post |
| PNG sanity | `file dist/og/<slug>.png` | "PNG image data, 1200 x 630" |

## Scope

**In scope**:
- `src/pages/og/[slug].png.ts` (create)
- `src/utils/og-image.ts`
- `src/pages/og-default.png.ts` (only if step 2's verification shows the bytes issue; keep its behavior otherwise)
- `src/layouts/BlogPost.astro` (the `ogImageUrl` line only)

**Out of scope**:
- `src/components/BaseHead.astro` — it already handles the URL correctly; don't touch.
- `src/content/**`, `scripts/scaffold.mjs`, `publishoor/**` — unrelated.
- `README.md` — stale docs are tracked separately; don't fix here.
- Work/portfolio OG images — the `work` collection already passes a real `heroImage` via the `image()` schema; leave it alone.

## Git workflow

- Branch: `advisor/005-dynamic-og-images`
- Commits (conventional style per `git log`): `feat: generate per-post OG images at /og/<slug>.png`, `fix: point blog posts at generated OG image route`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Create the per-post OG image route

Create `src/pages/og/[slug].png.ts`. Astro derives the route from the file name: `/og/:slug.png`. Prerender one image per writing post using `getStaticPaths`, mirroring the dead `getStaticPaths` currently sitting in `src/utils/og-image.ts`:

```ts
import { getCollection } from 'astro:content';
import { generateOgImage } from '../../utils/og-image';

export async function getStaticPaths() {
  const posts = await getCollection('writing');
  return posts.map((post) => ({
    params: { slug: post.id },
    props: { title: post.data.title, description: post.data.description },
  }));
}

export async function GET({ props }: { props: { title: string; description: string } }) {
  const png = await generateOgImage({
    title: props.title,
    description: props.description,
    type: 'blog',
  });
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
```

Match the formatting of the existing `src/pages/og-default.png.ts` (tabs, same header block style).

**Verify**: `npm run build` → exit 0 and `ls dist/og/ | wc -l` ≥ number of `.md` files in `src/content/writing/` (compare with `ls src/content/writing/*.md | wc -l`).

### Step 2: Verify the rendered bytes are a real PNG (fix if not)

Run:

```bash
file dist/og/$(ls dist/og | head -1)
```

- If output says **PNG image data, 1200 x 630** → the pipeline is fine; skip to step 3.
- If it's not a PNG (or the build errored on `new Response(...)`): the bug is that `generateOgImage` returns a resvg `RenderResult` instead of bytes. Fix in `src/utils/og-image.ts` by changing the tail to:
  ```ts
  return resvg.render().as('png');
  ```
  (`RenderResult.as('png')` returns a `Uint8Array`, which `Response` accepts.) This also fixes `/og-default.png`. Rebuild and re-check `file` on both `dist/og-default.png` and one `dist/og/*.png`.

**Verify**: `file dist/og-default.png dist/og/*.png` → every file reports "PNG image data, 1200 x 630".

### Step 3: Point BlogPost at the real route

In `src/layouts/BlogPost.astro`, change line 24:

```ts
const ogImageUrl = slug ? `/og/${slug}.png` : '/og-default.png';
```

(`post.id` values are slugs like `bitcoin-miners-flee-ai-hashrate-crisis` — safe as a path segment; they come from file names in `src/content/writing/`.)

**Verify**: `npm run build` exits 0; then:

```bash
grep -o 'og:image" content="[^"]*"' dist/writing/index.html 2>/dev/null | head -1
grep -ro 'og:image" content="[^"]*"' dist/writing/*/index.html | head -3
```

Expected: every match ends in `/og/<slug>.png` (no `/blog/` anywhere), and each referenced file exists under `dist/og/`.

Cross-check with:

```bash
grep -rn '/blog/' src/ | grep -i og
```

→ no matches.

### Step 4: Remove the dead getStaticPaths from the util

Delete the `export async function getStaticPaths()` block at the bottom of `src/utils/og-image.ts` (and the now-unused `getCollection` import if nothing else in the file uses it). Its logic now lives in the page route from step 1; leaving a duplicate export in a util is dead code that will confuse the next reader.

**Verify**: `npm run check` exits 0; `npm run build` exits 0; `grep -n "getStaticPaths" src/utils/og-image.ts` returns nothing.

## Test plan

No JS test framework exists at the repo root (plan 001 adds typecheck only). The test plan is the build-output assertions above:

1. One PNG per writing post exists in `dist/og/` (count check, step 1).
2. Every PNG is valid 1200×630 (step 2).
3. No post page references a `/blog/` OG URL (step 3 grep).

If a lightweight route-existence smoke test is desired later, the natural home is a small script comparing `dist/og/*` against collection ids — optional, don't build it here.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/pages/og/[slug].png.ts` exists and `npm run build` exits 0
- [ ] `ls dist/og/*.png | wc -l` equals `ls src/content/writing/*.md | wc -l` (or `.mdx` included)
- [ ] `file dist/og/*.png dist/og-default.png` → all "PNG image data, 1200 x 630"
- [ ] `grep -rn '/blog/' src/ | grep -i og` returns no matches
- [ ] Built post pages' `og:image` values point at files that exist in `dist/og/`
- [ ] `grep -n "getStaticPaths" src/utils/og-image.ts` returns nothing
- [ ] `npm run check` exits 0
- [ ] Only in-scope files modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `generateOgImage` fails at build time for a reason other than the RenderResult issue in step 2 (e.g. font files missing, Satori API mismatch — the installed Satori version is 0.25.x; if its `fonts` option shape differs from what the file already uses, report rather than rewrite the renderer).
- `post.id` for any writing post contains characters that break the `/og/<slug>.png` route (shouldn't happen — ids derive from filenames — but verify during the build).
- Step 1's route name doesn't produce `/og/<slug>.png` as expected (Astro version behavior differs from the documented file-naming convention).

## Maintenance notes

- New posts automatically get OG cards via `getStaticPaths` — no extra step needed. If a post title grows past ~85 chars it's truncated in the card (`og-image.ts` handles this).
- `og:image` dimensions (1200×630) match the OG recommendation in `AGENTS.md`; keep them if the template is ever redesigned.
- Reviewer should confirm the `Cache-Control: immutable` header is acceptable given slugs are stable (it is, unless slugs are ever rewritten — a slug rename would 404 old shares regardless).
- The stale README section referencing `pages/blog/[slug]/og-image.png.ts` should be updated in the docs cleanup (tracked in plans/README.md findings list) to reference `/og/[slug].png.ts`.