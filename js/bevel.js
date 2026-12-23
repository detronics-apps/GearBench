/**
 * Gears whose shafts stand square to each other and meet: bevel gears. Pure.
 *
 * Two ordinary gears roll on each other like two round tins. These roll like two
 * cones that touch along a line, with their points in one place. That place, where
 * the two shafts would cross, is called the crossing here, and everything along a
 * shaft is measured from it: `a` is how far something is from the crossing.
 *
 * Every tooth points at the crossing, so it gets smaller on the way there. The
 * sizes people talk about, the module and the diameter, are those of the wide end.
 *
 * The shape of a tooth is that of an ordinary one on a bigger gear, with z / cos δ
 * teeth, laid round the cone behind the wide end. That is how it has been drawn for
 * two hundred years (Tredgold). It is a few hundredths of a millimetre off the true
 * curve, which lies on a ball.
 *
 * ponytail: straight teeth, and shafts at a right angle. Other angles need
 * tan δ₁ = sin Σ / (z₂/z₁ + cos Σ) and a box with a wall at that angle.
 */

import { gearGeometry } from './gearmath.js';
import { gearOutline } from './involute.js';

/** A tooth much longer than this part of the cone gets so thin at the narrow end that it carries nothing there. */
export const MOST_FACE = 1 / 3;
/** Past this there is hardly a tooth left at the narrow end. */
const LONGEST_FACE = 1 / 2;
/** How much there is under the teeth at the wide end, in modules. */
const BACK = 2;

/**
 * @param {{z:number, mate:number, m:number, alphaDeg?:number, play?:number, width:number, own?:boolean}} spec
 *        `mate` is the number of teeth on the other gear. `own` says somebody chose this width, so it may be more than is wise.
 */
export function coneOf({ z, mate, m, alphaDeg = 20, play = 0, width, own = false }) {
  const delta = Math.atan2(z, mate);
  const [c, s] = [Math.cos(delta), Math.sin(delta)];
  const r = (m * z) / 2;
  const R = r / s;
  const face = Math.min(width, R * (own ? LONGEST_FACE : MOST_FACE));
  const k = (R - face) / R;
  const like = gearGeometry({ m, z: z / c, alphaDeg, play });
  // How far from the crossing something at `rho` from the middle of that bigger gear is, at the wide end.
  const a = (rho) => R / c - rho * s;
  const under = Math.max(like.rf - BACK * m, like.rf * 0.6);
  return {
    z, mate, m, delta, deltaDeg: (delta * 180) / Math.PI, R, face, k, like, a,
    // Along the shaft, from the crossing: the tips at the narrow end, the front face, the pitch circle at the wide end, and the back.
    near: k * a(like.ra), front: k * a(like.rf), pitch: R * c, back: a(under), length: a(under) - k * a(like.ra),
    // Across the shaft: tips and roots at the wide end, the edge of the back, and as thin as the body gets.
    tip: like.ra * c, tipAt: a(like.ra), foot: like.rf * c, heel: under * c, core: Math.min(under * c, k * like.rf * c),
    // Where the push comes: the middle of the tooth.
    mean: { r: r * (1 - face / (2 * R)), a: R * c * (1 - face / (2 * R)) },
  };
}

/** The teeth at the wide end: x and y across the shaft and `a` from the crossing. At the narrow end all three are `k` times that. */
export function bevelOutline({ cone, z }, options = {}) {
  const { like, a, delta } = cone;
  const c = Math.cos(delta);
  const one = gearOutline(like, { ...options, tooth: true });
  return Array.from({ length: z }, (_, i) => one.map((p) => {
    const rho = Math.hypot(p.x, p.y);
    const phi = Math.atan2(p.y, p.x) / c + (i * 2 * Math.PI) / z;
    return { x: rho * c * Math.cos(phi), y: rho * c * Math.sin(phi), a: a(rho) };
  })).flat();
}

/** The gear from the side, as half of it is turned on a lathe: corners as distance from the crossing and radius, from the front face round the teeth to the back. */
export const bevelBlank = ({ k, like, a, delta, front, back, heel }) => {
  const c = Math.cos(delta);
  return [
    { a: front, r: k * like.rf * c }, { a: k * a(like.ra), r: k * like.ra * c },
    { a: a(like.ra), r: like.ra * c }, { a: back, r: heel },
  ];
};

/** How much metal is in it without its hole, mm³. The teeth fill about as much above the pitch cone as the gaps leave out below it. */
export function bevelVolume({ z, m, k, pitch, front, back, heel }) {
  const r = (m * z) / 2;
  const cut = (r0, r1, long) => (Math.PI * long * (r0 * r0 + r0 * r1 + r1 * r1)) / 3;
  return cut(k * r, r, (1 - k) * pitch) + cut(r, heel, back - pitch) - Math.PI * (k * r) ** 2 * (front - k * pitch);
}

/**
 * The pushes on the middle of a tooth. They work on a smaller circle than the pitch circle, so
 * they are bigger than on an ordinary gear of this size. And even with straight teeth a bevel
 * gear is pushed along its shaft, always away from the crossing.
 */
export function bevelForces({ cone, alphaDeg }, torqueNm) {
  const tangential = Math.abs((1000 * torqueNm) / cone.mean.r);
  const apart = tangential * Math.tan((alphaDeg * Math.PI) / 180);
  return { tangential, radial: apart * Math.cos(cone.delta), axial: apart * Math.sin(cone.delta) };
}
