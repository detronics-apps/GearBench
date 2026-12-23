/**
 * Gears that are not round: off centre, oval, three-sided, square and on. Pure.
 *
 * Two shapes roll on each other when their radii always add up to the distance
 * between the shafts. With `n` bumps,
 *
 *     r = p / (1 + e·cos(n·angle))
 *
 * does that with itself. It does it with any other number of bumps too, as long as a
 * bump is as long on both and just as high: C − r then works out as the same kind of
 * curve. So a gear is described by the number of its bumps, the teeth on each of them
 * and how much further out the widest place is than the narrowest. Everything that
 * meshes together has the last two in common, and that is the whole rule.
 *
 * With one bump it is an ellipse that turns round one of its two focus points. An
 * ellipse that turns round its middle fits no other one, though it looks like it should.
 *
 * Teeth sit at equal steps along the curve, cut by rolling a rack along it. The flank
 * comes out exact: when the curve has rolled as far as `s`, the rack touches the tooth
 * at the foot of the line from there square on to its side.
 *
 * Angles are radians, anticlockwise. Lengths are mm, or modules where it says so.
 */

const TAU = Math.PI * 2;
/** Most bumps there may be. More than this hardly differs from round. */
export const MOST_BUMPS = 8;
/** What a number of bumps is called. */
export const SHAPES = Object.freeze({ 1: 'Off centre', 2: 'Oval', 3: 'Three-sided', 4: 'Square', 5: 'Five-sided', 6: 'Six-sided', 7: 'Seven-sided', 8: 'Eight-sided' });

/** How uneven it may be before a side goes hollow, which no rack can cut. With one bump that never happens, and it is three times as fast here as there. */
const mostE = (n) => (n === 1 ? 0.5 : 1 / (n * n - 1));

const kept = new Map();
const lengths = new Map();
/** How long the curve is for p = 1. */
function around(n, e) {
  const key = `${n} ${e}`;
  let sum = lengths.get(key);
  if (sum === undefined) {
    // One half of a bump, by Simpson's rule. The rest is the same.
    const N = 64;
    const step = Math.PI / n / N;
    sum = 0;
    for (let i = 0; i <= N; i += 1) {
      const u = 1 + e * Math.cos(n * i * step);
      sum += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * (Math.hypot(u, n * e * Math.sin(n * i * step)) / (u * u));
    }
    sum *= (step / 3) * 2 * n;
    if (lengths.size > 4000) lengths.clear();
    lengths.set(key, sum);
  }
  return sum;
}

/** How much further out the widest place is than the narrowest, in modules, for this `e`. */
const heightOf = (n, per, e) => ((n * per * Math.PI) / around(n, e)) * ((2 * e) / (1 - e * e));
/** The most that can be, in modules. */
export const mostHeight = (n, per) => heightOf(n, per, mostE(n));

/** The pressure angle the hardest push is worked out with. ponytail: the usual one, whatever the teeth have; a few percent off for 14.5° or 25°. */
const PUSH = (20 * Math.PI) / 180;

/**
 * @param {{n:number, per:number, by:number}} shape bumps, teeth on each, and how far from round in modules
 * @param {number} m module, mm
 * @returns the curve, with `least` and `most` for how close to its middle and how far from it that comes,
 *          `lean` for the most it leans over there, `sharpest` for the smallest bend in it, and `peak` for
 *          how many times harder its teeth push at worst than those of a round one with as many
 */
export function shapeOf({ n, per, by }, m) {
  const key = `${n} ${per} ${by} ${m}`;
  let shape = kept.get(key);
  if (!shape) {
    if (kept.size > 400) kept.clear();
    shape = work({ n, per, by }, m);
    kept.set(key, shape);
  }
  return shape;
}

function work({ n, per, by }, m) {
  let [low, high] = [0, mostE(n)];
  if (by < mostHeight(n, per)) for (let i = 0; i < 48; i += 1) { const e = (low + high) / 2; if (heightOf(n, per, e) < by) low = e; else high = e; } else low = high;
  const e = low;
  const p = (n * per * Math.PI * m) / around(n, e);
  // The curve is not square on to the line between the shafts, so the teeth push more sideways than round ones do.
  const lean = Math.atan((n * e) / Math.sqrt(1 - e * e));
  const peak = Math.max(...Array.from({ length: 61 }, (_, i) => {
    const a = (i * Math.PI) / 60;
    const u = 1 + e * Math.cos(a);
    return ((n * per * m) / 2 / (p / u)) * (Math.cos(PUSH) / Math.cos(PUSH + Math.atan((n * e * Math.sin(a)) / u)));
  }));
  return { n, per, by, e, p, least: p / (1 + e), most: p / (1 - e), lean, peak, sharpest: p / (1 + e * (n * n - 1)) };
}

/** The distance between two that mesh. The widest place of one meets the narrowest of the other. */
export const shaftsApart = (a, b) => a.most + b.least;

/** Do these two fit each other? */
export const fits = (a, b) => !!a && !!b && a.per === b.per && Math.abs(a.by - b.by) < 1e-9;

/** How far `b` has turned round, in bumps, when `a` has: both from where the narrowest place of `a` meets the widest of `b`. */
function passed(a, b, u) {
  const C = shaftsApart(a, b);
  const s = Math.sqrt((C - a.p + C * a.e) / (C - a.p - C * a.e));
  const whole = Math.round(u / TAU) * TAU;
  return whole + 2 * Math.atan(Math.tan((u - whole) / 2) / s);
}

/** The rotation of `b` that fits, as `meshAngle` in js/phase.js has it for round ones. */
export const ovalAngle = (a, b, theta, angle) => theta + Math.PI - Math.PI / b.n + passed(a, b, a.n * (theta - angle)) / b.n;

const radiusAt = ({ n, e, p }, phi) => p / (1 + e * Math.cos(n * phi));

/** The curve at one place: where it is, which way it goes on, which way is out, and how sharply it bends. */
function placeAt({ n, e, p }, phi) {
  const [c, s] = [Math.cos(n * phi), Math.sin(n * phi)];
  const u = 1 + e * c;
  const r = p / u;
  const slope = (p * e * n * s) / (u * u);
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const long = Math.hypot(r, slope);
  const t = { x: (slope * cos - r * sin) / long, y: (slope * sin + r * cos) / long };
  return { x: r * cos, y: r * sin, t, out: { x: t.y, y: -t.x }, bend: ((1 + e * (1 - n * n) * c) * u ** 3) / (p * Math.hypot(u, e * n * s) ** 3) };
}

/** The curve itself, to draw. */
export const curveOf = (shape, steps = 240) => Array.from({ length: steps }, (_, i) => { const a = (i * TAU) / steps; const r = radiusAt(shape, a); return { x: r * Math.cos(a), y: r * Math.sin(a) }; });

/** From how far along the curve to the angle there: a table over one bump, and straight in between. */
function walker(shape) {
  const N = 480;
  const bump = TAU / shape.n;
  const at = [0];
  const speed = (phi) => { const u = 1 + shape.e * Math.cos(shape.n * phi); return (shape.p * Math.hypot(u, shape.n * shape.e * Math.sin(shape.n * phi))) / (u * u); };
  for (let i = 1; i <= N; i += 1) { const a = ((i - 1) * bump) / N; const h = bump / N; at.push(at[i - 1] + (h / 6) * (speed(a) + 4 * speed(a + h / 2) + speed(a + h))); }
  const whole = at[N];
  return (s) => {
    const k = Math.floor(s / whole);
    const rest = s - k * whole;
    let [low, high] = [0, N];
    while (high - low > 1) { const mid = (low + high) >> 1; if (at[mid] <= rest) low = mid; else high = mid; }
    return k * bump + ((low + (rest - at[low]) / (at[high] - at[low])) * bump) / N;
  };
}

/**
 * The outline of such a gear, anticlockwise, as `gearOutline` in js/involute.js gives it for a round one.
 * `offset` puts a tooth against a gap: with it one and the same gear fits itself.
 */
export function ovalOutline(geometry, { flankSteps = 14, tipSteps = 4, rootSteps = 6 } = {}) {
  const { shape, m, alphaRad, z, toothThickness: thick } = geometry;
  const pitch = Math.PI * m;
  const [sin, cos] = [Math.sin(alphaRad), Math.cos(alphaRad)];
  const [up, down] = [m * geometry.haCoef, m * geometry.hfCoef];
  const phi = walker(shape);
  const on = (s) => placeAt(shape, phi(s));
  const lifted = (s, h) => { const q = on(s); return { x: q.x + h * q.out.x, y: q.y + h * q.out.y }; };
  const offset = ((shape.per - 1) / 4) * pitch;

  /** Where the side of a tooth is when the rack touches it at its own height `h`. On a curve that is not quite how high it is there. `way` is 1 for the side further along it and -1 for the other. */
  const flank = (middle, way, h) => {
    const d = (way * h) / (cos * sin);
    const s = middle + (way * thick) / 2 - d;
    const q = on(s);
    const k = d * cos;
    // Below this the rack has already cut away what it made.
    return { x: q.x + k * (cos * q.t.x + way * sin * q.out.x), y: q.y + k * (cos * q.t.y + way * sin * q.out.y), good: h > -(sin * sin) / Math.max(1e-9, q.bend) };
  };
  /** How far along the curve a point is, and how high above it. */
  const foot = (point, guess, h) => {
    let s = guess;
    for (let i = 0; i < 6; i += 1) { const q = on(s); s += ((point.x - q.x) * q.t.x + (point.y - q.y) * q.t.y) / Math.max(0.2, 1 + q.bend * h); }
    const q = on(s);
    return { s, h: (point.x - q.x) * q.out.x + (point.y - q.y) * q.out.y };
  };
  const under = (middle, way, h) => foot(flank(middle, way, h), middle + (way * thick) / 2 - (way * h * sin) / cos, h);
  const search = (from, to, ok) => { let [a, b] = [from, to]; if (ok(b)) return b; for (let i = 0; i < 30; i += 1) { const c = (a + b) / 2; if (ok(c)) a = c; else b = c; } return a; };

  const teeth = Array.from({ length: z }, (_, k) => {
    const middle = offset + k * pitch;
    const { t } = on(middle);
    // At a sharp corner a tooth can come to a point before it is as high as the others.
    const wide = (h) => { const [a, b] = [flank(middle, -1, h), flank(middle, 1, h)]; return (b.x - a.x) * t.x + (b.y - a.y) * t.y > 0.02 * m; };
    const side = (way) => {
      const top = search(0, up, (h) => wide(h) && under(middle, way, h).h < up);
      const low = search(0, -down, (h) => flank(middle, way, h).good && under(middle, way, h).h > -down);
      const points = Array.from({ length: flankSteps + 1 }, (_, i) => flank(middle, way, low + ((top - low) * i) / flankSteps));
      const root = under(middle, way, low);
      const tip = under(middle, way, top);
      return { points, low: root.h, root: root.s, tip: tip.s, top: tip.h };
    };
    return { before: side(-1), after: side(1) };
  });

  const loop = [];
  const push = ({ x, y }) => { const last = loop.at(-1); if (!last || Math.hypot(last.x - x, last.y - y) > 1e-6) loop.push({ x, y }); };
  /** From the bottom of a side into the bottom of the gap, with the corner taken off. */
  const corner = (end, low, root, way, room) => {
    if (low < -down + 1e-3) return [end];
    const at = lifted(root, -down);
    const long = Math.hypot(at.x - end.x, at.y - end.y);
    const f = Math.min(0.38 * m, long, room);
    const from = { x: at.x + ((end.x - at.x) * f) / Math.max(1e-9, long), y: at.y + ((end.y - at.y) * f) / Math.max(1e-9, long) };
    const to = lifted(root + way * f, -down);
    return [end, ...Array.from({ length: 4 }, (_, i) => { const u = i / 3; const [a, b, c] = [(1 - u) ** 2, 2 * u * (1 - u), u * u]; return { x: a * from.x + b * at.x + c * to.x, y: a * from.y + b * at.y + c * to.y }; })];
  };
  teeth.forEach(({ before, after }, k) => {
    before.points.forEach(push);
    for (let i = 1; i < tipSteps; i += 1) push(lifted(before.tip + ((after.tip - before.tip) * i) / tipSteps, before.top + ((after.top - before.top) * i) / tipSteps));
    [...after.points].reverse().forEach(push);
    const next = teeth[(k + 1) % z].before;
    const to = next.root + (k + 1 === z ? z * pitch : 0);
    const gap = to - after.root;
    // So sharp that two teeth run into each other at the bottom: then there is no bottom between them.
    if (gap <= 0) return;
    const room = gap * 0.4;
    corner(after.points[0], after.low, after.root, 1, room).forEach(push);
    const [a, b] = [after.root + room, to - room];
    for (let i = 1; i < rootSteps; i += 1) push(lifted(a + ((b - a) * i) / rootSteps, -down));
    corner(next.points[0], next.low, to, -1, room).reverse().forEach(push);
  });
  const [first, last] = [loop[0], loop.at(-1)];
  if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) loop.pop();
  return loop;
}
