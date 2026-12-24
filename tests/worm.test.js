/** Worm gears: js/worm.js, and what the rest of the bench makes of them. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { wormOf, wormWork, wormFriction, wormForces, wormSide, warmerBy, MOST_THREADS } from '../js/worm.js';
import { fold, unfold } from '../js/corner.js';
import { PRESETS, addGear, addPlanetary, setParent, updateNode, updateShaft, setGroup, setSoleDrive, scaleTrain, geometryOf, handOf, isWorm, isBevel, faceOf, migrateTrain, nodeById, removeNode, shaftIdOf, wheelsOn, widthOf } from '../js/train.js';
import { workOut, warmthOf } from '../js/bench.js';
import { shaftLoads, shaftStatics } from '../js/loads.js';
import { layoutTrain, coordinateTable, wormAcross, hasFold } from '../js/layout.js';
import { trainPhases } from '../js/phase.js';
import { assemblyOf, poseOf } from '../js/assembly.js';
import { gearSolid, housingSolids, placed, twistAt } from '../js/solid.js';
import { gearEntities, blankEntities } from '../js/dxf.js';
import { gearOutline } from '../js/involute.js';
import { dimensionRows } from '../js/gearmath.js';
import { gearSettings, soloTrain, applyGearSettings } from '../js/gearbox.js';
import { likenessOptions } from '../js/copies.js';
import { reportOf, assumptionsOf } from '../js/report.js';
import { boreOutline } from '../js/bore.js';
import { FINDS } from '../js/finds.js';
import { closed } from './closed.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} vs ${b}`);
const worm = (own = {}, wheel = {}) => updateNode(updateNode(PRESETS.worm.build(), 'g1', own), 'g2', wheel);
const frameOf = (box, id) => box.corner.sides.find((s) => s.id === box.gears.find((g) => g.id === id).side).frame;
const turnedBy = ({ X, Y, Z }, [x, y, z]) => [0, 1, 2].map((i) => X[i] * x + Y[i] * y + Z[i] * z);
/** A worm on the wheel of the simple example, and a gear further on. */
const longer = (angle = 0) => {
  let { model, id } = addGear(PRESETS.simple.build(), 'g2', 'worm', { angle });
  ({ model, id } = addGear(model, id, 'shaft', { z: 20 }));
  return addGear(model, id, 'mesh', { z: 30, angle: 90 }).model;
};

/** How deep a point is inside a closed line, or 0 outside it. */
function depthIn(line, x, y) {
  let [inside, best] = [false, Infinity];
  for (let i = 0, j = line.length - 1; i < line.length; j = i, i += 1) {
    const [a, b] = [line[i], line[j]];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
  }
  return inside ? best : 0;
}

test('the thread runs between the teeth of the wheel, wherever the wheel sits and as they turn', () => {
  for (const angle of [0, 90, 180, -90]) for (const left of [false, true]) for (const threads of [1, 3]) {
    const model = worm({ z: threads, worm: { left } }, { angle, z: 30 });
    const { box, layout, result } = workOut(model);
    const [a, b] = ['g1', 'g2'].map((id) => box.gears.find((g) => g.id === id));
    const [fa, fb] = [a, b].map((g) => frameOf(box, g.id));
    const [line, teeth] = [gearOutline(a.geometry, { flankSteps: 30, tipSteps: 40, rootSteps: 40 }), gearOutline(b.geometry)];
    const [ta, tb] = [a, b].map((g) => twistAt(g.geometry, g.width, handOf(model, g.node)));
    let [deepest, wrong, met] = [0, 0, 0];
    for (const seconds of [0, 0.7, 2.9]) {
      const { angles } = trainPhases(model, layout, result.speeds, seconds);
      for (const slip of [0, Math.PI / 30]) for (const p of teeth) for (let i = 0; i <= 8; i += 1) {
        const z = (i / 8) * b.width;
        const t = angles.g2 + slip + tb(z);
        const [x, y, h] = unfold(fa, fold(fb, [b.x + p.x * Math.cos(t) - p.y * Math.sin(t), b.y + p.x * Math.sin(t) + p.y * Math.cos(t), b.z0 + z]));
        const [u, v] = [x - a.x, y - a.y];
        if (h < a.z0 || h > a.z1 || Math.hypot(u, v) > a.geometry.ra) continue;
        const back = -(angles.g1 + ta(h - a.z0));
        const deep = depthIn(line, u * Math.cos(back) - v * Math.sin(back), u * Math.sin(back) + v * Math.cos(back)) * Math.sin(a.geometry.worm.gamma);
        if (slip) wrong = Math.max(wrong, deep); else { deepest = Math.max(deepest, deep); met += 1; }
      }
    }
    assert.ok(met > 20 && deepest < 0.01, `${angle} ${left} ${threads}: ${deepest} mm deep, at ${met} points`);
    // Half a tooth on they would run right into each other, so this test can tell.
    assert.ok(wrong > 0.3, `${wrong}`);
  }
});

test('from the side it is drawn as its solid is', () => {
  for (const [threads, left] of [[1, false], [3, true]]) for (const turn of [0, 1.1]) {
    const model = worm({ z: threads, worm: { left } });
    const node = nodeById(model, 'g1');
    const [geometry, width, hand] = [geometryOf(model, node), widthOf(model, node), handOf(model, node)];
    const line = gearOutline(geometry, { flankSteps: 30, tipSteps: 40, rootSteps: 40 });
    const twist = twistAt(geometry, width, hand);
    const { edge, crests } = wormSide(geometry, width, hand, turn);
    assert.ok(crests.length >= threads);
    for (const { u, z } of edge) {
      // Just inside the edge there is metal, and just outside it there is none.
      const back = -(turn + twist(z));
      const at = (x) => depthIn(line, x * Math.cos(back), x * Math.sin(back)) > 0;
      const out = Math.sign(u);
      if (z > 0.3 && z < width - 0.3) {
        const flank = [-0.25, 0.25].map((dz) => { const t = -(turn + twist(z + dz)); return depthIn(line, (u - 0.2 * out) * Math.cos(t), (u - 0.2 * out) * Math.sin(t)) > 0; });
        assert.ok(flank.some(Boolean), `metal at ${u} ${z}`);
      }
      assert.ok(!at(out * (geometry.ra + 0.01)));
    }
  }
});

test('one turn of the worm moves the wheel on by its threads, and the thread decides which way', () => {
  for (let z = 1; z <= MOST_THREADS; z += 1) near(Math.abs(workOut(worm({ z })).result.speeds.g2), (10 * z) / 40);
  const [right, left] = [false, true].map((l) => workOut(worm({ worm: { left: l } })).result.speeds.g2);
  near(right, -left);
  assert.equal(workOut(PRESETS.worm.build()).problems.filter((p) => p.level !== 'info').length, 0);
});

test('what gets through depends on the slope, and it holds when the thread is flat', () => {
  const at = (threads, d, mu) => wormWork(wormOf({ m: 2, threads, d }), 20, { mu, rest: mu });
  // By hand: tan 5.7106° / tan(5.7106° + atan(0.05 / cos 20°)).
  near(at(1, 20, 0.05).eta, 0.1 / Math.tan(Math.atan(0.1) + Math.atan(0.05 / Math.cos(Math.PI / 9))), 1e-12);
  assert.ok(at(4, 20, 0.05).eta > at(1, 20, 0.05).eta);
  assert.equal(at(1, 20, 0.3).holds, 'yes');
  assert.equal(at(1, 20, 0.15).holds, 'maybe');
  assert.equal(at(4, 20, 0.05).holds, 'no');
  assert.equal(at(1, 20, 0.15).back, 0);
  // KHK says 30 to 60% for cylindrical worm gears.
  const { worms } = workOut(PRESETS.worm.build()).result;
  assert.ok(worms.g2.eta > 0.3 && worms.g2.eta < 0.6, `${worms.g2.eta}`);
});

test('friction goes by the smoother material and the speed, unless somebody has measured it', () => {
  assert.equal(wormFriction(['steel', 'bronze']).mu, 0.15);
  assert.ok(wormFriction(['steel', 'bronze'], 2).mu < wormFriction(['steel', 'bronze'], 0.2).mu);
  assert.equal(wormFriction(['steel', 'bronze'], 2, { dry: true }).mu, 0.15);
  assert.equal(wormFriction(['pla', 'pla'], 2).mu, wormFriction(['pla', 'pla'], 0).mu);
  const model = { ...PRESETS.worm.build(), factors: { margin: 1, idler: 0.7, twist: 30, bend: 60, friction: 0.04 } };
  assert.equal(workOut(migrateTrain(model)).result.worms.g2.mu, 0.04);
});

test('the torque that comes out has the rubbing taken off, and the rest is heat', () => {
  const { result, box } = workOut(PRESETS.worm.build());
  const [a, b] = ['g1', 'g2'].map((id) => result.bodies.find((x) => x.id === id));
  near(Math.abs(b.torque), 40 * result.worms.g2.eta, 1e-9);
  near(result.worms.g2.lost, ((Math.abs(a.rpm * a.torque) - Math.abs(b.rpm * b.torque)) * Math.PI) / 30, 1e-9);
  near(warmthOf(box, result).warmer, warmerBy(result.worms.g2.lost, box.size), 1e-12);
  // 15 W through a square metre warms it by 1 °C.
  near(warmerBy(15, { length: 1000, width: 0, height: 500 }), 1);
  // Hard at work in a small box it gets hot, and says so. In an open frame it does not.
  const busy = { ...PRESETS.worm.build(), drives: { g1: 1500 }, inputTorque: 3 };
  assert.ok(workOut(busy).problems.some((p) => /It gets hot/.test(p.text)));
  assert.ok(!workOut({ ...busy, box: { ...busy.box, mode: 'none' } }).problems.some((p) => /It gets hot/.test(p.text)));
});

test('a wheel that has to turn its worm cannot if the thread is flat, and can if it is steep', () => {
  // Bronze may creep, and printed plastic holds.
  assert.ok(workOut(setSoleDrive(PRESETS.worm.build(), 'g2')).problems.some((p) => p.level === 'warn' && /may stick/.test(p.text)));
  const flat = workOut(setSoleDrive(worm({ material: 'pla' }, { material: 'pla' }), 'g2'));
  assert.ok(flat.problems.some((p) => p.level === 'error' && /cannot turn Worm/.test(p.text)));
  assert.ok(flat.red.has('g1') && flat.red.has('g2'));
  const steep = workOut(setSoleDrive(worm({ z: 4 }), 'g2'));
  assert.ok(!steep.problems.some((p) => /cannot turn/.test(p.text)));
  near(Math.abs(steep.result.speeds.g1), 100);
});

test('what the one pushes on the other comes back just as hard the other way', () => {
  for (const angle of [0, 90, 180, -90]) for (const left of [false, true]) for (const back of [false, true]) {
    const base = worm({ z: back ? 4 : 1, worm: { left } }, { angle });
    const model = back ? setSoleDrive(base, 'g2') : base;
    const { box, result } = workOut(model);
    const loads = shaftLoads(model, box, result);
    const total = [0, 0, 0];
    for (const shaft of box.shafts) {
      for (const l of loads[shaft.id]) turnedBy(frameOf(box, l.gearId), [l.fx, l.fy, l.fz]).forEach((v, i) => { total[i] += v; });
      assert.ok(shaftStatics(shaft, loads[shaft.id]).bearings.every((b) => Number.isFinite(b.radial)));
    }
    total.forEach((v) => near(v, 0, 1e-6));
  }
  // Without rubbing the push along the worm is just what the slope of the thread gives.
  const it = wormOf({ m: 2, threads: 1, d: 20 });
  const f = wormForces(it, 40, 20, 0, 4);
  near(f.wheel.tangential, 100);
  near(f.worm.axial, f.wheel.tangential);
  near(f.worm.tangential, 100 * Math.tan(it.gamma), 1e-9);
});

test('its solid has no gaps, with any thread and any hole, and all of it fits in one box', () => {
  for (const threads of [1, 4]) for (const left of [false, true]) for (const bore of [null, { type: 'plain', diameter: 8 }, { type: 'keyway', diameter: 8 }]) {
    const model = worm({ z: threads, worm: { left } });
    const node = nodeById(model, 'g1');
    closed(gearSolid(geometryOf(model, node), { width: widthOf(model, node), hand: handOf(model, node), bore: bore && boreOutline(bore) }), `${threads} ${left} ${bore?.type}`);
  }
  for (const model of [PRESETS.worm.build(), longer(0), longer(90), longer(180), longer(-90)]) {
    const { box, layout, result, problems } = workOut(model);
    // The wheel stands on its edge beside the worm. Whatever else is on the worm's shaft keeps clear of that by itself.
    assert.ok(!problems.some((p) => /^(Pinion|Wheel) runs into Gear 4/.test(p.text)), problems.map((p) => p.text).join('\n'));
    const { tray, lid } = housingSolids(box);
    closed(tray, 'box'); closed(lid, 'lid');
    const { inner } = box.corner;
    const phases = trainPhases(model, layout, result.speeds, 0.4);
    for (const part of assemblyOf(model, layout, box).filter((p) => p.kind === 'gear')) {
      const at = placed(part.build(), poseOf(part, phases));
      for (let i = 0; i < at.length; i += 3) ['x', 'y', 'z'].forEach((key, k) => assert.ok(at[i + k] > inner[`${key}0`] - 1e-3 && at[i + k] < inner[`${key}1`] + 1e-3, `${part.name} ${key}`));
    }
  }
});

test('a gear with ordinary teeth gets a worm beside it, and the other way round', () => {
  const { model, id } = addGear(PRESETS.simple.build(), 'g2', 'worm');
  const wheel = nodeById(model, id);
  assert.notEqual(wheel.parent, 'g2');
  assert.equal(wheel.z, 40);
  assert.equal(shaftIdOf(model, wheel.parent), shaftIdOf(model, 'g2'));
  assert.ok(isWorm(model, nodeById(model, wheel.parent)) && !isWorm(model, nodeById(model, 'g2')));
  assert.equal(nodeById(model, wheel.parent).z, 1);
  // The wheel's teeth only fit the worm, so what has to mesh with it gets a gear beside it.
  const more = addGear(model, id, 'mesh', { z: 30 });
  assert.equal(nodeById(more.model, nodeById(more.model, more.id).parent).link, 'shaft');
  // The same goes for the worm: what is added to it does not turn it back into a gear.
  for (const link of ['mesh', 'internal', 'bevel', 'belt', 'chain']) {
    const { model: next, id: last } = addGear(PRESETS.worm.build(), 'g1', link, { z: 50 });
    assert.ok(isWorm(next, nodeById(next, 'g1')) && nodeById(next, 'g2').link === 'worm', link);
    assert.equal(shaftIdOf(next, nodeById(next, last).parent), 'g1', link);
  }
  // And a worm turns more than one wheel.
  const two = addGear(PRESETS.worm.build(), 'g1', 'worm', { z: 30 }).model;
  assert.equal(wheelsOn(two, nodeById(two, 'g1')).length, 2);
  // Take the wheel away, and what is left is an ordinary gear again.
  const without = removeNode(PRESETS.worm.build(), 'g2');
  assert.ok(!isWorm(without, without.nodes[0]) && without.nodes[0].z >= 6 && !without.nodes[0].worm);
  assert.equal(workOut(without).box.corner, null);
});

test('it survives saving, scaling and a file that asks for something odd', () => {
  for (const model of [PRESETS.worm.build(), longer(90), worm({ z: 3, worm: { left: true, d: 31 }, width: 44 })]) {
    const again = migrateTrain(JSON.parse(JSON.stringify(model)));
    assert.deepEqual(layoutTrain(again).positions, layoutTrain(model).positions);
    for (const n of model.nodes) for (const f of [handOf, widthOf]) assert.equal(f(again, nodeById(again, n.id)), f(model, n));
  }
  const big = scaleTrain(worm({ worm: { d: 30 } }), 2);
  near(geometryOf(big, nodeById(big, 'g1')).worm.d, 60);
  const asked = (more) => migrateTrain({ ...PRESETS.worm.build(), nodes: PRESETS.worm.build().nodes.map((n) => ({ ...n, angle: 33, z: n.z * 7, worm: { d: 1e9, left: 'yes', mate: 3 }, ...more })) });
  // A gear that is not round cannot be a worm, so those two are ordinary gears.
  assert.ok(asked({ shape: { n: 2, per: 9 } }).nodes.every((n) => n.link !== 'worm' && !n.worm));
  const odd = asked({ helix: 'double', x: 0.4 });
  assert.ok(nodeById(odd, 'g2').link === 'worm' && nodeById(odd, 'g2').angle === 0);
  assert.ok(nodeById(odd, 'g1').z <= MOST_THREADS && !nodeById(odd, 'g1').worm.left && !nodeById(odd, 'g2').worm);
  assert.ok(geometryOf(odd, nodeById(odd, 'g1')).worm.d <= 60);
  workOut(odd);
});

test('from the front a worm lies across if it is alone on its shaft, and the drawing has room for it', () => {
  const across = (model, id) => wormAcross(model, layoutTrain(model).positions, nodeById(model, id));
  near(across(PRESETS.worm.build(), 'g1'), -Math.PI / 2);
  assert.equal(across(PRESETS.worm.build(), 'g2'), null);
  const beside = longer(0);
  assert.equal(across(beside, beside.nodes.find((n) => isWorm(beside, n)).id), null);
  // Then the box in that drawing is the real one: seen along the shaft of the wheel it is a plain rectangle.
  for (const angle of [-90, 0, 90, 180]) {
    const { box } = workOut(worm({}, { angle }));
    const [loop] = box.side.outer;
    const [xs, ys] = [loop.map((p) => p.x), loop.map((p) => p.y)];
    const size = [xs, ys].map((list) => Math.max(...list) - Math.min(...list));
    assert.ok(box.side.outer.length === 1 && loop.length === 4, `${angle}: ${loop.length} corners`);
    // The worm is in the middle of its wheel, so along its shaft the box is as long as the wheel needs.
    near(size[angle % 180 ? 0 : 1], box.size.width);
    near(size[angle % 180 ? 1 : 0], angle % 180 ? box.size.height : box.size.length);
  }
  assert.ok(!hasFold(PRESETS.worm.build(), layoutTrain(PRESETS.worm.build()).positions));
  assert.ok(hasFold(beside, layoutTrain(beside).positions));
  // On one line it can have two wheels, and round a corner from each other it cannot.
  const two = (angle) => addGear(PRESETS.worm.build(), 'g1', 'worm', { angle }).model;
  assert.notEqual(across(two(90), 'g1'), null);
  assert.equal(across(two(0), 'g1'), null);
  const { bounds, positions } = layoutTrain(worm({ width: 90 }));
  assert.ok(bounds.maxX - positions.g1.x > 45 && positions.g1.x - bounds.minX > 45);
});

test('a change on the gear page goes back into the train, and one by itself is what it is there', () => {
  const model = worm({ z: 2, worm: { d: 26, left: true } });
  for (const id of ['g1', 'g2']) {
    const settings = gearSettings(model, id);
    assert.equal(settings.m, 2);
    const solo = soloTrain(settings);
    const [there, here] = [geometryOf(model, nodeById(model, id)), geometryOf(solo, solo.nodes[0])];
    for (const key of ['d', 'da', 'df', 'betaDeg', 'z']) near(there[key], here[key], 1e-9);
    near(widthOf(model, nodeById(model, id)), widthOf(solo, solo.nodes[0]));
  }
  const thicker = applyGearSettings(model, 'g1', { worm: { d: 32 }, bore: 12 });
  assert.equal(geometryOf(thicker, nodeById(thicker, 'g1')).d, 32);
  // The module goes to both of them, and the worm keeps the slope that goes with it.
  const m3 = applyGearSettings(model, 'g2', { m: 3 });
  assert.equal(geometryOf(m3, nodeById(m3, 'g1')).worm.m, 3);
  assert.equal(setGroup(model, 'g1', { m: 3 }).nodes[1].m, 3);
  assert.equal(coordinateTable(m3, layoutTrain(m3), 'g1')[1].distanceError, 0);
});

test('only the middle of the wheel counts, and a wheel has to be softer or harder to change what it takes', () => {
  const model = PRESETS.worm.build();
  const wide = updateNode(model, 'g2', { width: 60 });
  assert.equal(faceOf(wide, nodeById(wide, 'g2')), faceOf(updateNode(model, 'g2', { width: 40 }), nodeById(model, 'g2')));
  const use = (m) => workOut(m).strength.gears.g2.use;
  assert.ok(use(updateNode(model, 'g2', { material: 'pla' })) > use(model));
  assert.ok(workOut(model).upkeep.wear.some((w) => w.verdict === 'rubs' && /thinner/.test(w.text)));
});

test('it cannot go where its teeth do not fit', () => {
  const model = longer(0);
  assert.deepEqual(likenessOptions(model, 'g3'), []);
  const both = addGear(PRESETS.worm.build(), 'g1', 'bevel').model;
  assert.ok(!isBevel(both, nodeById(both, 'g1')));
  assert.equal(workOut(both).result.status, 'unique');
  // A planetary set can only sit on a shaft, whatever it is asked to do.
  const { model: set, id } = addPlanetary(PRESETS.worm.build(), 'g2');
  assert.equal(nodeById(setParent(set, id, 'g1', 'worm'), id).link, 'shaft');
});

test('a find that is not true for a worm is not given for one', () => {
  const earned = (model) => { const work = workOut(model); return FINDS.filter((f) => ['ratio', 'hunting', 'worm'].includes(f.id) && f.earn({ state: { train: model }, model, result: work.result, strength: work.strength, ratio: 40, events: [] })).map((f) => f.id); };
  assert.deepEqual(earned(PRESETS.worm.build()), ['worm']);
});

test('the files and the report say what it is', () => {
  const model = updateShaft(longer(0), 'g2', { exit: 'none' });
  const node = model.nodes.find((n) => isWorm(model, n));
  const geometry = geometryOf(model, node);
  assert.ok(!gearEntities(geometry, gearOutline(geometry)).some((e) => JSON.stringify(e).includes('GEAR_PROFILE')));
  assert.ok(JSON.stringify(blankEntities(geometry, { bore: 5, width: 26, hand: 1 })).includes('GEAR_PROFILE'));
  for (const n of model.nodes) assert.ok(dimensionRows(geometryOf(model, n), 2).every((r) => Number.isFinite(r.value) && r.from));
  const work = workOut(model);
  const text = JSON.stringify(reportOf(work, {}));
  assert.ok(/Slope of the thread/.test(text) && /for a worm with 1 thread/.test(text) && /screws itself in/.test(text) && /laid flat/.test(text));
  const simple = JSON.stringify(reportOf(workOut(PRESETS.worm.build()), {}));
  assert.ok(/from the middle of Wheel, as you look along the shaft of Worm/.test(JSON.stringify(reportOf(workOut(setSoleDrive(worm({ z: 4 }), 'g2')), {}))));
  assert.ok(/so the worm lies across/.test(simple) && !/laid flat|dashed line/.test(simple));
  assert.ok(assumptionsOf(model).some(([, value]) => /only in the worm/.test(value)));
  assert.ok(!/undefined|NaN/.test(text));
  assert.ok(work.parts.some((p) => /^worm, module 2, 1 thread, right-hand/.test(p.size)) && work.parts.some((p) => /^worm wheel, module 2, 40 teeth/.test(p.size)));
});
