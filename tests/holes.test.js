import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  spotsOf, roomOn, metalBeside, biggest, possible, sideProblems, suggestHoles, suggestPin, suggestHandle, suggestDowels, dowelTorque, pinLengths, pinLength, pinSize, PIN_STOCK, gramsOf, labelOf, RIM, PIN_PLAY,
} from '../js/holes.js';
import { gearGeometry } from '../js/gearmath.js';
import { gearOutline } from '../js/involute.js';
import { materialOf } from '../js/strength.js';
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
  assert.equal(said(hole(), pin()), 'error: The pin runs into the 6 holes. Make it smaller, or move it.', 'said once, not by both');
  // Room to stand, but too near for the metal round the hole.
  assert.match(said(hole(), pin({ r: 26.5 })), /^warn: Only 1\.0 mm is left between the pin and the 6 holes\. Under 2 mm/);
  assert.equal(said(pin(), pin({ start: 40 })), '');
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
    if (handle) assert.deepEqual(sideProblems([...(holes ? [holes] : []), handle], room), [], name);
  }
  assert.equal(suggestHoles(roomOn(gear(12, 1), { type: 'plain', diameter: 8 })), null);
  assert.equal(suggestPin(roomOn(gear(12, 1), { type: 'plain', diameter: 8 })), null);
  const big = roomOn(gear(60), bore);
  assert.ok(suggestHoles(big).count >= 4 && suggestHoles(big).d > 15);
});

test('loose pins give in one of three ways, whichever is first', () => {
  const p = { stock: 'rod', d: 6, r: 20, count: 3, gap: 0, depth: 10 };
  // No gap and thin plastic: the pin tilts and crushes both holes. Johansen: 0.414 · crush · d · t.
  const weak = dowelTorque({ ...p, depth: 3 }, 'steel', 'pla');
  const { crush } = materialOf('pla');
  assert.equal(weak.by, 'crush');
  near(weak.torque, ((Math.SQRT2 - 1) * crush * 6 * 3 * 3 * 20) / 1000, 1e-9);
  // Deep in plastic it bends instead: √(2 · M · crush · d), with M = 140 · π · 6³ / 32 = 2969 N·mm.
  const deep = dowelTorque({ ...p, depth: 40 }, 'steel', 'pla');
  assert.equal(deep.by, 'bend');
  near(deep.torque, (Math.sqrt(2 * ((140 * Math.PI * 216) / 32) * crush * 6) * 3 * 20) / 1000, 1e-9);
  // Across a wide gap that push has a long arm: F · gap / 2 = M, near enough.
  const far = dowelTorque({ ...p, gap: 100, depth: 40 }, 'steel', 'steel');
  near(far.torque / (((140 * Math.PI * 216) / 32 / 50) * 0.06), 1, 0.02);
  // Hard against each other in steel it is sheared: 140 · 0.577 · 28.27 · 3/4 = 1713 N each.
  const tight = dowelTorque({ ...p, d: 6, depth: 40 }, 'hardened', 'hardened');
  assert.ok(tight.torque <= (140 * 0.577 * (Math.PI * 9) * 0.75 * 0.06) + 1e-9);
  // The same whichever gear is asked, since the pins belong to neither.
  assert.deepEqual(dowelTorque(p, 'steel', 'nylon'), dowelTorque(p, 'nylon', 'steel'));
  let last = Infinity;
  for (const gap of [0, 1, 5, 20, 100]) { const { torque } = dowelTorque({ ...p, gap }, 'steel', 'steel'); assert.ok(torque > 0 && torque < last); last = torque; }
  // Filament is the weak one, even between steel gears, and a hardened pin the strong one.
  const [dowel, rod, filament] = ['dowel', 'rod', 'filament'].map((stock) => dowelTorque({ ...p, gap: 5, stock }, 'steel', 'steel').torque);
  assert.ok(dowel > rod && rod > filament * 5, [dowel, rod, filament].join());
});

test('dowel pins come in the sizes that are sold, rod and filament are cut to length', () => {
  assert.deepEqual([0.1, 2, 2.4, 5.9, 7.99, 13, 1000].map((d) => pinSize(d)), [2, 2, 2, 5, 6, 12, 20]);
  assert.deepEqual([1, 3.9, 5, 99].map((d) => pinSize(d, 'rod')), [2, 3, 5, 12]);
  assert.deepEqual([1, 2.85, 9].map((d) => pinSize(d, 'filament')), [1.75, 2.85, 2.85]);
  assert.equal(pinLength({ d: 4 }, 45), 40);
  assert.deepEqual(pinLengths({ d: 2.5 }, 9), [6, 8]);
  assert.equal(pinLength({ d: 16 }, 30), 0, 'none that short');
  assert.equal(pinLength({ d: 4, stock: 'rod' }, 45.26), 45.2);
  assert.equal(pinLength({ d: 4, stock: 'rod', length: 13.7 }, 45), 13.7);
  assert.equal(pinLength({ d: 4, stock: 'rod', length: 60 }, 45), 45, 'never sticking out');
  for (const { sizes, material } of Object.values(PIN_STOCK)) { assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b)); assert.ok(materialOf(material).id === material); }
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
const dowelsFor = (model, id = 'g3') => {
  const facts = sideFacts(boxOf(model), id);
  const [mate] = facts.mates;
  return suggestDowels(facts.room, mate.room, { into: mate.gear.id, gap: mate.gap, long: mate.long, clear: mate.clear, on: facts.all, under: mate.gear.features });
};
const holesIn = (box, id) => box.gears.find((g) => g.id === id).features;

test('pins that join nothing are not on the parts list, whatever length was set', () => {
  const lock = { kind: 'dowel', stock: 'rod', d: 3, r: 11.5, count: 3, start: 0, into: 'g1', length: 28 };
  const model = stacked([lock]);
  const box = boxOf(model);
  assert.ok(box.dowels[0].idle && !box.dowels[0].length);
  assert.ok(!partsList(model, box).some((row) => row.kind === 'dowel'));
  assert.ok(partsList(stacked([{ ...lock, into: 'g2' }]), boxOf(stacked([{ ...lock, into: 'g2' }]))).some((row) => row.kind === 'dowel'));
});

test('loose pins belong to neither gear: both get the same holes, and nothing else', () => {
  const lock = dowelsFor(stacked([]));
  assert.ok(lock && lock.stock === 'dowel' && PIN_STOCK.dowel.sizes.includes(lock.d));
  const box = boxOf(stacked([lock]));
  const pick = ({ kind, d, r, count, start }) => ({ kind, d, r, count, start });
  const want = { kind: 'hole', d: lock.d + PIN_PLAY, r: lock.r, count: 3, start: lock.start };
  assert.deepEqual(holesIn(box, 'g3').map(pick), [want]);
  assert.deepEqual(holesIn(box, 'g2').map(pick), [want]);
  assert.ok(!box.problems.some((x) => x.side), JSON.stringify(box.problems.filter((x) => x.side)));
  // Asked from the other gear it comes to the same thing.
  const { into, ...same } = dowelsFor(stacked([]), 'g2');
  assert.deepEqual([into, same], ['g3', (({ into: _, ...rest }) => rest)(lock)]);

  // Neither solid grows by a hair: the pins are parts of their own.
  const model = stacked([lock]);
  const parts = assemblyOf(model, layoutTrain(model), box);
  for (const id of ['g2', 'g3']) {
    const t = parts.find((p) => p.nodeId === id).build();
    closed(t, id);
    let top = -Infinity; for (let i = 2; i < t.length; i += 3) top = Math.max(top, t[i]);
    near(top, 20);
  }
  const pins = parts.find((p) => p.kind === 'dowel');
  assert.equal(pins.print, false, 'bought, so not in the files to print');
  closed(pins.build(), 'pins');
  near(volumeOf(pins.build()), 3 * box.dowels[0].length * 32 * (lock.d / 2) ** 2 * Math.sin(Math.PI / 32), 1e-3);
});

test('the pins lie across the gap, as deep in one gear as in the other, and never stick out', () => {
  const lock = dowelsFor(stacked([]));
  const of = (over = {}, model = stacked([{ ...lock, ...over }])) => ({ box: boxOf(model), p: boxOf(model).dowels[0] });
  const { box, p } = of();
  const [a, b] = ['g2', 'g3'].map((id) => box.gears.find((g) => g.id === id));
  assert.deepEqual([p.gap, p.long], [b.z0 - a.z1, b.z1 - a.z0]);
  assert.equal(p.length, pinLengths(lock, p.long).at(-1), 'the longest there is that fits');
  near(a.z1 - p.z0, p.z1 - b.z0); near(p.depth, a.z1 - p.z0);
  const { p: short } = of({ length: 12 });
  assert.equal(short.length, 12); near(short.depth, (12 - short.gap) / 2);
  assert.equal(of({ length: 999 }).p.length, p.length, 'a length nobody sells is not used');
  // Rod goes flush with both gears, and filament has a thinner hole.
  const rod = of({ stock: 'rod' }).p;
  assert.deepEqual([rod.length, rod.depth, rod.z0, rod.z1], [45, 20, a.z0, b.z1]);
  const thread = of({ stock: 'filament', d: 1.75 });
  near(holesIn(thread.box, 'g2')[0].d, 1.95); near(holesIn(thread.box, 'g3')[0].d, 1.95);
  assert.match(partsList(stacked([{ ...lock, stock: 'filament', d: 1.75 }]), thread.box).find((row) => row.kind === 'dowel').name, /^Pin from filament/);
  // Where nothing thicker goes in, filament is what is offered.
  const small = { inner: 2, outer: 5.6, m: 0.5, depth: 1.1 };
  assert.equal(suggestDowels(small, small, { into: 'g2', long: 12, clear: 2 })?.stock, 'filament');

  // A thin gear is filled right up, and the rest goes into the thick one.
  const thin = of({}, updateNode(stacked([lock]), 'g2', { width: 6 }));
  const g2 = thin.box.gears.find((g) => g.id === 'g2');
  assert.ok(thin.p.z0 >= g2.z0 - 1e-9 && thin.p.z1 <= thin.box.gears.find((g) => g.id === 'g3').z1 + 1e-9);
  near(thin.p.depth, 6);

  assert.match(boxOf({ ...stacked([{ ...lock, d: 2 }]), box: { ...PRESETS.compound.build().box, clearance: 80 } }).problems.filter((x) => x.side).map((x) => x.text).join(), /do not reach: they are 20 mm long and the gap is 40/);
  // Taken off the shaft beside it, they say so, and leave no holes behind.
  const apart = boxOf(updateNode(stacked([{ ...lock, into: 'g4' }]), 'g3', {}));
  assert.deepEqual(holesIn(apart, 'g3'), []);
  assert.match(apart.problems.find((x) => x.side).text, /join nothing/);
  // Take that gear away and the pins to it go too.
  assert.deepEqual(removeNode(updateNode(stacked([]), 'g2', { features: [{ ...lock, into: 'g3' }] }), 'g3').nodes.find((n) => n.id === 'g2').features, []);
});

test('loose pins that are asked to do too much alone are pointed out, unless keys do the work', () => {
  const lock = { ...dowelsFor(stacked([])), d: 2 };
  const say = (model) => boxOf({ ...model, inputTorque: 60 }).problems.filter((p) => p.side && /pass on about/.test(p.text));
  assert.equal(say(stacked([lock])).length, 1);
  assert.match(say(stacked([lock]))[0].text, /would (bend|shear off|crush the holes)/);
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

test('a pin is checked against a chain that runs past it as well', () => {
  // The chain of a bicycle runs round the big ring, right beside the small one.
  const said = (over) => boxOf(updateNode(PRESETS.bicycle.build(), 'g2', { features: [pin({ side: 'top', height: 4, ...over })] })).problems.filter((p) => p.side).map((p) => p.text).join('\n');
  assert.match(said({ r: 50 }), /runs into Big ring/);
  assert.ok(!/the chain to/.test(said({ r: 50 })), 'inside the loop of the chain there is only the ring');
  // On the cogs the chain comes in past the bigger cog beside its own.
  const cog = boxOf(updateNode(PRESETS.bicycle.build(), 'g5', { features: [pin({ side: 'top', height: 10, r: 45 })] })).problems.filter((p) => p.side).map((p) => p.text).join('\n');
  assert.match(cog, /the chain to Fast cog/);
});

test('what is offered suits where the gear is: beside the box wall, or with no box at all', () => {
  const shut = boxOf(PRESETS.simple.build());
  const facts = sideFacts(shut, 'g2');
  assert.ok(facts.shut && facts.tall > 0 && facts.tall < 50);
  const short = suggestPin(facts.room, facts.all, { side: facts.free, tall: facts.tall });
  assert.ok(!boxOf(updateNode(PRESETS.simple.build(), 'g2', { features: [short] })).problems.some((p) => p.side), 'a suggested pin clears the wall');
  assert.equal(sideFacts(shut, 'g2', { loose: true }).tall, Infinity);
  // Between its neighbour and the wall, the side with the most room is the one that is used.
  const { free, tall } = sideFacts(boxOf({ ...PRESETS.compound.build(), box: { mode: 'none' } }), 'g2');
  assert.deepEqual([free, tall], ['top', Infinity]);
});

test('it survives saving, scaling, and coming from anywhere', () => {
  const lock = { ...dowelsFor(stacked([])), length: 12, play: 0.1 };
  const model = stacked([hole({ r: 8, d: 2 }), lock]);
  const back = migrateTrain(JSON.parse(JSON.stringify(model)));
  assert.deepEqual(back.nodes.find((n) => n.id === 'g3').features, [hole({ r: 8, d: 2 }), lock]);
  const twice = scaleTrain(model, 2.2).nodes.find((n) => n.id === 'g3').features;
  near(twice[0].d, 4.4); near(twice[1].r, lock.r * 2.2);
  assert.equal(twice[1].d, pinSize(lock.d * 2.2), 'pins go to the next size down that is sold');
  assert.deepEqual(featuresFrom([null, 5, { kind: 'constructor', d: 4 }, { kind: 'hole', d: 'x' }, { kind: 'hole' }]), []);
  const [wild] = featuresFrom([{ kind: 'pin', d: 1e9, r: -4, count: 1e9, start: 1e9, side: 'x', height: 1e9, into: '__proto__', extra: 1 }]);
  assert.deepEqual(featuresFrom([{ kind: 'dowel', d: 4, into: '__proto__' }, { kind: 'dowel', d: 4 }]), [], 'a pin to nowhere');
  assert.deepEqual(featuresFrom([{ kind: 'dowel', stock: 'constructor', d: 1e9, into: 'g2' }])[0], { kind: 'dowel', stock: 'dowel', d: 20, r: 0, count: 1, start: 0, into: 'g2' });
  assert.deepEqual(wild, { kind: 'pin', d: 2000, r: 0, count: 60, start: 1e9 % 360, side: 'bottom', height: 2000 });
  assert.equal(featuresFrom(Array.from({ length: 99 }, () => hole())).length, 8);
  for (const nothing of [null, 'x', {}, 4]) assert.deepEqual(featuresFrom(nothing), []);
});

test('they are in the Single gear settings, the parts list, the DXF and the 3D files', () => {
  let model = stacked([dowelsFor(stacked([]))]);
  model = applyGearSettings(model, 'g4', { features: [pin({ side: 'top', r: 8, d: 2 })] });
  assert.equal(gearSettings(model, 'g3').features.length, 1);
  assert.equal(soloTrain({ ...gearSettings(model, 'g3') }).nodes[0].features.length, 1);
  const layout = layoutTrain(model);
  const box = boxOf(model);
  const list = partsList(model, box);
  assert.equal(list.filter((row) => row.kind === 'gear' && /3 holes Ø/.test(row.size)).length, 2, 'in both gears');
  const [steel] = list.filter((row) => row.kind === 'dowel');
  assert.deepEqual([steel.count, steel.make, steel.material], [3, false, 'Hardened steel']);
  assert.match(steel.size, /^Ø[\d.]+ × \d+ mm$/);

  const entities = trainEntities(model, layout, { steps: 4, featuresFor: (n) => box.gears.find((g) => g.id === n.id).features });
  assert.equal(entities.filter((e) => e.layer === DXF_LAYERS.pins.name).length, 1, 'only the pin that is part of a gear');
  assert.equal(entities.filter((e) => e.type === 'circle' && e.layer === DXF_LAYERS.bore.name).length, 6);

  const parts = assemblyOf(model, layout, box);
  assert.equal(parts.find((p) => p.nodeId === 'g4').flip, true, 'pins only at the top, so it is turned over to print');
  closed(parts.find((p) => p.nodeId === 'g3').build(true), 'g3 out of the train');
  const { geometry } = box.gears.find((g) => g.id === 'g3');
  assert.deepEqual(geometry.z, geometryOf(model, model.nodes.find((n) => n.id === 'g3')).z);
  assert.ok(widthOf(model, model.nodes.find((n) => n.id === 'g3')) > 0 && gearOutline(geometry).length > 0);
  assert.ok(updateShaft(model, 'g2', { d: 12 }));
});
