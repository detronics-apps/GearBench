import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, firstPair } from '../js/lessons.js';
import { PRESETS, createTrain, solveTrain, outputOf, migrateTrain, geometryOf } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf, trainStrength } from '../js/gearbox.js';
import { chainReport } from '../js/chain.js';
import { gearGeometry } from '../js/gearmath.js';
import { defaults, migrate, portable } from '../js/state.js';

const contextOf = (model) => {
  const layout = layoutTrain(model);
  const result = solveTrain(model);
  return {
    model, layout, result, box: gearboxOf(model, layout, result), strength: trainStrength(model, result), ratio: outputOf(result)?.ratio ?? null,
    chains: model.nodes.filter((n) => n.link === 'chain').map((n) => chainReport(model, n, layout, result)),
  };
};
const lesson = (id) => LESSONS.find((l) => l.id === id);
const BAD = /NaN|undefined|null|Infinity|\[object/;

test('every lesson has all its parts, in everyday words', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  for (const l of LESSONS) {
    for (const key of ['title', 'start', 'wrong', 'instead']) assert.ok(l[key]?.length > 15, `${l.id}.${key}`);
    assert.doesNotMatch(`${l.start}${l.wrong}${l.instead}`, /\b(ISO|DIN|AGMA|EN) ?\d/, `${l.id} quotes a standard`);
    assert.ok(!(l.apply && l.example), l.id);
  }
});

test('every lesson can do its sum on every starting point', () => {
  const models = [...Object.values(PRESETS).map((p) => p.build()), { ...createTrain(), nodes: createTrain().nodes.slice(0, 1) }];
  for (const model of models) {
    const ctx = contextOf(model);
    for (const l of LESSONS) {
      const text = l.numbers(ctx);
      assert.ok(text && !BAD.test(text), `${l.id}: ${text}`);
    }
  }
});

test('what a lesson applies or shows is a train that turns, and survives saving', () => {
  for (const l of LESSONS) {
    const next = l.example?.() ?? l.apply?.(createTrain())?.model;
    if (!next) continue;
    assert.ok(solveTrain(next).bodies.some((b) => Math.abs(b.rpm) > 0), l.id);
    assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(next))), next, l.id);
    if (l.selected) assert.ok(next.nodes.some((n) => n.id === l.selected), l.id);
  }
});

test('a lesson never changes the ratio of your own train', () => {
  for (const l of LESSONS.filter((x) => x.apply)) {
    for (const preset of Object.values(PRESETS)) {
      const before = preset.build();
      const after = l.apply(before);
      if (!after) continue;
      // A gear on its own has no output, and then it should not get one either.
      const [a, b] = [before, after.model].map((m) => outputOf(solveTrain(m))?.ratio ?? null);
      assert.ok(a === b || Math.abs(a - b) < 1e-9, `${l.id}: ${a} became ${b}`);
    }
  }
});

test('the lessons claim what the numbers show', () => {
  const ctx = contextOf(createTrain());
  const numbers = (id) => [...lesson(id).numbers(ctx).matchAll(/(\d+(?:\.\d+)?) N(?:·m| sideways)/g)].map((m) => Number(m[1]));
  const [same, opposite] = numbers('same-hand');
  assert.ok(same < opposite * 0.7, `${same} against ${opposite}`);
  const near = numbers('near-bearing');
  assert.ok(near.at(-1) > near.at(-2) * 1.5, String(near));
  const [steel, aluminium] = numbers('weak-link');
  assert.ok(aluminium < steel, `${aluminium} against ${steel}`);
  const [loose, tight] = [...lesson('loose-side').numbers(ctx).matchAll(/([\d.]+) N on/g)].map((m) => Number(m[1]));
  assert.ok(tight > loose * 5, `${tight} against ${loose}`);
  const volumes = [...lesson('split').numbers(ctx).matchAll(/(\d+) × (\d+) × (\d+) mm/g)].map((m) => m[1] * m[2] * m[3]);
  assert.ok(volumes[1] < volumes[0], String(volumes));
});

test('the pair a lesson talks about is small gear first', () => {
  assert.equal(firstPair(createTrain()).ratio, 3);
  assert.equal(firstPair({ ...createTrain(), nodes: [createTrain().nodes[0]] }), null);
});

test('play thins the teeth and moves nothing else', () => {
  const tight = gearGeometry({ m: 2, z: 20 });
  const loose = gearGeometry({ m: 2, z: 20, play: 0.2 });
  assert.ok(Math.abs(tight.toothThickness - loose.toothThickness - 0.1) < 1e-12, 'each gear gives up half');
  for (const key of ['d', 'da', 'df', 'db']) assert.equal(loose[key], tight[key], key);
  const ring = gearGeometry({ m: 2, z: 60, internal: true, play: 0.2 });
  assert.ok(ring.toothThickness < gearGeometry({ m: 2, z: 60, internal: true }).toothThickness);
  assert.ok(gearGeometry({ m: 1, z: 20, play: 50 }).toothThickness > 0, 'a silly number still leaves a tooth');

  const model = migrateTrain({ ...createTrain(), defaults: { ...createTrain().defaults, backlash: 0.2 } });
  assert.equal(geometryOf(model, model.nodes[0]).play, undefined);
  assert.ok(geometryOf(model, model.nodes[0]).toothThickness < geometryOf(createTrain(), model.nodes[0]).toothThickness);
  assert.equal(migrateTrain({ ...model, defaults: { ...model.defaults, backlash: -3 } }).defaults.backlash, 0);
});

test('your own train is kept while an example stands in its place, and stays home', () => {
  const state = migrate({ ...defaults(), kept: { train: PRESETS.compound.build(), selectedId: 'g3' } });
  assert.deepEqual(state.kept, { train: PRESETS.compound.build(), selectedId: 'g3' });
  assert.equal(portable(state).kept, null);
  assert.equal(migrate({ kept: 'rubbish' }).kept, null);
});
