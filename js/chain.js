/**
 * What a chain is doing: how long it is, how hard it pulls, and every ratio it
 * could be shifted to. Pure.
 */

import { chainEnds, sprocketsBeside, geometryOf, nodeById } from './train.js';
import { BELTS, beltWidthOf } from './pulley.js';
import { CHAINS, linksFor, tautDistance, chainRipple } from './sprocket.js';

/** The usual margin: a chain should never pull more than a seventh of what breaks it. */
export const CHAIN_MARGIN = 7;
/** Two ratios closer than this feel like the same gear. */
const SAME = 0.05;

export function chainReport(model, node, layout, result) {
  const [front, rear] = chainEnds(model, node);
  const size = CHAINS[node.chain];
  const [a, b] = [layout.positions[front.id], layout.positions[rear.id]];
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  const torque = Math.abs(result.bodies.find((x) => x.id === front.id)?.torque ?? NaN);
  const pull = (2000 * torque) / geometryOf(model, front).d;

  const fronts = sprocketsBeside(model, front.id);
  const rears = sprocketsBeside(model, rear.id);
  // A chain that can be shifted has to be long enough for the biggest pair.
  const most = (list) => list.reduce((p, n) => (n.z > p.z ? n : p));
  const [f, r] = [most(fronts), most(rears)];
  // With a tensioner on it the length is whatever that settled on.
  const loop = layout.loops?.[node.id];
  const links = loop?.count ?? linksFor(size.p, f.z, r.z, distance);

  const ratios = fronts.flatMap((x) => rears.map((y) => ({
    front: x.id, rear: y.id, zFront: x.z, zRear: y.z, turns: x.z / y.z,
    now: x.id === front.id && y.id === rear.id,
  }))).sort((p, q) => p.turns - q.turns);
  ratios.forEach((x, i) => {
    const near = ratios.slice(0, i).find((y) => x.turns / y.turns - 1 < SAME);
    x.like = near ? `${near.zFront}/${near.zRear}` : null;
  });

  return {
    node, front, rear, size, distance, links, tensioners: Object.keys(loop?.tensioners ?? {}), taut: tautDistance(size.p, f.z, r.z, links),
    pull: Number.isFinite(pull) ? pull : null,
    margin: pull > 0 ? size.breaking / pull : null,
    ripple: chainRipple(Math.min(front.z, rear.z)),
    ratios, shifts: ratios.length > 1,
  };
}

/** The same for a belt: how long, and how hard it is pulled. */
export function beltReport(model, node, layout, result) {
  const [front, rear] = chainEnds(model, node);
  const loop = layout.loops[node.id];
  const { x, y } = layout.positions[front.id];
  const torque = Math.abs(result?.bodies.find((b) => b.id === front.id)?.torque ?? NaN);
  const pull = (2000 * torque) / geometryOf(model, front).d;
  const teeth = loop.count ?? Math.round(loop.length / loop.pitch);
  return {
    node, front, rear, pitch: loop.pitch, teeth, length: teeth * loop.pitch, tensioners: Object.keys(loop.tensioners),
    distance: Math.hypot(layout.positions[rear.id].x - x, layout.positions[rear.id].y - y),
    taut: tautDistance(loop.pitch, front.z, rear.z, teeth),
    pull: pull > 0 ? pull : null,
    able: BELTS[node.belt]?.pull ? BELTS[node.belt].pull * beltWidthOf(node) : null,
  };
}

export const beltProblems = (reports) => reports.filter(({ pull, able }) => able && pull > able * 1.0001).map(({ node, front, rear, pull, able }) => ({
  level: 'warn',
  text: `The belt from ${front.name} to ${rear.name} pulls with ${Math.round(pull)} N, and a ${BELTS[node.belt].label} belt ${beltWidthOf(node)} mm wide should work with ${Math.round(able)} at most. Use a wider belt, one with a bigger pitch, or more teeth on ${front.name}.`,
}));

/** The chain a gear has to do with: the one it is on, or could be. */
export function chainOf(model, id) {
  const beside = new Set(sprocketsBeside(model, id).map((n) => n.id));
  const chains = model.nodes.filter((n) => n.link === 'chain');
  const leans = nodeById(model, id)?.link === 'tension' ? nodeById(model, id).parent : id;
  return chains.find((n) => n.id === leans) || chains.find((n) => beside.has(n.id) || beside.has(n.parent)) || chains[0] || null;
}

/** Where tapping this sprocket would put the chain, or null if it is on it already. */
export function shiftTo(model, id) {
  const beside = new Set(sprocketsBeside(model, id).map((n) => n.id));
  const node = nodeById(model, id)?.chain && model.nodes.find((n) => n.link === 'chain' && (beside.has(n.id) || beside.has(n.parent)));
  if (!node) return null;
  const [front, rear] = chainEnds(model, node);
  if (front.id === id || rear.id === id) return null;
  return beside.has(node.parent) ? { chain: node.id, front: id, rear: rear.id } : { chain: node.id, front: front.id, rear: id };
}

export function chainProblems(reports) {
  return reports.flatMap(({ front, rear, size, margin, pull }) => {
    const out = [];
    if (margin !== null && margin < CHAIN_MARGIN) {
      out.push({
        level: 'warn',
        text: `The chain from ${front.name} to ${rear.name} pulls with ${Math.round(pull)} N. A ${size.label} chain breaks at about ${size.breaking} N, and it should never see more than a seventh of that. Use a bigger chain, or a bigger ${front.name.toLowerCase()}.`,
      });
    }
    const small = [front, rear].filter((n) => n.z < 11).sort((a, b) => a.z - b.z)[0];
    if (small) out.push({ level: 'info', text: `${small.name} has only ${small.z} teeth, so the chain runs over it like over a ${small.z}-sided nut: jerky, noisy and quick to wear. Eleven is about the fewest, and seventeen runs smoothly.` });
    return out;
  });
}
