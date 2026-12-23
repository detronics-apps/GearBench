import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upkeepOf, contactStress, oilInterval, oilFill, createService, migrateService, howOften, hoursPerYear, viscosityFor } from '../js/upkeep.js';
import { partsList, toCsv } from '../js/parts.js';
import { chainReport } from '../js/chain.js';
import { PRESETS, solveTrain, migrateTrain, updateNode, addGear, addPlanetary, createTrain } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { gearboxOf } from '../js/gearbox.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const plan = (model) => {
  const layout = layoutTrain(model);
  const result = solveTrain(model);
  const box = gearboxOf(model, layout, result);
  const chains = model.nodes.filter((n) => n.link === 'chain').map((n) => chainReport(model, n, layout, result));
  const upkeep = upkeepOf(model, box, result, chains);
  return { box, upkeep, parts: partsList(model, box, { chains, oil: upkeep.oil }) };
};

test('steel on steel gives the elasticity factor everybody quotes, 189.8', () => {
  // With the shape term divided out, what is left is Z_E.
  const alpha = (20 * Math.PI) / 180;
  const zh = Math.sqrt(2 / (Math.cos(alpha) * Math.sin(alpha)));
  near(contactStress({ force: 1, width: 1, d1: 1, u: 1e12, materials: ['steel', 'steel'] }) / zh, 189.8, 0.1);
  // F = 1000 N, b = 20, d1 = 36, u = 3: 189.8 × 2.495 × √(1000/720 × 4/3) = 644 MPa.
  near(contactStress({ force: 1000, width: 20, d1: 36, u: 3, materials: ['steel', 'steel'] }), 644.4, 1);
  // A pinion inside a ring fits it more closely, so it is squeezed less.
  assert.ok(contactStress({ force: 1000, width: 20, d1: 36, u: 3, internal: true, materials: ['steel', 'steel'] }) < 460);
});

test('heat, oil and the calendar each shorten the oil change', () => {
  const s = { ...createService(), hoursPerDay: 24, daysPerWeek: 7 };
  assert.deepEqual(oilInterval(s), { hours: 5000, byAge: false });
  near(oilInterval({ ...s, temp: 100 }).hours, 1250);
  assert.equal(oilInterval({ ...s, temp: 20 }).hours, 5000);
  near(oilInterval({ ...s, oil: 'synthetic' }).hours, 15000);
  const seldom = oilInterval({ ...s, hoursPerDay: 1, daysPerWeek: 1 });
  assert.deepEqual(seldom, { hours: 104, byAge: true });
  assert.ok(viscosityFor(0.5) > viscosityFor(3) && viscosityFor(3) > viscosityFor(12));
});

test('the oil is as deep as the lowest teeth, in the box it stands in', () => {
  const { box, upkeep } = plan(createTrain());
  const fill = oilFill(box);
  // A plain box: length × depth × width inside, and the wheel hangs a clearance above the floor.
  near(fill.depth, box.clearance + 3 * 2, 1e-6);
  near(fill.litres, ((box.size.length - 12) * fill.depth * (box.size.width - 12)) / 1e6, 1e-6);
  assert.deepEqual(upkeep.oil.fill, fill);
  assert.equal(oilFill(plan(PRESETS.bicycle.build()).box), null);
});

test('knocks cost bearings the cube, and the plan says so', () => {
  const model = { ...PRESETS.compound.build(), inputTorque: 10 };
  const smooth = plan(model).upkeep;
  const heavy = plan({ ...model, service: { ...model.service, shock: 'heavy' } }).upkeep;
  smooth.bearings.forEach((b, i) => near(b.hours / heavy.bearings[i].hours, 1.75 ** 3, 1e-6));
  near(hoursPerYear(createService()), 2080);
});

test('a hard-worked pair is told it will pit, a light one is not, and plastic only wears', () => {
  const verdict = (torque, material) => plan({ ...createTrain(), inputTorque: torque, defaults: { m: 2, alphaDeg: 20, width: 20, material } }).upkeep.wear[0].verdict;
  assert.equal(verdict(1, 'steel'), 'lasts');
  assert.equal(verdict(50, 'steel'), 'pits');
  assert.equal(verdict(50, 'hardened'), 'lasts');
  assert.equal(verdict(1, 'pom'), 'wears');
});

test('every preset has a plan and a list with nothing missing in it, and starts without a complaint', () => {
  for (const [id, preset] of Object.entries(PRESETS)) {
    const { upkeep, parts, box } = plan(preset.build());
    const text = JSON.stringify([upkeep.rows, parts, upkeep.rows.map(howOften)]);
    assert.ok(!/NaN|undefined|Infinity/.test(text), `${id}: ${text.match(/.{30}(NaN|undefined|Infinity).{20}/)?.[0]}`);
    assert.deepEqual(upkeep.problems, [], id);
    for (const row of upkeep.rows) assert.ok(howOften(row), `${id} ${row.what}`);
    const count = (kind) => parts.filter((p) => p.kind === kind).reduce((n, p) => n + p.count, 0);
    assert.equal(count('gear'), preset.build().nodes.length, id);
    // The shaft of a motor comes with the motor, bearings and all.
    assert.equal(count('shaft'), box.shafts.filter((s) => !s.motor).length, id);
    assert.equal(count('motor'), box.shafts.filter((s) => s.motor).length, id);
    assert.equal(count('bearing'), box.shafts.filter((s) => !s.still && !s.motor).reduce((n, s) => n + s.bearings.length, 0), id);
    assert.equal(count('box'), box.open ? 0 : 1, id);
  }
  const bike = plan(PRESETS.bicycle.build());
  assert.match(bike.upkeep.rows[0].what, /^Oil the chain/);
  assert.equal(bike.upkeep.oil, null);
  assert.match(bike.parts.find((p) => p.kind === 'chain').size, /links$/);
});

test('a planetary set and a gear on it are on the list too', () => {
  const { model } = addPlanetary(createTrain(), 'g2');
  const { parts, upkeep } = plan(model);
  assert.equal(parts.find((p) => p.name === 'Planetary 1 planet').count, 3);
  assert.ok(!/NaN|undefined/.test(JSON.stringify([parts, upkeep.rows])));
});

test('two gears that are the same are one line with a count of two', () => {
  const { model } = addGear(createTrain(), 'g1', 'mesh', { z: 54, angle: 180 });
  const line = plan(updateNode(model, 'g3', { name: 'Twin' })).parts.find((p) => p.name.includes('Twin'));
  assert.equal(line.count, 2);
  assert.equal(line.name, 'Wheel, Twin');
});

test('service settings survive a save, and rubbish does not', () => {
  const service = { hoursPerDay: 3, daysPerWeek: 2, shock: 'heavy', temp: 90, oil: 'synthetic', firstChange: 300, change: 4000 };
  assert.deepEqual(migrateTrain({ ...createTrain(), service }).service, service);
  assert.deepEqual(migrateService({ hoursPerDay: -4, daysPerWeek: 99, shock: 'x', temp: null, oil: 1, change: 'NaN' }), { ...createService(), hoursPerDay: 0.1, daysPerWeek: 7 });
  const old = createTrain();
  delete old.service;
  assert.deepEqual(migrateTrain(old).service, createService());
});

test('a CSV survives commas, quotes and somebody else’s formulas', () => {
  const text = toCsv([{ key: 'a', label: 'Name' }, { key: 'b', label: 'Size' }], [{ a: '=HYPERLINK("x")', b: '1, 2' }, { a: 'Plain', b: 3 }]);
  assert.equal(text, '\ufeffName,Size\r\n"\'=HYPERLINK(""x"")","1, 2"\r\nPlain,3\r\n');
});
