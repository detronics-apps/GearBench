import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, solveTrain, createShaft } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { shaftLoads, assumedLoads, shaftStatics, beamOf, PLANES } from '../js/loads.js';
import { partKey, partNote, partLabel } from '../js/shaft.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const work = (model) => {
  const result = solveTrain(model);
  const box = gearboxOf(model, layoutTrain(model), result);
  return { box, result, loads: shaftLoads(model, box, result) };
};

test('one gear between two bearings is the picture in the handbook', () => {
  const { box, loads, result } = work(PRESETS.simple.build());
  const shaft = box.shafts[0];
  const beam = beamOf(shaft, loads[shaft.id]);
  const [f1, gear, f2] = beam.pushes;
  assert.deepEqual([f1.kind, gear.kind, f2.kind], ['bearing', 'gear', 'bearing']);
  // The gear pushes down and the bearings push up, half each.
  assert.ok(gear.f < 0 && f1.f > 0 && f2.f > 0);
  near(f1.f, -gear.f / 2);
  near(f1.f + gear.f + f2.f, 0);
  near(beam.across, 0);
  // F·L/4 in the middle, and the shear is what one bearing carries.
  near(beam.curves.moment.most.v, (-gear.f * (f2.z - f1.z)) / 4000, 1e-5);
  near(beam.curves.moment.most.z, gear.z);
  near(Math.abs(beam.curves.shear.most.v), f1.f, 1e-6);
  near(Math.abs(beam.curves.twist.most.v), Math.abs(result.bodies[0].torque), 1e-6);
});

test('every diagram ends where it began, on every shaft, from every side', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    for (const cut of ['spur', 'helical']) {
      const base = preset.build();
      const model = { ...base, nodes: base.nodes.map((n) => (n.kind === 'gear' && !n.chain ? { ...n, helix: cut } : n)) };
      const { box, loads } = work(model);
      for (const shaft of box.shafts) for (const plane of Object.keys(PLANES)) {
        const beam = beamOf(shaft, loads[shaft.id], plane);
        if (!beam) continue;
        const big = 1 + Math.max(...beam.pushes.map((p) => Math.abs(p.f)));
        for (const key of ['shear', 'moment', 'twist']) near(beam.curves[key].at(beam.z1 + 1), 0, big * 1e-6);
        near(beam.pushes.reduce((s, p) => s + p.f, 0), 0, big * 1e-6);
        near(beam.pushes.reduce((s, p) => s + p.along, 0), 0, big * 1e-6);
      }
    }
  }
});

test('the view it bends most in shows all of the bending, and the others never more', () => {
  const { box, loads } = work(PRESETS.compound.build());
  for (const shaft of box.shafts) {
    const { moment } = shaftStatics(shaft, loads[shaft.id]);
    const most = (plane) => Math.abs(beamOf(shaft, loads[shaft.id], plane).curves.moment.most.v);
    near(most('worst'), moment, moment * 1e-3);
    assert.ok(most('up') <= moment + 1e-6 && most('side') <= moment + 1e-6);
  }
});

test('one bearing holds the shaft like a flagpole: it bends most at the bearing', () => {
  const { box, loads } = work(PRESETS.simple.build());
  const shaft = { ...box.shafts[0], bearings: [box.shafts[0].bearings[0]] };
  const statics = shaftStatics(shaft, loads[shaft.id]);
  const [load] = loads[shaft.id];
  const z = statics.bearings[0].z;
  near(statics.moment, (Math.hypot(load.fx, load.fy) * (load.z - z)) / 1000, 1e-4);
  near(statics.momentZ, z, 1e-3);
  near(statics.momentAt(load.z + 1), 0, 1e-6);
});

test('a shaft of its own carries its torque from the end to the far gear', () => {
  const model = createShaft();
  const { box } = work(model);
  const beam = beamOf(box.shafts[0], assumedLoads(model, box, box.shafts[0]));
  const gear = beam.pushes.find((p) => p.kind === 'gear');
  near(Math.abs(beam.curves.twist.at(gear.z + 1)), model.inputTorque);
  near(beam.curves.twist.at(gear.z - 1), 0);
});

test('everything on a shaft has its own name and says what it is for', () => {
  for (const preset of Object.values(PRESETS)) {
    for (const { design } of work(preset.build()).box.shafts) {
      const keys = design.parts.map(partKey);
      assert.equal(new Set(keys).size, keys.length);
      for (const part of design.parts) {
        assert.ok(partNote(part, { fixed: design.fixed }).length > 15, part.kind);
        assert.ok(partLabel(part).length > 2);
      }
    }
  }
});
