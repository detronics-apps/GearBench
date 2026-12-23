import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, createTrain, migrateTrain, setGroup } from '../js/train.js';
import { workOut } from '../js/bench.js';
import { fitTrain } from '../js/gearbox.js';
import { SCREWS, screwOf, rimOf, suggestScrew } from '../js/mount.js';
import { housingSolids, volumeOf } from '../js/solid.js';
import { rackPart, assemblyOf } from '../js/assembly.js';
import { addRack, updateRack, rackOutline, intoRack, strokeOf } from '../js/rack.js';
import { partsList } from '../js/parts.js';
import { trainEntities } from '../js/dxf.js';
import { buildSteps } from '../js/report.js';

const boxed = (model, box) => ({ ...model, box: { ...model.box, ...box } });
const boxOf = (model) => workOut(model).box;
const standing = { mode: 'wrap', base: 10 };

/** Every edge of a closed solid is used once each way. */
function openEdges(t) {
  const at = (i) => [t[i], t[i + 1], t[i + 2]].map((v) => Math.round(v * 1e4)).join();
  const edges = new Map();
  for (let i = 0; i < t.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) {
    const [p, q] = [at(i + a), at(i + b)];
    if (p !== q) edges.set(`${p}|${q}`, (edges.get(`${p}|${q}`) ?? 0) + 1);
  }
  return [...edges].filter(([k, n]) => edges.get(k.split('|').reverse().join('|')) !== n).length;
}
const inside = (p, loop) => loop.reduce((odd, a, i) => {
  const b = loop[(i + 1) % loop.length];
  return (a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y) ? !odd : odd;
}, false);
const away = (p, loop) => Math.min(...loop.map((a, i) => {
  const b = loop[(i + 1) % loop.length];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)));
  return Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
}));

test('a box has no screws or feet until somebody asks', () => {
  const box = boxOf(createTrain());
  assert.equal(box.mount, null);
  assert.deepEqual([box.drills, box.bolts], [[], []]);
  assert.equal(box.side.lid, box.side.outer);
});

test('there is enough of the wall left round every screw, on the inside and on the outside', () => {
  for (const key of ['simple', 'compound', 'ring', 'threeOut', 'bicycle', 'rack']) for (const shape of [{ mode: 'rect' }, { mode: 'wrap', base: null }, standing]) for (const wall of [3, 6, 14]) {
    const box = boxOf(boxed(PRESETS[key].build(), { ...shape, wall, screws: { d: 4, count: 0 } }));
    const { screws, lid } = box.mount;
    const what = `${key} ${shape.mode} ${shape.base} wall ${wall}`;
    assert.ok(screws.spots.length >= 3, what);
    const need = screws.hole / 2 + rimOf(screws) - 0.06;
    for (const spot of screws.spots) {
      assert.ok(inside(spot, lid) && !inside(spot, box.side.inner[0]), `${what}: a screw is not in the wall`);
      assert.ok(away(spot, lid) > need, `${what}: ${away(spot, lid)} mm to the outside`);
      assert.ok(away(spot, box.side.inner[0]) > need, `${what}: ${away(spot, box.side.inner[0])} mm to the inside`);
      for (const { place } of box.racks) assert.ok(intoRack(place, { ...spot, r: screws.hole / 2 }) <= 0, `${what}: a rack runs into a screw`);
    }
    // A thick wall needs nothing added to it.
    if (wall === 14) assert.ok(screws.inWall && !screws.ears.length);
    if (shape.base) assert.ok(Math.min(...lid.map((p) => p.y)) > box.outer.y0 - 1e-6, `${what}: something sticks out underneath`);
  }
});

test('a box with screws and feet is closed everywhere, with a rack through it too', () => {
  for (const key of ['simple', 'ring', 'rack', 'printer']) for (const [shape, wall] of [[{ mode: 'rect' }, 6], [standing, 3], [standing, 12]]) {
    const plain = boxed(PRESETS[key].build(), { ...shape, wall });
    const model = boxed(plain, { screws: { d: 3, count: 0 }, feet: { d: 5, count: 2 } });
    const [before, after] = [housingSolids(boxOf(plain)), housingSolids(boxOf(model))];
    assert.equal(openEdges(after.tray), 0, `${key} ${shape.mode} ${wall}: the box is open`);
    assert.equal(openEdges(after.lid), 0, `${key} ${shape.mode} ${wall}: the lid is open`);
    assert.ok(volumeOf(after.tray) > volumeOf(before.tray), 'feet are something extra');
  }
});

test('the lid comes off when the box is bolted down', () => {
  const { side, mount, size, outer } = boxOf(boxed(createTrain(), { mode: 'rect', feet: { d: 5, count: 3 } }));
  const wide = (loop) => Math.max(...loop.map((p) => p.x)) - Math.min(...loop.map((p) => p.x));
  assert.ok(wide(side.outer[0]) > wide(side.lid[0]));
  assert.ok(Math.abs(size.length - wide(side.outer[0])) < 1e-9);
  assert.equal(mount.feet.holes.length, 6);
  // Room for the washer: next to the wall, at the edge and at both ends.
  for (const { x, z } of mount.feet.holes) {
    assert.ok(Math.min(Math.abs(x - mount.feet.x0), Math.abs(x - mount.feet.x1)) >= mount.feet.washer / 2);
    assert.ok(Math.min(Math.abs(x - outer.x0), Math.abs(x - outer.x1)) >= mount.feet.washer / 2);
    assert.ok(z - mount.feet.z0 >= mount.feet.washer / 2 && mount.feet.z1 - z >= mount.feet.washer / 2);
  }
});

test('feet need a flat bottom', () => {
  assert.equal(boxOf(boxed(createTrain(), { mode: 'wrap', base: null, feet: { d: 5, count: 2 } })).mount.feet, null);
  assert.ok(boxOf(boxed(createTrain(), { ...standing, feet: { d: 5, count: 2 } })).mount.feet);
  assert.equal(boxOf(boxed(createTrain(), { mode: 'none', feet: { d: 5, count: 2 }, screws: { d: 3, count: 0 } })).mount, null);
});

test('a rack through a foot, and feet too big for the box, get a word and not a broken box', () => {
  const low = racked(createTrain(), { angle: 270, travel: 100 }, 'g2');
  const box = { mode: 'rect', clearance: 3, wall: 1, feet: { d: 8, count: 2 } };
  const cut = workOut(boxed(low, box));
  assert.match(cut.problems.map((p) => p.text).join(' '), /where a foot is/);
  assert.equal(openEdges(housingSolids(cut.box).tray), 0);
  const thin = boxed({ ...createTrain(), defaults: { ...createTrain().defaults, width: 4 } }, { mode: 'rect', clearance: 0.5, wall: 1, feet: { d: 10, count: 1 } });
  const { box: flat, problems } = workOut(thin);
  assert.equal(flat.mount.feet, null);
  assert.match(problems.map((p) => p.text).join(' '), /not deep enough for feet/);
});

test('you get as many screws as you ask for, and a word about it when that is few', () => {
  for (const count of [6, 9, 14]) assert.equal(boxOf(boxed(createTrain(), { mode: 'rect', screws: { d: 3, count } })).mount.screws.spots.length, count);
  const said = (box) => workOut(boxed(PRESETS.compound.build(), box)).problems.map((p) => p.text).join(' ');
  assert.match(said({ mode: 'rect', screws: { d: 3, count: 4 } }), /bow up/);
  assert.doesNotMatch(said({ mode: 'rect', screws: { d: 3, count: 0 } }), /bow up/);
});

test('a screw is one you can buy, and stops before the far side', () => {
  for (const { d } of SCREWS) {
    const box = boxOf(boxed(createTrain(), { mode: 'rect', screws: { d, count: 0 } }));
    const { screws } = box.mount;
    assert.ok(screws.depth < box.outer.z1 - box.outer.z0 - box.wall, `M${d}`);
    assert.ok(screws.length === null || screws.length <= box.wall + screws.depth);
    assert.ok(screws.tap < d && d < screws.hole && screws.hole < screws.head && screws.head < screws.washer);
  }
  assert.equal(screwOf(3.3).d, 3);
  assert.equal(suggestScrew({ length: 60, height: 40 }), 3);
  assert.equal(suggestScrew({ length: 400, height: 100 }), 8);
});

test('a box with feet still fits in the space it is given', () => {
  const model = fitTrain({ ...boxed(createTrain(), { mode: 'rect', feet: { d: 5, count: 2 }, screws: { d: 4, count: 0 } }), fit: { length: 120, height: 0, width: 0 } });
  assert.ok(Math.abs(boxOf(model).size.length - 120) < 0.1, `${boxOf(model).size.length}`);
  assert.equal(model.box.feet.d, 5);
});

test('screws, bolts and holes are on the parts list, in the drawing and in the steps', () => {
  const work = workOut(boxed(createTrain(), { mode: 'rect', screws: { d: 4, count: 8 }, feet: { d: 6, count: 2 } }));
  const { model, layout, box } = work;
  const rows = partsList(model, box);
  assert.equal(rows.find((r) => /lid/i.test(r.name) && r.kind === 'bolt').count, 8);
  assert.equal(rows.find((r) => /feet/i.test(r.name)).count, 4);
  assert.equal(box.drills.length, 8);
  const count = (drills) => trainEntities(model, layout, { drills }).length;
  assert.equal(count(box.drills) - count([]), 8);
  assert.match(buildSteps(work).join(' '), /8 screws, M4/);
  assert.match(buildSteps(work).join(' '), /4 M6 bolts/);
  assert.match(buildSteps(workOut(createTrain())).join(' '), /no screws/);
  assert.equal(assemblyOf(model, layout, box).filter((p) => p.ofBox).length, 1);
});

test('a file can only ask for screws there are', () => {
  const read = (box) => migrateTrain({ ...createTrain(), box: { mode: 'rect', ...box } }).box;
  assert.deepEqual(read({ screws: { d: 3.2, count: 1e9 }, feet: { d: 'x', count: -4 } }), { ...read({}), screws: { d: 3, count: 40 }, feet: { d: 4, count: 1 } });
  assert.equal('screws' in read({ screws: 'yes' }), false);
  const model = boxed(createTrain(), { screws: { d: 5, count: 0 }, feet: { d: 6, count: 3 } });
  assert.deepEqual(migrateTrain(JSON.parse(JSON.stringify(model))).box, model.box);
});

/* ------------------------------------------------------- holes and ends of a rack -- */

const racked = (model, values, parent = 'g1') => { const { model: next, id } = addRack(model, parent); return updateRack(next, id, values); };
const placeOf = (model) => boxOf(model).racks[0].place;

test('a rack with solid ends is stopped just past its travel, whatever its gear', () => {
  for (const [z, module] of [[12, 2], [20, 1], [90, 1]]) for (const cut of [{}, { helix: 'helical', betaDeg: 20 }]) {
    let model = setGroup({ ...createTrain(), nodes: createTrain().nodes.map((n) => (n.id === 'g1' ? { ...n, z } : n)) }, 'g1', { m: module, ...cut });
    model = racked(model, { travel: 60, solid: true });
    const place = placeOf(model);
    const { ra } = place.geometry;
    // Where the tips of the gear reach, at the height of the top of the block, and how far the block is from that.
    const dip = Math.sqrt(ra ** 2 - (place.ref - place.ha) ** 2);
    const free = place.length / 2 - place.block - place.travel / 2 - dip;
    assert.ok(free >= place.pitch / 2 - 1e-6 && free < place.pitch * 3, `z${z}: ${free}`);
    assert.ok(Math.abs(place.travel - 60) < 1e-9);
    // Asking for the teeth it has gives the same rack again.
    const same = placeOf(updateRack(model, model.racks[0].id, { teeth: place.teeth }));
    assert.equal(same.teeth, place.teeth);
    assert.ok(Math.max(...rackOutline(place).filter((p) => p.x > place.length / 2 - 1e-6).map((p) => p.y)) === place.ha);
  }
});

test('holes in a rack go through its back, with room round them, and it stays closed', () => {
  for (const at of ['all', 'start', 'end']) for (const solid of [true, undefined]) for (const [d, count] of [[3, 4], [8, 2], [5, 1]]) for (const cut of [{}, { helix: 'helical', betaDeg: 25 }, { helix: 'double', betaDeg: 25 }]) {
    const model = racked(setGroup(createTrain(), 'g1', cut), { travel: 80, solid, holes: { d, count, at } });
    const { place, width } = boxOf(model).racks[0];
    const outline = rackOutline(place);
    assert.equal(place.holes.spots.length, count);
    for (const spot of place.holes.spots) assert.ok(inside(spot, outline) && away(spot, outline) > spot.r + 1, `M${d} ${at}: ${away(spot, outline)}`);
    assert.equal(openEdges(rackPart(place, { width }).build()), 0, `M${d} ${at} ${JSON.stringify(cut)}`);
  }
});

test('a rack says what does not fit', () => {
  const said = (values, cut = {}) => workOut(racked(setGroup(createTrain(), 'g1', cut), values)).problems.map((p) => p.text).join(' ');
  assert.match(said({ travel: 10, holes: { d: 8, count: 30, at: 'all' } }), /holes? fits? in Rack 1, not 30/);
  assert.match(said({ solid: true }, { helix: 'double', betaDeg: 25 }), /slant both ways/);
  assert.doesNotMatch(said({ solid: true }), /slant both ways/);
});

test('a rack with solid ends goes in before its gear, and keeps its settings in a file', () => {
  const model = racked(createTrain(), { solid: true, holes: { d: 4, count: 3, at: 'end' } });
  const steps = buildSteps(workOut(model));
  assert.ok(steps.findIndex((s) => /has solid ends/.test(s)) < steps.findIndex((s) => /Lower the shaft/.test(s)));
  const back = migrateTrain(JSON.parse(JSON.stringify(model)));
  assert.deepEqual(back.racks, model.racks);
  assert.deepEqual(migrateTrain({ ...model, racks: [{ ...model.racks[0], solid: 'yes', holes: { d: 99, count: -1, at: 'toString' } }] }).racks[0].holes, { d: 10, count: 1, at: 'all' });
  assert.ok(strokeOf(back, workOut(back).result.speeds).full > 0);
});
