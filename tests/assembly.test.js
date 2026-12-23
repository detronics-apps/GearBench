import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemblyOf, printList, poseOf, reachOf } from '../js/assembly.js';
import { PRESETS, solveTrain, handOf, nodeById, createShaft, migrateTrain } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { trainPhases, meshError } from '../js/phase.js';
import { twistAt, volumeOf, onBed } from '../js/solid.js';
import { zip, crc32 } from '../js/zip.js';

const all = { ...Object.fromEntries(Object.entries(PRESETS).map(([id, p]) => [id, p.build()])), lone: createShaft(),
  planets: migrateTrain({ nodes: [{ id: 'p1', kind: 'planetary', zSun: 24, zPlanet: 18, zRing: 60, planets: 3 }] }) };
const laid = (model) => {
  const layout = layoutTrain(model);
  const result = solveTrain(model);
  return { layout, result, box: gearboxOf(model, layout, result) };
};

test('every part of every preset builds, keeps to its box and has a key of its own shape', () => {
  for (const [id, model] of Object.entries(all)) {
    const { layout, result, box } = laid(model);
    const parts = assemblyOf(model, layout, box);
    const phases = trainPhases(model, layout, result.speeds, 1.7);
    const reach = reachOf(box);
    const shapes = new Map();
    for (const part of parts) {
      const t = part.build();
      assert.ok(t.length && volumeOf(t) > 0, `${id} ${part.name}`);
      if (shapes.has(part.key)) assert.equal(shapes.get(part.key), t.length, `${id} ${part.key}`);
      shapes.set(part.key, t.length);
      const pose = poseOf(part, phases);
      const { frame, ...flat } = pose;
      assert.ok(Object.values(flat).every(Number.isFinite), `${id} ${part.name} ${JSON.stringify(pose)}`);
      // What is folded round a corner is looked at in corner.test.js.
      if (box.open || frame) continue;
      for (let i = 2; i < t.length; i += 3) assert.ok(t[i] + pose.z > reach.z0 - 1e-6 && t[i] + pose.z < reach.z1 + 1e-6, `${id} ${part.name} sticks out`);
    }
    assert.ok(parts.length < 65535);
  }
});

test('slanted teeth still fit each other at every height', () => {
  let tried = 0;
  // Teeth can only be left out of straight gears, and those that are not round are always straight.
  for (const helix of ['helical', 'double']) for (const [id, model] of Object.entries(all).filter(([, m]) => !m.nodes.some((n) => n.left || n.shape))) {
    const cut = { ...model, nodes: model.nodes.map((n) => (n.kind === 'gear' && !n.chain ? { ...n, helix, betaDeg: 20 } : n)) };
    const { layout, result, box } = laid(cut);
    const { angles } = trainPhases(cut, layout, result.speeds, 0.9);
    for (const node of cut.nodes.filter((n) => n.link === 'mesh' || n.link === 'internal')) {
      const parent = nodeById(cut, node.parent);
      if (parent.kind === 'planetary') continue;
      const [a, b] = [parent, node].map((n) => box.gears.find((g) => g.id === n.id));
      const middle = (a.z0 + a.z1) / 2;
      const at = (g, z) => angles[g.id] + twistAt(g.geometry, g.width, handOf(cut, g.node))(z - g.z0);
      const theta = Math.atan2(b.y - a.y, b.x - a.x);
      assert.equal(a.geometry.betaDeg, 20);
      assert.ok(Math.abs(at(a, a.z0) - angles[a.id]) > 0.01, 'this is a straight gear');
      tried += 1;
      for (const z of [-0.4, 0, 0.45]) {
        const h = middle + z * Math.min(a.width, b.width);
        const error = meshError({ zDriver: a.node.z, zDriven: b.node.z, theta, driverAngle: at(a, h), drivenAngle: at(b, h), internal: node.link === 'internal' });
        assert.ok(Math.abs(error) < 1e-6, `${id} ${helix} ${node.id} at ${z}: ${error}`);
      }
    }
  }
  assert.ok(tried > 15);
});

test('the list to print has each shape once and nothing you would buy', () => {
  const model = all.planets;
  const { layout, box } = laid(model);
  const list = printList(assemblyOf(model, layout, box));
  const planet = list.find((p) => p.name.endsWith(' planet'));
  assert.equal(planet.count, model.nodes[0].planets);
  assert.ok(!list.some((p) => p.kind === 'bearing' || p.kind === 'key'));
  const bike = laid(all.bicycle);
  assert.equal(printList(assemblyOf(all.bicycle, bike.layout, bike.box)).find((p) => p.name.startsWith('Spacer 17')).count, 2);
  for (const part of list) {
    const t = onBed(part.build(), part.flip);
    assert.ok(Math.abs(t.reduce((m, v, i) => (i % 3 === 2 ? Math.min(m, v) : m), Infinity)) < 1e-9);
    assert.ok(volumeOf(t) > 0, `${part.name} is inside out on the bed`);
  }
});

test('a zip has every file, whole, where its directory says', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const files = [{ name: 'a.stl', bytes: new Uint8Array([1, 2, 3]) }, { name: 'größe.txt', bytes: new TextEncoder().encode('hello') }];
  const out = zip(files);
  const view = new DataView(out.buffer);
  assert.equal(view.getUint32(out.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(out.length - 12, true), 2);
  let at = view.getUint32(out.length - 6, true);
  for (const file of files) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const [length, name, start] = [view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    assert.equal(new TextDecoder().decode(out.slice(at + 46, at + 46 + name)), file.name);
    assert.equal(view.getUint32(start, true), 0x04034b50);
    const from = start + 30 + name;
    assert.deepEqual(out.slice(from, from + length), file.bytes);
    at += 46 + name;
  }
});
