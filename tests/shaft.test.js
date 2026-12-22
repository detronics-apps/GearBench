import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, solveTrain, updateShaft, updateNode, migrateTrain, scaleTrain } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { shaftOutline, keyFor, keyTorque, partLabel, collarFor, snapRingFor, COLLARS, SNAP_RINGS } from '../js/shaft.js';
import { shaftLoads, shaftStatics, shaftStress, bearingHours } from '../js/loads.js';
import { resolveBore } from '../js/bore.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const boxOf = (model) => gearboxOf(model, layoutTrain(model), solveTrain(model));
const presets = Object.entries(PRESETS).map(([id, p]) => [id, p.build()]);
const VARIANTS = [
  {}, { stop: 'bottom' }, { stop: 'none' }, { hold: 'ring' }, { ends: 'straight' }, { exit: 'both', tail: 30 }, { bearing: 'none' },
];
const variants = presets.flatMap(([id, model]) => VARIANTS.map((patch) => {
  let next = model;
  for (const shaft of boxOf(model).shafts) next = updateShaft(next, shaft.id, patch);
  return [`${id} ${JSON.stringify(patch)}`, next];
}));

test('the steps join end to end, and only get thinner away from the end stop', () => {
  for (const [name, model] of variants) {
    for (const { design, name: shaft } of boxOf(model).shafts) {
      const { steps } = design;
      for (let i = 1; i < steps.length; i += 1) near(steps[i].z0, steps[i - 1].z1);
      near(design.length, steps.reduce((sum, s) => sum + s.z1 - s.z0, 0));
      const stop = steps.findIndex((s) => s.kind === 'stop');
      const thickest = stop < 0 ? steps.findIndex((s) => s.d === design.thickest) : stop;
      for (let i = 1; i < steps.length; i += 1) {
        const thinner = i > thickest ? steps[i].d <= steps[i - 1].d + 1e-9 : steps[i].d >= steps[i - 1].d - 1e-9;
        assert.ok(thinner, `${name}, ${shaft}: ${steps.map((s) => `${s.kind} ${s.d}`).join(' | ')}`);
      }
    }
  }
});

test('nothing on a shaft is inside anything else on it', () => {
  for (const [name, model] of variants) {
    for (const { design } of boxOf(model).shafts) {
      const { parts } = design;
      assert.deepEqual(parts.map((p) => p.n), parts.map((_, i) => i + 1));
      for (let i = 1; i < parts.length; i += 1) {
        const over = parts[i - 1].z1 - parts[i].z0;
        assert.ok(over < 1e-6 || design.problems.length, `${name}: ${partLabel(parts[i - 1])} and ${partLabel(parts[i])} by ${over}`);
      }
      assert.ok(design.order.length >= 2 && design.order.every((line) => !/undefined|NaN/.test(line)), name);
    }
  }
});

test('the gears sit where the gearbox put them, against the end stop', () => {
  const box = boxOf(PRESETS.compound.build());
  const { design, gearIds } = box.shafts.find((s) => s.id === 'g2');
  const gears = design.parts.filter((p) => p.kind === 'gear');
  assert.deepEqual(gears.map((g) => g.id).sort(), [...gearIds].sort());
  for (const g of gears) near(g.z0, box.gears.find((x) => x.id === g.id).z0);
  near(design.parts.find((p) => p.kind === 'stop').z1, gears[0].z0);
  assert.equal(design.parts.filter((p) => p.kind === 'spacer').length, 1);
});

test('a keyed gear gets a slot under it, the longest stocked key that fits', () => {
  let model = PRESETS.simple.build();
  model = updateNode(model, 'g2', { fix: { type: 'keyway', slotWidth: 0, slotDepth: 0, count: 0, major: 0 } });
  const { design } = boxOf(model).shafts.find((s) => s.id === 'g2');
  const cut = design.cuts.find((c) => c.for === 'g2');
  const gear = design.parts.find((p) => p.id === 'g2');
  assert.equal(cut.length, 18);
  assert.ok(cut.z0 > gear.z0 && cut.z1 < gear.z1);
  assert.ok(design.order.some((line) => line.includes('its slot')));

  // By hand: a 6 × 6 key 25 long in a 20 mm shaft stands 2.5 mm up in the hub,
  // 19 mm of it straight, at 100 MPa: 100 × 2.5 × 19 × 10 mm = 47.5 N·m.
  const key = keyFor(resolveBore({ type: 'keyway', diameter: 20 }), 28);
  assert.deepEqual([key.width, key.height, key.depth, key.length], [6, 6, 3.5, 25]);
  near(keyTorque(key, 20, 'steel'), 47.5);
  assert.ok(keyTorque(key, 20, 'pla') < 5);
});

test('splines run out to the free side, and everything after them clears them', () => {
  let model = updateShaft(PRESETS.simple.build(), 'g2', { d: 26 });
  model = updateNode(model, 'g2', { fix: { type: 'spline', slotWidth: 0, slotDepth: 0, count: 0, major: 0 } });
  const { design } = boxOf(model).shafts.find((s) => s.id === 'g2');
  const spline = design.steps.find((s) => s.kind === 'spline');
  assert.equal(spline.d, 32);
  near(spline.z0, design.steps.find((s) => s.kind === 'stop').z1);
  near(spline.z1, design.steps.find((s) => s.kind === 'bearing' && s.side === 'bottom').z0);
  assert.ok(design.parts.filter((p) => ['collar', 'ring'].includes(p.kind)).every((p) => p.d >= 32));
});

test('a plain gear cannot follow a splined one onto the shaft, and it says so', () => {
  const fix = { type: 'spline', slotWidth: 0, slotDepth: 0, count: 0, major: 0 };
  const model = updateNode(updateShaft(PRESETS.compound.build(), 'g2', { d: 16 }), 'g3', { fix });
  assert.ok(boxOf(model).shafts.find((s) => s.id === 'g2').design.problems.some((p) => p.text.includes('same fixing')));
  assert.ok(!boxOf(updateNode(model, 'g2', { fix })).shafts.find((s) => s.id === 'g2').design.problems.some((p) => p.text.includes('same fixing')));
});

test('the bearing has an edge to sit against unless you ask for a straight shaft', () => {
  for (const shaft of boxOf(PRESETS.compound.build()).shafts) assert.ok(shaft.bearing.d < shaft.d);
  const [straight] = boxOf(updateShaft(PRESETS.simple.build(), 'g1', { ends: 'straight', d: 10 })).shafts;
  assert.equal(straight.bearing.d, 10);
});

test('a shaft held at one end takes its gear from the other', () => {
  const box = boxOf(PRESETS.ring.build());
  const ring = box.shafts.find((s) => s.id === 'g2');
  const [side] = ['top', 'bottom'].filter((s) => ring.reach[s]);
  assert.equal(ring.design.stop, side);
  assert.ok(ring.design.parts.some((p) => p.kind === 'screw' && p.side !== side));
});

test('the outline of the bare shaft is closed and symmetrical', () => {
  const [{ design }] = boxOf(PRESETS.simple.build()).shafts;
  const line = shaftOutline(design);
  assert.equal(line.length, design.steps.length * 4);
  near(line.reduce((sum, p) => sum + p.y, 0), 0);
});

test('the collar and ring tables are in order and leave room to grip', () => {
  for (const table of [COLLARS, SNAP_RINGS]) for (let i = 1; i < table.length; i += 1) assert.ok(table[i][0] > table[i - 1][0]);
  for (const [bore, D] of COLLARS) assert.ok(D > bore * 1.3);
  for (const [bore, , groove] of SNAP_RINGS) assert.ok(groove < bore && groove > bore * 0.88);
  assert.ok(collarFor(11).D > 11 && !collarFor(11).exact);
  assert.ok(snapRingFor(11).groove < 11);
  assert.ok(collarFor(200).D > 200);
});

test('what you choose survives a save, and nonsense does not', () => {
  const model = updateShaft(PRESETS.simple.build(), 'g1', { stop: 'bottom', hold: 'ring', tail: 25, ends: 'straight', tailFix: 'plain', fixed: 'top' });
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))), model);
  assert.deepEqual(migrateTrain({ ...model, shafts: { g1: { stop: 'sideways', tail: -3, hold: 7 } } }).shafts, { g1: {} });
  assert.equal(scaleTrain(model, 0.5).shafts.g1.tail, 12.5);
});

/* --------------------------------------------------------------- loads -- */

const loaded = [...presets, ['helical', (() => {
  const m = PRESETS.compound.build();
  for (const n of m.nodes) { n.helix = 'helical'; n.betaDeg = 20; }
  return m;
})()]];

test('teeth push each gear the way it turns, with the torque it carries', () => {
  for (const [name, model] of loaded) {
    const result = solveTrain(model);
    const box = boxOf(model);
    const loads = Object.values(shaftLoads(model, box, result)).flat();
    // A belt or a chain pulls straight along the line between the shafts.
    for (const node of model.nodes.filter((n) => ['mesh', 'internal'].includes(n.link))) {
      // The far end of the line: only one mesh, so it carries exactly that.
      if (model.nodes.some((n) => n.parent === node.id)) continue;
      const [l] = loads.filter((x) => x.gearId === node.id);
      const body = result.bodies.find((b) => b.id === node.id);
      const torque = (l.r * (l.ux * l.fy - l.uy * l.fx)) / 1000;
      near(Math.abs(torque), Math.abs(body.torque), 1e-6);
      assert.equal(Math.sign(torque), Math.sign(body.rpm), `${name} ${node.id}`);
    }
    // Every push has an equal one back.
    for (const axis of ['fx', 'fy', 'fz']) near(loads.reduce((sum, l) => sum + l[axis], 0), 0, 1e-6);
  }
});

test('teeth always push the two shafts apart, except inside a ring', () => {
  const apart = (id) => {
    const model = PRESETS[id].build();
    const box = boxOf(model);
    const loads = shaftLoads(model, box, solveTrain(model));
    const [a, b] = box.shafts;
    const [l] = loads[b.id];
    return Math.sign(l.fx * (b.x - a.x) + l.fy * (b.y - a.y));
  };
  assert.equal(apart('simple'), 1);
  assert.equal(apart('ring'), -1);
});

test('the bearings hold up exactly what the gears push down', () => {
  // One gear in the middle of its two bearings: half each.
  const model = PRESETS.simple.build();
  const box = boxOf(model);
  const loads = shaftLoads(model, box, solveTrain(model));
  for (const shaft of box.shafts) {
    const statics = shaftStatics(shaft, loads[shaft.id]);
    const push = Math.hypot(loads[shaft.id][0].fx, loads[shaft.id][0].fy);
    near(statics.bearings[0].radial, push / 2, 1e-6);
    near(statics.bearings[1].radial, push / 2, 1e-6);
    const span = (shaft.bearings[1].z0 + shaft.bearings[1].z1 - shaft.bearings[0].z0 - shaft.bearings[0].z1) / 2;
    near(statics.moment, (push * span) / 4000, 1e-3);
  }
});

test('stress and life agree with the textbook', () => {
  // T alone: τ = 16T/πd³ and σ = √3·τ. 10 N·m in 10 mm is 50.9 MPa of twist.
  near(shaftStress(0, 10, 10), Math.sqrt(3) * 50.93, 0.05);
  near(shaftStress(10, 0, 10), 101.86, 0.01);
  // Carrying a tenth of its rating: 1000 million turns, 16 667 h at 1000 rpm.
  near(bearingHours(9950, 995, 0, 1000), 16666.67, 0.01);
  assert.ok(bearingHours(9950, 995, 900, 1000) < 16666);
  assert.equal(bearingHours(9950, 0, 0, 1000), Infinity);
});
