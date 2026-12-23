/**
 * Folding a train round its corners. Pure.
 *
 * Every drawing in the app is flat, and the sizes of everything are worked out flat: on each
 * side of a corner the shafts lie along z and a gear has a place x, y. This says where a side
 * really is. Its frame has the directions of its own x, y and z in the space of the first
 * side, and `O`, where its own 0, 0, 0 ends up.
 *
 * Two bevel gears lie side by side in the flat drawing with their narrow ends up. Fold the paper
 * between them, towards those ends, until it stands square, and their shafts cross where they should.
 *
 * A worm and its wheel are not folded but twisted: the wheel stays where it is, and turns a quarter
 * about the line from the one to the other. So their shafts pass each other, as far apart as in the drawing.
 *
 * With every fold a right angle, each direction stays along one of the three of the first side.
 * So the box is a plain box with six flat walls, and every wall is square to the shafts in it.
 */

import { nodeById, isBevel, tipOf, sideOf, hasCorner, turnsCorner, geometryOf } from './train.js';

const near0 = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
const add = (...list) => [0, 1, 2].map((i) => near0(list.reduce((sum, v) => sum + v[i], 0)));
const by = (v, n) => v.map((x) => x * n);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

export const FLAT = Object.freeze({ X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], O: [0, 0, 0] });

/** From a place on one side to where that really is, and back. */
export const fold = ({ X, Y, Z, O }, [x, y, z]) => add(O, by(X, x), by(Y, y), by(Z, z));
export const unfold = ({ X, Y, Z, O }, p) => { const d = add(p, by(O, -1)); return [X, Y, Z].map((axis) => near0(dot(d, axis))); };
/** Which of the three directions of the first side the shafts lie along, and which way. */
const along = ({ Z }) => { const i = Z.findIndex((v) => Math.abs(v) > 0.5); return { i, way: Math.sign(Z[i]) }; };

/** Where on its shaft the part of a bevel gear is that lies `a` from the crossing. The crossing itself is at 0. */
export const zAt = ({ z0, geometry: { cone, tip } }, a = 0) => (tip > 0 ? z0 + cone.back - a : z0 + a - cone.near);

/**
 * The sides of a train, the first one first, each with its frame, or null if it never turns a corner.
 * `gears` are those of js/gearbox.js, which know where on the shaft they are.
 */
export function sidesOf(model, gears) {
  if (!hasCorner(model)) return null;
  const at = (id) => gears.find((g) => g.id === id);
  const sides = [{ id: sideOf(model, null), frame: FLAT }];
  const waiting = model.nodes.filter(turnsCorner);
  for (let guard = waiting.length ** 2 + 1; waiting.length && guard; guard -= 1) {
    const node = waiting.shift();
    const from = sides.find((s) => s.id === sideOf(model, node.parent));
    if (!from) { waiting.push(node); continue; }
    const [first, own] = [at(node.parent), at(node.id)];
    const tip = node.link === 'bevel' ? tipOf(model, node) : 0;
    const [c, s] = [Math.round(Math.cos((node.angle * Math.PI) / 180)), Math.round(Math.sin((node.angle * Math.PI) / 180))];
    const { X, Y, Z } = from.frame;
    // Away from the first gear in the drawing becomes along its shaft, and its shaft becomes away from it.
    const out = add(by(X, c), by(Y, s));
    const beside = add(by(X, -s), by(Y, c));
    const [far, across, deep] = tip ? [by(Z, tip), beside, by(out, -tip)] : [out, by(Z, -1), beside];
    const frame = { X: add(by(far, c), by(across, -s)), Y: add(by(far, s), by(across, c)), Z: add(deep) };
    // Where the one gear is on its own shaft and on the other's: for cones both are the crossing, and for a worm the middles of the two.
    const middle = ({ z0, z1 }) => (z0 + z1) / 2;
    const [here, there] = tip ? [[first.x, first.y, zAt(first)], zAt(own)] : [[own.x, own.y, middle(first)], middle(own)];
    frame.O = add(fold(from.frame, here), by(frame.X, -own.x), by(frame.Y, -own.y), by(frame.Z, -there));
    sides.push({ id: node.id, frame, from: from.id, node: node.id });
  }
  return sides;
}

/** A box on one side, as a box in the space of the first side, or the other way round. */
const turned = (r, go) => {
  const [a, b] = [go([r.x0, r.y0, r.z0]), go([r.x1, r.y1, r.z1])];
  return Object.fromEntries(['x', 'y', 'z'].flatMap((key, i) => [[`${key}0`, Math.min(a[i], b[i])], [`${key}1`, Math.max(a[i], b[i])]]));
};
export const foldBox = (frame, r) => turned(r, (p) => fold(frame, p));
export const unfoldBox = (frame, r) => turned(r, (p) => unfold(frame, p));

/* ------------------------------------------------ what is in the way of what -- */

/** Something round on a shaft, in the space of the first side: which way it lies, where its middle is, and from where to where. */
const round = (frame, { x, y, r, z0, z1 }) => {
  const { i } = along(frame);
  const [a, b] = [fold(frame, [x, y, z0]), fold(frame, [x, y, z1])];
  return { i, at: a, r, from: Math.min(a[i], b[i]), to: Math.max(a[i], b[i]) };
};

/** Do two round things run into each other? Exact, as all of them lie along one of three directions. */
function touch(a, b, slack = 1e-3) {
  if (a.i === b.i) {
    const [p, q] = [0, 1, 2].filter((k) => k !== a.i);
    return Math.hypot(a.at[p] - b.at[p], a.at[q] - b.at[q]) < a.r + b.r - slack && Math.min(a.to, b.to) - Math.max(a.from, b.from) > slack;
  }
  const w = 3 - a.i - b.i;
  // The slice of each through where the other one's middle comes nearest, and whether those overlap.
  const off = (one, other) => Math.max(one.from - other.at[one.i], other.at[one.i] - one.to, 0);
  const [ha, hb] = [a.r ** 2 - off(b, a) ** 2, b.r ** 2 - off(a, b) ** 2];
  return ha > 0 && hb > 0 && Math.abs(a.at[w] - b.at[w]) < Math.sqrt(ha) + Math.sqrt(hb) - slack;
}

/** A gear as a few discs. A bevel gear is thin at one end, and that is what leaves room for the shaft it meets. */
function discsOf(frame, gear) {
  const { x, y, z0, z1, geometry } = gear;
  if (!geometry?.cone) return [round(frame, { x, y, z0, z1, r: gear.r })];
  const { cone } = geometry;
  const [from, wide] = [cone.near, cone.tipAt];
  const steps = Array.from({ length: 4 }, (_, i) => [from + ((wide - from) * i) / 4, from + ((wide - from) * (i + 1)) / 4])
    .map(([a, b]) => ({ a, b, r: (cone.tip * (a + b)) / 2 / wide })).concat({ a: wide, b: cone.back, r: (cone.tip + cone.heel) / 2 });
  return steps.map(({ a, b, r }) => { const ends = [a, b].map((n) => zAt(gear, n)); return round(frame, { x, y, r, z0: Math.min(...ends), z1: Math.max(...ends) }); });
}

/**
 * Which ends of which shafts cannot reach their wall, because something from round a corner is in
 * the way. A shaft that cannot is held at its other end only.
 * @returns {Record<string, {top?:boolean, bottom?:boolean}>} by shaft id
 */
export function blockedEnds({ sides, gears, shafts, ownOf }) {
  const frameOf = (sideId) => sides.find((s) => s.id === sideId).frame;
  const solid = gears.map((g) => ({ side: g.side, discs: discsOf(frameOf(g.side), g) }));
  const taken = shafts.map((s) => { const own = ownOf(s); return { side: s.side, id: s.id, discs: [round(frameOf(s.side), { x: s.x, y: s.y, r: s.thick / 2, ...own })] }; });
  const out = {};
  for (const shaft of shafts) {
    const own = ownOf(shaft);
    const [room] = shaft.spans;
    const ends = { top: { z0: room.z0, z1: own.z0 }, bottom: { z0: own.z1, z1: room.z1 } };
    for (const [end, span] of Object.entries(ends)) {
      if (shaft.shut[end]) continue;
      const it = round(frameOf(shaft.side), { x: shaft.x, y: shaft.y, r: shaft.thick / 2 + 0.5, ...span });
      if ([...solid, ...taken].some((o) => o.side !== shaft.side && o.discs.some((d) => touch(d, it)))) (out[shaft.id] ??= {})[end] = true;
      else taken.push({ side: shaft.side, id: shaft.id, discs: [it] });
    }
  }
  return out;
}

/** Gears and shafts that run into something from round a corner. The two that turn it are meant to touch. */
export function cornerProblems(model, box) {
  if (!box.corner) return [];
  const { sides } = box.corner;
  const frameOf = (sideId) => sides.find((s) => s.id === sideId).frame;
  const nameOf = (id) => { const [node, part] = id.split('.'); return `${nodeById(model, node).name || node}${part ? ` ${part}` : ''}`; };
  const things = [
    ...box.gears.map((g) => ({ id: g.id, side: g.side, name: nameOf(g.id), hit: g.id, shaft: box.shafts.find((s) => s.gearIds.includes(g.id))?.id, discs: discsOf(frameOf(g.side), g) })),
    ...box.shafts.map((s) => ({ id: s.id, side: s.side, name: `the shaft of ${s.name}`, hit: `shaft ${s.id}`, shaft: s.id, discs: [round(frameOf(s.side), { x: s.x, y: s.y, r: Math.max(s.d, s.design.body) / 2, z0: s.design.z0, z1: s.design.z1 })] })),
  ];
  const meets = (a, b) => [[a, b], [b, a]].some(([p, q]) => { const n = nodeById(model, p.id.split('.')[0]); return turnsCorner(n) && n.parent === q.id; });
  const out = [];
  const said = new Set();
  things.forEach((a, i) => things.slice(i + 1).forEach((b) => {
    if (a.side === b.side || (a.hit === a.id && b.hit === b.id && meets(a, b)) || !a.discs.some((p) => b.discs.some((q) => touch(p, q)))) return;
    // Two gears that are in each other's way is the thing to say, and not that their shafts are as well.
    const key = [a.shaft ?? a.id, b.shaft ?? b.id].sort().join('|');
    if (said.has(key)) { out.find((p) => p.key === key).hits.push(a.hit, b.hit); return; }
    said.add(key);
    out.push({ key, level: 'error', hits: [a.hit, b.hit], text: `${a.name[0].toUpperCase()}${a.name.slice(1)} runs into ${b.name}, which comes from round the corner. Turn the corner another way, make one of them smaller, or put it further along its shaft.` });
  }));
  return out.map(({ key, ...problem }) => ({ ...problem, hits: [...new Set(problem.hits)] }));
}

/** What the walls at the two ends of a shaft are called. `top` and `bottom` are as you see them from above, and the others as in the front drawing. */
export function wallsAt(frame = FLAT) {
  const { i, way } = along(frame);
  const [low, high] = [['left', 'right'], ['lower side', 'upper side'], ['top', 'bottom']][i];
  return way > 0 ? { top: low, bottom: high } : { top: high, bottom: low };
}

/** A shaft that turns a corner is only held at the end away from it, or not even there. */
export function heldOnce(shafts) {
  const loose = shafts.filter((s) => !s.motor && !s.still && !s.bearings.length).map((s) => ({
    level: 'error', hits: [`shaft ${s.id}`],
    text: `Nothing holds the shaft of ${s.name}: ${s.cornered ? 'the corner is at the one end, and' : 'at both ends'} something from round the corner is between it and the wall${s.cornered ? ' at the other' : ''}. Turn the corner another way, or put the gears further apart.`,
  }));
  const once = shafts.filter((s) => s.cornered && !s.motor && s.bearings.length === 1 && s.bearing && !s.bearing.kind);
  if (!once.length) return loose;
  const names = once.map((s) => s.name);
  return [...loose, {
    level: 'info',
    text: `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are` : `${names[0]} is`} held at one end only, because the corner is at the other end. One ball bearing lets a shaft wobble, so put two of them behind each other there, in a thicker piece of wall. The bench only draws the one.`,
  }];
}

/** Is there anything on this shaft that turns a corner, and which one of its ends is at the crossing? */
export const shutBy = (model, gears) => gears.filter((g) => g.link === 'bevel' && isBevel(model, g)).map((g) => (geometryOf(model, g).tip > 0 ? 'bottom' : 'top'));
