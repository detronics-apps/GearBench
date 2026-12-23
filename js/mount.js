/**
 * What holds a gearbox together, and what holds it down: screws round the lid, and
 * feet to bolt it to something. Pure.
 *
 * Neither is there until somebody asks (`model.box.screws`, `model.box.feet`), and
 * neither scales with the train, because screws come in the sizes they come in.
 *
 * A screw goes in the middle of the wall if it is thick enough. If not, the wall gets
 * an ear there, all the way down, so that it can be printed standing on its closed side.
 */

import { addOn } from './wrap.js';
import { intoRack, crossed } from './rack.js';
import { splitOf, splitProblems, sealOf } from './split.js';

/**
 * Metric screws: the hole one goes through (ISO 273, medium), the hole its thread is cut
 * in (coarse pitch), its cap head (ISO 4762) and its washer (ISO 7089), mm.
 */
export const SCREWS = Object.freeze([
  { d: 2, hole: 2.4, tap: 1.6, head: 3.8, washer: 5 }, { d: 2.5, hole: 2.9, tap: 2.05, head: 4.5, washer: 6 },
  { d: 3, hole: 3.4, tap: 2.5, head: 5.5, washer: 7 }, { d: 4, hole: 4.5, tap: 3.3, head: 7, washer: 9 },
  { d: 5, hole: 5.5, tap: 4.2, head: 8.5, washer: 10 }, { d: 6, hole: 6.6, tap: 5, head: 10, washer: 12 },
  { d: 8, hole: 9, tap: 6.8, head: 13, washer: 16 }, { d: 10, hole: 11, tap: 8.5, head: 16, washer: 20 },
]);
export const LENGTHS = [4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120];
export const screwOf = (d) => SCREWS.reduce((best, s) => (Math.abs(s.d - d) < Math.abs(best.d - d) ? s : best));
/** A size that looks right for a box this big. */
export const suggestScrew = (size, least = 3) => screwOf(Math.max(least, Math.min(10, Math.max(size.length, size.height) / 50))).d;

export const MOST_SCREWS = 40;
export const MOST_FEET = 8;
/** What has to be left of the wall on either side of a screw. */
export const rimOf = ({ d }) => Math.max(1.2, 0.4 * d);
/** The shortest screw that is at least this long, or null. */
export const screwOver = (length) => LENGTHS.find((l) => l >= length - 1e-9) ?? null;
/** How far apart screws may be before a lid bows between them. A rule of thumb, for a box that only has to stay shut. */
export const APART = 20;

const TAU = Math.PI * 2;
const round = (r, x, y, sides = 32) => Array.from({ length: sides }, (_, i) => ({ x: x + r * Math.cos((TAU * i) / sides), y: y + r * Math.sin((TAU * i) / sides) }));

/** The shape a rubber band makes round some points, anticlockwise. */
function hull(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list) => list.reduce((out, p) => {
    while (out.length > 1) {
      const [a, b] = out.slice(-2);
      if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break;
      out.pop();
    }
    return [...out, p];
  }, []);
  return [...half(sorted).slice(0, -1), ...half(sorted.reverse()).slice(0, -1)];
}

/** An outline to walk along: where you are after `s` mm, and which way is out. */
function walk(loop) {
  const far = [0];
  loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]; far.push(far[i] + Math.hypot(q.x - p.x, q.y - p.y)); });
  const long = far.at(-1);
  const at = (s) => {
    const u = ((s % long) + long) % long;
    let [low, high] = [0, loop.length];
    while (high - low > 1) { const mid = (low + high) >> 1; if (far[mid] <= u) low = mid; else high = mid; }
    const [p, q] = [loop[low], loop[(low + 1) % loop.length]];
    const t = (u - far[low]) / (far[low + 1] - far[low] || 1);
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  };
  /** Straight out, and at a corner halfway between its two sides. `lean` is how much further it is through the wall there. */
  const out = (s) => {
    const [a, p, b] = [at(s - 0.05), at(s), at(s + 0.05)];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const chord = Math.hypot(dx, dy) || 1;
    return { p, n: { x: dy / chord, y: -dx / chord }, lean: 0.1 / chord };
  };
  const corners = loop.map((p, i) => {
    const [o, q] = [loop[(i - 1 + loop.length) % loop.length], loop[(i + 1) % loop.length]];
    const turn = Math.atan2((p.x - o.x) * (q.y - p.y) - (p.y - o.y) * (q.x - p.x), (p.x - o.x) * (q.x - p.x) + (p.y - o.y) * (q.y - p.y));
    return turn > 0.6 ? far[i] : null;
  }).filter((s) => s !== null);
  return { long, at, out, corners };
}

/** How far a point is from an outline. */
const toEdge = (p, loop) => loop.reduce((least, a, i) => {
  const b = loop[(i + 1) % loop.length];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.min(least, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y));
}, Infinity);

/** Anticlockwise, without the points that are twice the same. */
function clean(loop) {
  const out = loop.filter((p, i) => { const q = loop[(i + 1) % loop.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-5; });
  return out.reduce((sum, p, i) => { const q = out[(i + 1) % out.length]; return sum + p.x * q.y - q.x * p.y; }, 0) < 0 ? out.reverse() : out;
}

/**
 * Feet on both sides of a flat bottom, as wide as the box is deep, with the holes for
 * their bolts going down. The corner over a foot is filled in, so it does not snap off there.
 * Null when the box is not even as deep as such a hole is wide.
 */
function feetOn(loop, feet, { floor, wall, proud, z0, z1 }) {
  const screw = screwOf(feet.d);
  if (z1 - z0 < screw.hole + 3) return null;
  const bottom = loop.filter((p) => Math.abs(p.y - floor) < 1e-6);
  const [x0, x1] = [Math.min(...bottom.map((p) => p.x)), Math.max(...bottom.map((p) => p.x))];
  const [right, left] = [loop.findIndex((p) => bottom.includes(p) && p.x === x1), loop.findIndex((p) => bottom.includes(p) && p.x === x0)];
  const above = Math.min(loop[(right + 1) % loop.length].y, loop[(left - 1 + loop.length) % loop.length].y) - floor;
  const thick = Math.min(Math.max(wall, screw.d), above * 0.6);
  const slope = Math.min(thick / 2, above * 0.3);
  // Far enough out for a washer, and for a screwdriver to get past the ears above it.
  const middle = Math.max(slope, proud) + screw.washer / 2 + 0.5;
  const out = middle + screw.washer / 2 + 1;
  const edge = screw.washer / 2 + 1;
  const room = z1 - z0 - 2 * edge;
  const count = Math.max(1, Math.min(feet.count, 1 + Math.floor(Math.max(0, room) / screw.washer)));
  const outline = loop.flatMap((p, i) => (i === right ? [{ x: x1 + out, y: floor }, { x: x1 + out, y: floor + thick }, { x: x1 + slope, y: floor + thick }, { x: x1, y: floor + thick + slope }]
    : i === left ? [{ x: x0, y: floor + thick + slope }, { x: x0 - slope, y: floor + thick }, { x: x0 - out, y: floor + thick }, { x: x0 - out, y: floor }]
      : bottom.includes(p) ? [] : [p]));
  const along = count > 1 ? Array.from({ length: count }, (_, i) => z0 + edge + (room * i) / (count - 1)) : [(z0 + z1) / 2];
  return {
    ...screw, outline, thick, slope, floor, x0: x0 - out, x1: x1 + out, sides: [x0, x1], z0, z1, count,
    holes: [x0 - middle, x1 + middle].flatMap((x) => along.map((z) => ({ x, z }))), top: thick + slope,
  };
}

/** Where the screws of the lid go, and the ears for them. `keepOff(x, y, r)` says whether something is in the way. */
function screwsRound(loop, asked, { floor, stands, lift, wall, thick, keepOff }) {
  const screw = screwOf(asked.d);
  const rim = screw.hole / 2 + rimOf(screw);
  const inWall = wall >= 2 * rim - 1e-9;
  // On a flat bottom nothing may stick out, so start at its right and stop at its left.
  const low = stands ? loop.reduce((best, p, i) => (Math.abs(p.y - floor) < 1e-6 && (best < 0 || p.x > loop[best].x) ? i : best), -1) : 0;
  const path = walk([...loop.slice(low), ...loop.slice(0, low)]);
  const base = stands ? loop.filter((p) => Math.abs(p.y - floor) < 1e-6).map((p) => p.x) : [];
  const start = lift + rim + 1;
  const end = path.long - (stands ? Math.max(...base) - Math.min(...base) : 0) - start;
  const apart = 3 * rim;
  const inner = path.corners.filter((s) => !stands || (s > start + apart && s < end - apart));
  const stops = stands ? [start, ...inner, end] : inner.length ? [...inner, inner[0] + path.long] : [0, path.long];
  const parts = stops.slice(1).map((b, i) => ({ a: stops[i], b, n: !stands && !inner.length ? 3 : 1 }));
  const gap = (p) => (p.b - p.a) / p.n;
  const widest = () => parts.reduce((w, p) => (gap(p) > gap(w) ? p : w));
  const total = () => parts.reduce((n, p) => n + p.n, stands ? 1 : 0);
  while (total() < MOST_SCREWS && (asked.count ? total() < asked.count : gap(widest()) > APART * screw.d) && gap(widest()) > 2 * apart) widest().n += 1;

  const placeAt = (s) => {
    const { p, n, lean } = path.out(s);
    // From the inside of the wall: half of it, or as much as the ear needs.
    const off = inWall ? -(wall * lean) / 2 : rim - wall * lean;
    return { x: p.x + n.x * off, y: p.y + n.y * off, s, n };
  };
  const spots = [];
  const settle = (s, room) => {
    for (let k = 0; k * rim * 0.5 <= room; k += 1) for (const way of k ? [1, -1] : [1]) {
      const spot = placeAt(s + (way * k * rim) / 2);
      if (stands && (spot.s < start - 1e-6 || spot.s > end + 1e-6)) continue;
      // Pushed along to just before a corner, it can end up in the edge of the next side.
      if (inWall && toEdge(spot, loop) < rim * 0.9) continue;
      if (keepOff(spot.x, spot.y, rim + 1) || spots.some((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < 2 * rim)) continue;
      spots.push(spot);
      return;
    }
  };
  for (const part of parts) for (let i = 0; i < part.n; i += 1) settle(part.a + gap(part) * i, gap(part) / 2);
  if (stands) settle(end, gap(parts.at(-1)) / 2);

  const wide = 2 * rim;
  const ears = inWall ? [] : spots.map(({ x, y, s }) => {
    const base = [-wide, -wide / 2, 0, wide / 2, wide].map((k) => { const { p, n } = path.out(s + k); return { x: p.x - (n.x * wall) / 2, y: p.y - (n.y * wall) / 2 }; });
    return hull([...round(rim, x, y), ...base]);
  });
  // As long as can be bought, with twice its width of thread, but not out of the far side.
  const deep = thick - 1.5;
  const fits = LENGTHS.filter((l) => l - wall + screw.d / 2 <= deep && l > wall);
  const length = fits.find((l) => l - wall >= 2 * screw.d - 1e-9) ?? fits.at(-1) ?? null;
  const sorted = spots.map((p) => p.s).sort((a, b) => a - b);
  const gaps = sorted.map((s, i) => (i ? s - sorted[i - 1] : stands ? 0 : s + path.long - sorted.at(-1)));
  return {
    ...screw, rim, inWall, ears, length, most: APART * screw.d, gap: Math.max(0, ...gaps),
    spots: spots.map(({ x, y }) => ({ x, y })), depth: length ? length - wall + screw.d / 2 : 0, grip: length ? length - wall : 0,
  };
}

/**
 * Everything that is added to a box, and its outlines with that on.
 *
 * @param {Array} loop the outline of the box without it
 * @param {object} box `screws` and `feet` as asked for, `floor` if it has a flat bottom,
 *        `stands` if it stands on that, and `z0`, `z1`, `wall` and `racks`
 * @returns {{screws:object|null, feet:object|null, tray:Array, lid:Array}} the feet are on the
 *          tray only, because the lid has to come off when it is bolted down
 */
export function mountOf(loop, { screws: lidded, feet: wanted, split: opens = null, inner = null, shafts = [], fixings = [], rings = [], quads = [], floor, stands = false, z0, z1, wall, racks = [] }) {
  const bare = clean(loop);
  const split = opens ? splitOf(bare, inner, { asked: opens, shafts, fixings, rings, quads, floor: stands || wanted ? floor : null, foot: wanted ? 1.5 * Math.max(wall, screwOf(wanted.d).d) : 0, z0, z1, wall }) : null;
  const halves = split && !split.no;
  // Halves have no lid to screw down, and the feet are as long as all of it.
  const asked = halves ? null : lidded;
  const from = halves ? z0 : z0 + wall;
  const size = asked && screwOf(asked.d);
  // How far an ear sticks out, or the flange round a split.
  const proud = halves ? split.wide : size ? Math.max(0, size.hole + 2 * rimOf(size) - wall) : 0;
  const feet = wanted && floor !== null ? feetOn(halves ? split.outline : bare, wanted, { floor, wall, proud, z0: from, z1 }) : null;
  const keepOff = (x, y, r) => racks.some(({ place }) => intoRack(place, { x, y, r }) > 0);
  const screws = asked ? screwsRound(bare, asked, { floor, stands: stands || !!feet, lift: feet?.top ?? 0, wall, thick: z1 - from, keepOff }) : null;
  if (halves) return { screws: null, feet, split, tray: feet?.outline ?? split.outline, lid: feet?.outline ?? split.outline, shallow: !!wanted && floor !== null && !feet };
  const [tray, lid] = [feet?.outline ?? bare, bare].map((outline) => (screws?.ears ?? []).reduce((so, ear) => addOn(so, ear) ?? so, outline));
  return { screws, feet, split, tray, lid, shallow: floor !== null && !!wanted && !feet };
}

const mm = (v) => Number(v.toFixed(1));

/** What is wrong with them, and what to do about it. */
export function mountProblems({ screws, feet, split, shallow }, asked, racks) {
  const out = splitProblems(split);
  if (shallow) out.push({ level: 'warn', text: `The box is not deep enough for feet with M${asked.d} bolts, so there are none. Use smaller ones under Screws and feet.` });
  if (screws && screws.grip < 1.2 * screws.d) out.push({ level: 'warn', text: `The box is not deep enough for M${screws.d} screws to hold in. Use smaller ones under Screws and feet.` });
  if (screws && screws.gap > screws.most * 1.4) out.push({ level: 'warn', text: `Two screws of the lid are ${mm(screws.gap)} mm apart, and the lid can bow up between them. About ${screws.most} mm is as far as M${screws.d} should go.` });
  for (const { name, place } of feet ? racks : []) if ([[feet.x0, feet.sides[0]], [feet.sides[1], feet.x1]].some(([a, b]) => crossed(place.corners, [{ x: a, y: feet.floor }, { x: b, y: feet.floor }, { x: b, y: feet.floor + feet.top }, { x: a, y: feet.floor + feet.top }]))) {
    out.push({ level: 'warn', text: `${name} comes out where a foot is, so that foot is cut through and has no holes. Point the rack another way, or leave the feet off.` });
  }
  if (feet && feet.count < asked.count) out.push({ level: 'warn', text: `Only ${feet.count} M${feet.d} ${feet.count > 1 ? 'bolts fit' : 'bolt fits'} along each foot, not ${asked.count}. The box is ${mm(feet.z1 - feet.z0)} mm deep there.` });
  return out;
}

/** Screws, feet and the split from a file or a link: only sizes there are. */
export function mountFrom(box, { within }) {
  const own = (raw, most, count) => (raw && typeof raw === 'object' ? { d: screwOf(within(raw.d, 2, 10, 4)).d, count: Math.round(within(raw.count, 0, most, count)) } : null);
  const [screws, feet] = [own(box?.screws, MOST_SCREWS, 0), own(box?.feet, MOST_FEET, 2)];
  const split = box?.split && typeof box.split === 'object' ? { d: screwOf(within(box.split.d, 2, 10, 5)).d, seal: sealOf(within(box.split.seal, 0, 1, 0)).t } : null;
  return { ...(screws ? { screws } : {}), ...(split ? { split } : {}), ...(feet ? { feet: { ...feet, count: Math.max(1, feet.count) } } : {}) };
}
