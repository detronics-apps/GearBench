import test from 'node:test';
import assert from 'node:assert/strict';
import { planetaryTrain, plainCompound } from './fixtures.js';
import {
  createTrain, PRESETS, addGear, updateNode, updateShaft, solveTrain, scaleTrain, setGroup,
  migrateTrain, geometryOf, nodeById, handOf, setDrive,
} from '../js/train.js';
import { layoutTrain, linkDistance } from '../js/layout.js';
import {
  BEARINGS, bearingFor, shaftsOf, gearboxOf, unionOutline, fitScale, trainStrength, shaftIdOf, boreSpecOf,
  gearSettings, applyGearSettings, soloTrain, fitTrain,
} from '../js/gearbox.js';
import { gearOutline } from '../js/involute.js';

const near = (a, b, tol = 1e-6, note = '') => assert.ok(Math.abs(a - b) <= tol, `${note} ${a} vs ${b}`);
const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
const role = (model) => Object.fromEntries(shaftsOf(model, solveTrain(model)).map((s) => [s.id, `${s.role}/${s.exit}`]));
const area = (loop) => Math.abs(loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0)) / 2;
const wrap = (model) => ({ ...model, box: { ...model.box, mode: 'wrap' } });

test('roles follow from the train: in at the bottom, out at the top, idlers inside', () => {
  assert.deepEqual(role(createTrain()), { g1: 'input/bottom', g2: 'output/top' });
  assert.deepEqual(role(PRESETS.idler.build()), { g1: 'input/bottom', g2: 'idler/none', g3: 'output/top' });
  assert.deepEqual(role(PRESETS.compound.build()), { g1: 'input/bottom', g2: 'idler/none', g4: 'output/top' });
});

test('a second branch makes a second output, on the side away from the input', () => {
  const { model } = addGear(createTrain(), 'g1', 'mesh', { z: 36, angle: 180 });
  assert.deepEqual(role(model), { g1: 'input/bottom', g2: 'output/top', g3: 'output/top' });
});

test('a role can be overridden, and an idler sent outside becomes an output', () => {
  const model = updateShaft(updateNode(PRESETS.idler.build(), 'g2', { loose: undefined }), 'g2', { exit: 'both' });
  assert.equal(role(model).g2, 'output/both');
  assert.equal(role(updateShaft(createTrain(), 'g2', { exit: 'none' })).g2, 'idler/none');
});

test('gears on one shaft are one shaft, and share its size', () => {
  const model = PRESETS.compound.build();
  assert.equal(shaftIdOf(model, 'g3'), 'g2');
  const shaft = shaftsOf(model, solveTrain(model)).find((s) => s.id === 'g2');
  assert.deepEqual(shaft.gearIds, ['g2', 'g3']);
  for (const id of shaft.gearIds) assert.equal(boreSpecOf(nodeById(model, id), shaft).diameter, shaft.d);
});

test('shafts get thicker as the torque goes up', () => {
  const [a, b, c] = shaftsOf(PRESETS.compound.build(), solveTrain(PRESETS.compound.build()));
  assert.ok(a.d < b.d && b.d < c.d, `${a.d} ${b.d} ${c.d}`);
});

test('the bearing table is in order, and every weight is bigger than the last', () => {
  let last = 0;
  for (const [bore, light, standard, heavy] of BEARINGS) {
    assert.ok(bore > last);
    assert.ok(bore < light[0] && light[0] < standard[0] && standard[0] < heavy[0], String(bore));
    assert.ok(light[1] <= standard[1] && standard[1] <= heavy[1], String(bore));
    const [a, b, c] = ['light', 'standard', 'heavy'].map((weight) => bearingFor(bore, weight).C);
    assert.ok((a <= b || bore === 3) && b < c, String(bore));
    last = bore;
  }
  assert.deepEqual(bearingFor(20), { series: 'standard', d: 20, D: 42, B: 12, C: 9950, exact: true });
  assert.equal(bearingFor(21).d, 20);
  assert.equal(bearingFor(20, 'none'), null);
});

test('the outline of overlapping rectangles drops the overlap', () => {
  const r = (x0, x1, y0, y1) => ({ x0, x1, y0, y1 });
  assert.equal(unionOutline([r(0, 4, 0, 2)])[0].length, 4);
  const [step, ...rest] = unionOutline([r(0, 4, 0, 2), r(2, 6, 1, 3)]);
  assert.equal(rest.length, 0);
  assert.equal(step.length, 8);
  near(area(step), 8 + 8 - 2);
  assert.equal(unionOutline([r(0, 1, 0, 1), r(5, 6, 0, 1)]).length, 2);
  // Four bars round a hole: an outside and an inside.
  assert.equal(unionOutline([r(0, 9, 0, 1), r(0, 9, 8, 9), r(0, 1, 0, 9), r(8, 9, 0, 9)]).length, 2);
});

test('every gear clears the wall by exactly the clearance, in both kinds of box', () => {
  const model = PRESETS.compound.build();
  for (const each of [model, wrap(model)]) {
    const box = boxOf(each);
    for (const g of box.gears) {
      const home = box.rooms.find((r) => r.x0 <= g.x0 - 10 + 1e-9 && r.x1 >= g.x1 + 10 - 1e-9
        && r.z0 <= g.z0 - 10 + 1e-9 && r.z1 >= g.z1 + 10 - 1e-9);
      assert.ok(home, `${each.box.mode}: ${g.id} is not inside a room`);
    }
  }
});

test('a rectangle is one room; shrink-wrap follows the gear sets and uses less space', () => {
  const model = { ...PRESETS.compound.build(), box: createTrain().box };
  const rect = boxOf(model);
  const wrapped = boxOf(wrap(model));
  assert.equal(rect.rooms.length, 1);
  assert.equal(wrapped.rooms.length, 2);
  assert.equal(rect.top.outer[0].length, 4);
  assert.equal(wrapped.side.outer.length, 1, 'the two rooms join up into one box');
  assert.ok(area(wrapped.side.outer[0]) < area(rect.side.outer[0]));
  assert.deepEqual(wrapped.size, rect.size, 'the outside limits are the same either way');
  // Its two ends are flat, as in the file that gets printed, so every shaft has to reach those.
  assert.deepEqual(wrapped.top, rect.top);
  for (const s of wrapped.shafts) assert.deepEqual([s.z0, s.z1], [wrapped.outer.z0, wrapped.outer.z1], s.id);
  // One mesh has nothing to wrap round.
  assert.deepEqual(boxOf(wrap(createTrain())).top, boxOf(createTrain()).top);
});

test('the box gets longer sideways and wider with every gear on a shaft', () => {
  const one = boxOf(createTrain()).size;
  const longer = boxOf(addGear(createTrain(), 'g2', 'mesh', { z: 20 }).model).size;
  assert.ok(longer.length > one.length);
  near(longer.width, one.width);
  const stacked = boxOf(addGear(createTrain(), 'g2', 'shaft', { z: 20 }).model).size;
  near(stacked.width, one.width + 20 + 5);
});

test('three gears on one shaft sit side by side, and can go either side of the first', () => {
  let model = addGear(createTrain(), 'g2', 'shaft').model;
  model = addGear(model, 'g2', 'shaft').model;
  assert.deepEqual(layoutTrain(model).planes, { g1: 0, g2: 0, g3: 1, g4: 2 });
  model = updateNode(model, 'g4', { side: 'below' });
  assert.deepEqual(layoutTrain(model).planes, { g1: 1, g2: 1, g3: 2, g4: 0 });
  const box = boxOf(model);
  for (const a of box.gears) {
    for (const b of box.gears) {
      if (a.id < b.id && a.x === b.x && a.y === b.y) assert.ok(a.z1 <= b.z0 || b.z1 <= a.z0, `${a.id} ${b.id}`);
    }
  }
});

test('scaling to fit lands on the size asked for, never over it', () => {
  for (const preset of Object.values(PRESETS)) {
    // Sprockets and pulleys come in the size their chain or belt does.
    if (preset.build().nodes.some((n) => n.chain || n.belt)) continue;
    for (const mode of ['rect', 'wrap']) {
      // A motor does not scale, so that is a test of its own.
      const model = { ...preset.build(), shafts: {}, box: { mode, clearance: 8, wall: 6, base: mode === 'wrap' ? 12 : null } };
      for (const fit of [{ length: 100, height: 0, width: 0 }, { length: 100, height: 50, width: 0 }, { length: 0, height: 0, width: 30 }]) {
        const { size } = boxOf(fitTrain({ ...model, fit }));
        const tightest = Math.max(...Object.keys(fit).filter((k) => fit[k]).map((k) => size[k] / fit[k]));
        assert.ok(tightest <= 1 + 1e-9 && tightest > 0.985, `${preset.label} ${mode} ${JSON.stringify(fit)}: ${tightest}`);
      }
    }
  }
  assert.equal(fitScale({ length: 10, height: 10, width: 10 }, { length: 0 }), null);
});

test('scaling to fit goes round a motor, and leaves the train alone when the motor by itself is too big', () => {
  const gripper = PRESETS.rack.build();
  const small = fitTrain({ ...gripper, fit: { length: 70, height: 0, width: 0 } });
  const { length } = boxOf(small).size;
  assert.ok(length <= 70 && length > 69, String(length));
  const never = { ...gripper, fit: { length: 40, height: 0, width: 0 } };
  assert.equal(fitTrain(never), never);
});

test('scaling changes no tooth count and no speed', () => {
  const model = PRESETS.compound.build();
  const small = scaleTrain(model, 0.37);
  assert.deepEqual(small.nodes.map((n) => n.z), model.nodes.map((n) => n.z));
  assert.deepEqual(solveTrain(small).speeds, solveTrain(model).speeds);
  assert.equal(scaleTrain(model, 0), model);
});

test('a ring is held from its closed side and its pinion from the open one', () => {
  const box = boxOf(PRESETS.ring.build());
  const [pinion, ring] = box.shafts;
  assert.deepEqual(pinion.reach, { bottom: true, top: false });
  assert.deepEqual(ring.reach, { bottom: false, top: true });
  assert.deepEqual(box.problems.filter((p) => p.level === 'error'), []);
  const through = boxOf(updateShaft(PRESETS.ring.build(), 'g1', { exit: 'top' }));
  assert.ok(through.problems.some((p) => /closed on that side/.test(p.text)));
});

test('no preset opens on a gearbox problem', () => {
  for (const preset of Object.values(PRESETS)) {
    for (const model of [preset.build(), wrap(preset.build())]) {
      // The handle of the ring drive needs the open air, and says so if you put a box round it.
      const boxed = preset === PRESETS.ring && model.box.mode === 'wrap';
      // Something to know is not a problem: round a corner a shaft is held at one end.
      const problems = boxOf(model).problems.filter((p) => p.level !== 'info');
      assert.equal(problems.length, boxed ? 1 : 0, `${preset.label}: ${JSON.stringify(problems)}`);
    }
  }
});

test('a shaft through another gear is caught, and so are crowded bearings', () => {
  // Fold the last gear back over the input: fine on paper, not with a shaft there.
  const folded = updateNode(PRESETS.compound.build(), 'g4', { angle: 180 });
  assert.ok(boxOf(folded).problems.some((p) => /runs straight through Output/.test(p.text)));
  const tiny = scaleTrain(createTrain(), 0.3);
  assert.ok(boxOf(tiny).problems.length > 0);
});

test('an old or bare planetary train still gets a box', () => {
  const box = boxOf(migrateTrain(planetaryTrain()));
  assert.ok(Number.isFinite(box.size.length) && box.size.width > 0);
  assert.ok(Number.isFinite(boxOf(planetaryTrain()).size.width));
});

/* ------------------------------------------------------------- helical -- */

const helical = (model, helix = 'helical', betaDeg = 20) => setGroup(model, 'g1', { helix, betaDeg });

test('a helical gear is bigger for the same cutter, by 1/cos β, and still meshes', () => {
  const model = helical(createTrain());
  const g = geometryOf(model, nodeById(model, 'g1'));
  near(g.d, 36 / Math.cos((20 * Math.PI) / 180), 1e-9);
  near(g.addendum, 2, 1e-9, 'tooth height is still the cutter\'s');
  near(g.dedendum, 2.5, 1e-9);
  near(linkDistance(model, nodeById(model, 'g2')), 72 / Math.cos((20 * Math.PI) / 180), 1e-9);
  assert.deepEqual(solveTrain(model).problems, []);
});

test('helical outlines stay continuous at every angle', () => {
  for (const betaDeg of [10, 20, 30, 45]) {
    const model = helical(createTrain(), 'helical', betaDeg);
    for (const node of model.nodes) {
      const g = geometryOf(model, node);
      const points = gearOutline(g);
      const longest = Math.max(...points.map((p, i) => {
        const q = points[(i + 1) % points.length];
        return Math.hypot(p.x - q.x, p.y - q.y);
      }));
      assert.ok(longest < g.circularPitch / 2, `β ${betaDeg}, z ${node.z}: ${longest}`);
    }
  }
});

test('the hand flips across a mesh and is kept along a shaft and inside a ring', () => {
  const compound = PRESETS.compound.build();
  assert.deepEqual(compound.nodes.map((n) => handOf(compound, n)), [1, -1, -1, 1]);
  const ring = PRESETS.ring.build();
  assert.deepEqual(ring.nodes.map((n) => handOf(ring, n)), [1, 1]);
});

test('teeth are shared: change one gear and its mates follow, but not the next stage', () => {
  const model = setGroup(PRESETS.compound.build(), 'g1', { helix: 'helical', m: 3 });
  assert.deepEqual(model.nodes.map((n) => n.helix), ['helical', 'helical', undefined, undefined]);
  const added = addGear(model, 'g2', 'mesh');
  assert.equal(nodeById(added.model, added.id).helix, 'helical');
  assert.equal(nodeById(added.model, added.id).m, 3);
  const joined = updateNode(model, 'g3', { link: 'mesh' });
  assert.deepEqual(joined.nodes.map((n) => n.m), [3, 3, 3, 3]);
  assert.equal(solveTrain(joined).problems.filter((p) => p.level === 'error').length, 0);
});

/* ------------------------------------------------------------ strength -- */

test('the train is as strong as its hardest-worked gear', () => {
  const model = PRESETS.compound.build();
  const s = trainStrength(model, solveTrain(model));
  assert.equal(s.weakest, 'g3', 'the small gear on the slow shaft');
  const atLimit = { ...model, inputTorque: s.maxInputTorque };
  near(trainStrength(atLimit, solveTrain(atLimit)).use, 1, 1e-9);
  assert.ok(s.use < 1, 'the preset is not overloaded');
});

test('meshing gears feel the same force', () => {
  const model = createTrain();
  const { gears } = trainStrength(model, solveTrain(model));
  near(gears.g1.forces.tangential, gears.g2.forces.tangential, 1e-9);
});

test('an idler is allowed less, a gear with a shaft-mate is not', () => {
  const idler = trainStrength(PRESETS.idler.build(), solveTrain(PRESETS.idler.build()));
  assert.ok(idler.gears.g2.idler && !idler.gears.g1.idler && !idler.gears.g3.idler);
  const compound = trainStrength(PRESETS.compound.build(), solveTrain(PRESETS.compound.build()));
  assert.ok(!compound.gears.g2.idler && !compound.gears.g3.idler);
});

test('same-hand gears on a countershaft push against each other', () => {
  let model = helical(PRESETS.compound.build());
  const alone = Math.abs(trainStrength(model, solveTrain(model)).thrust.g2);
  model = setGroup(model, 'g3', { helix: 'helical', betaDeg: 20 });
  const { thrust, gears } = trainStrength(model, solveTrain(model));
  near(Math.abs(thrust.g2), Math.abs(gears.g3.forces.axial - gears.g2.forces.axial), 1e-6);
  assert.ok(Math.abs(thrust.g2) < gears.g3.forces.axial, `${thrust.g2} ${alone}`);
  // Nothing outside the box is pushing, so the shafts have to add up to nothing.
  near(Object.values(thrust).reduce((a, b) => a + b, 0), 0, 1e-6);
  const reversed = setDrive(model, 'g1', -10);
  near(trainStrength(reversed, solveTrain(reversed)).thrust.g2, -thrust.g2, 1e-6);
});

test('a herringbone pushes nothing sideways', () => {
  const model = helical(createTrain(), 'double', 30);
  assert.deepEqual(trainStrength(model, solveTrain(model)).thrust, {});
});

/* ----------------------------------------------------------- migration -- */

test('a train saved before v4 opens with a sensible width, shafts and box', () => {
  const old = JSON.parse(JSON.stringify(createTrain()));
  for (const key of ['shafts', 'box', 'fit']) delete old[key];
  old.defaults = { m: 3, alphaDeg: 20 };
  const model = migrateTrain(old);
  assert.equal(model.defaults.width, 30);
  assert.equal(model.box.mode, 'rect');
  assert.ok(boxOf(model).size.width > 30);
});

test('everything new survives a save and an open, and junk does not', () => {
  let model = helical(PRESETS.compound.build());
  model = updateNode(model, 'g3', { width: 33, material: 'bronze', side: 'below', fix: { type: 'keyway', slotWidth: 0, slotDepth: 0, count: 0, major: 0 } });
  model = updateShaft(model, 'g2', { d: 17, exit: 'both', bearing: 'heavy' });
  model = { ...model, box: { mode: 'wrap', clearance: 5, wall: 4, base: 12 }, fit: { length: 100, height: 0, width: 50 } };
  const saved = JSON.parse(JSON.stringify(model));
  assert.deepEqual(JSON.parse(JSON.stringify(migrateTrain(saved))), saved);

  const junk = migrateTrain({
    ...saved,
    shafts: { g2: { d: -4, exit: 'sideways', bearing: 'huge' }, ghost: { d: 5 }, g1: null },
    box: { mode: 'sphere', clearance: 'x', wall: -1 },
    fit: { length: 'big' },
    nodes: saved.nodes.map((n) => ({ ...n, helix: 'curly', material: 'cheese', width: -3, betaDeg: 900, fix: { type: 'glue' } })),
  });
  assert.deepEqual(junk.shafts, { g2: {} });
  assert.deepEqual(junk.box, createTrain().box);
  assert.deepEqual(junk.fit, createTrain().fit);
  assert.ok(junk.nodes.every((n) => !n.helix && !n.material && !n.width && !n.fix && !(n.betaDeg > 45)));
});

test('an untouched preset still matches itself after a save and an open', () => {
  for (const preset of Object.values(PRESETS)) {
    assert.equal(JSON.stringify(migrateTrain(JSON.parse(JSON.stringify(preset.build())))), JSON.stringify(preset.build()), preset.label);
  }
});

/* ------------------------------------------------- one gear at a time -- */

test('a gear taken out of the train and put back is the same train', () => {
  const model = helical(PRESETS.compound.build());
  const { bore, ...settings } = gearSettings(model, 'g3', solveTrain(model));
  assert.equal(bore, shaftsOf(model, solveTrain(model))[1].d);
  const back = applyGearSettings(model, 'g3', settings);
  assert.deepEqual(gearSettings(back, 'g3', solveTrain(back)), { bore, ...settings });
  assert.deepEqual(boxOf(back).size, boxOf(model).size);
});

test('each gear keeps its own fixing, and shares only what it must', () => {
  let model = plainCompound();
  model = applyGearSettings(model, 'g2', { boreType: 'keyway', bore: 16 });
  model = applyGearSettings(model, 'g3', { boreType: 'spline' });
  assert.equal(gearSettings(model, 'g2').boreType, 'keyway');
  assert.equal(gearSettings(model, 'g3').boreType, 'spline');
  assert.equal(gearSettings(model, 'g3').bore, 16, 'the same shaft goes through both');
  assert.equal(gearSettings(model, 'g1').boreType, 'plain');
  model = applyGearSettings(model, 'g3', { m: 3 });
  assert.deepEqual(['g1', 'g2', 'g3', 'g4'].map((id) => gearSettings(model, id).m), [2, 2, 3, 3]);
});

test('a loose gear is the same size as the one it came from', () => {
  const model = helical(createTrain());
  const solo = soloTrain(gearSettings(model, 'g2', solveTrain(model)));
  near(geometryOf(solo, solo.nodes[0]).da, geometryOf(model, nodeById(model, 'g2')).da, 1e-12);
  assert.ok(boxOf(solo).size.width > 0);
});

test('fitting a train twice changes nothing the second time', () => {
  const once = fitTrain({ ...createTrain(), fit: { length: 100, height: 50, width: 0 } });
  assert.ok(boxOf(once).size.length <= 100 && boxOf(once).size.height <= 50);
  near(boxOf(fitTrain(once)).size.height, boxOf(once).size.height, 0.5);
  assert.deepEqual(fitTrain(createTrain()), createTrain());
});
