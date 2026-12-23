/**
 * What it takes to keep a gearbox running: oil, bearings, teeth and chains. Pure.
 *
 * Only the bearings have a lifetime anybody can work out. Oil goes by rules of
 * thumb, which is why every one of them can be changed, and teeth get words
 * instead of a date, because a tooth either lasts for good or it does not.
 */

import { nodeById, geometryOf, planetarySpec, widthOf, faceOf, isWheel, materialIdOf } from './train.js';
import { partById, torquesOf } from './stages.js';
import { shaftLoads, shaftDuty, bushProblems } from './loads.js';
import { materialOf } from './strength.js';
import { pitchLineVelocity, DEG } from './gearmath.js';
import { SHOCK, OILS, OIL_TEMP, migrateService } from './service.js';

export * from './service.js';

export const hoursPerYear = (service) => service.hoursPerDay * service.daysPerWeek * 52;

/** Running hours between oil changes: by the oil, by the heat, and by the calendar. */
export function oilInterval(service) {
  const oil = OILS[service.oil];
  const byUse = service.change * oil.factor * 0.5 ** (Math.max(0, service.temp - OIL_TEMP) / 10);
  const byAge = oil.years * hoursPerYear(service);
  return { hours: Math.min(byUse, byAge), byAge: byAge < byUse };
}

/** Thick oil for slow teeth, thin oil for fast ones. ISO VG by pitch-line speed, m/s. */
export const viscosityFor = (v) => (v < 1 ? 680 : v < 2.5 ? 460 : v < 5 ? 320 : v < 10 ? 220 : v < 15 ? 150 : 100);

/** How deep the oil has to stand, and how much that is: the lowest teeth have to go through it. */
export function oilFill(box) {
  const gears = box.gears.filter((g) => g.geometry && !g.geometry.sprocket && !g.geometry.pulley);
  const inner = box.side?.inner?.[0];
  if (box.open || !inner || !gears.length) return null;
  const low = gears.reduce((a, b) => (b.y0 < a.y0 ? b : a));
  const level = low.y0 + 3 * low.geometry.m;
  const floor = Math.min(...inner.map((p) => p.y));
  // The part of the box below that line, seen from the side.
  const wet = [];
  inner.forEach((p, i) => {
    const q = inner[(i + 1) % inner.length];
    if (p.y <= level) wet.push(p);
    if ((p.y <= level) !== (q.y <= level)) wet.push({ x: p.x + ((level - p.y) / (q.y - p.y)) * (q.x - p.x), y: level });
  });
  const area = Math.abs(wet.reduce((sum, p, i) => { const q = wet[(i + 1) % wet.length]; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;
  const across = box.outer.z1 - box.outer.z0 - 2 * box.wall;
  // ponytail: what the gears themselves push aside is left in, so this is a little generous.
  return { depth: level - floor, litres: (area * across) / 1e6 };
}

/**
 * The squeeze where two teeth touch, MPa: Hertz's formula for two rollers.
 * Tiny pits start when it is too high, long before a tooth breaks. No credit is
 * taken for a second pair of teeth sharing the load, so it errs towards caution.
 */
export function contactStress({ force, width, d1, u, internal = false, alphaDeg = 20, materials }) {
  const [a, b] = materials.map(materialOf);
  const ZE = Math.sqrt(1 / (Math.PI * ((1 - a.nu ** 2) / a.E + (1 - b.nu ** 2) / b.E)));
  const alpha = alphaDeg * DEG;
  const ZH = Math.sqrt(2 / (Math.cos(alpha) * Math.sin(alpha)));
  return ZE * ZH * Math.sqrt((force / (width * d1)) * ((u + (internal ? -1 : 1)) / u));
}

/** Every pair of gears: will the teeth last? */
export function toothWear(model, result, factor = 1) {
  const torque = (id) => Math.abs(result?.bodies.find((b) => b.id === id)?.torque ?? NaN);
  const out = [];
  for (const node of model.nodes) {
    const parent = node.parent && nodeById(model, node.parent);
    if (!parent || parent.kind !== 'gear' || !['mesh', 'internal', 'bevel', 'worm'].includes(node.link)) continue;
    if (node.link === 'worm') {
      if (Number.isFinite(torque(node.id))) out.push({ small: parent, big: node, stress: null, limit: null, use: null, verdict: 'rubs', speed: result.worms[node.id].slide });
      continue;
    }
    const [small, big] = node.z < parent.z ? [node, parent] : [parent, node];
    const T = torque(small.id) * factor;
    if (!Number.isFinite(T)) continue;
    const g = geometryOf(model, small);
    const materials = [small, big].map((n) => materialIdOf(model, n));
    const limit = Math.min(...materials.map((id) => materialOf(id).contact ?? 0));
    // Of a bevel gear the middle of the teeth, as if on the bigger gear that they are the teeth of.
    const at = g.cone ? { d: 2 * g.cone.mean.r, d1: (2 * g.cone.mean.r) / Math.cos(g.cone.delta), u: (big.z / small.z) ** 2 } : { d: g.d, d1: g.d, u: big.z / small.z };
    const stress = contactStress({
      force: (2000 * T) / at.d, width: Math.min(faceOf(model, small), faceOf(model, big)),
      d1: at.d1, u: at.u, internal: node.link === 'internal', alphaDeg: g.alphaDeg, materials,
    });
    const use = limit ? stress / limit : null;
    out.push({
      small, big, stress, limit: limit || null, use,
      verdict: use === null ? 'wears' : use > 1 ? 'pits' : use > 0.8 ? 'watch' : 'lasts',
      speed: pitchLineVelocity(at.d, result.speeds[small.id] ?? 0),
    });
  }
  // In a planetary set the sun works hardest: small, and pushed by every planet at once.
  for (const set of model.nodes.filter((n) => n.kind === 'planetary')) {
    const T = torquesOf(model, set, result);
    if (!T) continue;
    const { planets, zSun, zPlanet, zRing } = planetarySpec(model, set);
    const [sun, planet, ring] = ['sun', 'planet', 'ring'].map((member) => partById(model, `${set.id}.${member}`));
    const force = (2000 * Math.abs(T.sun) * factor) / geometryOf(model, sun).d / Math.max(1, planets);
    const turning = (result.speeds[sun.id] ?? 0) - (result.speeds[`${set.id}.carrier`] ?? 0);
    const { contact } = materialOf(materialIdOf(model, set));
    for (const [small, big, u, internal] of [[...(zSun <= zPlanet ? [sun, planet] : [planet, sun]), Math.max(zSun, zPlanet) / Math.min(zSun, zPlanet), false], [planet, ring, zRing / zPlanet, true]]) {
      const material = materialIdOf(model, set);
      const stress = contactStress({ force, width: widthOf(model, set), d1: geometryOf(model, small).d, u, internal, alphaDeg: sun.alphaDeg, materials: [material, material] });
      const use = contact ? stress / contact : null;
      out.push({ small, big, stress, limit: contact || null, use, verdict: use === null ? 'wears' : use > 1 ? 'pits' : use > 0.8 ? 'watch' : 'lasts', speed: pitchLineVelocity(geometryOf(model, sun).d, turning) });
    }
  }
  return out;
}

const VERDICT = {
  lasts: 'The teeth are squeezed gently enough to outlast the rest. Look at them when you change the oil.',
  watch: 'Close to what the teeth can take. Look for small pits in the middle of each tooth every time the lid is off.',
  pits: 'The teeth are squeezed too hard and will pit: small craters in the middle of each tooth, then noise. Make the gears wider, bigger or harder.',
  rubs: 'The thread slides along the teeth of the wheel, and they get thinner and thinner, like a brake block. Hold the worm and feel how far the wheel moves back and forth. When that has doubled, or a tooth looks sharp, replace the wheel.',
  wears: 'This material wears away instead of pitting. When the teeth look sharp or thin, replace the pair together.',
};

/** Ten links of a worn chain, against ten new ones. */
export const chainLimit = (chain) => (chain.node.chain === 'bike' ? 0.0075 : 0.015);

/**
 * The plan. `rows` are the jobs, soonest first, each with `hours` of running
 * between two times (null is "by the calendar", said in `when`).
 */
export function upkeepOf(model, box, result, chains = []) {
  const service = migrateService(model.service);
  const { factor } = SHOCK[service.shock];
  const year = hoursPerYear(service);
  const wear = toothWear(model, result, factor);
  const loads = shaftLoads(model, box, result);
  // Life goes with the cube of the load, so knocks cost bearings dearly.
  const duties = box.shafts.filter((s) => s.bearing).map((shaft) => ({ shaft, duty: shaftDuty(shaft, loads[shaft.id]) }));
  const bearings = duties.filter(({ shaft }) => !shaft.bearing.kind).map(({ shaft, duty }) => ({ shaft, hours: duty.hours / factor ** 3 }));

  const toothed = model.nodes.some((n) => !n.chain && n.link !== 'belt' && (['mesh', 'internal', 'bevel', 'worm'].includes(n.link) || n.kind === 'planetary'));
  const slow = wear.length ? Math.min(...wear.map((w) => w.speed)) : null;
  const bath = toothed && !box.open && ['mineral', 'synthetic'].includes(service.oil);
  const interval = toothed && service.oil !== 'dry' ? oilInterval(service) : null;
  const oil = interval && {
    ...interval, bath, viscosity: slow === null || service.oil === 'grease' ? null : viscosityFor(slow), speed: slow, fill: bath ? oilFill(box) : null,
  };

  const rows = [];
  const job = (what, hours, why, when = null) => rows.push({ what, hours, years: hours === null ? null : hours / year, when, why });
  for (const chain of chains) {
    const [a, b] = [chain.front.name, chain.rear.name];
    const p = chain.size.p * 10;
    job(`Oil the chain, ${a} to ${b}`, 8, 'It carries its own oil in the pins, and there is not much of it. Wipe the outside dry afterwards.');
    job(`Measure ten links of the chain`, null, `New they are ${p.toFixed(1)} mm. Replace the chain at ${(p * (1 + chainLimit(chain))).toFixed(1)} mm: a worn chain climbs the teeth and ruins the sprockets.`, 'Every month');
  }
  job('Look, listen and feel', null, `Leaks, a new noise, or a box too hot to keep your hand on${box.open ? '' : ' (about 60 °C)'} all mean: stop and open it.`, 'Every month');
  if (oil?.bath && service.firstChange > 0) job('First oil change', service.firstChange, 'New teeth rub each other smooth in the first weeks. That metal is now in the oil.', 'Once');
  if (oil) job(service.oil === 'grease' ? 'Wipe out the old grease and put in new' : 'Change the oil', oil.hours, oil.byAge ? 'Oil gets old standing still too, so the calendar wins here.' : service.temp > OIL_TEMP ? `At ${service.temp} °C it goes off quicker: every 10 °C above ${OIL_TEMP} halves its life.` : 'Used oil is thin and full of fine metal.');
  if (model.nodes.some((n) => n.link === 'belt')) job('Check the belt', null, 'Replace it when a tooth is cracked or the edge is frayed. Press on it: it should give a little, and no more.', 'Every year');
  if (!box.open || toothed) job('Open it up and look at the teeth', null, 'Check the keys for play and the grub screws in the collars too.', 'Every year');
  for (const { shaft } of duties) {
    if (shaft.bearing.kind === 'bush') job(`Feel the bushes on ${shaft.name}`, null, 'Rock the shaft from side to side. A bush does not fail all at once, it wears oval. Replace it when you can feel the shaft move.', 'Every year');
    if (shaft.loose.length) job(`Oil the bush${shaft.loose.length > 1 ? 'es' : ''} in ${shaft.loose.map((id) => nodeById(model, id).name || id).join(' and ')}`, null, 'A gear that turns freely on its shaft rubs on its bush. A drop on the shaft beside it is enough.', 'Every month');
    if (shaft.slot) job(`Take up the slack with ${shaft.name}`, null, 'Loosen both nuts, slide it until the chain or belt gives a little and no more, and do them up again. When it is at the end of its slot, the chain or belt is worn out.', 'Every month');
  }
  for (const { shaft, hours } of bearings) {
    if (hours === Infinity) continue;
    job(`Replace the bearings on ${shaft.name}`, hours, hours / year > 20 ? 'They will probably outlast the machine. Dirt gets to them long before this does.' : 'One in ten will not make it this far, so do not wait for the noise.');
  }
  const soon = (r) => (r.when === 'Once' ? r.hours : r.when === 'Every month' ? year / 12 : r.when === 'Every year' ? year : r.hours);
  rows.sort((a, b) => soon(a) - soon(b));

  const problems = [];
  for (const w of wear) if (w.verdict === 'pits') problems.push({ level: 'warn', text: `${w.small.name} and ${w.big.name}: ${VERDICT.pits}` });
  if (toothed && service.oil === 'dry' && model.nodes.some((n) => n.kind === 'planetary' || (!isWheel(n) && materialOf(materialIdOf(model, n)).contact))) {
    problems.push({ level: 'warn', text: 'Metal gears need oil or grease. Dry, they wear out in days.' });
  }
  for (const { shaft, hours } of bearings) {
    if (hours / year < 1) problems.push({ level: 'warn', text: `The bearings on ${shaft.name} last less than a year at this load. Use heavier ones, or a thicker shaft.` });
  }
  for (const { shaft, duty } of duties) problems.push(...bushProblems(shaft, duty));
  return { service, year, oil, bearings, wear: wear.map((w) => ({ ...w, text: VERDICT[w.verdict] })), rows, problems };
}

/** "5000 h, about 2.4 years" in words people plan by. */
export function howOften({ hours, years, when }) {
  if (hours === null) return when;
  const round = (v) => Number(v.toPrecision(2));
  if (hours > 100000 || years > 50) return 'More than 50 years';
  const span = years >= 1 ? `${round(years)} years` : years * 12 >= 1 ? `${round(years * 12)} months` : years * 52 >= 1 ? `${round(years * 52)} weeks` : `${Math.max(1, Math.round(years * 365))} days`;
  const text = `${String(round(hours)).replace(/\B(?=(\d{3})+$)/g, ' ')} h, about ${span.replace(/^1 (\w+)s$/, '1 $1')}`;
  return when === 'Once' ? `Once, after ${text}` : `Every ${text}`;
}
