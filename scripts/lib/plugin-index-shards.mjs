/**
 * Split the Capgo plugin index into small reference files.
 *
 * Agents and MCP servers read one reference file at a time, and hosted MCP tool results are
 * capped (100,000 characters after JSON encoding). Each part stays under MAX_SHARD_BYTES so a
 * single read always fits, and capgo-plugin-index.md becomes a table of contents that maps
 * every package to its part.
 */

export const INDEX_BASENAME = 'capgo-plugin-index';
export const MAX_SHARD_BYTES = 40_000;

const shardName = (n) => `${INDEX_BASENAME}-part-${n}.md`;
export const SHARD_PATTERN = new RegExp(`^${INDEX_BASENAME}-part-\\d+\\.md$`);

/**
 * @param {{ intro: string, entries: { title: string, pkgName: string, text: string }[], maxBytes?: number }} input
 *   intro: Markdown for the top of the table of contents, ending with a blank line.
 *   entries: one formatted `## Title` block per package, in index order.
 * @returns {{ index: string, shards: { name: string, content: string }[] }}
 */
export function buildIndexShards({ intro, entries, maxBytes = MAX_SHARD_BYTES }) {
  const groups = [];
  let current = [];
  let size = 0;
  for (const entry of entries) {
    const bytes = Buffer.byteLength(entry.text) + 1;
    if (bytes > maxBytes) throw new Error(`Plugin index entry for ${entry.pkgName} exceeds ${maxBytes} bytes`);
    if (current.length && size + bytes > maxBytes) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(entry);
    size += bytes;
  }
  if (current.length) groups.push(current);

  const shards = groups.map((group, i) => {
    const first = group[0].pkgName;
    const last = group[group.length - 1].pkgName;
    const header = `# Capgo Plugin Index, part ${i + 1} of ${groups.length}

Packages \`${first}\` to \`${last}\`. See [${INDEX_BASENAME}.md](${INDEX_BASENAME}.md) for every package and its part.

`;
    return { name: shardName(i + 1), content: `${header}${group.map((e) => e.text).join('\n')}` };
  });

  const rows = groups.flatMap((group, i) =>
    group.map((e) => `| ${e.title} | \`${e.pkgName}\` | [part ${i + 1}](${shardName(i + 1)}) |`),
  );
  const index = `${intro}| Plugin | Package | Details |
|--------|---------|---------|
${rows.join('\n')}
`;
  return { index, shards };
}

/** Parse a single-file index (`## Plugins` followed by `## Title` blocks) into entries. */
export function parseIndexEntries(markdown) {
  const marker = '\n## Plugins\n\n';
  const start = markdown.indexOf(marker);
  if (start < 0) throw new Error('Plugin index has no "## Plugins" section');
  const body = markdown.slice(start + marker.length);
  return body.split(/\n(?=## )/).map((text) => {
    const title = /^## (.+)$/m.exec(text)?.[1];
    const pkgName = /- \*\*Package\*\*: `([^`]+)`/.exec(text)?.[1];
    if (!title || !pkgName) throw new Error(`Cannot parse plugin index entry: ${text.slice(0, 80)}`);
    return { title, pkgName, text };
  });
}
