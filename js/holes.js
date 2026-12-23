/**
 * Round things on the side of a gear: holes through it, and pins standing on it. Pure.
 *
 * A hole that saves weight, a handle, a pin for a lever to follow and the pins that
 * lock two stacked gears together are all one thing: a circle somewhere on the flat
 * of the gear, repeated round the middle. So there is one list on a gear, and this
 * is the only place that knows whether something on it fits, and what stops it.
 *
 * One entry: `{ kind: 'hole' | 'pin', d, r, count, start }`, and for a pin also
 * `side`, `height`, and `into` when it goes into the gear beside it. js/gearbox.js
 * works out the holes that one needs; nobody has to keep two lists the same.
 *
 * Millimetres, and degrees clockwise from the top, where a key slot is.
 * Coordinates as in js/involute.js: x right, y up.
 */

import { gearOutline } from './involute.js';
import { boreOutline, resolveBore } from './bore.js';
import { materialOf } from './strength.js';

const TAU = Math.PI * 2;

/** More patterns than this on one gear is a drawing nobody can read. */
export const MAX_FEATURES = 8;
export const MAX_COUNT = 60;

/** How much wider the hole for a pin is than the pin, mm. */
export const PIN_PLAY = 0.3;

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
  return { inner: hole ? hole.radius + hole.slotDepth : 0, outer: geometry.rf, m: geometry.m, depth: Math.abs(geometry.wholeDepth) };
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

const BY = { bore: 'the shaft hole', rim: 'the roots of the teeth', self: 'each other', other: 'something else on this side' };

/** The metal left on every side of a pattern, thinnest first. `by` says beside what. */
export function metalBeside(f, room, others = []) {
  return [
    room.inner > 0 ? { by: 'bore', left: f.r - f.d / 2 - room.inner } : null,
    { by: 'rim', left: room.outer - f.r - f.d / 2 },
    f.count > 1 ? { by: 'self', left: 2 * f.r * Math.sin(Math.PI / f.count) - f.d } : null,
    ...others.filter((o) => meet(f, o)).map((o) => ({ by: 'other', left: apart(f, o) - (f.d + o.d) / 2 })),
  ].filter(Boolean).sort((a, b) => a.left - b.left);
}

/** The biggest this pattern can be where it is, mm, and what stops it. */
export function biggest(f, room, others = []) {
  // Two neighbours of one pattern grow towards each other, so they meet twice as soon. Everything else at half the pace.
  const [first] = metalBeside({ ...f, d: 0 }, room, others)
    .map(({ by, left }) => ({ by, d: (left - wallBy(f, room)) * (by === 'self' ? 1 : 2) })).sort((a, b) => a.d - b.d);
  return { d: Math.max(0, first.d), by: BY[first.by] };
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
    const [least] = metalBeside(f, room, features.filter((_, k) => k !== i));
    const them = f.from ? `the holes for ${f.fromName ?? 'the other gear'}’s pins` : f.count > 1 ? `the ${nameOf(f)}` : `the ${f.kind}`;
    const some = `${them[0].toUpperCase()}${them.slice(1)}`;
    const verb = f.count > 1 || f.from ? '' : 's';
    if (least.left <= 0) {
      out.push({ level: 'error', text: `${some} run${verb} into ${BY[least.by]}. ${verb ? 'Make it smaller, or move it.' : 'Make them smaller, use fewer, or move them.'}` });
    } else if (f.kind === 'hole') {
      const rim = room.outer - f.r - f.d / 2;
      if (least.left < wallBy(f, room) - 1e-6) out.push({ level: 'warn', text: `Only ${least.left.toFixed(1)} mm is left between ${least.by === 'self' ? them : `${them} and ${BY[least.by]}`}. Under ${mm(wallBy(f, room))} mm that is where the gear cracks.` });
      else if (rim < RIM * room.depth - 1e-6) out.push({ level: 'warn', text: `${some} leave${verb} a rim of ${mm(rim)} mm under the teeth. Under ${mm(RIM * room.depth)} mm it bends along with every tooth, and the teeth carry less than the numbers here say.` });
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
export function suggestPin(room, others = [], { d = 5, height = 8, side = 'bottom' } = {}) {
  const wide = down(Math.min(d, room.outer - room.inner - 1.6));
  return wide < 1 ? null : placed({ kind: 'pin', d: wide, r: tenth(room.outer - wide / 2 - 0.8), count: 1, start: 0, side, height }, room, others);
}

/** A handle for a thumb and a finger, no thicker than the gear has room for. */
export const suggestHandle = (room, others = [], side = 'bottom') => {
  const d = Math.max(4, Math.min(12, Math.round(room.outer / 4)));
  return suggestPin(room, others, { d, height: Math.round(d * 2.5), side });
};

/**
 * Pins on one gear for holes in the next: as thick and as far out as both have room
 * for, because both make them stronger. `clear` is the radius of whatever stands
 * between the two gears.
 */
export function suggestLock(here, there, { into, width, clear = 0, side = 'bottom', on = [], under = [] }) {
  const inner = Math.max(here.inner, there.inner, clear) + Math.max(0.8, here.m, there.m);
  const outer = Math.min(here.outer - 0.8, there.outer - RIM * there.depth) - PIN_PLAY / 2;
  const d = down(Math.min(outer - inner, Math.max(3, outer * 0.3)));
  if (d < 1.5) return null;
  const pin = { kind: 'pin', d, r: outer - d / 2, count: 3, start: 0, side, height: Math.min(width, Math.max(3, Math.round(d))), into };
  // What is already on the other gear is in the way as well, and there it is a hole that has to keep its distance.
  const room = { ...here, inner: inner - 0.4, outer: outer + 0.4 };
  const found = placed(pin, room, [...on, ...under.map((o) => ({ ...o, kind: 'hole', d: o.d + PIN_PLAY + 2 * there.m }))]);
  // A round number, but only inwards: outwards is the rim.
  return found && { ...found, r: Math.floor(found.r * 10) / 10 };
}

/* ------------------------------------------------- strength and weight -- */

/**
 * What a ring of pins can pass on, N·m, and how they give first. Each one is a
 * short beam out of the side of its gear, pushed at the middle of the part that is in
 * the other. It bends at its foot, or shears off, or crushes the hole.
 * ponytail: every pin pulls its weight. Real ones are never quite in line, so give
 * a long row of thin pins some room above this.
 */
export function pinTorque(pin, own, other) {
  const [a, b] = [materialOf(own), materialOf(other)];
  const arm = pin.gap + pin.depth / 2;
  const can = {
    bend: (a.sigma * Math.PI * pin.d ** 3) / 32 / arm,
    shear: (a.sigma * 0.577 * Math.PI * pin.d ** 2) / 4 / (4 / 3),
    crush: Math.min(a.crush, b.crush) * pin.d * pin.depth,
  };
  const by = Object.keys(can).sort((x, y) => can[x] - can[y])[0];
  return { torque: (can[by] * pin.count * pin.r) / 1000, by, arm };
}

const areaOf = (loop) => Math.abs(loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + (p.x * q.y - q.x * p.y) / 2;
}, 0));

/** About how many grams a gear is. Flanges and grooves are left out. */
export function gramsOf(geometry, { width, bore = null, features = [], material }) {
  const flat = areaOf(gearOutline(geometry, { flankSteps: 6, tipSteps: 2, rootSteps: 3 })) - (bore && bore.diameter > 0 ? areaOf(boreOutline(bore)) : 0);
  const round = features.reduce((sum, f) => sum + (f.kind === 'pin' ? f.height : -width) * f.count * Math.PI * (f.d / 2) ** 2, 0);
  return ((flat * width + round) / 1000) * materialOf(material).density;
}
