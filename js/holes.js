/**
 * Round things on the side of a gear: holes through it, and pins standing on it. Pure.
 *
 * A hole that saves weight, a handle, a pin for a lever to follow and the holes that
 * lock two stacked gears together are all one thing: a circle somewhere on the flat
 * of the gear, repeated round the middle. So there is one list on a gear, and this
 * is the only place that knows whether something on it fits, and what stops it.
 *
 * One entry: `{ kind: 'hole' | 'pin' | 'dowel', d, r, count, start }`. A pin is part
 * of its gear, and has a `side` and a `height`. A dowel is not: it is a loose pin,
 * `d` thick, through this gear and the one named by `into`, out of what `stock` says.
 * js/gearbox.js gives both of them the same holes, so a gear itself only ever has
 * holes and pins.
 *
 * Millimetres, and degrees clockwise from the top, where a key slot is.
 * Coordinates as in js/involute.js: x right, y up.
 */

import { gearOutline } from './involute.js';
import { bevelVolume } from './bevel.js';
import { boreOutline, resolveBore, ARM_PLAY } from './bore.js';
import { materialOf } from './strength.js';

const TAU = Math.PI * 2;

/** More patterns than this on one gear is a drawing nobody can read. */
export const MAX_FEATURES = 8;
export const MAX_COUNT = 60;

/** How much wider the holes are than the loose pin through them, mm. */
export const PIN_PLAY = 0.2;

/**
 * Steel dowel pins to DIN 6325 as one supplier (Ganter) stocks them: diameter, then
 * the lengths. 14 mm is left out because it comes in few lengths.
 */
const LENGTHS = [5, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 45, 50, 55, 60, 70, 80, 90, 100, 120];
const run = (from, to, not = 0) => LENGTHS.filter((l) => l >= from && l <= to && l !== not);
const DOWELS = new Map([
  [2, run(5, 20)], [2.5, run(6, 28)], [3, run(6, 32)], [4, run(6, 40)], [5, run(8, 50)], [6, run(10, 60)], [8, run(12, 80)],
  [10, run(16, 100, 18)], [12, run(16, 120, 18)], [16, [40, 50, 60, 70, 80]], [20, [32, 36, 40, 50, 60, 80, 100]],
]);

/** What the pins between two gears can be: bought to length, or cut from something you have. */
export const PIN_STOCK = {
  dowel: { id: 'dowel', label: 'Dowel pin', sizes: [...DOWELS.keys()], material: 'hardened', hint: 'Hardened steel, ground round and sold in fixed lengths (DIN 6325).' },
  rod: { id: 'rod', label: 'Rod', sizes: [2, 3, 4, 5, 6, 8, 10, 12], cut: true, material: 'steel', hint: 'Plain round steel rod, cut to length.' },
  filament: { id: 'filament', label: 'Filament', sizes: [1.75, 2.85], cut: true, material: 'pla', hint: 'A piece of filament for a 3D printer, cut to length. Good for light loads.' },
};
export const stockOf = (f) => PIN_STOCK[f.stock] ?? PIN_STOCK.dowel;
/** The size there is at or under this one. */
export const pinSize = (d, stock) => stockOf({ stock }).sizes.filter((s) => s <= d + 1e-6).pop() ?? stockOf({ stock }).sizes[0];
/** The lengths sold that do not stick out of `long` mm of gears, shortest first. None for what is cut. */
export const pinLengths = (f, long) => (stockOf(f).cut ? [] : (DOWELS.get(f.d) ?? []).filter((l) => l <= long + 1e-6));
/** How long the pins are: as asked if that can be had, or else as long as goes in. Longer holds straighter. */
export function pinLength(f, long) {
  if (stockOf(f).cut) return Math.min(f.length || Infinity, Math.floor(long * 10 + 1e-6) / 10);
  const lengths = pinLengths(f, long);
  return lengths.includes(f.length) ? f.length : lengths.at(-1) ?? 0;
}

/** The rim under the teeth, in tooth depths. Thinner, and it bends along with every tooth (AGMA 2001). */
export const RIM = 1.2;

/** The middle of every circle in one pattern. */
export const spotsOf = ({ r, count, start = 0 }) => Array.from({ length: count }, (_, i) => {
  const a = TAU / 4 - (start * Math.PI) / 180 - (TAU * i) / count;
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
});

/** The flat of a gear: from its shaft hole, or the far end of a slot in it, out to the roots of the teeth. */
export function roomOn(geometry, bore = null) {
  const hole = bore && bore.diameter > 0 ? resolveBore(bore) : null;
  // ponytail: a servo's arm takes a whole circle, also between its arms. Holes there would need the real shape.
  return { inner: hole?.pocket ? hole.pocket.long / 2 + ARM_PLAY : hole ? hole.radius + hole.slotDepth : 0, outer: geometry.rf, m: geometry.m, depth: Math.abs(geometry.wholeDepth) };
}

/** The least metal to leave beside one. A hole weakens the gear; a pin only has to stand on something. */
const wallBy = (f, room) => (f.kind === 'pin' ? 0.4 : Math.max(0.8, room.m));

/** Two pins on opposite sides of a gear never meet. */
const meet = (a, b) => a.kind === 'hole' || b.kind === 'hole' || a.side === b.side;

/** How far apart the nearest two of these patterns are, middle to middle. */
function apart(a, b) {
  const others = spotsOf(b);
  let least = Infinity;
  for (const p of spotsOf(a)) for (const q of others) least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y));
  return least;
}

const BY = { bore: 'the shaft hole', rim: 'the roots of the teeth', self: 'each other' };
/** "the 6 holes", "the pin", "the holes for the pins to Output". */
const theOne = (f) => (f.to ? `the holes for the pins to ${f.toName}` : f.count > 1 ? `the ${nameOf(f)}` : `the ${f.kind}`);

/** The metal left on every side of a pattern, thinnest first: beside what, and the least there should be. */
export function metalBeside(f, room, others = []) {
  const wall = wallBy(f, room);
  return [
    room.inner > 0 ? { by: 'bore', left: f.r - f.d / 2 - room.inner } : null,
    { by: 'rim', left: room.outer - f.r - f.d / 2 },
    f.count > 1 ? { by: 'self', left: 2 * f.r * Math.sin(Math.PI / f.count) - f.d } : null,
    ...others.filter((o) => meet(f, o)).map((o) => ({ by: 'other', what: theOne(o), left: apart(f, o) - (f.d + o.d) / 2, wall: Math.max(wall, wallBy(o, room)) })),
  ].filter(Boolean).map((x) => ({ what: BY[x.by], wall, ...x })).sort((a, b) => a.left - b.left);
}

/** The biggest this pattern can be where it is, mm, and what stops it. */
export function biggest(f, room, others = []) {
  // Two neighbours of one pattern grow towards each other, so they meet twice as soon. Everything else at half the pace.
  const [first] = metalBeside({ ...f, d: 0 }, room, others)
    .map(({ by, what, left, wall }) => ({ what, d: (left - wall) * (by === 'self' ? 1 : 2) })).sort((a, b) => a.d - b.d);
  return { d: Math.max(0, first.d), by: first.what };
}

/** Whether a pattern can be made at all: nothing in it runs into anything else. For a 3D file, which has to be right. */
export const possible = (f, room, others = []) => f.d > 0 && metalBeside(f, room, others)[0].left > 0.01;

/** How it is spoken of: "6 holes", "a pin". */
export const nameOf = (f) => (f.count > 1 ? `${f.count} ${f.kind}s` : `a ${f.kind}`);
const mm = (v) => String(Number(v.toFixed(1)));
/** The same for a parts list or a button. */
export const labelOf = (f) => `${f.count > 1 ? `${f.count} ` : ''}${f.kind}${f.count > 1 ? 's' : ''} Ø${mm(f.d)}${f.kind === 'pin' ? ` × ${mm(f.height)}` : ''}`;

/** What is wrong with what is on a gear, and what to do about it. */
export function sideProblems(features, room) {
  const out = [];
  features.forEach((f, i) => {
    // Of two that are too close only the later one says so.
    const beside = metalBeside(f, room, features.slice(0, i));
    const [least] = beside;
    // A pin near an edge is fine. A pin near a hole weakens the metal round the hole.
    const thin = beside.find((x) => x.left < x.wall - 1e-6 && (f.kind === 'hole' || x.wall > wallBy(f, room)));
    const them = theOne(f);
    const some = `${them[0].toUpperCase()}${them.slice(1)}`;
    const verb = f.count > 1 || f.to ? '' : 's';
    if (least.left <= 0) {
      out.push({ level: 'error', text: `${some} run${verb} into ${least.what}. ${verb ? 'Make it smaller, or move it.' : 'Make them smaller, use fewer, or move them.'}` });
    } else {
      const rim = room.outer - f.r - f.d / 2;
      if (thin) out.push({ level: 'warn', text: `Only ${thin.left.toFixed(1)} mm is left between ${thin.by === 'self' ? them : `${them} and ${thin.what}`}. Under ${mm(thin.wall)} mm that is where the gear cracks.` });
      // A pin fills its hole and holds the rim up, so only an empty one needs that much over it.
      else if (f.kind === 'hole' && !f.to && rim < RIM * room.depth - 1e-6) out.push({ level: 'warn', text: `${some} leave${verb} a rim of ${mm(rim)} mm under the teeth. Under ${mm(RIM * room.depth)} mm it bends along with every tooth, and the teeth carry less than the numbers here say.` });
    }
  });
  return out;
}

/* -------------------------------------------------- somewhere to start -- */

const down = (v) => (v >= 3 ? Math.floor(v * 2) / 2 : Math.floor(v * 10) / 10);
const tenth = (v) => Math.round(v * 10) / 10;

/** Turn it, and then make it smaller, until it has a place among what is there already. */
function placed(f, room, others) {
  for (let d = f.d; d >= 1; d = down(d * 0.85)) {
    for (let start = 0; start < 360 / f.count; start += 5) {
      const next = { ...f, d, start };
      if (biggest(next, room, others).d >= d - 1e-9) return next;
    }
  }
  return null;
}

/** Holes that take out the most and still leave a rim, a hub and spokes. Null if there is no room for any. */
export function suggestHoles(room, others = []) {
  const wall = wallBy({ kind: 'hole' }, room);
  const inner = room.inner + Math.max(wall, room.inner * 0.3);
  const outer = room.outer - RIM * room.depth;
  let best = null;
  for (let count = 3; count <= 12; count += 1) {
    const s = Math.sin(Math.PI / count);
    // Pushed out against the rim, with a spoke a quarter as wide as a hole.
    const d = down(Math.min(outer - inner, (2 * outer * s) / (1.25 + s), (2 * outer * s - 1.5 * wall) / (1 + s)));
    if (d >= 2 && (!best || count * d * d > best.count * best.d * best.d)) best = { kind: 'hole', d, r: Math.floor((outer - d / 2) * 10) / 10, count, start: 0 };
  }
  return best && placed(best, room, others);
}

/** One pin near the edge: a handle to turn it by, or something for a lever to follow. */
export function suggestPin(room, others = [], { d = 5, height = 8, side = 'bottom', tall = Infinity } = {}) {
  const wide = down(Math.min(d, room.outer - room.inner - 1.6));
  return wide < 1 ? null : placed({ kind: 'pin', d: wide, r: tenth(room.outer - wide / 2 - 0.8), count: 1, start: 0, side, height: Math.min(height, Math.max(1, Math.floor(tall - 1))) }, room, others);
}

/** A handle for a thumb and a finger, no thicker than the gear has room for. */
export const suggestHandle = (room, others = [], side = 'bottom') => {
  const d = Math.max(4, Math.min(12, Math.round(room.outer / 4)));
  return suggestPin(room, others, { d, height: Math.round(d * 2.5), side });
};

/**
 * Loose pins through two gears on one shaft: as thick and as far out as both have
 * room for, because both make them stronger. Dowel pins if there are any that fit. `clear` is the radius of whatever
 * stands between the two, and `long` is from the outside of one to the outside of
 * the other.
 */
export function suggestDowels(here, there, { into, long, gap = 0, clear = 0, on = [], under = [] }) {
  const m = Math.max(here.m, there.m);
  const room = { inner: Math.max(here.inner, there.inner), outer: Math.min(here.outer, there.outer), m, depth: Math.max(here.depth, there.depth) };
  const wall = wallBy({ kind: 'hole' }, room);
  for (const { d, stock } of Object.values(PIN_STOCK).flatMap(({ id, sizes }) => sizes.filter((s) => s <= Math.max(3, room.outer * 0.3)).reverse().map((d) => ({ d, stock: id })))) {
    const hole = d + PIN_PLAY;
    const r = Math.floor((room.outer - wall - hole / 2) * 10) / 10;
    // It has to reach as deep into each gear as it is thick, or there is nothing to push on.
    if (r - d / 2 < clear + 0.3 || pinLength({ d, stock }, long) < gap + 2 * Math.min(d, (long - gap) / 4)) continue;
    for (let start = 0; start < 120; start += 5) {
      if (biggest({ kind: 'hole', r, count: 3, start }, room, [...on, ...under]).d >= hole - 1e-9) return { kind: 'dowel', stock, d, r, count: 3, start, into };
    }
  }
  return null;
}

/* ------------------------------------------------- strength and weight -- */

/**
 * What a ring of loose pins between two gears can pass on, N·m, and how they give.
 *
 * Each pin is pushed one way by one gear and the other way by the next, with the gap
 * between them. It gives in one of three ways: it tilts and crushes the edges of both
 * holes, it bends where it is held, or it shears off. Johansen worked this out for
 * bolts in timber (the European yield model); here with a gap, and with the weaker
 * material and the shallower hole for both sides.
 * ponytail: every pin pulls its weight. Real ones are never quite in line, so give
 * a long row of thin pins some room above this.
 */
export function dowelTorque({ d, r, count, gap, depth, stock }, one, other) {
  const { sigma, crush } = materialOf(stockOf({ stock }).material);
  // The push a millimetre of hole can take, or of the pin in it if that is softer.
  const c = Math.min(crush, materialOf(one).crush, materialOf(other).crush) * d;
  const can = {
    crush: c * (Math.sqrt(gap ** 2 + 2 * depth * gap + 2 * depth ** 2) - gap - depth),
    bend: c * (Math.sqrt(gap ** 2 / 4 + (sigma * Math.PI * d ** 3) / 16 / c) - gap / 2),
    shear: (sigma * 0.577 * Math.PI * d ** 2) / 4 / (4 / 3),
  };
  const by = Object.keys(can).sort((x, y) => can[x] - can[y])[0];
  return { torque: (can[by] * count * r) / 1000, by };
}

const areaOf = (loop) => Math.abs(loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + (p.x * q.y - q.x * p.y) / 2;
}, 0));

/** About how many grams a gear is. Flanges and grooves are left out. */
export function gramsOf(geometry, { width, bore = null, features = [], material }) {
  const hole = bore && bore.diameter > 0 ? boreOutline(bore) : null;
  // ponytail: the hole as long as the whole gear, though near the narrow end there is a little less round it.
  if (geometry.cone) return ((bevelVolume(geometry.cone) - (hole ? areaOf(hole) * (geometry.cone.back - geometry.cone.front) : 0)) / 1000) * materialOf(material).density;
  const flat = areaOf(gearOutline(geometry, { flankSteps: 6, tipSteps: 2, rootSteps: 3 })) - (hole ? areaOf(hole) : 0);
  const hollow = hole?.pocket ? (areaOf(hole.pocket.loop) - areaOf(hole)) * hole.pocket.depth : 0;
  const round = features.reduce((sum, f) => sum + (f.kind === 'pin' ? f.height : -width) * f.count * Math.PI * (f.d / 2) ** 2, 0);
  return ((flat * width - hollow + round) / 1000) * materialOf(material).density;
}
