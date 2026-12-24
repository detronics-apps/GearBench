/**
 * What goes in a report, chapter by chapter. Pure: words, tables, and the names
 * of the drawings that belong there. js/ui/report.js puts it on paper.
 *
 * A chapter is `{ id, title, level, blocks }`: level 1 is in the index, level 2
 * is under it. A block is one of
 *   { kind: 'head', text }            { kind: 'text', text }
 *   { kind: 'facts', rows: [[label, value, where it comes from]], small }
 *   { kind: 'grid', columns, rows }   as for a table on screen
 *   { kind: 'steps', lines }          { kind: 'notes', notes: [{ level, text }] }
 *   { kind: 'draw', what, id }        gears, box, solid, gear, shaft or forces
 */

import { nodeById, geometryOf, handOf, isLoose, materialIdOf, planetarySpec, isShaped, TOOTH_CUTS, tipOf, sideOf } from './train.js';
import { fold, wallsAt } from './corner.js';
import { boreSpecOf } from './gearbox.js';
import { partById, partName, outputBody } from './stages.js';
import { gearPart, rackPart, shaftPart } from './assembly.js';
import { shaftLoads, assumedLoads, shaftDuty } from './loads.js';
import { coordinateTable, originNode, hasFold } from './layout.js';
import { resolveBore } from './bore.js';
import { labelOf, gramsOf, stockOf } from './holes.js';
import { materialOf, factorsOf } from './strength.js';
import { dimensionRows, grooveOf } from './gearmath.js';
import { SHAPES } from './oval.js';
import { stepRows } from './shaft.js';
import { barOf } from './parts.js';
import { howOften } from './upkeep.js';
import { BELTS } from './pulley.js';
import { CHAINS } from './sprocket.js';
import { strokeOf, turnsPerStroke, rackForces, SLIDE } from './rack.js';
import { wordFor } from './motor.js';
import { sealOf } from './split.js';
import { wayOf, movesOf, moveOn, turnsPerMove, lineUp, teethText } from './halves.js';
import { fmtNum, fmtRatio, fmtHours, fmtDirection } from './format.js';

/** All of it, one gear with its shaft, or just the gear. */
export const SCOPES = { all: 'Everything', pair: 'A gear and its shaft', gear: 'One gear' };

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 6);
const head = (text) => ({ kind: 'head', text });
const text = (words) => ({ kind: 'text', text: words });
const draw = (what, id = null) => ({ kind: 'draw', what, id });
const facts = (rows) => ({ kind: 'facts', rows: rows.filter(Boolean) });
const steps = (lines) => ({ kind: 'steps', lines: lines.filter(Boolean) });
const grid = (columns, rows) => ({ kind: 'grid', rows, columns: columns.map(([key, label, num]) => ({ key, label, num: !!num })) });
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/* ------------------------------------------------------------ what there is -- */

/** Every different gear there is to make, each with all the ones that are like it. */
export function gearSheets({ model, box }) {
  const sheets = new Map();
  const add = (sheet, id, name) => {
    const { key } = gearPart(sheet.geometry, { width: sheet.width, hand: sheet.hand, bore: sheet.bore, features: sheet.features });
    const at = `${key} ${sheet.material} ${sheet.member ?? ''}`;
    if (!sheets.has(at)) sheets.set(at, { id, ids: [], names: [], ...sheet });
    sheets.get(at).ids.push(id);
    sheets.get(at).names.push(name);
  };
  for (const gear of box.gears) {
    const { node, geometry, member } = gear;
    const shaft = box.shafts.find((s) => s.gearIds.includes(gear.id)) ?? null;
    const material = materialIdOf(model, node);
    const long = gear.tube ? gear.tube.z1 - gear.tube.z0 : gear.width;
    if (gear.within) {
      const whole = [...sheets.values()].find((s) => s.ids.includes(gear.within));
      whole?.ids.push(gear.id);
      whole?.names.push(node.name || gear.id);
      if (whole) whole.long = true;
      continue;
    }
    if (member === 'carrier') {
      const { build, set } = gear;
      add({
        geometry, width: long, hand: 1, material, member, shaft, build,
        bore: shaft ? boreSpecOf(node, shaft) : { type: 'plain', diameter: gear.hole },
        features: [{ kind: 'hole', d: build.pin.d, r: build.arm, count: build.planets, start: 90 }],
      }, gear.id, node.name || gear.id);
      const planet = partById(model, `${set}.planet`);
      add({
        geometry: geometryOf(model, planet), width: build.width, hand: 1, material, member: 'planet', shaft: null, build,
        bore: { type: 'plain', diameter: build.pin.hole }, features: [],
      }, planet.id, planet.name);
      continue;
    }
    add({
      geometry, width: long, hand: handOf(model, node), material, member, shaft, features: gear.features,
      bore: geometry.internal ? null : boreSpecOf(node, shaft),
    }, gear.id, node.name || gear.id);
  }
  return [...sheets.values()];
}

/** Every different rack. They say nothing of which way they point, because that is not in the part. */
export function rackSheets({ model, box }) {
  const sheets = new Map();
  for (const rack of box.racks) {
    const hand = handOf(model, nodeById(model, rack.parent));
    const at = JSON.stringify([rackPart(rack.place, { width: rack.width, hand }).key, materialIdOf(model, nodeById(model, rack.parent))]);
    if (!sheets.has(at)) sheets.set(at, { rack, ids: [], names: [] });
    sheets.get(at).ids.push(rack.id);
    sheets.get(at).names.push(rack.name);
  }
  return [...sheets.values()];
}

/** Every different shaft, the same way. */
export function shaftSheets({ box }) {
  const sheets = new Map();
  for (const shaft of box.shafts) {
    const at = JSON.stringify([shaftPart(shaft).key, shaft.bearing, shaft.design.parts.map((p) => [p.kind, p.z0, p.z1, p.D])]);
    if (!sheets.has(at)) sheets.set(at, { shaft, ids: [], names: [] });
    sheets.get(at).ids.push(shaft.id);
    sheets.get(at).names.push(shaft.name);
  }
  return [...sheets.values()];
}

/** A shaft at work. One that is designed on its own does not know what pushes on it, so that is assumed. */
export function atWork({ model, result, box, own = false }, shaft) {
  const loads = own ? assumedLoads(model, box, shaft) : shaftLoads(model, box, result)[shaft.id];
  return { loads, duty: shaftDuty(shaft, loads) };
}

/* -------------------------------------------------------------- one gear -- */

function holeOf(spec) {
  if (!spec) return null;
  const b = resolveBore(spec);
  if (b.type === 'hex') return `hexagon, ${mm(b.flats)} mm across the flats`;
  if (b.type === 'flat') return `Ø${mm(2 * b.radius)} mm with a flat side, ${mm(b.flat + b.play)} mm from the flat to the other side. For a shaft Ø${mm(b.diameter)}`;
  if (b.type === 'spline') return `spline: ${b.count} slots ${mm(b.slotWidth)} mm wide, Ø${mm(b.diameter)} inside, Ø${mm(b.majorDiameter)} outside`;
  return `Ø${mm(b.diameter)} mm${b.count ? `, with ${b.count > 1 ? 'two slots' : 'a slot'} ${mm(b.slotWidth)} mm wide and ${mm(b.slotDepth)} mm deep for ${b.count > 1 ? 'keys' : 'a key'}` : ''}`;
}

const hollowOf = ({ side, depth, shape, long, hub, tip }) => `${mm(depth)} mm deep, in the ${side} side. For an arm that is ${shape === 'round' ? `round, Ø${mm(long)} mm`
  : `${mm(long)} mm from tip to tip${shape === 'four' ? ', both ways' : ''}, ${mm(hub)} mm round the middle and ${mm(tip)} mm wide at the tips`}, and 0.2 mm bigger than that all round`;

const featureLine = (f) => `${labelOf(f)}${f.count > 1 || f.r ? `, ${mm(f.r)} mm from the middle` : ''}${f.kind === 'pin' && f.side ? `, on the ${f.side === 'top' ? 'top' : 'bottom'} side` : ''}`;

function gearBlocks(work, sheet) {
  const { model, result, strength, layout } = work;
  const { geometry: g, width, hand, member } = sheet;
  const wheel = g.sprocket || g.pulley;
  const material = materialOf(sheet.material).label;
  const node = partById(model, sheet.ids[0]);
  const cut = TOOTH_CUTS[g.helix]?.label.toLowerCase();
  const groove = !wheel && !g.disc && grooveOf(g, width);
  const what = member === 'carrier' ? [
    ['Plate', `Ø${mm(g.d)} × ${mm(width)} mm`],
    ['Holes for the pins', `${sheet.build.planets} × Ø${mm(sheet.build.pin.d)} mm, evenly spaced, ${mm(sheet.build.arm)} mm from the middle`],
    ['Pins', `${sheet.build.planets} × Ø${mm(sheet.build.pin.d)} × ${mm(sheet.build.pin.length)} mm steel rod, pressed in flush with the back`],
  ] : g.sprocket ? [
    ['Teeth', g.z], ['For chain', CHAINS[node.chain]?.label], ['Pitch diameter', `${mm(g.d)} mm`], ['Over the teeth', `${mm(g.da)} mm`], ['Between the teeth', `${mm(g.df)} mm`], ['Thickness', `${mm(width)} mm`],
  ] : g.smooth ? [['Smooth roller', `Ø${mm(g.d)} mm`], ['Width', `${mm(width)} mm`]] : g.pulley ? [
    ['Teeth', `${g.z}${g.rows ? `, in ${g.rows.length} rows` : ''}`], ['For belt', BELTS[node.belt]?.label], ['Pitch diameter', `${mm(g.d)} mm`], ['Over the teeth', `${mm(g.da)} mm`], ['Width, with flanges', `${mm(width)} mm`],
  ] : g.cone ? [
    ['Teeth', `${g.z}, for one with ${g.cone.mate}`], ['Module, at the wide end', `${fmtNum(g.cone.m, 4)} mm`], ['Pressure angle', `${fmtNum(g.alphaN, 4)}°`], ['Teeth are', 'straight, on a cone'],
    ['Slope of the cone', `${fmtNum(g.cone.deltaDeg, 4)}°`], ['Widest, over the tips', `${mm(2 * g.cone.tip)} mm`], ['Length of the teeth', `${mm(g.cone.face)} mm`], ['Along its shaft', `${mm(g.cone.length)} mm`],
    ['From its back to where the shafts cross', `${mm(g.cone.back)} mm`],
  ] : g.worm ? [
    ['Threads', `${g.z}, ${hand > 0 ? 'right' : 'left'}-hand`], ['Module, along its length', `${fmtNum(g.worm.m, 4)} mm`], ['Pressure angle', `${fmtNum(g.alphaN, 4)}°`], ['Slope of the thread', `${fmtNum(g.worm.gammaDeg, 4)}°`],
    ['Over the thread', `${mm(g.da)} mm`], ['At the bottom of the thread', `${mm(g.df)} mm`], ['Length', `${mm(width)} mm`],
  ] : g.onWorm ? [
    ['Teeth', `${g.z}, for a worm with ${g.onWorm.threads} thread${g.onWorm.threads > 1 ? 's' : ''} and a pitch diameter of ${mm(g.onWorm.d)} mm`], ['Module', `${fmtNum(g.onWorm.m, 4)} mm`], ['Pressure angle', `${fmtNum(g.alphaN, 4)}°`],
    ['Teeth are', `slanted, ${fmtNum(g.betaDeg, 4)}°, ${hand > 0 ? 'right' : 'left'}-hand`], ['Width', `${mm(width)} mm`],
  ] : [
    ['Teeth', `${g.z}${g.internal ? ', on the inside' : ''}${g.cut ? `, of which only ${g.cut.left} ${g.cut.left > 1 ? 'are' : 'is'} there${node?.gone ? `: ${teethText(g.cut.teeth)}, counted anticlockwise` : g.cut.left > 1 ? ', side by side' : ''}` : ''}`], ['Module', `${fmtNum(g.mn, 4)} mm`], ['Pressure angle', `${fmtNum(g.alphaN, 4)}°`],
    g.shape ? ['Shape', `${SHAPES[g.shape.n].toLowerCase()}, ${mm(g.shape.least)} mm from its middle at the narrowest and ${mm(g.shape.most)} mm at the widest`] : null,
    ['Teeth are', g.betaDeg ? `${cut}, ${fmtNum(g.betaDeg, 4)}°${g.helix === 'helical' ? `, ${hand > 0 ? 'right' : 'left'}-hand` : ''}` : 'straight'],
    g.xn ? ['Profile shift', fmtNum(g.xn, 3)] : null,
    groove ? ['Groove between the halves', `${mm(groove.width)} mm, ${groove.shape === 'vee' ? 'V-shaped' : 'square'}`] : null,
    ['Width', `${mm(width)} mm`],
  ];
  const rows = sheet.ids.map((id) => {
    const at = layout.positions[id.split('.')[0]];
    const body = result.bodies.find((b) => b.id === id);
    const s = strength.gears[id];
    return {
      name: partName(model, id), ...(member === 'planet' || !at ? { x: '—', y: '—', z: '—' } : placeIn(work, sideOf(model, id.split('.')[0]), at, middleOf(work, id))),
      rpm: Number.isFinite(result.speeds[id]) ? fmtNum(result.speeds[id], 4) : '—', torque: body && Number.isFinite(body.torque) ? fmtNum(Math.abs(body.torque), 3) : s ? fmtNum(s.load, 3) : '—',
      push: s ? fmtNum(s.forces.tangential, 3) : '—', use: s ? `${Math.round(s.use * 100)}%` : '—',
    };
  });
  const near = neighbours(work, sheet.ids[0]);
  return [
    sheet.names.length > 1 ? text(`${sheet.long ? 'One long ring for' : `Make ${sheet.names.length} of these, all the same:`} ${list(sheet.names)}.`) : null,
    member === 'planet' && sheet.build.planets > 1 ? text(`There are ${sheet.build.planets} in ${sheet.names.length > 1 ? 'each set' : 'the set'}.`) : null,
    draw('gear', sheet.ids[0]),
    facts([
      ...what.filter(Boolean).map(([label, value]) => [label, String(value)]),
      sheet.bore ? ['Hole in the middle', holeOf(sheet.bore)] : null,
      sheet.bore?.pocket ? ['Hollow for the arm of the servo', hollowOf(sheet.bore.pocket)] : null,
      isLoose(model, node) ? ['On its shaft', 'It turns freely'] : null,
      ...(member === 'carrier' ? [] : sheet.features).map((f) => [f.kind === 'pin' ? 'Pin in its side' : 'Holes in its side', featureLine(f)]),
      ['Material', material],
      wheel || g.internal || g.disc ? null : ['Weight, about', `${fmtNum(gramsOf(g, { width, bore: sheet.bore, features: sheet.features, material: sheet.material }), 2)} g`],
    ]),
    model.nodes.length > 1 || member ? head('In the gearbox') : null,
    model.nodes.length > 1 || member ? grid([['name', 'Gear'], ...PLACES(work), ['rpm', 'rpm', 1], ['torque', 'N·m', 1], ...(rows.some((r) => r.use !== '—') ? [['push', 'Push on the teeth, N', 1], ['use', 'Of what it takes', 1]] : [])], rows) : null,
    g.shape && model.nodes.length > 1 ? text('What turns with a gear that is not round goes faster and slower on every turn. The speeds and torques here are the average, and the push on the teeth is the hardest there is in a turn.') : null,
    near.length ? grid([['name', `${partName(model, sheet.ids[0])} turns with`], ['z', 'Teeth', 1], ['a', 'Shafts apart, mm', 1]], near) : null,
    wheel || g.disc ? null : head('Every dimension, in mm'),
    wheel || g.disc ? null : { ...facts(dimensionRows(g, g.mn).map((row) => [row.name, fmtNum(row.value, 5), row.from])), small: true },
  ].filter(Boolean);
}

/** Where the drawings are measured from: the gear that is driven. */
const origin = ({ model, layout }) => layout.positions[originNode(model)] ?? { x: 0, y: 0 };

/**
 * Where something is, as three sizes in mm: X and Y from the middle of the driven gear, and Z from the outside of
 * the lid. Only round a corner are there three, and then the one along the shaft itself is left out.
 */
function placeIn(work, side, { x, y }, z = null) {
  const from = origin(work);
  const { corner } = work.box;
  if (!corner) return { x: mm(x - from.x), y: mm(y - from.y) };
  const { frame } = corner.sides.find((s) => s.id === side);
  const [first, at] = [[from.x, from.y, corner.outer.z0], fold(frame, [x, y, z ?? 0])];
  return Object.fromEntries(['x', 'y', 'z'].map((key, i) => [key, z === null && Math.abs(frame.Z[i]) > 0.5 ? '—' : mm(at[i] - first[i])]));
}
/** Where the middle of a gear is along its own shaft. */
const middleOf = ({ box }, id) => { const g = box.gears.find((it) => it.id === id); return (g.z0 + g.z1) / 2; };
const PLACES = ({ box }) => [['x', 'X, mm', 1], ['y', 'Y, mm', 1], ...(box.corner ? [['z', 'Z, mm', 1]] : [])];

/** The gears this one touches, or shares a chain or belt with, and how far away they are. */
function neighbours({ model, layout }, id) {
  if (id.includes('.')) return [];
  return model.nodes.filter((n) => ['mesh', 'internal', 'bevel', 'worm', 'belt', 'chain'].includes(n.link) && (n.id === id || n.parent === id)).map((n) => {
    const other = nodeById(model, n.id === id ? n.parent : n.id);
    const [a, b] = [layout.positions[id], layout.positions[other.id]];
    return { name: other.name || other.id, z: other.kind === 'planetary' ? `${planetarySpec(model, other).zSun}/${planetarySpec(model, other).zRing}` : other.z, a: n.link === 'bevel' ? 'they cross' : a && b ? mm(Math.hypot(a.x - b.x, a.y - b.y)) : '—' };
  });
}

function rackBlocks(work, { rack, ids, names }) {
  const { model, box, result } = work;
  const { place, parent, width } = rack;
  const { geometry: g } = place;
  const stroke = strokeOf(model, result.speeds);
  const forces = rackForces(model, result);
  const open = (v) => mm(v + 2 * SLIDE);
  return [
    names.length > 1 ? text(`Make ${names.length} of these, all the same: ${list(names)}.`) : null,
    draw('rack', ids[0]),
    facts([
      ['Teeth', `${place.teeth}, of which ${place.spare} at each end are spare`], ['Module', `${fmtNum(g.mn, 4)} mm`], ['Pressure angle', `${fmtNum(g.alphaN, 4)}°`],
      ['Teeth are', g.betaDeg ? `${TOOTH_CUTS[g.helix].label.toLowerCase()}, ${fmtNum(g.betaDeg, 4)}°, to match the gear` : 'straight'],
      ['Length', `${mm(place.length)} mm`], ['Height, back to tooth tip', `${mm(place.height)} mm`], ['Width', `${mm(width)} mm`],
      ['From one tooth to the next', `${mm(place.pitch)} mm`], ['Depth of a tooth', `${mm(place.ha + place.hf)} mm`], ['Sides of a tooth lean over', `${fmtNum(g.alphaDeg, 4)}°`],
      place.block ? ['Solid block at each end', `${mm(place.block)} mm long, as high as the teeth`] : null,
      place.holes ? ['Holes from side to side', `${place.holes.spots.length} × Ø${place.holes.hole} mm for M${place.holes.d}, ${mm(place.back / 2)} mm from the back${place.holes.spots.length > 1 ? `, ${mm(place.holes.step)} mm apart` : ''}, the first ${mm(place.length / 2 + place.holes.spots[0].x)} mm from the left end`] : null,
      ['Material', materialOf(materialIdOf(model, nodeById(model, parent))).label],
      box.open ? null : ['Opening in the wall, at both ends', `${open(width)} mm along the shafts × ${open(place.height)} mm`],
    ]),
    head('In the gearbox'),
    grid([['name', 'Rack'], ['on', 'Moved by'], ['away', 'Its back to the middle of the gear, mm', 1], ['travel', 'Travel, mm', 1], ['turn', 'For one turn, mm', 1], ['speed', 'mm/s', 1], ['push', 'Push, N', 1]], ids.map((id) => {
      const own = box.racks.find((r) => r.id === id);
      const now = stroke?.racks.find((r) => r.id === id);
      return {
        name: own.name, on: partName(model, own.parent), away: mm(own.place.far), travel: mm(now?.moves ?? own.place.travel), turn: mm(own.place.perTurn),
        speed: now?.speed ? fmtNum(now.speed, 3) : '—', push: forces[id] ? fmtNum(forces[id], 3) : '—',
      };
    })),
  ].filter(Boolean);
}

/* ------------------------------------------------------------- one shaft -- */

function runsIn(shaft) {
  const b = shaft.bearing;
  if (!b) return shaft.floats ? 'Nothing. The planets hold it in the middle' : shaft.fast ? 'Nothing. It is fixed in the wall' : 'Nothing';
  if (b.kind === 'motor') return `The bearings of the ${wordFor(shaft.motor)}`;
  if (b.kind === 'slot') return 'A slot in each wall, clamped with a nut at each end';
  if (b.kind === 'bolt') return 'The walls, with a nut at each end';
  if (b.kind === 'press') return 'The walls, pressed in';
  return `${b.kind === 'bush' ? 'Brass bushes' : 'Ball bearings'} ${mm(b.d)} × ${mm(b.D)} × ${mm(b.B)} mm`;
}

function shaftBlocks(work, { shaft, names }) {
  const { model } = work;
  const { design } = shaft;
  const { loads, duty } = atWork(work, shaft);
  const nameOf = (id) => partName(model, id);
  const rows = stepRows(design, nameOf);
  const pushed = loads.length && duty.bearings.length && duty.bearings.some((b) => b.radial > 1e-6);
  const limit = factorsOf(model).bend;
  return [
    names.length > 1 ? text(`Make ${names.length} of these, all the same: ${list(names)}.`) : null,
    draw('shaft', shaft.id),
    facts([
      ['Length', `${mm(design.length)} mm`], shaft.motor ? ['Comes with', shaft.motor.name] : ['Cut from', barOf(shaft)],
      ['Runs in', runsIn(shaft)],
      ['Turns at', shaft.still ? 'It stands still' : Number.isFinite(shaft.rpm) ? `${fmtNum(shaft.rpm, 4)} rpm` : 'Not known yet'],
      ['Carries', shaft.torque === null ? 'Not known yet' : `${fmtNum(shaft.torque, 3)} N·m`],
      ['Works at', `${Math.round((duty.worst.stress / limit) * 100)}% of what the steel takes`],
      pushed && shaft.bearing.C ? ['Bearings last', duty.hours === Infinity ? 'Longer than the rest' : fmtHours(duty.hours)] : null,
    ]),
    head(shaft.marks ? 'Every step, from left to right' : 'Every step, from the top end'),
    grid([['what', 'Step'], ['d', 'Ø mm', 1], ['l', 'Long, mm', 1]], rows.steps),
    rows.cuts.length ? grid([['what', 'Cut into it'], ['size', 'mm', 1], ['at', 'Starts at, mm', 1]], rows.cuts) : null,
    head('Putting it together'),
    steps(design.order),
    pushed ? head('What pushes on it') : null,
    pushed ? draw('forces', shaft.id) : null,
  ].filter(Boolean);
}

/* ------------------------------------------------------- the whole gearbox -- */

/** What the two ends of the box are called. Two halves have no lid, and the front is the side you look at in the first drawing. */
const wallName = ({ split, corner }, side, on = null) => {
  const frame = corner?.sides.find((s) => s.id === on && s.from)?.frame;
  return frame ? wallWord(wallsAt(frame)[side]) : endName(split, side);
};
const wallWord = (word) => (word.includes('side') ? `${word} of the box` : `${word} wall`);
const endName = (split, side) => (split ? `${side === 'top' ? 'front' : 'back'} wall` : side === 'top' ? 'lid' : 'closed side of the box');

function gearboxBlocks(work) {
  const { model, box, layout, chains, belts, problems } = work;
  const from = origin(work);
  const open = problems.filter((p) => p.level !== 'info');
  const { screws, feet } = box.mount ?? {};
  const { split } = box;
  // What else is drilled in the walls, seen from the front like everything else.
  const through = box.open ? [] : [
    ...box.shafts.filter((s) => s.motor).map(({ x, y, name, motor, side: on }) => ({ on, what: `Holes for the ${wordFor(motor)} on ${name}`, corners: motor.servo?.window.map((p) => ({ x: x + p.x, y: y + p.y })), side: motor.side, d: motor.screw.hole, spots: motor.spots.map((p) => ({ x: x + p.x, y: y + p.y })) })),
    ...box.gears.filter((g) => g.screws?.side && !g.screws.both).map(({ x, y, node, screws: s, side: on }) => ({ on, what: `Holes for ${node.name}`, side: s.side, d: s.hole, spots: s.spots.map((p) => ({ x: x + p.x, y: y + p.y })) })),
  ];
  return [
    draw('gears'),
    !box.corner ? null : hasFold(model, layout.positions) ? text('This drawing is laid flat, as if the paper were folded at every dashed line. The next one, from above, shows where everything really is.')
      : text('Here you look along the shaft of the wheel, so the worm lies across. The next drawing is from above.'),
    draw('box'),
    facts([
      [`${box.open ? 'Over everything' : 'Outside'} (L × H × W)`, `${mm(box.size.length)} × ${mm(box.size.height)} × ${mm(box.size.width)} mm`],
      box.open ? null : ['Walls', `${mm(box.wall)} mm`],
      ['Gap beside the gears', `${mm(box.clearance)} mm`],
      screws ? ['Screws for the lid', `${screws.spots.length} × M${screws.d}${screws.length ? ` × ${screws.length} mm` : ''}`] : null,
      screws ? ['Their holes', `Ø${screws.hole} mm through the lid, Ø${screws.tap} mm and ${mm(screws.depth)} mm deep in the box`] : null,
      split ? ['It opens', `between the shafts, into two halves`] : null,
      split ? ['Bolts for the box', `${split.bolts.length} × M${split.d}${split.length ? ` × ${split.length} mm` : ''} with nuts, through holes of Ø${split.hole} mm`] : null,
      split?.pins.length ? ['Pins between the halves', `${split.pins.length} × Ø${split.d}${split.pin ? ` × ${split.pin} mm` : ''}, in holes that fit tightly`] : null,
      split ? ['Between the halves', split.seal ? sealOf(split.seal).label : 'nothing, or a paste'] : null,
      feet ? ['Feet', `${mm(feet.thick)} mm thick, ${feet.holes.length} holes Ø${feet.hole} mm for M${feet.d}, ${mm(feet.holes.at(-1).x - feet.holes[0].x)} mm from side to side${feet.count > 1 ? ` and ${mm(feet.holes[feet.count - 1].z - feet.holes[0].z)} mm along` : ''}`] : null,
      ['Turned with', `${fmtNum(model.inputTorque, 3)} N·m`],
    ]),
    head('Shafts, and where they go'),
    grid([['name', 'Shaft'], ['role', 'It is the'], ...PLACES(work), ['rpm', 'rpm', 1], ['torque', 'N·m', 1], ['hole', 'Hole in the wall, mm', 1]], box.shafts.map((s) => ({
      name: s.name, role: s.role === 'idler' && box.racks.some((r) => s.gearIds.includes(r.parent)) ? 'shaft for the racks' : s.role, ...placeIn(work, s.side, s),
      rpm: s.still ? 'still' : Number.isFinite(s.rpm) ? fmtNum(s.rpm, 4) : '—', torque: s.torque === null ? '—' : fmtNum(s.torque, 3),
      hole: s.motor?.servo ? `${mm(s.motor.servo.caseLong + 0.4)} × ${mm(s.motor.servo.caseWide + 0.4)}, ${s.ends[s.motor.side]}` : s.motor ? `Ø${mm(s.motor.hole)}, ${s.ends[s.motor.side]}` : s.slot ? 'slot' : s.bearing ? `Ø${mm(s.bearing.D ?? s.d)}` : '—',
    }))),
    text(`X to the right and Y up from the middle of ${partName(model, originNode(model))}, ${!box.corner || hasFold(model, layout.positions) ? 'as in the first drawing' : `as you look along the shaft of ${partName(model, model.nodes.find((n) => n.link === 'worm').parent)} towards the lid`}.${box.corner ? ' Z goes down into the box from the outside of its lid. A shaft that comes out of a side has a place along that wall, and the size along the shaft itself is left out.' : ''}`),
    ...through.flatMap(({ what, side, d, spots, corners = [], on }) => [
      head(what),
      text(`${spots.length} holes Ø${mm(d)} mm in the ${wallName(box, side, on)}${corners.length ? ', and an opening with four corners for its case' : ''}.`),
      grid([['nr', 'Hole'], ...PLACES(work)], [...spots.map((s, i) => ({ ...s, nr: i + 1 })), ...corners.map((s, i) => ({ ...s, nr: `Corner ${i + 1}` }))].map(({ nr, ...p }) => ({ nr, ...placeIn(work, on, p) }))),
    ]),
    split ? head('Where the bolts and pins of the box go') : null,
    split ? text(`Along the split, from its ${Math.abs(split.line.dx) < 1e-9 ? 'lowest point' : 'left end'}, and back from the outside of the front wall. With a minus it is in front of that wall. Both halves get the same holes.`) : null,
    split ? grid([['nr', 'Nr', 1], ['what', 'Hole'], ['u', 'Along, mm', 1], ['z', 'Back, mm', 1]], [...split.bolts.map((p) => ({ ...p, what: `Bolt, Ø${split.hole}` })), ...split.pins.map((p) => ({ ...p, what: `Pin, Ø${split.d}` }))]
      .map(({ u, z, what }, i) => ({ nr: i + 1, what, u: mm(u - split.line.to(split.from).u), z: mm(z - box.outer.z0) }))) : null,
    screws ? head('Where the screws of the lid go') : null,
    screws ? grid([['nr', 'Screw'], ['x', 'X, mm', 1], ['y', 'Y, mm', 1]], screws.spots.map((s, i) => ({ nr: i + 1, x: mm(s.x - from.x), y: mm(s.y - from.y) }))) : null,
    model.nodes.length > 1 ? head('How the gears hang together') : null,
    model.nodes.length > 1 ? grid([['name', 'Gear'], ['z', 'Teeth', 1], ['on', 'Turned by'], ['a', 'Shafts apart, mm', 1]], coordinateTable(model, layout, originNode(model)).map((row) => {
      const node = nodeById(model, row.id);
      const spec = node.kind === 'planetary' ? planetarySpec(model, node) : null;
      return { name: row.name, z: spec ? `${spec.zSun}/${spec.zPlanet}/${spec.zRing}` : node.z, on: row.parentName ?? 'the input', a: row.link === 'bevel' ? 'they cross' : row.centreDistance > 1e-6 ? mm(row.centreDistance) : '—' };
    })) : null,
    chains.length + belts.length ? head('Chains and belts') : null,
    chains.length + belts.length ? grid([['what', 'From and to'], ['size', 'Size'], ['long', 'Length'], ['pull', 'Pull, N', 1]], [
      ...chains.map((c) => ({ what: `${c.front.name} to ${c.rear.name}`, size: c.size.label, long: `${c.links} links`, pull: c.pull ? fmtNum(c.pull, 3) : '—' })),
      ...belts.map((b) => ({ what: `${b.front.name} to ${b.rear.name}`, size: b.node.belt ? BELTS[b.node.belt].label : 'Toothed belt', long: `${b.teeth} teeth, ${mm(b.length)} mm`, pull: b.pull ? fmtNum(b.pull, 3) : '—' })),
    ]) : null,
    open.length ? head('What to look at before you build it') : null,
    open.length ? { kind: 'notes', notes: open } : null,
  ].filter(Boolean);
}

/** The order to put all of it together in. What goes on each shaft is on that shaft's own page. */
export function buildSteps({ model, layout, box, chains, belts, upkeep, result }) {
  const sets = model.nodes.filter((n) => n.kind === 'planetary');
  // What is round a corner goes in through another wall than the open one.
  const front = (s) => !box.corner || s.side === box.corner.sides[0].id;
  const [loose, motors] = [box.shafts.filter((s) => !s.motor && front(s)), box.open ? [] : box.shafts.filter((s) => s.motor && front(s))];
  const round = box.corner && !box.open ? box.shafts.filter((s) => !front(s)) : [];
  const cones = model.nodes.filter((n) => n.link === 'bevel').map((n) => [nodeById(model, n.parent), n]);
  const worms = model.nodes.filter((n) => n.link === 'worm').map((n) => [nodeById(model, n.parent), n]);
  // Coming down from the open side, a cone that points down goes onto the other one. One that points up has to be there first.
  const conesLast = cones.some(([a]) => tipOf(model, a) < 0 && front(box.shafts.find((s) => s.gearIds.includes(a.id))));
  const corners = round.map((s) => {
    const [names, wall] = [list(s.gearIds.map((id) => partName(model, id))), wallName(box, s.motor?.side ?? (s.shut.top ? 'bottom' : 'top'), s.side)];
    return s.motor ? `Put the ${wordFor(s.motor)} flat against the outside of the ${wall}, with its screws. Then put ${names} on its shaft, from inside the box.`
      : s.bearings.length > 1 ? `Round the corner: push the shaft of ${s.name} in from outside through the ${wall}, and put ${s.gearIds.length > 1 ? 'its gears' : names} on it inside the box, on the way to the wall across. Then press its bearings in from outside.`
        : `Round the corner: hold the finished shaft of ${s.name} inside the box, put its end out through the ${wall}, and press its bearing into the hole there.`;
  });
  const { split } = box;
  const [low, up] = (split?.names ?? []).map((name) => name.toLowerCase());
  const [below, onLid] = ['bottom', 'top'].map((side) => (split ? [] : motors.filter((s) => s.motor.side === side)));
  // A belt cannot be put on once the lid is there. So with its motor on the lid, the lid is what it is built on.
  const flipped = onLid.length > 0 && chains.length + belts.length > 0 && !below.length && !box.racks.length && !sets.length;
  // Rings with screws of their own. They go in before anything is in the way of a screwdriver.
  const screwed = box.gears.filter((g) => g.screws?.side);
  const held = sets.flatMap((s) => ['sun', 'carrier', 'ring'].map((m) => `${s.id}.${m}`)).filter((id) => (model.grounds ?? []).includes(id) && !screwed.some((g) => g.id === id || g.id === box.gears.find((o) => o.id === id)?.within));
  const pins = box.dowels.filter((d) => d.length);
  const slots = box.shafts.filter((s) => s.slot);
  const { oil } = upkeep;
  const { screws, feet } = box.mount ?? {};
  // A gear cannot be dropped onto a rack with solid ends from the side, so that one is there first.
  // In two halves, one that goes through the second half is in there before it is put on.
  const above = box.racks.filter((r) => split && r.place.corners.reduce((sum, p) => sum + split.line.to(p).v, 0) > 0);
  const [first, later] = [true, false].map((block) => box.racks.filter((r) => !!r.place.block === block && !above.includes(r)));
  // Oil only stays in the first half if that is the bottom one, and it is not too deep for it.
  const pours = !split || (Math.abs(split.line.dy) < 1e-6 && oil?.fill && Math.min(...box.side.inner[0].map((p) => p.y)) + oil.fill.depth < split.line.y);
  const through = box.open ? '' : ' through the opening in the wall';
  const turns = Math.ceil(Math.abs(outputBody(model, result)?.ratio ?? 0));
  // Gears with missing teeth bring it back, or the motor does.
  const way = movesOf(model, layout, result.speeds).some((m) => m.swings && !m.error) ? wayOf(model) : null;
  const stroke = strokeOf(model, result.speeds);
  const { servo } = stroke ?? {};
  const [it, on] = [wordFor(motors[0]?.motor), servo ? 'arm' : 'shaft'];
  return [
    'Get everything on the parts list together. Take the sharp edges off what you made, and blow the chips and dust out.',
    ...pins.map((p) => `Lock ${partName(model, p.owner)} to ${partName(model, p.other)} with ${p.count > 1 ? `${p.count} pins` : 'a pin'} Ø${mm(p.d)} × ${mm(p.length)} mm (${stockOf(p).label.toLowerCase()}) as they go on their shaft.`),
    box.shafts.length > 1 ? 'Put every shaft together by itself first, as on its own page.' : 'Put the shaft together, as on its own page.',
    belts.length ? 'Put each belt round its pulleys now. It has no joint, so it has to go in together with their shafts.' : null,
    below.length ? `Put the ${it} on the closed side of the box, with ${list(below.map((s) => s.name))} on its ${on}, as on the page of that shaft. It sticks out, so stand the box on two blocks from here on.` : null,
    flipped ? `Put the ${it} on the lid, with ${list(onLid.map((s) => s.name))} on its ${on}, as on the page of that shaft. Lay the lid on two blocks with the ${it} hanging down between them. Build everything up on it from here.` : null,
    split ? `Lay the ${low} down with its flat face up, and put something under it so that it lies steady.` : flipped ? null : box.open ? 'Put the shafts in the frame that holds them, at the places in the table of shafts.' : 'Lay the box down on its closed side, with the open side up.',
    first.length ? `Slide ${list(first.map((r) => r.name))} in${through}, with the teeth to where the gear will be. ${first.length > 1 ? 'They have' : 'It has'} solid ends, so ${first.length > 1 ? 'they have' : 'it has'} to be there before the gears are.` : null,
    ...screwed.map((g) => `Screw ${g.node.name} to the ${wallName(box, g.screws.side)} with ${g.screws.count} screws M${g.screws.d}${g.screws.length ? ` × ${g.screws.length} mm` : g.screws.most ? ` of at most ${mm(g.screws.most)} mm` : ''}${g.screws.both ? `. They go through the wall and into the motor, so hold that against the outside, with the rim round its shaft in the big hole` : ', from the inside, with the nuts on the outside'}.`),
    held.length ? `Fix ${list(held.map((id) => partName(model, id)))} to the box so that ${held.length > 1 ? 'they cannot' : 'it cannot'} turn. This design does not say how: screws, a press fit or a printed key all do.` : null,
    ...(split ? motors : []).map((s) => (servo ? `Lay the servo in its place, with its case in the opening of the ${low}, its ears against the outside and ${s.name} on its arm. Put in the bolts that go through this half.` : `Lay the motor in its place, flat against the outside of the ${low}, with the rim round its shaft in the half-round hole and ${s.name} on its shaft. Put in the screws that go through this half, from the inside with a short key.`)),
    ...(conesLast ? [] : corners),
    box.open || !loose.length ? null : loose.length > 1 ? 'Lower the shafts in with their bearings, all of them a little at a time.' + (model.nodes.some((n) => ['mesh', 'internal'].includes(n.link) || n.kind === 'planetary') ? ' Turn them until the teeth drop in between each other.' : '') + ' Never force one.' : 'Lower the shaft in with its bearings.',
    ...(conesLast ? corners : []),
    ...cones.map(([a, b]) => { const [ca, cb] = [a, b].map((n) => geometryOf(model, n).cone); return `Look at the corner between ${partName(model, a.id)} and ${partName(model, b.id)}. The back of ${partName(model, a.id)} has to be ${mm(ca.back)} mm from the middle of the other shaft, and that of ${partName(model, b.id)} ${mm(cb.back)} mm. Put thin rings behind them until they turn with a little play and no more.`; }),
    ...worms.map(([a, b]) => { const [worm, wheel] = [a, b].map((n) => partName(model, n.id)); return `Turn ${worm} while it goes in, so that it screws itself in between the teeth of ${wheel}. The middle of ${wheel} has to be straight across from the shaft of ${worm}: colour the thread with a marker, turn it a few times, and see if the marks are in the middle of the teeth. If not, put thin rings on one side of the wheel.`; }),
    sets.length ? 'Turn the sun a little until all the planets drop in between the teeth of the ring. If one will not go, move that planet one tooth round.' : null,
    chains.length ? 'Lay each chain round its sprockets and close it with its joining link.' : null,
    above.length ? `Slide ${list(above.map((r) => r.name))} into the ${up}, teeth to where the gear will be. ${above.length > 1 ? 'They go' : 'It goes'} on together with it.` : null,
    box.racks.length > above.length ? `${later.length ? `Slide ${list(later.map((r) => r.name))} in${through}, teeth to the gear, and turn` : 'Turn'} the input until ${box.racks.length > 1 ? 'all the racks are' : `${box.racks[0].name} is`} half-way.${box.racks.length > 1 ? ' If one is further along than the others, take it out of the teeth and put it back one tooth over.' : ''}${servo ? ' The servo has to be in the middle of its travel then.' : stroke ? ' Then fit whatever stops the motor at each end, such as a switch. The motor has to be one that can go both ways.' : ''}` : null,
    way ? lineUp(model, way) : null,
    model.nodes.some(isShaped) ? 'Put the gears that are not round together so that the widest place of one is against the narrowest place of the next, as in the first drawing. One tooth off and they jam.' : null,
    slots.length ? `Slide ${list(slots.map((s) => s.name))} along until the chain or belt gives a little when you press on it, and no more. Then do up the nuts.` : null,
    oil?.fill && !pours ? `It needs oil once it is shut and standing up: ${oil.viscosity ? `ISO VG ${oil.viscosity}, ` : ''}about ${fmtNum(oil.fill.litres, 2)} litres, until it is ${fmtNum(oil.fill.depth, 3)} mm deep. Drill a hole with a plug at the top to pour it in. This design has none.` : oil?.fill ? `Pour in the oil: ${oil.viscosity ? `ISO VG ${oil.viscosity}, ` : ''}about ${fmtNum(oil.fill.litres, 2)} litres, until it is ${fmtNum(oil.fill.depth, 3)} mm deep.` : oil ? `Put ${oil.viscosity ? 'oil' : 'grease'} on all the teeth.` : null,
    onLid.length && !flipped ? `The ${it} goes on the lid, with ${list(onLid.map((s) => s.name))} on its ${on}. Turn one of the other shafts a little while you lower the lid, until the teeth drop in between each other.` : null,
    split ? `Wipe both flat faces clean${split.seal ? `, and lay the gasket on the ${low}` : oil?.fill ? ', and put a thin line of sealing paste all round, on the inside of the bolts' : ''}.${split.pins.length ? ` Push the ${split.pins.length > 1 ? 'pins' : 'pin'} into the ${low}.` : ''} Put the ${up} straight down over ${split.pins.length ? 'them' : 'it'}, and check that every bearing lies in its seat.` : null,
    split ? `Put in the ${split.bolts.length} bolts, M${split.d}${split.length ? ` × ${split.length} mm` : ''}, with a washer on both sides and a nut underneath. Do them all up loosely first and then tight, the ones beside the shafts before the ones at the corners.` : null,
    split && above.length ? `Turn the input until ${above.length > 1 ? 'those racks are' : `${above[0].name} is`} half-way. If the teeth do not drop in between each other, pull it back a little and try one tooth over.` : null,
    box.open || split ? null : `Put the ${flipped ? 'box over it' : 'lid on'} and press it down evenly${box.shafts.some((s) => !s.motor) ? ', so that every bearing goes into its hole straight' : ''}.` + (screws ? ` ${flipped ? 'Turn it over, and' : 'Then'} put in the ${screws.spots.length} screws, M${screws.d}${screws.length ? ` × ${screws.length} mm` : ''}. Do them all up loosely first and then tight, each time going to the one across. In a printed box they cut their own thread, so stop as soon as they are tight. In metal, cut the thread first.` : ` This design has no screws in the lid, so use clamps or glue${box.corner ? '' : ', or add some under Screws and feet'}.`),
    feet ? `Bolt it down by its feet with ${feet.holes.length} M${feet.d} bolts and a washer under each head. If it rocks before you tighten them, put something thin under the foot that is up, or the box bends and the shafts run stiff.` : null,
    servo ? 'Let the servo go slowly to one end, and then all the way back. It should sound the same everywhere. If it growls or stops, switch it off and look for what is in the way: a servo that cannot get where it wants to be gets hot.'
      : box.racks.length ? 'Turn the input by hand until the racks are at one end of their travel, and then all the way back. It should turn just as easily everywhere. A tight spot that keeps coming back is a burr on a tooth, or a bent shaft.' : turns > 0 && turns < 1000 ? `Turn the input round ${turns === 1 ? 'once' : `${turns} times`} by hand, so that the output goes round at least once. It should turn just as easily all the way. A tight spot that keeps coming back is a burr on a tooth, or a bent shaft.` : 'Turn the input by hand. It should turn just as easily all the way.',
    `Then let it run${stroke ? ' back and forth' : ''} without a load for ten minutes, and feel the walls beside each shaft. Warm is fine. Too hot to keep your hand on is not.`,
  ].filter(Boolean);
}

function upkeepBlocks({ upkeep }) {
  const { oil, wear, rows, year } = upkeep;
  return [
    oil ? facts([
      oil.viscosity ? ['Oil', `ISO VG ${oil.viscosity}`] : null,
      oil.fill ? ['Fill to', `${fmtNum(oil.fill.depth, 3)} mm deep`] : null,
      oil.fill ? ['That is about', `${fmtNum(oil.fill.litres, 2)} litres`] : null,
    ]) : null,
    grid([['what', 'What'], ['when', 'When'], ['why', 'Why']], rows.map((row) => ({ what: row.what, when: howOften(row), why: row.why }))),
    ...wear.map((w) => text(`${w.small.name} and ${w.big.name}: ${w.text}`)),
    text(`Counted over ${fmtNum(year, 3)} running hours a year. Bearing lives are worked out. The oil times are rules of thumb: check them with whoever sells you the oil.`),
  ].filter((b) => b && b.rows?.length !== 0);
}

/* ---------------------------------------------------------------- the lot -- */

/**
 * @param {object} work from js/bench.js, and `own: true` for a shaft on its own
 * @param {{scope?: string, id?: string}} options
 */
export function reportOf(work, { scope = 'all', id = null } = {}) {
  const { model, box, result, strength, parts, problems } = work;
  const gears = gearSheets(work);
  const racks = rackSheets(work);
  const shafts = shaftSheets(work);
  const gearPage = (sheet) => ({ id: `gear-${sheet.ids[0]}`, title: sheet.long ? sheet.names.join(' + ') : sheet.names[0], also: sheet.long ? 0 : sheet.names.length - 1, level: 2, sheet, blocks: gearBlocks(work, sheet) });
  const rackPage = (sheet) => ({ id: `rack-${sheet.ids[0]}`, title: sheet.names[0], also: sheet.names.length - 1, level: 2, rack: sheet.rack, blocks: rackBlocks(work, sheet) });
  const shaftPage = (sheet) => ({ id: `shaft-${sheet.shaft.id}`, title: `Shaft ${sheet.names[0]}`, also: sheet.names.length - 1, level: 2, shaft: sheet.shaft, blocks: shaftBlocks(work, sheet) });

  if (scope !== 'all') {
    const own = gears.find((s) => s.ids.includes(id)) ?? gears.find((s) => s.ids[0]?.startsWith(`${id}.`)) ?? gears[0];
    const on = scope === 'pair' ? shafts.find((s) => s.shaft.gearIds.some((g) => g === id) || s.shaft.gearIds.some((g) => own.ids.includes(g))) : null;
    return { title: own.names[0], front: null, chapters: [gearPage(own), on && shaftPage(on), ...(on ? racks.filter((s) => own.ids.includes(s.rack.parent)).map(rackPage) : [])].filter(Boolean).map((c) => ({ ...c, level: 1 })) };
  }

  const output = outputBody(model, result);
  const stroke = strokeOf(model, result.speeds);
  const moves = movesOf(model, work.layout, result.speeds).filter((m) => m.goes && !m.error);
  const swing = moves.find((m) => m.swings);
  const goes = output && moveOn(moves, output.id);
  const input = result.bodies.find((b) => b.id === result.referenceId);
  const open = problems.filter((p) => p.level !== 'info').length;
  const partRows = (make) => parts.filter((p) => !!p.make === make);
  const partGrid = (rows) => grid([['nr', 'Nr', 1], ['count', 'Count', 1], ['name', 'Part'], ['size', 'Size'], ['material', 'Material']], rows);
  return {
    title: 'Gearbox',
    front: {
      facts: [
        input ? ['In', `${fmtNum(input.rpm, 4)} rpm`] : null,
        output && Number.isFinite(output.rpm) ? ['Out', `${fmtNum(Math.abs(output.rpm), 4)} rpm${goes ? ` while it moves, ${goes.swings ? 'there and back' : 'in steps'}` : `, ${fmtDirection(output.rpm)}`}`] : null,
        output?.ratio ? ['Ratio', fmtRatio(output.ratio)] : null,
        output?.torque ? ['Turning force out', `${fmtNum(Math.abs(output.torque), 4)} N·m from ${fmtNum(model.inputTorque, 3)} N·m in`] : null,
        swing ? ['Goes back and forth', `${partName(model, swing.on[0])}, ${fmtNum(turnsPerMove(swing, result.speeds[swing.on[0]]), 3)} of a turn, ${fmtNum((60 * swing.beats) / swing.cycle, 3)} times a minute. The input keeps turning one way`] : null,
        stroke?.servo ? ['The servo turns', `${fmtNum(stroke.servo.angle, 4)}° in ${fmtNum(stroke.seconds, 3)} s, and then the other way${stroke.racks.map((r) => `. ${r.name} goes ${mm(r.moves)} mm`).join('')}`] : null,
        stroke && !stroke.servo ? ['Goes back and forth', `${mm(stroke.racks.find((r) => r.id === stroke.limit).travel)} mm in ${fmtNum(stroke.seconds, 3)} s${input ? `, ${fmtNum(turnsPerStroke(stroke, input.rpm), 3)} turns of the input` : ''}, and then the other way`] : null,
        strength.maxInputTorque ? ['Can take', `${fmtNum(strength.maxInputTorque, 3)} N·m in`] : null,
        [box.open ? 'Over everything' : 'Outside', `${Math.round(box.size.length)} × ${Math.round(box.size.height)} × ${Math.round(box.size.width)} mm`],
        ['Shafts', String(box.shafts.length)],
        ['To look at first', open ? `${open} ${open === 1 ? 'thing' : 'things'}, on the page about the gearbox` : 'Nothing'],
      ].filter(Boolean),
    },
    chapters: [
      { id: 'gearbox', title: 'The gearbox', level: 1, blocks: gearboxBlocks(work) },
      ...gears.map(gearPage),
      ...racks.map(rackPage),
      ...shafts.map(shaftPage),
      { id: 'build', title: 'Putting it together', level: 1, blocks: [steps(buildSteps(work))] },
      {
        id: 'parts', title: 'Parts list', level: 1, blocks: [
          head('To make'), partGrid(partRows(true)),
          ...(partRows(false).length ? [head('To buy'), partGrid(partRows(false))] : []),
          text('Sizes in millimetres. Parts that are the same share a line.'),
        ],
      },
      { id: 'upkeep', title: 'Oil and upkeep', level: 1, blocks: upkeepBlocks(work) },
    ],
  };
}

/* -------------------------------------------------------------- appendix -- */

/** The same explanation for several gears is printed once, with the sums of all of them under it. */
export function mergeExplained(items) {
  const byTitle = new Map();
  for (const { about, spec } of items) {
    if (!spec || spec.screen) continue;
    if (!byTitle.has(spec.title)) byTitle.set(spec.title, { ...spec, worked: [] });
    const { worked } = byTitle.get(spec.title);
    if (spec.worked && !worked.some((w) => w.text === spec.worked)) worked.push({ about, text: spec.worked });
  }
  return [...byTitle.values()];
}

export const SYMBOLS = Object.freeze([
  ['z', 'number of teeth', ''], ['m', 'module: pitch diameter for every tooth', 'mm'], ['α', 'pressure angle: how steeply the teeth push', '°'], ['β', 'slant of the teeth', '°'],
  ['x', 'profile shift: how far out the cutter was held, in modules', ''], ['d', 'pitch diameter, the circle that rolls', 'mm'], ['d_a, d_f', 'over the tips, and at the roots', 'mm'],
  ['d_b', 'base circle, where the curve of the tooth starts', 'mm'], ['p', 'pitch: from one tooth to the next, along the circle', 'mm'], ['a', 'distance between two shafts', 'mm'],
  ['b', 'width of the teeth', 'mm'], ['i', 'ratio: speed in ÷ speed out', ''], ['n', 'speed', 'rpm'], ['v', 'speed of the rim, or of rubbing', 'm/s'], ['T', 'torque: turning force', 'N·m'],
  ['P', 'power; in bearing life, the load on the bearing', 'W, N'], ['F', 'force', 'N'], ['M', 'bending in a shaft', 'N·m'], ['σ', 'stress: force on every square millimetre', 'MPa'],
  ['Y', 'how strong the shape of a tooth is', ''], ['K_v', 'allowance for speed', ''], ['Z_E, Z_H', 'how much the materials and the tooth shape matter when two teeth press together', ''],
  ['C', 'load a bearing is rated for', 'N'], ['L₁₀', 'what nine bearings out of ten reach', 'million turns'],
].map(([sign, means, unit]) => ({ sign, means, unit })));

/** Only what js/ really follows. README.md, under Accuracy, says how closely. */
export const SOURCES = Object.freeze([
  ['Shape of the teeth', 'ISO 53 basic rack, module sizes from ISO 54'],
  ['Teeth bending', 'the Lewis equation, with 6.1 / (6.1 + v) for speed after Barth'],
  ['Teeth pitting', 'Hertz, in the form ISO 6336 uses, without most of its factors'],
  ['Planetary sets', 'the Willis equation'],
  ['Keys and splines', 'DIN 6885 and DIN 5463'],
  ['Pins', 'DIN 6325 sizes'],
  ['Shafts', 'bending and twisting added up as equivalent stress (von Mises)'],
  ['Bearing life', 'ISO 281, the basic L₁₀ life'],
  ['Chains', 'ISO 606 sizes'],
].map(([what, from]) => ({ what, from })));

/** The judgements in it, as they stand for this train. */
export function assumptionsOf(model) {
  const f = factorsOf(model);
  const worm = model.nodes.some((n) => n.link === 'worm');
  return [
    ['Safety margin on the teeth', fmtNum(f.margin, 3)],
    ['A gear bent both ways may carry', `${fmtNum(f.idler, 3)} × the rest`],
    ['Shafts are sized for a twist of', `${fmtNum(f.twist, 3)} MPa`],
    ['Bending and twisting together up to', `${fmtNum(f.bend, 3)} MPa`],
    ['Lost to friction', `${worm ? 'only in the worm' : 'nothing'}: a real pair ${worm ? 'of ordinary gears ' : ''}loses 1 to 2%`],
    ...(worm ? [['Friction of the worm', f.friction ? fmtNum(f.friction, 3) : 'by the materials and the speed: AGMA 6034 for oiled metal, an estimate for plastic']] : []),
  ];
}
