import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shaftSolid, housingSolids, volumeOf } from '../js/solid.js';
import { PRESETS, solveTrain, updateNode, updateShaft, createShaft } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { closed } from './closed.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

const fixes = ['plain', 'keyway', 'keyway2', 'spline', 'hex'];
test('every shaft in every preset is one closed piece, however its gears are fixed', () => {
  for (const [id, preset] of Object.entries(PRESETS)) for (const type of fixes) for (const patch of [{}, { ends: 'straight', stop: 'none' }, { exit: 'both', hold: 'ring' }, ...(type === 'hex' ? [{ hex: 'cut' }, { hex: 'cut', hold: 'ring', bearing: 'none' }] : [])]) {
    let model = preset.build();
    for (const n of model.nodes) model = updateNode(model, n.id, { fix: { type, slotWidth: 0, slotDepth: 0, count: 0, major: 0 } });
    for (const s of gearboxOf(model, layoutTrain(model), solveTrain(model)).shafts) model = updateShaft(model, s.id, patch);
    for (const s of gearboxOf(model, layoutTrain(model), solveTrain(model)).shafts) {
      const t = shaftSolid(s.design);
      closed(t, `${id} ${s.name} ${type} ${JSON.stringify(patch)}`);
      const zs = t.filter((_, i) => i % 3 === 2);
      near(zs.reduce((a, b) => Math.max(a, b)) - zs.reduce((a, b) => Math.min(a, b)), s.design.length, 1e-9);
    }
  }
});

test('a key slot takes out its own volume and nothing else', () => {
  const model = createShaft();
  const shaftOf = (m) => gearboxOf(m, layoutTrain(m), solveTrain(m)).shafts[0].design;
  const design = shaftOf(model);
  const without = { ...design, cuts: design.cuts.filter((c) => c.for !== 'g1') };
  const cut = design.cuts.find((c) => c.for === 'g1');
  const gone = volumeOf(shaftSolid(without)) - volumeOf(shaftSolid(design));
  const wide = cut.width * cut.depth * (cut.z1 - cut.z0);
  assert.ok(gone > wide * 0.98 && gone < wide * 1.15, `${gone} of ${wide}`);
});

test('the box is a tray and a lid, both closed, for every preset and shape', () => {
  for (const [id, preset] of Object.entries(PRESETS)) for (const [mode, base] of [['rect', null], ['wrap', null], ['wrap', 10]]) {
    const model = { ...preset.build(), box: { mode, base, clearance: 10, wall: 6 } };
    const box = gearboxOf(model, layoutTrain(model), solveTrain(model));
    const { tray, lid } = housingSolids(box);
    closed(tray, `${id} ${mode} tray`);
    closed(lid, `${id} ${mode} lid`);
    if (mode === 'rect') assert.ok(volumeOf(lid) < box.size.length * box.size.height * 6 + 1e-6);
  }
  const open = PRESETS.bicycle.build();
  assert.equal(housingSolids(gearboxOf(open, layoutTrain(open), solveTrain(open))), null);
});

test('a hex shaft is as heavy as the hexagon it is, and a ring only nicks its corners', () => {
  let model = createShaft();
  for (const n of model.nodes) model = updateNode(model, n.id, { fix: { type: 'hex' } });
  model = updateShaft(model, 'g1', { d: 10, hold: 'ring' });
  const { design } = gearboxOf(model, layoutTrain(model), solveTrain(model)).shafts[0];
  assert.ok(design.cuts.some((c) => c.kind === 'groove'));
  const volume = (d) => volumeOf(shaftSolid(d));
  const whole = volume({ ...design, cuts: [] });
  const hex = design.steps.find((s) => s.kind === 'hex');
  // A hexagon 10 across its flats is √3/2 · 10² = 86.6 mm² of steel.
  const ends = volume({ ...design, cuts: [], steps: design.steps.filter((s) => s.z1 <= hex.z0 + 1e-9) }) + volume({ ...design, cuts: [], steps: design.steps.filter((s) => s.z0 >= hex.z1 - 1e-9) });
  near(whole - ends, (Math.sqrt(3) / 2) * 100 * (hex.z1 - hex.z0), 1e-6);
  const gone = whole - volume({ ...design, cuts: design.cuts.filter((c) => c.kind === 'groove') });
  assert.ok(gone > 0 && gone < whole * 0.01, `${gone} of ${whole}`);
});
