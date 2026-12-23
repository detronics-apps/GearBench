import test from 'node:test';
import assert from 'node:assert/strict';
import { huntingOf, toothHits, nearestHunting, partnersOf, followMark } from '../js/hunting.js';
import { PRESETS, solveTrain, setDrive, setSoleDrive, updateNode } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { trainPhases } from '../js/phase.js';
import { migrate, defaults } from '../js/state.js';

const hit = (z1, z2, turns) => toothHits(z1, z2, turns).filter(Boolean).length;

test('10:40 hits the same four teeth for ever; 11:41 gets round all of them', () => {
  assert.deepEqual(toothHits(10, 40, 100).flatMap((n, i) => (n ? [i] : [])), [0, 10, 20, 30]);
  assert.equal(hit(11, 41, 41), 41);
  assert.equal(huntingOf(10, 40).partners, 4);
  assert.equal(huntingOf(11, 41).partners, 41);
  assert.ok(huntingOf(11, 41).hunting && !huntingOf(10, 40).hunting);
});

test('the formula agrees with counting, for every pair', () => {
  for (let a = 6; a < 40; a += 1) {
    for (let b = 6; b < 80; b += 1) {
      const { partners, turns } = huntingOf(a, b);
      assert.equal(hit(a, b, turns), partners, `${a}:${b}`);
      assert.equal(hit(a, b, turns * 3), partners, `${a}:${b} later`);
    }
  }
});

test('the suggested wheel really is a hunting one, and close by', () => {
  for (let a = 7; a < 60; a += 1) {
    const z = nearestHunting(a, 54);
    assert.ok(huntingOf(a, z).hunting && Math.abs(z - 54) <= 3, `${a}:${z}`);
  }
  assert.equal(nearestHunting(18, 54), 55);
});

/* ------------------------------------------------------ a marked tooth -- */

const TAU = Math.PI * 2;
const pair = (z1, z2, { link = 'mesh', angle = 0, rpm = 10, drive = 'g1' } = {}) => {
  const model = PRESETS.simple.build();
  model.nodes[0] = { ...model.nodes[0], z: z1 };
  model.nodes[1] = { ...model.nodes[1], z: z2, link, angle };
  return setDrive(setSoleDrive(model, drive), drive, rpm);
};
const bench = (model) => {
  const layout = layoutTrain(model);
  const { speeds } = solveTrain(model);
  return { layout, speeds, at: (t) => trainPhases(model, layout, speeds, t), follow: (t, id, was) => followMark(model, layout, trainPhases(model, layout, speeds, t), speeds, id, was) };
};
const met = (wear, id) => wear.hits[id].filter(Boolean).length;

test('a marked tooth hits every tooth of a hunting pair once, and the same few of any other', () => {
  for (const [z1, z2] of [[11, 41], [10, 40], [18, 54], [12, 30]]) {
    const { speeds, follow } = bench(pair(z1, z2));
    const turn = 60 / Math.abs(speeds.g1);
    let wear = follow(0, 'g1', null);
    assert.equal(met(wear, 'g2'), 1, 'it is touching one as you mark it');
    // Stopped just short of touching the first one again.
    for (let t = 0; t < z2 * turn - 0.01; t += 0.37) wear = follow(t, 'g1', wear);
    const { partners } = huntingOf(z1, z2);
    assert.equal(met(wear, 'g2'), partners, `${z1}:${z2}`);
    assert.ok(wear.hits.g2.every((n) => n === 0 || n === z2 / partners), 'and all of them equally often');
  }
});

test('the tooth it marks is the one it really pushes, whichever way it turns and whoever drives', () => {
  for (const link of ['mesh', 'internal']) for (const angle of [0, 37, 200]) for (const rpm of [10, -10]) for (const drive of ['g1', 'g2']) for (const id of ['g1', 'g2']) {
    const model = pair(13, 48, { link, angle, rpm, drive });
    const { layout, speeds, at, follow } = bench(model);
    const other = id === 'g1' ? 'g2' : 'g1';
    const radius = { g1: 13, g2: 48 };                       // module 2, so half the teeth times two
    const z = { g1: 13, g2: 48 };
    const tooth = (gear, k, t) => {
      const a = at(t).angles[gear] + (k * TAU) / z[gear];
      return { x: layout.positions[gear].x + radius[gear] * Math.cos(a), y: layout.positions[gear].y + radius[gear] * Math.sin(a) };
    };
    const centre = layout.positions[other];
    let wear = follow(0, id, null);
    let seen = 0;
    for (let t = 0; t < 80 && seen < 6; t += 0.01) {
      const before = wear.hits[other].slice();
      wear = follow(t, id, wear);
      const k = wear.hits[other].findIndex((n, i) => n > before[i]);
      if (k < 0) continue;
      seen += 1;
      const here = tooth(id, 0, t);
      const there = tooth(other, k, t);
      const later = tooth(id, 0, t + 0.001);
      const gap = Math.hypot(there.x - here.x, there.y - here.y);
      const ahead = (there.x - here.x) * (later.x - here.x) + (there.y - here.y) * (later.y - here.y) > 0;
      const where = `${link} ${angle} ${rpm} drive ${drive} marked ${id}`;
      assert.ok(gap < 4, `${where}: ${gap} mm away`);        // half a pitch is 3.14 mm
      assert.equal(ahead, drive === id, where);
      assert.ok(Math.hypot(here.x - centre.x, here.y - centre.y) - radius[other] < 0.2, where);
    }
    assert.ok(seen >= 2, `${link} ${angle} ${rpm} ${drive} ${id}: ${seen}`);
  }
});

test('no hit is lost on a slow computer, in a jump ahead, or when the speed changes', () => {
  const run = (step, until = 100) => { const b = bench(pair(11, 41)); let wear = b.follow(0, 'g1', null); for (let t = step; t <= until + 1e-9; t += step) wear = b.follow(t, 'g1', wear); return wear.hits.g2; };
  assert.deepEqual(run(100), run(0.1));
  assert.deepEqual(run(20), run(0.25));
  // Nothing moves, nothing is hit. The same moment twice is not two hits.
  const { follow } = bench(pair(11, 41));
  const once = structuredClone(follow(7, 'g1', follow(0, 'g1', null)).hits);
  let wear = follow(7, 'g1', follow(0, 'g1', null));
  for (let i = 0; i < 5; i += 1) wear = follow(7, 'g1', wear);
  assert.deepEqual(wear.hits, once);
  const total = (w) => w.hits.g2.reduce((a, b) => a + b, 0);
  const before = total(wear);
  const fast = bench(pair(11, 41, { rpm: 900 }));
  wear = fast.follow(7, 'g1', wear);
  assert.equal(total(wear), before, 'a new speed is not a thousand turns');
  assert.equal(total(fast.follow(7 + 60 / 900, 'g1', wear)), before + 1);
  // Other teeth, other marks. A held train has none at all.
  assert.equal(total(bench(pair(11, 40)).follow(9, 'g1', wear)) <= 1, true);
  assert.equal(total(bench(pair(11, 41, { rpm: 0 })).follow(9, 'g1', null)), 0);
});

test('it marks every gear it runs in, and only gears that mesh can be marked', () => {
  const three = PRESETS.threeOut.build();
  assert.deepEqual(partnersOf(three, 'g1').map((p) => p.id), ['g2', 'g3', 'g4']);
  const { follow } = bench(three);
  let wear = follow(0, 'g1', null);
  for (let t = 0; t < 60; t += 0.5) wear = follow(t, 'g1', wear);
  // 18 into 54: the same three teeth on each.
  assert.deepEqual(['g2', 'g3', 'g4'].map((id) => met(wear, id)), [3, 3, 3]);
  assert.deepEqual(partnersOf(PRESETS.compound.build(), 'g3').map((p) => p.id), ['g4']);
  assert.deepEqual([partnersOf(PRESETS.printer.build(), 'g1'), partnersOf(PRESETS.bicycle.build(), 'g1'), partnersOf(three, 'nope'), partnersOf(three, null)], [[], [], [], []]);
  assert.ok(partnersOf(PRESETS.ring.build(), 'g1')[0].ring === 'g2' && partnersOf(PRESETS.ring.build(), 'g2')[0].ring === 'g2');
});

test('the mark is kept with the view, and only on a gear that can have one', () => {
  const keep = (mark, train = PRESETS.hunting.build()) => migrate({ ...defaults(), train, view: { ...defaults().view, mark } }).view.mark;
  assert.equal(keep('g1'), 'g1');
  for (const bad of ['g9', '__proto__', 7, {}, null, undefined]) assert.equal(keep(bad), null);
  assert.equal(keep('g1', PRESETS.printer.build()), null);
  for (const preset of Object.values(PRESETS)) if (preset.mark) assert.ok(partnersOf(preset.build(), preset.mark).length);
});

test('a new speed or a wheel that is swung round does not make it meet a tooth twice too early', () => {
  for (const z2 of [40, 41]) for (const id of ['g1', 'g2']) {
    let model = pair(11, z2);
    const other = id === 'g1' ? 'g2' : 'g1';
    let wear = null;
    let t = 0;
    let turned = 0;
    // What the page does: at a new speed the clock is stretched so the gears stay where they are.
    const speed = (rpm) => { const was = solveTrain(model).speeds.g1; model = setDrive(model, 'g1', rpm); t *= was / rpm; };
    const change = { 700: () => speed(60), 1500: () => { model = updateNode(model, 'g2', { angle: 75 }); }, 1900: () => speed(7), 2600: () => speed(90), 4000: () => { model = updateNode(model, 'g2', { angle: -100 }); } };
    for (let i = 0; i < 9000; i += 1) {
      change[i]?.();
      const b = bench(model);
      wear = b.follow(t, id, wear);
      turned = Math.max(...wear.hits[other]);
      assert.ok(turned - Math.min(...wear.hits[other]) <= 1, `11:${z2}, marked ${id}: ${wear.hits[other].join(' ')}`);
      t += 1 / 60;
    }
    assert.ok(turned >= 1 && Math.min(...wear.hits[other]) >= 1, 'and it did get round them all');
  }
});
