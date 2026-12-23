import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
// Installed phones only receive a release when every one of these agrees.
test('one release version is used across the app, service worker, page and tests', async () => {
  const files = { 'app.js': 4, 'sw.js': 1, 'index.html': 2, 'tests/browser-stress.cjs': 1 };
  const found = new Set();
  for (const [name, count] of Object.entries(files)) {
    const versions = (await read(name)).match(/\b20\d\d\.\d\d?\.\d\d?\.\d+\b/g) || [];
    assert.ok(versions.length >= count, `${name}: expected ${count} version references, found ${versions.length}`);
    versions.forEach((v) => found.add(v));
  }
  assert.equal(found.size, 1, `Mixed versions: ${[...found].join(', ')}`);
});
