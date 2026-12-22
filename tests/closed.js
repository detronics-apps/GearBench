import assert from 'node:assert/strict';
import { volumeOf } from '../js/solid.js';

/** Every edge used once each way: closed, no gaps, nothing facing the wrong way. */
export function closed(t, name) {
  assert.ok(t.length > 0 && t.length % 9 === 0, `${name}: ${t.length}`);
  assert.ok(t.every(Number.isFinite), `${name}: not a number`);
  const edges = new Map();
  // Corners get numbers, so an edge is one number too: plus one way, minus the other.
  const corners = new Map();
  const at = (i) => {
    const k = `${Math.round(t[i] * 1e5)},${Math.round(t[i + 1] * 1e5)},${Math.round(t[i + 2] * 1e5)}`;
    if (!corners.has(k)) corners.set(k, corners.size);
    return corners.get(k);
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
