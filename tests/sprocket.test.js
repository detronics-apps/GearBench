import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAINS, chainPitchDiameter, sprocketGeometry, sprocketOutline, chainLinks, linksFor, tautDistance, chainRipple,
} from '../js/sprocket.js';
import {
  PRESETS, solveTrain, addGear, removeNode, updateNode, setParent, shiftChain, setChain, chainEnds, migrateTrain,
  nodeById, scaleTrain, geometryOf, canSprocket,
} from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { chainDrive } from './drives.js';
import { gearboxOf } from '../js/gearbox.js';
import { trainPhases } from '../js/phase.js';
import { shaftLoads } from '../js/loads.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const rpm = (model, id) => solveTrain(model).speeds[id];
const bike = () => PRESETS.bicycle.build();

test('a sprocket is as big as the catalogue says', () => {
  // 08B, 17 teeth: 69.12 mm. 1/2 inch, 46 teeth: 186.1 mm.
  near(chainPitchDiameter(12.7, 17), 69.12, 0.01);
  near(chainPitchDiameter(12.7, 46), 186.1, 0.02);
});

test('the pins sit one pitch apart, and every roller fits in its seat', () => {
  for (const chain of Object.keys(CHAINS)) for (const z of [9, 11, 17, 28, 60]) {
    const g = sprocketGeometry(chain, z);
    const pin = (i) => ({ x: g.r * Math.cos(((i + 0.5) * 2 * Math.PI) / z), y: g.r * Math.sin(((i + 0.5) * 2 * Math.PI) / z) });
    near(Math.hypot(pin(0).x - pin(1).x, pin(0).y - pin(1).y), g.pitch, 1e-9);
    const outline = sprocketOutline(g);
    const gap = Math.min(...outline.map((p) => Math.hypot(p.x - pin(0).x, p.y - pin(0).y)));
    assert.ok(gap >= g.roller / 2, `${chain} ${z}: ${gap}`);
    const rho = outline.map((p) => Math.hypot(p.x, p.y));
    assert.ok(Math.max(...rho) <= g.ra + 1e-9 && Math.max(...rho) > g.r, `${chain} ${z}`);
    near(Math.min(...rho), g.rf, 1e-9);
    // Once round, never doubling back on itself.
    const at = outline.map((p) => Math.atan2(p.y, p.x));
    let turned = 0;
    for (let i = 0; i < at.length; i += 1) {
      let step = at[(i + 1) % at.length] - at[i];
      if (step < -Math.PI) step += 2 * Math.PI;
      assert.ok(step > -1e-9, `${chain} ${z} at ${i}`);
      turned += step;
    }
    near(turned, 2 * Math.PI, 1e-6);
  }
});

test('chain length counts links, and the distance back from it agrees', () => {
  // Two equal wheels: twice the distance plus once round one of them.
  near(chainLinks(12.7, 20, 20, 254), 60);
  assert.equal(linksFor(12.7, 17, 45, 300) % 2, 0);
  for (const c of [250, 300, 421]) near(tautDistance(12.7, 17, 45, chainLinks(12.7, 17, 45, c)), c, 0.02);
  // Eleven teeth is lumpy, forty is not.
  near(chainRipple(11), 0.0405, 1e-4);
  assert.ok(chainRipple(40) < 0.0035);
});

test('shifting moves the chain, changes the back wheel and moves no shaft', () => {
  let model = bike();
  near(rpm(model, 'g3'), (60 * 46) / 17);
  const before = layoutTrain(model).positions;
  model = shiftChain(model, 'g3', 'g2', 'g5');
  assert.deepEqual(chainEnds(model, nodeById(model, 'g3')).map((n) => n.id), ['g2', 'g5']);
  near(rpm(model, 'g3'), (60 * 30) / 28);
  // The whole cassette turns together, whichever cog the chain is on.
  near(rpm(model, 'g5'), rpm(model, 'g3'));
  assert.deepEqual(layoutTrain(model).positions, before);
  // Back where it was hung is not a shift at all.
  assert.equal(nodeById(shiftChain(model, 'g3', 'g1', 'g3'), 'g3').on, undefined);
  // Onto something that is not there: it stays on what it can.
  assert.deepEqual(chainEnds(shiftChain(model, 'g3', 'g9', 'g1'), nodeById(model, 'g3')).length, 2);
});

test('the drawing turns the wheels at the speeds the equations give', () => {
  const model = shiftChain(bike(), 'g3', 'g2', 'g4');
  const layout = layoutTrain(model);
  const { speeds } = solveTrain(model);
  const [a, b] = [0, 0.01].map((t) => trainPhases(model, layout, speeds, t).angles);
  near((b.g4 - a.g4) / (b.g1 - a.g1), 30 / 17, 1e-6);
});

test('taking a cog off puts the chain back on one that is left', () => {
  const model = removeNode(shiftChain(bike(), 'g3', 'g1', 'g5'), 'g5');
  assert.deepEqual(chainEnds(model, nodeById(model, 'g3')).map((n) => n.id), ['g1', 'g3']);
  assert.ok(solveTrain(model).problems.every((p) => p.level !== 'error'));
});

test('a chain hung on a gear brings its own sprocket', () => {
  const { model, id } = addGear(PRESETS.simple.build(), 'g2', 'chain', { z: 20 });
  const wheel = nodeById(model, id);
  assert.equal(wheel.link, 'chain');
  const host = nodeById(model, wheel.parent);
  assert.ok(host.chain && host.link === 'shaft' && host.parent === 'g2');
  assert.equal(nodeById(model, 'g2').chain, undefined, 'the gear is still a gear');
  assert.equal(solveTrain(model).problems.filter((p) => p.level === 'error').length, 0);
});

test('gears and sprockets are never left engaged with each other', () => {
  const kinds = (model) => model.nodes.every((n) => {
    const p = nodeById(model, n.parent);
    if (n.link === 'chain') return !!n.chain && p.chain === n.chain;
    return !['mesh', 'internal', 'belt'].includes(n.link) || (!n.chain && !p.chain);
  });
  // Meshing onto a sprocket hangs it on by chain; chaining to a busy gear makes it a belt.
  const meshed = addGear(chainDrive(), 'g2', 'mesh', { z: 20 });
  assert.equal(nodeById(meshed.model, meshed.id).link, 'chain');
  const asked = updateNode(PRESETS.idler.build(), 'g3', { link: 'chain' });
  assert.equal(nodeById(asked, 'g3').link, 'belt');
  assert.equal(canSprocket(PRESETS.simple.build(), PRESETS.simple.build().nodes[0]), false);
  const moved = setParent(bike(), 'g5', 'g1', 'mesh');
  const hostile = migrateTrain({ nodes: [
    { id: 'g1', z: 20, chain: 'bike' }, { id: 'g2', z: 20, parent: 'g1', link: 'mesh', chain: '16B' },
    { id: 'g3', z: 20, parent: 'g2', link: 'chain', on: ['g7', { a: 1 }], chain: 'rope' },
  ] });
  for (const model of [meshed.model, asked, moved, hostile]) assert.ok(kinds(model), JSON.stringify(model.nodes));
});

test('one chain size for every sprocket the chain can reach', () => {
  const model = setChain(bike(), 'g4', '06B');
  assert.ok(model.nodes.every((n) => n.chain === '06B'));
  assert.equal(setChain(bike(), 'g4', 'rope').nodes[0].chain, 'bike');
});

test('sprockets come in chain sizes, so scaling a train leaves them alone', () => {
  const model = chainDrive();
  near(geometryOf(scaleTrain(model, 0.5), model.nodes[0]).d, geometryOf(model, model.nodes[0]).d);
});

test('the chain clears every sprocket on both shafts, not only the pair it is on', () => {
  const model = updateNode(bike(), 'g3', { distance: 10 });
  const layout = layoutTrain(model);
  const away = Math.hypot(layout.positions.g3.x - layout.positions.g1.x, layout.positions.g3.y - layout.positions.g1.y);
  assert.ok(away > geometryOf(model, nodeById(model, 'g1')).ra + geometryOf(model, nodeById(model, 'g5')).ra);
});

test('the chain pulls the shafts together, by what the sprocket it is on makes of the torque', () => {
  const pull = (front, rear) => {
    const model = shiftChain(bike(), 'g3', front, rear);
    const box = gearboxOf(model, layoutTrain(model), solveTrain(model));
    const [l] = shaftLoads(model, box, solveTrain(model)).g1;
    assert.equal(l.gearId, front);
    assert.ok(l.fx > 0);
    return l.fx;
  };
  // The same foot on a smaller ring pulls the chain harder.
  near(pull('g2', 'g4') / pull('g1', 'g4'), 46 / 30, 1e-6);
});

test('with no box the size is the wheels and their shafts, and no walls are drawn', () => {
  const model = bike();
  const box = gearboxOf(model, layoutTrain(model), solveTrain(model));
  assert.equal(box.side.outer.length + box.top.outer.length, 0);
  const g = geometryOf(model, nodeById(model, 'g1'));
  near(box.size.height, g.da);
  assert.ok(box.size.width >= Math.max(...box.shafts.map((s) => s.z1 - s.z0)));
});
