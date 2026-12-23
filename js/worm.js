/**
 * Worm gears: a screw that turns a wheel, with their shafts square to each other and
 * passing at a distance. Pure.
 *
 * A worm is a gear with one tooth, or a few, slanted so far that each goes round it like
 * the thread of a screw. And its wheel is a gear with slanted teeth. So the shape of a tooth, the
 * solid and the way the teeth meet are those of js/involute.js and js/solid.js. This
 * file is about what a worm has and an ordinary gear has not: how thick it is, how steep its
 * thread goes, and how much of the work is lost to rubbing.
 *
 * Along its length a worm is a rack, and its module is that of the wheel seen from the side.
 * Everything called `m` here is that one.
 *
 * ponytail: the wheel is straight across. A bought one is often hollowed out to go round the
 * worm, and then touches along a line instead of in a point. That needs a solid cut by the worm.
 */

const DEG = Math.PI / 180;

/** The most threads to choose from. */
export const MOST_THREADS = 4;
/** How thick a worm is if nobody says: this many modules, a common choice. */
const THICK = 10;
/** Thinner bends, and thicker rubs more than it is worth. In modules. */
export const THICKNESS = [6, 30];

/**
 * @param {{m:number, threads:number, d?:number, mates?:number[], length?:number}} spec
 *        `mates` are the numbers of teeth of the wheels it turns, and `d` the pitch diameter
 */
export function wormOf({ m, threads, d = null, mates = [], length = null }) {
  const thick = Math.min(THICKNESS[1] * m, Math.max(THICKNESS[0] * m, d || THICK * m));
  const gamma = Math.atan((threads * m) / thick);
  return {
    m, threads, d: thick, gamma, gammaDeg: gamma / DEG, lead: Math.PI * m * threads,
    // The rule of thumb for a length that has every tooth in it that could touch, up to the next half millimetre.
    length: length || Math.ceil(4 * m * Math.sqrt(Math.max(...mates, 20) + 1)) / 2,
    // Further out than this the worm curves away from the wheel and nothing touches.
    wheel: Math.max(0.5, Math.floor(4 * m * (0.5 + Math.sqrt(thick / m + 1))) / 2),
    // And this much of it counts as carrying the load.
    carries: (2 / 3) * thick,
  };
}

/** The worm as a gear seen from the end of its shaft, for `gearGeometry`. `alphaN` is square across the thread. */
export function wormTooth({ m, threads, d, gamma }, alphaN, play = 0) {
  const steep = Math.tan(gamma);
  return {
    z: threads, m: d / threads, mn: m * Math.cos(gamma), alphaN, alphaDeg: Math.atan(Math.tan(alphaN * DEG) / Math.sin(gamma)) / DEG,
    x: 0, xn: 0, helix: 'helical', betaDeg: 90 - gamma / DEG, internal: false, haCoef: steep, hfCoef: 1.25 * steep, play: play / steep,
  };
}

/** And the wheel: a gear with teeth as slanted as the thread is steep. */
export const wheelTooth = ({ m, gamma }, z, alphaN, play = 0) => ({
  z, m, mn: m * Math.cos(gamma), alphaN, alphaDeg: Math.atan(Math.tan(alphaN * DEG) / Math.cos(gamma)) / DEG,
  x: 0, xn: 0, helix: 'helical', betaDeg: gamma / DEG, internal: false, haCoef: 1, hfCoef: 1.25, play,
});

/* ------------------------------------------------------------ rubbing -- */

/**
 * How much two materials rub when they start to move, with a little oil. Of a pair the
 * smoother one decides. Bronze 0.15 and iron on iron 0.3 are KHK's figures (khkgears.net/new/worm_gear.html).
 * The plastics are an estimate, and stay the same at any speed because no film of oil carries them.
 */
const RUBS = { steel: 0.3, hardened: 0.3, iron: 0.2, bronze: 0.15, aluminium: 0.2, pom: 0.2, nylon: 0.2, pla: 0.3 };
const PLASTIC = ['pom', 'nylon', 'pla'];

/** The friction of a worm and its wheel. `slide` is how fast the thread slides along the teeth, in m/s. */
export function wormFriction(materials, slide = 0, { dry = false, own = null } = {}) {
  if (own) return { mu: own, rest: own };
  const rest = Math.min(...materials.map((id) => RUBS[id] ?? 0.3));
  if (dry || !(slide > 0) || materials.some((id) => PLASTIC.includes(id))) return { mu: rest, rest };
  // The curve of AGMA 6034 for a hard worm on bronze: the faster, the more oil is dragged in between. It takes feet per minute.
  const v = slide * 196.85;
  const curve = v <= 10 ? 0.124 * Math.exp(-0.074 * v ** 0.645) : 0.103 * Math.exp(-0.11 * v ** 0.45) + 0.012;
  return { mu: (rest / RUBS.bronze) * curve, rest };
}

/**
 * What becomes of the work.
 *
 * Pushing something up a slope: the steeper the thread, the less of the way is rubbing. `eta` is the
 * part that gets through when the worm turns the wheel, and `back` when the wheel is made to turn the
 * worm. If that is nothing, it does not turn at all, and the wheel stays where it is by itself.
 * @returns {{eta:number, back:number, holds:'yes'|'maybe'|'no'}}
 */
export function wormWork({ gamma }, alphaN, { mu, rest }) {
  const angle = (f) => Math.atan(f / Math.cos(alphaN * DEG));
  const rho = angle(mu);
  return {
    mu, rest, eta: Math.tan(gamma) / Math.tan(gamma + rho), back: Math.max(0, Math.tan(gamma - rho) / Math.tan(gamma)),
    // Shaking, warm oil and a worn-in thread can halve the friction, so only what still holds then is sure.
    holds: gamma < angle(rest) / 2 ? 'yes' : gamma < angle(rest) ? 'maybe' : 'no',
  };
}

/** The pushes at the teeth, N, for a torque on the wheel in Nm. What drives the one round pushes the other along. `backwards` is when the wheel turns the worm. */
export function wormForces({ m, gamma }, z, alphaN, mu, torque, backwards = false) {
  const alpha = alphaN * DEG;
  const [s, c] = [Math.sin(gamma), Math.cos(gamma)];
  const sign = backwards ? -1 : 1;
  const round = (2000 * Math.abs(torque)) / (m * z);
  const normal = round / (Math.cos(alpha) * c - sign * mu * s);
  const across = normal * (Math.cos(alpha) * s + sign * mu * c);
  const radial = normal * Math.sin(alpha);
  // Pushed hard enough, a thread too flat to be turned holds the wheel by itself, and needs no push on the worm for it.
  return { wheel: { tangential: round, radial, axial: Math.max(0, across) }, worm: { tangential: Math.max(0, across), radial, axial: round } };
}

/* ------------------------------------------------------ from the side -- */

/** How much air there is round a box that nothing blows at gets rid of, in W for every m² and °C. The usual figures are 13 to 18. */
const COOLS = 15;
/** How much warmer than the room a box gets that turns `lost` W into heat, in °C. `size` is its outside in mm. */
export function warmerBy(lost, { length, width, height }) {
  const area = (2 * (length * width + width * height + height * length)) / 1e6;
  return lost / (COOLS * area);
}

/**
 * A worm as you see it from the side: its edge, and the crests of its thread going over
 * the half that faces you. `z` is along the shaft from its low end, and `u` across it.
 * @param {object} geometry of the worm, from js/train.js
 * @param {number} turn how far it has turned, away from `u` pointing at tooth 0
 * @returns {{edge:{u:number, z:number}[], crests:{u:number, z:number}[][]}}
 */
export function wormSide(geometry, width, hand = 1, turn = 0) {
  const { ra, rf, rb, z: threads, worm, alphaRad, halfAngleAtPitch } = geometry;
  const per = (hand * worm.lead) / (2 * Math.PI);             // along the shaft for every radian round it
  const inv = (rho) => { const a = Math.acos(Math.min(1, rb / Math.max(rb, rho))); return Math.tan(a) - a; };
  const half = (rho) => halfAngleAtPitch + Math.tan(alphaRad) - alphaRad - inv(rho);
  const pitch = (2 * Math.PI) / threads;
  const middle = width / 2;
  // Where the middle of each thread is when you look at it `t` round from `u`.
  const at = (k, t) => middle + (t - turn + k * pitch) * per;
  const most = Math.ceil(width / (Math.abs(per) * pitch)) + 1;
  const start = Math.round(turn / pitch);
  const all = Array.from({ length: 2 * most + 1 }, (_, i) => start + i - most);
  const profile = (t) => {
    const points = all.flatMap((k) => [[rf, -half(rf)], [ra, -half(ra)], [ra, half(ra)], [rf, half(rf)]].map(([r, a]) => ({ r, z: at(k, t) + a * Math.abs(per) })))
      .sort((a, b) => a.z - b.z);
    const cut = (z) => { const i = points.findIndex((p) => p.z > z); const [a, b] = [points[i - 1], points[i]]; return { r: a.r + ((b.r - a.r) * (z - a.z)) / (b.z - a.z || 1), z }; };
    return [cut(0), ...points.filter((p) => p.z > 0 && p.z < width), cut(width)];
  };
  const edge = [...profile(0).map(({ r, z }) => ({ u: r, z })), ...profile(Math.PI).reverse().map(({ r, z }) => ({ u: -r, z }))];
  const crests = all.flatMap((k) => [-1, 1].map((side) => {
    const line = [];
    for (let i = 0; i <= 12; i += 1) {
      const t = (i / 12) * Math.PI;
      const z = at(k, t) + side * half(ra) * Math.abs(per);
      if (z >= 0 && z <= width) line.push({ u: ra * Math.cos(t), z });
    }
    return line;
  })).filter((line) => line.length > 1);
  return { edge, crests };
}
