import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  gearSolid, tube, keySolid, bandSolid, block, circleLoop, volumeOf, stlBinary, twistAt,
} from '../js/solid.js';
import { gearGeometry, grooveOf } from '../js/gearmath.js';
import { pathRound, pointsOn } from '../js/loop.js';
import { sprocketGeometry } from '../js/sprocket.js';
import { gearOutline, rimRadius } from '../js/involute.js';
import { closed } from './closed.js';
import { boreOutline } from '../js/bore.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const area = (loop) => Math.abs(loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2);

const bores = {
  none: null,
  plain: boreOutline({ type: 'plain', diameter: 8 }),
  keyway: boreOutline({ type: 'keyway', diameter: 8 }),
  keyway2: boreOutline({ type: 'keyway2', diameter: 8 }),
  spline: boreOutline({ type: 'spline', diameter: 11, majorDiameter: 14, slotWidth: 3, count: 6 }),
};
const gear = (z, helix = 'spur', betaDeg = 0, extra = {}) => ({ ...gearGeometry({ m: 2, z, ...extra }), helix, betaDeg });

test('a spur gear is closed and holds its area times its width', () => {
  for (const z of [12, 18, 40, 97]) for (const [name, bore] of Object.entries(bores)) {
    const g = gear(z);
    const t = gearSolid(g, { width: 10, bore, fine: true });
    closed(t, `${z} ${name}`);
    const outline = gearOutline(g, { flankSteps: 14, tipSteps: 4, rootSteps: 6 });
    near(volumeOf(t), (area(outline) - (bore ? area(bore) : 0)) * 10, 0.05);
  }
});

test('a helical gear holds as much as a straight one, and really turns', () => {
  for (const helix of ['helical', 'double']) for (const hand of [1, -1]) {
    const g = gear(24, helix, 20);
    const t = gearSolid(g, { width: 20, hand, bore: bores.keyway, fine: true });
    closed(t, helix);
    near(volumeOf(t) / volumeOf(gearSolid(gear(24), { width: 20, bore: bores.keyway, fine: true })), 1, 0.004);
    const twist = twistAt(g, 20, hand);
    // End to end the whole way; a herringbone comes back to where it began.
    near(twist(20) - twist(0), helix === 'double' ? 0 : (hand * 20 * Math.tan((20 * Math.PI) / 180)) / g.r, 1e-12);
    assert.ok(Math.abs(twist(10) - twist(0)) > 0.05);
  }
});

test('a groove round the middle keeps a gear closed and takes out what it should', () => {
  for (const z of [12, 24, 61]) for (const internal of [false, true]) for (const groove of ['square', 'vee']) for (const grooveW of [0, 3]) for (const fine of [true, false]) {
    if (internal && z < 40) continue;
    const plain = { ...gear(z, 'double', 20, { internal }), mn: 2 };
    const g = { ...plain, groove, grooveW };
    const [whole, cut] = [plain, g].map((x) => gearSolid(x, { width: 24, bore: internal ? null : bores.keyway, fine }));
    closed(cut, `${z} ${groove} ${grooveW} ${internal ? 'ring' : ''}`);
    // The teeth are gone from the groove: all of them from a square one, about half from a V.
    const outline = gearOutline(g, fine ? { flankSteps: 14, tipSteps: 4, rootSteps: 6 } : { flankSteps: 6, tipSteps: 2, rootSteps: 3 });
    const teeth = Math.abs(area(outline) - Math.PI * g.rf ** 2) * grooveOf(g, 24).width;
    const gone = (volumeOf(whole) - volumeOf(cut)) / teeth;
    if (groove === 'square') near(gone, 1, 0.12); else assert.ok(gone > 0.35 && gone < 0.75, `${gone}`);
  }
});

test('a V is 45° unless you say otherwise, and only then prints without support', () => {
  const g = { ...gear(24, 'double', 20), mn: 2 };
  assert.equal(grooveOf(g, 20), null);
  const v = grooveOf({ ...g, groove: 'vee' }, 20);
  near(v.width, 9);
  near(v.depth, 4.5);
  assert.ok(v.prints);
  assert.ok(!grooveOf({ ...g, groove: 'vee', grooveW: 4 }, 20).prints);
  assert.ok(!grooveOf({ ...g, groove: 'square' }, 20).prints);
  // It never eats the whole gear, and only a double helical gear has one.
  near(grooveOf({ ...g, groove: 'vee' }, 10).width, 6);
  assert.equal(grooveOf({ ...g, helix: 'helical', groove: 'vee' }, 20), null);
});

test('rings, sprockets and shifted gears are closed too', () => {
  const ring = gear(60, 'spur', 0, { internal: true });
  const t = gearSolid(ring, { width: 12, fine: true });
  closed(t, 'ring');
  assert.ok(volumeOf(t) < Math.PI * rimRadius(ring) ** 2 * 12 - Math.PI * ring.ra ** 2 * 12);
  for (const z of [9, 11, 46]) closed(gearSolid(sprocketGeometry('bike', z), { width: 2.2, bore: z > 9 ? bores.plain : null }), `sprocket ${z}`);
  closed(gearSolid(gear(11, 'spur', 0, { x: 0.4 }), { width: 10, bore: bores.plain }), 'shifted');
  // A hole too big for the gear is left out, rather than turning it inside out.
  closed(gearSolid(gear(12), { width: 10, bore: circleLoop(40) }), 'too big a hole');
});

test('tubes, keys and belts are closed and the right size', () => {
  const sides = (r) => 32 * r * r * Math.sin(Math.PI / 32);
  closed(tube(2, 7, 10, 4), 'tube');
  near(volumeOf(tube(2, 7, 10, 4)), (sides(10) - sides(4)) * 5, 1e-6);
  near(volumeOf(tube(0, 5, 10)), sides(10) * 5, 1e-6);
  const key = keySolid({ d: 20, width: 6, height: 6, depth: 3.5, z0: 0, z1: 25 });
  closed(key, 'key');
  near(volumeOf(key), 6 * 6 * 25, 1e-6);
  const wheels = [{ x: 0, y: 0, r: 30, s: 1 }, { x: 100, y: 40, r: 12, s: 1 }];
  const pushed = [wheels[0], { x: 60, y: -10, r: 10, s: -1 }, wheels[1]];
  for (const list of [wheels, pushed]) for (const slant of [0, 12]) {
    closed(bandSolid(pointsOn(pathRound(list)), { ...wheels[0], z: 0 }, { ...wheels[1], z: slant }, { thick: 3, width: 8 }), 'belt');
  }
});

test('a flat plate keeps every hole', () => {
  const plate = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
  const holes = [circleLoop(8, 48, 20, 30), circleLoop(12, 48, 50, 30), circleLoop(5, 48, 80, 30), circleLoop(4, 48, 50, 10)];
  const t = block(plate, 0, 5, holes);
  closed(t, 'plate');
  near(volumeOf(t), (6000 - holes.reduce((s, h) => s + area(h), 0)) * 5, 1e-6);
});

test('the STL says how many triangles it has and has them', () => {
  const t = tube(0, 5, 10, 4);
  const bytes = stlBinary(t, 'Räd → 1');
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(80, true), t.length / 9);
  assert.equal(bytes.length, 84 + (t.length / 9) * 50);
  assert.ok(!new TextDecoder().decode(bytes.slice(0, 80)).startsWith('solid'));
  near(view.getFloat32(84 + 12, true), t[0], 1e-5);
});
