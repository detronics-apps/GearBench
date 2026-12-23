/**
 * Gears that miss teeth: a motor that only turns one way, and something that goes there and back.
 * The proof is in the outlines. The teeth as they are drawn and cut may not run into each other
 * at any moment of the cycle, however well the sums agree with themselves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS, createTrain, solveTrain, migrateTrain, geometryOf, nodeById, updateNode, removeNode, addGear, teethOf, shaftsInReach, shareShaft, missesTeeth,
} from '../js/train.js';
import {
  WAYS, movesOf, settleHalves, setLeft, setGone, teethText, teethFrom, alsoReach, wayOf, addWay, removeWay, swungBy, halvesProblems, turnsPerMove, canMiss,
} from '../js/halves.js';
import { followCopies } from '../js/copies.js';
import { layoutTrain } from '../js/layout.js';
import { trainPhases } from '../js/phase.js';
import { gearOutline } from '../js/involute.js';
import { strokeOf, racksOf, rackSpec } from '../js/rack.js';
import { workOut } from '../js/bench.js';
import { partsList } from '../js/parts.js';
import { outputBody } from '../js/stages.js';
import { gearboxOf } from '../js/gearbox.js';
import { assemblyOf } from '../js/assembly.js';
import { gearSolid, volumeOf } from '../js/solid.js';
import { closed } from './closed.js';

const faults = (model) => workOut(model).problems.filter((p) => p.level !== 'info').length;
const real = (model) => workOut(model).problems.filter((p) => p.level !== 'info').map((p) => p.text);
const ways = Object.fromEntries(Object.keys(WAYS).map((way) => [way, addWay(PRESETS.simple.build(), way, faults)]));
const trains = { ...ways, gripper: PRESETS.rack.build(), halfRing: settleHalves(PRESETS.halfRing.build()), ringAndGear: settleHalves(PRESETS.ringAndGear.build()) };
const moveIn = (model) => { const layout = layoutTrain(model); const { speeds } = solveTrain(model); return { layout, speeds, move: movesOf(model, layout, speeds).find((m) => m.goes) }; };

const inside = (poly, x, y) => {
  let is = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [a, b] = [poly[i], poly[j]];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) is = !is;
  }
  return is;
};
const depth = (poly, x, y) => Math.min(...poly.map((a, i) => {
  const b = poly[(i + 1) % poly.length];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}));

/** The deepest any tooth gets into another over one cycle, in modules, and how far the pushed gear really went, in teeth. */
function run(model, moments = 90) {
  const { layout, speeds, move } = moveIn(model);
  assert.equal(move.error, null, move.error ?? '');
  const gears = Object.fromEntries(model.nodes.map((n) => { const geometry = geometryOf(model, n); return [n.id, { geometry, points: gearOutline(geometry, { flankSteps: 8, tipSteps: 3, rootSteps: 3 }) }]; }));
  const pairs = [...model.nodes.filter((n) => ['mesh', 'internal'].includes(n.link)).map((n) => [n.parent, n.id]), ...model.nodes.filter((n) => n.also).map((n) => [n.also, n.id])];
  let deep = 0;
  const seen = [];
  for (let k = 0; k <= moments; k += 1) {
    const { angles } = trainPhases(model, layout, speeds, (move.cycle * k) / moments);
    seen.push(angles[move.on[0]]);
    for (const [p, q] of [...pairs, ...pairs.map(([a, b]) => [b, a])]) {
      const other = gears[q].geometry;
      const [P, Q] = [layout.positions[p], layout.positions[q]];
      const [c, s, d, e] = [Math.cos(angles[p]), Math.sin(angles[p]), Math.cos(-angles[q]), Math.sin(-angles[q])];
      for (const at of gears[p].points) {
        const [x, y] = [P.x + at.x * c - at.y * s - Q.x, P.y + at.x * s + at.y * c - Q.y];
        const r = Math.hypot(x, y);
        if (other.internal ? r < Math.min(other.ra, other.rf) : r > Math.max(other.ra, other.rf)) continue;
        const [lx, ly] = [x * d - y * e, x * e + y * d];
        if (inside(gears[q].points, lx, ly) !== !!other.internal) deep = Math.max(deep, depth(gears[q].points, lx, ly) / other.m);
      }
    }
  }
  return { deep, went: ((Math.max(...seen) - Math.min(...seen)) / (2 * Math.PI)) * gears[move.on[0]].geometry.z, back: Math.abs(seen.at(-1) - seen[0]), move };
}

for (const [id, model] of Object.entries(trains)) {
  test(`${id}: the teeth never run into each other, and it comes back to where it was`, () => {
    const { deep, went, back, move } = run(model);
    assert.ok(deep < 0.02, `${deep} of a module deep`);
    assert.ok(Math.abs(went - move.teeth) < 0.12, `${went} teeth, and the sum says ${move.teeth}`);
    assert.ok(back < 1e-6, `${back} away from where it started`);
    assert.ok(Math.abs(move.busy.reduce((sum, b) => sum + b, 0)) < move.cycle);
  });

  test(`${id}: nothing is wrong with it, and it can have fewer teeth but not more than there is room for`, () => {
    assert.deepEqual(real(model), []);
    assert.deepEqual(settleHalves(model), model);
    const way = wayOf(model);
    const { move } = moveIn(model);
    const most = setLeft(model, way.halves[0], 999);
    assert.equal(nodeById(settleHalves(most), way.halves[0]).left, move.most[way.halves[0]]);
    const least = settleHalves(setLeft(model, way.halves[0], 1));
    const less = moveIn(least).move;
    assert.equal(less.error, null);
    assert.ok(less.teeth < move.teeth && less.teeth > 1);
    assert.deepEqual(halvesProblems(least, layoutTrain(least), solveTrain(least)).filter((p) => p.level === 'error'), []);
  });
}

test('the motor of the gripper never has to turn back, and its racks are as long as they are moved', () => {
  const model = trains.gripper;
  const { layout, speeds, move } = moveIn(model);
  assert.ok(move.swings);
  assert.equal(strokeOf(model, speeds), null);
  for (const rack of racksOf(model)) {
    assert.ok(swungBy(model).has(rack.parent));
    const moved = turnsPerMove(move, speeds[rack.parent]) * rackSpec(model, rack).perTurn;
    assert.ok(Math.abs(rack.travel - moved) < 0.002, `${rack.travel} and ${moved}`);
  }
  // One full turn of the motor for every time there and back, always the same way round.
  const angle = (t) => trainPhases(model, layout, speeds, t).angles.g3;
  for (let k = 0; k < 12; k += 1) assert.ok((angle((move.cycle * (k + 1)) / 12) - angle((move.cycle * k) / 12)) * Math.sign(speeds.g3) > 0.5);
});

test('a longer or shorter swing moves the racks with it', () => {
  const model = settleHalves(setLeft(trains.gripper, 'g3', 3));
  assert.equal(nodeById(model, 'g6').left, 3);
  assert.ok(racksOf(model)[0].travel < racksOf(trains.gripper)[0].travel - 20);
  assert.equal(strokeOf(model, solveTrain(model).speeds), null);
});

test('taking it out gives back the train there was', () => {
  const was = PRESETS.simple.build();
  for (const [way, model] of Object.entries(ways)) {
    assert.equal(wayOf(model).way, way);
    const back = removeWay(model);
    assert.deepEqual(back.nodes, was.nodes, way);
    assert.deepEqual(back.drives, was.drives, way);
    assert.equal(wayOf(back), null);
  }
});

test('two halves that would jam say so, and say what helps', () => {
  // The gear in the middle one tooth bigger or smaller: some of those come down on top of a tooth.
  const said = [];
  for (let z = 17; z < 32; z += 1) {
    const model = settleHalves(updateNode(ways.pair, wayOf(ways.pair).middle, { z }));
    const { move } = moveIn(model);
    if (move?.error) { said.push(move.error); continue; }
    const { deep } = run(model, 48);
    assert.ok(deep < 0.02, `${z} teeth: ${deep}`);
  }
  assert.ok(said.some((text) => /jams/.test(text) && /one more or one less/.test(text)), said.join('\n'));
});

test('one gear with missing teeth turns the other in steps', () => {
  const base = { ...createTrain(), nodes: createTrain().nodes.map((n) => ({ ...n })) };
  const model = settleHalves(setLeft(base, 'g1', 5));
  assert.equal(nodeById(model, 'g1').left, 5);
  const { layout, speeds, move } = moveIn(model);
  assert.equal(move.error, null);
  assert.ok(!move.swings);
  const at = (t) => trainPhases(model, layout, speeds, t).angles[move.on[0]];
  const step = Math.abs(at(move.cycle) - at(0));
  assert.ok(Math.abs(step - (move.teeth * 2 * Math.PI) / nodeById(model, move.on[0]).z) < 1e-6);
  assert.ok(Math.abs(at(5 * move.cycle) - at(0)) - 5 * step < 1e-6);
  // Every gear has all of its teeth again.
  assert.equal(nodeById(setLeft(model, 'g1', nodeById(model, 'g1').z), 'g1').left, undefined);
});

test('what cannot work is said in plain words', () => {
  const slanted = settleHalves({ ...ways.pair, nodes: ways.pair.nodes.map((n) => (n.left ? { ...n, helix: 'helical', beta: 20 } : n)) });
  assert.match(real(slanted).join('\n'), /straight/);
  const { move } = moveIn(slanted);
  assert.ok(move === undefined || move.error);
  // A gear with a rack on it needs all of its teeth.
  assert.equal(canMiss(trains.gripper, nodeById(trains.gripper, 'g1')), false);
});

test('a file cannot bring in what does not fit', () => {
  const file = JSON.parse(JSON.stringify(trains.gripper));
  assert.deepEqual(settleHalves(migrateTrain(file)), migrateTrain(trains.gripper));
  for (const bad of [{ left: -3 }, { left: 1e9 }, { left: 'x' }, { left: 2.5 }, { from: 1e300 }, { from: 'NaN' }, { also: 'nobody' }, { also: 'g6' }, { also: '__proto__' }, { also: { id: 'g2' } }, { over: 'g6' }, { skip: 40 }, { gone: 'all' }, { gone: [-1, 1e9, 2.5, 'x', null] }, { gone: Array.from({ length: 5000 }, (_, k) => k) }, { gone: { length: 9 } }]) {
    const model = settleHalves(migrateTrain({ ...file, nodes: file.nodes.map((n) => (n.id === 'g6' ? { ...n, ...bad } : n)) }));
    const half = nodeById(model, 'g6');
    assert.ok(half.left === undefined || (Number.isInteger(half.left) && half.left > 0 && half.left < half.z), JSON.stringify([bad, half]));
    assert.ok(half.from === undefined || Math.abs(half.from) <= 360, JSON.stringify([bad, half]));
    assert.ok(half.also === undefined || (half.also !== 'g6' && nodeById(model, half.also)), JSON.stringify([bad, half]));
    for (const { x, y } of Object.values(layoutTrain(model).positions)) assert.ok(Number.isFinite(x) && Number.isFinite(y));
    workOut(model);
  }
});

/* ---- picking the teeth yourself, and the three set-ups built by hand from ordinary gears ---- */

const add = (model, parent, link, more) => { const added = addGear(model, parent, link, more); return [settleHalves(updateNode(added.model, added.id, more)), added.id]; };
const start = (z) => ({ ...createTrain(), nodes: [{ id: 'g1', kind: 'gear', name: 'First', z, parent: null, link: null, angle: 0 }], drives: { g1: 10 }, shafts: {}, nextId: 2 });
const take = (model, id, text) => settleHalves(setGone(model, id, teethFrom(text, nodeById(model, id).z)));
const also = (model, id, on) => {
  const found = alsoReach(model, id).find((o) => o.id === on);
  assert.ok(found, `${id} can be made to touch ${on}`);
  return settleHalves(updateNode(model, id, { also: on, side: found.side }));
};
/** Give it the teeth it says it can have, as somebody at the screen would do. */
const obey = (model) => {
  let next = model;
  for (let i = 0; i < 6; i += 1) {
    const said = real(next).find((t) => /at the same time/.test(t));
    if (!said) return next;
    const [, name, list] = said.match(/has now, (.+) can only have (?:teeth|tooth) ([\d–, ]+)\./);
    const { id, z } = next.nodes.find((n) => n.name === name);
    const keep = teethFrom(list, z);
    next = settleHalves(setGone(next, id, Array.from({ length: z }, (_, k) => k).filter((k) => !keep.includes(k))));
  }
  return next;
};

test('it says exactly which teeth the other half can have', () => {
  const model = settleHalves(setGone(trains.ringAndGear, 'g3', []));
  assert.equal(nodeById(model, 'g3').left ?? nodeById(model, 'g3').gone, undefined);
  const full = settleHalves(setGone(trains.ringAndGear, 'g3', [40]));
  const said = real(full).find((t) => /at the same time/.test(t));
  const keep = teethFrom(said.match(/can only have teeth ([\d–, ]+)\./)[1], 66);
  const fits = settleHalves(setGone(full, 'g3', Array.from({ length: 66 }, (_, k) => k).filter((k) => !keep.includes(k))));
  assert.equal(moveIn(fits).move.error, null);
  assert.ok(run(fits, 60).deep < 0.02);
  // And not one more: any other tooth would be in the way.
  const more = [...keep, (keep.at(-1) + 1) % 66];
  assert.match(real(settleHalves(setGone(full, 'g3', Array.from({ length: 66 }, (_, k) => k).filter((k) => !more.includes(k))))).join(), /at the same time/);
});

test('two full gears that mesh, each with a half gear on it, can be built by hand', () => {
  let model = start(30);
  let half; let other; let small;
  [model, half] = add(model, 'g1', 'shaft', { z: 24, name: 'Half 1' });
  [model, other] = add(model, 'g1', 'mesh', { z: 30, name: 'Full 2' });
  [model, small] = add(model, half, 'mesh', { z: 20, name: 'Small' });
  let second;
  [model, second] = add(model, other, 'shaft', { z: 24, name: 'Half 2' });
  model = take(model, half, '9-24');
  model = take(model, second, '1-4, 13-24');
  model = also(model, second, small);
  model = obey(model);
  const { move } = moveIn(model);
  assert.equal(move.error, null);
  assert.ok(move.swings);
  const { deep } = run(model, 60);
  assert.ok(deep < 0.02, String(deep));
});

test('a half ring round two gears can be built by hand', () => {
  let model = start(20);
  let ring; let gear;
  [model, ring] = add(model, 'g1', 'internal', { z: 42, name: 'Ring' });
  [model, gear] = add(model, 'g1', 'mesh', { z: 20, name: 'Gear 2' });
  model = settleHalves({ ...model, drives: { [ring]: 10 } });
  model = take(model, ring, '11–42');
  model = also(model, ring, gear);
  assert.equal(wayOf(model).way, 'ring');
  const { deep, move } = run(model, 60);
  assert.ok(deep < 0.02 && move.walks === 0, String(deep));
});

test('a ring and a gear in one can be built by hand', () => {
  let model = start(21);
  let gear; let ring;
  [model, gear] = add(model, 'g1', 'mesh', { z: 24, name: 'Gear' });
  [model, ring] = add(model, 'g1', 'internal', { z: 60, name: 'Ring' });
  assert.deepEqual(shaftsInReach(model, ring), [{ id: gear, z: 66 }]);
  model = settleHalves({ ...shareShaft(model, ring, gear), drives: { [gear]: 10 } });
  assert.equal(nodeById(model, ring).z, 66);
  model = take(model, gear, '16-24');
  model = take(model, ring, '1-20, 34-66');
  assert.equal(wayOf(model).way, 'both');
  model = obey(model);
  const { move } = moveIn(model);
  assert.equal(move.error, null, move.error ?? '');
  const { deep } = run(model, 60);
  assert.ok(deep < 0.02, String(deep));
});

test('any teeth can go, and what is said about it is what the outlines do', () => {
  // Two runs of teeth on one gear: two steps for every turn.
  const base = start(24);
  const [model] = add(base, 'g1', 'mesh', { z: 24, name: 'Follower' });
  const two = take(model, 'g1', '1-6, 13-18');
  const { move } = moveIn(two);
  assert.equal(move.beats, 2);
  assert.equal(move.runs.length, 2);
  assert.ok(run(two, 60).deep < 0.02);
  // One tooth missing: the ones beside it are still pushing, so it never lets go.
  const one = take(model, 'g1', '5');
  assert.match(real(one).join('\n'), /never lets go/);
  // A gear always keeps a tooth.
  assert.deepEqual(take(model, 'g1', '1-24'), model);
});

test('teeth that are picked by hand stay picked, and those of the other half stay where they are', () => {
  const was = trains.gripper;
  const model = settleHalves(setGone(was, 'g3', [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 5]));
  assert.deepEqual(teethOf(nodeById(model, 'g3')), [0, 1, 2, 3, 4]);
  assert.deepEqual(teethOf(nodeById(model, 'g6')), [0, 1, 2, 3, 4, 5]);
  // The one brings it back further than the other took it, and the racks notice.
  assert.match(real(model).join('\n'), /does not come back.*1 tooth.*run off the end/);
  // As two that are the same part, they lose the same teeth.
  const both = settleHalves(followCopies(was, setGone(was, 'g3', teethFrom('6-18', 18))));
  assert.deepEqual(teethOf(nodeById(both, 'g6')), [0, 1, 2, 3, 4]);
  assert.deepEqual(real(both), []);
  assert.ok(run(both, 60).deep < 0.02);
  // And the bench can take over again.
  const again = settleHalves(setLeft(model, 'g3', 6));
  assert.equal(again.nodes.some((n) => n.gone), false);
  assert.deepEqual(real(again), []);
});

test('what comes out is the gear that goes there and back, or whatever that drives', () => {
  for (const [name, id] of [['gripper', 'g2'], ['halfRing', 'g1'], ['ringAndGear', 'g1']]) assert.equal(outputBody(trains[name], solveTrain(trains[name])).id, id, name);
  const [more, on] = add(trains.halfRing, 'g1', 'shaft', { z: 12, name: 'Further on' });
  assert.equal(outputBody(more, solveTrain(more)).id, on);
  // The one that was picked is always the one that is shown.
  assert.equal(outputBody(trains.gripper, solveTrain(trains.gripper), 'g3').id, 'g3');
});

test('a gear with teeth out is one closed piece, and lighter by those teeth', () => {
  const some = {
    ...trains, runs: take(PRESETS.simple.build(), 'g1', '1, 4-5, 9-12'), one: take(PRESETS.simple.build(), 'g1', '2-18'), ring: settleHalves(setGone(trains.halfRing, 'g2', teethFrom('1-9, 20-38', 40))),
  };
  for (const [name, model] of Object.entries(some)) {
    const layout = layoutTrain(model);
    const box = gearboxOf(model, layout, solveTrain(model));
    for (const part of assemblyOf(model, layout, box).filter((p) => p.kind === 'gear' && missesTeeth(nodeById(model, p.nodeId)))) {
      const t = part.build(true);
      closed(t, `${name} ${part.name}`);
      const node = nodeById(model, part.nodeId);
      const whole = assemblyOf(model, layout, box).find((p) => p === part || p.nodeId === part.nodeId);
      assert.ok(whole.key.includes(JSON.stringify(teethOf(node))), 'two gears with other teeth are never the same part');
      // What is there of the teeth is what the outline has: the volume over the width, plus the holes.
      const { cut, ...full } = geometryOf(model, node);
      const [less, all] = [{ ...full, cut }, full].map((g) => volumeOf(gearSolid(g, { width: 10, hand: 1, bore: null, features: [], fine: false })));
      const tooth = Math.PI * full.m * 0.5 * (full.ra - full.rf < 0 ? full.rf - full.ra : full.ra - full.rf) * 10;
      const gone = (all - less) / tooth / (node.z - cut.left);
      assert.ok(gone > 0.7 && gone < 1.3, `${name} ${part.name}: ${gone}`);
    }
  }
});

test('a set-up that cannot work stands still, with its racks on the page', () => {
  const model = settleHalves(updateNode(trains.gripper, 'g3', { z: 14 }));
  const { layout, speeds, move } = moveIn(model);
  assert.ok(move.error);
  for (const t of [0, 7, 1e4]) for (const v of Object.values(trainPhases(model, layout, speeds, t).racks)) assert.ok(Math.abs(v) < 10, String(v));
  // And while nothing turns there is nothing to say about how the teeth would go.
  const still = settleHalves({ ...trains.gripper, drives: {} });
  assert.deepEqual(real(still).filter((t) => /misses teeth|lets go/.test(t)), []);
});

test('the numbers of teeth read the way they are written', () => {
  assert.equal(teethText([0, 6, 7, 8, 17]), '1, 7–9, 18');
  assert.deepEqual(teethFrom('1, 7–9, 18', 18), [0, 6, 7, 8, 17]);
  assert.deepEqual(teethFrom('17-2', 18), [0, 1, 16, 17]);
  assert.deepEqual(teethFrom('', 18), []);
  for (const wrong of ['x', '0', '19', '3-19', '-4', '1.5', '7-']) assert.equal(teethFrom(wrong, 18), null, wrong);
});

test('losing a gear it needs leaves a train that still works out', () => {
  for (const model of Object.values(trains)) for (const { id } of model.nodes.filter((n) => n.parent)) {
    const rest = settleHalves(removeNode(model, id));
    for (const n of rest.nodes) assert.ok(!n.also || nodeById(rest, n.also), n.id);
    workOut(rest);
  }
});

test('the parts list says how many teeth are left', () => {
  const { box, chains } = workOut(trains.gripper);
  const text = JSON.stringify(partsList(trains.gripper, box, chains));
  assert.match(text, /only 6 of them there/);
  assert.match(text, /turned 171°/);
});
