import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapOutline } from '../js/wrap.js';
import { createTrain, PRESETS, addGear, updateNode, solveTrain, scaleTrain, migrateTrain } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';

const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
// The bare wall: screws, feet and a flange on it have tests of their own.
const wrap = (model, base = null) => ({ ...model, box: { ...model.box, mode: 'wrap', base, screws: undefined, feet: undefined, split: undefined } });
const area = (loop) => loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0) / 2;
const toSegment = (p, a, b) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const toLoop = (p, loop) => Math.min(...loop.map((a, i) => toSegment(p, a, loop[(i + 1) % loop.length])));
const sharpest = (loop) => Math.max(...loop.map((p, i) => {
  const a = loop[(i + loop.length - 1) % loop.length];
  const b = loop[(i + 1) % loop.length];
  const bend = Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(p.y - a.y, p.x - a.x));
  return Math.min(bend, 2 * Math.PI - bend);
}));

const belt = () => updateNode(addGear(createTrain(), 'g2', 'belt', { z: 20 }).model, 'g3', { distance: 160 });
const TRAINS = {
  // Round a corner a box is always a rectangle: see corner.test.js.
  ...Object.fromEntries(Object.entries(PRESETS).filter(([k]) => !['corner', 'worm'].includes(k)).map(([k, p]) => [k, p.build()])),
  belt: belt(),
  steep: updateNode(PRESETS.idler.build(), 'g3', { angle: 70 }),
};

test('one circle is a circle, and one inside another vanishes', () => {
  const [loop] = wrapOutline([{ x: 5, y: 0, r: 10 }, { x: 6, y: 0, r: 2 }, { x: 5, y: 0, r: 10 }], 30, 4);
  for (const p of loop) assert.ok(Math.abs(Math.hypot(p.x - 5, p.y) - 14) < 1e-9);
  assert.ok(Math.abs(area(loop) / (Math.PI * 196) - 1) < 0.001);
});

test('a gap closed in on every side is filled', () => {
  const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ x: 100 * Math.cos(k * Math.PI / 3), y: 100 * Math.sin(k * Math.PI / 3), r: 52 }));
  assert.equal(wrapOutline(ring, 5).length, 1);
});

for (const [name, model] of Object.entries(TRAINS)) {
  test(`${name}: shrink-wrap is one smooth line with an even gap and an even wall`, () => {
    const box = boxOf(wrap(model));
    const [inner, outer] = [box.side.inner, box.side.outer];
    assert.equal(inner.length, 1);
    assert.equal(outer.length, 1);
    for (const line of [inner[0], outer[0]]) {
      assert.ok(line.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
      assert.ok(sharpest(line) < 0.12, `no corners: ${sharpest(line)}`);
    }
    for (const p of outer[0]) assert.ok(Math.abs(toLoop(p, inner[0]) - box.wall) < 0.05, `wall ${toLoop(p, inner[0])}`);
    for (const g of box.gears) {
      const gap = toLoop(g, inner[0]) - g.r;
      assert.ok(gap > box.clearance - 0.05, `${g.id} gap ${gap}`);
    }
    const xs = outer[0].map((p) => p.x);
    const ys = outer[0].map((p) => p.y);
    assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - box.size.length) < 0.1);
    assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - box.size.height) < 0.1);
    assert.ok(area(outer[0]) < box.size.length * box.size.height, 'smaller than the rectangle');
  });

  test(`${name}: a base is flat, as wide as the box, and as far down as asked`, () => {
    const plain = boxOf(wrap(model));
    const box = boxOf(wrap(model, 15));
    assert.ok(Math.abs(box.size.height - plain.size.height - 15) < 1e-9);
    assert.deepEqual(box.side.inner, plain.side.inner, 'the hollow does not change');
    const [a, b] = box.side.outer[0].slice(-2);
    assert.equal(a.y, b.y);
    assert.ok(Math.abs(a.y - box.outer.y0) < 1e-9);
    assert.ok(Math.abs(b.x - a.x - box.size.length) < 0.1);
    assert.ok(area(box.side.outer[0]) > area(plain.side.outer[0]));
    // At zero it is flat at the lowest gear, with the full wall under it.
    assert.equal(boxOf(wrap(model, 0)).size.height, plain.size.height);
  });
}

test('the base is saved, scales with the train, and only ever a real length', () => {
  assert.equal(migrateTrain(wrap(createTrain(), 15)).box.base, 15);
  assert.equal(migrateTrain(wrap(createTrain(), 0)).box.base, 0);
  assert.equal(migrateTrain(wrap(createTrain(), -3)).box.base, null);
  assert.equal(migrateTrain({ ...createTrain(), box: { mode: 'wrap', clearance: 8, wall: 6 } }).box.base, null);
  assert.equal(scaleTrain(wrap(createTrain(), 10), 0.5).box.base, 5);
});
