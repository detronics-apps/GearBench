/**
 * One shaft, from end to end: its steps, its keyways, and what goes on it. Pure.
 *
 * A shaft is not a rod, and the reason is assembly. Everything on it has to
 * slide on from one end and stop somewhere. So it is thickest at one place — the
 * end stop, a flange turned out of the shaft itself — and never gets thicker
 * again on the way out to either end:
 *
 *   bearing seat | gap | end stop | gear seat … collar … | bearing seat | end
 *
 * The gears slide on from the free side, up against the stop, and a collar or a
 * ring keeps them there. A step down at each end gives the bearing an edge to
 * sit against. Splines run on from the last gear to the free side, because a
 * cutter has to come out somewhere and the gears have to go on over them. So do
 * the flats of a hexagon cut on a round bar. Hex bar is the other way round: it is
 * never thicker than it was bought, so a second collar takes the place of the stop.
 *
 * Nothing here is typed in twice: it is all worked out from the gears on the
 * shaft and where js/gearbox.js put them. z is along the shaft, as it is there.
 * The top of the box is small z.
 */

import { resolveBore, keyForBore, cornersOf } from './bore.js';
import { shaftForTorque, materialOf } from './strength.js';

export const STOPS = ['top', 'bottom', 'none'];
export const HOLDS = ['collar', 'ring', 'none'];
export const HOLD_LABEL = { collar: 'Collar', ring: 'Snap ring', none: 'Nothing', screw: 'End screw' };

/** Set collars, DIN 705: hole, outside, width. Slides on, held by a grub screw. */
export const COLLARS = Object.freeze([
  [3, 7, 5], [4, 8, 5], [5, 10, 6], [6, 12, 8], [8, 16, 8], [10, 20, 10], [12, 22, 12], [15, 25, 12],
  [16, 28, 12], [20, 32, 14], [25, 40, 16], [30, 45, 16], [35, 56, 16], [40, 63, 18], [45, 70, 18],
  [50, 80, 18], [60, 90, 20], [70, 100, 20], [80, 110, 22],
]);

/** Snap rings, DIN 471: shaft, ring thickness, diameter at the bottom of the groove. */
export const SNAP_RINGS = Object.freeze([
  [3, 0.4, 2.8], [4, 0.4, 3.8], [5, 0.6, 4.8], [6, 0.7, 5.7], [8, 0.8, 7.6], [10, 1, 9.6], [12, 1, 11.5],
  [15, 1, 14.3], [17, 1, 16.2], [20, 1.2, 19], [25, 1.2, 23.9], [30, 1.5, 28.6], [35, 1.5, 33],
  [40, 1.75, 37.5], [45, 1.75, 42.5], [50, 2, 47], [55, 2, 52], [60, 2, 57], [65, 2.5, 62], [70, 2.5, 67],
  [75, 2.5, 72], [80, 2.5, 76.5], [90, 3, 86.5], [100, 3, 96.5],
]);

/** Lengths parallel keys are sold in. */
const KEY_LENGTHS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 70, 80, 90, 100, 110, 125, 140, 160, 180, 200];

/** The table row for a size, or the next one up, scaled for anything past the end. */
function sized(table, d) {
  const row = table.find(([bore]) => bore >= d - 1e-9) || table[table.length - 1];
  return { row, exact: Math.abs(row[0] - d) < 1e-9 };
}
export function collarFor(d) {
  const { row: [bore, D, w], exact } = sized(COLLARS, d);
  return { D: Math.max(D, exact ? D : d + (D - bore)), w, exact };
}
export function snapRingFor(d) {
  const { row: [bore, s, groove], exact } = sized(SNAP_RINGS, d);
  return { s, groove: exact ? groove : d * (groove / bore), exact };
}

const half = (value) => Math.round(value * 2) / 2;

/** Wing nuts, DIN 315, and the washer under one: thread, across the wings, height, washer outside, washer thickness. */
const WING_NUTS = Object.freeze([
  [3, 16, 8, 7, 0.5], [4, 20, 10.5, 9, 0.8], [5, 26, 13, 10, 1], [6, 33, 17, 12, 1.6], [8, 39, 20, 16, 1.6],
  [10, 51, 25, 20, 2], [12, 65, 33.5, 24, 2.5], [16, 73, 37.5, 30, 3],
]);
/** The nut for a thread. Past 16 mm no hand is strong enough, so it is a plain one for a spanner. */
export function nutFor(d, wings = true) {
  if (d > 16 || !wings) return { wing: false, span: half(d * 1.75), h: half(d * 0.8), boss: half(d * 1.75), washer: half(d * 1.85), t: half(d * 0.15) };
  const row = WING_NUTS.find(([size]) => size >= d) ?? WING_NUTS[0];
  const k = d / row[0];
  return { wing: true, span: row[1] * k, h: row[2] * k, boss: d * 2, washer: row[3] * k, t: row[4] * k };
}

/** A nut and its washer as flat shapes: `a` out from the wall, `r` across the shaft. */
export function nutOutline({ washer, t, boss, span, h, wing }) {
  const mirror = (half) => [...half, ...half.map(({ a, r }) => ({ a, r: -r })).reverse()];
  const top = t + h;
  return [
    mirror([{ a: 0, r: washer / 2 }, { a: t, r: washer / 2 }]),
    mirror(wing ? [{ a: t, r: boss / 2 }, { a: t + h * 0.25, r: boss / 2 }, { a: t + h * 0.62, r: span / 2 }, { a: top, r: span / 2 }, { a: top, r: span * 0.36 }, { a: t + h * 0.5, r: boss * 0.42 }]
      : [{ a: t, r: boss / 2 }, { a: top, r: boss / 2 }]),
  ];
}

/**
 * The key for one gear: the longest stocked one that stays inside the hub.
 * `depth` is how far the slot goes into the shaft, which is the deeper of the two.
 */
export function keyFor(bore, width) {
  if (bore.type !== 'keyway' && bore.type !== 'keyway2') return null;
  const table = keyForBore(bore.diameter);
  const room = Math.max(1, width - 2);
  const length = [...KEY_LENGTHS].reverse().find((l) => l <= room) ?? room;
  // A slot somebody made wider takes a key of the same proportions.
  const k = bore.slotWidth / table.b;
  return { width: bore.slotWidth, height: table.h * k, depth: table.t1 * k, length, count: bore.count };
}

/**
 * The torque a key can pass on before its side is crushed, N·m. The side of the
 * key standing up in the hub is what pushes, and the rounded ends do not count.
 */
export const keyTorque = (key, d, material) => (key.count * materialOf(material).crush
  * d * (key.height - key.depth) * Math.max(0, key.length - key.width)) / 2000;

/**
 * The torque a hexagon can pass on before the hole goes round, N·m. Each flat
 * pushes with the half of it behind the corner, hardest at the corner and not at
 * all in the middle, which adds up to pressure × width × flats² / 6.
 * ponytail: a close fit. A loose one starts on a line and beds in as it wears.
 */
export const hexTorque = (flats, width, material) => (materialOf(material).crush * width * flats ** 2) / 6000;

/** The same for one flat side: only the half of it behind the corner pushes, so it passes on a lot less. `flat` is from the flat to the other side. */
export const flatTorque = (d, flat, width, material) => (materialOf(material).crush * width * ((d / 2) ** 2 - (flat - d / 2) ** 2)) / 3000;

/** A gear on a shaft of thickness `body`, and the bush in it if it does not turn with that shaft. */
export function gearOnShaft(gear, { d, bore = null, body, still = false }) {
  const own = still || gear.loose;
  return [
    { kind: 'gear', id: gear.id, name: gear.name, z0: gear.z0, z1: gear.z1, d: own ? gear.bore.diameter : d, D: gear.r * 2, bore, held: gear.held, ...(gear.loose ? { loose: true } : {}), groove: gear.groove || null, ...(gear.features?.length ? { features: gear.features } : {}), ...(gear.skirt?.length ? { skirt: gear.skirt } : {}) },
    ...(still || (gear.loose && gear.held) ? [{ kind: 'bush', z0: gear.z0, z1: gear.z1, d: body, D: gear.bore.diameter, ...(gear.loose ? { loose: true, for: gear.id, name: gear.name, slip: gear.slip } : {}) }] : []),
  ];
}

/**
 * Lay out one shaft.
 *
 * @param {object} shaft  from `shaftsOf`, with `z0 z1 reach bearings` filled in
 * @param {Array}  gears  what sits on it: `{ id, name, z0, z1, bore, r, held }`,
 *                        `bore` in the form js/bore.js takes, `held` false for a
 *                        ring gear, which is a cup and has no hole
 * @param {{wall:number, twist?:number}} box  `twist` is the MPa it is sized for
 */
export function layShaft(shaft, gears, { wall, twist }) {
  const set = shaft.settings || {};
  const own = [...gears].sort((a, b) => a.z0 - b.z0);
  const first = own[0];
  const last = own[own.length - 1];
  const d = shaft.d;
  // With no bearing a hexagon is still turned round where it runs in the wall.
  const seat = shaft.bearing?.d ?? (shaft.hex ? shaft.flats * 0.9 : d);
  const inWall = shaft.bearing?.B ?? wall;
  // A shaft clamped in a slot has a nut on each end of it, outside the wall. So does one that is bolted in.
  const held = shaft.still ? shaft.bearing.kind : null;
  const nut = held && held !== 'press' ? nutFor(seat, held === 'slot') : null;

  const bores = Object.fromEntries(own.filter((g) => g.held).map((g) => [g.id, resolveBore(g.bore)]));
  // The ones that turn with it. The others run on a bush of their own.
  const fixed = Object.keys(bores).filter((id) => !own.find((g) => g.id === id).loose);
  const splines = Object.values(bores).filter((b) => b.type === 'spline');
  const spline = splines[0] || null;
  const hex = shaft.hex ? { flats: shaft.flats, kind: shaft.hex } : null;
  // The deepest flat that any gear on it asks for, all along where the gears are.
  const flats = hex || spline ? [] : fixed.map((id) => bores[id]).filter((b) => b.type === 'flat').map((b) => b.flat);
  const flat = flats.length ? Math.min(...flats) : null;
  // The teeth of a spline stand out from the shaft, so everything has to clear them.
  // So do the corners of a hexagon, and a hole for those is rounded up.
  const body = hex ? cornersOf(hex.flats) : spline ? Math.max(d, spline.majorDiameter) : d;
  const clear = hex ? Math.ceil(body * 10) / 10 : body;

  const problems = [];
  const parts = [];
  const cuts = [];

  /* -- which way things slide on ------------------------------------------ */

  // Held at one end only, the gear has to go on from the other.
  const only = shaft.reach.top === shaft.reach.bottom ? null : shaft.reach.top ? 'top' : 'bottom';
  // Where a planetary set is in the way nothing can stand beside the gear, so it is pressed on flush with the end.
  const shut = shaft.shut ?? {};
  let stop = hex?.kind === 'bar' || shaft.floats ? 'none' : STOPS.includes(set.stop) && !shut[set.stop] ? set.stop : only || 'top';
  const edge = {
    top: shaft.reach.top ? shaft.z0 + inWall : first.z0,
    bottom: shaft.reach.bottom ? shaft.z1 - inWall : last.z1,
  };
  const room = { top: first.z0 - edge.top, bottom: edge.bottom - last.z1 };
  // Something sitting against a gear on one side, `w` wide.
  const beside = (side, w) => (side === 'top' ? { z0: first.z0 - w, z1: first.z0 } : { z0: last.z1, z1: last.z1 + w });

  let flange = null;
  const crowded = stop !== 'none' && shaft.reach[stop] && room[stop] < 1.5;
  if (crowded) {
    problems.push({ level: 'warn', text: `${shaft.name}: there is only ${mm(Math.max(0, room[stop]))} between the bearing and the gear, which is too little for an end stop. Leave more gap beside the gears.` });
    stop = 'none';
  }
  if (stop !== 'none') {
    const D = Math.max(set.stopD || half(body * 1.3 + 1), Math.max(body, d) + 1);
    const wanted = set.stopW || Math.max(2, half(d * 0.2));
    const w = shaft.reach[stop] ? Math.min(wanted, room[stop] - 0.5) : wanted;
    flange = { kind: 'stop', side: stop, D, ...beside(stop, w) };
  }

  const holdOn = (side) => {
    const collar = collarFor(clear);
    const ring = snapRingFor(body);
    if (!shaft.reach[side]) return { kind: 'screw', side, D: half(body * 1.5), ...beside(side, 2) };
    const kind = HOLDS.includes(set.hold) ? set.hold
      : collar.w <= room[side] - 0.5 ? 'collar' : ring.s + 1 <= room[side] ? 'ring' : 'none';
    if (kind === 'none') return null;
    if (kind === 'ring') return { kind, side, D: body * 1.12, groove: ring.groove, ...beside(side, ring.s) };
    if (collar.w > room[side]) {
      problems.push({ level: 'warn', hits: [`shaft ${shaft.id}`], text: `${shaft.name}: the collar is ${mm(collar.w)} wide and there is ${mm(Math.max(0, room[side]))} for it. Use a snap ring, or leave more gap beside the gears.` });
    }
    return { kind, side, D: collar.D, exact: collar.exact, ...beside(side, collar.w) };
  };
  const sides = ['top', 'bottom'].filter((side) => side !== stop && !shut[side]);
  const holders = sides.map(holdOn).filter(Boolean);
  const loose = holders.length < sides.length;

  /* -- the steps ----------------------------------------------------------- */

  const out = (side) => shaft.exit === side || shaft.exit === 'both';
  const tail = set.tail || Math.max(8, Math.round(seat * 2.5));
  const steps = [];
  const inside = held === 'slot' ? 'slot' : held ? 'wall' : 'bearing';
  const step = (kind, z0, z1, D, extra = {}) => { if (z1 - z0 > 1e-6) steps.push({ kind, z0, z1, d: D, ...extra }); };

  if (shaft.reach.top) {
    if (nut) step('thread', shaft.z0 - nut.t - nut.h, shaft.z0, seat, { side: 'top' });
    else if (out('top')) step('end', shaft.z0 - tail, shaft.z0, seat, { side: 'top' });
    step(inside, shaft.z0, edge.top, seat, { side: 'top' });
  }
  const from = Math.min(edge.top, flange?.side === 'top' ? flange.z0 : Infinity);
  const to = Math.max(edge.bottom, flange?.side === 'bottom' ? flange.z1 : -Infinity);
  const seats = (a, b) => step(hex ? 'hex' : spline ? 'spline' : flat ? 'flat' : 'seat', a, b, body, hex ? { hex } : spline ? { spline } : flat ? { flat } : {});
  if (flange?.side === 'top') {
    step('gap', from, flange.z0, d);
    step('stop', flange.z0, flange.z1, flange.D);
    seats(flange.z1, to);
  } else if (flange) {
    seats(from, flange.z0);
    step('stop', flange.z0, flange.z1, flange.D);
    step('gap', flange.z1, to, d);
  } else seats(from, to);
  if (shaft.reach.bottom) {
    step(inside, edge.bottom, shaft.z1, seat, { side: 'bottom' });
    if (nut) step('thread', shaft.z1, shaft.z1 + nut.t + nut.h, seat, { side: 'bottom' });
    else if (out('bottom')) step('end', shaft.z1, shaft.z1 + tail, seat, { side: 'bottom' });
  }

  /* -- what is cut into it ------------------------------------------------- */

  for (const gear of own) {
    const bore = bores[gear.id];
    const key = bore && keyFor(bore, gear.z1 - gear.z0);
    if (!key) continue;
    const middle = (gear.z0 + gear.z1) / 2;
    cuts.push({ kind: 'key', for: gear.id, d, ...key, z0: middle - key.length / 2, z1: middle + key.length / 2 });
  }
  const endKey = (set.tailFix || (seat >= 6 ? 'keyway' : 'plain')) === 'keyway';
  for (const end of steps.filter((s) => s.kind === 'end')) {
    if (!endKey) continue;
    const key = keyFor(resolveBore({ type: 'keyway', diameter: seat }), end.z1 - end.z0);
    // Clear of the wall, open to nobody: a little in from the very end.
    const z0 = end.side === 'top' ? end.z0 + 1 : end.z1 - 1 - key.length;
    cuts.push({ kind: 'key', for: 'end', side: end.side, d: seat, ...key, z0, z1: z0 + key.length });
  }
  for (const h of holders) {
    if (h.kind === 'ring') cuts.push({ kind: 'groove', z0: h.z0, z1: h.z1, d: h.groove });
    if (h.kind === 'screw') cuts.push({ kind: 'thread', side: h.side, z0: h.side === 'top' ? first.z0 : last.z1, z1: h.side === 'top' ? first.z0 : last.z1, d: Math.max(2, Math.round(d * 0.4)) });
  }

  /* -- what goes on it, from the top of the box down ----------------------- */

  for (const b of shaft.bearings) {
    if (held === 'press') continue;
    if (!nut) parts.push({ kind: 'bearing', bush: shaft.bearing.kind === 'bush', side: b.side, z0: b.z0, z1: b.z1, d: seat, D: shaft.bearing.D, B: shaft.bearing.B });
    else parts.push({ kind: 'nut', side: b.side, ...(b.side === 'top' ? { z0: b.z0 - nut.t - nut.h, z1: b.z0 } : { z0: b.z1, z1: b.z1 + nut.t + nut.h }), d: seat, D: nut.span, nut, ...(held === 'bolt' ? { bolt: true } : {}) });
  }
  own.forEach((gear, i) => {
    parts.push(...gearOnShaft(gear, { d: hex ? body : d, bore: bores[gear.id] || null, body, still: !!nut }));
    const next = own[i + 1];
    if (next && next.z0 - gear.z1 > 0.5) {
      parts.push({ kind: 'spacer', z0: gear.z1, z1: next.z0, d: clear, D: half(body * 1.3 + 1) });
    }
  });
  for (const h of holders) parts.push({ kind: h.kind, side: h.side, z0: h.z0, z1: h.z1, d: clear, D: h.D, exact: h.exact });
  if (flange) parts.push({ kind: 'stop', side: flange.side, z0: flange.z0, z1: flange.z1, d, D: flange.D });
  parts.sort((a, b) => a.z0 + a.z1 - b.z0 - b.z1);
  parts.forEach((part, i) => { part.n = i + 1; });

  /* -- what is wrong with it ----------------------------------------------- */

  if (loose) problems.push({ level: 'info', text: `${shaft.name}: nothing keeps the gears from sliding back off. Add a collar or a snap ring, or press them on.` });
  const sixed = Object.keys(bores).filter((id) => bores[id].type === 'hex');
  const turned = own.find((g) => g.loose && g.held);
  if (turned && (hex || spline)) {
    problems.push({ level: 'warn', text: `${shaft.name}: ${turned.name} turns freely on ${hex ? 'the corners of a hexagon' : 'the teeth of a spline'}, and they would cut into its bush. Hold the other gears with a key, so the shaft is round there.` });
  }
  if (hex && sixed.length < fixed.length) {
    problems.push({ level: 'warn', text: `${shaft.name}: one gear has a hexagonal hole and another does not. The shaft is a hexagon from the first gear to the last, so give every gear on it the same hole.` });
  }
  if (!hex && spline && splines.length < fixed.length) {
    problems.push({ level: 'warn', text: `${shaft.name}: one gear is on splines and another is not. The splines stand ${mm((body - d) / 2)} proud of the shaft, so the other gear cannot slide over them. Give every gear on this shaft the same fixing.` });
  }
  if (flat && seat < d - 1e-6 && seat / 2 > flat - d / 2 + 1e-6) {
    problems.push({ level: 'warn', text: `${shaft.name}: the flat is filed deeper than the end of the shaft is turned down, so the gear cannot slide over that end. Make the flat less deep, or the shaft thicker.` });
  }
  const T = shaft.torque || 0;
  const need = shaftForTorque(T, twist);
  if (steps.some((s) => s.kind === 'end') && seat < need - 0.05) {
    problems.push({ level: 'warn', text: `${shaft.name}: the ends are ${mm(seat)} thick and carry ${Number(T.toPrecision(3))} N·m. They should be at least ${mm(Math.ceil(need * 2) / 2)}. Use a thicker shaft.` });
  }
  const keys = cuts.filter((c) => c.kind === 'key').map((cut) => {
    const gear = own.find((g) => g.id === cut.for);
    return { ...cut, torque: keyTorque(cut, cut.d, gear?.material || 'steel') };
  });
  const grips = own.filter((g) => (hex ? sixed.includes(g.id) : flat && fixed.includes(g.id) && bores[g.id].type === 'flat')).map((g) => {
    const [width, material] = [g.z1 - g.z0, g.material || 'steel'];
    return { for: g.id, name: g.name, width, material, torque: hex ? hexTorque(hex.flats, width, material) : flatTorque(d, flat, width, material) };
  });
  const slips = grips.filter((g) => T > g.torque).sort((a, b) => a.torque - b.torque)[0];
  if (slips) {
    problems.push({ level: 'warn', text: `${shaft.name}: ${slipText(slips, T, !!hex)} Use a thicker shaft, a wider gear or a stronger material.` });
  }
  const weak = keys.filter((k) => k.for !== 'end' && T > k.torque).sort((a, b) => a.torque - b.torque)[0];
  if (weak) {
    problems.push({ level: 'warn', text: `${shaft.name}: the key in ${own.find((g) => g.id === weak.for).name} would be crushed. It can pass on about ${Number(weak.torque.toPrecision(2))} N·m and the shaft carries ${Number(T.toPrecision(3))}. Use two keys, a wider gear or splines.` });
  }

  const z0 = steps[0].z0;
  const z1 = steps[steps.length - 1].z1;
  return {
    steps, cuts, parts, keys, grips, problems, stop, body, seat, spline, hex, flat,
    // One bearing is held and the other is left free to slide, or the shaft jams as it warms up.
    fixed: set.fixed || (stop === 'none' ? 'top' : stop),
    z0, z1, length: z1 - z0, thickest: Math.max(...steps.map((s) => s.d)),
    order: assembly({ shaft, flat, parts, cuts, stop, seat, length: z1 - z0, thickest: Math.max(...steps.map((s) => s.d)) }),
  };
}

const mm = (value) => `${Number(value.toFixed(1))} mm`;

/** Why a hexagon or a flat side does not hold this gear. */
export const slipText = (grip, torque, corners) => `the ${corners ? 'corners' : 'flat side'} of the shaft would wear the hole in ${grip.name} round. It can pass on about ${Number(grip.torque.toPrecision(2))} N·m and the shaft carries ${Number(torque.toPrecision(3))}.`;

export const STEP_NAME = {
  motor: 'Shaft it came with', arm: 'Middle of the arm', flat: 'Seat with a flat side',
  end: 'End that sticks out', thread: 'Threaded end', slot: 'Part in the slot', wall: 'Part in the wall', bearing: 'Bearing seat', gap: 'Gap', stop: 'End stop', seat: 'Gear seat', spline: 'Splined seat', hex: 'Hexagon',
};

/** Every step from the top end down, and everything cut into them. Sizes in mm, as text. */
export function stepRows(design, nameOf = (id) => id) {
  const v = (value) => String(Number(value.toFixed(1)));
  return {
    steps: design.steps.map((s) => ({ what: STEP_NAME[s.kind], d: s.hex ? `${v(s.hex.flats)} flats` : s.flat ? `${v(s.d)}, ${v(s.flat)} at the flat` : v(s.d), l: v(s.z1 - s.z0) })),
    cuts: design.cuts.filter((c) => c.kind !== 'thread').map((c) => ({
      what: c.kind === 'key' ? `Key slot, ${c.for === 'end' ? 'end' : nameOf(c.for)}` : 'Ring groove',
      size: c.kind === 'key' ? `${v(c.width)} × ${v(c.depth)} deep × ${v(c.z1 - c.z0)}` : `Ø${v(c.d)} × ${v(c.z1 - c.z0)}`,
      at: v(c.z0 - design.z0),
    })),
  };
}

/** What a part is called on a parts list or beside a number on the drawing. */
export function partLabel(part) {
  const size = (v) => Number(v.toFixed(1));
  switch (part.kind) {
    case 'nut': return `${part.nut.wing ? 'Wing nut' : 'Nut'} M${size(part.d)} and washer`;
    case 'bush': return `Brass bush ${size(part.d)} × ${size(part.D)} × ${size(part.z1 - part.z0)}`;
    case 'bearing': return `${part.bush ? 'Brass bush' : 'Bearing'} ${size(part.d)} × ${size(part.D)} × ${size(part.B)}`;
    case 'gear': return part.name;
    case 'motor': return part.motor.name;
    case 'arm': return 'Arm of the servo';
    case 'spacer': return `Spacer ${size(part.d)} × ${size(part.D)} × ${size(part.z1 - part.z0)}`;
    case 'collar': return `Collar ${size(part.d)} × ${size(part.D)} × ${size(part.z1 - part.z0)}`;
    case 'ring': return `Snap ring for ${size(part.d)} mm`;
    case 'screw': return 'End screw and washer';
    case 'stop': return `End stop Ø${size(part.D)}, part of the shaft`;
    default: return part.kind;
  }
}

/** A name for one thing on a shaft that survives a change to the others. */
export const partKey = (part) => part.id ?? `${part.kind}:${part.side ?? part.n}`;
export const PART_NAME = { bearing: 'Bearing', bush: 'Bush', nut: 'Nut', spacer: 'Spacer', collar: 'Collar', ring: 'Snap ring', screw: 'End screw', stop: 'End stop', motor: 'Motor', arm: 'Arm' };

/** What a part is for, for somebody pointing at it and asking. */
export function partNote(part, { fixed = null, alone = false } = {}) {
  if (part.bush) return 'A plain ring of brass or bronze, pressed into the wall. The shaft slides round inside it on a film of oil. Cheaper, quieter and smaller than balls, but it does not hold a push along the shaft.';
  switch (part.kind) {
    case 'nut': return part.bolt ? 'It holds the shaft tight in the wall, so the shaft stands still and the gears turn on it.' : 'It clamps the shaft in its slot. Loosen both, slide the shaft until the chain or belt is tight, and do them up again.';
    case 'bush': return part.loose ? 'Pressed into the gear, which turns on it by itself. The shaft only holds it up. It wants a drop of oil now and then.' : 'Pressed into the wheel. The shaft is clamped and stands still, so the wheel turns on this.';
    case 'bearing': return alone ? 'Lets the shaft turn in the wall. It is the only one, so it holds the shaft by itself.'
      : part.side === fixed ? 'Lets the shaft turn in the wall. This one is held on both sides, so it decides where the shaft sits and takes any push along it.'
        : 'Lets the shaft turn in the wall. This one may slide a little in its hole, so the shaft can grow as it warms up.';
    case 'gear': return part.loose ? 'It slides on like the others, but it is not fixed to the shaft: it turns freely, on a bush.' : part.held ? 'It slides on over the shaft until it meets what is next to it.' : 'It turns with the shaft.';
    case 'arm': return 'The flat piece of plastic that comes with a servo, also called the horn. It sits in a hollow in the gear and turns it. A screw in the middle holds it on the servo.';
    case 'motor': return part.motor.servo ? 'It turns to an angle and waits there. It has bearings of its own, and the gear hangs on them, so this shaft needs none in the box.' : 'It has bearings of its own, so this shaft needs none in the box. Everything on it hangs on the motor, so keep the gears close to it.';
    case 'spacer': return 'A loose tube that keeps two gears the right distance apart.';
    case 'collar': return 'A ring that slides on against the gear and is held by a grub screw. It keeps the gear from sliding back off.';
    case 'ring': return 'Also called a circlip. It springs open, slides along the shaft and drops into a groove. It keeps the gear from sliding back off.';
    case 'screw': return 'There is no bearing at this end, so a washer and a screw in the end of the shaft keep the gear on.';
    case 'stop': return 'A thick ring turned out of the shaft itself. The gears slide on from the other side until they meet it.';
    default: return '';
  }
}

/** What the one or the other end of a shaft is called in a drawing of it alone. */
export const endMark = (shaft, side) => shaft.marks?.[side] ?? side;

/** The order it goes together in, as instructions. */
function assembly({ shaft, flat, parts, cuts, stop, seat, length, thickest }) {
  const nut = parts.find((p) => p.kind === 'nut');
  const free = stop === 'top' ? 'bottom' : 'top';
  const long = `${Number(length.toFixed(1))} mm`;
  const out = shaft.hex === 'bar' ? [
    `Cut ${long} of hex bar, ${mm(shaft.flats)} across the flats.`,
    ...(shaft.reach.top || shaft.reach.bottom ? [`Turn ${shaft.reach.top && shaft.reach.bottom ? 'both ends' : 'the end'} down to a round ${mm(seat)}, up to where the bearing${shaft.reach.top && shaft.reach.bottom ? 's stop' : ' stops'}.`] : []),
  ] : [
    `Turn the shaft from ${Math.ceil(thickest)} mm bar, ${long} long.`,
    ...(shaft.hex ? [`Cut six flats on it, ${mm(shaft.flats)} apart, ${stop === 'none' ? 'between the bearings' : 'from the end stop to the free side'}.`] : []),
    ...(flat ? [`File or mill a flat on it, ${stop === 'none' ? 'between the bearings' : 'from the end stop to the free side'}, until ${mm(flat)} is left from the flat to the other side.`] : []),
  ];
  if (nut) out.push(`Cut an M${nut.d} thread on both ends, up to the wall.`);
  if (nut && !nut.bolt) out.push('Press the bush into the wheel, and put a drop of oil in it.');
  const row = parts.filter((p) => !['bearing', 'stop', 'bush', 'nut'].includes(p.kind));
  // Nearest the stop goes on first.
  if (stop === 'bottom') row.reverse();
  row.forEach((part, i) => {
    if (part.kind === 'gear') {
      const key = cuts.find((c) => c.for === part.id);
      if (key) out.push(`Put ${key.count > 1 ? 'both keys' : 'the key'} for ${part.name} in ${key.count > 1 ? 'their slots' : 'its slot'}: ${[key.width, key.height, key.length].map((v) => Number(v.toFixed(1))).join(' × ')} mm.`);
      if (part.loose) out.push(`Press the bush into ${part.name}, and put a drop of oil in it.`);
      out.push(shaft.floats && !i ? `Press ${part.name} on, flush with the end.` : `Slide ${part.name} on from the ${shaft.floats ? 'other end' : endMark(shaft, free)}, up to ${i || stop === 'none' ? 'what is there already' : 'the end stop'}.`);
      if (part.id.endsWith('.carrier')) out.push('Push its pins into their holes, flush with the back, and put a planet on each with a drop of oil.');
    } else if (part.kind === 'spacer') out.push(`Slide the ${Number((part.z1 - part.z0).toFixed(1))} mm spacer up against it.`);
    else if (part.kind === 'collar') out.push('Slide the collar up tight and turn its grub screw in.');
    else if (part.kind === 'ring') out.push('Snap the ring into its groove.');
    else if (part.kind === 'screw') out.push('Screw the washer onto the end.');
  });
  const bearings = parts.filter((p) => p.kind === 'bearing').length;
  if (nut?.bolt) out.push('Put the ends through the wall, with a washer and a nut on each, and do them up tight. The gears have to turn easily.');
  else if (shaft.bearing?.kind === 'press') out.push('Press the shaft into the wall, or glue it. It does not turn, but the gears on it have to turn easily.');
  else if (nut) out.push('Put both ends through their slots, with a washer and a nut on each, finger tight.', 'Slide the shaft along until the chain or belt gives a little when you press on it, and no more. Then do up both nuts.');
  else if (bearings && parts.some((p) => p.bush)) out.push(`Press ${bearings > 1 ? 'a bush into each wall' : 'the bush into the wall'}, oil ${bearings > 1 ? 'them' : 'it'}, and slide the shaft in up to the step.`);
  else if (bearings) out.push(`Press ${bearings > 1 ? 'a bearing onto each end' : 'the bearing onto its seat'}, up to the step. Push on the inner ring only.`);
  if (shaft.floats) out.push('It goes into the box together with the planetary sets at both ends of it.');
  if (shaft.exit !== 'none') out.push(`${shaft.marks ? 'Put it out through the wall' : 'Lower it into the box'}, and fit whatever it drives to the end that sticks out.`);
  return out;
}

/** A key slot as cut from above: straight sides, round ends. x along the shaft, y across it. */
export function slotOutline({ z0, z1, width }, steps = 10) {
  const r = Math.min(width, z1 - z0) / 2;
  const end = (x, from) => Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + (Math.PI * i) / steps;
    return { x: x + r * Math.cos(a), y: r * Math.sin(a) };
  });
  return [...end(z1 - r, -Math.PI / 2), ...end(z0 + r, Math.PI / 2)];
}

/** The outside line of the bare shaft, for drawing and cutting: x along it, y out from its middle. */
export function shaftOutline({ steps }) {
  // With the flat of a step on top.
  const edge = (high) => steps.flatMap((s) => [s.z0, s.z1].map((x) => ({ x, y: high(s) })));
  return [...edge((s) => (s.flat ? s.flat - s.d / 2 : s.d / 2)), ...edge((s) => -s.d / 2).reverse()];
}
