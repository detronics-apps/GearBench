/**
 * The two halves of a box that opens between its shafts, as solids, and what goes between
 * them. Pure. Where the split goes and what is bolted through it is in js/split.js.
 *
 * Seen from the front such a box is made of layers: the end walls with the holes for the
 * bearings, the hollow between them, and the flange that sticks out in front and behind. Every
 * layer is a flat shape with a thickness. All their outlines are cut up where they cross, all
 * the layers use the same pieces, and for every piece each layer says on which side of it there
 * is material. So the layers always join up, whatever they look like.
 *
 * The holes for the bolts go the other way, square to the split. The flat sides they come out
 * of are left out of the layers, and made in one go with the holes in them.
 */

import { Skin, tidy, circleLoop, seatsOf } from './solid.js';

/** Two corners this close are one, mm. And how far beside a line to look for which side the material is on: between that and anything real. */
const NEAR = 1e-7;
const BESIDE = 1e-6;
const CLOSE = 1e-5;

/** Whether a point is in a loop. */
function within(p, loop) {
  let odd = false;
  for (let i = 0; i < loop.length; i += 1) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) odd = !odd;
  }
  return odd;
}

/** Every edge of some loops, cut up wherever it meets another, each once. */
function pieces(loops) {
  const corners = [];
  const grid = new Map();
  const cell = (v) => Math.floor(v / (4 * NEAR));
  const cornerAt = (p) => {
    const [cx, cy] = [cell(p.x), cell(p.y)];
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (const k of grid.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(corners[k].x - p.x, corners[k].y - p.y) < NEAR) return k;
    const key = `${cx},${cy}`;
    grid.set(key, [...(grid.get(key) ?? []), corners.length]);
    return corners.push({ x: p.x, y: p.y }) - 1;
  };
  const edges = loops.flatMap((loop, which) => loop.map((a, i) => { const b = loop[(i + 1) % loop.length]; return { a, b, which, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y), on: [] }; }));
  const touch = (e, p) => {
    const [dx, dy] = [e.b.x - e.a.x, e.b.y - e.a.y];
    const long = dx * dx + dy * dy;
    const t = ((p.x - e.a.x) * dx + (p.y - e.a.y) * dy) / long;
    if (t > 0 && t < 1 && Math.hypot(p.x - e.a.x - t * dx, p.y - e.a.y - t * dy) < NEAR) e.on.push(p);
  };
  edges.sort((p, q) => p.x0 - q.x0);
  for (let i = 0; i < edges.length; i += 1) for (let j = i + 1; j < edges.length && edges[j].x0 <= edges[i].x1 + NEAR; j += 1) {
    const [e, f] = [edges[i], edges[j]];
    if (e.which === f.which || f.y0 > e.y1 + NEAR || f.y1 < e.y0 - NEAR) continue;
    touch(e, f.a); touch(e, f.b); touch(f, e.a); touch(f, e.b);
    const side = (g, p) => (g.b.x - g.a.x) * (p.y - g.a.y) - (g.b.y - g.a.y) * (p.x - g.a.x);
    const [s, t, u, v] = [side(f, e.a), side(f, e.b), side(e, f.a), side(e, f.b)];
    if (s * t < 0 && u * v < 0) { const k = s / (s - t); const p = { x: e.a.x + k * (e.b.x - e.a.x), y: e.a.y + k * (e.b.y - e.a.y) }; e.on.push(p); f.on.push(p); }
  }
  const once = new Map();
  for (const e of edges) {
    const far = (p) => (p.x - e.a.x) * (e.b.x - e.a.x) + (p.y - e.a.y) * (e.b.y - e.a.y);
    const row = [e.a, ...e.on.sort((p, q) => far(p) - far(q)), e.b].map(cornerAt);
    for (let i = 1; i < row.length; i += 1) if (row[i] !== row[i - 1]) once.set(row[i] < row[i - 1] ? `${row[i]},${row[i - 1]}` : `${row[i - 1]},${row[i]}`, [row[i - 1], row[i]]);
  }
  return { corners, list: [...once.values()] };
}

/** Directed edges between numbered corners, joined up into loops with the inside on their left. Two that only touch stay two. */
function loopsOf(edges, at) {
  const from = new Map();
  for (const e of edges) from.set(e[0], [...(from.get(e[0]) ?? []), e]);
  const out = [];
  for (const start of edges) {
    if (start.used) continue;
    const loop = [];
    let e = start;
    while (e && !e.used) {
      e.used = true;
      loop.push(e[0]);
      const [p, q] = [at(e[0]), at(e[1])];
      const back = Math.atan2(p.y - q.y, p.x - q.x);
      // The first one, turning right from where it came.
      const turn = ([, to]) => { const r = at(to); const a = back - Math.atan2(r.y - q.y, r.x - q.x); return ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI; };
      e = (from.get(e[1]) ?? []).filter((n) => !n.used).sort((a, b) => turn(a) - turn(b))[0];
    }
    out.push(loop.map(at));
  }
  return out;
}
const area = (loop) => loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + (p.x * q.y - q.x * p.y) / 2; }, 0);
/** Loops as shapes: each outside with the holes that are in it. */
function shapesOf(loops) {
  const outer = loops.filter((l) => area(l) > 0).map((loop) => ({ loop, holes: [], size: area(loop) })).sort((a, b) => a.size - b.size);
  // A point just beside the middle of an edge, on the side of the material, is never on another line.
  for (const hole of loops.filter((l) => area(l) <= 0)) {
    const [a, b] = hole;
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    const p = { x: (a.x + b.x) / 2 - ((b.y - a.y) / long) * BESIDE, y: (a.y + b.y) / 2 + ((b.x - a.x) / long) * BESIDE };
    outer.find((o) => within(p, o.loop))?.holes.push([...hole].reverse());
  }
  return outer;
}
const nearest = (p, loop) => loop.reduce((least, a, i) => {
  const b = loop[(i + 1) % loop.length];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.min(least, Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y));
}, Infinity);

/**
 * @returns {{lower, upper, gasket, sheet}} triangles, where they go, and the flat shapes of
 *          the gasket as `{loop, holes, round}`. `bed` has the halves lying down to be printed.
 */
export function boxHalves(box) {
  const { split, wall, outer: { z0, z1 }, mount: { feet } } = box;
  const { line, seal, high, wide } = split;
  // From here on x is along the split and y square to it.
  const own = (loop) => tidy(loop.map((p) => { const { u, v } = line.to(p); return { x: u, y: v }; }));
  const outside = own(box.side.outer[0]);
  const hollow = own(box.side.inner[0]);
  const seats = Object.fromEntries(['top', 'bottom'].map((side) => [side, seatsOf(box, side).map(own)]));
  const bands = [...box.openings].sort((a, b) => a.z0 - b.z0).filter((o) => o.z0 > z0 + wall && o.z1 < z1 - wall).map((o) => ({ ...o, quads: o.quads.map(own) }));
  const pads = Object.fromEntries(['top', 'bottom'].map((side) => [side, split.pads.filter((p) => p.side === side).map((p) => own(p.rect))]));
  const some = (p, loops) => loops.some((loop) => within(p, loop));

  const layers = [];
  const layer = (a, b, has) => { if (b - a > 1e-6) layers.push({ z0: a, z1: b, has }); };
  layer(z0 - wide, z0, (p) => some(p, pads.top));
  layer(z0, z0 + wall, (p) => within(p, outside) && !some(p, seats.top));
  let from = z0 + wall;
  const middle = (p) => within(p, outside) && !within(p, hollow);
  for (const o of bands) { layer(from, o.z0, middle); layer(o.z0, o.z1, (p) => middle(p) && !some(p, o.quads)); from = o.z1; }
  layer(from, z1 - wall, middle);
  layer(z1 - wall, z1, (p) => within(p, outside) && !some(p, seats.bottom));
  layer(z1, z1 + wide, (p) => some(p, pads.bottom));

  const far = Math.max(...outside.map((p) => Math.hypot(p.x, p.y))) + 10;
  const loops = [outside, hollow, ...seats.top, ...seats.bottom, ...pads.top, ...pads.bottom, ...bands.flatMap((o) => o.quads)];
  const drills = [...split.bolts.map((b) => ({ ...b, r: split.hole / 2 })), ...split.pins.map((b) => ({ ...b, r: split.d / 2 }))]
    .map(({ u, z, r }) => ({ x: u, y: 0, dx: 0, dy: 1, z, r, ends: [seal / 2, high] }));
  if (feet) {
    // Down is another way here if the split is not level.
    const [dx, dy] = [line.dy, line.dx];
    drills.push(...feet.holes.map((h) => { const { u, v } = line.to({ x: h.x, y: feet.floor }); return { x: u, y: v, dx, dy, z: h.z, r: feet.hole / 2, ends: [0, feet.thick], foot: true }; }));
  }

  const half = (way) => {
    const cut = way * (seal / 2);
    const keep = (p) => way * p.y > seal / 2;
    const { corners, list } = pieces([...loops, [{ x: -far, y: cut }, { x: far, y: cut }, { x: far, y: way * 3 * far }, { x: -far, y: way * 3 * far }]]);
    const lines = list.map(([i, j]) => {
      const [a, b] = [corners[i], corners[j]];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const aside = (s) => ({ x: (a.x + b.x) / 2 - (s * (b.y - a.y) * BESIDE) / long, y: (a.y + b.y) / 2 + (s * (b.x - a.x) * BESIDE) / long });
      const [left, right] = [aside(1), aside(-1)];
      return { i, j, a, b, left: layers.map((l) => keep(left) && l.has(left)), right: layers.map((l) => keep(right) && l.has(right)) };
    }).filter((l) => l.left.some(Boolean) || l.right.some(Boolean));

    // The flat sides that a hole comes out of: which of them there are, and which pieces are on them.
    const mine = drills.filter((d) => !d.foot || way * d.y > seal / 2).map((d) => (d.foot ? d : { ...d, dy: way }));
    const sides = [];
    for (const d of mine) for (const [k, end] of d.ends.entries()) {
      const t = d.dx * d.x + d.dy * d.y + end;
      let side = sides.find((s) => s.k === k && Math.abs(s.dx - d.dx) + Math.abs(s.dy - d.dy) + Math.abs(s.t - t) < 1e-9);
      if (!side) { side = { dx: d.dx, dy: d.dy, t, k, edges: new Map(), drills: [] }; sides.push(side); }
      side.drills.push(d);
      (d.sides ??= []).push(side);
    }
    const sideOf = (a, b) => sides.find((s) => {
      if (Math.abs(a.x * s.dx + a.y * s.dy - s.t) > CLOSE || Math.abs(b.x * s.dx + b.y * s.dy - s.t) > CLOSE) return false;
      // The near one looks back along the hole, and the far one on.
      const looks = (b.y - a.y) * s.dx - (b.x - a.x) * s.dy;
      return s.k ? looks > 0 : looks < 0;
    });

    const skin = new Skin();
    const levels = [layers[0].z0, ...layers.map((l) => l.z1)];
    layers.forEach((l, n) => {
      for (const { i, j, a, b, left, right } of lines) {
        if (left[n] === right[n]) continue;
        const [p, q, ip, iq] = left[n] ? [a, b, i, j] : [b, a, j, i];
        const side = sideOf(p, q);
        if (!side) { skin.quad([p.x, p.y, l.z0], [q.x, q.y, l.z0], [q.x, q.y, l.z1], [p.x, p.y, l.z1]); continue; }
        const corner = (k, z) => k * levels.length + z;
        // Two that lie against each other have an edge between them that goes both ways, and that is no edge.
        for (const [s, e] of [[corner(ip, n), corner(iq, n)], [corner(iq, n), corner(iq, n + 1)], [corner(iq, n + 1), corner(ip, n + 1)], [corner(ip, n + 1), corner(ip, n)]]) {
          if (!side.edges.delete(`${e},${s}`)) side.edges.set(`${s},${e}`, [s, e]);
        }
      }
    });
    for (let n = 0; n <= layers.length; n += 1) {
      const has = (flags, k) => !!flags[k];
      for (const up of [true, false]) {
        const [one, other] = up ? [n - 1, n] : [n, n - 1];
        const edges = lines.flatMap(({ i, j, left, right }) => {
          const [l, r] = [left, right].map((f) => has(f, one) && !has(f, other));
          return l === r ? [] : [l ? [i, j] : [j, i]];
        });
        for (const { loop, holes } of shapesOf(loopsOf(edges, (k) => corners[k]))) skin.face(...[[loop], holes].map((ls) => ls.map((l) => l.map((p) => [p.x, p.y, levels[n]]))).map((ls, i) => (i ? ls : ls[0])), up);
      }
    }

    // On such a side, along it from left to right as seen from outside, and up is z.
    for (const s of sides) {
      const turn = s.k ? -1 : 1;
      s.ex = { x: turn * s.dy, y: -turn * s.dx };
      const flat = (k) => { const p = corners[Math.floor(k / levels.length)]; return { x: p.x * s.ex.x + p.y * s.ex.y, y: levels[k % levels.length] }; };
      s.shapes = shapesOf(loopsOf([...s.edges.values()], flat)).map((shape) => ({ ...shape, round: [] }));
    }
    const placeOn = (s, d) => ({ x: d.x * s.ex.x + d.y * s.ex.y, y: d.z });
    const shapeAt = (s, d) => s.shapes.find(({ loop, holes }) => { const p = placeOn(s, d); return within(p, loop) && [loop, ...holes].every((l) => nearest(p, l) > d.r + 0.02); });
    const good = mine.filter((d) => d.sides.every((s) => shapeAt(s, d)));
    for (const d of good) {
      for (const s of d.sides) { const p = placeOn(s, d); shapeAt(s, d).round.push(circleLoop(d.r, 24, p.x, p.y)); }
      const ring = circleLoop(d.r, 24);
      const [near, end] = d.ends;
      const ex = { x: d.dy, y: -d.dx };
      const at = (p, t) => [d.x + p.x * ex.x + d.dx * t, d.y + p.x * ex.y + d.dy * t, d.z + p.y];
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; skin.quad(at(q, near), at(q, end), at(p, end), at(p, near)); });
    }
    for (const s of sides) for (const { loop, holes, round } of s.shapes) {
      const pair = (l) => l.map((p) => [p.x, p.y]);
      skin.panel(pair(loop), [...holes, ...round].map(pair), ([u, z]) => [s.dx * s.t + s.ex.x * u, s.dy * s.t + s.ex.y * u, z]);
    }
    return { triangles: skin.out, faces: sides.filter((s) => !s.k && !mine.some((d) => d.foot && d.sides.includes(s))) };
  };

  const [low, top] = [half(-1), half(1)];
  // In its place: back to how it stands in the train.
  const back = (t) => {
    const out = new Array(t.length);
    for (let i = 0; i < t.length; i += 3) { const p = line.at(t[i], t[i + 1]); out[i] = p.x; out[i + 1] = p.y; out[i + 2] = t[i + 2]; }
    return out;
  };
  // On the print bed: the split up if there is a flat side under it, and down if not.
  const lying = (t, way) => { const s = way; const out = new Array(t.length); for (let i = 0; i < t.length; i += 3) { out[i] = t[i]; out[i + 1] = -s * t[i + 2]; out[i + 2] = s * t[i + 1]; } return out; };
  const sheet = top.faces.flatMap((s) => s.shapes.map(({ loop, holes, round }) => ({ loop, holes, round })));
  const between = () => {
    const skin = new Skin();
    for (const { loop, holes: cut, round } of sheet) {
      const holes = [...cut, ...round];
      const ring = (l, z) => l.map((p) => [p.x, p.y, z]);
      skin.wall(ring(loop, 0), ring(loop, seal));
      for (const h of holes) skin.wall(ring(h, 0), ring(h, seal), true);
      for (const [z, up] of [[0, false], [seal, true]]) skin.face(ring(loop, z), holes.map((h) => ring(h, z)), up);
    }
    return skin.out;
  };
  /** Whether half of that side of the box, or more, is one flat side to put it down on. */
  const stands = (way) => {
    const far = Math.max(...outside.map((p) => way * p.y));
    const down = (p) => way * p.y > far - 0.01;
    const us = outside.map((p) => p.x);
    return outside.reduce((sum, p, i) => { const q = outside[(i + 1) % outside.length]; return down(p) && down(q) ? sum + Math.abs(q.x - p.x) : sum; }, 0) > (Math.max(...us) - Math.min(...us)) / 2;
  };
  const face = top.faces[0];
  return {
    lower: back(low.triangles), upper: back(top.triangles),
    bed: { lower: () => lying(low.triangles, stands(-1) ? 1 : -1), upper: () => lying(top.triangles, stands(1) ? -1 : 1) },
    sheet, gasket: seal > 0 ? between() : null,
    // Where the gasket lies once it is in: its own x is along the split, its own y is z.
    laid: (t) => { const out = new Array(t.length); for (let i = 0; i < t.length; i += 3) { const p = line.at(t[i] * face.ex.x, seal / 2 - t[i + 2]); out[i] = p.x; out[i + 1] = p.y; out[i + 2] = t[i + 1]; } return out; },
  };
}
