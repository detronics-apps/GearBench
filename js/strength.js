/**
 * How much a tooth can push, and what that does to the shafts. Pure.
 *
 * A tooth is a short cantilever: the load lands near the tip and the root has
 * to hold it. That is the Lewis equation, and it is the one strength formula
 * that can be explained in a sentence:
 *
 *   F = σ · b · m · Y          (times a small allowance for running speed)
 *
 * **Indicative, on purpose.** It covers bending only. A hardened steel gear run
 * for years usually fails by surface pitting first, and a real design uses
 * ISO 6336 with factors for shock, alignment and life. The allowable stresses
 * below already carry a margin, so the answer errs towards caution.
 *
 * Units: mm, N, N·m, MPa, rpm.
 */

import { bevelForces } from './bevel.js';
import { gearGeometry, involute, tangentialForce, pitchLineVelocity, DEG } from './gearmath.js';

/**
 * Working (not breaking) stresses, MPa. Indicative. `sigma` is a tooth bending,
 * `crush` the side of a keyway being pushed on, `contact` what the face of a tooth
 * takes before it pits. `E` and `nu` are how it gives, `density` is g/cm³. No `contact`:
 * it wears instead.
 */
export const MATERIALS = {
  steel: { id: 'steel', label: 'Steel (C45)', sigma: 140, crush: 100, E: 206000, nu: 0.3, contact: 590, density: 7.85, note: 'The ordinary choice for a machined gear.' },
  hardened: { id: 'hardened', label: 'Hardened steel', sigma: 300, crush: 100, E: 206000, nu: 0.3, contact: 1500, density: 7.85, note: 'Case-hardened. What car gearboxes use.' },
  iron: { id: 'iron', label: 'Cast iron', sigma: 50, crush: 50, E: 118000, nu: 0.3, contact: 350, density: 7.2, note: 'Quiet and cheap, but it hates shock.' },
  bronze: { id: 'bronze', label: 'Bronze', sigma: 60, crush: 40, E: 105000, nu: 0.34, contact: 300, density: 8.8, note: 'Runs well against steel.' },
  aluminium: { id: 'aluminium', label: 'Aluminium (6082)', sigma: 60, crush: 40, E: 70000, nu: 0.33, density: 2.7, note: 'Light. The teeth wear quickly.' },
  pom: { id: 'pom', label: 'Acetal (POM)', sigma: 25, crush: 15, E: 2800, nu: 0.35, density: 1.41, note: 'Runs dry and quiet, at light loads.' },
  nylon: { id: 'nylon', label: 'Nylon', sigma: 20, crush: 10, E: 2000, nu: 0.4, density: 1.14, note: 'Tough and forgiving. Swells when damp.' },
  pla: { id: 'pla', label: '3D-printed PLA', sigma: 12, crush: 8, E: 3500, nu: 0.36, density: 1.24, note: 'Layer direction matters more than this number does.' },
};
export const materialOf = (id) => MATERIALS[id] || MATERIALS.steel;

/** Published Lewis form factors: 20° full depth, load at the tip. */
const LEWIS = [
  [12, 0.245], [13, 0.261], [14, 0.277], [15, 0.290], [16, 0.296], [17, 0.303], [18, 0.309],
  [19, 0.314], [20, 0.322], [22, 0.331], [24, 0.337], [26, 0.346], [28, 0.353], [30, 0.359],
  [34, 0.371], [38, 0.384], [43, 0.397], [50, 0.409], [60, 0.422], [75, 0.435], [100, 0.447],
  [150, 0.460], [300, 0.472], [Infinity, 0.485],
];

/** The table, read between its rows in 1/z, which is how tooth shape varies. */
function tableY(z) {
  if (z <= LEWIS[0][0]) return LEWIS[0][1];
  const i = LEWIS.findIndex(([teeth]) => teeth >= z);
  const [z0, y0] = LEWIS[i - 1];
  const [z1, y1] = LEWIS[i];
  const t = (1 / z0 - 1 / z) / (1 / z0 - 1 / z1);
  return y0 + t * (y1 - y0);
}

/**
 * The same factor worked out from the tooth itself: the weakest section under a
 * load at the tip. On its own it reads up to a fifth low on small pinions, so
 * it is only ever used as a *ratio* — how much a profile shift or a different
 * pressure angle changes the tooth against the standard one in the table.
 */
function shapeY(z, alphaDeg, x) {
  const g = gearGeometry({ m: 1, z, alphaDeg, x });
  const inv = involute(g.alphaRad);
  const half = (rho) => g.halfAngleAtPitch + inv
    - involute(Math.acos(Math.min(1, g.rb / Math.max(rho, g.rb))));
  const loadAngle = Math.tan(Math.acos(Math.min(1, g.rb / g.ra))) - (g.halfAngleAtPitch + inv);
  const apex = g.rb / Math.cos(loadAngle);
  const fillet = 0.38;
  let weakest = Infinity;
  for (let i = 0; i <= 80; i += 1) {
    const rho = g.rf + ((g.r - g.rf) * i) / 80;
    const above = rho - g.rf;
    let width = 2 * rho * Math.sin(half(rho));
    if (above < fillet) width += 2 * (fillet - Math.sqrt(fillet ** 2 - (fillet - above) ** 2));
    const arm = apex - rho * Math.cos(half(rho));
    if (arm > 0) weakest = Math.min(weakest, (width * width) / (6 * arm));
  }
  return weakest;
}

/** Lewis form factor Y. `z` may be fractional: a helical gear uses z / cos³β. */
export function lewisY(z, { alphaDeg = 20, x = 0 } = {}) {
  const base = tableY(z);
  if (z >= 12 && Math.abs(alphaDeg - 20) < 1e-6 && !x) return base;
  const ratio = shapeY(z, alphaDeg, x) / shapeY(Math.max(12, z), 20, 0);
  return Number.isFinite(ratio) && ratio > 0 ? base * ratio : base;
}

/** Barth's allowance for tooth errors slapping harder at speed (cut gears). */
export const speedFactor = (v) => 6.1 / (6.1 + Math.abs(v));

/**
 * What one gear's teeth can push, and the torque that comes to.
 *
 * @param {object} spec  a `gearSpec`: `mn`, `alphaN`, `xn` and `betaDeg` are the
 *                       tooth as the cutter sees it; `m` is what sets the diameter
 * @param {{width:number, material:string, rpm?:number}} made
 */
export function toothCapacity(spec, { width, material, rpm = 0, share = 1 }) {
  if (spec.worm) {
    // The thread is a rack that is pushed along. `share` is how much more, or less, than that the torque has to be because of the rubbing.
    const { sigma } = materialOf(material);
    const Y = lewisY(Infinity, { alphaDeg: spec.alphaN });
    const v = pitchLineVelocity(spec.worm.m * spec.z, Number.isFinite(rpm) ? rpm : 0);
    const force = sigma * Math.max(0, width) * spec.mn * Y * speedFactor(v);
    return { force, torque: (force * spec.worm.lead * share) / (2000 * Math.PI), sigma, Y, v, speed: speedFactor(v), d: spec.worm.d, mn: spec.mn };
  }
  const beta = (spec.betaDeg || 0) * DEG;
  // The teeth of a bevel gear get thinner towards the crossing, so it goes by the middle of them.
  const { cone } = spec;
  const mn = cone ? (2 * cone.mean.r) / spec.z : spec.mn ?? spec.m;
  const d = cone ? 2 * cone.mean.r : spec.m * spec.z;
  const { sigma } = materialOf(material);
  // The thinnest tooth of one that is not round is at its sharpest corner, and that is like one on a much smaller gear.
  const Y = lewisY(cone ? cone.like.z : spec.shape ? (2 * spec.shape.sharpest) / spec.m : spec.z / Math.cos(beta) ** 3, { alphaDeg: spec.alphaN ?? spec.alphaDeg, x: spec.xn ?? spec.x ?? 0 });
  const v = pitchLineVelocity(d, Number.isFinite(rpm) ? rpm : 0);
  const force = sigma * Math.max(0, width) * mn * Y * speedFactor(v);
  return { force, torque: (force * d) / 2000 / (spec.shape?.peak ?? 1), sigma, Y, v, speed: speedFactor(v), d, mn };
}

/**
 * The three directions a tooth pushes in.
 *
 * `axial` is what a helix costs: the teeth try to screw the shafts apart along
 * their length. A herringbone has two halves pushing opposite ways, so it
 * cancels inside the gear and the bearings never see it.
 */
export function meshForces(spec, torqueNm) {
  if (spec.cone) return bevelForces(spec, torqueNm);
  const tangential = Math.abs(tangentialForce(torqueNm, spec.m * spec.z)) * (spec.shape?.peak ?? 1);
  return {
    tangential,
    radial: tangential * Math.tan(spec.alphaDeg * DEG),
    axial: spec.helix === 'helical' ? tangential * Math.tan((spec.betaDeg || 0) * DEG) : 0,
  };
}

/**
 * What the bench assumes, for a reader who knows better. Kept with the design,
 * because two people looking at one gearbox should read the same warnings.
 *
 *   margin  divides what a tooth may carry; 1 leaves it at the material figure
 *   idler   how much of that is left for a gear bent both ways
 *   twist   MPa a shaft is sized for from its torque alone
 *   bend    MPa a shaft may reach with bending and twisting together
 *   friction  between a worm and its wheel; 0 goes by the materials and the speed
 */
export const FACTORS = Object.freeze({ margin: 1, idler: 0.7, twist: 30, bend: 60, friction: 0 });
export const FACTOR_RANGE = { margin: [0.5, 10], idler: [0.1, 1], twist: [1, 500], bend: [1, 1000], friction: [0.01, 1] };
export const factorsOf = (model) => model?.factors || FACTORS;
export const migrateFactors = (raw) => Object.fromEntries(Object.entries(FACTORS).map(([key, base]) => {
  const value = Number(raw?.[key]);
  const [low, high] = FACTOR_RANGE[key];
  return [key, value > 0 && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : base];
}));

/**
 * The thinnest steel shaft worth using for a torque, mm: T = π·τ·d³/16 at a
 * modest 30 MPa, which leaves room for the keyway and for bending.
 */
export const shaftForTorque = (torqueNm, tau = FACTORS.twist) =>
  Math.cbrt((16 * Math.abs(torqueNm) * 1000) / (Math.PI * tau));
