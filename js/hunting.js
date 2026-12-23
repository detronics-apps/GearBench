/**
 * Which teeth meet which. Pure.
 *
 * Each turn of the pinion moves the wheel on by z₁ teeth, so one pinion tooth
 * lands on wheel teeth 0, z₁, 2z₁ … counted round and round. If z₂ divides by
 * z₁ that list repeats almost at once: 10 driving 40 lands on the same 4 teeth
 * for ever, and a nick on the pinion is hammered into just those four. With 11
 * driving 41 the list only repeats after visiting all 41. That is a hunting
 * tooth, and it is why real gearboxes are full of odd-looking tooth counts.
 */

import { gcd } from './format.js';
import { nodeById, stepsFromInput, missesTeeth, isShaped } from './train.js';

const TAU = Math.PI * 2;

/** How the pair shares its wear, seen from one pinion tooth. */
export function huntingOf(z1, z2) {
  const divisor = gcd(z1, z2) || 1;
  return {
    divisor,
    hunting: divisor === 1,
    partners: z2 / divisor,        // wheel teeth that one pinion tooth ever meets
    turns: z2 / divisor,           // pinion turns before the pattern repeats
  };
}

/** Hits on each wheel tooth from one bad pinion tooth, after `turns` turns. */
export function toothHits(z1, z2, turns) {
  const hits = new Array(z2).fill(0);
  for (let turn = 0; turn < turns; turn += 1) hits[(turn * z1) % z2] += 1;
  return hits;
}

/** The gears whose teeth run in the teeth of this one, and which of the two is the ring, if any. */
export function partnersOf(model, id) {
  const node = nodeById(model, id);
  const meshes = (n) => ['mesh', 'internal', 'bevel'].includes(n.link);
  // Teeth that are not there meet nothing.
  if (node?.kind !== 'gear' || missesTeeth(node) || isShaped(node)) return [];
  return model.nodes.filter((n) => n.kind === 'gear' && !missesTeeth(n) && ((n.parent === id && meshes(n)) || (node.parent === n.id && meshes(node))))
    .map((n) => ({ id: n.id, z: n.z, ring: (n.parent === id ? n : node).link === 'internal' ? (n.parent === id ? n.id : id) : null }));
}

/**
 * Follow one marked tooth. Every time it goes past a gear it runs in, the tooth it
 * pushes there gets a hit. The marked one is tooth 0, which points along the angle
 * of its gear.
 *
 * It counts the passes since the last call rather than looking at where the teeth
 * are now, so a slow computer or a jump ahead never misses one. Hand back what it
 * gave you the last time; it starts clean when a tooth count or the marked gear changed.
 *
 * @param {object} phases from `trainPhases`
 * @returns {{ id: string, hits: Record<string, number[]> }} hits per tooth, for every gear it meets
 */
export function followMark(model, layout, phases, speeds, id, was = null) {
  const pairs = partnersOf(model, id);
  const z = nodeById(model, id).z;
  const of = [id, z, ...pairs.flatMap((p) => [p.id, p.z])].join();
  const wear = was?.of === of ? was : { of, id, hits: Object.fromEntries(pairs.map((p) => [p.id, new Array(p.z).fill(0)])), last: {} };
  const way = Math.sign(speeds?.[id] ?? 0) * (phases.ways?.[id] ?? phases.way ?? 1);
  const steps = stepsFromInput(model);
  const here = layout.positions[id];
  if (!way) return wear;

  for (const p of pairs) {
    const there = layout.positions[p.id];
    const theta = Math.atan2(there.y - here.y, there.x - here.x);
    // Where they touch, seen from each centre. In a ring both look the same way: from the ring to the pinion.
    const last = wear.last[p.id];
    let from = p.ring && p.ring !== id ? theta + Math.PI : theta;
    // Swung past the back, the direction starts again at the other end. That is not a turn of the gear.
    if (last) from += TAU * Math.round((last.from - from) / TAU);
    const seen = p.ring ? from : theta + Math.PI;
    const turns = (phases.angles[id] - from) / TAU;
    // The tooth sits in a gap, and pushes the one ahead of it, or is pushed by the one behind.
    const drives = (steps[id] ?? 0) <= (steps[p.id] ?? Infinity);
    const ahead = ((way > 0) === drives) === !!p.ring ? 1 : 0;
    const hit = (pass) => {
      const angle = phases.angles[p.id] + (pass - turns) * TAU * (p.ring ? 1 : -1) * (z / p.z);
      const tooth = Math.floor(((seen - angle) * p.z) / TAU) + ahead;
      wear.hits[p.id][((tooth % p.z) + p.z) % p.z] += 1;
    };
    // The page keeps the gears where they are when the speed changes (`retime` in js/main.js). If they
    // did jump, as with two inputs, those turns never happened: pick up the count from there.
    const rpm = speeds[id];
    const now = Math.floor(turns);
    if (last && (last.rpm === rpm || Math.abs(turns - last.turns) < 0.01)) {
      if (way > 0) for (let n = last.now + 1; n <= now; n += 1) hit(n);
      else for (let n = last.now; n > now; n -= 1) hit(n);
      wear.last[p.id] = { rpm, turns, from, now: way > 0 ? Math.max(now, last.now) : Math.min(now, last.now) };
    } else {
      // It may be between the teeth as you mark it. That one counts too, once.
      const near = Math.round(turns);
      const touching = !last && Math.abs(turns - near) < 0.5 / z;
      if (touching) hit(near);
      wear.last[p.id] = { rpm, turns, from, now: touching ? near - (way > 0 ? 0 : 1) : now };
    }
  }
  return wear;
}

/** The nearest wheel that makes a hunting pair: one tooth away, usually. */
export function nearestHunting(z1, z2) {
  for (let step = 0; step < z1 + 2; step += 1) {
    for (const z of [z2 + step, z2 - step]) if (z >= 6 && gcd(z1, z) === 1) return z;
  }
  return z2;
}
