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

/** The nearest wheel that makes a hunting pair: one tooth away, usually. */
export function nearestHunting(z1, z2) {
  for (let step = 0; step < z1 + 2; step += 1) {
    for (const z of [z2 + step, z2 - step]) if (z >= 6 && gcd(z1, z) === 1) return z;
  }
  return z2;
}
