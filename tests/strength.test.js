import test from 'node:test';
import assert from 'node:assert/strict';
import { lewisY, toothCapacity, meshForces, shaftForTorque, speedFactor, MATERIALS } from '../js/strength.js';

const near = (a, b, tol, note) => assert.ok(Math.abs(a - b) <= tol, `${note || ''} ${a} vs ${b}`);

test('the form factor reads the published table, and rises with the tooth count', () => {
  near(lewisY(20), 0.322, 1e-9);
  near(lewisY(100), 0.447, 1e-9);
  let last = 0;
  for (let z = 6; z < 400; z += 1) {
    const y = lewisY(z);
    assert.ok(y >= last - 1e-9, `Y fell at ${z} teeth`);
    last = y;
  }
  assert.ok(last < 0.485);
});

test('positive shift and a steeper pressure angle both strengthen the tooth', () => {
  assert.ok(lewisY(15, { x: 0.4 }) > lewisY(15));
  assert.ok(lewisY(20, { alphaDeg: 25 }) > lewisY(20));
  assert.ok(lewisY(20, { alphaDeg: 14.5 }) < lewisY(20));
});

test('a worked Lewis example: m2 z18, 20 mm wide, standing still', () => {
  const c = toothCapacity({ m: 2, z: 18, alphaDeg: 20 }, { width: 20, material: 'steel' });
  near(c.force, 140 * 20 * 2 * 0.309, 1e-6);
  near(c.torque, (c.force * 36) / 2000, 1e-9);
});

test('strength is proportional to width and to the material, and falls with speed', () => {
  const spec = { m: 2, z: 30, alphaDeg: 20 };
  const base = toothCapacity(spec, { width: 10, material: 'steel' });
  near(toothCapacity(spec, { width: 20, material: 'steel' }).force, 2 * base.force, 1e-9);
  near(toothCapacity(spec, { width: 10, material: 'pla' }).force / base.force, MATERIALS.pla.sigma / 140, 1e-12);
  assert.ok(toothCapacity(spec, { width: 10, material: 'steel', rpm: 3000 }).force < base.force);
  assert.equal(speedFactor(0), 1);
});

test('only a single helix pushes along the shaft', () => {
  const spec = { m: 2, z: 30, alphaDeg: 20, betaDeg: 20 };
  assert.equal(meshForces({ ...spec, helix: 'spur', betaDeg: 0 }, 10).axial, 0);
  assert.equal(meshForces({ ...spec, helix: 'double' }, 10).axial, 0);
  const f = meshForces({ ...spec, helix: 'helical' }, 10);
  near(f.axial / f.tangential, Math.tan((20 * Math.PI) / 180), 1e-12);
});

test('shaft size follows the cube root of the torque', () => {
  near(shaftForTorque(5), 9.47, 0.01);
  near(shaftForTorque(40) / shaftForTorque(5), 2, 1e-9);
});
