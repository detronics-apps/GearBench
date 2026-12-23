import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, createTrain, migrateTrain, updateShaft, updateNode, addGear, scaleTrain } from '../js/train.js';
import { setRingHoles, ringMount, addStage } from '../js/stages.js';
import { makeSame } from '../js/copies.js';
import { workOut } from '../js/bench.js';
import { boreSpecOf, shaftOf } from '../js/gearbox.js';
import { MOTORS, motorOf, motorScrews, besideMotor } from '../js/motor.js';
import { resolveBore, boreOutline } from '../js/bore.js';
import { assemblyOf, reachOf } from '../js/assembly.js';
import { volumeOf } from '../js/solid.js';
import { shaftLoads, shaftDuty } from '../js/loads.js';
import { flatTorque } from '../js/shaft.js';
import { materialOf } from '../js/strength.js';
import { trainEntities } from '../js/dxf.js';
import { reportOf, buildSteps } from '../js/report.js';
import { upkeepOf } from '../js/upkeep.js';
import { planetaryTrain } from './fixtures.js';
import { closed } from './closed.js';

const near = (a, b, within = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= within, `${what} ${a} is not ${b}`);
const away = (p) => Math.hypot(p.x, p.y);
/** A simple train with a motor on its first shaft. */
const driven = (motor, box = {}, exit = 'top', model = createTrain()) => {
  const next = updateShaft(model, 'g1', { motor, exit });
  return { ...next, inputTorque: 0.2, box: { ...next.box, clearance: 5, wall: 5, ...box } };
};
const texts = (work) => work.problems.map((p) => p.text).join('\n');
const motorPart = (work) => work.box.shafts[0].design.parts.find((p) => p.kind === 'motor');

test('the sizes are those on the drawings of the makers', () => {
  // The holes of a NEMA motor are a standard: 26, 31 and 47.2 mm square.
  for (const [type, square] of [['nema14', 26], ['nema17', 31], ['nema23', 47.2]]) {
    const { spots, pilot, face } = motorOf({ type });
    assert.equal(spots.length, 4);
    near(Math.max(...spots.map((p) => p.x)) - Math.min(...spots.map((p) => p.x)), square, 1e-9, type);
    assert.ok(spots.every((p) => besideMotor({ face }, p) === 0), 'its screws are in its face');
    assert.ok(Math.min(...spots.map(away)) > pilot / 2 + 1, 'and clear of the rim in the middle');
  }
  const geared = motorOf({ type: 'gear37' });
  assert.equal(geared.spots.length, 6);
  for (const p of geared.spots) near(Math.hypot(p.x, p.y - 7), 15.5, 1e-9, 'round the middle of the motor, not of its shaft');
  assert.equal(motorOf({ type: 'nothing' }), null);
  assert.equal(motorOf(null), null);
  assert.equal(motorOf({ type: 'constructor' }), null);
});

test('turning a motor turns its holes with it, and the shaft stays where it is', () => {
  const [straight, turned] = [0, 90].map((turn) => motorOf({ type: 'gear37', turn }));
  straight.spots.forEach((p, i) => { near(turned.spots[i].x, -p.y); near(turned.spots[i].y, p.x); });
  assert.equal(turned.d, straight.d);
});

test('the shaft of the motor is the shaft: no bearings, and the hole fits it', () => {
  for (const type of Object.keys(MOTORS)) {
    const work = workOut(driven({ type }));
    const [shaft] = work.box.shafts;
    const { motor } = shaft;
    assert.equal(shaft.d, motor.d);
    assert.equal(shaft.design.parts.filter((p) => ['bearing', 'collar', 'stop', 'ring'].includes(p.kind)).length, 0);
    const bore = resolveBore(boreSpecOf(work.model.nodes[0], shaft));
    assert.equal(bore.type, motor.flat ? 'flat' : 'plain', type);
    if (motor.flat) {
      const ys = boreOutline(boreSpecOf(work.model.nodes[0], shaft)).map((p) => p.y);
      near(Math.max(...ys) - Math.min(...ys), motor.flat + bore.play, 0.02, 'over the flat, with a little play');
    }
    // The other shaft is an ordinary one.
    assert.equal(work.box.shafts[1].design.parts.filter((p) => p.kind === 'bearing').length, 2);
  }
});

test('it stands against the outside of the wall it is on, whichever that is', () => {
  for (const exit of ['top', 'bottom']) for (const mode of ['rect', 'wrap']) {
    const work = workOut(driven({ type: 'nema17' }, { mode }, exit));
    const { box } = work;
    const part = motorPart(work);
    assert.equal(part.side, exit);
    if (exit === 'top') near(part.z1, box.outer.z0); else near(part.z0, box.outer.z1);
    const { bounds } = { bounds: reachOf(box) };
    assert.ok(bounds.z0 <= part.z0 + 1e-6 && bounds.z1 >= part.z1 - 1e-6, 'the 3D view shows all of it');
    // Its holes are in that wall and in no other.
    assert.equal(box.fixings.length, 4);
    assert.ok(box.fixings.every((h) => h.side === exit));
  }
});

test('every solid is closed, for every motor, wall and shape, and the wall loses what the holes take', () => {
  for (const type of Object.keys(MOTORS)) for (const [mode, wall, exit] of [['rect', 5, 'top'], ['wrap', 3, 'bottom'], ['wrap', 12, 'top']]) {
    const what = `${type} ${mode} ${wall} ${exit}`;
    const { model, layout, box } = workOut(driven({ type, turn: 30 }, { mode, wall }, exit));
    const parts = assemblyOf(model, layout, box);
    for (const p of parts) closed(p.build(), `${what}: ${p.name}`);
    const own = parts.filter((p) => p.kind === 'motor');
    assert.ok(own.length >= 1 && own.every((p) => p.print === false && !p.angleKey), `${what}: you buy it, and it does not turn`);
    const [shaft] = box.shafts;
    const { motor } = shaft;
    const plate = parts.find((p) => p.name === (exit === 'top' ? 'Lid' : 'Box'));
    // The same box with a hole for the shaft alone.
    const bare = assemblyOf(model, layout, { ...box, fixings: [] }).find((p) => p.name === plate.name);
    const opening = motor.servo ? (motor.servo.caseLong + 0.4) * (motor.servo.caseWide + 0.4) : 0;
    near(volumeOf(bare.build()) - volumeOf(plate.build()), (opening + motor.spots.length * Math.PI * (motor.screw.hole / 2) ** 2) * wall, motor.spots.length * wall * 0.4, what);
  }
});

test('a screw goes into the motor as far as it may, and never touches the bottom', () => {
  for (const type of Object.keys(MOTORS)) for (let wall = 1; wall <= 30; wall += 0.5) {
    const motor = motorOf({ type });
    const s = motorScrews(motor, wall);
    if (s.through) { assert.equal(motor.deep, null); continue; }
    if (s.length === null) continue;
    assert.ok(s.length <= wall + motor.deep + 1e-9, `${type} ${wall}: ${s.length} is too long`);
    assert.ok(s.length - wall >= 1.4, `${type} ${wall}: ${s.length} hardly holds`);
  }
  assert.equal(motorScrews(motorOf({ type: 'nema17' }), 5).length, 8);
});

test('what does not go together is said', () => {
  assert.deepEqual(workOut(PRESETS.printer.build()).problems, [], 'the example is right');
  assert.match(texts(workOut(driven({ type: 'nema17' }, { clearance: 25 }))), /does not reach/);
  assert.match(texts(workOut(driven({ type: 'nema17', long: 100 }))), /run into the other side of the box/);
  assert.match(texts(workOut({ ...driven({ type: 'nema14' }), inputTorque: 3 })), /holds about 0\.07/);
  assert.match(texts(workOut(driven({ type: 'nema17' }, { clearance: 2 }))), /heads of the motor's screws/);
  assert.match(texts(workOut(driven({ type: 'nema17' }, { mode: 'none' }))), /nothing holds the motor/);
  assert.match(texts(workOut(driven({ type: 'nema14', turn: 45 }, { mode: 'wrap', base: 0, wall: 2 }, 'top', updateNode(updateNode(createTrain(), 'g1', { z: 10 }), 'g2', { z: 10 })))), /does not stand flat/);
  // A flat in a printed gear gives way first.
  const soft = driven({ type: 'gear25' });
  assert.match(texts(workOut({ ...soft, inputTorque: 5, defaults: { ...soft.defaults, material: 'pla' } })), /wear the hole in .* round/);
});

test('a flat passes on what its pressure adds up to', () => {
  // Added up in small steps: the pressure goes from nothing in the middle to the most at the edge.
  const [d, flat, width, { crush }] = [6, 5.4, 12, materialOf('steel')];
  const half = Math.sqrt((d / 2) ** 2 - (flat - d / 2) ** 2);
  let sum = 0;
  for (let i = 0; i < 1000; i += 1) { const x = ((i + 0.5) / 1000) * half; sum += crush * (x / half) * x * (half / 1000) * width; }
  const given = flatTorque(d, flat, width, 'steel');
  near(given, sum / 1000, given * 1e-3);
  assert.ok(flatTorque(d, 5.9, width, 'steel') < given, 'a smaller flat takes less');
  assert.ok(flatTorque(d, flat, width, 'pla') < given, 'and so does a softer gear');
});

test('the gear hangs on the motor, so further out bends its shaft more', () => {
  const duty = (clearance) => {
    const { model, box, result } = workOut(driven({ type: 'nema17', long: 60 }, { clearance }));
    return shaftDuty(box.shafts[0], shaftLoads(model, box, result)[box.shafts[0].id]);
  };
  const [close, far] = [duty(5), duty(20)];
  assert.ok(far.statics.moment > close.statics.moment * 1.3);
  near(far.bearings[0].radial, close.bearings[0].radial, 1e-6, 'the push itself is the same');
  assert.equal(close.hours, Infinity);
});

test('only what you turn can have a motor, and it goes when something else is driven', () => {
  const both = updateShaft(driven({ type: 'nema17' }), 'g2', { motor: { type: 'nema17' } });
  const { box } = workOut(both);
  assert.deepEqual(box.shafts.map((s) => !!s.motor), [true, false, false].slice(0, box.shafts.length));
  assert.ok(box.shafts[0].canMotor && !box.shafts[1].canMotor);
});

test('what comes in from outside is held to what can be drawn', () => {
  const clean = (motor) => migrateTrain(JSON.parse(JSON.stringify(updateShaft(createTrain(), 'g1', { motor })))).shafts.g1?.motor;
  assert.deepEqual(clean({ type: 'nema17' }), { type: 'nema17' });
  assert.equal(clean({ type: 'constructor' }), undefined);
  assert.equal(clean('nema17'), undefined);
  assert.equal(clean({ type: 'nema17', pilot: 4 }).pilot, undefined, 'the front of a standard motor is not yours to change');
  assert.equal(clean({ type: 'own', count: 9999 }).count, 12);
  for (const bad of [1e308, -5, '1e999', null, [], {}, '__proto__']) {
    const work = workOut(migrateTrain(JSON.parse(JSON.stringify(driven({ type: 'own', d: bad, long: bad, flat: bad, pilot: bad, circle: bad, count: bad, screw: bad, turn: bad })))));
    assert.ok(Number.isFinite(work.box.size.length) && work.box.size.length < 1e4, String(bad));
    for (const p of assemblyOf(work.model, work.layout, work.box).filter((p) => p.kind === 'motor')) closed(p.build(), String(bad));
  }
  // Saved and opened again it is the same.
  const saved = migrateTrain(JSON.parse(JSON.stringify(driven({ type: 'own', d: 8, long: 30, flat: 7, pilot: 20, circle: 40, count: 3, screw: 4, turn: 45 }))));
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(saved))), saved);
});

test('a motor keeps its size when the train is scaled', () => {
  const small = scaleTrain(driven({ type: 'nema17' }), 0.5);
  assert.equal(workOut(small).box.shafts[0].d, 5);
});

test('it is on the list to buy, with its screws, and so are the steps', () => {
  const work = workOut(PRESETS.printer.build());
  const motor = work.parts.find((p) => p.kind === 'motor');
  assert.match(motor.name, /NEMA 17/);
  assert.equal(motor.make, false);
  assert.deepEqual(work.parts.filter((p) => p.name === 'Screws for the motor').map((p) => [p.count, p.size]), [[4, 'M3 × 8 mm, cap head']]);
  assert.ok(!work.parts.some((p) => p.name === 'Shaft Motor'));
  const steps = buildSteps(work);
  const at = (what) => steps.findIndex((s) => what.test(s));
  assert.ok(at(/Put the motor on the lid/) >= 0 && at(/Put the motor on the lid/) < at(/Lower the shafts in/) && at(/Lower the shafts in/) < at(/Put the box over it/));
  const sheets = JSON.stringify(reportOf(work), (key, v) => (key === 'sheet' || key === 'shaft' ? undefined : v));
  assert.match(sheets, /Holes for the motor on Motor/);
  assert.match(sheets, /The bearings of the motor/);
  // Nothing in the plan says to replace bearings that are not there.
  const { rows } = upkeepOf(work.model, work.box, work.result, work.chains);
  assert.ok(!rows.some((r) => /bearings on Motor/.test(r.what)));
});

test('gears that are the same get the hole of the motor, or it is said that they cannot', () => {
  const three = PRESETS.printer.build();
  const same = workOut(makeSame(three, 'g3', 'g1'));
  assert.deepEqual([0, 2].map((i) => same.box.shafts[i].d), [5, 5]);
  assert.ok(!/not the same as in/.test(texts(same)));
  const flat = workOut(updateShaft(makeSame(three, 'g3', 'g1'), 'g1', { motor: { type: 'nema14' } }));
  assert.match(texts(flat), /not the same as in/);
});

/* ------------------------------------------------------ holes in a ring -- */

const set = (ringHoles, { m = 1, zSun = 12, zPlanet = 12, zRing = 36, motor = { type: 'nema17' } } = {}) => {
  const base = planetaryTrain();
  const model = { ...base, defaults: { ...base.defaults, m }, inputTorque: 0.1, box: { mode: 'wrap', clearance: 5, wall: 4, base: null }, nodes: [{ ...base.nodes[0], zSun, zPlanet, zRing }], shafts: motor ? { 'p1.sun': { motor } } : {} };
  return ringHoles ? setRingHoles(model, 'p1', ringHoles) : model;
};
const ringOf = (work) => work.box.gears.find((g) => g.member === 'ring');

test('a held ring gets holes in its rim, clear of the teeth and of the outside', () => {
  for (const d of [2, 3, 5, 10]) for (const count of [2, 3, 6, 12]) {
    const work = workOut(migrateTrain(set({ d, count }, { motor: null })));
    const ring = ringOf(work);
    const { screws } = ring;
    assert.ok(screws.spots.length >= 2 && screws.spots.length <= count);
    const root = (36 * 1) / 2 + 1.25;
    for (const p of screws.spots) {
      assert.ok(away(p) - screws.hole / 2 > root + 0.5, `M${d}: ${away(p)} is in the teeth`);
      assert.ok(away(p) + screws.hole / 2 < screws.rim - 0.5, `M${d}: out of the rim`);
    }
    // Next to each other they do not touch either.
    screws.spots.forEach((p, i) => { const q = screws.spots[(i + 1) % screws.spots.length]; assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > screws.hole + 1 || screws.spots.length < 2); });
    const parts = assemblyOf(work.model, work.layout, work.box);
    for (const p of parts) closed(p.build(), `M${d} ${count}: ${p.name}`);
    const part = parts.find((p) => p.nodeId === 'p1.ring' || /ring/.test(p.name));
    assert.ok(part);
  }
});

test('the same holes as the motor: one set of screws through the ring and the wall', () => {
  const work = workOut(migrateTrain(set({ motor: true, d: 3, count: 4 }, { m: 0.7 })));
  const { screws } = ringOf(work);
  assert.ok(screws.both);
  const [shaft] = work.box.shafts.filter((s) => s.motor);
  assert.deepEqual(screws.spots.map((p) => [p.x, p.y]), shaft.motor.spots.map((p) => [p.x, p.y]));
  // And they are on the list once.
  assert.equal(work.parts.filter((p) => p.kind === 'bolt').length, 1);
  assert.match(work.parts.find((p) => p.kind === 'bolt').name, /and the motor/);
  assert.match(buildSteps(work).join(' '), /through the wall and into the motor/);
  assert.doesNotMatch(buildSteps(work).join(' '), /does not say how/);
  // The holes in the ring are where the motor's are, although the ring itself is drawn turned to fit its planets.
  const drawn = trainEntities(work.model, work.layout, { setFor: null });
  assert.ok(drawn.length);
});

test('a ring that is too big for the pattern of the motor says so, and gets no holes', () => {
  const work = workOut(migrateTrain(set({ motor: true, d: 3, count: 4 }, { m: 1.5 })));
  assert.equal(ringOf(work).screws, undefined);
  assert.match(texts(work), /or they come out in its teeth/);
});

test('only a ring that is held gets them, and stages with the same ring share them', () => {
  const free = { ...set({ d: 3, count: 4 }), grounds: ['p1.carrier'] };
  assert.equal(ringMount(free, free.nodes[0]), null);
  const two = addStage(set({ d: 3, count: 4 }), 'p1').model;
  assert.ok(ringMount(two, two.nodes[1]), 'the second stage is one tube with the first');
  const off = setRingHoles(two, 'p2', null);
  assert.ok(off.nodes.every((n) => !n.ringHoles), 'and taken off one they are off both');
  assert.ok(migrateTrain(JSON.parse(JSON.stringify(two))).nodes[0].ringHoles);
});

test('a second gear on the shaft of a motor sits on it as well', () => {
  const { model } = addGear(driven({ type: 'nema17', long: 60 }), 'g1', 'shaft', { z: 20 });
  const work = workOut(model);
  assert.equal(work.box.shafts[0].design.parts.filter((p) => p.kind === 'gear').length, 2);
  assert.equal(work.box.shafts[0].design.parts.filter((p) => p.kind === 'spacer').length, 1);
});
