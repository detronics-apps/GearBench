import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  spotsOf, roomOn, metalBeside, biggest, possible, sideProblems, suggestHoles, suggestPin, suggestHandle, suggestLock, pinTorque, gramsOf, labelOf, RIM, PIN_PLAY,
} from '../js/holes.js';
import { gearGeometry } from '../js/gearmath.js';
import { gearOutline } from '../js/involute.js';
import { boreOutline } from '../js/bore.js';
import { gearSolid, volumeOf } from '../js/solid.js';
import { closed } from './closed.js';
import { PRESETS, solveTrain, updateNode, updateShaft, removeNode, migrateTrain, scaleTrain, featuresFrom, geometryOf, widthOf } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf, sideFacts, gearSettings, applyGearSettings, soloTrain } from '../js/gearbox.js';
import { partsList } from '../js/parts.js';
import { trainEntities, DXF_LAYERS } from '../js/dxf.js';
import { assemblyOf } from '../js/assembly.js';
import { outlineFor } from '../js/ui/gear-svg.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
const bore = { type: 'plain', diameter: 10 };
const gear = (z, m = 2) => gearGeometry({ m, z });
const hole = (over = {}) => ({ kind: 'hole', d: 6, r: 20, count: 6, start: 0, ...over });
const pin = (over = {}) => ({ kind: 'pin', d: 5, r: 20, count: 1, start: 0, side: 'bottom', height: 8, ...over });

test('the first one is at the top, and the rest go round clockwise', () => {
  const spots = spotsOf(hole({ count: 4, r: 10 }));
  near(spots[0].x, 0); near(spots[0].y, 10);
  near(spots[1].x, 10); near(spots[1].y, 0);
  near(spotsOf(hole({ count: 1, r: 10, start: 90 }))[0].x, 10);
});

test('the metal beside a pattern is measured to all four things it can meet', () => {
  // Module 2, 40 teeth: roots at 37.5 mm. Holes of 6 at 20 mm, six of them, are 20 apart.
  const room = roomOn(gear(40), bore);
  assert.deepEqual([room.inner, room.outer], [5, 37.5]);
  const left = Object.fromEntries(metalBeside(hole(), room).map((x) => [x.by, x.left]));
  near(left.bore, 12); near(left.rim, 14.5); near(left.self, 14);
  // A pin at the same place on the other side is no neighbour of a pin, but it is of a hole.
  assert.ok(!metalBeside(pin(), room, [pin({ side: 'top' })]).some((x) => x.by === 'other'));
  near(metalBeside(hole({ count: 1 }), room, [pin({ start: 180 })]).find((x) => x.by === 'other').left, 40 - 5.5);
  assert.equal(roomOn(gear(40)).inner, 0, 'a gear with no hole is flat to its middle');
  assert.ok(roomOn(gear(40), { type: 'keyway', diameter: 10 }).inner > 5, 'a key slot takes room too');
});

test('the biggest that fits does fit, and a hair more does not', () => {
  const room = roomOn(gear(40), bore);
  for (const f of [hole(), hole({ r: 30 }), hole({ r: 9 }), hole({ count: 20 }), hole({ count: 1 }), pin({ r: 34 })]) {
    const { d, by } = biggest(f, room);
    assert.ok(d > 0 && by.length > 3);
    assert.ok(!sideProblems([{ ...f, d: d - 0.01 }], room).some((p) => p.level === 'error' || /is left between/.test(p.text)), `${labelOf(f)} at ${d}`);
    if (f.kind === 'hole') assert.ok(sideProblems([{ ...f, d: d + 0.05 }], room).some((p) => /is left between/.test(p.text)), `${labelOf(f)} at ${d}`);
  }
});

test('it says what is wrong: through the teeth, into each other, or a thin rim', () => {
  const room = roomOn(gear(40), bore);
  const said = (...list) => sideProblems(list, room).map((p) => `${p.level}: ${p.text}`).join('\n');
  assert.match(said(hole({ r: 35 })), /error: The 6 holes run into the roots of the teeth/);
  assert.match(said(hole({ count: 30 })), /error: The 30 holes run into each other/);
  assert.match(said(hole({ r: 7 })), /error: .* the shaft hole/);
  assert.match(said(hole(), pin()), /something else/);
  assert.match(said(hole({ r: 31 })), /warn: .*rim of 3\.5 mm/);
  assert.equal(said(hole()), '');
  assert.equal(RIM * room.depth, 1.2 * 4.5);
});

test('what it suggests always fits, and says so when nothing does', () => {
  for (const z of [12, 17, 25, 40, 90, 200]) for (const m of [0.5, 1, 2, 6]) for (const d of [3, 10, 30]) {
    const g = gear(z, m);
    const room = roomOn(g, { type: 'keyway', diameter: d });
    const name = `${z} teeth, module ${m}, hole ${d}`;
    const holes = suggestHoles(room);
    if (holes) assert.deepEqual(sideProblems([holes], room), [], name);
    const handle = suggestHandle(room, holes ? [holes] : []);
    if (handle) assert.deepEqual(sideProblems([...(holes ? [holes] : []), handle], room).filter((p) => p.level === 'error'), [], name);
  }
  assert.equal(suggestHoles(roomOn(gear(12, 1), { type: 'plain', diameter: 8 })), null);
  assert.equal(suggestPin(roomOn(gear(12, 1), { type: 'plain', diameter: 8 })), null);
  const big = roomOn(gear(60), bore);
  assert.ok(suggestHoles(big).count >= 4 && suggestHoles(big).d > 15);
});

test('pins give at the foot, across, or in the hole, whichever is first', () => {
  // By hand, steel on steel: 6 mm pin, 5 mm gap, 6 mm deep, so the push is 8 mm out.
  // Bending: 140 · π · 6³ / 32 / 8 = 371 N. Three of them 20 mm out: 371 × 3 × 0.02 = 22.3 N·m.
  const f = pin({ d: 6, count: 3, gap: 5, depth: 6 });
  const { torque, by, arm } = pinTorque(f, 'steel', 'steel');
  assert.equal(by, 'bend'); assert.equal(arm, 8);
  near(torque, (140 * Math.PI * 216) / 32 / 8 * 3 * 0.02, 1e-9);
  // Hard against each other a short thick pin crushes the hole, sooner in plastic.
  assert.equal(pinTorque({ ...f, gap: 0, depth: 1 }, 'steel', 'pla').by, 'crush');
  assert.ok(pinTorque({ ...f, gap: 0 }, 'steel', 'steel').torque > torque);
});

test('a gear weighs what it is made of, less its holes', () => {
  const g = gear(40);
  const plain = gramsOf(g, { width: 10, bore, material: 'steel' });
  // About a disc of the pitch circle: π · 40² · 10 mm³ of steel, less the hole.
  near(plain / (((Math.PI * (40 ** 2 - 5 ** 2) * 10) / 1000) * 7.85), 1, 0.05);
  near(plain - gramsOf(g, { width: 10, bore, material: 'steel', features: [hole()] }), (6 * Math.PI * 9 * 10 / 1000) * 7.85, 1e-9);
  near(gramsOf(g, { width: 10, bore, material: 'pla', features: [pin()] }) - gramsOf(g, { width: 10, bore, material: 'pla' }), (Math.PI * 6.25 * 8 / 1000) * 1.24, 1e-9);
});

test('more play between the teeth is drawn, not only in the files', () => {
  // Outlines are kept once drawn, and the play used to be missing from what they are kept under.
  assert.notEqual(outlineFor(gearGeometry({ m: 2, z: 20 })).path, outlineFor(gearGeometry({ m: 2, z: 20, play: 1 })).path);
});

/* ------------------------------------------------------------- in 3D -- */

test('a gear with holes and pins is one closed skin that holds what it should', () => {
  const width = 10;
  const bores = [null, boreOutline({ type: 'keyway', diameter: 10 }), boreOutline({ type: 'hex', diameter: 10 })];
  const area = (d, sides) => (sides / 2) * (d / 2) ** 2 * Math.sin((2 * Math.PI) / sides);
  for (const z of [30, 61]) for (const b of bores) for (const fine of [false, true]) for (const helix of ['spur', 'double']) {
    const g = { ...gear(z), helix, betaDeg: helix === 'spur' ? 0 : 20, mn: 2 };
    const plain = volumeOf(gearSolid(g, { width, bore: b, fine }));
    for (const list of [
    [hole()], [pin({ height: 7 })], [pin({ side: 'top', height: 7 })],
    [hole({ d: 4 }), pin({ r: 13, d: 3, count: 3, start: 20 }), pin({ r: 13, d: 3, count: 3, start: 20, side: 'top' })],
    [hole({ d: 1.5, r: 21, count: 60 })],
    ]) {
    const name = `${z} ${helix} ${b?.length ?? 'solid'} ${list.map(labelOf)}`;
    const with_ = gearSolid(g, { width, bore: b, features: list, fine });
    closed(with_, name);
    const sides = Math.max(8, Math.min(fine ? 48 : 24, Math.round(1600 / list.reduce((n, f) => n + f.count, 0))));
    const change = list.reduce((sum, f) => sum + (f.kind === 'pin' ? f.height : -width) * f.count * area(f.d, sides), 0);
    near(volumeOf(with_) - plain, change, 1e-3 * plain);
    }
  }
});

test('what cannot be made is left out of the 3D gear, which stays closed', () => {
  const g = gear(30);
  const b = boreOutline({ type: 'keyway', diameter: 10 });
  const plain = volumeOf(gearSolid(g, { width: 10, bore: b }));
  for (const f of [hole({ r: 27 }), hole({ r: 5 }), hole({ count: 60 }), hole({ d: 500, count: 1 }), pin({ r: 0 })]) {
    const t = gearSolid(g, { width: 10, bore: b, features: [f] });
    closed(t, labelOf(f));
    near(volumeOf(t), plain, plain * 1e-3);
  }
  assert.ok(!possible(hole({ r: 27 }), roomOn(g)));
});

/* ---------------------------------------------------------- on a train -- */

const stacked = (features, fix = 'plain') => {
  let model = PRESETS.compound.build();
  for (const id of ['g2', 'g3']) model = updateNode(model, id, { fix: { type: fix } });
  return updateNode(model, 'g3', { features });
};
/** The small one of the two on the counter shaft carries the pins: a big gear has room for holes. */
const lockOf = (model, id = 'g3') => {
  const facts = sideFacts(boxOf(model), id);
  const [mate] = facts.mates;
  return suggestLock(facts.room, mate.room, { into: mate.gear.id, width: mate.gear.width, clear: mate.clear, side: mate.side, on: facts.all, under: mate.gear.features });
};

test('pins into the next gear cut their own holes there, with play, and follow every change', () => {
  let model = stacked([]);
  const lock = lockOf(model);
  assert.equal(lock.into, 'g2');
  assert.equal(lockOf(stacked([]), 'g2'), null, 'holes in the small one would leave no rim under its teeth');
  model = updateNode(model, 'g3', { features: [lock] });
  const box = boxOf(model);
  const [a, b] = ['g3', 'g2'].map((id) => box.gears.find((g) => g.id === id));
  const [p] = a.features;
  const [h] = b.features;
  near(h.d, lock.d + PIN_PLAY);
  assert.deepEqual([h.r, h.count, h.start, h.from], [lock.r, 3, lock.start, 'g3']);
  // As long as the gap and as deep as asked.
  near(p.gap, Math.min(Math.abs(b.z0 - a.z1), Math.abs(a.z0 - b.z1)));
  near(p.height, p.gap + p.depth);
  assert.ok(!box.problems.some((x) => x.side && x.level === 'error'), JSON.stringify(box.problems));

  const wider = boxOf(updateNode(model, 'g3', { features: [{ ...lock, count: 4, play: 0 }] })).gears.find((g) => g.id === 'g2').features[0];
  assert.deepEqual([wider.count, wider.d], [4, lock.d]);
  // Take that gear away and the pins that went into it go too.
  const other = updateNode(model, 'g2', { features: [pin({ into: 'g3' })] });
  assert.deepEqual(removeNode(other, 'g3').nodes.find((n) => n.id === 'g2').features, []);
});

test('pins that are asked to do too much alone are pointed out, unless keys do the work', () => {
  const lock = { ...lockOf(stacked([])), d: 1 };
  const strong = { inputTorque: 60 };
  const say = (model) => boxOf({ ...model, ...strong }).problems.filter((p) => p.side && /pass(es)? on about/.test(p.text));
  assert.equal(say(stacked([lock])).length, 1);
  assert.match(say(stacked([lock]))[0].text, /break off|shear off|crush/);
  assert.equal(say(stacked([lock], 'keyway')).length, 0);
});

test('a pin is checked against everything it meets on its way round', () => {
  const said = (model) => boxOf(model).problems.filter((p) => p.side).map((p) => p.text).join('\n');
  const flat = PRESETS.simple.build();
  // 200 mm out of the side of a gear in a box ends up through the wall.
  assert.match(said(updateNode(flat, 'g2', { features: [pin({ height: 200 })] })), /into the wall of the box/);
  assert.ok(!/wall/.test(said({ ...updateNode(flat, 'g2', { features: [pin({ height: 200 })] }), box: { ...flat.box, mode: 'none' } })), 'with no box there is no wall');
  // Beside the other gear on its shaft, without going into it.
  const open = { ...stacked([]), box: { ...flat.box, mode: 'none' } };
  const [mate] = sideFacts(boxOf(open), 'g2').mates;
  assert.match(said(updateNode(open, 'g2', { features: [pin({ side: mate.side, r: 8, d: 2, height: 9 })] })), /run(s)? into/);
});

test('it survives saving, scaling, and coming from anywhere', () => {
  const lock = lockOf(stacked([]));
  const model = stacked([hole({ r: 8, d: 2 }), lock]);
  const back = migrateTrain(JSON.parse(JSON.stringify(model)));
  assert.deepEqual(back.nodes.find((n) => n.id === 'g3').features, [hole({ r: 8, d: 2 }), lock]);
  near(scaleTrain(model, 2).nodes.find((n) => n.id === 'g3').features[1].d, lock.d * 2);
  assert.deepEqual(featuresFrom([null, 5, { kind: 'constructor', d: 4 }, { kind: 'hole', d: 'x' }, { kind: 'hole' }]), []);
  const [wild] = featuresFrom([{ kind: 'pin', d: 1e9, r: -4, count: 1e9, start: 1e9, side: 'x', height: 1e9, into: '__proto__', extra: 1 }]);
  assert.deepEqual(wild, { kind: 'pin', d: 2000, r: 0, count: 60, start: 1e9 % 360, side: 'bottom', height: 2000 });
  assert.equal(featuresFrom(Array.from({ length: 99 }, () => hole())).length, 8);
  for (const nothing of [null, 'x', {}, 4]) assert.deepEqual(featuresFrom(nothing), []);
});

test('they are in the Single gear settings, the parts list, the DXF and the 3D files', () => {
  let model = stacked([lockOf(stacked([]))]);
  model = applyGearSettings(model, 'g4', { features: [pin({ side: 'top', r: 8, d: 2 })] });
  assert.equal(gearSettings(model, 'g3').features.length, 1);
  assert.equal(soloTrain({ ...gearSettings(model, 'g3') }).nodes[0].features.length, 1);
  const layout = layoutTrain(model);
  const box = boxOf(model);
  const list = partsList(model, box);
  assert.ok(list.some((row) => row.kind === 'gear' && /3 pins Ø/.test(row.size)) && list.some((row) => /3 holes Ø/.test(row.size)));

  const entities = trainEntities(model, layout, { steps: 4, featuresFor: (n) => box.gears.find((g) => g.id === n.id).features });
  assert.equal(entities.filter((e) => e.layer === DXF_LAYERS.pins.name).length, 4);
  assert.equal(entities.filter((e) => e.type === 'circle' && e.layer === DXF_LAYERS.bore.name).length, 3);

  const parts = assemblyOf(model, layout, box);
  assert.equal(parts.find((p) => p.nodeId === 'g4').flip, true, 'pins only at the top, so it is turned over to print');
  closed(parts.find((p) => p.nodeId === 'g3').build(true), 'g3 out of the train');
  const { geometry } = box.gears.find((g) => g.id === 'g3');
  assert.deepEqual(geometry.z, geometryOf(model, model.nodes.find((n) => n.id === 'g3')).z);
  assert.ok(widthOf(model, model.nodes.find((n) => n.id === 'g3')) > 0 && gearOutline(geometry).length > 0);
  assert.ok(updateShaft(model, 'g2', { d: 12 }));
});
