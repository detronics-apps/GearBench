/**
 * The box around the gears: shafts, bearings and the enclosure. Pure.
 *
 * The side view answers "do these mesh?". This answers the next question —
 * "what do I have to build?" — and it needs the third dimension. Gears that
 * mesh share a plane; gears on one shaft sit in different planes, side by side
 * along it. So the width of a gearbox is its planes stacked up, and that is the
 * part a flat drawing of a gear train hides completely.
 *
 * Coordinates: x and y as in layout.js. **z runs along the shafts, towards
 * whoever is looking at the side view.** Seen from above, that makes small z the
 * far edge — the *top* of the box in the top view — and large z the bottom.
 *
 * Everything that sets the outside size — gears, clearance, wall, the gap
 * between planes — scales with the train. That is what makes "fit it into
 * 100 mm" one division rather than a search. Bearings come in fixed sizes, so
 * they are fitted afterwards and checked rather than allowed to set the size.
 */

import {
  nodeById, geometryOf, gearSpec, planetarySpec, widthOf, rowsOf, faceOf, materialIdOf, handOf, BEARING_SERIES, SHAFT_EXITS,
  shaftIdOf, sprocketsBeside, scaleTrain, setGroup, updateNode, updateShaft, solveTrain, stepsFromInput, isLoose, turnsWith, bodyOf, parentBodyOf, missesTeeth, isShaped, tipOf, sideOf, mateOf, MODEL_VERSION, wormPush, wheelsOn,
} from './train.js';
import { MEMBERS, ringMount, partById, partName, sidesOf, throughOf, torquesOf, buildOf, discGeometry, carrierProblems, sideProblems as setProblems, setStrength, setFix } from './stages.js';
import { layoutTrain, besideWorm } from './layout.js';
import { boreProblems, boreOutline, resolveBore, cornersOf, flatsOf, HEX_BARS, HEX_PLAY } from './bore.js';
import { rimRadius } from './involute.js';
import { grooveOf } from './gearmath.js';
import { flangeSteps } from './pulley.js';
import { wrapOutline, standOn, cutOut } from './wrap.js';
import { racksOf, opening, crossed, SLIDE, strokeOf } from './rack.js';
import { swungBy, setGone } from './halves.js';
import { mountOf, mountProblems, screwOver, LENGTHS } from './mount.js';
import { trainPhases } from './phase.js';
import { layShaft, partLabel } from './shaft.js';
import { motorOf, layMotor, motorRoom, motorProblems, noScrew, wordFor, HOLD } from './motor.js';
import { pocketIn } from './servo.js';
import { bandsOf } from './loop.js';
import { nearestTo } from './clash.js';
import { roomOn, sideProblems, nameOf as named, dowelTorque, pinLengths, pinLength, stockOf, PIN_PLAY } from './holes.js';
import { sidesOf as cornersOfTrain, foldBox, unfoldBox, blockedEnds, cornerProblems, shutBy, wallsAt, heldOnce } from './corner.js';
import { toothCapacity, meshForces, shaftForTorque, factorsOf } from './strength.js';

/* ------------------------------------------------------------ bearings -- */

/**
 * Ordinary deep-groove ball bearing sizes: bore, then outside × width for each
 * weight. Real, stocked sizes, but only sizes — which bearing to order depends
 * on speed, load and life, and that is a catalogue's job.
 */
export const BEARINGS = Object.freeze([
  [3, [8, 3], [10, 4], [13, 5]], [4, [11, 4], [13, 5], [16, 5]], [5, [13, 4], [16, 5], [19, 6]],
  [6, [15, 5], [19, 6], [22, 7]], [8, [19, 6], [22, 7], [28, 9]], [10, [22, 6], [26, 8], [30, 9]],
  [12, [24, 6], [28, 8], [32, 10]], [15, [28, 7], [32, 9], [35, 11]], [17, [30, 7], [35, 10], [40, 12]],
  [20, [37, 9], [42, 12], [47, 14]], [25, [42, 9], [47, 12], [52, 15]], [30, [47, 9], [55, 13], [62, 16]],
  [35, [55, 10], [62, 14], [72, 17]], [40, [62, 12], [68, 15], [80, 18]], [45, [68, 12], [75, 16], [85, 19]],
  [50, [72, 12], [80, 16], [90, 20]], [55, [80, 13], [90, 18], [100, 21]], [60, [85, 13], [95, 18], [110, 22]],
  [65, [90, 13], [100, 18], [120, 23]], [70, [100, 16], [110, 20], [125, 24]], [75, [105, 16], [115, 20], [130, 25]],
  [80, [110, 16], [125, 22], [140, 26]], [85, [120, 18], [130, 22], [150, 28]], [90, [125, 18], [140, 24], [160, 30]],
  [95, [130, 18], [145, 24], [170, 32]], [100, [140, 20], [150, 24], [180, 34]],
]);
/**
 * What those bearings are rated to carry, kN, in the same order: light,
 * standard, heavy. ISO 281 dynamic ratings as the big makers print them, taking
 * the lower one where they differ. Indicative: the box a bearing comes in wins.
 */
const RATINGS = {
  3: [0.56, 0.54, 1.3], 4: [0.72, 0.94, 1.11], 5: [1.08, 1.14, 2.34], 6: [1.24, 2.34, 3.3], 8: [1.46, 3.45, 4.57],
  10: [2.7, 4.75, 5.4], 12: [2.89, 5.4, 7.28], 15: [4.03, 5.85, 8.06], 17: [4.62, 6.05, 9.95], 20: [6.37, 9.95, 13.5],
  25: [6.63, 11.9, 14.8], 30: [7.28, 13.8, 20.3], 35: [9.56, 16.8, 27], 40: [13.8, 17.8, 32.5], 45: [14, 22.1, 35.1],
  50: [14.6, 22.9, 37.1], 55: [16.5, 29.6, 46.2], 60: [16.5, 30.7, 55.3], 65: [17.4, 31.9, 58.5], 70: [23.8, 39.7, 63.7],
  75: [24.2, 41.6, 68.9], 80: [25.1, 49.4, 72.8], 85: [31.9, 52, 87.1], 90: [33.2, 60.5, 101], 95: [33.8, 63.7, 114],
  100: [42.3, 63.7, 127],
};

/**
 * Plain bushes: hole, then outside × length. Common sizes of oil-soaked bronze
 * bush; the longer ones carry more. Indicative, like the bearings above.
 */
const BUSHES = Object.freeze({
  3: [6, 4], 4: [8, 4], 5: [9, 5], 6: [10, 6], 8: [12, 8], 10: [16, 8], 12: [18, 10], 15: [21, 12], 17: [23, 14],
  20: [26, 16], 25: [32, 20], 30: [38, 24], 35: [45, 28], 40: [50, 30], 45: [55, 35], 50: [60, 40], 55: [65, 45],
  60: [75, 50], 65: [80, 50], 70: [85, 55], 75: [90, 60], 80: [95, 60], 85: [100, 65], 90: [110, 70], 95: [115, 75], 100: [120, 80],
});
/** The outside of a bush that turns on a shaft of any size: as thick as the stocked one nearest above it. */
export function bushOn(d) {
  const bore = Object.keys(BUSHES).map(Number).find((b) => b >= d - 1e-9) ?? 100;
  return d + BUSHES[bore][0] - bore;
}
/** Threads a nut can be bought for. */
const THREADS = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 30, 36, 42, 48, 56, 64, 72, 80, 90, 100];

export const BEARING_LABEL = { light: 'Light', standard: 'Standard', heavy: 'Heavy', none: 'None' };

/**
 * The bearing that goes on a shaft: the biggest hole that fits it. With `step`
 * it has to be smaller than the shaft, so there is an edge for it to sit against.
 */
export function bearingFor(shaftD, series = 'standard', step = false) {
  if (series === 'none') return null;
  const fits = (size) => size <= shaftD + (step ? -1e-9 : 1e-9);
  if (series === 'press') {
    // It stands still, so there is no bearing: just a hole it is pressed into.
    const d = step ? [...BEARINGS].reverse().find(([bore]) => fits(bore))?.[0] ?? shaftD : shaftD;
    return { series, kind: 'press', d, D: d, B: 0, C: null, exact: d === shaftD };
  }
  if (series === 'slot' || series === 'bolt') {
    // The end of the shaft is a bolt: through the wall, with a nut outside it.
    const d = [...THREADS].reverse().find(fits) ?? THREADS[0];
    return { series, kind: series, d, D: d + 0.5, B: 0, C: null, exact: d === shaftD };
  }
  const row = [...BEARINGS].reverse().find(([bore]) => fits(bore)) || BEARINGS[0];
  if (series === 'bush') {
    const [D, B] = BUSHES[row[0]];
    return { series, kind: 'bush', d: row[0], D, B, C: null, exact: Math.abs(row[0] - shaftD) < 1e-9 };
  }
  const weight = Math.max(0, BEARING_SERIES.indexOf(series));
  const [D, B] = row[1 + weight];
  return { series, d: row[0], D, B, C: RATINGS[row[0]][weight] * 1000, exact: Math.abs(row[0] - shaftD) < 1e-9 };
}

/* -------------------------------------------------------------- shafts -- */

export { shaftIdOf };

/**
 * Every shaft, with what it does and how big it is.
 *
 * Roles follow from the train until somebody says otherwise. A driven shaft is
 * the input and comes in from the bottom; one that passes the drive on is an
 * idler and stays inside; one at the end of the line is an output and leaves by
 * the top. That makes one-in, two-out-the-other-side what you get by simply
 * adding a second gear.
 */
export function shaftsOf(model, result = null) {
  const groups = shaftGroups(model);
  const driven = new Set(Object.keys(model.drives || {}).map((id) => shaftIdOf(model, id)));
  const feeds = new Set([...model.nodes, ...racksOf(model)]
    .filter((n) => n.parent && n.link !== 'shaft' && n.link !== 'tension')
    .map((n) => shaftIdOf(model, n.parent)));
  // The second half gear works inside the box, and so does the second gear in a half ring.
  for (const n of model.nodes.filter((x) => x.also)) feeds.add(shaftIdOf(model, n.link === 'internal' ? n.also : n.id));

  const together = turnsWith(model);

  const drafts = [...groups].map(([id, gears]) => {
    const setting = model.shafts?.[id] || {};
    // A planetary set shuts off the side it is on: past the sun is the carrier, and past the carrier the sun.
    const members = gears.filter((g) => g.of).map((g) => ({ set: nodeById(model, g.of), member: g.member }));
    const shut = { top: false, bottom: false };
    for (const { set, member } of members) shut[sidesOf(model, set)[member] === 'top' ? 'bottom' : 'top'] = true;
    // So does a corner: past the crossing is the shaft that it turns the drive to.
    const corners = shutBy(model, gears);
    for (const side of corners) shut[side] = true;
    const floats = shut.top && shut.bottom;
    const open = shut.top ? 'bottom' : 'top';
    const fast = members.some(({ set, member }) => (model.grounds ?? []).includes(`${set.id}.${member}`));
    const inside = floats || fast || members.some(({ set, member }) => throughOf(model, set).from === member);
    // Not every gear on it has to turn with it. With none that does it is an axle, and stands still.
    const loose = gears.filter((g) => isLoose(model, g));
    const grip = gears.find((g) => !loose.includes(g));
    const turning = gears.filter((g) => grip && (together[g.id] === together[grip.id] || !loose.includes(g)));
    const isInput = driven.has(id);
    // Only a tensioner has any use for a slot, and it is what makes it adjustable.
    const slots = gears.length === 1 && gears[0].link === 'tension';
    // A shaft that no gear is fixed to has no need to turn, so it needs no bearings either.
    // A motor has bearings of its own, and its own shaft goes straight into the gears.
    const canMotor = isInput && grip && !slots && !floats && !fast;
    const motor = canMotor ? motorOf(setting.motor) : null;
    if (motor) motor.side = members.length || corners.length ? open : setting.exit === 'top' ? 'top' : 'bottom';
    if (motor?.servo) Object.assign(motor, armOn(model, gears.filter((g) => !loose.includes(g)), motor, result));
    const cannot = (setting.bearing === 'slot' && !slots) || (['press', 'bolt'].includes(setting.bearing) && grip);
    const series = motor ? 'motor' : floats || fast ? 'none' : (!cannot && setting.bearing) || (slots ? 'slot' : grip ? 'standard' : 'press');
    const still = ['slot', 'press', 'bolt'].includes(series);
    const auto = isInput ? 'bottom' : !grip || feeds.has(id) || gears.some((g) => g.link === 'tension') ? 'none' : 'top';
    const exit = motor ? motor.side : still ? 'none'
      : members.length ? (floats || fast || setting.exit === 'none' || (!setting.exit && !isInput && (inside || feeds.has(id))) ? 'none' : open)
        : corners.length ? (setting.exit === 'none' || (!setting.exit && !isInput && feeds.has(id)) ? 'none' : open)
          : SHAFT_EXITS.includes(setting.exit) ? setting.exit : auto;
    const body = result?.bodies.find((b) => turning.some((g) => g.id === b.id));
    const twist = (list) => Math.max(...(result?.bodies ?? []).filter((b) => list.some((g) => g.id === b.id)).map((b) => Math.abs(b.torque ?? 0)), 0);
    // What stands still still has to hold on: a held sun is twisted as hard as the others push.
    const kept = fast && members.length ? torquesOf(model, members[0].set, result)?.[members[0].member] : null;
    const torque = !grip ? 0 : Number.isFinite(body?.torque) ? Math.abs(body.torque) : Number.isFinite(kept) ? Math.abs(kept) : null;
    // One gear with a hexagonal hole makes the whole shaft a hexagon.
    const hex = still || motor || !gears.some((g) => g.link !== 'internal' && g.fix?.type === 'hex' && !loose.includes(g)) ? null
      : setting.hex === 'cut' ? 'cut' : 'bar';
    // Its ends have to be turned round for the bearings, so they are always a step down.
    // One that floats between two sets has no bearings, so nothing to step down for.
    const step = !floats && !motor && ((setting.ends ?? (series === 'press' ? 'straight' : 'stepped')) !== 'straight' || !!hex);
    // An axle is not twisted, only bent, but the harder its gears work the thicker it has to be.
    const alone = motor?.d ?? suggestedShaft(body?.stands ? Math.abs(body.stands) : grip ? torque : twist(gears), step, factorsOf(model).twist, hex);
    return { gears, alone, motor, finish: (suggested, given) => {
    // The smallest bearing is 3 mm, and it has to go on over the corners.
    const d = motor?.d ?? (hex ? null : given) ?? Math.max(hex ? { bar: 4, cut: 5 }[hex] : 0, setting.d || suggested);
    // What a loose gear has to go over: the corners of a hexagon and the teeth of a spline too.
    const thick = Math.max(d, hex ? cornersOf(flatsOf(d, hex)) : 0, ...gears.filter((g) => !motor && g.fix?.type === 'spline' && !loose.includes(g)).map((g) => resolveBore(boreSpecOf(g, { d })).majorDiameter || 0));
    return {
      id,
      name: gears.map((g) => g.name || g.id).join(' + '),
      gearIds: gears.map((g) => g.id),
      role: isInput ? 'input' : exit === 'none' ? 'idler' : 'output',
      exit,
      exitAuto: !setting.exit,
      rpm: grip ? body?.rpm ?? null : 0,
      loose: loose.map((g) => g.id),
      turning: turning.map((g) => g.id),
      axle: !grip,
      thick,
      torque,
      d,
      suggested,
      // Thicker than it needs to be, because a gear on it is the same as one that works harder.
      alike: !motor && (given ? d > alone : suggested > alone),
      dAuto: !setting.d,
      motor, canMotor,
      hex,
      flats: hex ? flatsOf(d, hex) : null,
      bearing: motor ? { series, kind: 'motor', d, D: motor.hole, B: 0, C: null, exact: true } : bearingFor(hex ? flatsOf(d, hex) : d, series, step),
      bearingSeries: series,
      slots,
      // Clamped in its slot, or fixed in the wall, so it stands still and the wheel turns on it.
      still,
      // Which sides a planetary set shuts off, whether that is both, and whether it is held.
      shut, floats, fast, cornered: corners.length > 0, members: members.map(({ set, member }) => ({ setId: set.id, member })),
      settings: setting,
    };
    } };
  });
  // Gears that are the same have the same hole, so their shafts all go by the one that works hardest,
  // or by the motor if one of them sits on that. There is no choosing how thick a motor's shaft is.
  const sizes = drafts.map((x) => x.alone);
  const given = drafts.map((x) => x.motor?.d ?? null);
  const words = [...new Set(model.nodes.map((n) => n.same).filter(Boolean))]
    .map((word) => drafts.flatMap((x, i) => (x.gears.some((g) => g.same === word) ? [i] : [])));
  for (let moved = true; moved;) {
    moved = false;
    for (const on of words) {
      const most = Math.max(...on.map((i) => sizes[i]));
      const own = on.map((i) => given[i]).find(Boolean);
      for (const i of on) if (sizes[i] < most || (own && !given[i])) { sizes[i] = most; given[i] ??= own ?? null; moved = true; }
    }
  }
  return drafts.map((x, i) => x.finish(sizes[i], given[i]));
}

/**
 * A shaft that carries the torque, in sizes bearings come in. The torque leaves
 * by the thin end, so with a step down it is the end that has to be big enough,
 * and the middle is the next size up. A hexagon is picked from the bars there are.
 */
export function suggestedShaft(torque, step = true, tau = undefined, hex = null) {
  if (torque === null) return hex === 'cut' ? 12 : 10;
  const wanted = shaftForTorque(torque, tau);
  if (hex) {
    const bars = hex === 'cut' ? BEARINGS.map(([bore]) => bore).filter((bore) => bore >= 5) : HEX_BARS;
    return bars.find((bar) => bearingFor(flatsOf(bar, hex), 'standard', true).d >= wanted - 1e-9) ?? Math.ceil((wanted * 1.3) / 10) * 10;
  }
  const i = BEARINGS.findIndex(([bore]) => bore >= wanted - 1e-9);
  const row = BEARINGS[i < 0 ? -1 : i + (step ? 1 : 0)];
  return row ? row[0] : Math.ceil(wanted / 10) * 10 + (step ? 10 : 0);
}

/** Which of the gears on a servo sits on its arm, and the hollow for that arm in it. */
function armOn(model, gears, motor, result) {
  // The one closest to it. Only with more than one is there anything to work out.
  const planes = gears.length > 1 ? layoutTrain(model).planes : {};
  const at = (g) => (planes[g.of ?? g.id] ?? 0) * (motor.side === 'bottom' ? 1 : -1);
  const node = gears.reduce((best, g) => (at(g) > at(best) ? g : best));
  const room = (r, width) => ({ on: node.id, pocket: pocketIn(motor, { r, width }) });
  if (node.member === 'carrier') {
    // The pins of the planets are round the arm.
    const build = buildOf(model, nodeById(model, node.of), result);
    return room(build.arm - build.pin.d / 2, build.disc.z1 - build.disc.z0);
  }
  const geometry = geometryOf(model, node);
  return room(geometry.internal ? 0 : geometry.core ?? geometry.rf, widthOf(model, node.of ? nodeById(model, node.of) : node));
}

/** Gears that are meant to be the same, one of them on a motor that needs another hole. */
function unlikeHoles(model, shafts) {
  const hole = (node) => JSON.stringify(boreOutline(boreSpecOf(node, shaftOf(shafts, node.id))));
  return shafts.filter((s) => s.motor).flatMap((s) => s.gearIds.map((id) => nodeById(model, id)).filter((n) => n?.same)).flatMap((n) => {
    const others = model.nodes.filter((o) => o.same === n.same && hole(o) !== hole(n));
    return others.length ? [{ level: 'info', text: `${n.name || n.id} sits on a ${wordFor(shaftOf(shafts, n.id).motor)}, so its hole is not the same as in ${others.map((o) => o.name || o.id).join(', ')}. Everything else about them is.` }] : [];
  });
}

/** The shaft something is on. A whole planetary set has more than one, and then it is the one the drive leaves by. */
export const shaftOf = (shafts, nodeId) => shafts.find((s) => s.gearIds.includes(nodeId))
  || [...shafts].filter((s) => s.members?.some((m) => m.setId === nodeId)).sort((a, b) => (b.role === 'output') - (a.role === 'output'))[0] || null;

/** What is on each shaft, by the name of the shaft. A held ring or carrier is fixed to the wall, so it needs none. */
export function shaftGroups(model) {
  const groups = new Map();
  const put = (part) => {
    const id = shaftIdOf(model, part.id);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(part);
  };
  for (const node of model.nodes) {
    if (node.kind !== 'planetary') { put(node); continue; }
    for (const member of MEMBERS) {
      const id = `${node.id}.${member}`;
      const used = model.nodes.some((n) => (n.parent === node.id && parentBodyOf(model, n) === id) || (n === node && n.parent && bodyOf(model, n) === id));
      if (member === 'sun' || used || !(model.grounds ?? []).includes(id)) put(partById(model, id));
    }
  }
  return groups;
}

/**
 * How one gear is fixed to its shaft, in the form js/bore.js takes. The hole is
 * the shaft's size, because that is what goes through it; the fixing is the
 * gear's own.
 */
export function boreSpecOf(node, shaft) {
  // It turns on a bush, so its hole is as big as the outside of that.
  if (shaft?.still || shaft?.loose?.includes(node?.id)) return { type: 'plain', diameter: bushOn(shaft.thick ?? shaft.d), slotWidth: 0, slotDepth: 0, count: 0, majorDiameter: 0 };
  const fix = node?.fix || {};
  if (shaft?.motor) {
    // It has to fit the shaft the motor comes with. The flat is used unless somebody asks for a round hole.
    const { d, flat, servo, on, pocket } = shaft.motor;
    // A servo turns the gear with the arm on its shaft. The hole is for the screw of that arm.
    if (servo) return { type: 'plain', diameter: servo.arm.hole, slotWidth: 0, slotDepth: 0, count: 0, majorDiameter: 0, ...(pocket && on === node.id ? { pocket } : {}) };
    const flatted = flat && fix.type !== 'plain';
    return { type: flatted ? 'flat' : 'plain', diameter: d, slotWidth: 0, slotDepth: flatted ? d - flat : 0, count: 0, majorDiameter: 0, ...(flatted ? { play: fix.play ?? HEX_PLAY } : {}) };
  }
  return {
    type: fix.type || 'plain',
    diameter: shaft?.d ?? 10,
    slotWidth: fix.slotWidth || 0,
    slotDepth: fix.slotDepth || 0,
    count: fix.count || 0,
    majorDiameter: fix.major || 0,
    ...(fix.type === 'hex' ? { cut: shaft?.hex === 'cut' } : {}),
    ...(['hex', 'flat'].includes(fix.type) ? { play: fix.play ?? HEX_PLAY } : {}),
  };
}

/* ------------------------------------------------------------- outline -- */

/**
 * The outline of several overlapping rectangles, as closed loops of points.
 *
 * Cut the plane along every rectangle edge, mark the cells that are inside any
 * rectangle, and walk the edges between a marked cell and an unmarked one. That
 * is the shrink-wrapped box: the overlaps vanish because no edge there has an
 * outside.
 *
 * @param {Array<{x0,x1,y0,y1}>} rects
 * @returns {Array<Array<{x,y}>>}
 */
export function unionOutline(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y0, r.y1]))].sort((a, b) => a - b);
  const inside = (i, j) => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1
    && rects.some((r) => r.x0 <= xs[i] && r.x1 >= xs[i + 1] && r.y0 <= ys[j] && r.y1 >= ys[j + 1]);

  // Directed edges, inside always on the left, so they can only join one way.
  const next = new Map();
  const edge = (a, b, c, d) => {
    const key = `${a},${b}`;
    if (!next.has(key)) next.set(key, []);
    next.get(key).push([c, d]);
  };
  for (let i = 0; i < xs.length - 1; i += 1) {
    for (let j = 0; j < ys.length - 1; j += 1) {
      if (!inside(i, j)) continue;
      if (!inside(i, j - 1)) edge(i, j, i + 1, j);
      if (!inside(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
      if (!inside(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
      if (!inside(i - 1, j)) edge(i, j + 1, i, j);
    }
  }

  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [];
    let at = start;
    do {
      const [i, j] = at.split(',').map(Number);
      loop.push({ x: xs[i], y: ys[j] });
      const ends = next.get(at);
      const end = ends.pop();
      if (!ends.length) next.delete(at);
      at = end.join(',');
    } while (at !== start);
    // Drop the points that lie along a straight wall.
    loops.push(loop.filter((p, k) => {
      const a = loop[(k + loop.length - 1) % loop.length];
      const b = loop[(k + 1) % loop.length];
      return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
    }));
  }
  return loops;
}

const grown = (r, by) => ({
  x0: r.x0 - by, x1: r.x1 + by, y0: r.y0 - by, y1: r.y1 + by, z0: r.z0 - by, z1: r.z1 + by,
});
const spanning = (list) => ({
  x0: Math.min(...list.map((r) => r.x0)), x1: Math.max(...list.map((r) => r.x1)),
  y0: Math.min(...list.map((r) => r.y0)), y1: Math.max(...list.map((r) => r.y1)),
  z0: Math.min(...list.map((r) => r.z0)), z1: Math.max(...list.map((r) => r.z1)),
});

/* ------------------------------------------------------------- the box -- */

/** How thick the bottom of a ring is, where its shaft is fixed to it. */
export const cupFloor = (clearance) => Math.min(4, clearance * 0.4);

/**
 * The whole gearbox, worked out from the train.
 *
 * `rooms` are the hollows the gears turn in. A rectangular box has one, sized
 * by the widest and longest thing in it. A shrink-wrapped one has a room per
 * set of meshing gears, and where two sets share a shaft their rooms overlap
 * into one — which leaves about the same gap between gear and wall all round.
 *
 * From the side a shrink-wrapped box is round where the gears are round; see
 * js/wrap.js. Its rooms are the squares those curves fit in, which is all the
 * view from above can see of them.
 */
export function gearboxOf(model, layout, result = null) {
  const box = { mode: 'rect', clearance: 10, wall: 6, base: null, ...model.box };
  const { clearance, wall } = box;
  const gap = clearance / 2;
  const open = box.mode === 'none';
  const shafts = shaftsOf(model, result);

  const builds = Object.fromEntries(model.nodes.filter((n) => n.kind === 'planetary').map((n) => [n.id, buildOf(model, n, result)]));
  const planes = planesOf(model, layout, gap, builds);

  const gears = model.nodes.flatMap((node) => {
    if (node.kind === 'planetary') return partsOfSet(model, layout, node, builds[node.id], planes[layout.planes[node.id] ?? 0]);
    const first = layout.planes[node.id] ?? 0;
    // The middle of every row of teeth: one, or one for each belt.
    const rows = planes.slice(first, first + rowsOf(model, node)).map((plane) => (plane.z0 + plane.z1) / 2);
    const rowWidth = widthOf(model, node);
    const { x, y } = layout.positions[node.id];
    const r = layout.radii[node.id];
    const z0 = rows[0] - rowWidth / 2;
    const geometry = { ...geometryOf(model, node), ...(rows.length > 1 ? { rows: rows.map((z) => z - z0) } : {}) };
    return {
      id: node.id, node, geometry, x, y, r, rows, rowWidth, width: rowWidth + rows.at(-1) - rows[0],
      internal: !!geometry?.internal,
      z0, z1: rows.at(-1) + rowWidth / 2,
      x0: x - r, x1: x + r, y0: y - r, y1: y + r,
    };
  });
  const gearOf = (id) => gears.find((g) => g.id === id);
  const racks = racksOf(model).map((rack) => {
    const { z0, z1 } = gearOf(rack.parent);
    return { ...rack, place: layout.racks[rack.id], z0, z1, width: z1 - z0 };
  });

  const dowels = addSides(gears, shafts);

  // A set is everything joined by teeth or a belt; a shaft joins one to the next.
  const sets = [];
  for (const gear of gears) {
    const mates = sets.filter((set) => set.some((other) => joined(gear.node, other.node)));
    for (const set of mates) sets.splice(sets.indexOf(set), 1);
    sets.push([gear, ...mates.flat()]);
  }
  // Round a corner nothing is laid out flat any more, so there the box is always a rectangle.
  const corner = sidesOfBox(model, gears, shafts);
  const wrapped = box.mode === 'wrap' && !corner;
  for (const shaft of shafts.filter((s) => s.still)) {
    shaft.bearing = { ...shaft.bearing, B: wall };
    if (shaft.bearingSeries !== 'slot') continue;
    const [id] = shaft.gearIds;
    const loop = Object.values(layout.loops ?? {}).find((l) => l.tensioners[id]);
    const dir = loop?.tensioners[id].dir ?? { x: 0, y: 1 };
    // Two teeth of slack is more than a chain or belt stretches before it is worn out.
    shaft.slot = { dx: dir.x, dy: dir.y, width: shaft.bearing.D, travel: shaft.settings.travel || Math.max(4, Math.round(2 * (loop?.pitch ?? 5))) };
  }
  /** A gear with a rack needs room for the back of it. The ends go out through the wall. */
  const beforeRack = (g) => racks.filter((r) => r.parent === g.id).map(({ place: { at, far } }) => {
    const corners = [at(-g.r, 0), at(g.r, 0), at(g.r, far), at(-g.r, far)];
    const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)];
    return { ...g, r: far, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  /** The screws of a motor are put in from the inside, so the wall has to go round them. */
  const beforeMotor = (g) => {
    const shaft = !open && shafts.find((s) => s.motor && s.gearIds[0] === g.id);
    if (!shaft) return [];
    const { r, ...middle } = motorRoom(shaft.motor, clearance);
    const [x, y] = [g.x + middle.x, g.y + middle.y];
    return [{ ...g, x, y, r, x0: x - r, x1: x + r, y0: y - r, y1: y + r }];
  };
  /** A wheel in a slot needs room at both ends of it. */
  const placesOf = (set) => set.flatMap((g) => {
    const slot = shaftOf(shafts, g.id)?.slot;
    return [g, ...beforeRack(g), ...beforeMotor(g), ...(slot ? [-0.5, 0.5] : []).map((k) => {
      const [dx, dy] = [slot.dx * slot.travel * k, slot.dy * slot.travel * k];
      return { ...g, x: g.x + dx, y: g.y + dy, x0: g.x0 + dx, x1: g.x1 + dx, y0: g.y0 + dy, y1: g.y1 + dy };
    })];
  });
  const hollow = sets.map((set) => grown(spanning(placesOf(set)), clearance));
  // The arm of a servo decides how far from the wall its gear is, whatever gap was asked for. Other gears that are closer still keep clear of it.
  for (const { motor } of shafts.filter((s) => s.motor?.servo)) {
    const { z0, z1 } = gearOf(motor.on);
    const { reach } = motor.servo.arm;
    // A ring has a bottom that needs the whole gap.
    const least = gears.some((g) => g.internal) ? clearance : Math.min(clearance, 2);
    hollow.forEach((room, k) => {
      if (motor.side === 'bottom') room.z1 = Math.max(z1 + reach - wall, Math.max(...sets[k].map((g) => g.z1)) + least);
      else room.z0 = Math.min(z0 - reach + wall, Math.min(...sets[k].map((g) => g.z0)) - least);
    });
  }
  if (corner) {
    // One box round all of it, folded up. Then every side looks at that from its own direction.
    const own = (side) => spanning(hollow.filter((_, k) => sets[k][0].side === side.id));
    corner.inner = spanning(corner.sides.map((side) => foldBox(side.frame, own(side))));
    corner.outer = grown(corner.inner, wall);
    for (const side of corner.sides) Object.assign(side, { room: unfoldBox(side.frame, corner.inner), flat: own(side) });
    hollow.forEach((room, k) => { const { room: { z0, z1 } } = corner.sides.find((side) => side.id === sets[k][0].side); Object.assign(room, { z0, z1 }); });
  } else {
    // The two ends of the box are flat, so every room is as deep as the deepest and every shaft reaches the wall that is really there.
    const { z0: front, z1: back } = spanning(hollow);
    for (const room of hollow) Object.assign(room, { z0: front, z1: back });
  }
  // Where a shaft counts as passing through a room, whatever shape its wall is.
  const spans = wrapped ? hollow : [spanning(hollow)];
  const spansAt = ({ x, y, side }) => (corner ? [corner.sides.find((s) => s.id === side).room] : spans.filter((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1));
  for (const shaft of shafts) {
    const { x, y } = gearOf(shaft.gearIds[0]);
    Object.assign(shaft, { x, y });
    shaft.spans = spansAt(shaft);
  }
  for (const s of shafts) {
    const side = corner?.sides.find((it) => it.id === s.side);
    s.ends = wallsAt(side?.frame);
    // In a drawing of the shaft alone. One that stops at the corner is the same whichever wall it comes out of.
    if (side?.from) s.marks = s.cornered ? { [s.shut.top ? 'top' : 'bottom']: 'corner', [s.shut.top ? 'bottom' : 'top']: 'outside' } : s.ends;
  }
  const stuck = corner ? blockedEnds({ sides: corner.sides, gears, shafts, ownOf: (s) => spanning(s.gearIds.map(gearOf)) }) : {};

  const circles = sets.map((set, k) => [...placesOf(set).map(({ x, y, r }) => ({ x, y, r })), ...bridges(model, set), ...bosses(set, hollow[k])]);
  // A worm that lies across and its wheels are drawn as they are, so there the box is one rectangle round them all.
  const drawnWith = (side) => (side.from && besideWorm(model, layout.positions, nodeById(model, side.node)) ? drawnWith(corner.sides.find((s) => s.id === side.from)) : side.id);
  const drawnOf = (side) => spanning(corner.sides.filter((s) => drawnWith(s) === drawnWith(side)).map((s) => s.flat));
  const rooms = corner ? corner.sides.map((side) => ({ ...drawnOf(side), z0: side.room.z0, z1: side.room.z1 })) : !wrapped ? spans : hollow.map((room, k) => ({
    ...room, ...grown({ ...spanning(circles[k].map(squareRound)), z0: 0, z1: 0 }, clearance), z0: room.z0, z1: room.z1,
  }));
  const outsides = rooms.map((room) => grown(room, wall));
  const outer = spanning(outsides);
  if (wrapped && box.base !== null) outer.y0 -= box.base;

  /** A shaft that passes a set without a gear in it still needs wall to sit in. */
  function bosses(set, room) {
    const own = spanning(set);
    return shafts.filter((s) => s.spans.includes(room) && !set.some((g) => s.gearIds.includes(g.id))).map(({ x, y, bearing }) => ({
      // Bearings do not scale with the train, so one may not push the walls out.
      x, y, r: Math.max(0, Math.min((bearing?.D ?? 0) / 2 - clearance, x - own.x0, own.x1 - x, y - own.y0, own.y1 - y)),
    }));
  }

  /*
   * How far each shaft runs. Normally wall to wall, with a bearing at each end.
   * A ring gear is the exception: it is a cup, held from its closed side, and
   * the pinion inside it can only be held from the open one.
   */
  for (const shaft of shafts) {
    // A ring is fixed to its shaft by its floor, and what is inside it needs the room there.
    const floor = cupFloor(clearance);
    const own = shaft.gearIds.map(gearOf).map((g) => (!g.internal && g.member !== 'ring' ? g : { ...g, ...((g.set ? builds[g.set].sides.ring : cupSide(shaft)) === 'top' ? { z0: g.z0 - floor, z1: g.z0 } : { z0: g.z1, z1: g.z1 + floor }) }));
    const here = shaft.spans;
    const low = Math.min(...here.map((r) => r.z0));
    const high = Math.max(...here.map((r) => r.z1));
    const set = shaft.members.find((m) => m.member === 'ring');
    const cup = set ? builds[set.setId].sides.ring : own.some((g) => g.internal) ? cupSide(shaft) : null;
    shaft.cup = cup;
    const ringAround = shaft.gearIds.map((id) => ringAroundPinion(model, id)).find(Boolean);
    const closed = ringAround ? cupSide(shaftOf(shafts, ringAround)) : null;

    // An end with something from round a corner in front of it can neither reach its wall nor come out of it.
    const no = stuck[shaft.id] ?? {};
    const wanted = { both: ['top', 'bottom'], top: ['top'], bottom: ['bottom'] }[shaft.exit] ?? [];
    if (wanted.some((side) => no[side])) shaft.exit = [...wanted, 'top', 'bottom'].find((side) => !no[side] && !shaft.shut[side]) ?? 'none';
    const reaches = (side) => !no[side] && ((shaft.members.length || shaft.cornered ? !shaft.shut[side] : cup ? cup === side || shaft.exit === 'both' : closed !== side)
      || shaft.exit === side || shaft.exit === 'both');
    const { motor } = shaft;
    // A motor's shaft is held at the motor, and nothing holds the other end.
    shaft.reach = motor ? { bottom: motor.side === 'bottom', top: motor.side === 'top' } : { bottom: reaches('bottom'), top: reaches('top') };
    shaft.z0 = shaft.reach.top ? low - wall : Math.min(...own.map((g) => g.z0));
    shaft.z1 = shaft.reach.bottom ? high + wall : Math.max(...own.map((g) => g.z1));
    const B = shaft.bearing?.B ?? 0;
    shaft.bearings = !shaft.bearing ? [] : [
      shaft.reach.top ? { side: 'top', z0: low - wall, z1: low - wall + B } : null,
      shaft.reach.bottom ? { side: 'bottom', z0: high + wall - B, z1: high + wall } : null,
    ].filter(Boolean);
    if (motor) {
      const down = motor.side === 'bottom';
      const face = down ? shaft.z1 : shaft.z0;
      shaft.bearings = [{ side: motor.side, z0: face, z1: face }];
      // How far its shaft may go: to the other wall, the plate behind the sun, or the bottom of the ring round it.
      const far = down ? Math.min(...own.map((g) => g.z0)) : Math.max(...own.map((g) => g.z1));
      const behind = shaft.members.length ? builds[shaft.members[0].setId].air : ringAround ? 0.5 : null;
      shaft.room = open && behind === null ? Infinity : behind === null ? high - low + wall : Math.abs(face - far) + behind;
      shaft.blocked = behind === null ? 'the other side of the box' : shaft.members.length ? 'the carrier behind it' : 'the bottom of the ring round it';
      // As far as it really goes, so that it counts when it is in the way of something.
      if (down) shaft.z0 = Math.min(shaft.z0, face - motor.long); else shaft.z1 = Math.max(shaft.z1, face + motor.long);
    }
    shaft.design = (motor ? layMotor : layShaft)(shaft, own.map(({ id, node, geometry, width, z0, z1, r, internal }) => ({
      id, z0, z1, r, name: node.name || id, held: !internal,
      bore: boreSpecOf(node, shaft), material: materialIdOf(model, node),
      ...(shaft.loose.includes(id) ? { loose: true, slip: (result?.speeds[id] ?? 0) - (shaft.rpm ?? 0) } : {}),
      groove: geometry && !internal ? grooveOf(geometry, width) : null,
      features: gearOf(id).features,
      skirt: geometry?.pulley ? flangeSteps(geometry, width).map(({ z, r: out }) => ({ z, r: Math.max(out, geometry.ra) })) : null,
    })), { wall, twist: factorsOf(model).twist, clearance, open });
  }

  // With no box there are no walls to add up: just the wheels and their shafts.
  if (open) {
    Object.assign(outer, spanning(gears), {
      z0: Math.min(...shafts.map((s) => s.z0)), z1: Math.max(...shafts.map((s) => s.z1)),
    });
  }

  const wallAt = (g) => {
    const here = spansAt(g);
    return { top: Math.min(...here.map((r) => r.z0)), bottom: Math.max(...here.map((r) => r.z1)) };
  };
  const unheld = holdParts(gears, shafts, open ? null : wallAt);

  const ringed = holesInRings({ model, layout, gears, shafts, open, wall, wallAt });

  // One blend for both lines keeps the wall the same thickness round every bend.
  const blend = clearance + wall + 2 * (clearance + wall);
  const round = (offset) => wrapOutline(circles.flat(), blend, offset);
  const skin = wrapped ? round(clearance + wall) : null;
  const flat = (rects, a, b) => rects.map((r) => ({ x0: r.x0, x1: r.x1, y0: r[`${a}0`], y1: r[`${b}1`] }));
  const bare = open ? NO_WALLS : wrapped
    ? { inner: round(clearance), outer: box.base === null ? skin : standOn(skin, outer.y0) }
    : { inner: unionOutline(flat(rooms, 'y', 'y')), outer: unionOutline(flat(outsides, 'y', 'y')) };
  const stands = wrapped && box.base !== null;
  // What else goes through the walls that the shafts are in: the screws of a motor.
  const fixings = open ? [] : [...ringed.fixings, ...shafts.filter((s) => s.motor).flatMap(({ x, y, motor, side: on }) => [
    ...motor.spots.map((p) => ({ side: motor.side, on, x: x + p.x, y: y + p.y, r: motor.screw.hole / 2 })),
    ...(motor.servo ? [{ side: motor.side, on, x: x + motor.middle.x, y: y + motor.middle.y, r: 0, loop: motor.servo.window.map((p) => ({ x: x + p.x, y: y + p.y })) }] : []),
  ])];
  // Screws round the lid and feet, or a split with bolts round it, if it has any. They come on top of the box and leave the hollow in it alone.
  // ponytail: not round a corner, where shafts come out of the sides that those need.
  const mount = (box.screws || box.feet || box.split) && bare.outer.length && !corner ? mountOf(bare.outer[0], {
    screws: box.screws, feet: box.feet, split: box.split, inner: bare.inner[0], shafts, fixings, rings: gears.filter((g) => g.screws?.side).map((g) => g.node.name), quads: racks.map((r) => opening(r.place)),
    floor: !wrapped || stands ? outer.y0 : null, stands, z0: outer.z0, z1: outer.z1, wall, racks,
  }) : null;
  const split = mount?.split?.no ? null : mount?.split ?? null;
  const side = { ...bare, ...(mount ? { outer: [mount.tray] } : {}), lid: mount ? [mount.lid] : bare.outer };
  const all = mount ? mount.tray.reduce((r, p) => ({ x0: Math.min(r.x0, p.x), x1: Math.max(r.x1, p.x), y0: Math.min(r.y0, p.y), y1: Math.max(r.y1, p.y) }), outer) : outer;
  // The same from above: every ear is a bar as long as the box is deep, and a foot stops at the lid.
  const extra = [
    ...(mount?.screws?.ears ?? []).map((ear) => ({ x0: Math.min(...ear.map((p) => p.x)), x1: Math.max(...ear.map((p) => p.x)), z0: outer.z0, z1: outer.z1 })),
    ...(mount?.feet ? [[mount.feet.x0, mount.feet.sides[0]], [mount.feet.sides[1], mount.feet.x1]].map(([x0, x1]) => ({ x0, x1, z0: mount.feet.z0, z1: outer.z1 })) : []),
    ...(split ? [...split.flanges.map((rect) => ({ rect, z0: outer.z0, z1: outer.z1 })), ...split.pads] : []).map(({ rect, z0, z1 }) => ({ x0: Math.min(...rect.map((p) => p.x)), x1: Math.max(...rect.map((p) => p.x)), z0, z1 })),
  ];
  // Where racks go through the wall. Gears in one plane are level, so their racks share one height.
  const openings = open || corner ? [] : racks.reduce((list, r) => {
    const quad = opening(r.place);
    const same = list.find((o) => r.z0 - SLIDE < o.z1 && o.z0 < r.z1 + SLIDE);
    // Two racks through one place is reported as wrong. The first of them gets its opening.
    if (same?.quads.some((other) => crossed(other, quad))) return list;
    if (!same) list.push({ z0: r.z0 - SLIDE, z1: r.z1 + SLIDE, quads: [quad] });
    else Object.assign(same, { z0: Math.min(same.z0, r.z0 - SLIDE), z1: Math.max(same.z1, r.z1 + SLIDE), quads: [...same.quads, quad] });
    return list;
  }, []);
  const drawn = { length: all.x1 - all.x0, height: all.y1 - all.y0, width: Math.max(outer.z1, ...(split?.pads ?? []).map((p) => p.z1)) - Math.min(outer.z0, ...(split?.pads ?? []).map((p) => p.z0)) };
  // Everything there is, with what sticks out of the box, or with what there is if it has no box.
  if (corner) corner.reach = spanning([corner.outer, ...corner.sides.flatMap(({ id, frame }) => [
    ...gears.filter((g) => g.side === id), ...racks.filter((r) => gearOf(r.parent).side === id).map((r) => ({ ...r, ...spanning(r.place.corners.map(({ x, y }) => ({ x0: x, x1: x, y0: y, y1: y, z0: r.z0, z1: r.z1 }))) })),
    ...shafts.filter((s) => s.side === id).flatMap((s) => [
      { x0: s.x - s.d / 2, x1: s.x + s.d / 2, y0: s.y - s.d / 2, y1: s.y + s.d / 2, z0: s.design.z0, z1: s.design.z1 },
      ...s.design.parts.filter((p) => p.kind === 'motor').map((p) => ({ ...spanning(s.motor.face.map((q) => ({ x0: s.x + q.x, x1: s.x + q.x, y0: s.y + q.y, y1: s.y + q.y, z0: 0, z1: 0 }))), z0: p.z0, z1: p.z1 })),
    ]),
  ].map((r) => foldBox(frame, r)))]);
  const parts = corner ? corner.sides.map(({ id, room }) => ({ gears: gears.filter((g) => g.side === id), shafts: shafts.filter((s) => s.side === id), walls: grown(room, wall) })) : [{ gears, shafts, walls: outer }];
  return {
    ...box, gap, corner, drawn, shafts, gears, racks, openings, dowels, rooms, outer, open, mount, split, fixings, loops: layout.loops ?? {},
    // Length along the train, height as seen from the side, width along the shafts.
    // The drawing of a corner is laid flat, and then `drawn` is the size of that.
    size: corner ? { length: corner.outer.x1 - corner.outer.x0, height: corner.outer.y1 - corner.outer.y0, width: corner.outer.z1 - corner.outer.z0 } : drawn,
    top: open ? NO_WALLS : { inner: unionOutline(flat(rooms, 'z', 'z')), outer: unionOutline(flat([...outsides, ...extra], 'z', 'z')) },
    side,
    // The same walls with the openings in them, for a drawing: every edge has its material on the left.
    // The holes of the screws, seen from the front, and those of the feet, seen from above.
    drills: (mount?.screws?.spots ?? []).map(({ x, y }) => ({ x, y, r: mount.screws.hole / 2 })),
    // And those of the flange, if it lies level.
    bolts: [...(mount?.feet?.holes ?? []).map(({ x, z }) => ({ x, y: z, r: mount.feet.hole / 2 })),
      ...(split && Math.abs(split.line.dy) < 1e-6 ? [...split.bolts.map((p) => ({ ...p, r: split.hole / 2 })), ...split.pins.map((p) => ({ ...p, r: split.d / 2 }))].map(({ u, z, r }) => ({ x: split.line.at(u, 0).x, y: z, r })) : [])],
    pierced: openings.length ? { outer: openings.flatMap((o) => o.quads).reduce((loops, quad) => cutOut(loops, quad)?.rest ?? loops, walls(side)), inner: [] } : side,
    // All of it, with everywhere a rack ever gets.
    // And the motors.
    reach: [...racks.flatMap((r) => r.place.corners), ...shafts.flatMap((s) => (s.motor?.face ?? []).map((p) => ({ x: s.x + p.x, y: s.y + p.y })))].reduce((all, p) => ({ x0: Math.min(all.x0, p.x), x1: Math.max(all.x1, p.x), y0: Math.min(all.y0, p.y), y1: Math.max(all.y1, p.y) }), { x0: all.x0, x1: all.x1, y0: all.y0, y1: all.y1 }),
    problems: [...(mount ? mountProblems(mount, box.feet, racks) : []), ...parts.flatMap((p) => boxProblems({ model, shafts: p.shafts, gears: p.gears, clearance, wall })), ...unheld, ...ringed.problems, ...parts.flatMap((p) => motorProblems({ shafts: p.shafts, gears: p.gears, open, wall, clearance, outer: p.walls, stands, mount })), ...unlikeHoles(model, shafts),
      ...parts.flatMap((p) => pinProblems({ model, shafts: p.shafts, gears: p.gears, dowels: dowels.filter((d) => p.gears.some((g) => g.id === d.owner)), loops: layout.loops ?? {}, inside: open ? null : { z0: p.walls.z0 + wall, z1: p.walls.z1 - wall } })),
      ...(corner ? cornerProblems(model, { corner, gears, shafts }) : []),
      ...(corner && !open && (box.screws || box.feet || box.split) ? [{ level: 'info', text: 'A box that goes round a corner gets no screws, feet or split yet, so they are left out. Shafts come out of its sides, right where those would go.' }] : []), ...(corner && !open ? heldOnce(shafts) : []),
      ...(corner && !open ? racks.map((r) => ({ level: 'warn', nodeId: r.id, text: `${r.name} has to come out through a wall, and a box that goes round a corner gets no opening for that yet. Cut one yourself where the rack comes through.` })) : [])],
  };
}

/** The sides of a train that turns a corner, with the name of its side put on every gear and shaft. Null for one that is flat. */
function sidesOfBox(model, gears, shafts) {
  const sides = cornersOfTrain(model, gears);
  if (!sides) return null;
  for (const g of gears) g.side = sideOf(model, g.set ?? g.id);
  for (const s of shafts) s.side = sideOf(model, s.gearIds[0].split('.')[0]);
  return { sides };
}

/** The outline of a wall as loops with their material on the left: round the outside one way, and round the inside the other. */
export function walls({ outer, inner }) {
  const area = (loop) => loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p.x * q.y - q.x * p.y; }, 0);
  const way = (loop, sign) => (area(loop) * sign < 0 ? [...loop].reverse() : loop);
  return [...outer.map((l) => way(l, 1)), ...inner.map((l) => way(l, -1))];
}

/**
 * Planes stack along the shafts, each as thick as the widest gear in it, with a gap
 * between them. Where a wheel has a row of teeth in two of them it needs no gap: the
 * rows share the flange that is between them. Then the planes go as close as that, but
 * for gears that would be in each other's way.
 *
 * The wheel of a worm stands on its edge beside it, and takes up its whole diameter along
 * the worm's shaft. A bigger gear on that shaft has to stay clear of it.
 */
function planesOf(model, layout, gap, builds) {
  const planes = [];
  const middleOf = (k) => (planes[k].z0 + planes[k].z1) / 2;
  const beside = model.nodes.filter((n) => n.link === 'worm').flatMap((wheel) => {
    const [at, from] = [layout.positions[wheel.id], layout.positions[wheel.parent]];
    const reach = Math.max(...model.nodes.filter((n) => shaftIdOf(model, n.id) === shaftIdOf(model, wheel.id)).map((n) => layout.radii[n.id]));
    const away = Math.hypot(at.x - from.x, at.y - from.y);
    return model.nodes.filter((n) => n.id !== wheel.parent && layout.planes[n.id] !== layout.planes[wheel.parent] && sideOf(model, n.id) === sideOf(model, wheel.parent)).filter((n) => {
      const p = layout.positions[n.id];
      // How far out towards the wheel its middle is, and whether it gets there.
      const out = ((p.x - from.x) * (at.x - from.x) + (p.y - from.y) * (at.y - from.y)) / away;
      return Math.abs(out - away) < reach + layout.radii[n.id];
    }).map((n) => ({ planes: [layout.planes[wheel.parent], layout.planes[n.id]], apart: reach + gap + (builds[n.id]?.thick ?? widthOf(model, n)) / 2 }));
  });
  const wheels = model.nodes.map((n) => ({ first: layout.planes[n.id] ?? 0, last: (layout.planes[n.id] ?? 0) + rowsOf(model, n) - 1, width: builds[n.id]?.thick ?? widthOf(model, n), r: layout.radii[n.id], ...layout.positions[n.id], n }));
  for (let k = 0; k < layout.planeCount; k += 1) {
    const half = Math.max(0, ...wheels.filter((w) => w.first <= k && k <= w.last).map((w) => w.width)) / 2;
    const through = wheels.filter((w) => w.first < k && k <= w.last);
    let middle = k ? Math.max(...planes.map((p) => p.z1)) + gap + half : half;
    if (through.length) {
      const before = (planes[k - 1].z0 + planes[k - 1].z1) / 2;
      const narrow = Math.min(...through.map((w) => w.width));
      const apart = wheels.filter((w) => w.last < k).flatMap((a) => wheels.filter((w) => w.first === k)
        .filter((b) => Math.max(a.width, b.width) > narrow + 1e-9 || Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r)
        .map((b) => (planes[a.last].z0 + planes[a.last].z1) / 2 + (a.width + b.width) / 2 + gap));
      middle = Math.max(...through.map((w) => before + w.width - (geometryOf(model, w.n).flange?.rim ?? 0)), ...apart);
    }
    for (const it of beside) if (Math.max(...it.planes) === k) middle = Math.max(middle, middleOf(Math.min(...it.planes)) + it.apart);
    planes.push({ z0: middle - half, z1: middle + half });
  }
  return planes;
}

/** The ring, the carrier's plate and the sun of a planetary set, each in its place. The planets go round, so they are not here. */
function partsOfSet(model, layout, set, build, plane) {
  const { x, y } = layout.positions[set.id];
  const base = (plane.z0 + plane.z1) / 2 - build.thick / 2;
  const cup = (side) => (build.cup && build.sides.ring === side ? build.cup : 0);
  return [
    ['ring', { z0: build.teeth.z0 - cup('top'), z1: build.teeth.z1 + cup('bottom') }, layout.radii[set.id]],
    ['carrier', build.disc, build.r], ['sun', build.teeth],
  ].map(([member, at, size]) => {
    const node = partById(model, `${set.id}.${member}`);
    const geometry = member === 'carrier' ? discGeometry(build.r, planetarySpec(model, set).m) : geometryOf(model, node);
    const r = size ?? geometry.ra;
    const [z0, z1] = [base + at.z0, base + at.z1];
    return {
      id: node.id, node, set: set.id, member, build, geometry, x, y, r, rows: [(z0 + z1) / 2], rowWidth: z1 - z0, width: z1 - z0, internal: member === 'ring',
      z0, z1, x0: x - r, x1: x + r, y0: y - r, y1: y + r,
      ...(member === 'ring' ? { teeth: { z0: base + build.teeth.z0, z1: base + build.teeth.z1 } } : {}),
    };
  });
}

/**
 * What is held has to be fixed to something. A held ring is made long enough to stand
 * against the wall, on the side where the sun comes in, and the ring of the next stage
 * stands on that one. If their teeth are the same they are one long tube, which is how
 * small geared motors are made. A held carrier reaches the wall on the sun's side.
 *
 * Each gets `tube`, the piece it is made as, or `within`, the ring it is a part of.
 */
function holdParts(gears, shafts, wallAt) {
  const free = gears.filter((g) => g.set && g.member !== 'sun' && !shaftsHave(shafts, g.id));
  const problems = [];
  const blocked = (g, span) => span.z1 - span.z0 > 1e-6 && (gears.some((o) => {
    if (o === g || !overlapZ(span, o) || (o.set && o.x === g.x && o.y === g.y && (o.set === g.set || o.member !== 'ring'))) return false;
    const away = Math.hypot(o.x - g.x, o.y - g.y);
    return away < g.r + o.r && !(g.internal && away + o.r < g.geometry.ra);
  }) || shafts.some((s) => {
    const away = Math.hypot(s.x - g.x, s.y - g.y);
    return overlapZ(span, s) && away > 1e-6 && away < g.r + s.d / 2 && !(g.internal && away + s.d / 2 < g.geometry.ra);
  }));
  const reach = (g, side, to) => (side === 'bottom' ? { z0: g.z1, z1: to } : { z0: to, z1: g.z0 });
  const grow = (g, span) => { g.tube = { z0: Math.min(g.z0, span.z0), z1: Math.max(g.z1, span.z1) }; };
  const say = (g) => problems.push({ level: 'info', text: `${g.node.name} is held, but something is between it and the wall on both sides. It needs a rib in the box to be fixed to.` });

  for (const g of free.filter((o) => o.member === 'carrier')) {
    g.tube = { z0: g.z0, z1: g.z1 };
    const side = g.build.sides.sun;
    const span = wallAt && reach(g, side, wallAt(g)[side]);
    if (span && blocked(g, span)) say(g); else if (span) grow(g, span);
    // The sun's shaft runs through the middle of it, with whatever is on that.
    const sun = shaftOf(shafts, `${g.set}.sun`);
    g.hole = sun ? Math.max(sun.design.thickest, ...sun.design.parts.filter((p) => p.kind !== 'gear' && overlapZ(p, g.tube)).map((p) => p.D)) + 2 : 0;
  }

  const rings = free.filter((g) => g.member === 'ring');
  for (const first of rings) {
    if (first.tube) continue;
    const row = rings.filter((g) => Math.hypot(g.x - first.x, g.y - first.y) < 1e-6);
    for (const g of row) g.tube = { z0: g.z0, z1: g.z1 };
    const from = (side) => [...row].sort((a, b) => (side === 'bottom' ? b.z1 - a.z1 : a.z0 - b.z0));
    const side = [first.build.sides.sun, first.build.sides.sun === 'top' ? 'bottom' : 'top'].find((s) => !wallAt || !blocked(from(s)[0], reach(from(s)[0], s, wallAt(first)[s])));
    if (!side) { say(first); continue; }
    const [base, ...rest] = from(side);
    if (wallAt) grow(base, reach(base, side, wallAt(first)[side]));
    let on = base;
    for (const g of rest) {
      const span = side === 'bottom' ? { z0: g.z1, z1: on.z0 } : { z0: on.z1, z1: g.z0 };
      if (blocked(g, span)) { say(g); on = g; continue; }
      const same = ['z', 'm', 'alphaDeg'].every((key) => g.geometry[key] === on.geometry[key]);
      const main = gears.find((o) => o.id === on.within) ?? on;
      if (same) { g.within = main.id; grow(main, { z0: Math.min(main.tube.z0, g.z0), z1: Math.max(main.tube.z1, g.z1) }); } else {
        grow(g, span);
        problems.push({ level: 'info', text: `${g.node.name} is another size than ${on.node.name}, so it needs a flange to be fixed to it. With the same teeth the two would be one tube.` });
      }
      on = g;
    }
  }
  return problems;
}
/**
 * The screws that hold a ring to the wall: through all of its length, and on into the motor
 * if they are the motor's as well. Puts the holes on the gear and says which go through the wall.
 */
function holesInRings({ model, layout, gears, shafts, open, wall, wallAt }) {
  const [fixings, problems] = [[], []];
  for (const gear of gears.filter((g) => g.member === 'ring' && g.tube)) {
    const hole = ringMount(model, nodeById(model, gear.set));
    if (!hole) continue;
    // The ring is drawn turned so that its teeth fit, and the holes may not go round with it.
    const teeth = trainPhases(model, layout, {}, 0).angles[gear.id] ?? 0;
    gear.features = patternOf(hole.spots.map((p) => ({ r: Math.hypot(p.x, p.y), a: Math.atan2(p.y, p.x) - teeth })), hole.hole);
    if (gear.within) continue;
    const name = gear.node.name;
    if (hole.least) {
      gear.misfit = true;
      problems.push({ level: 'warn', text: `${name}: the screws of the motor are ${mm(hole.far)} from the middle, and this ring would need them at ${mm(hole.least)} or more, or they come out in its teeth. Give it holes of its own, or make the set smaller: ${Math.floor((hole.far * gear.geometry.m * 100) / hole.least) / 100} mm module would do.` });
      continue;
    }
    const side = open ? null : gear.tube.z1 > wallAt(gear).bottom - 1e-3 ? 'bottom' : gear.tube.z0 < wallAt(gear).top + 1e-3 ? 'top' : null;
    const long = gear.tube.z1 - gear.tube.z0;
    const shaft = shafts.find((s) => s.motor?.side === side && Math.hypot(s.x - gear.x, s.y - gear.y) < 1e-6);
    const both = hole.motor && side && !!shaft;
    const { deep } = shaft?.motor ?? {};
    gear.screws = {
      ...hole, side, both, nut: !both || deep === null, count: hole.spots.length,
      // Into the motor as far as they may go, or on through a nut.
      most: both && deep !== null ? long + wall + deep : null,
      length: !side ? null : both && deep !== null ? LENGTHS.filter((l) => l <= long + wall + deep + 1e-9 && l >= long + wall + 1).at(-1) ?? null : screwOver(long + wall + hole.d * (both ? 2 : 1) + 1),
    };
    if (both) {
      shaft.design.screws = null;
      shaft.design.problems = shaft.design.problems.filter((p) => p.level !== 'info');
      if (deep !== null && !gear.screws.length) problems.push({ level: 'info', text: `${name}: ${noScrew(gear.screws.most)}` });
      shaft.design.order[shaft.motor.servo ? shaft.design.order.length - 2 : 0] = `${shaft.motor.servo ? 'Put the servo through the opening in the wall from the outside.' : HOLD} The screws come later: they go through ${name} as well.`;
      continue;
    }
    if (!side) continue;
    fixings.push(...hole.spots.map((p) => ({ side, on: gear.side, x: gear.x + p.x, y: gear.y + p.y, r: hole.hole / 2 })));
    const near = Math.hypot(hole.spots[0].x, hole.spots[0].y);
    const bearing = shafts.find((s) => !s.motor && s.reach[side] && Math.hypot(s.x - gear.x, s.y - gear.y) < 1e-6)?.bearing;
    if (bearing && bearing.D / 2 + 1 > near - hole.hole / 2) problems.push({ level: 'warn', text: `${name}: its holes run into the one for the bearing. Use a lighter bearing or a thinner shaft.` });
  }
  return { fixings, problems };
}
/** Places round a middle as holes in a gear: one pattern when they are evenly spread, and one by one when not. */
function patternOf(places, d) {
  const start = (a) => Math.round((((90 - (a * 180) / Math.PI) % 360) + 360) % 360 * 1e6) / 1e6;
  const all = places.map(({ r, a }) => ({ kind: 'hole', d, r, count: 1, start: start(a) })).sort((p, q) => p.start - q.start);
  const even = all.length > 1 && all.every((p, i) => Math.abs(p.r - all[0].r) < 1e-6 && Math.abs(p.start - all[0].start - (360 * i) / all.length) < 1e-3);
  return even ? [{ ...all[0], count: all.length }] : all;
}
const shaftsHave = (shafts, id) => shafts.some((s) => s.gearIds.includes(id));

/** What a cutter needs to know about a set besides its teeth: the holes, and the carrier's plate. */
export function setCuts(model, box, setId) {
  const gear = box.gears.find((g) => g.id === `${setId}.carrier`);
  const { build, node, hole } = gear;
  const boreOf = (id, spec) => boreOutline(spec ?? boreSpecOf(partById(model, id), shaftOf(box.shafts, id)), { steps: 48 });
  const own = box.shafts.some((s) => s.gearIds.includes(node.id));
  return {
    ring: box.gears.find((g) => g.id === `${setId}.ring`).features, sun: boreOf(`${setId}.sun`), planet: boreOf(null, { type: 'plain', diameter: build.pin.hole }),
    carrier: { r: build.r, bore: boreOf(node.id, own ? null : { type: 'plain', diameter: hole }), pins: { d: build.pin.d, r: build.arm, count: build.planets, start: 0 } },
  };
}

/** A gear with a flat side to put things on: a wheel of its own, with teeth outside. */
// A cone has no flat side to put them in, except at its back, and that is where its strength is.
const hasSides = (gear) => gear.node.kind === 'gear' && !gear.internal && !gear.set && !gear.geometry.cone && !gear.geometry.worm;

/** The gears right beside this one on its shaft, nearest first on each side. */
export function besideOnShaft(gears, shafts, id) {
  const own = gears.find((g) => g.id === id);
  const others = gears.filter((g) => g !== own && shaftOf(shafts, id)?.gearIds.includes(g.id));
  const nearest = (list, far) => list.sort((a, b) => far(a) - far(b))[0];
  return [
    { side: 'top', gear: nearest(others.filter((g) => g.z1 <= own.z0 + 1e-6), (g) => own.z0 - g.z1) },
    { side: 'bottom', gear: nearest(others.filter((g) => g.z0 >= own.z1 - 1e-6), (g) => g.z0 - own.z1) },
  ].filter(({ gear }) => gear && hasSides(gear));
}

/**
 * One gear, as the controls for its holes and pins need it: what it has of its own,
 * everything that is on it, its flat, the side with the most room beside it and how
 * much that is (`tall`, mm), whether it is shut in a box, and the gears it can be locked to. Null for a ring or a planetary set. `solid` is for a
 * gear with no shaft hole, `loose` for one that is in no box.
 */
export function sideFacts(box, id, { solid = false, loose = false } = {}) {
  const gear = box.gears.find((g) => g.id === id);
  if (!gear || !hasSides(gear)) return null;
  const shaft = shaftOf(box.shafts, id);
  const beside = besideOnShaft(box.gears, box.shafts, id);
  const flatOf = (g) => roomOn(g.geometry, boreSpecOf(g.node, shaft));
  const { outer, wall } = box;
  const open = box.open || loose;
  // Up to the wall, or to whatever is next on the shaft.
  const beyond = Object.fromEntries(['top', 'bottom'].map((s) => [s, Math.min(
    open ? Infinity : s === 'top' ? gear.z0 - outer.z0 - wall : outer.z1 - wall - gear.z1,
    ...beside.filter((b) => b.side === s).map((b) => (s === 'top' ? gear.z0 - b.gear.z1 : b.gear.z0 - gear.z1)),
  )]));
  const free = beyond.top > beyond.bottom + 1e-6 ? 'top' : 'bottom';
  return {
    id, width: gear.width, own: gear.node.features ?? [], all: gear.features, room: solid ? roomOn(gear.geometry) : flatOf(gear),
    dowels: box.dowels.filter((p) => p.owner === id), free, tall: beyond[free], shut: !open,
    mates: beside.map(({ side, gear: other }) => {
      const between = { z0: Math.min(gear.z1, other.z1), z1: Math.max(gear.z0, other.z0) };
      const gap = Math.max(0, between.z1 - between.z0);
      return { gear: other, side, gap, long: gear.width + gap + other.width, room: flatOf(other), clear: Math.max(0, ...shaft.design.parts.filter((p) => p.kind !== 'gear' && overlapZ(p, between)).map((p) => p.D / 2)) };
    }),
  };
}

/**
 * What is on the sides of every gear, worked out, and the loose pins between them.
 *
 * Pins that join two gears belong to neither. They are written down once, and both
 * gears get the same holes from that, so the two can never stop matching. `nr` is the
 * place in the gear's own list, which the controls need; the other gear has `from`.
 */
function addSides(gears, shafts) {
  const dowels = [];
  for (const gear of gears) gear.features = [];
  for (const gear of gears.filter(hasSides)) (gear.node.features ?? []).forEach((f, nr) => {
    if (f.kind !== 'dowel') { gear.features.push({ ...f, nr }); return; }
    const other = besideOnShaft(gears, shafts, gear.id).find((b) => b.gear.id === f.into)?.gear;
    const pair = { ...f, nr, owner: gear.id, shaftId: shaftOf(shafts, gear.id)?.id };
    // Moved apart, or gone: there is nothing to join, so there are no holes either.
    if (!other) { dowels.push({ ...pair, length: null, idle: true }); return; }
    const [first, last] = gear.z0 < other.z0 ? [gear, other] : [other, gear];
    const gap = last.z0 - first.z1;
    const long = last.z1 - first.z0;
    const length = pinLength(f, long);
    // As deep in one as in the other, unless one of them is thinner than that.
    const even = Math.max(0, (length - gap) / 2);
    const inFirst = Math.min(first.width, Math.max(even, length - gap - last.width));
    const z0 = first.z1 - inFirst;
    dowels.push({ ...pair, other: other.id, length, lengths: pinLengths(f, long), gap, long, z0, z1: z0 + length, at: { z0: first.z1, z1: last.z0 }, depth: Math.max(0, Math.min(inFirst, length - gap - inFirst)) });
    const hole = { kind: 'hole', d: f.d + (f.play ?? PIN_PLAY), r: f.r, count: f.count, start: f.start, dowel: f.d };
    gear.features.push({ ...hole, nr, to: other.id, toName: other.node.name || other.id });
    other.features.push({ ...hole, from: gear.id, to: gear.id, toName: gear.node.name || gear.id });
  });
  return dowels;
}

const NO_WALLS = Object.freeze({ inner: [], outer: [] });
const APART = ['shaft', 'bevel', 'worm'];
const joined = (a, b) => (a.of && a.of === b.of) || (a.parent === b.id && !APART.includes(a.link)) || (b.parent === a.id && !APART.includes(b.link));
const squareRound = ({ x, y, r }) => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r, z0: 0, z1: 0 });

/**
 * A belt runs between its pulleys, so the box has to as well. Circles along it,
 * from the size of one pulley to the size of the other.
 * ponytail: close-set circles, not a true straight side; the ripple is under a
 * thousandth of the pulley radius.
 */
function bridges(model, set) {
  const at = (id) => set.find((g) => g.id === id);
  const pairs = set.flatMap((b) => {
    if (['belt', 'chain'].includes(b.node.link)) return [[at(b.node.parent), b]];
    // A tensioner on the inside pushes the belt out past both of its wheels.
    const on = b.node.link === 'tension' && b.node.inside && at(b.node.parent);
    return on ? [[at(on.node.parent), b], [on, b]] : [];
  });
  return pairs.flatMap(([a, b]) => {
    if (!a) return [];
    // A chain can be shifted, so leave room for it on the biggest pair.
    const most = (g) => Math.max(g.r, ...sprocketsBeside(model, g.id).map((n) => geometryOf(model, n).ra));
    const [ra, rb] = b.node.link === 'chain' ? [most(a), most(b)] : [a.r, b.r];
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (Math.min(ra, rb) * 0.12));
    return Array.from({ length: n - 1 }, (_, i) => {
      const t = (i + 1) / n;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: ra + (rb - ra) * t };
    });
  });
}

const cupSide = (shaft) => (shaft?.exit === 'bottom' ? 'bottom' : 'top');

/** The ring gear a pinion runs inside, whichever of the two was drawn first. A half-toothed ring can have a second one in it. */
function ringAroundPinion(model, id) {
  return model.nodes.find((n) => n.link === 'internal' && (n.parent === id || n.also === id))?.id ?? null;
}

/* ------------------------------------------------------------ problems -- */

const mm = (value) => `${Number(value.toFixed(1))} mm`;
const overlapZ = (a, b) => Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;

/** What stops this being built, in the words someone building it would use. */
function boxProblems({ model, shafts, gears, clearance, wall }) {
  const problems = shafts.flatMap((shaft) => shaft.design.problems);
  const nameOf = (id) => partName(model, id);
  for (const node of model.nodes.filter((n) => n.kind === 'planetary')) {
    const gear = gears.find((g) => g.id === `${node.id}.carrier`);
    if (!gear) continue;                                                  // it is round a corner, and gets its own turn
    const shaft = shafts.find((s) => s.gearIds.includes(gear.id));
    problems.push(...setProblems(model, node), ...carrierProblems(model, node, gear.build, shaft ? boreSpecOf(gear.node, shaft) : { type: 'plain', diameter: gear.hole }));
  }

  for (const shaft of shafts) {
    for (const gear of gears) {
      // Through the middle of a set of its own is where a shaft belongs.
      if (shaft.gearIds.includes(gear.id) || !overlapZ(shaft, gear) || shaft.members.some((m) => m.setId === gear.set)) continue;
      // A set that needs a hollow shaft has said so already.
      if (Math.hypot(gear.x - shaft.x, gear.y - shaft.y) < 1e-6 && shaft.members.some((m) => sidesOf(model, nodeById(model, m.setId)).hollow)) continue;
      const away = Math.hypot(shaft.x - gear.x, shaft.y - gear.y);
      const reach = Math.max(shaft.d, shaft.design.body) / 2;
      const hits = gear.internal
        ? away + reach > (gear.geometry.reach ?? gear.geometry.ra) && away - reach < rimRadius(gear.geometry)
        : away < gear.r + reach;
      if (hits) {
        problems.push({
          level: 'error', hits: [gear.id, `shaft ${shaft.id}`],
          text: `The shaft of ${shaft.name} runs straight through ${nameOf(gear.id)}. Swing one of them round, or keep that shaft inside the box.`,
        });
      }
    }
    const ring = shaft.gearIds.map((id) => ringAroundPinion(model, id)).find(Boolean);
    const closed = ring && cupSide(shaftOf(shafts, ring));
    if (ring && (shaft.exit === closed || shaft.exit === 'both')) {
      problems.push({
        level: 'error', hits: [`shaft ${shaft.id}`, ring],
        text: `${shaft.name} cannot leave by the ${closed}: ${nameOf(ring)} is closed on that side. Send the two shafts out of opposite sides.`,
      });
    }
    for (const id of shaft.gearIds) {
      const node = partById(model, id);
      if (node.kind === 'carrier' || node.link === 'internal') continue;
      for (const problem of boreProblems(boreSpecOf(node, shaft), geometryOf(model, node))) {
        if (problem.level !== 'info') problems.push({ ...problem, nodeId: id, text: `${nameOf(id)}: ${problem.text}` });
      }
    }
  }

  // Said once, about the worst of them: they all have the same cure.
  const deepest = shafts.filter((s) => s.bearing).sort((a, b) => b.bearing.B - a.bearing.B)[0];
  if (deepest && deepest.bearing.B > wall + clearance) {
    problems.push({
      level: 'warn', hits: [`shaft ${deepest.id}`],
      text: `The bearings on ${deepest.name} are ${mm(deepest.bearing.B)} wide, more than the wall and the gap beside it together, so they would rub on the gear. Use ${deepest.bearing.kind ? '' : 'a lighter bearing, '}a thinner shaft or a thicker wall.`,
    });
  }

  for (let i = 0; i < shafts.length; i += 1) {
    for (let j = i + 1; j < shafts.length; j += 1) {
      const [a, b] = [shafts[i], shafts[j]];
      const away = Math.hypot(a.x - b.x, a.y - b.y);
      const need = ((a.bearing?.D ?? 0) + (b.bearing?.D ?? 0)) / 2;
      if (away < need && a.bearings.some((p) => b.bearings.some((q) => overlapZ(p, q)))) {
        problems.push({
          level: 'warn', hits: [`shaft ${a.id}`, `shaft ${b.id}`],
          text: `The bearings on ${a.name} and ${b.name} overlap by ${mm(need - away)}. The shafts are too close for them: use lighter bearings, thinner shafts or bigger gears.`,
        });
      }
    }
  }
  return problems;
}

/* ------------------------------------------------------------- fitting -- */

/**
 * The factor that makes the box fit the space it was given. Any of the three
 * sizes may be left at 0, meaning "I do not mind"; the tightest of the rest
 * wins. Null when nothing was asked for.
 */
export function fitScale(size, fit) {
  const factors = ['length', 'height', 'width']
    .filter((key) => fit?.[key] > 0 && size[key] > 0)
    .map((key) => fit[key] / size[key]);
  return factors.length ? Math.min(...factors) : null;
}

/**
 * The train, resized so its box fits the space it was given. More than once, because screws,
 * feet and a motor keep the size they are. When those alone are too big it stays as it was.
 */
export function fitTrain(model) {
  let [next, scale, was, fits, big] = [model, 1, null, null, Infinity];
  for (let i = 0; i < 14; i += 1) {
    const factor = fitScale(gearboxOf(next, layoutTrain(next), solveTrain(next)).size, model.fit);
    // Never over it, and near enough under it.
    if (!factor || (factor >= 1 && factor < 1.0005)) return next;
    if (factor < 1) big = Math.min(big, scale); else if (!fits || scale > fits.scale) fits = { scale, next };
    // Two sizes say how much of it scales and how much does not. Aim a hair under what was asked.
    const over = 1 / factor - 0.9998;
    const slope = was && (over - was.over) / (scale - was.scale);
    let to = slope > 0 ? scale - over / slope : scale * factor;
    // The number of screws and the size of the bearings go in steps, so that can miss. It is in between somewhere.
    if (fits && big < Infinity && !(to > fits.scale && to < big)) to = (fits.scale + big) / 2;
    if (!(to > 0.02)) break;
    was = { scale, over };
    scale = to;
    next = scaleTrain(model, scale);
  }
  return fits?.next ?? model;
}

/* ------------------------------------------------- one gear at a time -- */

/**
 * What is wrong with the holes and pins: whether they fit on their gear, what the
 * pins run into as they go round, and whether they are strong enough.
 */
function pinProblems({ model, shafts, gears, dowels, loops, inside }) {
  const out = [];
  const bands = gears.some((g) => g.features.length) ? bandsOf(model, { gears, loops }) : [];
  /** What else is in the ring that something on a gear fills as it goes round: the words for it, and the parts it is. */
  const inRing = (gear, f, span, skip = []) => {
    const [said, hits] = [[], []];
    const hit = (words, id) => { said.push(words); hits.push(id); };
    const shaft = shaftOf(shafts, gear.id);
    const sweep = f.r + f.d / 2;
    for (const other of gears) {
      if (other === gear || skip.includes(other.id) || !overlapZ(span, other)) continue;
      const away = Math.hypot(other.x - gear.x, other.y - gear.y);
      if (other.internal ? away + sweep > (other.geometry.reach ?? other.geometry.ra) && away - sweep < rimRadius(other.geometry) : away < sweep + other.r) hit(other.node.name || other.id, other.id);
    }
    for (const other of shafts) {
      const { z0, z1, body, parts } = other.design;
      const away = Math.hypot(other.x - gear.x, other.y - gear.y);
      if (other !== shaft && overlapZ(span, { z0, z1 }) && away < sweep + body / 2) hit(`the shaft of ${other.name}`, `shaft ${other.id}`);
      const loose = other === shaft && parts.find((p) => p.kind !== 'gear' && overlapZ(span, p) && p.D / 2 > f.r - f.d / 2);
      if (loose) hit(`the ${partLabel(loose).split(/ [\dØ]/)[0].toLowerCase()} beside it`, `shaft ${other.id}`);
    }
    for (const { node, ends, size, points } of bands) {
      const middle = ends.map((end) => end.z);
      const flat = { z0: Math.min(...middle) - size.width / 2, z1: Math.max(...middle) + size.width / 2 };
      if (overlapZ(span, flat) && nearestTo(gear, points) < sweep + size.thick / 2) hit(`the ${node.link} to ${node.name || node.id}`, `band ${node.id}`);
    }
    return { hit: [...new Set(said)].join(' and '), hits: [gear.id, ...hits] };
  };

  for (const gear of gears.filter((g) => g.features.length && !g.internal)) {
    const name = gear.node.name || gear.id;
    const shaft = shaftOf(shafts, gear.id);
    const say = (level, text, hits) => out.push({ level, nodeId: gear.id, side: true, text, ...(hits ? { hits } : {}) });
    for (const p of sideProblems(gear.features, roomOn(gear.geometry, boreSpecOf(gear.node, shaft)))) say(p.level, `${name}: ${p.text}`);

    for (const f of gear.features.filter((x) => x.kind === 'pin')) {
      const pins = f.count > 1 ? `the ${named(f)} on ${name}` : `the pin on ${name}`;
      const The = `T${pins.slice(1)}`;
      const verb = f.count > 1 ? '' : 's';
      const span = f.side === 'bottom' ? { z0: gear.z1, z1: gear.z1 + f.height } : { z0: gear.z0 - f.height, z1: gear.z0 };
      const { hit, hits } = inRing(gear, f, span);
      if (hit) say('error', `${The} run${verb} into ${hit}. Make ${verb ? 'it' : 'them'} shorter, or move ${verb ? 'it' : 'them'}.`, hits);
      const over = inside ? Math.max(inside.z0 - span.z0, span.z1 - inside.z1) : 0;
      if (over > 1e-6) say('error', `${The} stand${verb} ${mm(over)} into the wall of the box. Make ${verb ? 'it' : 'them'} shorter, leave more gap beside the gears, or take the box away.`, [gear.id, 'box']);
    }
  }

  for (const p of dowels) {
    const gear = gears.find((g) => g.id === p.owner);
    const other = gears.find((g) => g.id === p.into);
    const say = (level, text) => out.push({ level, nodeId: gear.id, side: true, text });
    const between = `between ${gear.node.name || gear.id} and ${other?.node.name || p.into}`;
    if (p.idle) { say('warn', `The pins ${between} join nothing, because the two are not next to each other on one shaft. Take them out, or move the gears.`); continue; }
    if (p.depth <= 0) { say('error', p.length
      ? `The pins ${between} do not reach: they are ${Number(p.length.toFixed(1))} mm long and the gap is ${mm(p.gap)}. Use ${stockOf(p).cut ? 'longer' : 'thicker'} ones, or less gap.`
      : `Even the shortest Ø${p.d} dowel pin sticks out ${between}. Use a thinner one, or cut pins from rod.`); continue; }
    const { hit, hits } = p.gap > 1e-6 ? inRing(gear, p, p.at, [p.into]) : {};
    if (hit) out.push({ level: 'error', nodeId: gear.id, side: true, hits, text: `The pins ${between} run into ${hit}. Move them further ${/beside it$/.test(hit) ? 'out' : 'in'}, or use thinner ones.` });
    const { torque, by } = dowelTorque(p, materialIdOf(model, gear.node), materialIdOf(model, other.node));
    const carried = shaftOf(shafts, gear.id)?.torque || 0;
    // With a key in both of them the pins are only there to line them up.
    const alone = [gear, other].some((g) => (g.node.fix?.type || 'plain') === 'plain' || isLoose(model, g.node));
    // These are rough numbers, so a hair over is not worth a warning.
    if (alone && carried > torque * 1.05) {
      say('warn', `The pins ${between} pass on about ${Number(torque.toPrecision(2))} N·m, and ${Number(carried.toPrecision(3))} goes from one gear to the other. They would ${{ bend: 'bend', shear: 'shear off', crush: 'crush the holes' }[by]}. Use more or thicker pins, or put them further out.`);
    }
  }
  return out;
}

/*
 * The Single gear tab can work on a loose gear or on one out of the train. The
 * two are stored differently — a train shares its module between mates and its
 * shaft between neighbours — so these translate, and the tab only ever sees one
 * shape.
 */

/** A gear out of the train, in the shape of the Single gear tab's settings. */
export function gearSettings(model, nodeId, result = null) {
  const node = nodeById(model, nodeId);
  const spec = gearSpec(model, node);
  const bore = boreSpecOf(node, shaftOf(shaftsOf(model, result), nodeId));
  const mate = mateOf(model, node);
  return {
    m: (spec.worm ?? spec.onWorm)?.m ?? spec.mn, z: spec.z, alphaDeg: spec.alphaN, x: spec.xn, internal: spec.internal,
    bore: bore.diameter, boreType: bore.type, boreSlotWidth: bore.slotWidth,
    boreSlotDepth: bore.slotDepth, borePocket: bore.pocket ?? null, boreCount: bore.count, boreMajor: bore.majorDiameter, borePlay: bore.play ?? HEX_PLAY, boreCut: !!bore.cut,
    features: node.features ?? [],
    width: mate ? faceOf(model, node) : widthOf(model, node), material: materialIdOf(model, node), ...(mate ? { mate: mate.z, tip: tipOf(model, node) } : {}),
    ...(spec.worm ? { worm: { d: spec.worm.d, left: !!node.worm?.left, mate: Math.max(...wheelsOn(model, node).map((n) => n.z)) } } : spec.onWorm ? { onWorm: spec.onWorm } : {}),
    helix: spec.helix, betaDeg: node.betaDeg ?? 20, groove: node.groove ?? 'none', grooveW: node.grooveW ?? 0, backlash: model.defaults.backlash || 0,
    ...(missesTeeth(node) ? { left: node.left, gone: node.gone, from: node.from } : {}), ...(isShaped(node) ? { shape: node.shape } : {}),
  };
}

const FIX_KEYS = { boreType: 'type', boreSlotWidth: 'slotWidth', boreSlotDepth: 'slotDepth', boreCount: 'count', boreMajor: 'major', borePlay: 'play' };

/** Put changed settings back where the train keeps them. */
export function applyGearSettings(model, nodeId, values) {
  const pick = (keys) => Object.fromEntries(keys.filter((k) => k in values).map((k) => [k, values[k]]));
  const part = partById(model, nodeId);
  // Of a part of a planetary set only the hole is its own. The teeth belong to the set.
  if (part?.of) {
    const fix = Object.fromEntries(Object.entries(FIX_KEYS).filter(([from]) => from in values).map(([from, to]) => [to, values[from]]));
    return setFix(model, nodeId, { type: 'plain', slotWidth: 0, slotDepth: 0, count: 0, major: 0, ...part.fix, ...fix });
  }
  let next = setGroup(model, nodeId, pick(['m', 'alphaDeg', 'helix', 'betaDeg', 'groove', 'grooveW']));
  const own = pick(['z', 'x', 'width', 'material', 'features', 'worm']);
  const fix = Object.entries(FIX_KEYS).filter(([from]) => from in values).map(([from, to]) => [to, values[from]]);
  if (fix.length) {
    own.fix = {
      type: 'plain', slotWidth: 0, slotDepth: 0, count: 0, major: 0,
      ...nodeById(model, nodeId).fix, ...Object.fromEntries(fix),
    };
  }
  if (Object.keys(own).length) next = updateNode(next, nodeId, own);
  if ('gone' in values) next = setGone(next, nodeId, values.gone);
  if ('backlash' in values) next = { ...next, defaults: { ...next.defaults, backlash: values.backlash } };
  if ('bore' in values) next = updateShaft(next, shaftIdOf(next, nodeId), { d: values.bore });
  return next;
}

/** Those settings as a train of one gear, so it is drawn and sized like any other. */
export function soloTrain(g) {
  return {
    version: MODEL_VERSION,
    defaults: { m: g.m, alphaDeg: g.alphaDeg, width: g.width, material: g.material, backlash: g.backlash || 0 },
    nodes: [{
      id: 'solo', kind: 'gear', name: 'Gear', z: g.z, x: g.x, parent: null,
      link: g.internal ? 'internal' : null, angle: 0, helix: g.helix, betaDeg: g.betaDeg, groove: g.groove, grooveW: g.grooveW,
      fix: { type: g.boreType, slotWidth: g.boreSlotWidth, slotDepth: g.boreSlotDepth, count: g.boreCount, major: g.boreMajor, play: g.borePlay },
      features: g.features, ...(g.left || g.gone ? { left: g.left, gone: g.gone, from: g.from } : {}), ...(g.shape ? { shape: g.shape } : {}), ...(g.mate ? { mate: g.mate, tip: g.tip ?? 1, width: g.width } : {}),
      ...(g.worm || g.onWorm ? { width: g.width, ...(g.worm ? { worm: g.worm } : { onWorm: g.onWorm }) } : {}),
    }],
    drives: {}, grounds: [], inputTorque: 0,
    shafts: { solo: { d: g.bore, exit: 'both', bearing: 'none', ...(g.boreCut ? { hex: 'cut' } : {}) } },
    box: { mode: 'rect', clearance: 4, wall: 1 },
    nextId: 1,
  };
}

/* ------------------------------------------------------------ strength -- */

/**
 * How hard every gear is working, and what the train as a whole can take.
 *
 * Each branch is checked as if it had to carry everything, because with two
 * outputs nobody knows in advance which one will jam. An idler is given 70% of
 * what an ordinary gear is allowed: its teeth are pushed from one side by the
 * gear before and from the other by the gear after, so they bend both ways.
 */
export function trainStrength(model, result) {
  const body = (id) => result?.bodies.find((b) => b.id === id);
  const meshes = model.nodes.flatMap((n) => {
    const parent = n.parent && nodeById(model, n.parent);
    return [
      ...(parent && parent.kind !== 'planetary' && n.kind !== 'planetary' && ['mesh', 'internal', 'bevel', 'worm'].includes(n.link) ? [n] : []),
      // The second gear that one with missing teeth pushes.
      ...(n.also ? [{ ...n, link: 'mesh', parent: n.also }] : []),
    ];
  });
  const input = Object.keys(model.drives || {})[0]?.split('.')[0];
  const steps = stepsFromInput(model);
  const together = turnsWith(model);

  const gears = {};
  const thrust = {};
  const racks = racksOf(model);
  // A train that goes back and forth bends every tooth both ways.
  const swings = !!strokeOf(model, result?.speeds);
  const swung = swungBy(model);
  for (const mesh of [...meshes, ...racks]) {
    const pair = [nodeById(model, mesh.parent), ...(mesh.link ? [mesh] : [])];
    const [driver, follower] = !mesh.link || (steps[pair[0].id] ?? 0) <= (steps[pair[1].id] ?? 0) ? pair : [pair[1], pair[0]];

    for (const node of pair) {
      if (gears[node.id]) continue;
      const load = body(node.id);
      if (!Number.isFinite(load?.torque)) continue;
      const mates = meshes.filter((n) => n === node || n.parent === node.id);
      const alone = isLoose(model, node) && !model.nodes.some((n) => n !== node && together[n.id] === together[node.id]);
      const idler = mates.length > 1 && node.id !== input && (alone || !model.nodes.some((n) =>
        (n.link === 'shaft' && n.parent === node.id) || (n === node && n.link === 'shaft')));
      const spec = gearSpec(model, node);
      const worm = mesh.link === 'worm' ? result.worms[mesh.id] : null;
      const push = worm && wormPush(model, mesh, result);
      const able = toothCapacity(spec, {
        width: faceOf(model, node), material: materialIdOf(model, node), rpm: load.rpm, ...(worm ? { share: worm.backwards ? worm.back : 1 / worm.eta } : {}),
      });
      const both = idler || swings || swung.has(node.id);
      const factor = (both ? factorsOf(model).idler : 1) / factorsOf(model).margin;
      gears[node.id] = {
        ...able, idler, both,
        force: able.force * factor,
        torque: able.torque * factor,
        load: Math.abs(load.torque),
        forces: push ? push[node === mesh ? 'wheel' : 'worm'] : meshForces(spec, load.torque),
        use: able.torque ? Math.abs(load.torque) / (able.torque * factor) : 0,
      };
    }

    if (mesh.link === 'worm') {
      const push = wormPush(model, mesh, result);
      if (!push) continue;
      const [worm, wheel] = [mesh.parent, mesh.id].map((id) => Math.sign(body(id)?.rpm || 0) * (result.worms[mesh.id].backwards ? -1 : 1));
      for (const [id, value] of [[mesh.parent, -wheel * push.worm.axial], [mesh.id, worm * push.wheel.axial]]) { const at = shaftIdOf(model, id); thrust[at] = (thrust[at] || 0) + value; }
      continue;
    }

    // Which way each shaft is pushed. A right-hand driver pushes itself along
    // its own axis of turning, thumb out, fingers the way it spins; the gear it
    // drives is pushed the other way.
    const push = gears[driver.id]?.forces.axial || 0;
    if (!push) continue;
    const way = Math.sign(body(driver.id)?.rpm || 0) * handOf(model, driver);
    const add = (id, value) => { thrust[id] = (thrust[id] || 0) + value; };
    // Cones push each other away from where they meet, whichever way they turn. What pushes one along pushes the other sideways.
    if (mesh.link === 'bevel') {
      for (const n of pair) add(shaftIdOf(model, n.id), -tipOf(model, n) * (gears[driver.id].forces[n === driver ? 'axial' : 'radial']));
      continue;
    }
    add(shaftIdOf(model, driver.id), way * push);
    if (follower) add(shaftIdOf(model, follower.id), -way * push);
  }

  for (const node of model.nodes) if (node.kind === 'planetary') Object.assign(gears, setStrength(model, node, result));

  const worst = Object.entries(gears).sort((a, b) => b[1].use - a[1].use)[0] || null;
  return {
    gears,
    thrust,
    weakest: worst?.[0] ?? null,
    use: worst?.[1].use ?? null,
    maxInputTorque: worst && worst[1].use > 0 ? model.inputTorque / worst[1].use : null,
  };
}
