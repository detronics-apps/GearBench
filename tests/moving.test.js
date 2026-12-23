import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, updateNode, migrateTrain, addGear } from '../js/train.js';
import { layoutTrain, moveOf, swing, setLock, centreGroup } from '../js/layout.js';

/** Where every gear is, seen from one of them. */
const from = (model, id) => {
  const { positions } = layoutTrain(model);
  return Object.fromEntries(Object.entries(positions).map(([k, p]) => [k, [p.x - positions[id].x, p.y - positions[id].y].map((v) => Math.round(v * 1e6) / 1e6 + 0)]));
};
/** Three gears in a row: a, b hung on a, c hung on b. */
const row = () => PRESETS.idler.build();
const ids = (model) => model.nodes.map((n) => n.id);

test('with nothing locked a gear goes round the one it hangs off', () => {
  const model = row();
  const [a, b, c] = ids(model);
  const move = moveOf(model, b);
  assert.equal(move.pivot, a);
  const after = swing(model, move, 70);
  assert.notDeepEqual(from(after, a)[b], from(model, a)[b]);
  // What hangs on it comes along without turning.
  assert.deepEqual(from(after, b)[c], from(model, b)[c]);
});

test('a locked gear stays put, whichever end of the train it is at', () => {
  const [a, b, c] = ids(row());
  const model = setLock(row(), c, true);
  for (const id of [a, b]) {
    const move = moveOf(model, id);
    assert.equal(move.why, null);
    const after = swing(model, move, 70);
    assert.notDeepEqual(from(after, c)[id], from(model, c)[id], `${id} moved`);
  }
  // b swings round the locked one, not round the gear it hangs off, and a comes along.
  const move = moveOf(model, b);
  assert.equal(move.pivot, c);
  const after = swing(model, move, 70);
  assert.deepEqual(from(after, b)[a], from(model, b)[a]);
  // The angle asked for is the one you see, from the gear it goes round.
  const [x, y] = from(after, c)[b];
  assert.ok(Math.abs((Math.atan2(y, x) * 180) / Math.PI - 70) < 1e-3);
});

test('a locked gear and one between two locks do not move', () => {
  const [a, b, c] = ids(row());
  assert.equal(moveOf(setLock(row(), b, true), b).why, 'locked');
  assert.equal(moveOf(setLock(setLock(row(), a, true), c, true), b).why, 'between');
  // Working outwards, one after the other: each new one goes round the last.
  assert.equal(moveOf(setLock(setLock(row(), a, true), b, true), c).pivot, b);
  // Nothing to go round.
  const alone = { ...row(), nodes: [row().nodes[0]] };
  assert.equal(moveOf(alone, a).why, 'alone');
});

test('gears on one shaft are locked and moved as one', () => {
  const model = PRESETS.compound.build();
  const child = model.nodes.find((n) => n.link === 'shaft');
  assert.ok(centreGroup(model, child.id).has(child.parent));
  const locked = setLock(model, child.id, true);
  assert.equal(moveOf(locked, child.parent).why, 'locked');
  assert.deepEqual(setLock(locked, child.parent, false), model);
  // The one that hangs off a shaft still moves the whole shaft.
  const move = moveOf(model, child.id);
  assert.equal(move.why, null);
  const after = swing(model, move, 45);
  assert.deepEqual(from(after, child.id)[child.parent], [0, 0]);
});

test('a lock is saved, and nothing else becomes one', () => {
  const model = setLock(row(), 'g2', true);
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))), model);
  assert.ok(!('locked' in migrateTrain({ ...row(), nodes: row().nodes.map((n) => ({ ...n, locked: 'yes' })) }).nodes[0]));
  // A gear added to a locked shaft is held by the same lock.
  const { model: more, id } = addGear(model, 'g2', 'shaft', { z: 20 });
  assert.equal(moveOf(more, id).why, 'locked');
  assert.equal(updateNode(model, 'g2', { z: 30 }).nodes[1].locked, true);
});
