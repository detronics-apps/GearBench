import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, solveTrain, updateNode, migrateTrain, removeNode, setChain, setBelt, outputOf, geometryOf, scaleTrain, nodeById, updateShaft, setGroup } from '../js/train.js';
import { layoutTrain, moveOf, setLock } from '../js/layout.js';
import { beltDrive, chainDrive } from './drives.js';
import { gearboxOf, bearingFor } from '../js/gearbox.js';
import { shaftLoads, shaftDuty, bushProblems } from '../js/loads.js';
import { upkeepOf } from '../js/upkeep.js';
import { closed } from './closed.js';
import { trainPhases } from '../js/phase.js';
import { partsList } from '../js/parts.js';
import { assemblyOf } from '../js/assembly.js';
import { chainReport } from '../js/chain.js';
import { pathRound, pointsOn, addTensioner, loopFor, slideTo, tightRun, tensionerProblems } from '../js/loop.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const put = (model, id = 'g2') => addTensioner(model, id, solveTrain(model).speeds);
const loops = (model) => Object.values(layoutTrain(model).loops);
/** The length of a line of points: a second opinion on every sum in js/loop.js. */
const walk = (points) => points.reduce((sum, p, i) => sum + Math.hypot(p.x - points[(i + 1) % points.length].x, p.y - points[(i + 1) % points.length].y), 0);

test('round two equal wheels it is two straight runs and one whole circle', () => {
  const path = pathRound([{ x: 0, y: 0, r: 20, s: 1 }, { x: 100, y: 0, r: 20, s: 1 }]);
  near(path.length, 200 + 2 * Math.PI * 20);
  near(walk(pointsOn(path)), path.length, 0.1);
  // The first run is underneath, so it goes round anticlockwise.
  assert.ok(path.runs[0].from.y < 0 && path.runs[0].to.x > path.runs[0].from.x);
});

test('a tensioner leaves the belt or chain exactly tight, at a length you can buy', () => {
  const own = { ...PRESETS, chain: { build: chainDrive }, belt: { build: beltDrive }, module: { build: () => setBelt(beltDrive(), 'g1', { belt: null }) } };
  for (const name of ['chain', 'belt', 'module', 'bicycle']) for (const inside of [false, true]) for (const run of [1, -1]) for (const along of [0.2, 0.5, 0.8]) for (const push of [undefined, 10, 30, 60]) {
    const { model: made, id } = put(own[name].build(), own[name].build().nodes.at(-1).id);
    const model = updateNode(made, id, { inside, run, along, push });
    const [loop] = loops(model);
    const spot = loop.tensioners[id];
    const what = `${name} ${inside} ${run} ${along} ${push}`;
    assert.ok(spot.bend && spot.teeth > 0, `${what} touches`);
    assert.equal(loop.count % (['belt', 'module'].includes(name) ? 1 : 2), 0, what);
    near(loop.length + loop.loose, loop.count * loop.pitch, 0.01);
    // In the middle it always has room. Close to a wheel it may not, and then it says so.
    if (name !== 'bicycle' && along === 0.5) assert.equal(loop.loose, 0, what);
    const layout = layoutTrain(model);
    assert.equal(tensionerProblems(model, layout, null).length, loop.loose ? 1 : 0, what);
    assert.deepEqual(layout.collisions, [], what);
    // The wheel really does touch the line it is drawn on, and the drawing is as long as the sum says.
    const away = pointsOn(loop).map((p) => Math.hypot(p.x - spot.x, p.y - spot.y));
    near(Math.min(...away), spot.r, 0.05);
    if (['belt', 'module'].includes(name)) near(walk(pointsOn(loop)), loop.length, 0.3);
  }
});

test('it changes no speed, and goes the other way when it pushes from outside', () => {
  const model = chainDrive();
  const before = solveTrain(model);
  const { model: more, id } = put(model);
  const after = solveTrain(more);
  assert.equal(after.status, before.status);
  assert.equal(after.speeds.g2, before.speeds.g2);
  near(after.speeds[id], (-before.speeds.g1 * 17) / 13);
  near(solveTrain(updateNode(more, id, { inside: true })).speeds[id], (before.speeds.g1 * 17) / 13);
  // It is nobody's output and takes no torque.
  assert.equal(outputOf(after, id).id, 'g2');
  assert.equal(after.bodies.find((b) => b.id === id).torque, 0);
  // The drawing turns it at the speed the sums say.
  const turn = (t) => trainPhases(more, layoutTrain(more), after.speeds, t).angles[id];
  near((turn(1) - turn(0)) / ((after.speeds[id] * 2 * Math.PI) / 60), 1, 1e-6);
});

test('a new one goes on the loose run, and the pulled one is felt far more', () => {
  const model = chainDrive();
  const { model: more, id } = put(model);
  const node = nodeById(more, 'g2');
  const { speeds } = solveTrain(more);
  const tight = tightRun(more, node, speeds);
  assert.equal(nodeById(more, id).run, -tight);
  // Turning the other way pulls the other run.
  assert.equal(tightRun(more, node, { ...speeds, g1: -speeds.g1 }), -tight);
  const felt = (m) => {
    const layout = layoutTrain(m); const result = solveTrain(m); const box = gearboxOf(m, layout, result);
    assert.equal(tensionerProblems(m, layout, result).length, nodeById(m, id).run === tight ? 1 : 0);
    const [load] = shaftLoads(m, box, result)[id];
    // The chain pushes it back out, away from the loop.
    assert.ok(load.fx * load.ux + load.fy * load.uy > 0);
    return Math.hypot(load.fx, load.fy);
  };
  assert.ok(felt(updateNode(more, id, { run: tight })) > 5 * felt(more));
});

test('two on one chain, and more, still leave it tight', () => {
  let model = chainDrive();
  for (let i = 0; i < 4; i += 1) ({ model } = put(model));
  const [loop] = loops(model);
  assert.equal(Object.keys(loop.tensioners).length, 4);
  assert.equal(Object.values(loop.tensioners).filter((t) => t.takesUp).length, 1);
  near(loop.length + loop.loose, loop.count * loop.pitch, 0.01);
  assert.equal(new Set(model.nodes.map((n) => n.name)).size, model.nodes.length);
});

test('it can be held at any point its chain can reach, and comes back to it', () => {
  const { model, id } = put(chainDrive());
  for (const inside of [false, true]) {
    const spot = loops(updateNode(model, id, { inside }))[0].tensioners[id];
    const said = slideTo(spot, spot);
    near(said.along, spot.along, 0.006);
    near(said.push, spot.push, 0.06);
    // However far off it is pulled, it stays on the run.
    const wild = slideTo(spot, { x: 1e6, y: -1e6 });
    assert.ok(wild.along <= 0.95 && wild.push <= spot.most + 0.1 && wild.push >= spot.least - 0.1);
  }
});

test('it lives and dies with the belt or chain it is on', () => {
  const { model, id } = put(chainDrive());
  assert.equal(loopFor(model, 'g1').id, 'g2');
  assert.equal(loopFor(model, id).id, 'g2');
  assert.equal(loopFor(PRESETS.simple.build(), 'g1'), null);
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))), model);
  assert.equal(nodeById(setChain(model, 'g1', '16B'), id).chain, '16B');
  assert.equal(removeNode(model, 'g2').nodes.length, 1);
  assert.equal(removeNode(model, id).nodes.length, 2);
  // Give the two wheels ordinary teeth and there is no chain left to lean on.
  assert.ok(!nodeById(updateNode({ ...model, nodes: model.nodes.map(({ chain, ...n }) => n) }, 'g2', { link: 'shaft' }), id));
});

test('on the back of a toothed belt it is a smooth roller, everywhere', () => {
  const { model, id } = put(beltDrive());
  assert.ok(geometryOf(model, nodeById(model, id)).smooth);
  assert.ok(!geometryOf(updateNode(model, id, { inside: true }), { ...nodeById(model, id), inside: true }).smooth);
  const layout = layoutTrain(model); const box = gearboxOf(model, layout, solveTrain(model));
  const rows = partsList(model, box, {});
  assert.ok(rows.some((r) => r.name === 'Tensioner' && r.size.startsWith('smooth roller')));
  assert.ok(rows.find((r) => r.kind === 'belt').size.includes(`${layout.loops.g2.count} teeth`));
  assert.ok(assemblyOf(model, layout, box).some((p) => p.kind === 'belt'));
  // It stays inside the box, and the wheel it hangs on still comes out of it.
  assert.deepEqual(box.shafts.map((s) => s.exit), ['bottom', 'top', 'none']);
});

test('scaling the train scales the push, and a chain says how long it became', () => {
  const { model, id } = put(beltDrive());
  near(nodeById(scaleTrain(updateNode(model, id, { push: 20 }), 2), id).push, 40);
  const chained = put(chainDrive()).model;
  const layout = layoutTrain(chained);
  const report = chainReport(chained, nodeById(chained, 'g2'), layout, solveTrain(chained));
  assert.equal(report.links, layout.loops.g2.count);
  assert.equal(report.tensioners.length, 1);
});

test('its handle slides it, and locking it holds nothing but itself', () => {
  const { model, id } = put(chainDrive());
  assert.equal(moveOf(model, id).slide, true);
  const locked = setLock(model, id, true);
  assert.equal(moveOf(locked, id).why, 'locked');
  assert.equal(moveOf(locked, 'g2').why, null);
  assert.equal(moveOf(locked, 'g2').pivot, 'g1');
});

test('a tensioner is clamped in a slot, and its wheel turns on a bush', () => {
  const { model, id } = put(chainDrive());
  const run = (m) => { const layout = layoutTrain(m); const result = solveTrain(m); const box = gearboxOf(m, layout, result); return { layout, result, box, shaft: box.shafts.find((s) => s.id === id) }; };
  const { layout, result, box, shaft } = run(model);
  assert.ok(shaft.still && shaft.bearing.kind === 'slot' && shaft.exit === 'none');
  // The slot points the way it pushes, and there is room for the wheel at both ends of it.
  const spot = layout.loops.g2.tensioners[id];
  near(shaft.slot.dx, spot.dir.x); near(shaft.slot.dy, spot.dir.y);
  const wheel = box.gears.find((g) => g.id === id);
  assert.ok(wheel.y0 - (shaft.slot.travel / 2) * Math.abs(shaft.slot.dy) - box.clearance >= box.rooms[0].y0 - 1e-6);
  // A nut outside each wall, a thread as long as the nut, and a bush the hole in the wheel fits round.
  const nuts = shaft.design.parts.filter((p) => p.kind === 'nut');
  assert.deepEqual(nuts.map((p) => p.side), ['top', 'bottom']);
  near(nuts[0].z1, shaft.z0); near(nuts[1].z0, shaft.z1);
  near(shaft.design.z0, nuts[0].z0); near(shaft.design.z1, nuts[1].z1);
  const bush = shaft.design.parts.find((p) => p.kind === 'bush');
  assert.ok(bush.D > bush.d && bush.d === shaft.d);
  const rows = partsList(model, box, {});
  assert.equal(rows.find((r) => r.name === 'Wing nut').count, 2);
  assert.equal(rows.find((r) => r.name === 'Brass bush').count, 1);
  const duty = shaftDuty(shaft, shaftLoads(model, box, result)[id]);
  assert.ok(duty.rub.use > 0 && duty.rub.use < 1 && duty.hours === Infinity);
  // The shaft and its nuts stand still while the wheel turns.
  const solids = assemblyOf(model, layout, box);
  assert.ok(solids.filter((p) => p.shaftId === id).every((p) => p.angleKey === null));
  for (const p of solids) closed(p.build(), p.name);
  // Fixed holes when asked for, and never a slot for a wheel that drives.
  assert.equal(run(updateShaft(model, id, { bearing: 'standard' })).shaft.still, false);
  assert.equal(run(updateShaft(model, 'g2', { bearing: 'slot' })).box.shafts[1].bearing.series, 'standard');
  const kept = updateShaft(model, id, { bearing: 'slot', travel: 31 });
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(kept))), kept);
  assert.equal(run(kept).shaft.slot.travel, 31);
});

test('a shaft can run in bushes instead of balls, and the bench says when it should not', () => {
  const model = updateShaft(PRESETS.simple.build(), 'g1', { bearing: 'bush' });
  const run = (m) => { const layout = layoutTrain(m); const result = solveTrain(m); const box = gearboxOf(m, layout, result); return { box, shaft: box.shafts[0], duty: shaftDuty(box.shafts[0], shaftLoads(m, box, result).g1), solids: assemblyOf(m, layout, box), plan: upkeepOf(m, box, result) }; };
  const { shaft, duty, solids, box, plan } = run(model);
  assert.equal(shaft.bearing.kind, 'bush');
  assert.ok(shaft.bearing.D < bearingFor(shaft.d, 'standard', true).D, 'smaller than balls');
  // p = F / (d·L), v = π·d·n / 60000.
  const load = Math.max(...duty.bearings.map((b) => b.radial));
  near(duty.rub.p, load / (shaft.bearing.d * shaft.bearing.B)); near(duty.rub.v, (Math.PI * shaft.bearing.d * 10) / 60000);
  assert.deepEqual(bushProblems(shaft, duty), []);
  assert.equal(partsList(model, box, {}).find((r) => r.name === 'Brass bush').count, 2);
  assert.ok(plan.rows.some((r) => r.what.startsWith('Feel the bushes')) && plan.bearings.length === 1);
  for (const p of solids) closed(p.build(), p.name);
  // Far too fast, and pushed sideways by slanted teeth.
  assert.match(bushProblems(shaft, run({ ...model, drives: { g1: 30000 } }).duty)[0].text, /rubs at|too hard/);
  const slanted = run(setGroup(model, 'g1', { helix: 'helical', betaDeg: 30 }));
  assert.match(bushProblems(slanted.shaft, slanted.duty).map((p) => p.text).join(), /push it along/);
});
