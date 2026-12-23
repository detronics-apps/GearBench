/** Gears that are not round: js/oval.js, and what the rest of the bench makes of them. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeOf, shaftsApart, ovalAngle, mostHeight, fits, curveOf, SHAPES } from '../js/oval.js';
import { gearOutline } from '../js/involute.js';
import { gearSolid, volumeOf } from '../js/solid.js';
import { PRESETS, addGear, createTrain, geometryOf, isShaped, migrateTrain, setShape, solveTrain, trainProblems, updateNode, meshApart } from '../js/train.js';
import { addRack } from '../js/rack.js';
import { settleHalves } from '../js/halves.js';
import { anglesAt, speedsOver } from '../js/phase.js';
import { layoutTrain } from '../js/layout.js';
import { trainStrength } from '../js/gearbox.js';
import { workOut, shakeTorque } from '../js/bench.js';
import { gearEntities } from '../js/dxf.js';
import { reportOf } from '../js/report.js';
import { closed } from './closed.js';

const TAU = Math.PI * 2;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} vs ${b}`);
const oval = () => PRESETS.oval.build();
/** Two gears, the first with `n` sides. */
const pair = (n, z1, z2, flat = 0.8) => setShape(addGear({ ...createTrain(), nodes: [{ id: 'g1', kind: 'gear', name: 'A', z: z1, parent: null, link: null, angle: 0 }], nextId: 2 }, 'g1', 'mesh', { z: z2 }).model, 'g1', { n, flat });

test('the reaches of two that mesh always add up to the distance between the shafts, and they roll equally far', () => {
  for (const [a, b] of [[1, 1], [2, 2], [4, 4], [2, 4], [1, 3], [3, 5]]) {
    const by = 0.7 * Math.min(mostHeight(a, 14), mostHeight(b, 14));
    const [one, two] = [a, b].map((n) => shapeOf({ n, per: 14, by }, 2));
    assert.ok(fits(one, two));
    const reach = (s, angle) => s.p / (1 + s.e * Math.cos(s.n * angle));
    let last = null;
    for (let turn = 0; turn < TAU; turn += 0.01) {
      const other = ovalAngle(one, two, 0, turn);
      const [ra, rb] = [reach(one, -turn), reach(two, Math.PI - other)];
      near(ra + rb, shaftsApart(one, two), 1e-9);
      // Over a small step the edges move alike. In the middle of it, to leave out the bend.
      if (last) near((0.01 * (ra + last.ra)) / 2, ((last.other - other) * (rb + last.rb)) / 2, 2e-4);
      last = { ra, rb, other };
    }
    near(ovalAngle(one, two, 0, TAU) - ovalAngle(one, two, 0, 0), (-TAU * a) / b, 1e-9);
  }
});

test('the edge is as long as all of its teeth need', () => {
  for (const n of Object.keys(SHAPES).map(Number)) {
    const curve = curveOf(shapeOf({ n, per: 12, by: mostHeight(n, 12) }, 2), 4000);
    const length = curve.reduce((sum, p, i) => { const q = curve[(i + 1) % curve.length]; return sum + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
    near(length, n * 12 * Math.PI * 2, 0.01);
  }
});

const inside = (p, loop) => {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
    const [a, b] = [loop[i], loop[j]];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) odd = !odd;
  }
  return odd;
};

test('the teeth never run into each other, and are never far apart', () => {
  for (const [n, z1, z2] of [[2, 32, 32], [4, 40, 40], [1, 24, 24], [2, 24, 48]]) {
    const model = pair(n, z1, z2);
    const { layout, result } = workOut(model);
    const [a, b] = model.nodes.map((node) => ({ at: layout.positions[node.id], points: gearOutline(geometryOf(model, node), { flankSteps: 8 }), id: node.id }));
    for (let t = 0; t < 6; t += 0.71) {
      const { angles } = anglesAt(model, layout, result.speeds, t);
      const [one, two] = [a, b].map(({ at, points, id }) => points.map((p) => ({ x: at.x + p.x * Math.cos(angles[id]) - p.y * Math.sin(angles[id]), y: at.y + p.x * Math.sin(angles[id]) + p.y * Math.cos(angles[id]) })));
      assert.ok(!one.some((p) => inside(p, two)) && !two.some((p) => inside(p, one)), `${n} sides at ${t} s`);
      const gap = Math.min(...one.map((p) => Math.min(...two.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
      assert.ok(gap < 0.35, `${n} sides at ${t} s: ${gap} mm apart`);
    }
  }
});

test('in the example the outer two turn evenly and alike, and the middle one does not', () => {
  const model = oval();
  const { layout, result, problems } = workOut(model);
  assert.deepEqual(problems.filter((p) => p.level !== 'info'), []);
  const over = speedsOver(model, layout, result.speeds);
  near(over.g1.high - over.g1.low, 0, 1e-6);
  near(over.g3.high - over.g3.low, 0, 1e-6);
  assert.ok(over.g2.high > 2.5 * over.g2.low);
  // Over a whole turn it is what the numbers of teeth say.
  near(over.g2.curve.reduce((sum, v) => sum + v, 0) / over.g2.curve.length, result.speeds.g2, 0.2);
});

test('the gear that is driven turns evenly, whichever one it is', () => {
  for (const id of ['g2', 'g3']) {
    const model = { ...oval(), drives: { [id]: 10 } };
    const { layout, result } = workOut(model);
    const at = [0, 0.4, 0.8, 1.2, 3.7].map((t) => [t, anglesAt(model, layout, result.speeds, t).angles[id]]);
    for (const [t, angle] of at) near(angle - at[0][1], (t * TAU) / 6, 1e-6);
  }
});

test('whatever changes, those that mesh keep fitting each other', () => {
  const same = (model) => { const [first, ...rest] = model.nodes.filter(isShaped).map((n) => n.shape); for (const s of rest) assert.ok(fits(first, s)); for (const n of model.nodes.filter(isShaped)) assert.equal(n.z, n.shape.n * n.shape.per); };
  const model = oval();
  const teeth = (m) => m.nodes.map((n) => n.z);
  const set = (id, z) => settleHalves(updateNode(model, id, { z }));
  // The first one keeps its sides, and the rest get as many teeth on each.
  assert.deepEqual(teeth(set('g1', 40)), [40, 40, 40]);
  assert.deepEqual(teeth(set('g1', 37)), [38, 38, 38]);
  assert.deepEqual(teeth(set('g1', 35)), [34, 34, 34]);
  // Another one gets more sides.
  assert.deepEqual(teeth(set('g2', 72)), [36, 72, 36]);
  assert.equal(set('g2', 72).nodes[1].shape.n, 4);
  for (const m of [set('g1', 44), set('g2', 54), setShape(model, 'g3', { n: 4 }), setShape(model, 'g2', { flat: 0.3 }), settleHalves(addGear(model, 'g2', 'mesh', { z: 50 }).model)]) {
    same(m);
    assert.deepEqual(settleHalves(m), m, 'settling twice changes something');
    assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(m))).nodes, m.nodes);
  }
  assert.ok(!setShape(model, 'g2', { n: 0 }).nodes.some((n) => n.shape));
  assert.equal(meshApart(model, model.nodes[0], model.nodes[1]), shaftsApart(geometryOf(model, model.nodes[0]).shape, geometryOf(model, model.nodes[1]).shape));
});

test('it says what does not go with a shape, and where', () => {
  const wrong = (model) => trainProblems(model, solveTrain(model)).filter((p) => /round/.test(p.text));
  for (const link of ['internal', 'belt']) {
    const { model } = addGear(oval(), 'g3', link, { z: 60 });
    assert.deepEqual(wrong(settleHalves(model)).filter((p) => p.level === 'error').map((p) => p.nodeId), ['g3'], link);
  }
  assert.deepEqual(wrong(addRack(oval(), 'g1').model).map((p) => p.nodeId), ['g1']);
  assert.ok(wrong(pair(2, 24, 24, 1)).some((p) => /sharp/.test(p.text)));
  assert.ok(wrong(pair(1, 40, 40, 1)).length === 0);
  // Out of a file that somebody changed by hand.
  const odd = oval(); odd.nodes[1].shape.by = 3;
  assert.ok(wrong(odd).some((p) => /does not fit/.test(p.text)));
  for (const shape of [{ n: 'x', per: 3 }, 7, null, { n: 2 }, { n: NaN, per: 2 }]) assert.ok(!migrateTrain({ ...oval(), nodes: [{ ...oval().nodes[0], shape }] }).nodes[0].shape);
});

test('its solid is closed, and its ends do not fold over themselves', () => {
  for (const [n, z] of [[1, 24], [2, 24], [4, 40]]) {
    const model = pair(n, z, z, 1);
    const g = geometryOf(model, model.nodes[0]);
    const solid = gearSolid(g, { width: 10, features: [{ kind: 'hole', d: 3, r: 6, count: 3, start: 0 }], fine: true });
    closed(solid, `${n} sides`);
    const outline = gearOutline(g, { flankSteps: 24 });
    const area = outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + (p.x * q.y - q.x * p.y) / 2; }, 0) - 3 * Math.PI * 2.25;
    near(volumeOf(solid) / 10, area, area * 0.002);
  }
});

test('it can take less than a round one, because it pushes harder where it is narrow', () => {
  const can = (model) => trainStrength(model, solveTrain(model)).gears.g1.torque;
  const [round, flat, flatter] = [pair(0, 40, 40), pair(2, 40, 40, 0.4), pair(2, 40, 40, 0.9)].map(can);
  assert.ok(round > flat && flat > flatter, `${round} ${flat} ${flatter}`);
  assert.equal(shapeOf({ n: 2, per: 20, by: 0 }, 2).peak.toFixed(9), '1.000000000');
});

test('the report has the shape, and says how to put them together', () => {
  const said = JSON.stringify(reportOf(workOut(oval())));
  assert.match(said, /widest place of one is against the narrowest/);
  assert.match(said, /oval, 25\.73 mm from its middle/);
  assert.doesNotMatch(JSON.stringify(reportOf(workOut(PRESETS.simple.build()))), /not round/);
});

test('its drawing has the line it rolls on instead of circles', () => {
  const model = oval();
  const g = geometryOf(model, model.nodes[0]);
  const kinds = (geometry) => gearEntities(geometry, gearOutline(geometry)).filter((e) => e.type === 'circle').length;
  assert.equal(kinds(g), 0);
  assert.ok(kinds(geometryOf(model, { ...model.nodes[0], shape: undefined })) >= 2);
});

test('it warns that it shakes when it turns fast, and what that takes grows with the square of the speed', () => {
  const at = (rpm) => { const model = { ...oval(), drives: { g1: rpm } }; const { layout, result, problems } = workOut(model); return { torque: shakeTorque(model, layout, result), warns: problems.some((p) => /shake/.test(p.text)) }; };
  assert.ok(!at(10).warns && at(1000).warns);
  near(at(1000).torque / at(10).torque, 10000, 1);
  assert.equal(shakeTorque(PRESETS.simple.build(), layoutTrain(PRESETS.simple.build()), solveTrain(PRESETS.simple.build())), 0);
});
