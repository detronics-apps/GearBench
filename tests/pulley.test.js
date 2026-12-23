import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BELTS, FLANGES, beltFor, pulleyGeometry, pulleyOutline } from '../js/pulley.js';
import { PRESETS, createTrain, addGear, updateNode, setParent, setBelt, beltStopper, geometryOf, widthOf, nodeById, migrateTrain, solveTrain, removeNode, rowsOf, trainProblems } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';
import { addTensioner } from '../js/loop.js';
import { assemblyOf, gearPart } from '../js/assembly.js';
import { partsList } from '../js/parts.js';
import { beltReport, beltProblems } from '../js/chain.js';
import { volumeOf } from '../js/solid.js';
import { bandsOf } from '../js/loop.js';
import { shaftLoads } from '../js/loads.js';
import { closed } from './closed.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const node = (belt, more = {}) => ({ id: 'g1', kind: 'gear', z: 20, link: null, parent: null, belt, ...more });
const work = (model) => { const layout = layoutTrain(model); const result = solveTrain(model); return { layout, result, box: gearboxOf(model, layout, result) }; };

/** Standing on its side, nothing may lean out further than a printer can lay down over nothing. */
function prints(t, what) {
  for (let i = 0; i < t.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => t.slice(i + k, i + k + 3));
    const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...normal);
    if (Math.max(a[2], b[2], c[2]) < 1e-9 || size < 1e-9) continue;         // standing on the bed
    assert.ok(normal[2] / size > -0.72, `${what} hangs over at ${a[2]}: ${normal[2] / size}`);
  }
}
/** The first belt of the printer example, with nothing else on it. */
const oneBelt = () => ({ ...removeNode(PRESETS.printer.build(), 'g3'), nextId: 3 });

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
    if (flange === 'slope') prints(t, what);
  }
});

test('one belt means one kind of teeth, and nothing else runs on them', () => {
  const start = oneBelt();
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
  const model = oneBelt();
  const { layout, result, box } = work(model);
  assert.deepEqual(box.problems, []);
  const belt = beltReport(model, model.nodes[1], layout, result);
  near(belt.front.z * belt.pitch, 40);
  near(belt.length, belt.teeth * 2);
  near(belt.taut, 50, 0.51);
  // Gates: 111 N for 25.4 mm of GT2.
  near(belt.able, (111 * 6) / 25.4);
  assert.deepEqual(beltProblems([belt]), []);
  const hard = { ...model, inputTorque: 1 };
  const [said] = beltProblems([beltReport(hard, hard.nodes[1], layout, solveTrain(hard))]);
  assert.match(said.text, /pulls with 157 N, and a GT2, 2 mm belt 6 mm wide should work with 26 at most/);
  assert.equal(beltProblems([{ ...belt, able: null, pull: 9999 }]).length, 0);
  const names = partsList(model, box, []).map((r) => `${r.names?.[0] ?? r.name} ${r.size}`).join('\n');
  assert.match(names, /pulley, 20 teeth for GT2, 2 mm belt, .* 45° flanges/);
  assert.match(names, /GT2, 2 mm belt, .* 6 mm wide, 70 teeth, 140 mm round/);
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

/* ------------------------------------------------- two belts on one wheel -- */

/** Nothing may be where something else is: wheels, and belts and the wheels they are not on. */
function clear(model, what) {
  const { box } = work(model);
  const over = (a, b) => Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;
  box.gears.forEach((a, i) => box.gears.slice(i + 1).forEach((b) => {
    const touching = Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1e-6;
    assert.ok(!(touching && over(a, b)), `${what}: ${a.id} and ${b.id}`);
  }));
  const bands = bandsOf(model, box);
  for (const { node: n, ends, size } of bands) near(ends[0].z, ends[1].z, 1e-9);
  for (const a of bands) for (const b of bands) if (a !== b && [a.node.parent, a.node.id].some((id) => [b.node.parent, b.node.id].includes(id))) {
    assert.ok(Math.abs(a.ends[0].z - b.ends[0].z) >= (a.size.width + b.size.width) / 2 - 1e-9, `${what}: two belts in one place`);
  }
  return box;
}

test('two belts cannot share teeth, so the wheel between them has two rows and three flanges', () => {
  const model = PRESETS.printer.build();
  const { layout } = work(model);
  const box = clear(model, 'printer');
  assert.deepEqual(model.nodes.map((n) => rowsOf(model, n)), [1, 2, 1]);
  assert.deepEqual(layout.planes, { g1: 0, g2: 0, g3: 1 });
  assert.equal(layout.planeCount, 2);
  const [a, both, b] = box.gears;
  near(both.rows[0], a.rows[0]); near(both.rows[1], b.rows[0]);
  // One flange between the rows, as thick at its edge as the ones outside.
  near(both.rows[1] - both.rows[0], a.width - both.geometry.flange.rim);
  near(both.width, 2 * a.width - both.geometry.flange.rim);
  near(both.z0, a.z0); near(both.z1, b.z1);
  // And the box is as much wider.
  const one = clear(removeNode(model, 'g3'), 'one belt');
  near(box.size.width - one.size.width, both.rows[1] - both.rows[0]);
  // Fifty millimetres from shaft to shaft, round a corner.
  near(Math.hypot(a.x - both.x, a.y - both.y), 50); near(Math.hypot(b.x - both.x, b.y - both.y), 50);
  near(a.x, both.x); near(b.y, both.y);
  // One part to make, and it says what it is.
  assert.equal(assemblyOf(model, layout, box).filter((p) => p.kind === 'gear').length, 3);
  const list = partsList(model, box, []);
  assert.match(list.find((p) => /Double/.test(p.name)).size, /^pulley, 20 teeth for GT2, 2 mm belt, 2 rows side by side, 26\.6 mm wide, 45° flanges/);
  assert.equal(list.filter((p) => p.kind === 'belt').reduce((n, p) => n + p.count, 0), 2);
});

test('a wheel with more rows is one closed solid, with every belt and flange, and still prints without support', () => {
  for (const belt of Object.keys(BELTS)) for (const flange of Object.keys(FLANGES)) for (const more of [1, 2]) {
    let model = { ...createTrain(), nodes: [node(belt, { flange, name: 'A' })], nextId: 2 };
    for (let i = 0; i <= more; i += 1) model = addGear(model, 'g1', 'belt', { angle: i * 120, distance: 200 }).model;
    const box = clear(model, `${belt} ${flange}`);
    const gear = box.gears[0];
    assert.equal(gear.rows.length, more + 1);
    const { layout } = work(model);
    const t = assemblyOf(model, layout, box).find((p) => p.nodeId === 'g1').build();
    const what = `${belt} ${flange} ${more + 1}`;
    closed(t, what);
    if (flange === 'slope') prints(t, what);
    const single = assemblyOf(model, layout, box).find((p) => p.nodeId === 'g2').build();
    assert.ok(volumeOf(t) > volumeOf(single) * more, what);
    // As wide as the flanges at every flange, one more of those than there are rows.
    const wide = new Set();
    for (let i = 0; i < t.length; i += 3) if (Math.hypot(t[i], t[i + 1]) > gear.geometry.ra + 0.5) wide.add(t[i + 2].toFixed(3));
    assert.equal(wide.size, flange === 'none' ? 0 : 2 * (more + 2), what);
  }
});

test('rows come and go with the belts, and a gear on the same shaft keeps off all of them', () => {
  let model = PRESETS.printer.build();
  model = addGear(model, 'g2', 'shaft', { z: 30, name: 'Beside', chain: null }).model;
  const beside = model.nodes.at(-1).id;
  assert.equal(layoutTrain(model).planes[beside], 2);
  clear(model, 'beside');
  const below = updateNode(model, beside, { side: 'below' });
  const { planes } = layoutTrain(below);
  assert.ok(planes[beside] < planes.g2);
  clear(below, 'below');
  const single = removeNode(model, 'g3');
  assert.equal(rowsOf(single, nodeById(single, 'g2')), 1);
  assert.equal(layoutTrain(single).planes[beside], 1);
  // The other way to do it: two pulleys, a belt on each.
  const two = setParent(model, 'g3', beside, 'belt');
  assert.deepEqual(two.nodes.map((n) => rowsOf(two, n)), [1, 1, 1, 1]);
  clear(two, 'two pulleys');
});

test('wheels that lie over each other push the two rows apart, and nothing touches', () => {
  // Both belts the same way, so the far wheels are over each other.
  const model = updateNode(PRESETS.printer.build(), 'g3', { angle: 90 });
  const box = clear(model, 'folded back');
  const [a, both, b] = box.gears;
  near(b.z0 - a.z1, box.gap);
  near(both.rows[1], b.rows[0]);
  closed(assemblyOf(model, work(model).layout, box).find((p) => p.nodeId === 'g2').build(), 'a thicker flange');
  // A belt with teeth like the gears has no flanges, and still needs a row of its own.
  let plain = createTrain();
  plain = { ...plain, nodes: plain.nodes.slice(0, 1), nextId: 2 };
  plain = addGear(plain, 'g1', 'belt', { angle: 0 }).model;
  plain = addGear(plain, 'g1', 'belt', { angle: 180 }).model;
  const wide = clear(plain, 'plain').gears[0];
  near(wide.width, 2 * widthOf(plain, plain.nodes[0]));
});

test('each belt pulls on the shaft where it runs', () => {
  const model = PRESETS.printer.build();
  const { box, result } = work(model);
  const on = shaftLoads(model, box, result).g2;
  assert.deepEqual(on.map((l) => l.z).sort((p, q) => p - q), box.gears[1].rows);
  assert.ok(Math.abs(on[0].fx) + Math.abs(on[1].fx) > 0);
});

test('a tensioner goes when the belt it leans on turns out not to be one', () => {
  // Only a damaged file has a gear meshing with a pulley. The pulley it hangs on then goes beside the first.
  const { model, id } = addTensioner(PRESETS.printer.build(), 'g1', { g1: 10 });
  const raw = JSON.parse(JSON.stringify(model));
  raw.nodes.find((n) => n.id === 'g3').link = 'mesh';
  const read = migrateTrain(raw);
  assert.equal(nodeById(read, 'g2').link, 'shaft');
  assert.equal(nodeById(read, id), null);
  clear(read, 'read back');
});

test('two chains on one sprocket is said to be wrong', () => {
  let model = { ...createTrain(), nodes: [{ id: 'g1', kind: 'gear', z: 20, link: null, parent: null, chain: '08B', name: 'Middle' }], nextId: 2 };
  model = addGear(model, 'g1', 'chain', { angle: 0 }).model;
  const said = (m) => trainProblems(m, solveTrain(m)).filter((p) => /Two chains/.test(p.text));
  assert.equal(said(model).length, 0);
  assert.match(said(addGear(model, 'g1', 'chain', { angle: 180 }).model)[0].text, /Two chains run on Middle/);
});
