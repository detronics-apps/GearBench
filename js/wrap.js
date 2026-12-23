/**
 * A smooth outline round a handful of circles: the shrink-wrapped gearbox seen
 * from the side. Pure.
 *
 * Put a circle round every gear and take the outside of the lot. Where two
 * circles meet, that leaves a sharp notch, which is a crack waiting to happen in
 * a print and a corner no cutter reaches. So the notches are filled the way a
 * ball rolling along the outside would leave them: it touches both circles, and
 * its own curve bridges the gap.
 *
 * That ball's centre is where the two circles would cross if both were bigger by
 * the ball's radius. So: grow every circle by `blend`, find which arcs are on the
 * outside, then come back in by `blend`. Arcs stay on their own circle and each
 * crossing turns into a curve. It is exact, and it means an inside line and an
 * outside line made with the same crossings are the same distance apart all the
 * way round — one even wall.
 */

const TAU = 2 * Math.PI;
const turn = (angle) => ((angle % TAU) + TAU) % TAU;
const STEP = Math.PI / 72;          // 2.5°: under 0.03 mm flat on a 100 mm gear

/** The arcs of one circle that no other circle covers, as [from, to] going round. */
function exposed(circle, index, all) {
  let open = [[0, TAU]];
  for (const [k, other] of all.entries()) {
    if (k === index) continue;
    const dx = other.x - circle.x;
    const dy = other.y - circle.y;
    const away = Math.hypot(dx, dy);
    // Two identical circles would each hide the other, so the first one stays.
    if (away + circle.r <= other.r + 1e-9 && (circle.r < other.r - 1e-9 || k < index)) return [];
    if (away >= circle.r + other.r || away + other.r <= circle.r + 1e-9) continue;
    const half = Math.acos(Math.max(-1, Math.min(1,
      (circle.r ** 2 + away ** 2 - other.r ** 2) / (2 * circle.r * away))));
    const from = turn(Math.atan2(dy, dx) - half);
    const covered = from + 2 * half > TAU ? [[from, TAU], [0, from + 2 * half - TAU]] : [[from, from + 2 * half]];
    for (const [a, b] of covered) {
      open = open.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]]))
        .filter(([s, e]) => e - s > 1e-9);
    }
  }
  // An arc over the zero mark was cut in two there. Join it up again.
  const last = open.at(-1);
  if (open.length > 1 && open[0][0] === 0 && last[1] === TAU) {
    open.pop();
    open[0] = [last[0] - TAU, open[0][1]];
  }
  return open;
}

/**
 * @param {Array<{x,y,r}>} circles
 * @param {number} blend  radius the notches are rounded with, measured outside `circles`
 * @param {number} offset how far outside `circles` to draw the line, below `blend`
 * @returns {Array<Array<{x,y}>>} loops, anticlockwise. Gaps closed in on every side are filled.
 */
export function wrapOutline(circles, blend, offset = 0) {
  const grown = circles.map((c) => ({ x: c.x, y: c.y, r: c.r + blend }));
  const arcs = grown.flatMap((c, i) => exposed(c, i, grown).map(([from, to]) => ({ c, from, to })));
  const on = (c, angle, r = c.r) => ({ x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle) });

  const loops = [];
  while (arcs.length) {
    const first = arcs.pop();
    const loop = [];
    let arc = first;
    for (;;) {
      const { c, from, to } = arc;
      const n = Math.max(1, Math.ceil((to - from) / STEP));
      const whole = to - from > TAU - 1e-9;
      for (let i = 0; i <= (whole ? n - 1 : n); i += 1) loop.push(on(c, from + ((to - from) * i) / n, c.r - blend + offset));
      if (whole) break;

      // Whichever arc starts where this one stopped is the next one round.
      const at = on(c, to);
      const gap = (a) => { const p = on(a.c, a.from); return Math.hypot(p.x - at.x, p.y - at.y); };
      const next = arcs.reduce((best, a) => (gap(a) < gap(best) ? a : best), first);
      // The rolling ball, sitting in the crossing. It curves the other way.
      let sweep = turn(next.from - to);
      if (sweep > Math.PI) sweep -= TAU;
      const bends = Math.ceil(Math.abs(sweep) / STEP);
      for (let i = 1; i < bends; i += 1) loop.push(on({ ...at }, to + Math.PI + (sweep * i) / bends, blend - offset));
      if (next === first) break;
      arcs.splice(arcs.indexOf(next), 1);
      arc = next;
    }
    if (signedArea(loop) > 0) loops.push(loop);
  }
  return loops;
}

const signedArea = (loop) => loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0) / 2;

/**
 * Stand an outline on a flat base: straight down from its leftmost and its
 * rightmost point to `floor`, and everything in between filled in.
 */
export function standOn(loops, floor) {
  const all = loops.flat();
  const left = all.reduce((a, p) => (p.x < a.x ? p : a));
  const right = all.reduce((a, p) => (p.x > a.x ? p : a));
  const loop = loops.find((l) => l.includes(right));
  // ponytail: one piece only. Every train is joined by teeth, belts or shafts, so it always is.
  if (!loop.includes(left)) return loops;
  // Anticlockwise from the right is over the top to the left. The rest is underneath.
  const start = loop.indexOf(right);
  const round = [...loop.slice(start), ...loop.slice(0, start)];
  const top = round.slice(0, round.indexOf(left) + 1);
  return [[...top, { x: left.x, y: floor }, { x: right.x, y: floor }]];
}

/* ------------------------------------------------------- an opening in it -- */

const ON = 1e-6;

/** Where a flat shape and a piece cross. The piece has no hollows in it and goes round anticlockwise. */
function meet(loops, piece) {
  const sides = piece.map((a, k) => {
    const b = piece[(k + 1) % piece.length];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    return { a, b, long, on: [], off: (p) => ux * (p.y - a.y) - uy * (p.x - a.x), far: (p) => ux * (p.x - a.x) + uy * (p.y - a.y) };
  });
  const mark = (side, p) => { const s = side.far(p); if (s < -ON || s > side.long + ON) return false; side.on.push(p); return true; };

  const split = loops.map((loop) => loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length];
    const hits = [];
    for (const side of sides) {
      const [from, to] = [side.off(p), side.off(q)];
      if (Math.abs(from) < ON) mark(side, p);
      else if (Math.abs(to) >= ON && from * to < 0) {
        const t = from / (from - to);
        const hit = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, t };
        if (mark(side, hit)) hits.push(hit);
      }
    }
    return [p, ...hits.sort((a, b) => a.t - b.t)];
  }));

  const inPiece = (p) => sides.every((side) => side.off(p) > 0);
  const inShape = (p) => split.reduce((odd, loop) => loop.reduce((o, a, i) => {
    const b = loop[(i + 1) % loop.length];
    return (a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y) ? !o : o;
  }, odd), false);
  // The edges of the piece, cut up wherever a line of the shape crosses them.
  const edges = sides.flatMap((side) => {
    const points = [side.a, ...side.on.filter((p) => side.far(p) > ON && side.far(p) < side.long - ON).sort((a, b) => side.far(a) - side.far(b)), side.b];
    return points.slice(1).map((q, i) => [points[i], q]);
  });
  return { split, inPiece, inShape, edges };
}
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const edgesOf = (loops) => loops.flatMap((loop) => loop.map((p, i) => [p, loop[(i + 1) % loop.length]]));

/**
 * Take a piece out of a flat shape. Pure.
 *
 * `loops` have their material on the left of every edge, so an outside goes round
 * anticlockwise and a hole clockwise.
 *
 * @returns {null|{split, rest, taken}} the same loops with a corner wherever the
 *          piece crosses them, what is left, and what came out. Null when the two
 *          only just touch, and there is no saying which side a line is on.
 */
export function cutOut(loops, piece) {
  const { split, inPiece, inShape, edges } = meet(loops, piece);
  const [rest, taken] = [new Map(), new Map()];
  for (const [p, q] of edgesOf(split)) (inPiece(middle(p, q)) ? taken : rest).set(p, q);
  for (const [p, q] of edges) {
    if (!inShape(middle(p, q))) continue;
    if (taken.has(p) || rest.has(q)) return null;
    taken.set(p, q);
    rest.set(q, p);
  }
  const [left, out] = [linked(rest), linked(taken)];
  return left && out && { split, rest: left, taken: out };
}

/** Grow a flat shape with a piece that is partly in it. One loop, with whatever the piece closed off filled in, or null as above. */
export function addOn(loop, piece) {
  const { split, inPiece, inShape, edges } = meet([loop], piece);
  const all = new Map();
  for (const [p, q] of edgesOf(split)) if (!inPiece(middle(p, q))) all.set(p, q);
  for (const [p, q] of edges) {
    if (inShape(middle(p, q))) continue;
    if (all.has(p)) return null;
    all.set(p, q);
  }
  return linked(all)?.reduce((most, l) => (signedArea(l) > signedArea(most) ? l : most), [{ x: 0, y: 0 }]) ?? null;
}

/** Edges, from corner to corner, joined up into loops. Null if one of them leads nowhere. */
function linked(edges) {
  const loops = [];
  while (edges.size) {
    const loop = [];
    let [p] = edges.keys();
    while (edges.has(p)) { loop.push(p); const next = edges.get(p); edges.delete(p); p = next; }
    if (p !== loop[0]) return null;
    loops.push(loop);
  }
  return loops;
}
