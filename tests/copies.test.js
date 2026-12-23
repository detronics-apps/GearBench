import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS, createTrain, addGear, removeNode, updateNode, updateShaft, setGroup, setDrive, setParent, addPlanetary, toggleGround, nodeById, solveTrain, migrateTrain, scaleTrain,
} from '../js/train.js';
import { followCopies, makeSame, makeDifferent, copiesOf, likenessOptions, repeatAround, ringOf, roomAround, canRepeat } from '../js/copies.js';
import { migrate, defaults } from '../js/state.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { partsList } from '../js/parts.js';
import { dice } from './hostile.js';

const three = () => PRESETS.threeOut.build();
const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
/** What the app does with every edit. */
const edit = (model, fn) => followCopies(model, fn(model));
const at = (model, ids, key) => ids.map((id) => nodeById(model, id)[key]);
const OUT = ['g2', 'g3', 'g4'];

test('whatever is done to one is done to all, whichever of them it is', () => {
  for (const id of OUT) {
    let model = edit(three(), (m) => updateNode(m, id, { z: 40, width: 12, material: 'pla', features: [{ kind: 'hole', d: 9, r: 24, count: 5, start: 0 }] }));
    assert.deepEqual(at(model, OUT, 'z'), [40, 40, 40]);
    assert.deepEqual(at(model, OUT, 'width'), [12, 12, 12]);
    assert.deepEqual(at(model, OUT, 'material'), ['pla', 'pla', 'pla']);
    for (const other of OUT) assert.deepEqual(nodeById(model, other).features, nodeById(model, id).features);
    // Taking something away is a change like any other.
    model = edit(model, (m) => updateNode(m, id, { features: [], width: undefined }));
    for (const other of OUT) assert.ok(!nodeById(model, other).features?.length && !nodeById(model, other).width);
    assert.equal(nodeById(model, 'g1').z, 18, 'the input is not one of them');
  }
});

test('the shaft goes along, but not the name and not the place', () => {
  let model = edit(three(), (m) => updateShaft(m, 'g3', { d: 14, exit: 'both', bearing: 'bush' }));
  assert.deepEqual(model.shafts.g2, model.shafts.g3);
  assert.deepEqual(model.shafts.g4, model.shafts.g3);
  assert.equal(model.shafts.g1, undefined);
  model = edit(model, (m) => updateNode(m, 'g4', { angle: 170, name: 'Fan' }));
  assert.deepEqual(at(model, OUT, 'angle'), [90, -30, 170]);
  assert.deepEqual(at(model, OUT, 'name'), ['Output A', 'Output B', 'Fan']);
  assert.equal(partsList(model, boxOf(model)).find((row) => row.name.includes('Fan')).count, 3, 'one part, made three times');
});

test('a copy on the driven shaft shares the hole and nothing else of the shaft', () => {
  let model = makeSame(PRESETS.simple.build(), 'g2', 'g1');
  model = edit(model, (m) => updateShaft(m, 'g1', { d: 9, exit: 'both' }));
  assert.equal(model.shafts.g2.d, 9);
  assert.equal(model.shafts.g2.exit, undefined);
});

test('gears that are the same have the same hole, even where one works harder', () => {
  // The counter gear turns slower than the input, so on its own it would get a thicker shaft.
  const model = makeSame(edit(PRESETS.compound.build(), (m) => updateNode(m, 'g1', { fix: undefined })), 'g3', 'g1');
  const { shafts } = boxOf({ ...model, inputTorque: 20 });
  const [input, counter] = [shafts.find((s) => s.id === 'g1'), shafts.find((s) => s.id === 'g2')];
  assert.equal(input.d, counter.d);
  assert.ok(input.alike && !counter.alike);
});

test('a bigger tooth goes to the copies and to everything they mesh with', () => {
  let model = makeSame(PRESETS.compound.build(), 'g3', 'g1');
  model = edit(model, (m) => setGroup(m, 'g4', { m: 3, helix: 'double' }));
  assert.deepEqual(at(model, ['g1', 'g2', 'g3', 'g4'], 'm'), [3, 3, 3, 3]);
  assert.deepEqual(at(model, ['g1', 'g2', 'g3', 'g4'], 'helix'), Array(4).fill('double'));
});

test('making one the same takes over the other, and letting go keeps what it has', () => {
  let model = addGear(three(), 'g1', 'mesh', { z: 20, angle: 30, name: 'Extra' }).model;
  assert.deepEqual(likenessOptions(model, 'g5').map((n) => n.id), ['g1', ...OUT]);
  model = makeSame(model, 'g5', 'g3');
  assert.equal(nodeById(model, 'g5').z, 54);
  assert.equal(nodeById(model, 'g5').name, 'Extra');
  assert.equal(copiesOf(model, 'g5').length, 4);
  model = makeDifferent(model, 'g2');
  assert.deepEqual(copiesOf(model, 'g2').map((n) => n.id), ['g2']);
  model = edit(model, (m) => updateNode(m, 'g2', { z: 30 }));
  assert.deepEqual(at(model, [...OUT, 'g5'], 'z'), [30, 54, 54, 54]);
  // A new pair must not be taken for the old one, which still goes by the word g2 had.
  model = makeSame(model, 'g2', 'g1');
  model = edit(model, (m) => updateNode(m, 'g3', { z: 60 }));
  assert.deepEqual(at(model, ['g1', ...OUT, 'g5'], 'z'), [18, 18, 60, 60, 60]);
});

test('one alone is not the same as anything', () => {
  let model = edit(three(), (m) => removeNode(m, 'g2'));
  assert.equal(copiesOf(model, 'g3').length, 2);
  model = edit(model, (m) => removeNode(m, 'g3'));
  assert.equal(nodeById(model, 'g4').same, undefined);
});

test('only gears of one kind, and one that becomes another kind drops out', () => {
  const printer = PRESETS.printer.build();
  assert.deepEqual(likenessOptions(printer, 'g3').map((n) => n.id), ['g1', 'g2']);
  assert.deepEqual(likenessOptions(PRESETS.ring.build(), 'g2'), [], 'a ring is not a gear with teeth outside');
  let model = makeSame(printer, 'g3', 'g1');
  model = edit(model, (m) => updateNode(m, 'g1', { z: 30, flange: 'none' }));
  assert.deepEqual(at(model, ['g1', 'g2', 'g3'], 'z'), [30, 20, 30]);
  assert.equal(nodeById(model, 'g3').flange, 'none');
  model = edit(three(), (m) => setParent(m, 'g4', 'g1', 'internal'));
  assert.equal(nodeById(model, 'g4').same, undefined);
  assert.equal(copiesOf(model, 'g2').length, 2);
});

test('pins into the gear beside it go along if that gear is a copy too', () => {
  // Two shafts, each with a big gear and a small one that are pinned together.
  let model = createTrain();
  model = addGear(model, 'g2', 'shaft', { z: 40, name: 'Small A' }).model;
  model = addGear(model, 'g1', 'mesh', { z: 54, angle: 180, name: 'Wheel B' }).model;
  model = addGear(model, 'g4', 'shaft', { z: 40, name: 'Small B' }).model;
  const pins = { kind: 'dowel', stock: 'dowel', d: 4, r: 25, count: 3, start: 0, into: 'g2' };
  model = makeSame(makeSame(model, 'g4', 'g2'), 'g5', 'g3');
  model = edit(model, (m) => updateNode(m, 'g3', { features: [pins] }));
  assert.deepEqual(nodeById(model, 'g5').features, [{ ...pins, into: 'g4' }]);
  // Without a partner on the other shaft they stay with the one that has them.
  let one = makeDifferent(model, 'g4');
  one = edit(one, (m) => updateNode(m, 'g3', { features: [pins, { kind: 'hole', d: 5, r: 15, count: 4, start: 0 }] }));
  assert.deepEqual(nodeById(one, 'g5').features.map((f) => f.kind).sort(), ['dowel', 'hole']);
});

test('a file that says two gears are the same is held to it', () => {
  const raw = JSON.parse(JSON.stringify(three()));
  raw.nodes[2].z = 33;
  raw.nodes[3].same = '__proto__';
  const { train } = migrate({ ...defaults(), train: raw });
  assert.deepEqual(at(train, OUT, 'z'), [54, 54, 54]);
  assert.deepEqual(at(train, OUT, 'same'), ['s1', 's1', undefined]);
  assert.equal(JSON.stringify(migrateTrain(train).nodes), JSON.stringify(train.nodes), 'and it survives being saved');
  assert.equal(migrate({ ...defaults(), shaft: { ...defaults().shaft, nodes: [{ ...defaults().shaft.nodes[0], same: 's1' }] } }).shaft.nodes[0].same, undefined);
});

/* ----------------------------------------------- copies round one gear -- */

/** Everything on a gear, without names: what kind it is, how it hangs, how many teeth, and how far it is turned from it. */
const tree = (model, id, from = nodeById(model, id).angle) => {
  const n = nodeById(model, id);
  const turn = Math.round((((n.angle - from) % 360) + 360) % 360 * 100) / 100 % 360;
  return [n.kind, n.link, n.z ?? n.zSun, turn, model.nodes.filter((c) => c.parent === id).map((c) => tree(model, c.id, from))];
};
const ringIds = (model, id) => ringOf(model, id).map((n) => n.id);

test('one gear set round another, evenly spaced and all the same', () => {
  let model = repeatAround(PRESETS.simple.build(), 'g2', 3);
  assert.deepEqual(ringIds(model, 'g2'), ['g2', 'g3', 'g4']);
  assert.deepEqual(at(model, OUT, 'angle'), [0, 120, -120]);
  assert.deepEqual(at(model, OUT, 'name'), ['Wheel', 'Wheel 2', 'Wheel 3']);
  assert.deepEqual(layoutTrain(model).collisions, []);
  for (const id of OUT) assert.ok(Math.abs(solveTrain(model).speeds[id] + 10 / 3) < 1e-9);
  // The one you are on stays, and the rest space themselves again.
  model = repeatAround(model, 'g4', 2);
  assert.deepEqual(ringIds(model, 'g4'), ['g2', 'g4']);
  assert.equal(Math.abs(nodeById(model, 'g2').angle - nodeById(model, 'g4').angle), 180);
  model = repeatAround(model, 'g4', 1);
  assert.deepEqual(model.nodes.map((n) => [n.id, n.same, n.around]), [['g1', undefined, undefined], ['g4', undefined, undefined]]);
});

test('what is put on one of them is put on all, turned along, and comes off all', () => {
  let model = repeatAround(PRESETS.simple.build(), 'g2', 3);
  model = edit(model, (m) => addGear(m, 'g3', 'shaft', { z: 20, name: 'Small' }).model);
  const small = model.nodes.filter((n) => n.parent === 'g3')[0].id;
  model = edit(model, (m) => addGear(m, small, 'mesh', { z: 40, angle: 150 }).model);
  model = edit(model, (m) => updateShaft(m, 'g3', { d: 14 }));
  assert.equal(model.nodes.length, 10);
  assert.deepEqual(model.nodes.filter((n) => n.parent && n.parent !== 'g1').map((n) => n.name).sort(), ['Gear 8', 'Gear 8b', 'Gear 8c', 'Small', 'Small 2', 'Small 3']);
  for (const id of OUT) assert.deepEqual(tree(model, id), tree(model, 'g3'));
  for (const id of OUT) assert.equal(model.shafts[id].d, 14);
  // Swinging the last one of one copy swings it on every copy.
  const far = model.nodes.find((n) => n.parent === small);
  model = edit(model, (m) => updateNode(m, far.id, { angle: far.angle + 30, z: 33 }));
  for (const id of OUT) assert.deepEqual(tree(model, id), tree(model, 'g3'));
  model = edit(model, (m) => removeNode(m, small));
  assert.equal(model.nodes.length, 4);
});

test('one can be moved, taken away, or let go', () => {
  const start = repeatAround(PRESETS.simple.build(), 'g2', 3);
  const moved = edit(start, (m) => updateNode(m, 'g3', { angle: 100 }));
  assert.deepEqual(at(moved, OUT, 'angle'), [0, 100, -120], 'only that one moves');
  assert.deepEqual(at(edit(moved, (m) => removeNode(m, 'g4')), ['g2', 'g3'], 'angle'), [0, 100], 'and then they are left where they are');
  assert.deepEqual(at(edit(start, (m) => removeNode(m, 'g4')), ['g2', 'g3'], 'angle'), [0, -180]);
  assert.deepEqual(at(edit(start, (m) => removeNode(m, 'g2')), ['g3', 'g4'], 'angle'), [120, -60], 'the first can go too');
  let model = edit(start, (m) => addGear(m, 'g2', 'shaft', { z: 20 }).model);
  const mine = model.nodes.find((n) => n.parent === 'g4');
  model = makeDifferent(model, mine.id);
  assert.deepEqual([nodeById(model, 'g4').same, nodeById(model, mine.id).same], [undefined, undefined], 'with all that is on it');
  model = edit(model, (m) => addGear(m, 'g4', 'mesh', { z: 20 }).model);
  assert.deepEqual(['g2', 'g3', 'g4'].map((id) => subtreeSize(model, id)), [2, 2, 3]);
});
const subtreeSize = (model, id) => 1 + model.nodes.filter((n) => n.parent === id).reduce((sum, n) => sum + subtreeSize(model, n.id), 0);

test('as many as there is room for', () => {
  const round = (z1, z2) => { const m = PRESETS.simple.build(); return updateNode(updateNode(m, 'g1', { z: z1 }), 'g2', { z: z2 }); };
  for (const [z1, z2] of [[18, 54], [40, 12], [60, 20], [30, 30], [18, 200]]) {
    const model = round(z1, z2);
    const most = roomAround(model, 'g2');
    if (most > 1) assert.deepEqual(layoutTrain(repeatAround(model, 'g2', most)).collisions, [], `${most} of ${z2} round ${z1}`);
    assert.ok(layoutTrain(repeatAround(model, 'g2', most + 1)).collisions.length, `${most + 1} of ${z2} round ${z1} touch`);
  }
  assert.ok(!canRepeat(PRESETS.clock.build(), 'g2'), 'the hour hand comes back to a shaft that is there once');
  assert.ok(!canRepeat(PRESETS.ring.build(), 'g2') && !canRepeat(PRESETS.simple.build(), 'g1'));
});

test('a planetary set and a chain on a copy come along, with what is held', () => {
  let model = PRESETS.simple.build();
  model = addPlanetary(model, 'g2', 'sun').model;
  model = toggleGround(model, 'p3.ring');
  model = addGear(model, 'p3', 'shaft', { z: 20 }).model;
  model = addGear(model, nodeById(model, 'p3') && 'g4', 'chain', { z: 15 }).model;
  model = repeatAround(model, 'g2', 2);
  const [a, b] = ringIds(model, 'g2');
  assert.deepEqual(tree(model, a), tree(model, b));
  assert.equal(model.grounds.length, 2);
  const { speeds, problems } = solveTrain(model);
  assert.deepEqual(problems.filter((p) => p.level === 'error'), []);
  const last = (id) => { const next = model.nodes.find((n) => n.parent === id); return next ? last(next.id) : id; };
  assert.ok(Math.abs(speeds[last(a)]) > 0 && speeds[last(a)] === speeds[last(b)]);
});

test('a ring in a file whose copies differ is no longer a ring', () => {
  const raw = JSON.parse(JSON.stringify(addGear(repeatAround(PRESETS.simple.build(), 'g2', 3), 'g3', 'shaft', { z: 20 }).model));
  const { train } = migrate({ ...defaults(), train: raw });
  assert.equal(train.nodes.length, 5, 'nothing is added or lost');
  assert.ok(train.nodes.every((n) => !n.around));
  const good = repeatAround(PRESETS.simple.build(), 'g2', 3);
  assert.equal(JSON.stringify(migrate({ ...defaults(), train: good }).train.nodes), JSON.stringify(good.nodes));
});

test('any row of edits leaves every set the same, and the rest as it was', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const roll = dice(seed);
    const one = (list) => list[Math.floor(roll() * list.length)];
    let model = one([three(), PRESETS.compound.build(), PRESETS.printer.build(), PRESETS.bicycle.build(), PRESETS.clock.build()]);
    for (let step = 0; step < 14; step += 1) {
      const { id } = one(model.nodes);
      model = edit(model, one([
        (m) => makeSame(m, id, one(m.nodes).id), (m) => makeSame(m, id, one(m.nodes).id), (m) => makeDifferent(m, id),
        (m) => (m.nodes.length < 40 ? repeatAround(m, id, 1 + Math.floor(roll() * 4)) : m), (m) => updateNode(m, id, { angle: Math.floor(roll() * 360) - 180 }),
        (m) => updateNode(m, id, { z: 10 + Math.floor(roll() * 50) }), (m) => updateNode(m, id, { loose: roll() < 0.5 || undefined }),
        (m) => updateShaft(m, id, { d: 5 + Math.floor(roll() * 9) }), (m) => setGroup(m, id, { m: one([1, 2, 3]) }),
        (m) => addGear(m, id, one(['mesh', 'shaft', 'belt', 'chain']), { z: 20 }).model, (m) => removeNode(m, id),
        (m) => setParent(m, id, one(m.nodes).id, one(['mesh', 'shaft', 'belt'])), (m) => setDrive(m, id, 10), (m) => scaleTrain(m, 0.9),
        (m) => updateNode(m, id, { features: [{ kind: 'dowel', stock: 'dowel', d: 3, r: 12, count: 2, start: 0, into: one(m.nodes).id }, { kind: 'hole', d: 3, r: 11, count: 3, start: 0 }] }),
      ]));
      for (const node of model.nodes.filter((n) => n.same)) {
        const set = copiesOf(model, node.id);
        assert.ok(set.length > 1, `seed ${seed}, step ${step}: ${node.id} is alone`);
        for (const key of ['z', 'width', 'loose', 'chain', 'belt']) assert.equal(set[0][key], node[key], `seed ${seed}, step ${step}: ${key} of ${node.id}`);
      }
      for (const node of model.nodes.filter((n) => n.around)) {
        const ring = ringIds(model, node.id);
        assert.ok(ring.length > 1, `seed ${seed}, step ${step}: ${node.id} is a ring of one`);
        const bare = (id) => JSON.stringify(tree(model, id), (key, value) => value).replace(/,-?[\d.]+,\[/g, ',[');
        for (const id of ring) assert.equal(bare(id), bare(ring[0]), `seed ${seed}, step ${step}: what is on ${id}`);
      }
      const words = [...new Set(model.nodes.map((n) => n.same).filter(Boolean))];
      const { shafts } = boxOf(model);
      for (const word of words) assert.equal(new Set(shafts.filter((s) => s.gearIds.some((g) => nodeById(model, g).same === word)).map((s) => s.d)).size, 1, `seed ${seed}, step ${step}: one hole`);
    }
  }
});
