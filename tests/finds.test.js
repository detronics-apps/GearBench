import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FINDS, FIND_GROUPS, newlyFound, findCount, cleanFound } from '../js/finds.js';
import { defaults, migrate, portable } from '../js/state.js';
import { PRESETS, solveTrain, outputOf, updateNode } from '../js/train.js';
import { trainStrength } from '../js/gearbox.js';

const snap = (over = {}, events = []) => {
  const state = { ...defaults(), ...over };
  const result = solveTrain(state.train);
  return { state, model: state.train, result, strength: trainStrength(state.train, result), ratio: outputOf(result)?.ratio ?? null, events };
};

test('an app nobody has touched has found nothing', () => {
  assert.deepEqual(newlyFound(snap()), []);
});

test('every find says something, and hints without giving it away', () => {
  assert.equal(new Set(FINDS.map((f) => f.id)).size, FINDS.length);
  assert.equal(FIND_GROUPS.length, 3);
  for (const f of FINDS) {
    const words = f.name.split(' ').length;
    assert.ok(words >= 2 && words <= 6, `${f.id}: "${f.name}"`);
    assert.ok(f.what.length > 80, `${f.id} should teach something`);
    assert.ok(f.hint.length > 20 && f.hint.length < 90, `${f.id}: "${f.hint}"`);
    assert.ok(!f.hint.includes(f.name), f.id);
  }
});

test('each find can be reached, by doing what it says', () => {
  const ui = (level) => ({ ui: { ...defaults().ui, level } });
  const base = defaults();
  const ways = {
    ratio: snap({ train: updateNode(base.train, 'g2', { z: 40 }) }),
    grew: snap({}, ['add']),
    expert: snap(ui('expert')),
    idler: snap({ train: PRESETS.idler.build() }),
    hunting: snap({ train: PRESETS.hunting.build() }),
    corner: snap({ train: PRESETS.corner.build() }),
    worm: snap({ train: PRESETS.worm.build() }),
    uneven: snap({ train: PRESETS.oval.build() }),
    undercut: snap({ train: updateNode(base.train, 'g1', { z: 10 }) }),
    multiplied: snap({ train: PRESETS.compound.build() }),
    reverse: snap({ planetary: { ...base.planetary, fixed: 'carrier' } }),
    stages: snap({ planetary: { ...base.planetary, stages: 2 } }),
    herringbone: snap({ gear: { ...base.gear, helix: 'double' } }),
    shifted: snap({}, ['shift']),
    straight: snap({ train: PRESETS.rack.build() }),
    halves: snap({ train: PRESETS.halfRing.build() }),
    swapped: snap({ view: { ...base.view, main: 'box' } }),
    turned: snap({}, ['orbit']),
    swung: snap({}, ['swing']),
    shaft: snap({ tool: 'shaft', shaftOf: 'g1' }),
    made: snap({}, ['export']),
    shared: snap({}, ['share']),
  };
  assert.deepEqual(Object.keys(ways).sort(), FINDS.map((f) => f.id).sort());
  for (const [id, from] of Object.entries(ways)) assert.ok(newlyFound(from).includes(id), id);
});

test('a find fires once, and a broken one does not take the rest down', () => {
  const from = snap({}, ['add', 'share']);
  assert.deepEqual(newlyFound(from, { grew: '2026-01-01' }), ['shared']);
  assert.deepEqual(newlyFound({ events: ['share'] }), ['shared'], 'half a snapshot');
});

test('no find looks at the clock', () => {
  const source = readFileSync(new URL('../js/finds.js', import.meta.url), 'utf8');
  assert.ok(!/Date|performance|setTimeout|seconds/.test(source));
});

test('what was found is kept on this device and never travels', () => {
  const found = { grew: '2026-01-01T00:00:00.000Z' };
  const state = migrate({ ui: { found: { ...found, nonsense: 'x', shared: 7 } } });
  assert.deepEqual(state.ui.found, found, 'only finds that exist, only dates');
  assert.deepEqual(portable(state).ui.found, {});
  assert.deepEqual(cleanFound(null), {});
  assert.deepEqual(findCount(state.ui.found), { found: 1, all: FINDS.length });
});
