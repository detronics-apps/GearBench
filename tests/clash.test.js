import test from 'node:test';
import assert from 'node:assert/strict';
import { workOut } from '../js/bench.js';
import { PRESETS, createTrain, addGear, addPlanetary, updateNode, updateShaft } from '../js/train.js';
import { assemblyOf } from '../js/assembly.js';
import { hitsOf, redOf, isRed, partIsRed, placeOf } from '../js/clash.js';
import { addRack, updateRack } from '../js/rack.js';
import { planetaryTrain } from './fixtures.js';

const withRack = (model, on, angle) => { const made = addRack(model, on); return made.id ? updateRack(made.model, made.id, { angle }) : model; };

const red = (work) => [...work.red].sort();
/** Every part a message points at has to be there, or nothing would turn red. */
const all = (work) => new Set([
  'box', ...work.box.gears.flatMap((g) => [g.id, ...(g.set ? [g.set, `${g.set}.planet`] : [])]), ...work.box.racks.map((r) => r.id),
  ...work.box.shafts.flatMap((s) => [`shaft ${s.id}`, ...(s.motor ? [`motor ${s.id}`] : [])]), ...work.model.nodes.map((n) => `band ${n.id}`),
]);
const real = (work, what) => { for (const id of work.red) assert.ok(all(work).has(id), `${what}: ${id} is not a part`); };

test('nothing is red in the examples', () => {
  for (const [name, { build }] of Object.entries(PRESETS)) assert.deepEqual(red(workOut(build())), [], name);
});

test('seven planets fit nowhere, and then it is the planets that turn red', () => {
  const of = (planets) => { const model = planetaryTrain(); return workOut(updateNode(model, 'p1', { planets })); };
  assert.deepEqual(red(of(6)), []);
  const work = of(8);
  assert.deepEqual(red(work), ['p1.planet']);
  const parts = assemblyOf(work.model, work.layout, work.box);
  const hit = parts.filter((p) => partIsRed(work.red, p));
  assert.equal(hit.length, 8);
  assert.ok(hit.every((p) => p.orbit));
  assert.ok(work.result.speeds['p1.carrier'], 'and it still turns');
});

test('two gears in the same place are both red, and what drives them is not', () => {
  let { model, id: a } = addGear(createTrain(), 'g1', 'mesh', { z: 30, angle: 160 });
  let b;
  ({ model, id: b } = addGear(model, 'g1', 'mesh', { z: 30, angle: 200 }));
  const work = workOut(model);
  assert.deepEqual(red(work).filter((id) => !id.startsWith('shaft ')), [a, b].sort());
  assert.ok(!work.red.has('shaft g1'));
  assert.equal(placeOf(work.problems.find((p) => p.hits)), a);
});

test('a rack, a motor, a belt and a shaft each point at what they run into', () => {
  const rack = workOut(withRack(createTrain(), 'g1', 270));
  assert.ok(rack.red.size >= 2, red(rack).join());
  real(rack, 'rack');

  const near = updateShaft(updateNode(createTrain(), 'g2', { z: 11 }), 'g1', { exit: 'top', motor: { type: 'nema23' } });
  const motor = workOut(updateShaft(near, 'g2', { exit: 'top' }));
  assert.ok(motor.red.has('motor g1') && motor.red.has('shaft g2'), red(motor).join());
  real(motor, 'motor');

  // A belt that goes straight over a gear in between.
  let { model, id: middle } = addGear(createTrain(), 'g1', 'mesh', { z: 40, angle: 180 });
  let far;
  ({ model, id: far } = addGear(model, 'g1', 'belt', { z: 20, angle: 180, distance: 250 }));
  const belt = workOut(model);
  assert.ok(belt.red.has(`band ${far}`) && belt.red.has(middle), red(belt).join());
  assert.match(belt.problems.map((p) => p.text).join('\n'), /The belt to .* runs into Wheel and .*beside that gear on the same shaft/, 'Wheel meshes with the gear that it goes round');
  real(belt, 'belt');
  // Not with a pulley of its own beside that gear, which is what you get when you add a belt you can buy.
  assert.deepEqual(red(workOut(addGear(createTrain(), 'g1', 'belt', { z: 40, belt: 'gt2', angle: 180, distance: 250 }).model)), []);
});

test('a message points at its gear only when something is wrong, and at nothing else', () => {
  assert.deepEqual(hitsOf({ level: 'warn', nodeId: 'g1', text: '' }), []);
  assert.deepEqual(hitsOf({ level: 'error', nodeId: 'g1', text: '' }), ['g1']);
  assert.deepEqual(hitsOf({ level: 'error', text: '' }), []);
  const set = redOf([{ hits: ['p1', 'shaft g2'] }]);
  assert.ok(isRed(set, 'p1.sun') && isRed(set, 'p1') && !isRed(set, 'g2') && !isRed(null, 'p1'));
  assert.equal(placeOf({ hits: ['shaft p1.sun'] }), 'p1.sun');
  assert.equal(placeOf({ hits: ['p1.planet'] }), 'p1');
  assert.equal(placeOf({ hits: ['box'] }), 'box');
  assert.equal(placeOf({ text: 'x' }), null);
});

test('whatever is built, only parts that are there turn red', () => {
  // Trains thrown together without looking, so that plenty runs into plenty.
  let seed = 11;
  const pick = (list) => { seed = (seed * 16807) % 2147483647; return list[seed % list.length]; };
  let hits = 0;
  for (let i = 0; i < 60; i += 1) {
    let model = createTrain();
    for (let k = 0; k < 4; k += 1) {
      const on = pick(model.nodes.filter((n) => n.kind === 'gear')).id;
      const kind = pick(['mesh', 'mesh', 'shaft', 'belt', 'chain', 'set', 'rack']);
      if (kind === 'set') ({ model } = addPlanetary(model, on, 'sun', { planets: pick([3, 5, 8]) }));
      else if (kind === 'rack') model = withRack(model, on, pick([0, 90, 180, 270]));
      else ({ model } = addGear(model, on, kind, { z: pick([12, 20, 45]), angle: pick([0, 90, 180, 270]), ...(kind === 'belt' || kind === 'chain' ? { distance: pick([80, 200]) } : {}) }));
    }
    const work = workOut(model);
    real(work, JSON.stringify(model.nodes));
    hits += work.red.size ? 1 : 0;
  }
  assert.ok(hits > 20, `${hits} of 60 had something red in them`);
});
