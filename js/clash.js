/**
 * What to draw in red: the parts that a message is about. Pure.
 *
 * Nothing is ever stopped because of it. A design that is being worked on may be wrong for a
 * while, and this only shows where. A message says which parts it means in `hits`:
 *
 *   a gear or a rack by its id, `s1.planet` or just `s1` for all of a planetary set,
 *   `shaft g1`, `motor g1` and `band g3` for what belongs to that gear, and `box`.
 */

import { bandsOf } from './loop.js';
import { partName } from './stages.js';
import { sideOf } from './train.js';

/** The parts a message points at. A mistake in one gear points at that gear. */
export const hitsOf = (problem) => problem.hits ?? (problem.level === 'error' && problem.nodeId ? [problem.nodeId] : []);
export const redOf = (problems) => new Set(problems.flatMap(hitsOf));

/** Whether it is one of them, by itself or along with the rest of its set. */
export const isRed = (red, id) => !!red?.size && (red.has(id) || (String(id).includes('.') && red.has(id.split('.')[0])));

/** The same for a part out of js/assembly.js. */
export function partIsRed(red, part) {
  if (!red?.size) return false;
  if (part.kind === 'box') return red.has('box');
  if (part.band) return red.has(`band ${part.band}`);
  if (part.shaftId) return red.has(`${part.kind === 'motor' ? 'motor' : 'shaft'} ${part.shaftId}`);
  if (part.orbit) return isRed(red, `${part.orbit.set}.planet`);
  return !!part.nodeId && isRed(red, part.angleKey ?? part.nodeId);
}

/** What to pick on the page to see the first of them: the box, or the id of a gear or rack. */
export function placeOf(problem) {
  const [hit] = hitsOf(problem);
  return hit ? hit.split(' ').at(-1).replace(/\.planet$/, '') : null;
}

const overlapZ = (a, b) => Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;
/** How near a closed line of points comes to a place. */
export const nearestTo = ({ x, y }, points) => Math.min(...points.map((p, i) => {
  const q = points[(i + 1) % points.length];
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x + t * dx - x, p.y + t * dy - y);
}));

/** A belt or a chain that runs into a gear or a shaft it has nothing to do with. */
export function bandProblems(model, box) {
  return bandsOf(model, box).flatMap(({ node, ends, size, points }) => {
    const middle = ends.map((end) => end.z);
    const flat = { z0: Math.min(...middle) - size.width / 2, z1: Math.max(...middle) + size.width / 2 };
    // Its own wheels, and what is on the same shafts as those.
    const own = box.loops[node.id].arcs;
    const strange = (p) => (!box.corner || p.side === sideOf(model, node.id)) && !own.some((w) => Math.hypot(w.x - p.x, w.y - p.y) < 1e-6);
    const near = (p, r) => strange(p) && nearestTo(p, points) < r + size.thick / 2 - 1e-6;
    const gears = box.gears.filter((g) => !g.internal && overlapZ(flat, g) && near(g, g.r));
    const shafts = box.shafts.filter((s) => overlapZ(flat, s.design) && near(s, (s.design.body || s.d) / 2) && !gears.some((g) => s.gearIds.includes(g.id)));
    if (!gears.length && !shafts.length) return [];
    // The usual one: round a gear that also has another gear against it.
    const meshed = gears.find((g) => !g.set && own.some((w) => (g.node.parent === w.id && g.node.link === 'mesh') || model.nodes.some((n) => n.id === w.id && n.parent === g.id && n.link === 'mesh')));
    const names = [...new Set([...gears.map((g) => partName(model, g.id)), ...shafts.map((s) => `the shaft of ${s.name}`)])];
    return [{
      level: 'error', hits: [`band ${node.id}`, ...gears.map((g) => g.id), ...shafts.map((s) => `shaft ${s.id}`)],
      text: `The ${node.link} to ${node.name || node.id} runs into ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}. ${meshed ? `${partName(model, meshed.id)} is against the gear that it goes round. Give the ${node.link} a wheel of its own, beside that gear on the same shaft.` : 'Swing one of them round, or make them smaller.'}`,
    }];
  });
}
