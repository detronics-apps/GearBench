/** Gears that turn a drive round a corner: js/bevel.js, js/corner.js, and what the rest of the bench makes of them. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { coneOf, bevelVolume, bevelForces, MOST_FACE } from '../js/bevel.js';
import { fold, unfold, zAt, wallsAt, FLAT } from '../js/corner.js';
import { PRESETS, addGear, updateNode, updateShaft, setParent, setSoleDrive, createTrain, geometryOf, isBevel, migrateTrain, nodeById, removeNode, sideOf, shaftIdOf, solveTrain, tipOf, widthOf } from '../js/train.js';
import { workOut } from '../js/bench.js';
import { shaftLoads, shaftStatics } from '../js/loads.js';
import { layoutTrain, coordinateTable } from '../js/layout.js';
import { trainPhases } from '../js/phase.js';
import { assemblyOf, poseOf, reachOf } from '../js/assembly.js';
import { gearSolid, housingSolids, placed, volumeOf } from '../js/solid.js';
import { gearEntities, blankEntities } from '../js/dxf.js';
import { gearOutline } from '../js/involute.js';
import { gearSettings, soloTrain } from '../js/gearbox.js';
import { likenessOptions } from '../js/copies.js';
import { reportOf } from '../js/report.js';
import { boreOutline } from '../js/bore.js';
import { closed } from './closed.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} vs ${b}`);
const corner = () => PRESETS.corner.build();
const frameOf = (box, id) => box.corner.sides.find((s) => s.id === box.gears.find((g) => g.id === id).side).frame;
/** The simple example with a corner on its wheel, and a gear further on. */
const longer = (angle = 0) => {
  let { model, id } = addGear(PRESETS.simple.build(), 'g2', 'bevel', { z: 24, angle });
  ({ model, id } = addGear(model, id, 'shaft', { z: 20 }));
  return addGear(model, id, 'mesh', { z: 30, angle: 90 }).model;
};
const turnedBy = ({ X, Y, Z }, [x, y, z]) => [0, 1, 2].map((i) => X[i] * x + Y[i] * y + Z[i] * z);

test('two cones have their points in one place, and touch along a line', () => {
  for (const [z1, z2] of [[20, 20], [18, 27], [12, 40]]) {
    const [a, b] = [coneOf({ z: z1, mate: z2, m: 2, width: 20 }), coneOf({ z: z2, mate: z1, m: 2, width: 20 })];
    near(a.deltaDeg + b.deltaDeg, 90);
    near(a.R, b.R);
    // How far out the one is at its wide end is how far the other is from the crossing there.
    near(a.pitch, z2); near(b.pitch, z1);
    near(a.face, b.face);
    assert.ok(a.face <= a.R * MOST_FACE + 1e-9);
  }
  // Somebody who asks for longer teeth gets them, up to a point.
  const [wise, own] = [false, true].map((asked) => coneOf({ z: 20, mate: 20, m: 2, width: 100, own: asked }));
  near(own.face, own.R / 2);
  assert.ok(wise.face < own.face);
});

test('its solid has no gaps, whichever way it points and with any hole', () => {
  const model = corner();
  for (const node of model.nodes) for (const tip of [1, -1]) for (const bore of [null, { type: 'plain', diameter: 8 }, { type: 'keyway', diameter: 8 }]) {
    const geometry = { ...geometryOf(model, node), tip };
    const resolved = bore && boreOutline(bore);
    const solid = gearSolid(geometry, { width: 10, bore: resolved });
    closed(solid, `${node.id} ${tip} ${bore?.type}`);
    if (!bore) near(volumeOf(solid) / bevelVolume(geometry.cone), 1, 0.05);
    let [low, high] = [Infinity, -Infinity];
    for (let i = 2; i < solid.length; i += 3) { low = Math.min(low, solid[i]); high = Math.max(high, solid[i]); }
    near(low, 0, 1e-6); near(high, widthOf(model, node), 1e-6);
  }
});

test('one in and two out of the sides, that turn opposite ways', () => {
  const work = workOut(corner());
  assert.equal(work.result.status, 'unique');
  assert.deepEqual(work.problems.filter((p) => p.level !== 'info'), []);
  const { speeds } = work.result;
  near(Math.abs(speeds.g2), 10 * (18 / 27));
  // Each turns the same way in its own drawing, so round the one line that both lie on they go opposite ways.
  near(speeds.g2, speeds.g3);
  const [ahead, back] = ['g2', 'g3'].map((id) => frameOf(work.box, id).Z);
  near(ahead[0] + back[0], 0);
  near(Math.abs(ahead[0]), 1);
});

test('folded up, the shafts cross in one place and the teeth go equally fast there', () => {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const model of [corner(), longer(0), longer(90), longer(180), longer(-90)]) {
    const { box, result } = workOut(model);
    for (const node of model.nodes.filter((n) => n.link === 'bevel')) {
      const [a, b] = [node.parent, node.id].map((id) => box.gears.find((g) => g.id === id));
      const [fa, fb] = [a, b].map((g) => frameOf(box, g.id));
      const [p, q] = [fold(fa, [a.x, a.y, zAt(a)]), fold(fb, [b.x, b.y, zAt(b)])];
      p.forEach((v, i) => near(v, q[i]));
      near(fa.Z.reduce((sum, v, i) => sum + v * fb.Z[i], 0), 0);
      // The line where they touch, from the crossing to the wide end.
      const line = [0, 1, 2].map((i) => -a.geometry.tip * fa.Z[i] * a.geometry.cone.pitch - b.geometry.tip * fb.Z[i] * b.geometry.cone.pitch);
      const [va, vb] = [[fa, a], [fb, b]].map(([f, g]) => cross(f.Z.map((v) => v * result.speeds[g.id]), line));
      va.forEach((v, i) => near(v, vb[i]));
      assert.ok(Math.hypot(...va) > 1);
    }
  }
  const { frame } = workOut(longer(90)).box.corner.sides[1];
  [3, -7, 11].forEach((v, i) => near(unfold(frame, fold(frame, [3, -7, 11]))[i], v));
});

test('what the one pushes on the other comes back just as hard the other way', () => {
  for (const model of [corner(), longer(90)]) {
    const { box, result } = workOut(model);
    const loads = shaftLoads(model, box, result);
    // Of the example the two together, as one cone is pushed from both sides.
    const total = [0, 0, 0];
    for (const shaft of box.shafts) for (const l of loads[shaft.id].filter((it) => isBevel(model, nodeById(model, it.gearId)))) {
      turnedBy(frameOf(box, l.gearId), [l.fx, l.fy, l.fz]).forEach((v, i) => { total[i] += v; });
      const { cone, tip } = geometryOf(model, nodeById(model, l.gearId));
      near(l.r, cone.mean.r);
      assert.ok(l.fz * tip < 0, 'away from the crossing');
    }
    total.forEach((v) => near(v, 0, 1e-6));
    for (const shaft of box.shafts) if (loads[shaft.id].length) assert.ok(shaftStatics(shaft, loads[shaft.id]).bearings.every((b) => Number.isFinite(b.radial)));
  }
  const cone = coneOf({ z: 20, mate: 20, m: 2, width: 9 });
  const f = bevelForces({ cone, alphaDeg: 20 }, 2);
  near(f.tangential, 2000 / cone.mean.r);
  near(f.radial, f.axial);
});

test('a gear with ordinary teeth gets a cone beside it, and the other way round', () => {
  const { model, id } = addGear(PRESETS.simple.build(), 'g2', 'bevel', { z: 24 });
  const node = nodeById(model, id);
  assert.notEqual(node.parent, 'g2');
  assert.equal(shaftIdOf(model, node.parent), shaftIdOf(model, 'g2'));
  assert.ok(isBevel(model, nodeById(model, node.parent)) && !isBevel(model, nodeById(model, 'g2')));
  // And a gear that has to mesh with a cone gets an ordinary one beside that.
  const more = addGear(model, id, 'mesh', { z: 30 });
  const last = nodeById(more.model, more.id);
  assert.equal(last.link, 'mesh');
  assert.ok(!isBevel(more.model, nodeById(more.model, last.parent)));
  // Take the corner away, and what is left is an ordinary gear again.
  const without = removeNode(model, id);
  assert.ok(without.nodes.every((n) => !isBevel(without, n)));
  assert.equal(workOut(without).box.corner, null);
});

test('the walls of a box are square to each other, so a corner goes one of four ways', () => {
  for (const [asked, got] of [[10, 0], [50, 90], [-80, -90], [170, 180], [-179, 180]]) assert.equal(nodeById(updateNode(corner(), 'g2', { angle: asked }), 'g2').angle, got);
  // Two that meet the same cone are the same size, whichever you change.
  const wider = updateNode(corner(), 'g3', { z: 36 });
  assert.equal(nodeById(wider, 'g2').z, 36);
  assert.equal(nodeById(wider, 'g1').z, 18);
});

test('it survives saving, and a file cannot ask for anything else', () => {
  for (const model of [corner(), longer(90), updateNode(longer(0), 'g3', { tip: -1 })]) {
    const again = migrateTrain(JSON.parse(JSON.stringify(model)));
    assert.deepEqual(layoutTrain(again).positions, layoutTrain(model).positions);
    for (const n of model.nodes) assert.equal(tipOf(again, nodeById(again, n.id)), tipOf(model, n));
  }
  const odd = migrateTrain({ ...corner(), nodes: corner().nodes.map((n) => ({ ...n, angle: 33, helix: 'helical', x: 0.4, tip: 7, shape: { n: 2, per: 9 }, mate: 3 })) });
  assert.ok(odd.nodes.every((n) => !n.helix && !n.x && !n.shape && !n.mate));
  assert.ok(odd.nodes.every((n) => [1, -1].includes(tipOf(odd, n))));
  workOut(odd);
});

test('one box round all of it, with a bearing in the wall that every shaft comes to', () => {
  for (const model of [corner(), longer(0), longer(90), longer(180), longer(-90)]) {
    const { box, layout, result, problems } = workOut(model);
    const { tray, lid } = housingSolids(box);
    closed(tray, 'box'); closed(lid, 'lid');
    const { inner, outer, sides } = box.corner;
    near(box.size.length, outer.x1 - outer.x0);
    // Every gear is inside it, wherever it was folded to.
    for (const g of box.gears) for (const [x, y] of [[g.r, 0], [-g.r, 0], [0, g.r], [0, -g.r]]) for (const z of [g.z0, g.z1]) {
      const p = fold(frameOf(box, g.id), [g.x + x, g.y + y, z]);
      ['x', 'y', 'z'].forEach((key, i) => assert.ok(p[i] > inner[`${key}0`] - 1e-6 && p[i] < inner[`${key}1`] + 1e-6, `${g.id} ${key}`));
    }
    for (const s of box.shafts) {
      // With something in the way at its only free end nothing can hold it, and then it says so.
      assert.equal(s.bearings.length === 0, problems.some((p) => p.level === 'error' && p.hits?.includes(`shaft ${s.id}`) && /Nothing holds/.test(p.text)), s.id);
      const { frame } = sides.find((side) => side.id === s.side);
      for (const b of s.bearings) {
        const p = fold(frame, [s.x, s.y, b.side === 'top' ? b.z0 : b.z1]);
        // In a wall: between the inside and the outside of the box in the direction of its shaft.
        const i = frame.Z.findIndex((v) => Math.abs(v) > 0.5);
        const key = 'xyz'[i];
        assert.ok(Math.min(Math.abs(p[i] - outer[`${key}0`]), Math.abs(p[i] - outer[`${key}1`])) < box.wall + 0.01, `${s.id} ${b.side}`);
      }
    }
    // All parts, turned and folded, keep to the room they say they take.
    const reach = reachOf(box);
    const phases = trainPhases(model, layout, result.speeds, 0.4);
    for (const part of assemblyOf(model, layout, box)) {
      const at = placed(part.build(), poseOf(part, phases));
      closed(at, `${part.name}, folded`);
      for (let i = 0; i < at.length; i += 3) assert.ok(at[i] > reach.x0 - 1 && at[i] < reach.x1 + 1 && at[i + 1] > reach.y0 - 1 && at[i + 2] < reach.z1 + 1, part.name);
    }
  }
});

test('the shaft round the corner stops before the crossing, and says what that means', () => {
  const { box, problems } = workOut(corner());
  for (const id of ['g2', 'g3']) {
    const shaft = box.shafts.find((s) => s.id === id);
    assert.equal(shaft.bearings.length, 1);
    const gear = box.gears.find((g) => g.id === id);
    const crossing = zAt(gear);
    assert.ok(shaft.design.z0 > crossing || shaft.design.z1 < crossing);
    assert.ok(['left', 'right'].includes(shaft.ends[shaft.bearings[0].side]));
  }
  assert.ok(problems.some((p) => p.level === 'info' && /one end only/.test(p.text)));
  // A plain bush is longer, but it does not hold the push along the shaft.
  assert.ok(workOut(updateShaft(corner(), 'g2', { bearing: 'bush' })).upkeep.problems.some((p) => /The cone on Ahead/.test(p.text)));
  // Its motor goes to the only wall it has.
  const turned = workOut(updateShaft(setSoleDrive(corner(), 'g2'), 'g2', { motor: { type: 'nema17' } })).box.shafts.find((s) => s.id === 'g2');
  assert.equal(turned.ends[turned.motor.side], 'right');
});

test('what comes from round a corner and is in the way turns red', () => {
  assert.equal(workOut(longer(0)).problems.filter((p) => /round the corner/.test(p.text)).length, 0);
  // A big gear beside the cone on the first shaft, on the side of its narrow end: right where the others are.
  let { model } = addGear(corner(), 'g1', 'shaft', { z: 60, side: 'above' });
  model = updateNode(model, 'g1', { tip: -1 });
  const { problems, red } = workOut(model);
  const said = problems.find((p) => /comes from round the corner/.test(p.text));
  assert.equal(said?.level, 'error');
  assert.ok(red.has(model.nodes.at(-1).id));
});

test('racks, screws, feet and a split round a corner say that they are not there yet', () => {
  const model = { ...corner(), box: { ...corner().box, screws: { d: 4, count: 0 }, feet: { d: 4, count: 2 } } };
  const { box, problems } = workOut(model);
  assert.ok(!box.mount);
  assert.ok(problems.some((p) => /no screws, feet or split/.test(p.text)));
});

test('a cone is only like itself, and keeps its teeth', () => {
  const model = corner();
  assert.deepEqual(likenessOptions(model, 'g2'), []);
  const other = addGear(PRESETS.simple.build(), 'g2', 'bevel', { z: 24 }).model;
  assert.ok(likenessOptions(other, 'g1').every((n) => !isBevel(other, n)));
  assert.equal(setParent(other, 'g2', 'g1', 'mesh').nodes.length, other.nodes.length);
});

test('the places of gears have three sizes, and the cutting file says it is not flat', () => {
  const model = longer(0);
  const { layout, box } = workOut(model);
  const rows = coordinateTable(model, layout, 'g1', box);
  assert.ok(rows.every((r) => Number.isFinite(r.z)));
  near(rows[0].x, 0); near(rows[0].z, 0);
  // Behind the corner the gears lie one behind the other along x, at the height of the first shafts.
  const last = rows.find((r) => r.id === 'g5');
  near(last.y, rows.find((r) => r.id === 'g2').y);
  const geometry = geometryOf(model, nodeById(model, 'g3'));
  assert.ok(!gearEntities(geometry, gearOutline(geometry)).some((e) => JSON.stringify(e).includes('GEAR_PROFILE')));
  assert.ok(JSON.stringify(blankEntities(geometry, { bore: 5 })).includes('GEAR_PROFILE'));
});

test('one gear by itself keeps the slope it has in the train', () => {
  const model = longer(0);
  const solo = soloTrain(gearSettings(model, 'g3'));
  const [there, here] = [geometryOf(model, nodeById(model, 'g3')), geometryOf(solo, solo.nodes[0])];
  near(there.cone.deltaDeg, here.cone.deltaDeg);
  near(there.cone.face, here.cone.face);
  assert.equal(there.tip, here.tip);
  assert.equal(solo.nodes[0].mate, 24);
});

test('the report gives every shaft a place in its own wall, and says how to put a corner together', () => {
  const model = longer(0);
  const work = workOut(model);
  const text = JSON.stringify(reportOf(work, {}));
  assert.ok(/laid flat/.test(text) && /Z goes down into the box/.test(text));
  assert.ok(/right wall/.test(text) && /from the middle of the other shaft/.test(text));
  assert.ok(/they cross/.test(text) && !/undefined|NaN/.test(text));
  assert.ok(work.parts.some((p) => /bevel gear/.test(p.size ?? p.what ?? JSON.stringify(p))));
});

test('names of walls', () => {
  assert.deepEqual(wallsAt(FLAT), { top: 'top', bottom: 'bottom' });
  assert.deepEqual(wallsAt({ ...FLAT, Z: [-1, 0, 0] }), { top: 'right', bottom: 'left' });
  assert.equal(sideOf(corner(), 'g2'), 'g2');
  assert.equal(solveTrain(createTrain()).status, 'unique');
});
