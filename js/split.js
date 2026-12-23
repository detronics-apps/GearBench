/**
 * A gearbox that opens between its shafts, instead of at the end of them. Pure.
 *
 * Two halves meet in the flat plane that all the shafts lie in, so a finished shaft can be
 * laid in with its gears and bearings on. That needs them all in one line, seen from the
 * front, and if they are not the box keeps its lid and says why.
 *
 * Round the split goes a flange, half of it on each half, with bolts and nuts through it and
 * two pins that put the halves back in the same place every time. What goes between them
 * keeps them apart, so each half is that much smaller and the holes for the bearings stay round.
 *
 * Everything here is measured from the first shaft: `u` along the split, `v` square to it.
 */

import { screwOf, screwOver, LENGTHS, APART } from './mount.js';
import { addOn } from './wrap.js';
import { wordFor } from './motor.js';

/** What can go between the halves, and how thick it is once the bolts are tight, mm. */
export const SEALS = Object.freeze([
  { t: 0, label: 'Nothing, or a paste', hint: 'Metal on metal, or a thin line of sealing paste. That is for grease, or a box that does not have to hold oil.' },
  { t: 0.3, label: 'Paper, 0.3 mm', made: 'Gasket paper', hint: 'Gasket paper, for two flat machined halves.' },
  { t: 0.5, label: 'Fibre, 0.5 mm', made: 'Gasket fibre', hint: 'The usual one between two metal halves with oil in them.' },
  { t: 1, label: 'Rubber or cork, 1 mm', made: 'Rubber or cork', hint: 'Soft, so it also closes a printed box that is not quite flat. Do not do the bolts up too tight.' },
]);
export const sealOf = (t) => SEALS.reduce((best, s) => (Math.abs(s.t - t) < Math.abs(best.t - t) ? s : best));

/** How far a shaft may be off the line and still be in it. */
const TRUE = 0.01;
const mm = (v) => Number(v.toFixed(1));
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** The line through the shafts, to the right or up, and those that are off it. */
export function lineThrough(points) {
  const [o] = points;
  let far = null;
  for (const a of points) for (const b of points) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > (far?.d ?? TRUE)) far = { a, b, d };
  }
  let [dx, dy] = far ? [(far.b.x - far.a.x) / far.d, (far.b.y - far.a.y) / far.d] : [1, 0];
  if (Math.abs(dy) < 1e-9) [dx, dy] = [1, 0]; else if (Math.abs(dx) < 1e-9) [dx, dy] = [0, 1]; else if (dx < 0) [dx, dy] = [-dx, -dy];
  const from = far?.a ?? o;
  const to = (p) => ({ u: (p.x - o.x) * dx + (p.y - o.y) * dy, v: (p.y - o.y) * dx - (p.x - o.x) * dy });
  const off = points.filter((p) => Math.abs((p.y - from.y) * dx - (p.x - from.x) * dy) > TRUE);
  return { x: o.x, y: o.y, dx, dy, to, at: (u, v) => ({ x: o.x + u * dx - v * dy, y: o.y + u * dy + v * dx }), off };
}

/** Evenly from one end to the other, no further apart than that. */
const along = (a, b, most) => { const n = Math.max(1, Math.ceil((b - a) / most - 1e-9)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };

/**
 * @param {Array} loop the outside of the box as it would be with a lid, and `inner` the inside
 * @param {object} box `asked` (`d`, `seal`), the shafts, `fixings` through the end walls,
 *        (`rings` are the names of what those of a planetary set hold), `quads` the openings for racks, `floor` if it stands on one, `foot` how high its feet are, and `z0`, `z1`, `wall`
 * @returns {{no: string, line: boolean}|object} why it cannot be done, or where everything goes
 */
export function splitOf(loop, inner, { asked, shafts, fixings = [], rings = [], quads = [], floor = null, foot = 0, z0, z1, wall }) {
  const held = shafts.filter((s) => s.reach.top || s.reach.bottom);
  const line = lineThrough(held);
  if (line.off.length) return { off: true, no: `The box cannot open between the shafts, because ${list([...new Set(line.off.map((s) => s.name))])} ${line.off.length > 1 ? 'are' : 'is'} not in line with the others. It has a lid now.` };

  const screw = screwOf(asked.d);
  const { t: seal } = sealOf(asked.seal ?? 0);
  const thick = Math.max(wall, 1.25 * screw.d);
  const wide = screw.washer + 2;
  const high = seal / 2 + thick;
  const points = loop.map(line.to);
  /** Where a line along the split leaves the box: the furthest it gets on one side. */
  const edge = (v, way) => points.reduce((far, a, i) => {
    const b = points[(i + 1) % points.length];
    if ((a.v > v) === (b.v > v)) return far;
    return Math.max(far, way * (a.u + ((v - a.v) * (b.u - a.u)) / (b.v - a.v)));
  }, -Infinity);
  const levels = [-high, high, ...points.filter((p) => Math.abs(p.v) < high).map((p) => p.v)].map((v) => v * (1 - 1e-9) + 1e-9);
  const ends = [-1, 1].map((way) => {
    const reach = levels.map((v) => edge(v, way)).filter(Number.isFinite);
    const out = Math.max(...reach);
    // It starts inside the wall, so that it is part of it all the way up.
    return { way, out: way * out, from: way * (Math.min(...reach) - wall / 2), to: way * (out + wide), bolt: way * (out + wide / 2) };
  });
  const rect = (a, b) => [[a, -high], [b, -high], [b, high], [a, high]].map(([u, v]) => line.at(u, v));
  const flanges = ends.map((e) => rect(Math.min(e.from, e.to), Math.max(e.from, e.to)));
  if (floor !== null && flanges.flat().some((p) => p.y < floor + foot - 1e-6)) return { no: 'The box cannot open between the shafts while it stands on a flat bottom and they are above each other: the flange would come out where it stands. It has a lid now. Put the shafts beside each other, or take the base and the feet away.' };
  if (quads.some((quad) => quad.some((_, i) => { const p = line.to(quad[i]); const q = line.to(quad[(i + 1) % quad.length]); return ends.some((e) => crosses(p, q, Math.min(e.from, e.to), Math.max(e.from, e.to), high)); }))) {
    return { no: 'The box cannot open between the shafts, because a rack comes out right where the two halves would be bolted together. It has a lid now. Point the rack another way.' };
  }
  const outline = flanges.reduce((so, piece) => so && addOn(so, piece), loop);
  if (!outline) return { no: 'The box cannot open between the shafts with walls like these. It has a lid now. Try a little more or less wall.' };

  // The two ends of the shafts get a flange as well, in pieces between them, and beside a motor that lies flat against the wall.
  const on = held.map((s) => ({ s, ...line.to(s) }));
  const pads = [];
  const edges = { top: z0, bottom: z1 };
  for (const [side, z] of Object.entries(edges)) {
    const out = side === 'top' ? -1 : 1;
    const stops = on.filter(({ s }) => s.reach[side]).map(({ s, u }) => ({ u, r: Math.max(s.bearing?.D ?? 0, ...s.design.parts.filter((p) => p.side === side).map((p) => p.D ?? 0), s.design.seat ?? 0) / 2 + 2 }))
      // The head of a screw through the wall, or its nut.
      .concat(fixings.filter((h) => h.side === side && !h.loop).map((h) => ({ ...line.to(h), r: 2 * h.r + 1 })).filter((h) => Math.abs(h.v) < high + h.r))
      .map(({ u, r }) => [u - r, u + r])
      .concat(shafts.filter((s) => s.motor?.side === side).map((s) => s.motor.face.map((p) => line.to({ x: s.x + p.x, y: s.y + p.y }).u)).map((us) => [Math.min(...us) - 2, Math.max(...us) + 2]))
      .sort((a, b) => a[0] - b[0]);
    let a = ends[0].to;
    for (const stop of [...stops, null]) {
      const b = stop ? stop[0] : ends[1].to;
      if (b - a > screw.washer + 1) pads.push({ side, a, b, z0: Math.min(z, z + out * wide), z1: Math.max(z, z + out * wide), z: z + (out * wide) / 2 });
      a = Math.max(a, stop ? stop[1] : a);
    }
  }

  // Bolts: along both sides first, and then between the shafts.
  const most = APART * screw.d;
  const room = screw.washer / 2 + 1;
  const bolts = [];
  const runs = ends.map((e) => {
    const cornerAt = (side) => pads.find((p) => p.side === side && p.a <= e.bolt - room + 1e-9 && p.b >= e.bolt + room - 1e-9);
    const [a, b] = [cornerAt('top')?.z ?? z0 + room, cornerAt('bottom')?.z ?? z1 - room];
    const at = b - a > screw.washer + 1 ? along(a, b, most) : [(a + b) / 2];
    bolts.push(...at.map((z) => ({ u: e.bolt, z })));
    return { ...e, at };
  });
  for (const pad of pads) {
    // One right beside each shaft, where its bearing pushes the halves apart. The ones at the corners are there already.
    const [first, last] = [pad.a <= ends[0].bolt, pad.b >= ends[1].bolt];
    const [a, b] = [first ? ends[0].bolt : pad.a + room, last ? ends[1].bolt : pad.b - room];
    const row = b - a > screw.washer + 1 ? along(a, b, most).slice(first ? 1 : 0, last ? -1 : undefined) : first || last ? [] : [(a + b) / 2];
    bolts.push(...row.map((u) => ({ u, z: pad.z })));
  }
  // Not both at the same distance from a corner, or the halves would also fit the wrong way round.
  const near = screw.washer / 2 + screw.d / 2 + 1.5;
  const pins = runs.flatMap(({ bolt, at, way }) => {
    const step = at[1] - at[0];
    if (!(step >= 2 * near)) return [];
    return [{ u: bolt, z: way > 0 ? at[0] + near : at.at(-1) - step / 2 }];
  });
  const gap = Math.max(...['top', 'bottom'].flatMap((side) => {
    const row = [...bolts.filter((p) => pads.some((pad) => pad.side === side && pad.z === p.z)).map((p) => p.u), ends[0].bolt, ends[1].bolt].sort((p, q) => p - q);
    return row.slice(1).map((u, i) => u - row[i]);
  }), ...runs.flatMap(({ at }) => at.slice(1).map((z, i) => z - at[i])));

  const deep = 2 * thick + seal;
  // Two washers and a nut, and a little thread that sticks out.
  const length = screwOver(deep + 1.3 * screw.d + 0.5);
  const upright = Math.abs(line.dy) > Math.abs(line.dx);
  return {
    ...screw, line, seal, thick, wide, high, outline, flanges, pads: pads.map((p) => ({ ...p, rect: rect(p.a, p.b) })), bolts, pins, gap, most, length,
    pin: LENGTHS.filter((l) => l <= deep + 1e-9).at(-1) ?? null,
    names: upright ? ['Right half', 'Left half'] : ['Bottom half', 'Top half'], upright,
    from: line.at(ends[0].to, 0), to: line.at(ends[1].to, 0),
    rings,
    // Screws go into a motor from inside the box, and once it is shut nobody can reach those in the second half.
    blind: shafts.filter((s) => s.motor).map((s) => ({ name: s.name, word: wordFor(s.motor), all: s.motor.spots.length, out: s.motor.spots.filter((p) => line.to({ x: s.x + p.x, y: s.y + p.y }).v > 0).length })).filter((m) => m.out),
    cut: fixings.filter((h) => !h.loop && Math.abs(line.to(h).v) < h.r + 1),
  };
}

/** Whether a line crosses a flat strip between two places along the split. */
function crosses(p, q, a, b, high) {
  let [low, top] = [0, 1];
  for (const [from, way, least, most] of [[p.u, q.u - p.u, a, b], [p.v, q.v - p.v, -high, high]]) {
    if (Math.abs(way) < 1e-12) { if (from < least || from > most) return false; continue; }
    const [s, t] = [(least - from) / way, (most - from) / way].sort((x, y) => x - y);
    low = Math.max(low, s); top = Math.min(top, t);
  }
  return low < top;
}

/**
 * The same train with every gear straight beside the one that turns it, so that all the shafts
 * lie in one flat plane. Whether they have the room for it is for the caller to find out.
 */
export const inLine = (model) => ({
  ...model,
  nodes: model.nodes.map((n) => (n.parent && !['shaft', 'tension'].includes(n.link) ? { ...n, angle: Math.cos((n.angle * Math.PI) / 180) >= -1e-9 ? 0 : 180 } : n)),
});

/** What is wrong with it, and what to do about it. */
export function splitProblems(split) {
  if (!split) return [];
  if (split.no) return [{ level: 'warn', text: split.no }];
  const out = [];
  if (split.gap > split.most * 1.4) out.push({ level: 'warn', text: `Two bolts of the box are ${mm(split.gap)} mm apart, and the halves can open up between them. About ${split.most} mm is as far as M${split.d} should go. Use bigger ones under Screws and feet.` });
  if (split.pins.length < 2) out.push({ level: 'warn', text: `There is no room for two pins between the M${split.d} bolts, so nothing puts the halves of the box back in the same place. Use smaller bolts under Screws and feet.` });
  if (split.rings.length) out.push({ level: 'warn', text: `The screws of ${list(split.rings)} go in from the inside, and nobody can reach them in a box that opens between the shafts. Give the box a lid, or hold the ring in another way.` });
  for (const { name, word, all, out: n } of split.blind) out.push({ level: 'warn', text: `Only ${all - n} of the ${all} screws of the ${word} on ${name} can be put in. They go in from the inside, and nobody can reach the ${n > 1 ? 'others' : 'other one'} once the box is shut. That can be enough for a small motor that turns lightly. If it is not, give the box a lid.` });
  if (split.cut.length) out.push({ level: 'warn', text: `${split.cut.length > 1 ? `${split.cut.length} screws` : 'A screw'} through the end wall of the box ${split.cut.length > 1 ? 'are' : 'is'} right where the halves meet, so ${split.cut.length > 1 ? 'they have' : 'it has'} only half a hole in each. Turn the motor or the holes a little.` });
  return out;
}
