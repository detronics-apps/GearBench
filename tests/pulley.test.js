import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BELTS, FLANGES, beltFor, pulleyGeometry, pulleyOutline } from '../js/pulley.js';
import { PRESETS, createTrain, addGear, updateNode, setParent, setBelt, beltStopper, geometryOf, widthOf, nodeById, migrateTrain, solveTrain } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { addTensioner } from '../js/loop.js';
import { assemblyOf, gearPart } from '../js/assembly.js';
import { partsList } from '../js/parts.js';
import { beltReport, beltProblems } from '../js/chain.js';
import { volumeOf } from '../js/solid.js';
import { closed } from './closed.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const node = (belt, more = {}) => ({ id: 'g1', kind: 'gear', z: 20, link: null, parent: null, belt, ...more });
const work = (model) => { const layout = layoutTrain(model); const result = solveTrain(model); return { layout, result, box: gearboxOf(model, layout, result) }; };

test('a pulley is the size the catalogue says', () => {
  const g = pulleyGeometry('gt2', 20);
  near(g.d, 40 / Math.PI);
  near(g.m, 0.6366, 1e-4);
  near(g.da, 12.22, 0.01);
  // T pulleys are published as a curve through measured ones. A fixed offset does the same job.
  const curve = (b, c, d) => (z) => ((c * z ** d) / (b + z ** d)) * z;
  for (const [belt, size] of [['t5', curve(0.6523, 1.591, 1.064)], ['t25', curve(0.7467, 0.796, 1.026)]]) {
    for (let z = 12; z <= 80; z += 1) near(pulleyGeometry(belt, z).da, size(z), 0.03);
  }
  assert.deepEqual([0.5, 1, 2].map(beltFor), ['gt2', 'htd3', 'htd5']);
});

test('its grooves are the width and depth of the belt’s teeth, one to a tooth', () => {
  for (const belt of Object.keys(BELTS)) for (const z of [10, 20, 61]) {
    const g = pulleyGeometry(belt, z);
    const points = pulleyOutline(g, {});
    const at = points.map((p) => ({ r: Math.hypot(p.x, p.y), a: (Math.atan2(p.y, p.x) + 2 * Math.PI) % (2 * Math.PI) }));
    // Always further round, never straight up: the flanges are pushed out of this outline.
    for (let i = 1; i < at.length; i += 1) assert.ok(at[i].a > at[i - 1].a + 1e-6, `${belt} ${z} at ${i}`);
    near(Math.min(...at.map((p) => p.r)), g.rf, 1e-9);
    near(Math.max(...at.map((p) => p.r)), g.ra, 1e-9);
    const first = at.filter((p) => p.a > 0 && p.a < (2 * Math.PI) / z - 1e-9 && p.r > g.ra - 1e-9);
    near((first.at(-1).a - first[0].a) * g.ra, BELTS[belt].wide, 1e-6);
    assert.equal(points.length % z, 0);
  }
});

test('a pulley is one closed solid, and with sloped flanges it prints without support', () => {
  for (const belt of Object.keys(BELTS)) for (const flange of Object.keys(FLANGES)) for (const inside of [true, false]) for (const z of [12, 40]) {
    const n = node(belt, { flange, z });
    const smooth = !inside;
    const g = pulleyGeometry(belt, z, { flange, smooth });
    const width = widthOf(createTrain(), n);
    const t = gearPart(g, { width, bore: { type: 'round', diameter: 3 } }).build();
    const what = `${belt} ${flange} ${z} ${smooth}`;
    closed(t, what);
    assert.ok(volumeOf(t) > 0, what);
    if (flange !== 'slope') continue;
    for (let i = 0; i < t.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => t.slice(i + k, i + k + 3));
      const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const size = Math.hypot(...normal);
      if (Math.max(a[2], b[2], c[2]) < 1e-9 || size < 1e-9) continue;         // standing on the bed
      assert.ok(normal[2] / size > -0.72, `${what} hangs over at ${a[2]}: ${normal[2] / size}`);
    }
  }
});

test('one belt means one kind of teeth, and nothing else runs on them', () => {
  const start = PRESETS.printer.build();
  const { model, id } = addTensioner(start, 'g1', solveTrain(start).speeds);
  assert.equal(nodeById(model, id).belt, 'gt2');
  assert.ok(geometryOf(model, nodeById(model, id)).smooth);
  assert.ok(geometryOf(updateNode(model, id, { inside: true }), { ...nodeById(model, id), inside: true }).pulley);

  const wide = setBelt(setBelt(model, 'g2', { belt: 't5' }), id, { beltW: 16 });
  assert.deepEqual(wide.nodes.map((n) => [n.belt, n.beltW]), [['t5', 16], ['t5', 16], ['t5', 16]]);
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(wide))).nodes, wide.nodes);
  // Another belt comes in other widths, and none at all leaves nothing behind.
  assert.ok(setBelt(wide, 'g1', { belt: 'mxl' }).nodes.every((n) => n.belt === 'mxl' && !('beltW' in n)));
  const bare = setBelt(updateNode(wide, 'g1', { flange: 'none' }), 'g1', { belt: null });
  assert.ok(bare.nodes.every((n) => !('belt' in n) && !('beltW' in n) && !('flange' in n)));
  near(geometryOf(bare, bare.nodes[0]).d, 40);

  // A gear hung on a pulley becomes a pulley. One with gears of its own goes on the shaft.
  assert.equal(nodeById(addGear(start, 'g2', 'mesh', {}).model, 'g3').link, 'belt');
  let more = addGear(start, 'g1', 'shaft', { belt: null, name: 'Gear' });
  more = { ...more, model: updateNode(more.model, more.id, { belt: undefined }) };
  const pair = addGear(more.model, more.id, 'mesh', {});
  assert.equal(nodeById(pair.model, pair.id).link, 'mesh');
  assert.equal(nodeById(setParent(pair.model, more.id, 'g2', 'belt'), more.id).link, 'shaft');
});

test('a belt hung on a gear that meshes gets a pulley beside it', () => {
  const { model, id } = addGear(PRESETS.simple.build(), 'g2', 'belt', { belt: 'gt2' });
  const pulley = nodeById(model, nodeById(model, id).parent);
  assert.deepEqual([pulley.link, pulley.parent, pulley.belt, nodeById(model, id).belt], ['shaft', 'g2', 'gt2', 'gt2']);
  assert.equal(beltStopper(model, id), null);
  // And it starts far enough away that its shaft misses the big gear beside that pulley.
  const sized = addGear(PRESETS.simple.build(), 'g2', 'belt', { belt: beltFor(2) });
  assert.deepEqual(work(sized.model).box.problems, []);
  assert.ok(!work(model).box.problems.some((p) => /shaft/i.test(p.text)), JSON.stringify(work(model).box.problems));
  // Teeth like a gear’s are still allowed, and then it says which gear stands in the way.
  const old = addGear(PRESETS.simple.build(), 'g2', 'belt', {});
  assert.equal(nodeById(old.model, old.id).belt, undefined);
  assert.equal(beltStopper(old.model, old.id).id, 'g2');
  assert.equal(setBelt(old.model, old.id, { belt: 'gt2' }), old.model);
});

test('the printer belt: forty millimetres a turn, and a pulley that goes on its shaft', () => {
  const model = PRESETS.printer.build();
  const { layout, result, box } = work(model);
  assert.deepEqual(box.problems, []);
  const belt = beltReport(model, model.nodes[1], layout, result);
  near(belt.front.z * belt.pitch, 40);
  near(belt.length, belt.teeth * 2);
  near(belt.taut, 90, 0.51);
  // Gates: 111 N for 25.4 mm of GT2.
  near(belt.able, (111 * 6) / 25.4);
  assert.deepEqual(beltProblems([belt]), []);
  const hard = { ...model, inputTorque: 1 };
  const [said] = beltProblems([beltReport(hard, hard.nodes[1], layout, solveTrain(hard))]);
  assert.match(said.text, /pulls with 157 N, and a GT2, 2 mm belt 6 mm wide should work with 26 at most/);
  assert.equal(beltProblems([{ ...belt, able: null, pull: 9999 }]).length, 0);
  const names = partsList(model, box, []).map((r) => `${r.names?.[0] ?? r.name} ${r.size}`).join('\n');
  assert.match(names, /pulley, 20 teeth for GT2, 2 mm belt, .* 45° flanges/);
  assert.match(names, /GT2, 2 mm belt, .* 6 mm wide, 110 teeth, 220 mm round/);
  assert.ok(assemblyOf(model, layout, box).some((p) => p.kind === 'belt' && p.name === 'GT2, 2 mm belt'));
});

test('the belt fits between the flanges and under their edge', () => {
  for (const belt of Object.keys(BELTS)) {
    const n = node(belt);
    const g = pulleyGeometry(belt, 20);
    assert.ok(widthOf(createTrain(), n) - 2 * g.flange.edge > BELTS[belt].widths[0]);
    assert.ok(g.reach > g.ra + BELTS[belt].back);
  }
});
