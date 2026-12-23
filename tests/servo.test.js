import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, createTrain, updateShaft, updateNode, migrateTrain, nodeById } from '../js/train.js';
import { addRack, setServoTravel, strokeOf } from '../js/rack.js';
import { settleHalves } from '../js/halves.js';
import { workOut } from '../js/bench.js';
import { motorOf, wordFor } from '../js/motor.js';
import { SERVOS } from '../js/servo.js';
import { resolveBore, boreOutline, ARMS } from '../js/bore.js';
import { boreSpecOf } from '../js/gearbox.js';
import { assemblyOf } from '../js/assembly.js';
import { volumeOf } from '../js/solid.js';
import { reportOf, buildSteps } from '../js/report.js';
import { closed } from './closed.js';

const near = (a, b, within = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= within, `${what} ${a} is not ${b}`);
const area = (loop) => Math.abs(loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p.x * q.y - q.x * p.y; }, 0) / 2);
/** Two gears of 40 and 30 teeth, a servo on the first and a rack on the second. */
const driven = (motor = {}, box = {}, exit = 'top') => {
  const base = updateNode(updateNode(createTrain(), 'g1', { z: 40 }), 'g2', { z: 30 });
  const next = updateShaft(addRack(base, 'g2').model, 'g1', { motor: { type: 'servo40', ...motor }, exit });
  return settleHalves({ ...next, inputTorque: 0.05, box: { ...next.box, ...box } });
};
const setMotor = (model, motor) => settleHalves(updateShaft(model, 'g1', { motor: { ...model.shafts.g1.motor, ...motor } }));
const texts = (work) => work.problems.map((p) => p.text).join('\n');

test('the sizes are those on the drawings of the makers', () => {
  const [small, big] = ['servo9', 'servo40'].map((type) => motorOf({ type }));
  assert.deepEqual([small.spots.length, big.spots.length], [2, 4], 'one or two holes in each ear');
  near(Math.max(...big.spots.map((p) => p.y)) - Math.min(...big.spots.map((p) => p.y)), 49.5);
  near(Math.max(...small.spots.map((p) => p.y)) - Math.min(...small.spots.map((p) => p.y)), 27);
  for (const m of [small, big]) {
    assert.equal(wordFor(m), 'servo');
    // Its shaft is not in the middle of its case, and that is what makes placing one by hand hard.
    const ys = m.servo.window.map((p) => p.y);
    assert.ok((Math.max(...ys) + Math.min(...ys)) / 2 > 5);
    // The holes are beside the opening, never in it.
    assert.ok(m.spots.every((p) => p.y - m.screw.hole / 2 > Math.max(...ys) - 1e-9 || p.y + m.screw.hole / 2 < Math.min(...ys) + 1e-9));
  }
});

test('the box puts the gear just where the arm is, at every wall, gap and side', () => {
  for (const type of Object.keys(SERVOS)) for (const mode of ['rect', 'wrap']) for (const [wall, clearance, exit] of [[4, 4, 'top'], [6, 10, 'bottom'], [3, 20, 'top'], [8, 3, 'bottom']]) {
    const work = workOut(driven({ type }, { mode, wall, clearance }, exit));
    const g = work.box.gears.find((x) => x.id === 'g1');
    const from = exit === 'top' ? g.z0 - work.box.outer.z0 : work.box.outer.z1 - g.z1;
    near(from, SERVOS[type].reach, 1e-6, `${type} ${mode} ${wall} ${clearance} ${exit}`);
    assert.doesNotMatch(texts(work), /does not sit on the arm/);
  }
  // Only so much can be done: an arm that is still inside the wall reaches nothing.
  assert.match(texts(workOut(driven({ type: 'servo9' }, { wall: 14 }))), /arm/);
});

test('the gear gets a hollow in the shape of the arm, and it holds water', () => {
  for (const type of Object.keys(SERVOS)) for (const arm of Object.keys(ARMS)) for (const exit of ['top', 'bottom']) {
    const { model, layout, box } = workOut(driven({ type, arm }, {}, exit));
    const shaft = box.shafts.find((s) => s.id === 'g1');
    const spec = boreSpecOf(nodeById(model, 'g1'), shaft);
    assert.equal(spec.pocket.side, exit);
    const { pocket } = boreOutline(resolveBore(spec));
    const part = assemblyOf(model, layout, box).find((p) => p.name === 'Pinion');
    const solid = part.build();
    closed(solid, `${type} ${arm} ${exit}`);
    const plain = assemblyOf(model, layout, { ...box, shafts: box.shafts.map((s) => (s === shaft ? { ...s, motor: { ...s.motor, pocket: null } } : s)) }).find((p) => p.name === 'Pinion').build();
    const hole = Math.PI * (spec.diameter / 2) ** 2;
    near(volumeOf(plain) - volumeOf(solid), (area(pocket.loop) - hole) * pocket.depth, 0.02 * area(pocket.loop) * pocket.depth, `${type} ${arm} ${exit}`);
  }
});

test('a gear that is too small for the arm says so, and can still be made', () => {
  const small = settleHalves(updateNode(driven(), 'g1', { z: 14 }));
  const { model, layout, box, problems } = workOut(small);
  assert.match(problems.map((p) => p.text).join('\n'), /arm/);
  for (const p of assemblyOf(model, layout, box)) closed(p.build(), p.name);
});

test('how far a rack goes follows from the angle, and the other way round', () => {
  const model = driven();
  const travel = (m) => m.racks[0].travel;
  // Half a turn of 40 teeth is two thirds of a turn of 30, and a tooth is one pitch.
  near(travel(model), 20 * Math.PI * model.defaults.m, 1e-3);
  near(travel(setMotor(model, { angle: 90 })), travel(model) / 2, 1e-3);
  const wanted = settleHalves(setServoTravel(model, model.racks[0], 50));
  near(travel(wanted), 50, 0.02);
  near(wanted.shafts.g1.motor.angle, (50 / travel(model)) * 180, 0.05);
  assert.equal(settleHalves(wanted), wanted, 'and then nothing is left to settle');
  // Taken off again, the rack keeps the length it has.
  const off = settleHalves({ ...wanted, shafts: {} });
  assert.equal(travel(off), travel(wanted));
});

test('it goes there and back with no rack at all, and never round', () => {
  const model = settleHalves(updateShaft({ ...createTrain(), inputTorque: 0.05 }, 'g1', { motor: { type: 'servo40', angle: 120 } }));
  const work = workOut(model);
  const stroke = strokeOf(model, work.result.speeds);
  assert.equal(stroke.racks.length, 0);
  assert.equal(stroke.servo.angle, 120);
  near(stroke.full, 120 / (Math.abs(work.result.speeds.g1) * 6), 1e-9);
  assert.ok(stroke.seconds > stroke.full, 'it has to slow down at both ends');
  assert.match(JSON.stringify(reportOf(work).front), /120° in/);
  assert.match(texts(work), /cannot do is keep going round/);
});

test('too fast, too heavy and in the way are said', () => {
  assert.match(texts(workOut({ ...driven(), drives: { g1: 200 } })), /80 rpm/);
  assert.match(texts(workOut({ ...driven(), inputTorque: 2 })), /stalls at about 0\.31/);
  assert.match(texts(workOut(driven({}, { mode: 'none' }))), /nothing holds the servo/);
});

test('the opening is in the drawing, the box and the split box', () => {
  const { model, layout, box } = workOut(driven());
  const loops = box.fixings.filter((f) => f.loop);
  assert.equal(loops.length, 1);
  near(area(loops[0].loop), 40.6 * 20.6, 1e-6);
  const lid = assemblyOf(model, layout, box).find((p) => p.name === 'Lid');
  const without = assemblyOf(model, layout, { ...box, fixings: box.fixings.filter((f) => !f.loop) }).find((p) => p.name === 'Lid');
  near(volumeOf(without.build()) - volumeOf(lid.build()), 40.6 * 20.6 * box.wall, 1);
  const example = PRESETS.servo.build();
  const split = workOut({ ...example, box: { ...example.box, mode: 'rect', clearance: 10, wall: 6, split: { d: 4, seal: 0 } } });
  for (const p of assemblyOf(split.model, split.layout, split.box)) closed(p.build(), `split: ${p.name}`);
});

test('the example is right, and what it says to do is about a servo', () => {
  const work = workOut(PRESETS.servo.build());
  assert.deepEqual(work.problems.filter((p) => p.level !== 'info'), []);
  const steps = buildSteps(work).join('\n');
  assert.match(steps, /Put the servo on the closed side of the box/);
  assert.doesNotMatch(steps, /motor|every bearing/);
  assert.match(JSON.stringify(reportOf(work).chapters), /2 mm deep, in the bottom side.*35 mm from tip to tip/);
  assert.ok(work.parts.some((p) => /servo/i.test(p.name)));
});

test('what a file says about a servo is held to what can be drawn', () => {
  const odd = { ...driven(), shafts: { g1: { motor: { type: 'servo40', angle: 1e9, armLong: -5, reach: 'x', arm: 'toString', screw: 99, thick: NaN, off: null } } } };
  const { motor } = migrateTrain(JSON.parse(JSON.stringify(odd))).shafts.g1;
  assert.deepEqual(motor, { type: 'servo40', angle: 3600, armLong: 6, screw: 10 });
  const model = driven({ angle: 95, arm: 'round', reach: 12 });
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))).shafts.g1.motor, model.shafts.g1.motor);
});
