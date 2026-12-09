# Plan 003: Implement publishoor's advertised update_writing and update_work tools (and fix title parsing)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 549b15f..HEAD -- publishoor/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/001-verification-baseline.md (needs the publishoor test loop runnable)
- **Category**: bug
- **Planned at**: commit `549b15f`, 2026-12-09

## Why this matters

The MCP server in `publishoor/` advertises six tools in its `ListToolsRequestSchema` handler — including `update_writing` and `update_work` — but the `CallToolRequestSchema` handler only implements four (`create_writing`, `create_work`, `list_writing`, `list_work`). Calling either update tool throws `Unknown tool: update_writing`, yet the repo's own `AGENTS.md` documents these tools as the primary workflow for fixing typos and updating posts. An agent following AGENTS.md hits a dead end every time.

Secondary bug in the same files: `listWriting`/`listWork` parse frontmatter titles with `content.match(/^title: "(.+)"$/m)`, which only matches **double-quoted** titles. Many existing posts have unquoted titles, so `list_writing` reports them as "Untitled" (visible in live output: 8 of 15 posts show Untitled).

## Current state

Files (all under `publishoor/`):

- `src/index.ts` — MCP server. Tool list handler advertises 6 tools. The call handler:

  ```ts
  // publishoor/src/index.ts (CallToolRequestSchema handler, ~line 87)
  switch (name) {
    case 'create_writing': { … }
    case 'create_work': { … }
    case 'list_writing': { … }
    case 'list_work': { … }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
  ```

  There are **no** `case 'update_writing':` or `case 'update_work':` branches.

- `src/services/content.service.ts` — `ContentService` class with `saveWriting`, `saveWork`, `listWriting`, `listWork`. No update method exists. Title parsing:

  ```ts
  // publishoor/src/services/content.service.ts (~line 60, listWriting)
  const titleMatch = content.match(/^title: "(.+)"$/m);
  const dateMatch = content.match(/^pubDate: (\d{4}-\d{2}-\d{2})/m);
  ```

  (same quoted-only pattern for title in `listWork` ~line 78)

- `src/templates/blog-template.ts` — `generateBlogPost(data)` builds full frontmatter + body from a `BlogPostData` object (`title`, `description`, `content`, optional `heroImage`, `readingTime`).
- `src/templates/portfolio-template.ts` — `generatePortfolioProject(data)` similarly for work projects (C/A/O structure).
- `tests/` — vitest tests: `content-service.test.ts`, `integration.test.ts`, `slug.test.ts`, `templates.test.ts`. Pattern to follow: `tests/content-service.test.ts` uses a temp dir (`test-content`) created in `beforeEach` and removed in `afterEach`, constructing `new ContentService(testDir)`.

Repo conventions: TypeScript ESM with `.js` extension imports (`import { ContentService } from './services/content.service.js'`), class-based services, conventional commit messages (`fix: …`, `feat: …` per `git log`).

Example of an existing post's frontmatter (unquoted title — the case that currently breaks):

```yaml
---
title: Site Redesign: Retro-Modern Brutalist Portfolio
description: …
pubDate: 2026-07-14
---
```

## Commands you will need

| Purpose | Command | Expected on success |
|-----------|--------------------------|---------------------|
| Tests | `cd publishoor && npm test` | all files pass |
| Single test file | `cd publishoor && npx vitest run tests/content-service.test.ts` | pass |
| Build | `cd publishoor && npm run build` | exit 0, `dist/index.js` exists |
| Smoke-test server | see step 5 | JSON result |

## Scope

**In scope**:
- `publishoor/src/services/content.service.ts`
- `publishoor/src/index.ts`
- `publishoor/tests/content-service.test.ts`
- `publishoor/tests/integration.test.ts` (only to add update-tool coverage if it exercises the tool handler)

**Out of scope**:
- `publishoor/src/templates/*` — templates are fine as-is; do not restructure them.
- The Astro site (`src/**`) — untouched by this plan.
- The MCP tool **schemas** in `src/index.ts` — they already describe the update tools correctly; only the handler is missing. Do not change schema fields.
- `publishoor/package.json` / lockfiles — no new dependencies.

## Git workflow

- Branch: `advisor/003-publishoor-update-tools`
- Commits: `feat: implement update_writing and update_work MCP tools`, then `fix: parse quoted and unquoted frontmatter titles`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add update methods to ContentService

Add two methods to `publishoor/src/services/content.service.ts`, matching the existing style (sync fs calls, `join(this.basePath, …)`, same error behavior as the rest of the class — plain throws are fine since `src/index.ts` already catches and formats errors):

```ts
updateWriting(slug: string, updates: { title?: string; content?: string }): string {
  const filepath = join(this.basePath, 'writing', `${slug}.md`);
  if (!existsSync(filepath)) {
    throw new Error(`Post not found: ${slug}`);
  }
  const existing = readFileSync(filepath, 'utf-8');
  const { frontmatter, body } = splitFrontmatter(existing);
  if (updates.title !== undefined) {
    frontmatter.title = updates.title;
  }
  const newBody = updates.content !== undefined ? updates.content : body;
  return writeFrontmatterAndBody(filepath, frontmatter, newBody);
}
```

Add `updateWork(slug, updates)` with identical shape against the `work` directory.

Implement a small frontmatter helper (keep it in the same file or a new `publishoor/src/utils/frontmatter.ts` — your choice, but it must be one small module):
- `splitFrontmatter(raw)`: parse the leading `---\n…\n---` block into a record of `key: value` pairs plus the remaining body. Values are kept as raw strings. Handle the case of no frontmatter gracefully (return empty record + full text as body).
- `writeFrontmatterAndBody(filepath, record, body)`: re-serialize with `---` delimiters, one `key: value` per line, preserving key order; title written **unquoted** unless the value itself contains a colon or starts with a special char — simplest safe rule: always write values containing `:` or leading/trailing spaces double-quoted, others bare.

Do **not** use a YAML library — the repo deliberately has zero runtime deps beyond the MCP SDK; keep the hand-rolled parser. It only needs to round-trip simple `key: value` frontmatter, which all posts in `src/content/writing/` use.

**Verify**: `cd publishoor && npm run build` → exit 0 (typecheck via tsc).

### Step 2: Wire the two cases into the call handler

In `publishoor/src/index.ts`, add before the `default:` branch:

```ts
case 'update_writing': {
  const { slug, title, content } = args as { slug: string; title?: string; content?: string };
  const filepath = contentService.updateWriting(slug, { title, content });
  return { content: [{ type: 'text', text: `Updated: ${filepath}` }] };
}
case 'update_work': {
  const { slug, title, content } = args as { slug: string; title?: string; content?: string };
  const filepath = contentService.updateWork(slug, { title, content });
  return { content: [{ type: 'text', text: `Updated: ${filepath}` }] };
}
```

**Verify**: `cd publishoor && npm run build` → exit 0.

### Step 3: Fix the title regex in listWriting / listWork

Replace `content.match(/^title: "(.+)"$/m)` with a pattern that accepts both quoted and unquoted titles:

```ts
const titleMatch = content.match(/^title:\s*"?([^"]+)"?\s*$/m);
```

Apply in both `listWriting` and `listWork`. Then `titleMatch[1].trim()` for the value.

**Verify**: `cd publishoor && npx vitest run` → existing tests still pass (the old test used a quoted title written by `saveWriting`; note `generateBlogPost` writes `title: "${data.title}"` quoted, so quoted titles must still work).

### Step 4: Write tests for the new behavior

Extend `publishoor/tests/content-service.test.ts`, following its existing temp-dir pattern:

1. **updateWriting changes content**: create a post via `saveWriting`, call `updateWriting(slug, { content: '# New body' })`, read the file, assert body replaced and frontmatter still present (`content.startsWith('---')`).
2. **updateWriting changes title (unquoted)**: call with `{ title: 'New Title' }`, assert the file contains `title: New Title` (or the quoted variant your serializer produces — assert via a regex accepting both, then assert the *parsed* title equals 'New Title').
3. **updateWriting throws for missing slug**: `await expect(service.updateWriting('nope', { title: 'x' })).rejects.toThrow()` — match the file's existing expect style.
4. **listWriting parses unquoted titles**: write a file manually with `title: Unquoted Title` (no quotes) in the temp writing dir, assert `listWriting()[0].title === 'Unquoted Title'` — this is the regression test for step 3.
5. Same two cases for `updateWork` (happy path + missing slug).

**Verify**: `cd publishoor && npm test` → all files pass, including the new tests.

### Step 5: Smoke-test the MCP server end to end

Build, then pipe JSON-RPC messages into the built server (it speaks stdio):

```bash
cd /home/rai/Lab/byrai.xyz/publishoor
npm run build
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"update_writing","arguments":{"slug":"__does_not_exist__","title":"x"}}}' \
  | timeout 5 node dist/index.js
```

**Verify**: the response for id 2 contains `"Updated:"`-style success for an existing slug, or the error text `Post not found: __does_not_exist__` — critically, it must **not** contain `Unknown tool`. (Use a nonexistent slug on purpose; do not modify real content under `src/content/` from the repo root during this check.)

## Test plan

All new tests live in `publishoor/tests/content-service.test.ts`, modeled after the existing "saves a blog post" / "lists writing posts" tests. Cases: update content, update title, missing-slug error, unquoted-title parsing, work equivalents. Verification: `cd publishoor && npm test` → all pass.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `cd publishoor && npm test` exits 0 with new tests present
- [ ] `grep -n "case 'update_writing'" publishoor/src/index.ts` and same for `update_work` return matches
- [ ] Step 5 smoke output contains no `Unknown tool`
- [ ] `grep -c '^title: "' publishoor/src/services/content.service.ts` — the old quoted-only regex `^title: "(.+)"$` no longer appears
- [ ] `npm run build` in publishoor exits 0, `dist/index.js` exists
- [ ] No real content files under `src/content/` were modified (`git status`)
- [ ] Only in-scope files modified; `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- An existing post in `src/content/writing/` or `src/content/work/` has multi-line or nested frontmatter (arrays of objects, block scalars) that your simple parser would corrupt — if you find one, report which file; the parser scope may need revisiting. (Plain `techStack:` lists of strings are fine — they round-trip as raw strings.)
- Existing tests fail after step 3 in a way unrelated to title parsing.
- The MCP SDK version installed behaves differently from the handler pattern shown (e.g. `request.params` shape differs).

## Maintenance notes

- If frontmatter features grow (tags arrays, drafts), the hand-rolled parser in the frontmatter helper is the place to extend — or reconsider a YAML dep at that point.
- `AGENTS.md` already documents these tools; once this lands, no doc change is needed. If the tool schemas ever change, update both the schema and handler together.
- Reviewer should scrutinize the frontmatter serializer's quoting rule — that's the one place a subtle bug corrupts user content.