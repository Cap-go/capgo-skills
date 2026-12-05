import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIndexShards, parseIndexEntries, SHARD_PATTERN } from './plugin-index-shards.mjs';

const entry = (n, filler = 'x') => ({
  title: `Plugin ${n}`,
  pkgName: `@capgo/plugin-${n}`,
  text: `## Plugin ${n}\n\n- **Package**: \`@capgo/plugin-${n}\`\n- **Purpose**: ${filler}\n`,
});

test('packs entries into parts under the byte limit and maps every package', () => {
  const entries = Array.from({ length: 10 }, (_, i) => entry(i, 'y'.repeat(300)));
  const { index, shards } = buildIndexShards({ intro: '# Index\n\n', entries, maxBytes: 1000 });
  assert.ok(shards.length > 1);
  for (const shard of shards) {
    assert.match(shard.name, SHARD_PATTERN);
    assert.ok(Buffer.byteLength(shard.content) < 1300);
  }
  for (const e of entries) {
    const row = index.split('\n').find((line) => line.includes(`\`${e.pkgName}\``));
    const part = /\((capgo-plugin-index-part-\d+\.md)\)/.exec(row)[1];
    assert.ok(shards.find((s) => s.name === part).content.includes(e.text));
  }
});

test('round-trips a single-file index', () => {
  const entries = [entry(1), entry(2)];
  const md = `# Index\n\n## Plugins\n\n${entries.map((e) => e.text).join('\n')}`;
  assert.deepEqual(parseIndexEntries(md), entries);
});

test('rejects an entry larger than one part', () => {
  assert.throws(() => buildIndexShards({ intro: '', entries: [entry(1, 'z'.repeat(2000))], maxBytes: 1000 }), /exceeds/);
});
