/**
 * Solid shapes, for looking at and for printing. Pure.
 *
 * Everything here is a closed skin of triangles: every edge is shared by exactly
 * two of them, facing outwards, which is what a slicer needs and what the tests
 * check. A shape is `Float32Array`-ready: nine numbers a triangle, millimetres,
 * x and y as in js/layout.js and z along the shafts.
 *
 * Nearly all of it is one idea: a loop of points pushed along z, with its ends
 * capped. A helical gear is the same loop turned a little at every layer.
 */

import { gearOutline, rimRadius } from './involute.js';
import { DEG, grooveOf } from './gearmath.js';
import { flangeSteps } from './pulley.js';
import { slotOutline } from './shaft.js';
import { hexagon, cornersOf, flatted } from './bore.js';
import { possible, spotsOf } from './holes.js';
import { rackOutline } from './rack.js';
import { cutOut } from './wrap.js';
import { bevelOutline } from './bevel.js';
import { fold } from './corner.js';

const TAU = Math.PI * 2;
const same = (a, b) => a.every((v, i) => Math.round(v * 1e5) === Math.round(b[i] * 1e5));

/** Collects triangles, leaving out any that have shrunk to a line between two of their corners. */
export class Skin {
  constructor() { this.out = []; }
  tri(a, b, c) {
    if (!same(a, b) && !same(b, c) && !same(c, a)) this.out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }
  /** Four corners, anticlockwise from outside. */
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** The wall between two loops of the same length, `low` under `high`. `inside` faces it inwards, and `skip` leaves pieces out. */
  wall(low, high, inside = false, skip = null) {
    for (let i = 0; i < low.length; i += 1) {
      const j = (i + 1) % low.length;
      if (skip?.(low[i], low[j])) continue;
      if (inside) this.quad(low[j], low[i], high[i], high[j]);
      else this.quad(low[i], low[j], high[j], high[i]);
    }
  }

  /** The flat ring between two loops of the same length, point for point. */
  strip(outer, inner, up) {
    for (let i = 0; i < outer.length; i += 1) {
      const j = (i + 1) % outer.length;
      if (up) this.quad(outer[i], outer[j], inner[j], inner[i]);
      else this.quad(outer[j], outer[i], inner[i], inner[j]);
    }
  }

  /**
   * The flat ring between any two loops round the same middle, both
   * anticlockwise: go round them together, always stepping on the one behind.
   */
  zip(outer, inner, up) {
    const at = (loop) => {
      const a = [Math.atan2(loop[0][1], loop[0][0])];
      for (let i = 1; i <= loop.length; i += 1) {
        const p = loop[i % loop.length];
        const q = loop[i - 1];
        const step = Math.atan2(q[0] * p[1] - q[1] * p[0], q[0] * p[0] + q[1] * p[1]);
        a.push(a[i - 1] + step);
      }
      return a;
    };
    // Start the inner one opposite the first point of the outer one.
    const from = Math.atan2(outer[0][1], outer[0][0]);
    const off = (p) => Math.abs(Math.atan2(Math.sin(Math.atan2(p[1], p[0]) - from), Math.cos(Math.atan2(p[1], p[0]) - from)));
    const start = inner.reduce((best, p, i) => (off(p) < off(inner[best]) ? i : best), 0);
    const ring = [...inner.slice(start), ...inner.slice(0, start)];
    const [a, b] = [at(outer), at(ring)];
    const shift = Math.round((a[0] - b[0]) / TAU) * TAU;
    const face = up ? (p, q, r) => this.tri(p, q, r) : (p, q, r) => this.tri(r, q, p);
    let i = 0;
    let j = 0;
    while (i < outer.length || j < ring.length) {
      const o = outer[i % outer.length];
      const n = ring[j % ring.length];
      if (j >= ring.length || (i < outer.length && a[i + 1] <= b[j + 1] + shift)) {
        face(o, outer[(i + 1) % outer.length], n);
        i += 1;
      } else {
        face(o, ring[(j + 1) % ring.length], n);
        j += 1;
      }
    }
  }

  /** A flat piece of wall with holes in it. `outer` is anticlockwise from outside, in directions of its own that `put` turns into a place. */
  panel(outer, holes, put, inside = false) {
    for (const corners of triangulate(outer, holes)) this.tri(...(inside ? corners.reverse() : corners).map(put));
  }

  /** A flat face with any number of holes in it. */
  face(outer, holes, up) {
    const z = outer[0][2];
    for (const [a, b, c] of triangulate(outer, holes)) {
      const [p, q, r] = [a, b, c].map(([x, y]) => [x, y, z]);
      if (up) this.tri(p, q, r); else this.tri(r, q, p);
    }
  }
}

/* --------------------------------------------------------------- loops -- */

const area = (loop) => loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + (p.x * q.y - q.x * p.y) / 2;
}, 0);

/** Anticlockwise, with no point twice in a row. */
export function tidy(points) {
  const out = points.filter((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(p.x - q.x, p.y - q.y) > 1e-5;
  });
  return area(out) < 0 ? out.reverse() : out;
}
const lift = (points, z) => points.map((p) => [p.x, p.y, z]);
const turned = (points, a) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return a ? points.map(({ x, y }) => ({ x: x * c - y * s, y: x * s + y * c })) : points;
};
/** Straight sides cut the corner off a circle; `sides` is plenty for anything seen here. */
export const circleLoop = (r, sides = 64, x = 0, y = 0) => Array.from({ length: sides }, (_, i) => ({
  x: x + r * Math.cos((TAU * i) / sides), y: y + r * Math.sin((TAU * i) / sides),
}));
// Not Math.max(...loop): a big gear has more corners than a call can take arguments.
const farthest = (loop) => loop.reduce((r, p) => Math.max(r, Math.hypot(p.x, p.y)), 0);
const nearest = (loop) => loop.reduce((r, p) => Math.min(r, Math.hypot(p.x, p.y)), Infinity);

/* --------------------------------------------------------------- gears -- */

/** How far round the teeth have turned at a height above the gear's lower face. */
export function twistAt(geometry, width, hand) {
  const per = geometry.betaDeg ? (hand * Math.tan(geometry.betaDeg * DEG)) / geometry.r : 0;
  // Nothing at the middle, where two gears of different widths still line up.
  return (z) => (geometry.helix === 'double' ? Math.abs(z - width / 2) : z - width / 2) * per;
}

/** The outline with every tooth cut back to a radius: down to it, or out to it for a ring. */
const shaved = (points, r, ring) => points.map((p) => {
  const here = Math.hypot(p.x, p.y);
  return (ring ? here < r : here > r) ? { x: (p.x * r) / here, y: (p.y * r) / here } : p;
});

/**
 * The layers of a gear with a groove round it: the ones outside the groove as
 * they were, and then the groove's own, each cut back to a radius. A square one
 * has two layers at the same height, whole and cut, and the wall between those is
 * its flat side. Every layer keeps every point, so the skin stays closed.
 */
function grooved(heights, cut, { ra, rf }, width, fine) {
  const [z0, z1] = [(width - cut.width) / 2, (width + cut.width) / 2];
  const n = fine ? 12 : 6;
  const slope = Array.from({ length: n + 1 }, (_, i) => i / n);
  const middle = cut.shape === 'square'
    ? [{ z: z0 }, { z: z0, r: rf }, { z: z1, r: rf }, { z: z1 }]
    : [
      ...slope.map((t) => ({ z: z0 + (width / 2 - z0) * t, r: ra + (rf - ra) * t })),
      ...slope.slice(0, -1).reverse().map((t) => ({ z: z1 - (z1 - width / 2) * t, r: ra + (rf - ra) * t })),
    ];
  return [...heights.filter((z) => z < z0 - 1e-6).map((z) => ({ z })), ...middle, ...heights.filter((z) => z > z1 + 1e-6).map((z) => ({ z }))];
}

/**
 * A gear standing on z = 0.
 *
 * @param {object} geometry from js/train.js `geometryOf`
 * @param {{width:number, hand?:number, bore?:Array|null, features?:Array, fine?:boolean}} options
 *        `bore` is the outline of the hole, as js/bore.js draws it, and `features`
 *        the holes and pins of js/holes.js. Pins at the top stick out below z = 0.
 */
export function gearSolid(geometry, { width, hand = 1, bore = null, features = [], fine = false }) {
  if (geometry.cone) return bevelSolid(geometry, { bore, fine });
  const outline = tidy(gearOutline(geometry, fine ? { flankSteps: 14, tipSteps: 4, rootSteps: 6 } : { flankSteps: 6, tipSteps: 2, rootSteps: 3 }));
  const twist = twistAt(geometry, width, hand);
  // Enough layers that the slant looks and prints smooth, and a crease at the
  // middle of a herringbone exactly where it turns back.
  const runs = geometry.helix === 'double' ? [[0, width / 2], [width / 2, width]] : [[0, width]];
  const heights = [0];
  for (const [z0, z1] of runs) {
    const n = Math.max(1, Math.min(geometry.worm ? 2000 : 40, Math.ceil(Math.abs(twist(z1) - twist(z0)) / ((fine ? 2 : 5) * DEG))));
    for (let i = 1; i <= n; i += 1) heights.push(z0 + ((z1 - z0) * i) / n);
  }
  const ring = geometry.internal;
  const cut = grooveOf(geometry, width);
  // The flanges of a pulley are its own outline, filled out to a circle.
  const flanges = geometry.pulley ? flangeSteps(geometry, width) : [];
  const layers = (flanges.length ? flanges : cut ? grooved(heights, cut, geometry, width, fine) : heights.map((z) => ({ z })))
    .map(({ z, r }) => lift(turned(r === undefined ? outline : shaved(outline, r, ring || flanges.length), twist(z)), z));
  const skin = new Skin();
  for (let i = 1; i < layers.length; i += 1) skin.wall(layers[i - 1], layers[i], ring);

  // The teeth join the body along a circle with a point under each of theirs,
  // so no triangle of the end face ever crosses a gap between two teeth.
  const under = (layer, r) => layer.map(([x, y, z]) => { const k = r / Math.hypot(x, y); return [x * k, y * k, z]; });
  const ends = [[layers[0], false], [layers[layers.length - 1], true]];
  if (ring) {
    const outside = rimRadius(geometry);
    const rim = circleLoop(outside, 128);
    const inside = farthest(outline);
    // Holes in the rim, as long as they are in the rim and not in each other.
    const room = features.filter((f) => f.kind === 'hole' && f.r - f.d / 2 > inside + 0.1 && f.r + f.d / 2 < outside - 0.1 && (f.count < 2 || 2 * f.r * Math.sin(Math.PI / f.count) > f.d + 0.1));
    const holes = room.flatMap((f) => spotsOf(f).map((p) => circleLoop(f.d / 2, 32, p.x, p.y)));
    const near = Math.min(outside, ...room.map((f) => f.r - f.d / 2));
    const middle = (inside + near) / 2;
    skin.wall(lift(rim, 0), lift(rim, width));
    for (const h of holes) skin.wall(lift(h, 0), lift(h, width), true);
    const between = circleLoop((middle + near) / 2, 128);
    for (const [layer, up] of ends) {
      const z = layer[0][2];
      const round = under(layer, middle);
      skin.strip(round, layer, up);
      if (!holes.length) { skin.zip(lift(rim, z), round, up); continue; }
      skin.zip(lift(between, z), round, up);
      skin.face(lift(rim, z), [between, ...holes].map((h) => lift(h, z)), up);
    }
    return skin.out;
  }

  const root = nearest(outline);
  const hole = bore && farthest(bore) < root * 0.98 ? tidy(bore) : null;
  // The hollow for the arm of a servo goes in from one side, and stops.
  const pocket = hole && bore.pocket && bore.pocket.depth < width - 0.2 && farthest(bore.pocket.loop) < root * 0.98 && nearest(bore.pocket.loop) > farthest(hole) + 0.05 ? { ...bore.pocket, loop: tidy(bore.pocket.loop) } : null;
  // The side of a tooth can lean over so far on a shape that is not round that it hides a bit of the foot from the middle.
  if (features.length || pocket || geometry.shape) return sided(skin, { ends, under, root, hole, pocket, width, features, fine }, geometry);
  const middle = hole ? (root + farthest(hole)) / 2 : root * 0.6;
  for (const [layer, up] of ends) {
    const round = under(layer, middle);
    skin.strip(layer, round, up);
    if (hole) skin.zip(round, lift(hole, layer[0][2]), up);
    else skin.zip(round, lift(circleLoop(middle * 0.01, 3), layer[0][2]), up);
  }
  if (hole) skin.wall(lift(hole, 0), lift(hole, width), true);
  else for (const [layer, up] of ends) skin.face(lift(circleLoop(middle * 0.01, 3), layer[0][2]), [], up);
  return skin.out;
}

/**
 * The ends of a gear with holes and pins in them. The teeth are joined to a plain
 * circle just inside their roots, and what is within that is one flat face with
 * round holes in it: a wall down through the gear for a hole, and a wall up and a lid
 * for a pin. Anything that would run into something else is left out, because then
 * there is no such solid.
 */
function sided(skin, { ends, under, root, hole, pocket = null, width, features, fine }, geometry) {
  const room = { inner: pocket ? farthest(pocket.loop) : hole ? farthest(hole) : 0, outer: root * 0.985, m: geometry.m, depth: 0 };
  const good = features.reduce((list, f) => (possible(f, room, list) ? [...list, f] : list), []);
  const reach = good.reduce((r, f) => Math.max(r, f.r + f.d / 2), room.inner);
  const rim = circleLoop((root + Math.max(reach, root * 0.5)) / 2, 128);
  // Smooth when there are a few, and still quick when there are hundreds.
  const sides = Math.max(8, Math.min(fine ? 48 : 24, Math.round(1600 / Math.max(1, good.reduce((n, f) => n + f.count, 0)))));
  const rounds = good.map((f) => ({ ...f, loops: spotsOf(f).map((p) => circleLoop(f.d / 2, sides, p.x, p.y)) }));
  for (const [layer, up] of ends) {
    const z = layer[0][2];
    if (!geometry.shape) {
      const round = under(layer, root * 0.995);
      skin.strip(layer, round, up);
      skin.zip(round, lift(rim, z), up);
    }
    const here = rounds.filter((f) => f.kind === 'hole' || (f.side === 'bottom') === up);
    const middle = pocket && (pocket.side === 'bottom') === up ? pocket.loop : hole;
    skin.face(geometry.shape ? layer : lift(rim, z), [...(middle ? [middle] : []), ...here.flatMap((f) => f.loops)].map((loop) => lift(loop, z)), up);
    if (pocket && middle === pocket.loop) {
      const floor = up ? z - pocket.depth : z + pocket.depth;
      skin.wall(lift(pocket.loop, Math.min(z, floor)), lift(pocket.loop, Math.max(z, floor)), true);
      skin.face(lift(pocket.loop, floor), [lift(hole, floor)], up);
    }
    for (const f of here.filter((x) => x.kind === 'pin')) for (const loop of f.loops) {
      const end = up ? z + f.height : z - f.height;
      skin.wall(lift(loop, Math.min(z, end)), lift(loop, Math.max(z, end)));
      skin.face(lift(loop, end), [], up);
    }
  }
  for (const loop of rounds.filter((f) => f.kind === 'hole').flatMap((f) => f.loops)) skin.wall(lift(loop, 0), lift(loop, width), true);
  const [low, high] = [pocket?.side === 'top' ? pocket.depth : 0, pocket?.side === 'bottom' ? width - pocket.depth : width];
  if (hole) skin.wall(lift(hole, low), lift(hole, high), true);
  return skin.out;
}

/**
 * A bevel gear lying on its back, with its teeth up. `geometry.tip` is -1 for one that is
 * used the other way up: that comes out turned over, so its narrow end is at z = 0.
 */
function bevelSolid({ cone, z, tip = 1 }, { bore, fine }) {
  const { k, back, front, heel, core, length } = cone;
  const up = tip > 0;
  const c = Math.cos(cone.delta);
  const outline = bevelOutline({ cone, z }, fine ? { flankSteps: 14, tipSteps: 4, rootSteps: 6 } : { flankSteps: 6, tipSteps: 2, rootSteps: 3 });
  const [wide, narrow] = [1, k].map((by) => outline.map((p) => [p.x * by, p.y * by, back - p.a * by]));
  // One point under each point of the teeth, so that both ends join up with them.
  const ring = (r, at) => outline.map(({ x, y }) => { const n = r / Math.hypot(x, y); return [x * n, y * n, at]; });
  const [bottom, top] = [ring(heel, 0), ring(k * cone.like.rf * c * 0.99, back - front)];
  const hole = bore && farthest(bore) < core * 0.97 ? tidy(up ? bore : bore.map(({ x, y }) => ({ x, y: -y }))) : null;
  const skin = new Skin();
  skin.wall(wide, narrow);
  skin.strip(wide, bottom, false);
  skin.strip(narrow, top, true);
  const middle = hole ?? circleLoop(core * 0.01, 3);
  skin.zip(bottom, lift(middle, 0), false);
  skin.zip(top, lift(middle, back - front), true);
  if (hole) skin.wall(lift(hole, 0), lift(hole, back - front), true);
  else { skin.face(lift(middle, 0), [], false); skin.face(lift(middle, back - front), [], true); }
  // Turned over about the x axis, which every tooth is the same on both sides of.
  if (!up) for (let i = 0; i < skin.out.length; i += 3) { skin.out[i + 1] *= -1; skin.out[i + 2] = length - skin.out[i + 2]; }
  return skin.out;
}

/* ------------------------------------------------------- round things -- */

/** A ring, or a disc if `r0` is 0: collars, spacers, bearings, washers. */
export function tube(z0, z1, r1, r0 = 0, { x = 0, y = 0 } = {}) {
  const skin = new Skin();
  const outer = circleLoop(r1, undefined, x, y);
  skin.wall(lift(outer, z0), lift(outer, z1));
  if (r0 > 0) {
    const inner = circleLoop(r0, undefined, x, y);
    skin.wall(lift(inner, z0), lift(inner, z1), true);
    skin.strip(lift(outer, z0), lift(inner, z0), false);
    skin.strip(lift(outer, z1), lift(inner, z1), true);
  } else {
    skin.face(lift(outer, z0), [], false);
    skin.face(lift(outer, z1), [], true);
  }
  return skin.out;
}

/** A shaft splined all round: the teeth stand out from `r` to `R`. */
function splineLoop({ count, slotWidth, majorDiameter, radius }) {
  const R = majorDiameter / 2;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const middle = TAU / 4 + (TAU * i) / count;
    const [out, down] = [R, radius].map((r) => Math.asin(Math.min(1, slotWidth / 2 / r)));
    for (const [r, a] of [[radius, -down], [R, -out], [R, 0], [R, out], [radius, down]]) points.push({ x: r * Math.cos(middle + a), y: r * Math.sin(middle + a) });
    // Round the root to the next one.
    const next = middle + TAU / count - down;
    for (let k = 1; k < 3; k += 1) { const a = middle + down + ((next - middle - down) * k) / 3; points.push({ x: radius * Math.cos(a), y: radius * Math.sin(a) }); }
  }
  return tidy(points);
}

/** A circle with room for key slots: it has a corner on each edge of every slot. */
function slotted(r, { width, depth, count }) {
  const a = Math.asin(Math.min(0.95, width / 2 / r));
  // The first slot is straight up, where js/bore.js cuts the one in the gear.
  const slots = Array.from({ length: count }, (_, i) => TAU / 4 + (TAU * i) / count);
  const whole = [];
  const cut = [];
  const lids = [];
  const point = (rho, at) => ({ x: rho * Math.cos(at), y: rho * Math.sin(at) });
  const floor = r * Math.cos(a) - depth;
  for (const middle of slots) {
    const arc = Array.from({ length: 7 }, (_, k) => point(r, middle - a + (2 * a * k) / 6));
    const [c, s] = [Math.cos(middle), Math.sin(middle)];
    const corner = (y) => ({ x: floor * c - y * s, y: floor * s + y * c });
    const [near, far] = [corner(-width / 2), corner(width / 2)];
    whole.push(...arc);
    cut.push(arc[0], near, far, arc[6]);
    lids.push([near, ...arc, far]);
    const rest = TAU / count - 2 * a;
    const n = Math.round(60 / count);
    for (let k = 1; k < n; k += 1) { const p = point(r, middle + a + (rest * k) / n); whole.push(p); cut.push(p); }
  }
  return { whole, cut, lids };
}

/** A hexagon with a ring groove round it. The groove is shallower than the flats, so it only nicks the corners. */
function nicked(flats, r) {
  const a = Math.PI / 6 - Math.acos(Math.min(1, flats / 2 / r));
  const [whole, cut, lids] = [[], [], []];
  for (const corner of tidy(hexagon(flats))) {
    const middle = Math.atan2(corner.y, corner.x);
    const arc = Array.from({ length: 5 }, (_, k) => { const at = middle - a + (a * k) / 2; return { x: r * Math.cos(at), y: r * Math.sin(at) }; });
    whole.push(arc[0], corner, arc[4]);
    cut.push(...arc);
    lids.push([arc[0], corner, ...arc.slice(1).reverse()]);
  }
  return { whole, cut, lids };
}

/**
 * The bare shaft: its steps, splines, key slots and ring grooves, in one piece.
 * A key slot is square-ended here and round-ended on the drawing, because the
 * round end is the shape of the cutter and not of the key.
 */
export function shaftSolid(design) {
  const runs = [];
  /** With a flat side, and just inside the round part next to it. Where that is hardly thinner, the flat is left out. */
  const filed = (step, i) => {
    const r = step.d / 2;
    const thin = Math.max(0, ...[design.steps[i - 1], design.steps[i + 1]].filter((s) => s && s.d < step.d - 1e-9).map((s) => s.d / 2));
    return thin > r * 0.97 ? circleLoop(r) : flatted(r * 0.999, Math.min(r * 0.98, Math.max(step.flat - r, thin + 1e-3)));
  };
  for (const [at, step] of design.steps.entries()) {
    const inside = design.cuts
      .filter((c) => (c.kind === 'key' || c.kind === 'groove') && c.z0 > step.z0 + 1e-6 && c.z1 < step.z1 - 1e-6)
      .sort((a, b) => a.z0 - b.z0);
    // Two bearings that are wider than the box between them overlap. That is reported elsewhere.
    let z = Math.max(step.z0, runs.at(-1)?.z1 ?? step.z0);
    const key = inside.find((c) => c.kind === 'key' && !step.spline && !step.hex && !step.flat);
    const groove = step.hex && inside.find((c) => c.kind === 'groove' && c.d > step.hex.flats + 1e-3 && c.d < cornersOf(step.hex.flats) - 1e-3);
    const shape = key ? slotted(step.d / 2, key) : groove ? nicked(step.hex.flats, groove.d / 2) : null;
    const body = step.spline ? splineLoop(step.spline) : shape ? shape.whole : step.hex ? tidy(hexagon(step.hex.flats)) : step.flat ? filed(step, at) : circleLoop(step.d / 2);
    for (const cut of inside) {
      if (cut.z0 < z || (cut.kind === 'key' && !key)) continue;
      // Every slot on this step has to share its corners, so only equal ones go in.
      if (cut.kind === 'key' && (cut.width !== key.width || cut.count !== key.count)) continue;
      runs.push({ z0: z, z1: cut.z0, loop: body });
      runs.push(cut.kind === 'key' || groove ? { z0: cut.z0, z1: cut.z1, loop: shape.cut, lids: shape.lids } : { z0: cut.z0, z1: cut.z1, loop: circleLoop(Math.min(cut.d / 2, nearest(body) * 0.98)) });
      z = cut.z1;
    }
    runs.push({ z0: z, z1: step.z1, loop: body });
  }

  const skin = new Skin();
  runs.forEach((run, i) => {
    skin.wall(lift(run.loop, run.z0), lift(run.loop, run.z1));
    const next = runs[i + 1];
    if (!next || run.loop === next.loop) return;
    if (run.lids || next.lids) {
      // Into or out of a slot: only the end of the slot shows.
      for (const lid of (run.lids || next.lids)) skin.face(lift(lid, run.z1), [], !!next.lids);
      return;
    }
    const [a, b] = [lift(run.loop, run.z1), lift(next.loop, run.z1)];
    const level = run.loop.length === next.loop.length && run.loop.every((p, k) => Math.hypot(p.x - next.loop[k].x, p.y - next.loop[k].y) < 1e-5);
    if (level) return;
    if (nearest(next.loop) >= farthest(run.loop) - 1e-9) skin.zip(b, a, false);
    else skin.zip(a, b, true);
  });
  const [first, last] = [runs[0], runs[runs.length - 1]];
  skin.face(lift(first.loop, first.z0), [], false);
  skin.face(lift(last.loop, last.z1), [], true);
  return skin.out;
}

/** A key: a plain block standing in the slot at the top of a shaft of radius `r`. */
export function keySolid(cut) {
  const floor = (cut.d / 2) * Math.cos(Math.asin(Math.min(0.95, cut.width / cut.d))) - cut.depth;
  const w = cut.width / 2;
  return block([{ x: -w, y: floor }, { x: w, y: floor }, { x: w, y: floor + cut.height }, { x: -w, y: floor + cut.height }], cut.z0, cut.z1);
}

/** Any flat shape with a thickness, with holes through it. */
export function block(loop, z0, z1, holes = []) {
  const skin = new Skin();
  const outer = tidy(loop);
  skin.wall(lift(outer, z0), lift(outer, z1));
  for (const hole of holes) skin.wall(lift(hole, z0), lift(hole, z1), true);
  for (const [z, up] of [[z0, false], [z1, true]]) skin.face(lift(outer, z), holes.map((h) => lift(h, z)), up);
  return skin.out;
}

/**
 * A rack on its side, teeth towards +y. Slanted teeth slide along it from layer to
 * layer just as far as those of the gear turn round, so its ends slant as well.
 * ponytail: no groove round the middle of a double helical one. A printer does not need it.
 */
export function rackSolid(spec, { width, hand = 1 }) {
  const outline = rackOutline(spec);
  const twist = twistAt(spec.geometry, width, hand);
  const heights = spec.geometry.betaDeg ? (spec.geometry.helix === 'double' ? [0, width / 2, width] : [0, width]) : [0, width];
  const layers = heights.map((z) => lift(outline.map((p) => ({ x: p.x + spec.geometry.r * twist(z), y: p.y })), z));
  const skin = new Skin();
  for (let i = 1; i < layers.length; i += 1) skin.wall(layers[i - 1], layers[i]);
  // Straight through, however much the teeth slant.
  const holes = (spec.holes?.spots ?? []).map(({ x, y, r }) => circleLoop(r, 24, x, y));
  for (const h of holes) skin.wall(lift(h, 0), lift(h, width), true);
  skin.face(layers[0], holes.map((h) => lift(h, 0)), false);
  skin.face(layers.at(-1), holes.map((h) => lift(h, width)), true);
  return skin.out;
}

/* ----------------------------------------------------- belts and boxes -- */

/**
 * A belt or chain along a loop from js/loop.js: a flat band. It slants if the two
 * wheels it is on, `a` and `b`, are not in line.
 */
export function bandSolid(points, a, b, { thick, width }) {
  const away = Math.hypot(b.x - a.x, b.y - a.y);
  const loop = (grow, dz) => points.map((p) => {
    const x = p.x + p.nx * grow;
    const y = p.y + p.ny * grow;
    const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / away ** 2));
    return [x, y, a.z + (b.z - a.z) * t + dz];
  });
  const [oLow, oHigh, iLow, iHigh] = [loop(thick / 2, -width / 2), loop(thick / 2, width / 2), loop(-thick / 2, -width / 2), loop(-thick / 2, width / 2)];
  const skin = new Skin();
  skin.wall(oLow, oHigh);
  skin.wall(iLow, iHigh, true);
  skin.strip(oLow, iLow, false);
  skin.strip(oHigh, iHigh, true);
  return skin.out;
}

/** The holes in an end wall for the bearings and shafts, and for whatever else goes through it. */
export function seatsOf(box, side, inner = tidy(box.side.inner[0])) {
  // A servo needs no round hole. Its case goes through one with four corners, that comes with the holes for its screws.
  const all = box.shafts.filter((s) => s.reach[side] && !s.motor?.servo).map((s) => ({ x: s.x, y: s.y, slot: s.slot, r: s.bearing ? s.bearing.D / 2 : s.design.seat / 2 + 0.2 }))
    .concat((box.fixings ?? []).filter((h) => h.side === side && !h.loop));
  const windows = (box.fixings ?? []).filter((h) => h.side === side && h.loop).map(({ loop }) => shrunk(loop, inner)).filter(Boolean);
  // A slot is a hole in many places at once.
  const places = (h) => (h.slot ? Array.from({ length: 9 }, (_, i) => ({ x: h.x + h.slot.dx * h.slot.travel * (i / 8 - 0.5), y: h.y + h.slot.dy * h.slot.travel * (i / 8 - 0.5) })) : [h]);
  const apart = (a, b) => Math.min(...places(a).flatMap((p) => places(b).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  // A bearing that does not fit is reported elsewhere; its hole may not cut
  // through the wall or into the next one, or this is no longer a solid.
  return all.map((h) => {
    const edge = Math.min(...places(h).flatMap((at) => inner.map((p, i) => toSegment(at, p, inner[(i + 1) % inner.length]))));
    const next = Math.min(Infinity, ...all.filter((o) => o !== h).map((o) => (apart(o, h) * h.r) / (h.r + o.r)));
    // The opening goes first: it is there or the servo does not fit at all.
    const beside = Math.min(Infinity, ...windows.flatMap((loop) => places(h).map((at) => (insideOf(at, loop) ? 0 : awayFrom(at, loop)))));
    return { ...h, r: Math.min(h.r, edge - 0.3, next - 0.3, beside - 0.3) };
  }).filter((h) => h.r > 0.3).map((h) => (!h.slot ? circleLoop(h.r, 48, h.x, h.y)
    : slotOutline({ z0: -h.slot.travel / 2 - h.r, z1: h.slot.travel / 2 + h.r, width: h.r * 2 }, 24)
      .map(({ x, y }) => ({ x: h.x + x * h.slot.dx - y * h.slot.dy, y: h.y + x * h.slot.dy + y * h.slot.dx })))).concat(windows);
}

const awayFrom = (p, loop) => Math.min(...loop.map((a, i) => toSegment(p, a, loop[(i + 1) % loop.length])));
const insideOf = (p, loop) => loop.reduce((odd, a, i) => { const b = loop[(i + 1) % loop.length]; return (a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y) ? !odd : odd; }, false);
/** An opening as big as fits in the wall, or none. One that does not fit is reported elsewhere. */
function shrunk(loop, inner) {
  const middle = { x: loop.reduce((sum, p) => sum + p.x, 0) / loop.length, y: loop.reduce((sum, p) => sum + p.y, 0) / loop.length };
  for (let k = 1; k > 0.15; k -= 0.1) {
    const now = loop.map((p) => ({ x: middle.x + (p.x - middle.x) * k, y: middle.y + (p.y - middle.y) * k }));
    // Neither may have a corner in the other, or as good as.
    if (now.every((p) => insideOf(p, inner) && awayFrom(p, inner) > 0.3) && inner.every((p) => !insideOf(p, now) && awayFrom(p, now) > 0.3)) return tidy(now);
  }
  return null;
}

/**
 * The box in two pieces: a tray with the walls on it, and the lid that closes
 * the top. Holes for the bearings go right through.
 *
 * ponytail: straight walls the full width of the box, one outline for both ends,
 * and no screw bosses, seals or split line. It is where a housing starts.
 */
export function housingSolids(box) {
  if (box.corner && !box.open) return cornerSolids(box);
  if (box.open || !box.side.outer.length) return null;
  const { full, bands } = pierce(box);
  const [outer, inner] = [tidy(full[0]), tidy(full[1])];
  const { z0, z1 } = box.outer;
  const { wall } = box;
  const holes = (side) => seatsOf(box, side, inner);

  const tray = new Skin();
  const floor = holes('bottom');
  let from = z0 + wall;
  const { screws, feet } = box.mount ?? {};
  const screwHoles = (d) => (screws?.spots ?? []).map(({ x, y }) => circleLoop(d / 2, 24, x, y));
  const drilled = feet ? footHoles(tray, [[outer], ...bands.map((b) => b.rest)], feet, [from, ...bands.flatMap((b) => [b.z0, b.z1]), z1]) : null;
  for (const { z0: a, z1: b, rest, taken } of bands) {
    tray.wall(lift(outer, from), lift(outer, a), false, drilled);
    tray.wall(lift(inner, from), lift(inner, a), true);
    for (const loop of rest) tray.wall(lift(loop, a), lift(loop, b), false, drilled);
    for (const loop of taken) { tray.face(lift(loop, a), [], true); tray.face(lift(loop, b), [], false); }
    from = b;
  }
  tray.wall(lift(outer, from), lift(outer, z1), false, drilled);
  tray.wall(lift(inner, from), lift(inner, z1 - wall), true);
  for (const h of floor) tray.wall(lift(h, z1 - wall), lift(h, z1), true);
  tray.face(lift(outer, z1), floor.map((h) => lift(h, z1)), true);
  tray.face(lift(inner, z1 - wall), floor.map((h) => lift(h, z1 - wall)), false);
  // The holes that the screws of the lid go into stop before the far side.
  const threads = screws?.depth ? screwHoles(screws.tap) : [];
  for (const h of threads) {
    tray.wall(lift(h, z0 + wall), lift(h, z0 + wall + screws.depth), true);
    tray.face(lift(h, z0 + wall + screws.depth), [], false);
  }
  tray.face(lift(outer, z0 + wall), [inner, ...threads].map((h) => lift(h, z0 + wall)), false);
  return { tray: tray.out, lid: block(box.side.lid[0], z0, z0 + wall, [...holes('top'), ...screwHoles(screws?.hole)]) };
}

/**
 * The same for a train that goes round a corner: a plain box with six flat walls, each with the
 * holes of the shafts that are square to it. The lid is the one of the first side.
 */
function cornerSolids(box) {
  const { wall, corner: { sides, inner, outer } } = box;
  const keys = ['x', 'y', 'z'];
  // Every wall seen from outside, in two directions of its own: `u` to the right and `v` up.
  const walls = [0, 1, 2].flatMap((i) => [-1, 1].map((way) => ({ i, way, u: way > 0 ? (i + 1) % 3 : (i + 2) % 3, v: way > 0 ? (i + 2) % 3 : (i + 1) % 3, holes: [] })));
  for (const { id, frame, room } of sides) {
    const i = frame.Z.findIndex((n) => Math.abs(n) > 0.5);
    const own = { ...box, shafts: box.shafts.filter((s) => s.side === id), fixings: (box.fixings ?? []).filter((h) => h.on === id) };
    for (const [end, way] of [['top', -frame.Z[i]], ['bottom', frame.Z[i]]]) {
      const it = walls.find((w) => w.i === i && w.way === Math.sign(way));
      for (const loop of seatsOf(own, end, corners4(room))) {
        it.holes.push(tidy(loop.map((p) => { const at = fold(frame, [p.x, p.y, 0]); return { x: at[it.u], y: at[it.v] }; })));
      }
    }
  }
  const put = (it, at) => ([a, b]) => { const p = [0, 0, 0]; p[it.i] = at; p[it.u] = a; p[it.v] = b; return p; };
  const edge = (r, it) => (it.way > 0 ? r[`${keys[it.i]}1`] : r[`${keys[it.i]}0`]);
  const face = (r, it) => { const [u, v] = [keys[it.u], keys[it.v]]; return [[r[`${u}0`], r[`${v}0`]], [r[`${u}1`], r[`${v}0`]], [r[`${u}1`], r[`${v}1`]], [r[`${u}0`], r[`${v}1`]]]; };
  const flat = (loop) => loop.map(({ x, y }) => [x, y]);
  const [lid, ...rest] = [walls.find((w) => w.i === 2 && w.way < 0), ...walls.filter((w) => w.i !== 2 || w.way > 0)];
  const body = { ...outer, z0: outer.z0 + wall };
  const tray = new Skin();
  for (const it of rest) {
    const holes = it.holes.map(flat);
    tray.panel(face(body, it), holes, put(it, edge(body, it)));
    tray.panel(face(inner, it), holes, put(it, edge(inner, it)), true);
    for (const h of holes) tray.wall(h.map(put(it, edge(inner, it))), h.map(put(it, edge(body, it))), true);
  }
  tray.face(lift(corners4(outer), body.z0), [lift(corners4(inner), body.z0)], false);
  // Seen from outside the lid has its left and right the other way round.
  return { tray: tray.out, lid: block(corners4(outer), outer.z0, outer.z0 + wall, lid.holes.map((h) => tidy(h.map(({ x, y }) => (lid.u === 0 ? { x, y } : { x: y, y: x }))))) };
}
const corners4 = (r) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];

/**
 * The holes through the feet, and the flat sides they come out of: the bottom of the
 * box and the top of each foot. Those are made here in one piece, so this says which
 * pieces of the wall to leave out.
 */
function footHoles(skin, shapes, { x0, x1, sides, slope, thick, floor, holes, hole }, levels) {
  const top = floor + thick;
  const flat = [[x0, x1, floor], [x1, sides[1] + slope, top], [sides[0] - slope, x0, top]];
  const is = ([a, b, y], p, q) => [p[0] - a, q[0] - b, p[1] - y, q[1] - y].every((v) => Math.abs(v) < 1e-5);
  const has = (loops, side) => loops.some((loop) => loop.some((p, i) => { const q = loop[(i + 1) % loop.length]; return is(side, [p.x, p.y], [q.x, q.y]); }));
  // ponytail: a rack that goes through a foot cuts these up, and then no foot has holes. The app warns about that rack anyway.
  if (!flat.every((side) => shapes.every((loops) => has(loops, side)))) return null;
  const sort = (h) => circleLoop(hole / 2, 24, h.x, h.z);
  for (const [a, b, y] of flat) {
    const way = Math.sign(b - a);
    const up = levels.map((z) => [b * way, z]);
    const down = [...levels].reverse().map((z) => [a * way, z]);
    const here = holes.filter((h) => (h.x - a) * way > 0 && (b - h.x) * way > 0).map((h) => sort(h).map((p) => [p.x * way, p.y]));
    skin.panel([...down.slice(-1), ...up, ...down.slice(0, -1)], here.map((loop) => (way > 0 ? loop : [...loop].reverse())), ([u, z]) => [u * way, y, z]);
  }
  for (const h of holes) {
    const loop = sort(h);
    loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]; skin.quad([q.x, floor, q.y], [q.x, top, q.y], [p.x, top, p.y], [p.x, floor, p.y]); });
  }
  return (p, q) => flat.some((side) => is(side, p, q));
}

/**
 * The openings racks go through. Every layer of the wall gets a corner at every edge of
 * every opening, whatever height that is at, or the layers would not join up.
 */
function pierce(box) {
  let full = [tidy(box.side.outer[0]), tidy(box.side.inner[0]).reverse()];
  const { wall, outer: { z0, z1 } } = box;
  const bands = [...(box.openings ?? [])].sort((a, b) => a.z0 - b.z0).filter((o) => o.z0 > z0 + wall && o.z1 < z1 - wall);
  for (const quad of bands.flatMap((o) => o.quads)) {
    const cut = cutOut(full, quad);
    if (!cut) return { full, bands: [] };
    full = cut.split;
  }
  const cuts = bands.map((o) => o.quads.reduce((so, quad) => {
    const cut = so && cutOut(so.rest, quad);
    return cut && { ...so, rest: cut.rest, taken: [...so.taken, ...cut.taken] };
  }, { ...o, rest: full, taken: [] }));
  // ponytail: a rack that only just touches a wall leaves it whole. It is drawn, and nobody can miss it.
  return { full, bands: cuts.every(Boolean) ? cuts : [] };
}

function toSegment(p, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/* ------------------------------------------------------- flat faces ---- */

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inside = (p, a, b, c) => cross(a, b, p) > 1e-12 && cross(b, c, p) > 1e-12 && cross(c, a, p) > 1e-12;

/**
 * Cut a flat shape into triangles, using every point of its outline: holes are
 * joined to the outside by a slit, then ears are clipped off until none is left.
 */
function triangulate(level, cuts) {
  // Turned a little first. Holes in a neat row, all with corners at the same height, leave it to rounding which one is met first.
  const lean = (loop) => loop.map((p) => [p[0] * 0.921 - p[1] * 0.3895, p[0] * 0.3895 + p[1] * 0.921, p]);
  const holes = cuts.map(lean);
  let ring = lean(level);
  const right = (loop) => loop.reduce((best, p, i) => (p[0] > loop[best][0] ? i : best), 0);
  for (const hole of [...holes].sort((a, b) => b[right(b)][0] - a[right(a)][0])) {
    const loop = [...hole].reverse();
    const from = right(loop);
    const m = loop[from];
    // Straight out to the right from the hole: the first edge that is met.
    let hit = null;
    for (let i = 0; i < ring.length; i += 1) {
      const [p, q] = [ring[i], ring[(i + 1) % ring.length]];
      if (p[1] > m[1] || q[1] < m[1] || p[1] === q[1]) continue;
      const x = p[0] + ((m[1] - p[1]) * (q[0] - p[0])) / (q[1] - p[1]);
      if (x >= m[0] - 1e-9 && (!hit || x < hit.x)) hit = { x, i: p[0] > q[0] ? i : (i + 1) % ring.length };
    }
    if (!hit) continue;
    // Something may stand in the way of that corner. Then the nearest to straight wins.
    const at = [hit.x, m[1]];
    let to = hit.i;
    const corner = ring[to];
    const tri = cross(m, at, corner) > 0 ? [m, at, corner] : [m, corner, at];
    let best = Infinity;
    // A corner that a bridge already goes to is in the ring twice, and only one of the two looks this way.
    const faces = (k) => {
      const [a, b, c] = [ring[(k + ring.length - 1) % ring.length], ring[k], ring[(k + 1) % ring.length]];
      const [before, after] = [cross(a, b, m) > -1e-12, cross(b, c, m) > -1e-12];
      return cross(a, b, c) > 0 ? before && after : before || after;
    };
    ring.forEach((p, i) => {
      if (i === hit.i || !inside(p, ...tri) || !faces(i)) return;
      const slope = Math.abs(p[1] - m[1]) / (p[0] - m[0]);
      if (slope < best) { best = slope; to = i; }
    });
    if (!faces(to)) to = ring.findIndex((p, i) => p[0] === ring[to][0] && p[1] === ring[to][1] && faces(i));
    if (to < 0) to = hit.i;
    ring = [...ring.slice(0, to + 1), ...loop.slice(from), ...loop.slice(0, from + 1), ...ring.slice(to)];
  }

  const out = [];
  const left = ring.map((_, i) => i);
  let misses = 0;
  let i = 0;
  while (left.length > 3) {
    const n = left.length;
    const [ia, ib, ic] = [left[(i + n - 1) % n], left[i % n], left[(i + 1) % n]];
    const [a, b, c] = [ring[ia], ring[ib], ring[ic]];
    const turn = cross(a, b, c);
    // Once round with nothing cut: what is left is points in a line.
    const fits = misses > n ? turn > -1e-9 : turn > 1e-9;
    // Nor may a corner lie on the cut itself, unless it is one end of it: bridges make corners double.
    const inWay = (p) => inside(p, a, b, c) || (misses <= n && Math.abs(cross(c, a, p)) < 1e-9 && ![a, c].some((o) => o[2][0] === p[2][0] && o[2][1] === p[2][1])
      && (p[0] - a[0]) * (p[0] - c[0]) + (p[1] - a[1]) * (p[1] - c[1]) < 0);
    if (fits && !left.some((k) => k !== ia && k !== ib && k !== ic && inWay(ring[k]))) {
      out.push([a, b, c]);
      left.splice(i % n, 1);
      misses = 0;
      i = i % n;
      // Step past it, so the ears come from all round and not in one long fan.
      i += 1;
    } else {
      i += 1;
      misses += 1;
      if (misses > 2 * n + 2) break;
    }
  }
  if (left.length === 3) out.push(left.map((k) => ring[k]));
  return out.map((corners) => corners.map((p) => p[2]));
}

/* ---------------------------------------------------------------- STL -- */

/** Move and turn a shape: `angle` about its own axis first, then to its place. */
export function placed(triangles, { x = 0, y = 0, z = 0, angle = 0, frame = null }) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const out = new Array(triangles.length);
  for (let i = 0; i < triangles.length; i += 3) {
    out[i] = x + triangles[i] * c - triangles[i + 1] * s;
    out[i + 1] = y + triangles[i] * s + triangles[i + 1] * c;
    out[i + 2] = z + triangles[i + 2];
    if (frame) [out[i], out[i + 1], out[i + 2]] = fold(frame, [out[i], out[i + 1], out[i + 2]]);
  }
  return out;
}

/** Stood on the print bed at z = 0, turned over first if it has to be. */
export function onBed(triangles, flip = false) {
  const t = flip ? triangles.map((v, i) => (i % 3 ? -v : v)) : triangles;
  const low = t.reduce((least, v, i) => (i % 3 === 2 && v < least ? v : least), Infinity);
  return t.map((v, i) => (i % 3 === 2 ? v - low : v));
}

/** What a closed skin holds, mm³. Negative if it is inside out. */
export function volumeOf(t) {
  let six = 0;
  for (let i = 0; i < t.length; i += 9) {
    six += t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7])
      - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6])
      + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6]);
  }
  return six / 6;
}

export function normalOf(t, i) {
  const [ax, ay, az] = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]];
  const [bx, by, bz] = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
  const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const l = Math.hypot(...n) || 1;
  return n.map((v) => v / l);
}

/** A binary STL. The format has no units; everything that reads one takes millimetres. */
export function stlBinary(triangles, title = 'Gear Bench') {
  const count = triangles.length / 9;
  const bytes = new Uint8Array(84 + count * 50);
  // A file that starts with "solid" is taken for the text kind.
  bytes.set(new TextEncoder().encode(`Detronics Gear Bench: ${title}`.replace(/[^\x20-\x7e]/g, '').slice(0, 79)));
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let k = 0; k < count; k += 1) {
    const at = 84 + k * 50;
    normalOf(triangles, k * 9).forEach((v, i) => view.setFloat32(at + i * 4, v, true));
    for (let i = 0; i < 9; i += 1) view.setFloat32(at + 12 + i * 4, triangles[k * 9 + i], true);
  }
  return bytes;
}
