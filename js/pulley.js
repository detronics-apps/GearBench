/**
 * Toothed belts you can buy, and the pulleys they run on. Pure.
 *
 * A belt has a pitch, like a chain, and not a module: the distance from one tooth
 * to the next. Divide it by π and you have the module a gear would need to be as
 * big, so a 2 mm belt is "module 0.637". That gives the right size and the wrong
 * teeth, which is why a pulley has an outline of its own here.
 *
 * The cord that carries the pull lies in the back of the belt, above the teeth.
 * So the pitch circle is *outside* the pulley, and the pulley is a little smaller
 * than p·z/π. Get that wrong and the belt climbs.
 *
 * A pulley is handed out in the same shape as a gear from js/gearmath.js, like a
 * sprocket is, so the drawing, the shafts, the exports and the box take all three.
 */

import { gearGeometry } from './gearmath.js';

/**
 * `p` pitch, `off` how far the cord lies above the pulley's teeth, `deep` and
 * `wide` the groove for one belt tooth, `back` the belt behind its teeth, mm.
 * Pitch, offset and groove are the ones the well-known printable pulleys use.
 * `pull` is what a millimetre of width should work with, N, from the Gates table of
 * belt tensile properties (17611-T: rubber with glass fibre, below 300 rpm). T belts
 * are plastic with steel in them and not in that table, so they have none.
 * Indicative: the depth of a groove differs a little from maker to maker.
 */
export const BELTS = Object.freeze({
  gt2: { id: 'gt2', label: 'GT2, 2 mm', p: 2, off: 0.254, deep: 0.764, wide: 1.494, back: 0.63, pull: 111 / 25.4, round: true, widths: [6, 9, 10, 15] },
  gt3: { id: 'gt3', label: 'GT2, 3 mm', p: 3, off: 0.381, deep: 1.169, wide: 2.31, back: 1.2, pull: 507 / 25.4, round: true, widths: [6, 9, 15] },
  htd3: { id: 'htd3', label: 'HTD 3M, 3 mm', p: 3, off: 0.381, deep: 1.289, wide: 2.27, back: 1.2, pull: 285 / 25.4, round: true, widths: [9, 6, 15] },
  htd5: { id: 'htd5', label: 'HTD 5M, 5 mm', p: 5, off: 0.5715, deep: 2.199, wide: 3.781, back: 1.7, pull: 454 / 25.4, round: true, widths: [15, 9, 25] },
  t25: { id: 't25', label: 'T2.5, 2.5 mm', p: 2.5, off: 0.265, deep: 0.7, wide: 1.678, back: 0.6, widths: [6, 10] },
  t5: { id: 't5', label: 'T5, 5 mm', p: 5, off: 0.42, deep: 1.19, wide: 3.264, back: 1, widths: [10, 6, 16, 25] },
  mxl: { id: 'mxl', label: 'MXL, 2.032 mm', p: 2.032, off: 0.254, deep: 0.508, wide: 1.321, back: 0.63, pull: 80 / 25.4, widths: [6.4, 3.2, 4.8] },
});

export const FLANGES = Object.freeze({
  slope: { id: 'slope', label: 'Sloped, 45°', hint: 'Prints standing on its side face with no support, all its flanges at once.' },
  square: { id: 'square', label: 'Straight, 90°', hint: 'Thinner. The upper one hangs over, so it needs support or has to be glued on.' },
  none: { id: 'none', label: 'None', hint: 'Fine on one wheel of the two. With none at all the belt walks off.' },
});

/** The belt nearest in size to gears of this module. */
export const beltFor = (m) => ['gt2', 'htd3', 'htd5'].reduce((best, id) =>
  (Math.abs(BELTS[id].p - Math.PI * m) < Math.abs(BELTS[best].p - Math.PI * m) ? id : best));

const RIM = 1;                // how thick a flange is at its edge
const PLAY = 1;               // how much narrower the belt is than the room for it

/** What the flanges of a pulley take up: out from the teeth, and along the shaft. */
function flangeOf({ back, deep }, shape) {
  if (shape === 'none') return { shape, lip: 0, foot: 0, edge: 0 };
  const lip = back + 1;
  const foot = shape === 'slope' ? RIM + lip : RIM;          // where it meets the tips of the teeth
  return { shape, lip, rim: RIM, foot, edge: shape === 'slope' ? foot + deep : foot };
}

export const beltWidthOf = (node) => node.beltW ?? BELTS[node.belt].widths[0];
export const pulleyWidth = (node) => beltWidthOf(node) + PLAY + 2 * flangeOf(BELTS[node.belt], node.flange ?? 'slope').edge;

/** Where each row of teeth lies along a wheel, flanges and all. `rows` are their middles; a wheel for one belt has none. */
export function rowsIn({ rows }, width) {
  if (!rows) return [{ z0: 0, z1: width }];
  const half = rows[0];
  return rows.map((z) => ({ z0: z - half, z1: z + half }));
}

/** `smooth` is a roller for the back of the belt: no grooves, but flanges all the same. */
export function pulleyGeometry(belt, z, { flange = 'slope', smooth = false } = {}) {
  const { p, off, deep, wide } = BELTS[belt];
  const base = gearGeometry({ m: p / Math.PI, z, alphaDeg: 20 });
  // ponytail: the cord runs a few tenths outside a smooth roller, and here on it.
  // It slides until the belt is tight, so nothing depends on it.
  const ra = base.r - (smooth ? 0 : off);
  const rf = ra - (smooth ? 0 : deep);
  const edge = flangeOf(BELTS[belt], flange);
  return {
    ...base,
    pulley: true, belt, pitch: p, wide, smooth, flange: edge, reach: ra + edge.lip,
    da: 2 * ra, ra, df: 2 * rf, rf, db: 2 * rf, rb: rf,
    addendum: ra - base.r, dedendum: base.r - rf, wholeDepth: ra - rf, clearance: 0,
    circularPitch: p, basePitch: p, toothThickness: p - wide, spaceWidth: wide,
    zMin: 6, xMin: 0, undercut: false, pointed: false, tipBelowBase: false,
    mn: p / Math.PI, alphaN: 20, xn: 0, helix: 'spur', betaDeg: 0,
  };
}

/**
 * The outline of a pulley, tooth 0 centred on angle 0 like every other gear.
 *
 * Every point is further round than the one before it, never straight above it:
 * that is what lets js/solid.js push the lot out to a flange and still have a
 * closed skin.
 */
export function pulleyOutline({ z, ra, rf, wide, belt }, { rootSteps = 6 } = {}) {
  const { round } = BELTS[belt];
  const pitch = (2 * Math.PI) / z;
  const half = wide / 2 / ra;
  // Straight teeth lean 20° each side; round ones are cut by a round cutter.
  const flat = 1 - ((ra - rf) * Math.tan(Math.PI / 9)) / (wide / 2);
  const n = Math.max(6, rootSteps * 2);
  const groove = round
    ? Array.from({ length: n + 1 }, (_, i) => { const s = Math.PI * (i / n - 0.5); return [Math.sin(s), Math.cos(s)]; })
    : [[-1, 0], [-flat, 1], [0, 1], [flat, 1], [1, 0]];
  const points = [];
  for (let i = 0; i < z; i += 1) {
    const at = (angle, r) => points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
    at(i * pitch, ra);
    for (const [u, down] of groove) at((i + 0.5) * pitch + u * half, ra - (ra - rf) * down);
  }
  return points;
}

/**
 * A pulley from the side, as heights along it and how far out it is filled there.
 * Below the tips it only fills the grooves, so for a side view take the larger of
 * this and `ra`. The slope goes on to the bottom of the grooves: a ledge there
 * would need support after all.
 *
 * With more than one row of teeth, two rows share the flange between them.
 */
export function flangeSteps(geometry, width) {
  const { ra, rf, reach, flange } = geometry;
  if (!flange?.edge) return [];
  const { rim, foot, edge, shape } = flange;
  // A roller has no grooves, so there the slope is already at the bottom.
  const side = [[0, reach], [rim, reach], ...(shape === 'slope' ? [[foot, ra]] : []), ...(shape === 'slope' && rf === ra ? [] : [[edge, rf]])];
  const back = [...side].reverse();
  return rowsIn(geometry, width).flatMap(({ z0, z1 }, i, all) => [
    ...side.slice(i ? 1 : 0).map(([z, r]) => ({ z: z0 + z, r })),
    ...back.slice(0, i < all.length - 1 ? -1 : undefined).map(([z, r]) => ({ z: z1 - z, r })),
  ]);
}
