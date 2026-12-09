/**
 * Minimal frontmatter round-trip helper.
 *
 * Handles simple `key: value` frontmatter blocks delimited by `---`.
 * Values are kept as raw strings; key order is preserved on write.
 * Not a YAML parser — deliberately dependency-free. Only needs to
 * round-trip the flat frontmatter used by src/content/writing and
 * src/content/work.
 */

export interface Frontmatter {
  /** Raw `key: value` pairs, in document order. */
  entries: Array<{ key: string; value: string }>;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/**
 * Splits a markdown document into its frontmatter entries and body.
 * Files without a frontmatter block yield an empty entry list and the
 * full text as the body.
 */
export function splitFrontmatter(raw: string): { frontmatter: Frontmatter; body: string } {
  const match = raw.match(FRONTMATTER_RE);
  if (!match) {
    return { frontmatter: { entries: [] }, body: raw };
  }

  const entries: Array<{ key: string; value: string }> = [];
  for (const line of match[1].split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const sep = line.indexOf(':');
    if (sep === -1) continue; // not a key: value line — skip (e.g. list continuations)
    const key = line.slice(0, sep).trim();
    let value = line.slice(sep + 1).trim();
    // Strip one layer of matching quotes if present.
    if ((value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
        (value.startsWith("'") && value.endsWith("'") && value.length >= 2)) {
      value = value.slice(1, -1);
    }
    entries.push({ key, value });
  }

  return { frontmatter: { entries }, body: raw.slice(match[0].length) };
}

/**
 * Serializes a single frontmatter value. Values containing `:` or
 * leading/trailing whitespace are double-quoted; everything else is
 * written bare (matching the style of existing posts).
 */
function serializeValue(value: string): string {
  if (value.includes(':') || value !== value.trim() || value === '') {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return value;
}

/**
 * Serializes frontmatter + body back into a full markdown document.
 */
export function serializeDocument(frontmatter: Frontmatter, body: string): string {
  const lines = frontmatter.entries.map((e) => `${e.key}: ${serializeValue(e.value)}`);
  return `---\n${lines.join('\n')}\n---\n\n${body.replace(/^\n+/, '')}`;
}