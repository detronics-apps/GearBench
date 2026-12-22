/**
 * Chain sizes, and the wheels they run on. Pure.
 *
 * A chain does not have a module. It has a pitch: the distance from one pin to
 * the next, in fixed sizes, and the wheel is cut to suit. The pins sit on the
 * corners of a polygon rather than on a circle, so a sprocket's pitch diameter
 * is p / sin(180°/z) and not p·z/π.
 *
 * A sprocket is handed out in the same shape as a gear from js/gearmath.js, so
 * the drawing, the shafts, the exports and the box all take either.
 */

import { gearGeometry } from './gearmath.js';

/**
 * Roller chains, ISO 606 B series, and the one on a bicycle.
 * `p` pitch, `roller` roller diameter, `gap` width between the inner plates, mm;
 * `breaking` the load a new one breaks at, N. Indicative: the maker's sheet wins.
 */
export const CHAINS = Object.freeze({
  bike: { id: 'bike', label: 'Bicycle, 1/2″', p: 12.7, roller: 7.75, gap: 2.38, breaking: 8000 },
  '05B': { id: '05B', label: '05B, 8 mm', p: 8, roller: 5, gap: 3, breaking: 4400 },
  '06B': { id: '06B', label: '06B, 3/8″', p: 9.525, roller: 6.35, gap: 5.72, breaking: 8900 },
  '08B': { id: '08B', label: '08B, 1/2″', p: 12.7, roller: 8.51, gap: 7.75, breaking: 17800 },
  '10B': { id: '10B', label: '10B, 5/8″', p: 15.875, roller: 10.16, gap: 9.65, breaking: 22200 },
  '12B': { id: '12B', label: '12B, 3/4″', p: 19.05, roller: 12.07, gap: 11.68, breaking: 28900 },
  '16B': { id: '16B', label: '16B, 1″', p: 25.4, roller: 15.88, gap: 17.02, breaking: 42300 },
});
export const DEFAULT_CHAIN = '08B';

/** A sprocket's teeth have to go between the plates with a little to spare. */
export const sprocketWidth = (chain) => Math.round(CHAINS[chain].gap * 0.93 * 100) / 100;

export const chainPitchDiameter = (p, z) => p / Math.sin(Math.PI / z);

export function sprocketGeometry(chain, z) {
  const { p, roller } = CHAINS[chain];
  const d = chainPitchDiameter(p, z);
  const base = gearGeometry({ m: d / z, z, alphaDeg: 20 });
  const seat = 0.505 * roller;
  // ISO 606 allows a band for the tip; this is the middle of it.
  const da = d + (p * (1 - 1.6 / z) + 1.25 * p) / 2 - roller;
  const rf = d / 2 - seat;
  return {
    ...base,
    sprocket: true, chain, pitch: p, roller, seat, d, r: d / 2,
    da, ra: da / 2, df: 2 * rf, rf, db: 2 * rf, rb: rf,
    addendum: (da - d) / 2, dedendum: seat, wholeDepth: da / 2 - rf, clearance: 0,
    circularPitch: p, basePitch: p, toothThickness: p - 2 * seat, spaceWidth: 2 * seat,
    zMin: 9, xMin: 0, undercut: false, pointed: false, tipBelowBase: false,
    mn: d / z, alphaN: 20, xn: 0, helix: 'spur', betaDeg: 0,
  };
}

/**
 * The outline of a sprocket, tooth 0 centred on angle 0 like every other gear.
 *
 * Each space is a round seat for the roller. From the end of the seat the flank
 * bends away over the tooth, so the roller can swing in and out as the chain
 * wraps on: that is why sprocket teeth look like shark fins beside gear teeth.
 */
export function sprocketOutline(geometry, { flankSteps = 14, rootSteps = 6 } = {}) {
  const { z, r, ra, seat, roller } = geometry;
  const pitch = (2 * Math.PI) / z;
  const reach = ((140 - 90 / z) / 2) * (Math.PI / 180);      // half the seating angle
  const bend = 0.12 * roller * (z + 2);

  // One side of one space: out from its bottom, as (radius, angle from the middle).
  const side = [];
  const n = Math.max(4, rootSteps * 2);
  for (let i = 0; i <= n; i += 1) {
    const a = (reach * i) / n;
    side.push([r - seat * Math.cos(a), seat * Math.sin(a)]);
  }
  const [x0, y0] = side[side.length - 1];
  const heading = Math.PI / 2 - reach;
  for (let i = 1; i <= flankSteps * 6; i += 1) {
    const s = (i * (ra - x0) * 1.6) / (flankSteps * 6);
    const turn = s / bend;
    // Along an arc that curves over the tooth.
    const x = x0 + bend * (Math.sin(heading + turn) - Math.sin(heading));
    const y = y0 + bend * (Math.cos(heading) - Math.cos(heading + turn));
    if (Math.hypot(x, y) >= ra || Math.atan2(y, x) >= pitch * 0.485) break;
    side.push([x, y]);
  }
  const polar = side.map(([x, y]) => ({ rho: Math.hypot(x, y), at: Math.atan2(y, x) }));

  const points = [];
  for (let i = 0; i < z; i += 1) {
    const middle = (i + 0.5) * pitch;
    for (const sign of [-1, 1]) {
      const run = sign < 0 ? [...polar].reverse() : polar.slice(1);
      for (const { rho, at } of run) points.push({ x: rho * Math.cos(middle + sign * at), y: rho * Math.sin(middle + sign * at) });
    }
  }
  return points;
}

/** Length of a chain round two sprockets, in links. Not whole: `linksFor` rounds it. */
export const chainLinks = (p, z1, z2, distance) =>
  (2 * distance) / p + (z1 + z2) / 2 + (((z2 - z1) / (2 * Math.PI)) ** 2 * p) / distance;

/** Whole links, and even ones: inner and outer links take turns, so an odd count cannot be joined up. */
export const linksFor = (p, z1, z2, distance) => 2 * Math.ceil(chainLinks(p, z1, z2, distance) / 2 - 1e-6);

/** How far apart the shafts are when a chain of that many links is just tight. */
export function tautDistance(p, z1, z2, links) {
  const free = links - (z1 + z2) / 2;
  return (p / 4) * (free + Math.sqrt(Math.max(0, free ** 2 - (2 * (z2 - z1) ** 2) / Math.PI ** 2)));
}

/** How much the speed rises and falls within one turn, as a fraction: it is a polygon, not a circle. */
export const chainRipple = (z) => 1 - Math.cos(Math.PI / z);
