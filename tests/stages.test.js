import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetaryTrain, differentialTrain } from './fixtures.js';
import { createTrain, addGear, addPlanetary, updateNode, setMember, solveTrain, migrateTrain, removeNode, nodeById, shaftIdOf, toggleGround, scaleTrain, planetarySpec } from '../js/train.js';
import { MEMBERS, addStage, stagesOf, sidesOf, sendOut, canFlip, torquesOf, partById, setFix, buildOf, throughOf, outputBody } from '../js/stages.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf, trainStrength, shaftOf, setCuts, applyGearSettings } from '../js/gearbox.js';
import { assemblyOf, printList, poseOf } from '../js/assembly.js';
import { trainPhases } from '../js/phase.js';
import { partsList } from '../js/parts.js';
import { shaftLoads } from '../js/loads.js';
import { trainEntities, DXF_LAYERS } from '../js/dxf.js';
import { volumeOf } from '../js/solid.js';
import { planetaryModel } from '../js/ui/tools/planetary.js';
import { migrate, defaults } from '../js/state.js';

const laid = (model) => {
  const [layout, result] = [layoutTrain(model), solveTrain(model)];
  return { model, layout, result, box: gearboxOf(model, layout, result) };
};
const chain = (count) => { let model = planetaryTrain(); for (let i = 1; i < count; i += 1) model = addStage(model, 'p1').model; return model; };
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${text}: ${a} and not ${b}`);

test('every stage multiplies the ratio, and the torque with it', () => {
  for (const count of [1, 2, 3, 4]) {
    const { model, result } = laid(chain(count));
    assert.equal(result.status, 'unique');
    const last = stagesOf(model, 'p1').at(-1);
    const ratio = 3.5 ** count;
    near(result.speeds['p1.sun'] / result.speeds[`${last.id}.carrier`], ratio, 'ratio');
    near(Math.abs(torquesOf(model, last, result).carrier), 5 * ratio, 'torque');
  }
});

test('the numbers shown are those of the shaft the drive leaves by', () => {
  for (const [driven, held, out] of [['sun', 'ring', 'carrier'], ['carrier', 'ring', 'sun'], ['sun', 'carrier', 'ring']]) {
    const model = addStage({ ...planetaryTrain(), drives: { [`p1.${driven}`]: 10 }, grounds: [`p1.${held}`] }, 'p1').model;
    const result = solveTrain(model);
    for (const id of ['p2', null]) assert.equal(outputBody(model, result, id).id, `p2.${out}`);
    assert.equal(outputBody(model, result, 'p1').id, `p1.${out}`);
    assert.equal(outputBody(model, result, `p2.${driven}`).id, `p2.${driven}`, 'unless another is asked for');
  }
});

test('the carrier of one stage and the sun of the next are one shaft, which floats', () => {
  const { box } = laid(chain(3));
  assert.deepEqual(box.shafts.map((s) => s.gearIds), [['p1.sun'], ['p1.carrier', 'p2.sun'], ['p2.carrier', 'p3.sun'], ['p3.carrier']]);
  assert.deepEqual(box.shafts.map((s) => s.floats), [false, true, true, false]);
  assert.deepEqual(box.shafts.map((s) => s.bearings.length), [1, 0, 0, 1]);
  assert.deepEqual(box.shafts.map((s) => s.exit), ['bottom', 'none', 'none', 'top']);
  assert.deepEqual(box.problems.filter((p) => p.level === 'error'), []);
});

test('a carrier has a shaft of its own that comes out of the box, thick enough for its torque', () => {
  const { box, model } = laid(planetaryTrain());
  const [sun, carrier] = box.shafts;
  assert.equal(shaftOf(box.shafts, 'p1'), carrier, 'asked about the whole set, it is the output');
  assert.equal(carrier.role, 'output');
  near(carrier.torque, 17.5, 'torque');
  assert.ok(carrier.d > sun.d);
  assert.ok(carrier.design.z0 < box.outer.z0, 'it sticks out at the top');
  assert.ok(sun.design.z1 > box.outer.z1, 'and the sun at the bottom');
  assert.equal(shaftIdOf(model, 'p1'), 'p1.carrier');
});

test('what is held is fixed to the wall, and rings with the same teeth are one tube', () => {
  const { box, layout, model } = laid(chain(3));
  const [first, ...rest] = box.gears.filter((g) => g.member === 'ring');
  assert.ok(Math.abs(first.tube.z1 - (box.outer.z1 - box.wall)) < 1e-9, 'it stands against the wall');
  assert.ok(first.tube.z0 <= Math.min(...rest.map((g) => g.z0)) + 1e-9);
  assert.deepEqual(rest.map((g) => g.within), ['p1.ring', 'p1.ring']);
  assert.equal(assemblyOf(model, layout, box).filter((p) => /ring$/.test(p.name)).length, 1);
  const other = laid(updateNode(chain(2), 'p2', { zSun: 30, zPlanet: 15 }));
  assert.ok(!other.box.gears.some((g) => g.within) || other.model.nodes[1].zRing === 60);
  const wide = laid(updateNode(chain(2), 'p2', { zPlanet: 21 }));
  assert.ok(!wide.box.gears.some((g) => g.within));
  assert.ok(wide.box.problems.some((p) => /flange/.test(p.text)));
});

test('sun and carrier leave on opposite sides, and moving one moves the other', () => {
  const model = planetaryTrain();
  const [set] = model.nodes;
  assert.deepEqual([sidesOf(model, set).sun, sidesOf(model, set).carrier], ['bottom', 'top']);
  for (const [id, exit] of [['p1.carrier', 'bottom'], ['p1.sun', 'top']]) {
    assert.ok(canFlip(model, id));
    const next = sendOut(model, id, exit);
    assert.deepEqual([sidesOf(next, set).sun, sidesOf(next, set).carrier], ['top', 'bottom']);
    const { box } = laid(next);
    assert.deepEqual(box.shafts.map((s) => s.exit), ['top', 'bottom']);
  }
  // Something on the carrier decides it, and then it cannot be sent the other way.
  const { model: more } = addGear(model, 'p1', 'shaft', {});
  assert.ok(!canFlip(more, 'p1.carrier'));
  assert.equal(sidesOf(more, set).clash, null);
});

test('a gear put on any shaft of a set lands where that shaft comes out', () => {
  for (const held of ['ring', 'carrier']) for (const member of MEMBERS.filter((m) => m !== held)) {
    const base = { ...planetaryTrain(), grounds: [`p1.${held}`] };
    const { model, id } = addGear(base, 'p1', 'shaft', { parentMember: member });
    const { box, result } = laid(model);
    assert.equal(sidesOf(model, model.nodes[0]).clash, null, `${member} with the ${held} held`);
    assert.equal(shaftOf(box.shafts, id), shaftOf(box.shafts, `p1.${member}`));
    near(result.speeds[id], result.speeds[`p1.${member}`], 'it turns with it');
    const back = setMember(model, id, 'sun');
    assert.equal(sidesOf(back, back.nodes[0]).clash, null, `moved from the ${member} to the sun`);
  }
});

test('on the wrong side it says so', () => {
  const { model, id } = addGear(planetaryTrain(), 'p1', 'shaft', {});
  const wrong = { ...model, nodes: model.nodes.map((n) => (n.id === id ? { ...n, side: undefined } : n)) };
  const both = addGear(wrong, 'p1', 'shaft', { parentMember: 'sun' }).model;
  const forced = { ...both, nodes: both.nodes.map((n) => (n.parent ? { ...n, side: undefined } : n)) };
  assert.ok(laid(forced).box.problems.some((p) => p.level === 'error' && /wrong side/.test(p.text)));
});

test('the torques of a set come to nothing, and so does each shaft in the middle', () => {
  const { model, result, box } = laid(chain(3));
  for (const set of model.nodes) {
    const T = torquesOf(model, set, result);
    near(T.sun + T.ring + T.carrier, 0, set.id);
  }
  const loads = shaftLoads(model, box, result);
  for (const shaft of box.shafts.filter((s) => s.floats)) {
    near(loads[shaft.id].reduce((sum, l) => sum + l.turn, 0), 0, `what goes in at one end of ${shaft.name} comes out at the other`);
    assert.ok(loads[shaft.id].every((l) => l.fx === 0 && l.fy === 0));
  }
});

test('the last stage gives up first', () => {
  const { model, result } = laid(chain(3));
  const strength = trainStrength(model, result);
  assert.match(strength.weakest, /^p3\./);
  const one = trainStrength(chain(1), solveTrain(chain(1)));
  // Not quite by the ratio, because teeth that go slower may be pushed a little harder.
  assert.ok(Math.abs(one.maxInputTorque / strength.maxInputTorque - 3.5 ** 2) < 0.2);
});

test('planets turn on pins with room for them, and the pins grow with the torque', () => {
  const { model, result, box, layout } = laid(planetaryTrain());
  const weak = buildOf(model, model.nodes[0], result);
  const strong = buildOf({ ...model, inputTorque: 60 }, model.nodes[0], solveTrain({ ...model, inputTorque: 60 }));
  assert.ok(strong.pin.wanted > weak.pin.wanted && strong.pin.d >= weak.pin.d);
  assert.ok(laid({ ...model, inputTorque: 5000 }).box.problems.some((p) => /pins should be/.test(p.text)));
  const list = partsList(model, box, { chains: [], oil: null });
  const rod = list.find((p) => p.name === 'Epicyclic planet pins');
  assert.equal(rod.count, 3);
  assert.match(rod.size ?? rod.what ?? JSON.stringify(rod), /rod/);
  const names = printList(assemblyOf(model, layout, box)).map((p) => p.name);
  for (const part of ['Epicyclic sun', 'Epicyclic ring', 'Epicyclic carrier', 'Epicyclic planet']) assert.ok(names.includes(part), part);
  assert.ok(!names.some((n) => /pins/.test(n)), 'pins are rod, not printed');
});

test('nothing in a set runs into anything else in it', () => {
  for (const model of [chain(1), chain(3), { ...planetaryTrain(), grounds: ['p1.carrier'] }, sendOut(chain(1), 'p1.sun', 'top')]) {
    const { box } = laid(model);
    for (const set of model.nodes) {
      const [ring, carrier, sun] = ['ring', 'carrier', 'sun'].map((m) => box.gears.find((g) => g.id === `${set.id}.${m}`));
      assert.ok(carrier.z1 <= sun.z0 - 0.5 || carrier.z0 >= sun.z1 + 0.5, 'the plate is clear of the gears');
      assert.ok(carrier.r < ring.geometry.ra, 'and fits inside the ring');
      const sunShaft = box.shafts.find((s) => s.gearIds.includes(sun.id));
      const own = sunShaft.gearIds.includes(carrier.id);
      const plate = carrier.tube ?? carrier;
      if (!own && sunShaft.design.z0 < plate.z1 && sunShaft.design.z1 > plate.z0) assert.ok(carrier.hole > sunShaft.design.thickest, 'a shaft through the plate has room');
    }
    for (const a of box.shafts) for (const b of box.shafts) {
      if (a !== b) assert.ok(a.design.z1 <= b.design.z0 + 1e-6 || b.design.z1 <= a.design.z0 + 1e-6, `${a.name} and ${b.name} are not in the same place`);
    }
  }
});

test('every way of holding and driving a set gives a box, and every solid in it is whole', () => {
  for (const held of [...MEMBERS, null]) for (const driven of MEMBERS.filter((m) => m !== held)) {
    const model = { ...planetaryTrain(), drives: { [`p1.${driven}`]: 10 }, grounds: held ? [`p1.${held}`] : [] };
    const { box, layout } = laid(model);
    const text = `${driven} driven, ${held} held`;
    assert.ok(!/NaN|undefined/.test(JSON.stringify([box.problems, box.size, partsList(model, box, { chains: [], oil: null })])), text);
    for (const part of assemblyOf(model, layout, box)) if (part.kind !== 'box') assert.ok(volumeOf(part.build()) > 0, `${part.name}, ${text}`);
    const next = addStage(model, 'p1');
    assert.equal(!!next, !!throughOf(model, model.nodes[0]).to);
  }
  assert.equal(laid(differentialTrain()).result.status, 'underdetermined');
});

test('every planet has a pin in the middle of it, wherever the carrier has got to', () => {
  const { model, layout, result, box } = laid(updateNode(chain(2), 'p2', { angle: 40 }));
  for (const seconds of [0, 3.7, 91]) {
    const phases = trainPhases(model, layout, result.speeds, seconds);
    for (const { id } of model.nodes) {
      const parts = assemblyOf(model, layout, box);
      const plate = parts.find((p) => p.name === partById(model, `${id}.carrier`).name);
      const pins = parts.find((p) => p.kind === 'dowel' && p.nodeId === id);
      const { pin, arm } = box.gears.find((g) => g.set === id).build;
      const turned = poseOf(pins, phases).angle;
      assert.equal(turned, poseOf(plate, phases).angle);
      const solid = pins.build();
      for (const planet of parts.filter((p) => p.orbit?.set === id)) {
        const { x, y } = poseOf(planet, phases);
        let hit = 0;
        for (let i = 0; i < solid.length; i += 3) {
          const [c, s] = [Math.cos(turned), Math.sin(turned)];
          const far = Math.hypot(solid[i] * c - solid[i + 1] * s - x, solid[i] * s + solid[i + 1] * c - y);
          if (far > arm / 2) continue;
          assert.ok(far <= pin.d / 2 + 1e-3, `a pin of ${id} is ${far} mm off after ${seconds} s`);
          hit += 1;
        }
        assert.ok(hit, 'there is a pin near this planet at all');
      }
    }
  }
});

test('a held sun stands still in the wall without a bearing', () => {
  const { box } = laid({ ...planetaryTrain(), drives: { 'p1.ring': 10 }, grounds: ['p1.sun'] });
  const sun = shaftOf(box.shafts, 'p1.sun');
  assert.ok(sun.fast && !sun.bearings.length && sun.exit === 'none');
  assert.ok(sun.torque > 0, 'it still has to hold on');
});

test('a set on the shaft of a gear shares it, and a key in the sun is its own', () => {
  const { model } = addPlanetary(createTrain(), 'g2', 'sun');
  const held = toggleGround(model, 'p3.ring');
  const { box, result } = laid(held);
  assert.equal(result.status, 'unique');
  assert.deepEqual(shaftOf(box.shafts, 'g2').gearIds, ['g2', 'p3.sun']);
  assert.equal(shaftIdOf(held, 'p3.sun'), 'g2');
  const keyed = setFix(held, 'p3.sun', { type: 'keyway' });
  assert.equal(partById(keyed, 'p3.sun').fix.type, 'keyway');
  assert.equal(partById(applyGearSettings(held, 'p3.sun', { boreType: 'dcut' }), 'p3.sun').fix.type, 'dcut');
  assert.equal(partById(keyed, 'p3.carrier').fix, undefined);
  assert.equal(migrateTrain(keyed).nodes[2].fixes.sun.type, 'keyway');
  assert.ok(Number.isFinite(scaleTrain(keyed, 0.5).defaults.m));
});

test('stages survive a save, an old file keeps its shaft, and taking one away takes its shafts', () => {
  const model = sendOut(updateNode(chain(3), 'p3', { width: 40, material: 'steel' }), 'p3.carrier', 'top');
  const back = migrateTrain(JSON.parse(JSON.stringify(model)));
  assert.deepEqual(back.nodes.map((n) => [n.id, n.parent, n.attach, n.parentMember, n.side, n.width]), model.nodes.map((n) => [n.id, n.parent, n.attach, n.parentMember, n.side, n.width]));
  assert.equal(back.shafts['p3.carrier'].exit, 'top');
  const less = removeNode(model, 'p2');
  assert.deepEqual([less.nodes.length, Object.keys(less.shafts ?? {}).length, less.grounds], [1, 0, ['p1.ring']]);
  const old = migrateTrain({ ...planetaryTrain(), version: 5, shafts: { p1: { d: 14 } } });
  assert.equal(old.shafts['p1.carrier'].d, 14);
  assert.equal(migrateTrain({ ...planetaryTrain(), shafts: { 'p1.planet': { d: 14 }, 'p9.sun': { d: 3 } } }).shafts['p1.planet'], undefined);
});

test('the cutting file has every hole, and nothing on top of anything else', () => {
  const { model, layout, box } = laid(chain(2));
  const entities = trainEntities(model, layout, { steps: 4, setFor: (id) => setCuts(model, box, id) });
  const circles = entities.filter((e) => e.type === 'CIRCLE' || e.r).filter((e) => e.layer === DXF_LAYERS.bore.name);
  assert.ok(JSON.stringify(entities).length > 0 && !/null|NaN/.test(JSON.stringify(entities)));
  if (circles.length) assert.equal(circles.length, 6, 'three pin holes in each carrier');
});

test('the Planetary page counts its stages, and only when something is held', () => {
  const p = { ...defaults().planetary, stages: 3 };
  assert.deepEqual(planetaryModel(p).nodes.map((n) => n.name), ['Stage 1', 'Stage 2', 'Stage 3']);
  assert.equal(planetaryModel({ ...p, fixed: 'none' }).nodes.length, 1);
  assert.equal(planetaryModel({ ...p, stages: 1 }).nodes[0].name, 'Epicyclic');
  assert.equal(migrate({ ...defaults(), planetary: { ...p, stages: 1e9, shown: -4 } }).planetary.stages, 6);
  assert.equal(nodeById(planetaryModel(p), 'p3').parent, 'p2');
});

test('a file cannot give a set a ring its planets do not fit in, nor hang a belt on it', () => {
  const nodes = [{ id: 'p1', kind: 'planetary', zSun: 24, zPlanet: 18, zRing: 3 }, { id: 'g2', kind: 'gear', z: 20, parent: 'p1', link: 'belt', parentMember: 'carrier' }];
  const model = migrateTrain({ nodes });
  assert.equal(planetarySpec(model, model.nodes[0]).zRing, 60);
  assert.equal(model.nodes[1].link, 'shaft');
  assert.equal(addGear(model, 'p1', 'belt').model.nodes.at(-1).link, 'shaft');
});
