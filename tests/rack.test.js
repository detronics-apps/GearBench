import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, createTrain, addGear, updateNode, removeNode, setGroup, migrateTrain, scaleTrain, canSprocket, canPulley, nodeById, geometryOf, handOf } from '../js/train.js';
import {
  addRack, updateRack, removeRack, canRack, racksOf, rackSpec, rackOutline, strokeOf, shuttle, rackForces, turnsPerStroke, opening, SPARE, RAMP,
} from '../js/rack.js';
import { workOut } from '../js/bench.js';
import { trainPhases } from '../js/phase.js';
import { gearOutline } from '../js/involute.js';
import { assemblyOf, poseOf } from '../js/assembly.js';
import { volumeOf, twistAt } from '../js/solid.js';
import { shaftLoads, shaftStatics } from '../js/loads.js';
import { cutOut } from '../js/wrap.js';
import { trainEntities } from '../js/dxf.js';
import { reportOf } from '../js/report.js';
import { turningGripper, planetaryTrain } from './fixtures.js';

const near = (a, b, off = 1e-6, why = '') => assert.ok(Math.abs(a - b) < off, `${why} ${a} is not ${b}`);
const inside = (p, loop) => loop.reduce((o, a, i) => { const b = loop[(i + 1) % loop.length]; return (a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y) ? !o : o; }, false);
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
/** Edges that are not shared by exactly two triangles that go round the same way: a hole in the skin. */
const holesIn = (t) => {
  const at = (i) => [t[i], t[i + 1], t[i + 2]].map((v) => Math.round(v * 1e5)).join();
  const edges = new Map();
  for (let i = 0; i < t.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) if (at(i + a) !== at(i + b)) edges.set(`${at(i + a)}|${at(i + b)}`, (edges.get(`${at(i + a)}|${at(i + b)}`) ?? 0) + 1);
  return [...edges].filter(([e, n]) => edges.get(e.split('|').reverse().join('|')) !== n).length;
};
const withRack = (model, on, values = {}) => { const made = addRack(model, on); return updateRack(made.model, made.id, { angle: 270, ...values }); };

test('a rack is as long as its travel needs, with spare teeth at both ends', () => {
  const model = withRack(createTrain(), 'g2', { travel: 100 });
  const spec = rackSpec(model, model.racks[0]);
  near(spec.pitch, Math.PI * 2);
  assert.equal(spec.teeth, Math.ceil(100 / spec.pitch) + 2 * SPARE);
  near(spec.perTurn, Math.PI * 108);
  // The other way round: the teeth are chosen, and the travel follows.
  const other = updateRack(model, model.racks[0].id, { teeth: 20 });
  assert.deepEqual([other.racks[0].travel, other.racks[0].teeth], [undefined, 20]);
  near(rackSpec(other, other.racks[0]).travel, 16 * spec.pitch);
  assert.equal(rackSpec(other, other.racks[0]).teeth, 20);
  assert.equal(updateRack(other, 'r3', { travel: 30 }).racks[0].teeth, undefined);
});

test('it goes back and forth: slow at the ends, full speed in between, and never past them', () => {
  const full = 10;
  const one = full * (1 + RAMP);
  const at = (s) => shuttle(s, full).t;
  near(at(0), 0);
  near(at(one / 2), full / 2);
  near(at(one), 0);
  near(at(one * 1.5), -full / 2);
  near(at(one * 2 + 3), at(3));
  near(at(1) - at(0), 1);
  let last = at(-7);
  for (let s = -7; s < 30; s += 0.01) {
    const now = at(s);
    assert.ok(Math.abs(now) <= full / 2 + 1e-9);
    assert.ok(Math.abs(now - last) <= 0.0101, `it jumps at ${s}`);
    last = now;
  }
  assert.equal(shuttle(1, full).way, 1);
  assert.equal(shuttle(one, full).way, -1);
  // Without a rack nothing changes.
  assert.deepEqual(shuttle(1234.5, undefined), { t: 1234.5, way: 1 });
  assert.deepEqual(shuttle(3, Infinity), { t: 3, way: 1 });
});

test('the teeth of a rack and its gear never run into each other, wherever they are', () => {
  const trains = {
    plain: withRack(createTrain(), 'g2'),
    odd: withRack(createTrain(), 'g2', { teeth: 15, angle: 37 }),
    shifted: withRack(updateNode(createTrain(), 'g1', { x: 0.4 }), 'g1', { angle: 180, travel: 90 }),
    helical: withRack(setGroup(createTrain(), 'g1', { helix: 'helical', betaDeg: 25 }), 'g2', { angle: 90 }),
    play: withRack({ ...createTrain(), defaults: { ...createTrain().defaults, backlash: 0.2 } }, 'g1', { angle: 200 }),
    planetary: withRack(addGear(planetaryTrain(), 'p1', 'shaft', { z: 25 }).model, 'g2', { angle: 100 }),
    example: turningGripper(),
  };
  for (const [name, model] of Object.entries(trains)) {
    const { layout, result } = workOut(model);
    const { full } = strokeOf(model, result.speeds);
    for (const rack of model.racks) {
      const place = layout.racks[rack.id];
      const gear = gearOutline(geometryOf(model, nodeById(model, rack.parent)));
      let seen = 0;
      for (let k = 0; k <= 8; k += 1) {
        const phases = trainPhases(model, layout, result.speeds, (k / 8) * full);
        const [c, s] = [Math.cos(phases.angles[rack.parent]), Math.sin(phases.angles[rack.parent])];
        const wheel = gear.map((p) => ({ x: place.centre.x + p.x * c - p.y * s, y: place.centre.y + p.x * s + p.y * c }));
        const bar = rackOutline(place).map((p) => ({ x: place.x + place.along.x * (p.x + phases.racks[rack.id]) - place.dir.x * p.y, y: place.y + place.along.y * (p.x + phases.racks[rack.id]) - place.dir.y * p.y }));
        assert.ok(area(bar) > 0);
        const box = place.corners;
        assert.ok(bar.every((p) => inside(p, box) || box.some((a, i) => { const b = box[(i + 1) % 4]; return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y) < 1e-6; })), `${name}: it leaves its room`);
        // How deep a corner of one is inside the other. A few hundredths is where they touch.
        const toLine = (p, loop) => Math.min(...loop.map((a, i) => { const b = loop[(i + 1) % loop.length]; const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1))); return Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y); }));
        for (const [points, loop] of [[wheel, bar], [bar, wheel]]) for (const p of points) if (inside(p, loop)) assert.ok(toLine(p, loop) < 0.03 * place.geometry.m, `${name} ${rack.id} at ${k}: ${toLine(p, loop)} mm deep`);
        seen += bar.filter((p) => Math.hypot(p.x - place.centre.x, p.y - place.centre.y) < place.geometry.ra).length;
      }
      assert.ok(seen > 0, `${name}: they do not even touch`);
    }
  }
});

test('the motor turns back with it, and the shortest of two racks says when', () => {
  let model = withRack(createTrain(), 'g2', { travel: 100 });
  model = updateRack(addRack(model, 'g2').model, 'r4', { angle: 90, travel: 60 });
  const { result, layout, problems } = workOut(model);
  const stroke = strokeOf(model, result.speeds);
  assert.equal(stroke.limit, 'r4');
  near(stroke.racks[0].moves, 60);
  near(turnsPerStroke(stroke, 10), (60 / (Math.PI * 108)) * 3);
  const back = trainPhases(model, layout, result.speeds, stroke.seconds);
  assert.equal(back.way, -1);
  const [a, b] = [0, stroke.seconds / 2].map((s) => trainPhases(model, layout, result.speeds, s));
  near(Math.abs(b.racks.r4 - a.racks.r4), 30);
  near(Math.abs(b.angles.g1 - a.angles.g1), turnsPerStroke(stroke, 10) * Math.PI);
  const said = problems.find((p) => p.rack);
  assert.equal(said.level, 'info');
  assert.match(said.text, /motor that can go both ways/);
  assert.match(said.text, /moves 60 of its 100 mm/);
  // Nothing drives it, so nothing moves and there is nothing to say.
  const still = { ...model, drives: {} };
  assert.equal(strokeOf(still, workOut(still).result.speeds), null);
});

test('only a gear with ordinary teeth outside can have one, and it goes when the gear goes', () => {
  const model = withRack(PRESETS.compound.build(), 'g4');
  assert.equal(racksOf(model).length, 1);
  assert.equal(removeNode(model, 'g4').racks, undefined);
  assert.equal(removeNode(model, 'g3').racks, undefined);
  assert.equal(removeRack(model, model.racks[0].id).racks, undefined);
  assert.ok(!canSprocket(model, nodeById(model, 'g4')) && !canPulley(model, nodeById(model, 'g4')));
  const belts = PRESETS.printer.build();
  for (const node of belts.nodes) assert.ok(!canRack(belts, node));
  assert.equal(addRack(belts, 'g1').id, null);
  const ring = PRESETS.ring.build();
  assert.ok(ring.nodes.some((n) => n.link === 'internal' && !canRack(ring, n)));
  assert.ok(!canRack(planetaryTrain(), planetaryTrain().nodes[0]));
});

test('a rack from a file is checked, and comes back as it was', () => {
  for (const build of [PRESETS.rack.build, () => withRack(createTrain(), 'g2', { teeth: 9, angle: 33 })]) assert.deepEqual(JSON.parse(JSON.stringify(migrateTrain(build()))), JSON.parse(JSON.stringify(build())));
  const bad = migrateTrain({ ...createTrain(), racks: [null, 5, { id: 'g1', parent: 'g2' }, { id: 'r9', parent: 'nobody' }, { id: 'r"><', parent: 'g1' }, { id: 'r7', parent: 'g1', travel: '1e999', angle: 'x', teeth: -4 }, { id: 'r8', parent: 'g1', teeth: 1e9 }] });
  assert.deepEqual(bad.racks.map((r) => r.id), ['r7', 'r8']);
  assert.ok(bad.nextId > 8);
  for (const rack of bad.racks) assert.ok(rackSpec(bad, rack).teeth <= 600 && rackSpec(bad, rack).travel > 0);
  assert.equal(migrateTrain({ ...createTrain(), racks: 'x' }).racks, undefined);
});

test('the push on a rack and the push on its gear are the same, and the shaft holds it', () => {
  const model = turningGripper();
  const { result, box } = workOut(model);
  const forces = rackForces(model, result);
  // Two racks on one gear share what it has.
  near(forces.r3, forces.r4);
  const wheel = result.bodies.find((b) => b.id === 'g2');
  near(forces.r3 + forces.r4, (2000 * Math.abs(wheel.torque)) / geometryOf(model, nodeById(model, 'g2')).d);
  // What goes in as turning comes out as pushing: force times speed is the same.
  const stroke = strokeOf(model, result.speeds);
  near(stroke.racks.reduce((sum, r) => sum + (forces[r.id] * r.speed) / 1000, 0), model.inputTorque * (10 * 2 * Math.PI) / 60);
  for (const m of [model, withRack(setGroup(createTrain(), 'g1', { helix: 'helical' }), 'g2', { angle: 120 })]) {
    const w = workOut(m);
    const loads = shaftLoads(m, w.box, w.result);
    const on = w.box.shafts.find((s) => s.gearIds.includes('g2'));
    const turn = loads[on.id].reduce((sum, l) => sum + l.turn, 0);
    near(turn, 0, 1e-6, 'nothing is left over that would turn it');
    const { bearings } = shaftStatics(on, loads[on.id]);
    assert.ok(bearings.length && bearings.every((b) => Number.isFinite(b.radial)));
  }
  assert.equal(box.shafts.find((s) => s.gearIds.includes('g2')).exit, 'none', 'the rack is the output, not the shaft');
});

test('turning back costs strength in every tooth, and does not make an idler of any gear', () => {
  const without = workOut(createTrain());
  const model = withRack(createTrain(), 'g2');
  const { strength } = workOut(model);
  near(strength.gears.g1.torque, without.strength.gears.g1.torque * 0.7, 1e-6);
  assert.ok(!strength.gears.g2.idler && strength.gears.g2.both);
  // A single gear with a rack has teeth that are loaded as well.
  const lone = withRack(removeNode(createTrain(), 'g2'), 'g1');
  assert.ok(workOut(lone).strength.gears.g1.load > 0);
});

test('an opening comes out of a wall cleanly', () => {
  const square = (r) => [{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }];
  const ring = [square(10), square(8).reverse()];
  const bar = (x0, x1, y0, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const both = cutOut(ring, bar(-20, 20, -1, 2));
  assert.deepEqual(both.rest.map(area).map(Math.round).sort(), [64, 68]);
  assert.deepEqual(both.taken.map(area), [6, 6]);
  const one = cutOut(ring, bar(-20, 3, -1, 2));
  assert.deepEqual([one.rest.length, one.taken.map(area)], [1, [6]]);
  const pocket = cutOut(ring, bar(9, 20, -1, 2));
  near(pocket.rest.map(area).reduce((a, b) => a + b) + 3, 400 - 256);
  const none = cutOut(ring, bar(-2, 2, -1, 1));
  assert.deepEqual([none.rest.length, none.taken.length], [2, 0]);
  // Twice in a row, on walls that already have the corners of the first.
  const twice = cutOut(cutOut(both.split, bar(-20, 20, 4, 5)).split, bar(-20, 20, -1, 2));
  assert.deepEqual(twice.taken.map(area).map(Math.round), [6, 6]);
});

test('the box is still one closed piece with the openings in it, and the rack fits through', () => {
  const cases = [];
  for (const mode of ['rect', 'wrap', 'base']) for (const angle of [270, 0, 215]) {
    const base = PRESETS.compound.build();
    cases.push(withRack({ ...base, box: { ...base.box, mode: mode === 'rect' ? 'rect' : 'wrap', base: mode === 'base' ? 5 : null } }, 'g4', { angle }));
  }
  cases.push(PRESETS.rack.build(), withRack(setGroup(createTrain(), 'g1', { helix: 'double' }), 'g2'), withRack(setGroup(createTrain(), 'g1', { helix: 'helical' }), 'g2'));
  for (const [k, model] of cases.entries()) {
    const { layout, box } = workOut(model);
    const whole = { ...box, openings: [] };
    const parts = (b) => Object.fromEntries(assemblyOf(model, layout, b).filter((p) => p.kind === 'box' || p.rack).map((p) => [p.name, p.build()]));
    const made = parts(box);
    for (const [name, t] of Object.entries(made)) { assert.equal(holesIn(t), 0, `${k} ${name}`); assert.ok(volumeOf(t) > 0, `${k} ${name}`); }
    const rack = box.racks[0];
    // What came out of the walls is the opening, times how thick they are where it goes through.
    const out = cutOut([box.side.outer[0], [...box.side.inner[0]].reverse()].map((l, i) => ((area(l) > 0) === !i ? l : [...l].reverse())), opening(rack.place)).taken.reduce((s, l) => s + area(l), 0);
    assert.ok(out > 0);
    near(volumeOf(parts(whole).Box) - volumeOf(made.Box), out * (rack.width + 0.6) * box.racks.length, 0.01 * volumeOf(made.Box), `${k}`);
  }
});

test('in 3D it is where the drawing has it, and its slanted teeth follow those of the gear', () => {
  const model = withRack(setGroup(createTrain(), 'g1', { helix: 'helical', betaDeg: 20 }), 'g2');
  const { layout, box, result } = workOut(model);
  const part = assemblyOf(model, layout, box).find((p) => p.rack);
  const phases = trainPhases(model, layout, result.speeds, 2);
  const pose = poseOf(part, phases);
  const place = layout.racks.r3;
  near(pose.x, place.x + place.along.x * phases.racks.r3);
  near(pose.angle, place.turn);
  // At the end face the gear has turned a little further, and the rack has moved over by as much of its rim.
  const g = place.geometry;
  const skew = g.r * twistAt(g, box.racks[0].width, handOf(model, nodeById(model, 'g2')))(0);
  const t = part.build();
  const low = Math.min(...t.filter((_, i) => i % 3 === 0 && t[i + 2] === 0));
  near(low, -place.length / 2 + skew);
});

test('what is in the way of a rack is named', () => {
  const said = (model) => workOut(model).problems.filter((p) => p.level === 'error').map((p) => p.text).join();
  assert.match(said(withRack(createTrain(), 'g1', { angle: 270 })), /Rack 1 runs into Wheel/);
  assert.equal(said(withRack(createTrain(), 'g2', { angle: 270 })), '');
  const crossing = updateRack(addRack(withRack(createTrain(), 'g2'), 'g2').model, 'r4', { angle: 0 });
  assert.match(said(crossing), /Rack 1 runs into Rack 2/);
  // Beside each other in another plane is fine, but the shafts there go all the way through.
  const over = withRack(PRESETS.compound.build(), 'g4', { angle: 180, travel: 20 });
  assert.match(said(over), /Rack 1 runs into/);
  const base = PRESETS.compound.build();
  const standing = withRack({ ...base, box: { ...base.box, mode: 'wrap', base: 0 } }, 'g4', { angle: 0, travel: 200 });
  assert.match(workOut(standing).problems.map((p) => p.text).join(), /comes out underneath/);
});

test('it is on the parts list, in the DXF and in the report, and it scales with the rest', () => {
  const model = turningGripper();
  // Holes for screws stay as big as the screws are, so this is about a rack without them.
  model.racks = model.racks.map(({ solid, holes, ...rack }) => rack);
  const work = workOut(model);
  const row = work.parts.find((p) => p.kind === 'rack');
  assert.equal(row.count, 2);
  assert.match(row.size, /module 1.5, 13 teeth/);
  const without = trainEntities({ ...model, racks: undefined }, work.layout);
  assert.equal(trainEntities(model, work.layout).length, without.length + 2);
  const report = reportOf(work);
  const page = report.chapters.find((c) => c.rack);
  assert.equal(page.also, 1);
  assert.match(JSON.stringify(page.blocks), /Opening in the wall/);
  assert.match(JSON.stringify(report.chapters.find((c) => c.id === 'build')), /Slide Upper finger and Lower finger in through/);
  const twice = scaleTrain(model, 2);
  assert.equal(twice.racks[0].travel, 80);
  near(workOut(twice).layout.racks.r3.height, work.layout.racks.r3.height * 2);
});
