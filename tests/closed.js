import assert from 'node:assert/strict';
import { volumeOf } from '../js/solid.js';

/** Every edge used once each way: closed, no gaps, nothing facing the wrong way. */
export function closed(t, name) {
  assert.ok(t.length > 0 && t.length % 9 === 0, `${name}: ${t.length}`);
  assert.ok(t.every(Number.isFinite), `${name}: not a number`);
  const edges = new Map();
  // Corners get numbers, so an edge is one number too: plus one way, minus the other.
  // One map a height, and x and y side by side in one whole number: text keys took
  // most of the time the whole suite needs.
  const heights = new Map();
  let count = 0;
  const HALF = 2 ** 25;
  const at = (i) => {
    const [x, y, z] = [Math.round(t[i] * 1e5), Math.round(t[i + 1] * 1e5), Math.round(t[i + 2] * 1e5) + 0];
    let corners = heights.get(z);
    if (!corners) heights.set(z, corners = new Map());
    const k = Math.abs(x) < HALF && Math.abs(y) < HALF ? (x + HALF) * 2 * HALF + (y + HALF) : `${x + 0},${y + 0}`;
    let id = corners.get(k);
    if (id === undefined) { id = count; count += 1; corners.set(k, id); }
    return id;
  };
  for (let i = 0; i < t.length; i += 9) {
    const k = [at(i), at(i + 3), at(i + 6)];
    for (let e = 0; e < 3; e += 1) {
      const [a, b] = [k[e], k[(e + 1) % 3]];
      const id = Math.min(a, b) * 1e7 + Math.max(a, b);
      edges.set(id, (edges.get(id) || 0) + (a < b ? 1 : -1));
    }
  }
  let open = 0;
  for (const n of edges.values()) open += Math.abs(n);
  assert.equal(open, 0, `${name}: ${open} open edges`);
  assert.ok(volumeOf(t) > 0, `${name}: inside out`);
}
