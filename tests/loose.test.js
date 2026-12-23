import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS, solveTrain, updateNode, updateShaft, addGear, removeNode, setSoleDrive, migrateTrain, scaleTrain,
  shareShaft, shaftsInReach, hostOf, isLoose, canTurnFree, turnsWith, stepsFromInput, outputOf,
} from '../js/train.js';
import { layoutTrain, moveOf, swing, setLock } from '../js/layout.js';
import { trainPhases } from '../js/phase.js';
import { gearboxOf, bushOn, sideFacts } from '../js/gearbox.js';
import { suggestDowels, suggestHoles } from '../js/holes.js';
import { shaftLoads, shaftDuty, bushWork, bushProblems } from '../js/loads.js';
import { partsList } from '../js/parts.js';
import { assemblyOf, printList } from '../js/assembly.js';
import { upkeepOf } from '../js/upkeep.js';
import { closed } from './closed.js';

const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const loosen = (model, id, loose = true) => updateNode(model, id, { loose });
const says = (model) => solveTrain(model).problems.map((p) => p.text).join('\n');
const clock = () => PRESETS.clock.build();

/** A two-speed gearbox: both pairs always in mesh, both output gears on one shaft. */
const twoSpeed = (gear) => {
  let m = PRESETS.simple.build();
  m = { ...m, nodes: [{ id: 'g1', kind: 'gear', name: 'In A', z: 20, parent: null, link: null, angle: 0 }], drives: { g1: 100 }, nextId: 2 };
  let id;
  ({ model: m } = addGear(m, 'g1', 'mesh', { z: 60, name: 'First' }));
  ({ model: m } = addGear(m, 'g1', 'shaft', { z: 40, name: 'In B' }));
  ({ model: m, id } = addGear(m, 'g3', 'mesh', { z: 33, name: 'Second' }));
  assert.deepEqual(shaftsInReach(m, id), [{ id: 'g2', z: 40 }]);
  m = shareShaft(m, id, 'g2');
  return gear === 1 ? m : loosen(loosen(m, 'g2'), 'g4', false);
};

test('a gear that turns freely is not turned by its shaft, and what hangs on it stands still', () => {
  const model = loosen(PRESETS.compound.build(), 'g3');
  const { speeds, status } = solveTrain(model);
  assert.equal(status, 'unique');
  assert.ok(speeds.g2 !== 0);
  assert.deepEqual([speeds.g3, speeds.g4], [0, 0]);
  assert.match(says(model), /Counter B turns freely on its shaft and nothing else turns it/);
  // Fixed again, it is exactly what it was.
  assert.deepEqual(solveTrain(loosen(model, 'g3', false)).speeds, solveTrain(PRESETS.compound.build()).speeds);
});

test('it can have a drive of its own, or be pinned to the gear beside it', () => {
  const free = loosen(PRESETS.compound.build(), 'g3');
  const second = { ...free, drives: { ...free.drives, g4: 7 } };
  near(solveTrain(second).speeds.g3, -21);
  assert.doesNotMatch(says(second), /stands still/);

  const facts = sideFacts(boxOf(free), 'g3');
  const [mate] = facts.mates;
  const pins = suggestDowels(facts.room, mate.room, { into: 'g2', gap: mate.gap, long: mate.long, clear: mate.clear, on: facts.all, under: [] });
  assert.ok(pins, 'there is still room for pins outside the bush');
  const pinned = updateNode(free, 'g3', { features: [pins] });
  assert.deepEqual(solveTrain(pinned).speeds, solveTrain(PRESETS.compound.build()).speeds);
  assert.equal(turnsWith(pinned).g3, 'g2');
  // The pins are all there is, so they are checked against everything it passes on.
  assert.match(boxOf({ ...pinned, inputTorque: 200 }).problems.map((p) => p.text).join(), /pass on about/);
});

test('the hour hand sits on the shaft of the minute hand and turns twelve times slower', () => {
  const model = clock();
  const { speeds, problems } = solveTrain(model);
  near(speeds.g1 / speeds.g4, 12);
  assert.deepEqual(problems, []);
  const layout = layoutTrain(model);
  near(layout.positions.g4.x, layout.positions.g1.x); near(layout.positions.g4.y, layout.positions.g1.y);
  assert.notEqual(layout.planes.g1, layout.planes.g4);
  assert.deepEqual(layout.collisions, []);
  const box = boxOf(model);
  assert.deepEqual(box.shafts.map((s) => [s.id, s.gearIds, s.turning, s.loose]), [['g1', ['g1', 'g4'], ['g1'], ['g4']], ['g2', ['g2', 'g3'], ['g2', 'g3'], []]]);
  near(box.shafts[0].rpm, speeds.g1);
  assert.deepEqual(box.problems.filter((p) => p.level !== 'info'), []);
  assert.equal(outputOf(solveTrain(model)).nodeId, 'g4');
});

test('each of them is drawn at its own speed, with the teeth still in each other', () => {
  const model = clock();
  const layout = layoutTrain(model);
  const { speeds } = solveTrain(model);
  const [a, b] = [0, 1.7].map((t) => trainPhases(model, layout, speeds, t).angles);
  const turned = (id) => b[id] - a[id];
  near(turned('g1') / turned('g4'), 12, 1e-6);
  near(turned('g2'), turned('g3'));
  // Tooth against space where they touch, which is half a tooth apart as seen from both.
  for (const angles of [a, b]) for (const [p, q] of [['g1', 'g2'], ['g3', 'g4']]) {
    const [P, Q] = [p, q].map((id) => layout.positions[id]);
    const way = Math.atan2(Q.y - P.y, Q.x - P.x);
    const z = (id) => model.nodes.find((n) => n.id === id).z;
    const at = ((way - angles[p]) * z(p) + (way + Math.PI - angles[q]) * z(q)) / (2 * Math.PI);
    near(((at % 1) + 1) % 1, 0.5, 1e-6);
  }
  const free = loosen(PRESETS.compound.build(), 'g3');
  const still = [0, 2].map((t) => trainPhases(free, layoutTrain(free), solveTrain(free).speeds, t).angles);
  near(still[0].g3, still[1].g3); near(still[0].g4, still[1].g4);
  assert.ok(Math.abs(still[0].g2 - still[1].g2) > 0.1);
});

test('two fixed gears that want two speeds jam, and it says which', () => {
  const model = loosen(clock(), 'g4', false);
  assert.equal(solveTrain(model).status, 'inconsistent');
  assert.match(says(model), /Hours and Minutes are both fixed to one shaft/);
});

test('changing gear is fixing another one to the shaft', () => {
  const [first, second] = [twoSpeed(1), twoSpeed(2)];
  const out = (model) => boxOf(model).shafts.find((s) => s.gearIds.includes('g4'));
  near(out(first).rpm, -100 / 3); near(out(second).rpm, -100);
  assert.deepEqual([out(first).turning, out(second).turning], [['g2'], ['g4']]);
  assert.deepEqual([out(first).role, out(second).role], ['output', 'output']);
  near(out(first).torque / out(second).torque, 3);
  // Both pairs keep turning whichever one is in use.
  near(solveTrain(first).speeds.g4, solveTrain(second).speeds.g4);
  assert.equal(solveTrain(loosen(first, 'g2')).status, 'unique', 'neutral: neither is fixed');
  const neutral = out(loosen(first, 'g2'));
  assert.deepEqual([neutral.axle, neutral.rpm, neutral.torque, neutral.role], [true, 0, 0, 'idler']);
});

test('a gear only sits on another shaft while its teeth reach that far', () => {
  const model = updateNode(clock(), 'g4', { z: 70 });
  assert.equal(hostOf(model, model.nodes[3]), null);
  assert.match(says(model), /Hours no longer reaches the shaft of Minutes.*With 80 teeth it would/);
  assert.equal(boxOf(model).shafts.length, 3);
  assert.deepEqual(shaftsInReach(model, 'g4'), [{ id: 'g1', z: 80 }]);
  assert.deepEqual(shareShaft(model, 'g4', 'g1'), clock());
  const own = shareShaft(clock(), 'g4', null);
  assert.ok(!('over' in own.nodes[3]) && !('loose' in own.nodes[3]));
  // Twice as big, it still fits; and with the link gone there is nothing left to share.
  assert.ok(hostOf(scaleTrain(clock(), 1.5), scaleTrain(clock(), 1.5).nodes[3]));
  assert.ok(!('over' in updateNode(clock(), 'g4', { link: 'belt' }).nodes[3]));
  assert.deepEqual(shaftsInReach(clock(), 'g1'), [], 'the shaft it comes back to is not going anywhere');
  assert.deepEqual(removeNode(clock(), 'g2').nodes.map((n) => n.id), ['g1']);
});

test('swinging the counter shaft round keeps both ends of it where they belong', () => {
  for (const id of ['g2', 'g3', 'g1', 'g4']) {
    const model = clock();
    const move = moveOf(model, id);
    assert.equal(move.edge, 'g2', id);
    const layout = layoutTrain(swing(model, move, 75));
    near(Math.hypot(layout.positions.g4.x - layout.positions.g1.x, layout.positions.g4.y - layout.positions.g1.y), 0);
  }
  const locked = setLock(clock(), 'g4', true);
  assert.equal(moveOf(locked, 'g1').why, 'locked', 'they share a shaft, so one lock holds both');
  assert.equal(moveOf(locked, 'g2').why, null);
});

test('it runs on a bush: in the drawing, the parts list, the order of work and the oil can', () => {
  const model = clock();
  const box = boxOf(model);
  const [shaft] = box.shafts;
  const [gear, bush] = [shaft.design.parts.find((p) => p.id === 'g4'), shaft.design.parts.find((p) => p.kind === 'bush')];
  assert.deepEqual([gear.d, bush.D, bush.d], [bushOn(shaft.d), bushOn(shaft.d), shaft.d]);
  assert.ok(!shaft.design.keys.some((k) => k.for === 'g4'), 'and no key');
  const list = partsList(model, box);
  assert.equal(list.filter((r) => r.kind === 'bush').length, 1);
  assert.match(list.find((r) => r.name === 'Hours').size, new RegExp(`hole ${bushOn(shaft.d)} mm`));
  assert.ok(shaft.design.order.some((l) => /Press the bush into Hours/.test(l)));
  assert.ok(upkeepOf(model, box, solveTrain(model)).rows.some((r) => /Oil the bush in Hours/.test(r.what)));
  for (const part of printList(assemblyOf(model, layoutTrain(model), box))) closed(part.build(true), part.name);
  // Over a spline or a hexagon the bush has to clear the corners, and that is a bad idea anyway.
  const hexed = updateNode(clock(), 'g1', { fix: { type: 'hex' } });
  const over = boxOf(hexed).shafts[0];
  assert.ok(over.design.parts.find((p) => p.kind === 'bush').d > over.d && over.design.parts.find((p) => p.id === 'g4').d > over.design.body);
  assert.match(over.design.problems.map((p) => p.text).join(), /Hours turns freely on the corners of a hexagon/);
});

test('a free gear leans on its shaft without twisting it, and its bush is worked by the difference in speed', () => {
  const model = clock();
  const result = solveTrain(model);
  const box = boxOf(model);
  const loads = shaftLoads(model, box, result);
  const own = loads.g1.find((l) => l.gearId === 'g4');
  assert.ok(Math.hypot(own.fx, own.fy) > 0);
  assert.equal(own.turn, 0);
  assert.ok(loads.g1.find((l) => l.gearId === 'g1').turn !== 0);
  const [work] = shaftDuty(box.shafts[0], loads.g1).loose;
  const width = box.gears.find((g) => g.id === 'g4').width;
  const by = bushWork(Math.hypot(own.fx, own.fy), 10 - 10 / 12, box.shafts[0].d, width);
  near(work.p, by.p); near(work.v, by.v); near(work.pv, by.pv);
  const hot = { ...model, drives: { g1: 30000 } };
  const hotBox = boxOf(hot);
  assert.match(bushProblems(hotBox.shafts[0], shaftDuty(hotBox.shafts[0], shaftLoads(hot, hotBox, solveTrain(hot)).g1)).map((p) => p.text).join(), /The bush in Hours/);
});

test('an idler can run on a shaft that stands still', () => {
  const plain = PRESETS.idler.build();
  const model = loosen(plain, 'g2');
  assert.deepEqual(solveTrain(model).speeds, solveTrain(plain).speeds);
  const shaft = boxOf(model).shafts.find((s) => s.id === 'g2');
  assert.deepEqual([shaft.axle, shaft.rpm, shaft.torque], [true, 0, 0]);
  assert.ok(shaft.d >= 4, 'it still has to carry the gear');
  assert.ok(assemblyOf(model, layoutTrain(model), boxOf(model)).filter((p) => p.shaftId === 'g2').every((p) => p.angleKey === null));
});

test('a shaft that nothing is fixed to is pressed or bolted into the wall, without bearings', () => {
  const free = loosen(PRESETS.idler.build(), 'g2');
  const of = (model) => { const box = boxOf(model); return { box, model, shaft: box.shafts.find((s) => s.id === 'g2'), kinds: box.shafts.find((s) => s.id === 'g2').design.parts.map((p) => p.kind) }; };
  const pressed = of(free);
  assert.deepEqual([pressed.shaft.bearingSeries, pressed.shaft.still], ['press', true]);
  assert.ok(!pressed.kinds.includes('bearing') && !pressed.kinds.includes('nut') && pressed.kinds.includes('bush'));
  // A plain rod from the outside of one wall to the outside of the other.
  const { design } = pressed.shaft;
  assert.deepEqual([design.z0, design.z1], [pressed.box.outer.z0, pressed.box.outer.z1]);
  assert.equal(design.seat, pressed.shaft.d);
  assert.match(design.order.at(-1), /Press the shaft into the wall/);
  const bolted = of(updateShaft(free, 'g2', { bearing: 'bolt' }));
  assert.equal(bolted.kinds.filter((k) => k === 'nut').length, 2);
  assert.ok(bolted.shaft.design.z0 < bolted.box.outer.z0 && !bolted.shaft.design.parts.find((p) => p.kind === 'nut').nut.wing);
  assert.equal(bolted.shaft.slot, undefined, 'a round hole, not a slot');
  const rolling = of(updateShaft(free, 'g2', { bearing: 'standard' }));
  assert.equal(rolling.kinds.filter((k) => k === 'bearing').length, 2, 'and bearings if you ask for them');

  for (const { box, model, shaft } of [pressed, bolted, rolling]) {
    const duty = shaftDuty(shaft, shaftLoads(model, box, solveTrain(model)).g2);
    assert.ok(duty.statics.moment > 0 || duty.worst.stress > 0, 'it is still bent');
    assert.equal(duty.loose.length, 1);
    assert.equal(duty.rub, null, 'nothing rubs in the wall');
    assert.doesNotMatch(JSON.stringify([shaft.design.order, partsList(model, box), upkeepOf(model, box, solveTrain(model)).rows]), /NaN|undefined|slack/);
    for (const part of printList(assemblyOf(model, layoutTrain(model), box))) closed(part.build(true), part.name);
  }
  // Fix the gear again, and the bearings come back by themselves.
  assert.equal(of(updateShaft(loosen(PRESETS.idler.build(), 'g2', false), 'g2', { bearing: 'press' })).shaft.bearingSeries, 'standard');
});

test('what cannot turn freely does not, whatever the file says', () => {
  const driven = loosen(PRESETS.compound.build(), 'g1');
  assert.equal(isLoose(driven, driven.nodes[0]), false);
  // Loose until somebody drives it.
  const moved = setSoleDrive(loosen(PRESETS.compound.build(), 'g3'), 'g3');
  assert.equal(isLoose(moved, moved.nodes[2]), false);
  assert.equal(solveTrain(moved).status, 'unique');
  for (const [preset, id] of [['bicycle', 'g2'], ['ring', 'g1']]) {
    const m = PRESETS[preset].build();
    assert.equal(canTurnFree(m, m.nodes.find((n) => n.id === id)), false, preset);
  }
  const odd = clock();
  odd.nodes[3].over = 'g4';
  assert.ok(!('over' in migrateTrain(odd).nodes[3]));
  odd.nodes[3] = { ...odd.nodes[3], over: '__proto__', loose: 'yes' };
  assert.ok(!('over' in migrateTrain(odd).nodes[3]) && !('loose' in migrateTrain(odd).nodes[3]));
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(clock()))), clock());
  assert.deepEqual(solveTrain(migrateTrain(JSON.parse(JSON.stringify(twoSpeed(2))))).speeds, solveTrain(twoSpeed(2)).speeds);
});

test('one in, three out: all three at one speed, a third of a turn apart', () => {
  const model = PRESETS.threeOut.build();
  const { speeds } = solveTrain(model);
  assert.deepEqual([speeds.g2, speeds.g3, speeds.g4], Array(3).fill(speeds.g2));
  near(speeds.g1 / speeds.g2, -3);
  assert.deepEqual(layoutTrain(model).collisions, []);
  const box = boxOf(model);
  assert.deepEqual(box.shafts.map((s) => s.role), ['input', 'output', 'output', 'output']);
  // The holes are what the bench would suggest, the box stands flat, and there is nothing to complain about.
  for (const node of model.nodes.slice(1)) {
    const { room } = sideFacts(boxOf({ ...model, nodes: model.nodes.map((n) => ({ ...n, features: [] })) }), node.id);
    assert.deepEqual(node.features, [suggestHoles(room)]);
  }
  const [a, b] = box.side.outer[0].slice(-2);
  assert.ok(a.y === b.y && Math.abs(b.x - a.x - box.size.length) < 0.1);
  assert.deepEqual([...box.problems, ...solveTrain(model).problems], []);
});

test('the drive goes round by the other shaft, not through the free gear', () => {
  const steps = stepsFromInput(clock());
  assert.ok(steps.g1 < steps.g2 && steps.g3 < steps.g4);
  const free = stepsFromInput(loosen(PRESETS.compound.build(), 'g3'));
  assert.ok(!('g3' in free) && !('g4' in free));
  assert.ok(updateShaft(clock(), 'g1', { d: 20 }));
});
