import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, createTrain, migrateTrain, updateShaft } from '../js/train.js';
import { workOut } from '../js/bench.js';
import { boxHalves } from '../js/box-halves.js';
import { housingSolids, volumeOf, onBed } from '../js/solid.js';
import { assemblyOf, reachOf, printList } from '../js/assembly.js';
import { partsList } from '../js/parts.js';
import { reportOf, buildSteps } from '../js/report.js';
import { sheetEntities, dxfDocument } from '../js/dxf.js';
import { fitTrain } from '../js/gearbox.js';
import { SEALS, inLine, lineThrough } from '../js/split.js';
import { SCREWS } from '../js/mount.js';
import { closed } from './closed.js';

const opened = (model, box = {}) => ({ ...model, box: { mode: 'rect', clearance: 10, wall: 6, base: null, split: { d: 5, seal: 0 }, ...box } });
const boxOf = (model) => workOut(model).box;
const turned = (model, angle) => ({ ...model, nodes: model.nodes.map((n) => (n.parent ? { ...n, angle } : n)) });
const says = (model) => workOut(model).problems.map((p) => p.text).join(' ');

test('the split goes through every shaft, whichever way the train lies', () => {
  for (const angle of [0, 30, 90, -45, 180, 137.3]) {
    const { split, shafts } = boxOf(opened(turned(PRESETS.idler.build(), angle)));
    assert.ok(split, `${angle}`);
    for (const s of shafts) assert.ok(Math.abs(split.line.to(s).v) < 1e-6, `${angle}: ${s.name}`);
    assert.ok(split.line.dx > 0 || split.line.dy === 1);
  }
  const { off } = lineThrough([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0.1 }]);
  assert.equal(off.length, 1);
});

test('both halves and the gasket are closed everywhere, in every kind of box', () => {
  for (const key of ['simple', 'idler', 'clock', 'ring']) for (const shape of [{ mode: 'rect' }, { mode: 'wrap' }, { mode: 'wrap', base: 10, feet: { d: 4, count: 2 } }]) for (const seal of [0, 1]) {
    const what = `${key} ${JSON.stringify(shape)} ${seal}`;
    const made = boxHalves(boxOf(opened(PRESETS[key].build(), { ...shape, split: { d: 4, seal } })));
    closed(made.lower, `${what} lower`);
    closed(made.upper, `${what} upper`);
    if (seal) closed(made.gasket, `${what} gasket`); else assert.equal(made.gasket, null);
  }
  // And standing up, or at an angle, where nothing is square to anything.
  for (const angle of [90, 30]) { const made = boxHalves(boxOf(opened(turned(createTrain(), angle), { mode: 'wrap' }))); closed(made.lower, `${angle}`); closed(made.upper, `${angle}`); }
});

test('two halves are the box with a lid, and the flange', () => {
  const model = opened(createTrain());
  const box = boxOf(model);
  const { lower, upper } = boxHalves(box);
  const plain = housingSolids(boxOf(opened(createTrain(), { split: undefined })));
  const lidded = volumeOf(plain.tray) + volumeOf(plain.lid);
  const { split, outer, wall } = box;
  const flange = 2 * (outer.z1 - outer.z0) * split.wide * 2 * split.high + split.pads.reduce((sum, p) => sum + (p.b - p.a) * split.wide * 2 * split.high, 0);
  const holes = split.bolts.length * Math.PI * (split.hole / 2) ** 2 * 2 * split.high + split.pins.length * Math.PI * (split.d / 2) ** 2 * 2 * split.high;
  // What of the flange goes into the wall itself is there already.
  const got = volumeOf(lower) + volumeOf(upper) - lidded;
  assert.ok(Math.abs(got - (flange - holes)) < 0.01 * flange, `${got} and ${flange - holes}, wall ${wall}`);
  assert.ok(Math.abs(volumeOf(lower) - volumeOf(upper)) < 1, 'a plain rectangle has two halves that are the same');
});

test('the seats of the bearings are round with the gasket in', () => {
  for (const { t: seal } of SEALS) {
    const box = boxOf(opened(createTrain(), { split: { d: 5, seal } }));
    const made = boxHalves(box);
    for (const s of box.shafts) {
      const r = s.bearing.D / 2;
      for (const [half, way] of [['lower', -1], ['upper', 1]]) {
        let nearest = Infinity;
        for (let i = 0; i < made[half].length; i += 3) {
          const [x, y] = [made[half][i] - s.x, made[half][i + 1] - s.y];
          nearest = Math.min(nearest, Math.hypot(x, y));
          assert.ok(way * (made[half][i + 1]) >= seal / 2 - 1e-6, `${half} comes past the split`);
        }
        // Nothing sticks into the bearing, and what is there touches it.
        assert.ok(Math.abs(nearest - r) < 0.02 * r, `${half}, ${s.name}, ${seal} mm: ${nearest} for ${r}`);
      }
    }
  }
});

test('there is a bolt beside every shaft, none in the way of one, and no long gaps', () => {
  for (const key of ['simple', 'idler', 'clock', 'hunting']) for (const d of [3, 5, 8]) {
    const { split, shafts, outer, mount } = boxOf(opened(PRESETS[key].build(), { mode: 'wrap', split: { d, seal: 0.5 } }));
    const what = `${key} M${d}`;
    assert.equal(split.pins.length, 2, what);
    const spots = [...split.bolts, ...split.pins];
    spots.forEach((p, i) => spots.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.u - q.u, p.z - q.z) > (split.washer + split.d) / 2, `${what}: two holes run into each other`)));
    for (const p of split.bolts) {
      const out = p.z < outer.z0 || p.z > outer.z1;
      if (out) for (const s of shafts.filter((o) => o.bearing)) assert.ok(Math.abs(split.line.to(s).u - p.u) > s.bearing.D / 2 + split.washer / 2, `${what}: a bolt goes through ${s.name}`);
    }
    for (const s of shafts.filter((o) => o.reach.top)) assert.ok(split.bolts.some((p) => p.z < outer.z0 && Math.abs(split.line.to(s).u - p.u) < s.bearing.D / 2 + 2 * split.washer + 4), `${what}: nothing holds ${s.name}`);
    assert.ok(split.gap <= split.most * 1.4, `${what}: ${split.gap}`);
    assert.ok(split.length >= 2 * split.high + 1.2 * d, `${what}: the nut does not fit on the bolt`);
    assert.equal(mount.screws, null);
  }
});

test('the pins do not let the halves go together the wrong way round', () => {
  const { split } = boxOf(opened(createTrain()));
  const [a, b] = split.pins;
  const middle = { u: (split.line.to(split.from).u + split.line.to(split.to).u) / 2, z: split.bolts.reduce((s, p) => s + p.z, 0) / split.bolts.length };
  assert.ok(Math.hypot(2 * middle.u - a.u - b.u, 2 * middle.z - a.z - b.z) > split.d);
});

test('shafts that are not in line keep the lid, say so, and can be put in line', () => {
  const model = opened(PRESETS.compound.build());
  const { split, mount } = boxOf(model);
  assert.equal(split, null);
  assert.match(says(model), /Counter A \+ Counter B is not in line/);
  const parts = assemblyOf(model, workOut(model).layout, boxOf(model)).filter((p) => p.kind === 'box').map((p) => p.name);
  assert.deepEqual([parts, mount.split.off], [['Box', 'Lid'], true]);
  const straight = inLine(model);
  assert.ok(boxOf(straight).split);
  assert.equal(workOut(straight).problems.filter((p) => p.level === 'error').length, 0);
  assert.deepEqual(straight.nodes.map((n) => n.z), model.nodes.map((n) => n.z));
});

test('it says what else would not work', () => {
  assert.match(says(opened(turned(createTrain(), 90), { mode: 'wrap', base: 10 })), /flange would come out where it stands/);
  assert.equal(says(opened(createTrain(), { mode: 'wrap' })), '');
  const motor = opened(updateShaft(createTrain(), 'g1', { motor: { type: 'nema17', turn: 0 } }));
  assert.match(says(motor), /Only 2 of the 4 screws of the motor/);
  const steps = buildSteps(workOut(motor)).join(' ');
  assert.match(steps, /Lay the motor in its place/);
  assert.doesNotMatch(steps, /\blid\b/);
});

test('it is on the parts list, in the files, in the report and in 3D', () => {
  const work = workOut(PRESETS.idler.build());
  const { model, layout, box } = work;
  const rows = partsList(model, box);
  assert.equal(rows.find((r) => r.name === 'Bolts for the box').count, box.split.bolts.length);
  assert.equal(rows.find((r) => /^Pins between the halves/.test(r.name)).count, 2);
  assert.equal(rows.at(-1).kind === 'oil' ? rows.at(-2).kind : rows.at(-1).kind, 'gasket');
  const parts = assemblyOf(model, layout, box);
  for (const p of parts.filter((q) => q.kind === 'box' || q.ofBox)) {
    const reach = reachOf(box);
    const t = p.build();
    for (let i = 0; i < t.length; i += 3) assert.ok(t[i + 2] >= reach.z0 - 1e-6 && t[i + 2] <= reach.z1 + 1e-6 && Number.isFinite(t[i]), p.name);
  }
  assert.deepEqual(parts.filter((p) => p.kind === 'box').map((p) => p.name), ['Bottom half', 'Top half']);
  const names = printList(parts).map((p) => p.name);
  assert.ok(names.includes('Bottom half') && !names.includes('Gasket'));
  const { sheet } = boxHalves(box);
  assert.equal(sheetEntities(sheet).filter((e) => e.type === 'circle').length, box.split.bolts.length + box.split.pins.length);
  assert.doesNotMatch(dxfDocument(sheetEntities(sheet)), /NaN|undefined/);
  const text = JSON.stringify(reportOf(work));
  assert.match(text, /Where the bolts and pins of the box go/);
  assert.match(text, /lay the gasket on the bottom half/);
  assert.doesNotMatch(text, /\blid\b/);
});

test('a flat box is printed with the split up, and a round one lying on it', () => {
  for (const [shape, up] of [[{ mode: 'rect' }, true], [{ mode: 'wrap' }, false]]) {
    const box = boxOf(opened(createTrain(), shape));
    const t = onBed(boxHalves(box).bed.lower());
    closed(t, shape.mode);
    const top = Math.max(...t.filter((_, i) => i % 3 === 2));
    // The holes for the bolts come out of the split, so that is where the corners of their circles are.
    const at = (z) => t.filter((v, i) => i % 3 === 2 && Math.abs(v - z) < 1e-6).length;
    assert.equal(at(top) > at(0), up, shape.mode);
  }
});

test('a file can only ask for a split there is, and it still fits where it has to', () => {
  const read = (split) => migrateTrain({ ...createTrain(), box: { mode: 'rect', split } }).box.split;
  assert.deepEqual(read({ d: 4.9, seal: 0.45 }), { d: 5, seal: 0.5 });
  assert.deepEqual(read({ d: 'x', seal: -3 }), { d: 5, seal: 0 });
  assert.deepEqual(read({ d: 1e9, seal: 1e9 }), { d: SCREWS.at(-1).d, seal: 1 });
  assert.deepEqual([read('yes'), read(null)], [undefined, undefined]);
  const model = opened(createTrain(), { split: { d: 4, seal: 1 } });
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))).box, model.box);
  const fitted = fitTrain({ ...model, fit: { length: 160, height: 0, width: 0 } });
  assert.ok(Math.abs(boxOf(fitted).size.length - 160) < 0.1, `${boxOf(fitted).size.length}`);
});

test('taking it off again leaves the box as it was', () => {
  const { split, ...box } = opened(createTrain()).box;
  const model = { ...createTrain(), box };
  assert.equal(boxOf(model).split, null);
  assert.equal(boxOf(model).mount, null);
});
