import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../js/train.js';
import { addStage } from '../js/stages.js';
import { workOut } from '../js/bench.js';
import { reportOf, gearSheets, shaftSheets, buildSteps, mergeExplained, SCOPES } from '../js/report.js';

const everything = (value) => JSON.stringify(value, (key, v) => (['sheet', 'shaft'].includes(key) ? undefined : typeof v === 'number' && !Number.isFinite(v) ? 'NOT A NUMBER' : v));
const planets = (stages = 1) => {
  let model = {
    version: 1, defaults: { m: 2, alphaDeg: 20 }, drives: { 'p1.sun': 10 }, grounds: ['p1.ring'], inputTorque: 5, nextId: 2,
    nodes: [{ id: 'p1', kind: 'planetary', name: 'Stage 1', zSun: 24, zPlanet: 18, zRing: 60, planets: 3, parent: null, link: null, attach: 'none', angle: 0 }],
  };
  for (let i = 1; i < stages; i += 1) model = addStage(model, 'p1').model;
  return model;
};
const designs = { ...Object.fromEntries(Object.entries(PRESETS).map(([id, p]) => [id, () => p.build()])), planetary: () => planets(1), stages: () => planets(3) };

for (const [id, build] of Object.entries(designs)) {
  test(`report: ${id} has a page for every gear and shaft, and no holes in the text`, () => {
    const work = workOut(build());
    const report = reportOf(work);
    const words = everything(report);
    assert.doesNotMatch(words, /NaN|undefined|NOT A NUMBER|Infinity|\[object/);
    for (const c of report.chapters) for (const b of c.blocks) if (b.kind === 'grid') for (const row of b.rows) for (const { key } of b.columns) assert.ok(row[key] !== undefined, `${c.title}: ${key}`);
    const gears = gearSheets(work).flatMap((s) => s.ids);
    for (const gear of work.box.gears) assert.ok(gears.includes(gear.id), gear.id);
    assert.equal(new Set(gears).size, gears.length);
    const shafts = shaftSheets(work).flatMap((s) => s.ids);
    assert.deepEqual([...shafts].sort(), work.box.shafts.map((s) => s.id).sort());
    const ids = report.chapters.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, 'the index needs a different name for every chapter');
    for (const part of ['gearbox', 'build', 'parts', 'upkeep']) assert.ok(ids.includes(part));
    // Nothing on the parts list may get lost between make and buy.
    const list = report.chapters.find((c) => c.id === 'parts').blocks.filter((b) => b.kind === 'grid');
    assert.equal(list.reduce((n, b) => n + b.rows.length, 0), work.parts.length);
  });
}

test('report: three gears that are the same share one page, and it says so', () => {
  const report = reportOf(workOut(PRESETS.threeOut.build()));
  const gear = report.chapters.filter((c) => c.sheet);
  assert.deepEqual(gear.map((c) => [c.title, c.also]), [['Input', 0], ['Output A', 2]]);
  assert.match(gear[1].blocks[0].text, /^Make 3 of these, all the same: Output A, Output B and Output C\.$/);
  const table = gear[1].blocks.find((b) => b.kind === 'grid');
  assert.equal(table.rows.length, 3);
});

test('report: one gear, or a gear and its shaft, leave the rest out', () => {
  assert.deepEqual(Object.keys(SCOPES), ['all', 'pair', 'gear']);
  const work = workOut(PRESETS.compound.build());
  const last = work.model.nodes.at(-1).id;
  const gear = reportOf(work, { scope: 'gear', id: last });
  assert.equal(gear.front, null);
  assert.deepEqual(gear.chapters.map((c) => c.id), [`gear-${last}`]);
  const pair = reportOf(work, { scope: 'pair', id: last });
  assert.equal(pair.chapters.length, 2);
  assert.ok(pair.chapters[1].shaft.gearIds.includes(last));
  // A planetary set has no gear of its own: its first part will do.
  assert.equal(reportOf(workOut(planets()), { scope: 'gear', id: 'p1' }).chapters.length, 1);
});

test('report: the order to build it in is one that can be done', () => {
  const at = (steps, words) => { const i = steps.findIndex((s) => words.test(s)); assert.notEqual(i, -1, String(words)); return i; };
  const set = buildSteps(workOut(planets()));
  assert.ok(at(set, /^Fix Stage 1 ring to the box/) < at(set, /planets drop in/), 'the ring is in before the planets');
  assert.ok(at(set, /^Lower/) < at(set, /^Put the lid on/));
  const belts = buildSteps(workOut(PRESETS.printer.build()));
  const chains = buildSteps(workOut(PRESETS.bicycle.build()));
  assert.ok(at(belts, /belt round its pulleys/) < Math.max(at(belts, /^(Lower|Put the shafts in)/)), 'a belt has no joint');
  assert.ok(at(chains, /joining link/) > at(chains, /^(Lower|Put the shafts in)/), 'a chain has');
  assert.ok(!belts.some((s) => /chain round/.test(s)));
});

test('report: an explanation is printed once, with every different sum under it', () => {
  const merged = mergeExplained([
    { about: 'A', spec: { title: 'Module', plain: 'x', worked: 'm = 2' } }, { about: 'B', spec: { title: 'Module', plain: 'x', worked: 'm = 2' } },
    { about: 'C', spec: { title: 'Module', plain: 'x', worked: 'm = 3' } }, { about: 'C', spec: { title: 'Ratio', plain: 'y' } }, { about: null, spec: null },
  ]);
  assert.deepEqual(merged.map((s) => [s.title, s.worked.map((w) => w.about)]), [['Module', ['A', 'C']], ['Ratio', []]]);
});
