# Plan 004: Fix scripts/scaffold.mjs to write into the real content collections (writing/ and work/)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 549b15f..HEAD -- scripts/scaffold.mjs src/content.config.ts package.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (can run in parallel with 001–003; verification is a manual scaffold run + build)
- **Category**: bug / dx
- **Planned at**: commit `549b15f`, 2026-12-09

## Why this matters

`npm run new:blog` and `npm run new:portfolio` run `scripts/scaffold.mjs`, which writes new posts into `src/content/blog/` and `src/content/portfolio/`. But the Astro content collections are defined in `src/content.config.ts` as **`writing`** (`base: './src/content/writing'`) and **`work`** (`base: './src/content/work'`). Scaffolded posts therefore land in directories the build never reads — the user gets a "✅ Successfully created" message for a post that silently doesn't exist on the site. The scaffold also emits a `heroImage: ./cover.jpg` convention that doesn't match how real posts reference images (`../../assets/...`), and asks for a `readingTime` frontmatter field that the writing schema doesn't even define (Astro's schema is strict-ish; unknown keys warn or are ignored depending on config — either way it's dead metadata).

## Current state

- `src/content.config.ts` — collections:
  ```ts
  const writing = defineCollection({
    loader: glob({ base: './src/content/writing', pattern: '**/*.{md,mdx}' }),
    schema: () => z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      heroImage: z.string().optional(),
    }),
  });
  const work = defineCollection({
    loader: glob({ base: './src/content/work', pattern: '**/*.{md,mdx}' }),
    schema: ({ image }) => z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      heroImage: image(),
      techStack: z.array(z.string()).optional(),
      featured: z.boolean().optional().default(false),
    }),
  });
  ```
  Note: **work's `heroImage` is required** and uses the `image()` helper (relative path resolved by Astro); **writing's is optional** and a plain string.
- `scripts/scaffold.mjs` — key lines:
  ```js
  const contentDir = path.join(__dirname, '../src/content');
  // ...
  const folder = type === 'blog' ? 'blog' : 'portfolio';
  const filePath = path.join(contentDir, folder, fileName);
  // frontmatter template:
  // heroImage: ./${heroImage}
  // blog extras: readingTime: "${readingTime || 'N/A'}"
  ```
- Existing real posts reference images relative to the post file, e.g.
  `src/content/work/maye-lending-protocol-w-onchain-private-credit.md`:
  `heroImage: ../../assets/portfolio/maye-cover.png`
  and `src/content/writing/*`: `heroImage: ../../assets/ai-tech.jpg`.
- `package.json` scripts: `"new:blog": "node scripts/scaffold.mjs blog"`, `"new:portfolio": "node scripts/scaffold.mjs portfolio"`.
- `AGENTS.md` (repo root) documents content paths as `src/content/writing/` and `src/content/work/` — the scaffold contradicts the project's own instructions.

Repo convention: plain Node ESM scripts, no dependencies, kebab-case filenames.

## Commands you will need

| Purpose | Command | Expected on success |
|-----------|--------------------------|---------------------|
| Build site | `npm run build` | exit 0 |
| Scaffold (manual test) | `node scripts/scaffold.mjs blog` then pipe answers, or edit manually | creates file under `src/content/writing/` |

The scaffold is interactive (`readline`). To test non-interactively, pipe answers:

```bash
printf 'Test Post\nA test description\n../../assets/ai-tech.jpg\n' | node scripts/scaffold.mjs blog
```

(Prompt order in the current script: title, description, hero image filename, then for blog: reading time. Your revised script may change the prompt order — adjust the printf accordingly and say so in your report.)

## Scope

**In scope**:
- `scripts/scaffold.mjs`

**Out of scope**:
- `src/content.config.ts` — the schemas are correct; adapt the scaffold to them, not vice versa.
- `package.json` — keep the script names `new:blog` / `new:portfolio` even though types are now `blog`→`writing` and `portfolio`→`work`; renaming scripts is optional polish, not required. If you rename, note it in your report.
- `src/content/**` — do not move or rename existing posts.
- The `README.md` structure section is stale (documents `src/content/blog`) but is fixed by plan 005's sibling docs work — do not touch README here.

## Git workflow

- Branch: `advisor/004-scaffold-content-dirs`
- Commit: `fix: scaffold writes to writing/ and work/ content directories` (conventional style per `git log`)
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Map types to real collection directories

In `scripts/scaffold.mjs`, change the folder mapping so `blog` writes to `src/content/writing/` and `portfolio` writes to `src/content/work/`:

```js
const folder = type === 'blog' ? 'writing' : 'work';
```

Keep the user-facing CLI vocabulary (`blog` / `portfolio`) — only the filesystem target changes. Update the success message to reference the actual path.

**Verify**: `grep -n "'writing'" scripts/scaffold.mjs` shows the mapping; `grep -n "contentDir, 'blog'" scripts/scaffold.mjs` returns nothing.

### Step 2: Fix the heroImage convention

Current code writes `heroImage: ./${heroImage}` with default `cover.jpg` — a path that doesn't resolve for either collection. Change the prompt default to `../../assets/cover.jpg` and write the value as given (no `./` prefix):

```js
const heroImage = await ask('Enter hero image path relative to this file (e.g., ../../assets/cover.jpg): ', '../../assets/cover.jpg');
// frontmatter line:
heroImage: ${heroImage}
```

For the `portfolio`/`work` type, heroImage is **required** by the schema — if the answer is empty, exit with an error instead of writing an empty value.

**Verify**: pipe the test scaffold from the Commands section; the generated file's frontmatter contains `heroImage: ../../assets/...` and no `./cover.jpg`.

### Step 3: Drop the readingTime prompt (or map it correctly)

The writing schema has no `readingTime` field, so emitting it produces dead frontmatter. **Preferred**: remove the readingTime prompt and its frontmatter line entirely (reading time is computed at render time by `src/utils/reading-time.ts`, not stored). **Fallback** (only if you find the schema does accept it): keep it. Choose based on the actual schema in `src/content.config.ts` at execution time; the schema above is the expected state.

**Verify**: `grep -n "readingTime" scripts/scaffold.mjs` returns nothing (preferred case).

### Step 4: End-to-end test both types, then clean up

Run the scaffold for both types (piped answers), confirm files land in the right places and parse:

```bash
printf 'Test Blog Post\nTest description\n../../assets/ai-tech.jpg\n' | node scripts/scaffold.mjs blog
printf 'Test Work Post\nTest description\n../../assets/portfolio/throwit.png\nReact,TypeScript\n' | node scripts/scaffold.mjs portfolio
ls src/content/writing/test-blog-post.md src/content/work/test-work-post.md
npm run build
```

**Verify**: both files exist at those exact paths and `npm run build` exits 0 (build validates frontmatter against schemas). Then **delete both test files** and rebuild once to confirm exit 0 without them.

### Step 5: Confirm no stray directories were created

```bash
ls src/content/
```

**Verify**: output is exactly `work` and `writing` (no `blog/` or `portfolio/` directories — if old stray dirs exist from prior scaffold runs, report them; do not delete content without asking, unless the directory is empty).

## Test plan

No automated test framework exists at the repo root; this plan's test is the scripted manual run in step 4 with file-existence and build gates. If plan 001's baseline lands first and you find a natural place for a tiny node test (`node --test`), adding one for `slugify`-equivalent filename generation in the scaffold is optional polish — do not add a test framework of your own choosing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `grep -n "? 'blog' :" scripts/scaffold.mjs` and `? 'portfolio' :` no longer map to those directory names
- [ ] Step 4 created `src/content/writing/test-blog-post.md` and `src/content/work/test-work-post.md`, build passed, test files deleted, final build exit 0
- [ ] `grep -n "readingTime" scripts/scaffold.mjs` returns nothing
- [ ] No files outside `scripts/scaffold.mjs` modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `src/content.config.ts` schemas differ from the excerpts above (e.g. heroImage requirements changed).
- `npm run build` fails after scaffold fixes for a reason unrelated to the scaffolded test files.
- You find existing posts already living in `src/content/blog/` or `src/content/portfolio/` (that would mean the collections config and disk disagree — a bigger problem than this plan).

## Maintenance notes

- If the collections are ever renamed, this mapping and `src/content.config.ts` must change together.
- Reviewer should check the required-heroImage handling for `work` — an empty value fails the build, and the scaffold should refuse rather than write it.
- The publishoor MCP server (`publishoor/`) is the other content-creation path; consolidating scaffold + publishoor onto one service is a deferred direction item (see plans/README.md "considered and rejected" / direction notes).