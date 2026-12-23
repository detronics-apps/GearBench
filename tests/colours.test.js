import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = readdirSync(new URL('../css', import.meta.url)).map((f) => read(`css/${f}`)).join('\n');
const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('every colour a drawing asks for is a token, on its own, so it can be put in a file', () => {
  // The exporter swaps each token for its value. A fallback inside a fallback
  // got past it, and every picture of a shaft failed until 2.2.0.
  const files = ['js/ui', 'js/ui/tools'].flatMap((dir) => readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`));
  assert.ok(files.length > 10 && defined.size > 20);
  // Names put together while running (`--plane-${n}`) are left to the exporter's own check.
  const wrong = files.flatMap((file) => [...read(file).replace(/^\s*\*.*$/gm, '').matchAll(/var\((--[\w-]+)([^)$]*)\)/g)]
    .filter(([, name, rest]) => rest.trim() || !defined.has(name)).map(([all]) => `${file}: ${all}`));
  assert.deepEqual(wrong, []);
});
