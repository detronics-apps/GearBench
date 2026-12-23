/**
 * What a planetary set is made of, and how one set follows another. Pure.
 *
 * In the train a set is one thing with four speeds. To build it, it is a sun, a ring, a
 * carrier and planets, and the first three each want a shaft of their own, because they
 * turn at different speeds. A part of a set is named after what turns: `p1.sun`. Asked
 * for by that name it looks like any other gear, so whatever works out shafts, keys and
 * loads does not have to know about sets.
 *
 * The planets sit between the sun and the carrier's plate, so the sun's shaft can only
 * leave on one side and the carrier's on the other. That is also what makes stages work:
 * the carrier of one comes out right where the sun of the next goes in.
 */

import {
  nodeById, childrenOf, planetarySpec, geometryOf, widthOf, materialIdOf, bodyOf, parentBodyOf, stepsFromInput, updateNode, outputOf, shaftIdOf,
} from './train.js';
import { torqueSplit, MEMBER_LABEL } from './planetary.js';
import { toothCapacity, meshForces, factorsOf } from './strength.js';
import { resolveBore } from './bore.js';
import { PIN_PLAY } from './holes.js';
import { screwOf, rimOf } from './mount.js';
import { motorOf } from './motor.js';
import { rimRadius } from './involute.js';
import { swungBy, wayOf } from './halves.js';

export const MEMBERS = ['sun', 'carrier', 'ring'];

/** Rod you can buy, mm. The planets turn on pieces of it. */
export const PIN_ROD = Object.freeze([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 25, 30, 40, 50]);

const isSet = (node) => node?.kind === 'planetary';
const heldIn = (model, set, member) => (model.grounds ?? []).includes(`${set.id}.${member}`);
const across = (side) => (side === 'top' ? 'bottom' : 'top');

/* ------------------------------------------------------- one part of it -- */

/** A gear of the train, or one part of a set as if it were a gear. Null if there is no such thing. */
export function partById(model, id) {
  const [setId, member] = String(id ?? '').split('.');
  const set = nodeById(model, setId);
  if (member === undefined || !isSet(set)) return member === undefined ? set : null;
  if (!MEMBERS.includes(member) && member !== 'planet') return null;
  const spec = planetarySpec(model, set);
  const z = { sun: spec.zSun, ring: spec.zRing, planet: spec.zPlanet, carrier: 0 }[member];
  return {
    id, of: setId, member, name: `${set.name || setId} ${member}`, kind: member === 'carrier' ? 'carrier' : 'gear', z,
    parent: null, link: member === 'ring' ? 'internal' : null, angle: 0, m: spec.m, alphaDeg: spec.alphaDeg,
    ...(set.width ? { width: set.width } : {}), ...(set.material ? { material: set.material } : {}),
    ...(set.fixes?.[member] ? { fix: set.fixes[member] } : {}),
    ...(member === 'ring' && ringMount(model, set) ? { rim: ringMount(model, set).rim } : {}),
  };
}

/* --------------------------------------------------- holes in the ring -- */

export const MOST_RING_HOLES = 12;

/** The motor that drives this row of stages, with `side` left out because that is for js/gearbox.js to say. Null without one. */
export function motorOn(model, set) {
  const driven = Object.keys(model.drives ?? {}).map((id) => shaftIdOf(model, id));
  for (const stage of stagesOf(model, set.id)) for (const member of MEMBERS) {
    const id = shaftIdOf(model, `${stage.id}.${member}`);
    const motor = driven.includes(id) && motorOf(model.shafts?.[id]?.motor);
    if (motor) return motor;
  }
  return null;
}

/**
 * The holes in a ring that is held, to screw it to the wall, or to have the screws of the
 * motor go through it as well. The rim gets as thick as they need. Stages with the same
 * ring are one tube, so one of them asking is enough.
 *
 * @returns {?object} the screw, `spots` seen from the middle, `rim`, whether they are the
 *   motor's, and `least`: with a pattern this ring is too big for, how far out it should be.
 */
export function ringMount(model, set) {
  if (!heldIn(model, set, 'ring')) return null;
  const { m, zRing } = planetarySpec(model, set);
  const asked = [set, ...stagesOf(model, set.id)].filter((s) => s.ringHoles).find((s) => { const other = planetarySpec(model, s); return other.m === m && other.zRing === zRing; })?.ringHoles;
  if (!asked) return null;
  const root = (m * zRing) / 2 + 1.25 * m;
  const plain = rimRadius({ rf: root, m });
  const motor = asked.motor ? motorOn(model, set) : null;
  const screw = motor?.screw ?? screwOf(asked.d);
  const side = screw.hole / 2 + rimOf(screw);
  if (motor) {
    const away = motor.spots.map((p) => Math.hypot(p.x, p.y));
    if (Math.min(...away) < root + side - 1e-6) return { ...screw, motor: true, spots: [], rim: plain, least: root + side, far: Math.min(...away), root };
    return { ...screw, motor: true, spots: motor.spots, rim: Math.max(plain, Math.max(...away) + side) };
  }
  // In the middle of the rim if that is thick enough already.
  const r = Math.max(root + side, (root + plain) / 2);
  const most = Math.floor(Math.PI / Math.asin(Math.min(1, side / r)) + 1e-9);
  const count = Math.max(2, Math.min(asked.count, most));
  return { ...screw, motor: false, spots: Array.from({ length: count }, (_, i) => { const a = Math.PI / 2 + (2 * Math.PI * i) / count; return { x: r * Math.cos(a), y: r * Math.sin(a) }; }), rim: Math.max(plain, r + side) };
}
/** Ask for holes in the ring of a set, or for none. The rings behind it that are the same are one tube with it, so they follow. */
export function setRingHoles(model, setId, ringHoles) {
  const own = planetarySpec(model, nodeById(model, setId));
  const same = stagesOf(model, setId).filter((s) => { const other = planetarySpec(model, s); return other.m === own.m && other.zRing === own.zRing; }).map((s) => s.id);
  return {
    ...model,
    nodes: model.nodes.map((n) => {
      if (n.id !== setId && !same.includes(n.id)) return n;
      const { ringHoles: old, ...rest } = n;
      return n.id === setId && ringHoles ? { ...rest, ringHoles } : rest;
    }),
  };
}
export const partName = (model, id) => partById(model, id)?.name || id;

/** Change how a gear, or one part of a set, is fixed to its shaft. */
export function setFix(model, id, fix) {
  const part = partById(model, id);
  if (!part) return model;
  if (!part.of) return updateNode(model, id, { fix });
  return updateNode(model, part.of, { fixes: { ...nodeById(model, part.of).fixes, [part.member]: fix } });
}

/* ------------------------------------------------ which way it comes out -- */

/**
 * The side each part of a set comes out of, as seen from above.
 *
 * What is already on a shaft decides first, then what somebody asked for, then where the
 * drive comes in, which is the bottom. The other one follows. A held carrier has no shaft:
 * it is fixed to the wall on the sun's side, with the sun's shaft through the middle of it.
 *
 * `clash` is a shaft that is needed on a side it cannot get to. `hollow` is a ring that has
 * to turn on the side where the sun comes out, so its shaft would have to go round the sun's.
 */
export function sidesOf(model, set) {
  const wants = (member) => {
    const on = childrenOf(model, set.id).find((n) => (n.kind === 'planetary' || n.link === 'shaft') && parentBodyOf(model, n) === `${set.id}.${member}`);
    if (on) return [3, on.side === 'below' ? 'top' : 'bottom'];
    if (set.parent && bodyOf(model, set) === `${set.id}.${member}`) return [3, set.side === 'below' ? 'bottom' : 'top'];
    const exit = model.shafts?.[`${set.id}.${member}`]?.exit;
    if (['top', 'bottom'].includes(exit)) return [2, exit];
    return Object.hasOwn(model.drives ?? {}, `${set.id}.${member}`) ? [1, 'bottom'] : [0, 'top'];
  };
  const fixed = heldIn(model, set, 'carrier');
  const other = fixed ? 'ring' : 'carrier';
  const [one, sun] = [wants(other), wants('sun')];
  const far = one[0] >= sun[0] ? one[1] : across(sun[1]);
  const near = across(far);
  const ring = fixed ? far : near;
  const turning = !heldIn(model, set, 'ring');
  const clash = [[other, one, far], ['sun', sun, near], ...(fixed || !turning ? [] : [['ring', wants('ring'), ring]])]
    .find(([, [rank, side], got]) => rank === 3 && side !== got);
  return { sun: near, carrier: fixed ? near : far, ring, clash: clash ? { member: clash[0], side: clash[1][1] } : null, hollow: turning && !fixed };
}

/** Which part of a set the drive comes in at, and which one takes it on. */
export function throughOf(model, set) {
  const steps = stepsFromInput(model);
  const mine = steps[set.id] ?? 0;
  const driven = MEMBERS.find((member) => Object.hasOwn(model.drives ?? {}, `${set.id}.${member}`));
  const before = childrenOf(model, set.id).find((n) => (steps[n.id] ?? Infinity) < mine);
  const from = driven ?? (set.parent && (steps[set.parent] ?? Infinity) < mine ? bodyOf(model, set) : before ? parentBodyOf(model, before) : `${set.id}.sun`).split('.')[1];
  const to = ['carrier', 'ring', 'sun'].find((member) => member !== from && !heldIn(model, set, member)) ?? null;
  return { from, to };
}

/** The shaft whose numbers to show. Of a whole set that is the one the drive leaves by. */
export function outputBody(model, result, id = null) {
  let body = outputOf(result, id);
  // With missing teeth that bring something back, that something is what it is all for, and not a gear that helps to do it.
  const way = id ? null : wayOf(model);
  const own = body?.id.split('.')[0];
  if (way && (own === way.second || !swungBy(model).has(own))) body = result.bodies.find((b) => b.id === way.middle) ?? body;
  if (!body?.member || body.id === id) return body;
  return result.bodies.find((b) => b.id !== result.referenceId && b.id === `${body.nodeId}.${throughOf(model, nodeById(model, body.nodeId)).to}`) ?? body;
}

/** The torque on each part, N·m, with the sign of the way it is pushed. Null when the train does not settle it. */
export function torquesOf(model, set, result) {
  const { from } = throughOf(model, set);
  const body = result?.bodies.find((b) => b.id === `${set.id}.${from}`);
  if (!Number.isFinite(body?.torque) || !body.rpm) return null;
  const { zSun, zRing } = planetarySpec(model, set);
  return torqueSplit({ zSun, zRing, member: from, torque: Math.abs(body.torque) * Math.sign(body.rpm) });
}

/* --------------------------------------------------------- how big it is -- */

/**
 * The sizes of the parts nobody types in, and where they are along the shaft, measured
 * from the end of the set that is nearest the top.
 *
 * The planets turn on pins that stand out of one plate. So each pin is a short beam held
 * at one end, bent by its share of the carrier's torque, and that says how thick it is.
 */
export function buildOf(model, set, result = null) {
  const { m, zPlanet, planets, carrierR: arm } = planetarySpec(model, set);
  const width = widthOf(model, set);
  const air = Math.max(1, m / 2);
  const torque = Math.abs(torquesOf(model, set, result)?.carrier ?? 0);
  // ponytail: every planet is taken to carry the same. Three do, near enough; with more of them one always works harder.
  const push = (1000 * torque) / (arm * Math.max(1, planets));
  const bend = push * (air + width / 2);
  const wanted = Math.cbrt((32 * bend) / (Math.PI * factorsOf(model).bend));
  const root = m * (zPlanet - 2.5);
  const room = root - 3 * m;                          // a tooth and a half of metal left round the hole
  const pin = PIN_ROD.find((d) => d >= Math.max(wanted, root * 0.15)) ?? Math.ceil(wanted);
  const fits = [...PIN_ROD].reverse().find((d) => d <= Math.max(PIN_ROD[0], room));
  const d = Math.min(pin, fits);
  const plate = Math.max(3, 1.5 * m, d);
  const sides = sidesOf(model, set);
  const thick = width + air + plate;
  const teeth = sides.carrier === 'top' ? { z0: plate + air, z1: thick } : { z0: 0, z1: width };
  const disc = sides.carrier === 'top' ? { z0: 0, z1: plate } : { z0: width + air, z1: thick };
  // A ring that turns is a cup, and its bottom may not rub on the planets.
  const cup = !heldIn(model, set, 'ring');
  return {
    sides, width, air, arm, planets: Math.max(1, planets), push, thick: thick + (cup ? air : 0),
    teeth: shifted(teeth, cup && sides.ring === 'top' ? air : 0), disc: shifted(disc, cup && sides.ring === 'top' ? air : 0), cup: cup ? air : 0,
    pin: { d, hole: d + PIN_PLAY, wanted, length: plate + air + width, weak: wanted > d + 1e-9 },
    // Round the pins, and clear of the ring's teeth: between stages the plate turns inside them.
    r: Math.min(arm + d, geometryOf(model, partById(model, `${set.id}.ring`)).ra - air),
  };
}
const shifted = ({ z0, z1 }, by) => ({ z0: z0 + by, z1: z1 + by });

/** The plate of a carrier, as the outline of a wheel without teeth. */
export const discGeometry = (r, m) => ({ smooth: true, disc: true, internal: false, z: 0, m, mn: m, r, d: 2 * r, ra: r, da: 2 * r, rf: r, df: 2 * r });

/** Is there metal left between the shaft and the pins? */
export function carrierProblems(model, set, build, bore) {
  const name = partName(model, `${set.id}.carrier`);
  const out = [];
  if (build.pin.weak) {
    out.push({ level: 'warn', text: `${name}: the pins should be ${Math.ceil(build.pin.wanted * 2) / 2} mm thick for this torque, and the planets have no room for more than ${build.pin.d}. Fit more planets, or use bigger or narrower gears.` });
  }
  const hole = bore && resolveBore(bore);
  if (hole && build.arm - build.pin.d / 2 - hole.radius - (hole.slotDepth || 0) < 1) {
    out.push({ level: 'warn', hits: [`${set.id}.carrier`], text: `${name}: the shaft is so thick that it runs into the pins. Use a thinner shaft or a bigger sun.` });
  }
  return out;
}

/* --------------------------------------------------------------- strength -- */

/**
 * How hard the teeth of a set work. The sun and the ring touch every planet at once, so
 * each tooth takes its share. A planet is pushed from both sides, by the sun and by the
 * ring, so it is held to what an idler may take.
 */
export function setStrength(model, set, result) {
  const torques = torquesOf(model, set, result);
  if (!torques) return {};
  const { planets } = planetarySpec(model, set);
  const { margin, idler } = factorsOf(model);
  const carrier = result.speeds[`${set.id}.carrier`] ?? 0;
  const share = Math.max(1, planets);
  const sun = partById(model, `${set.id}.sun`);
  const force = Math.abs(torques.sun) / geometryOf(model, sun).d / share;
  return Object.fromEntries(['sun', 'planet', 'ring'].map((member) => {
    const part = partById(model, `${set.id}.${member}`);
    const spec = geometryOf(model, part);
    const load = force * spec.d;
    const rpm = (result.speeds[part.id] ?? 0) - carrier;
    const able = toothCapacity(spec, { width: widthOf(model, part), material: materialIdOf(model, part), rpm });
    const factor = (member === 'planet' ? idler : 1) / margin;
    return [part.id, {
      ...able, idler: member === 'planet', force: able.force * factor, torque: able.torque * factor,
      load, forces: meshForces(spec, load), use: load / (able.torque * factor),
    }];
  }));
}

/* ----------------------------------------------------------------- stages -- */

/** The sets that follow one another, each on what the one before turns, first to last. */
export function stagesOf(model, id) {
  let first = nodeById(model, id);
  if (!isSet(first)) return [];
  while (isSet(nodeById(model, first.parent))) first = nodeById(model, first.parent);
  const row = [first];
  for (;;) {
    const next = childrenOf(model, row.at(-1).id).find((n) => isSet(n));
    if (!next) return row;
    row.push(next);
  }
}

/** Another set like the last one, driven by it. Null if the last one has nothing left to drive it with. */
export function addStage(model, id) {
  const last = stagesOf(model, id).at(-1);
  const { from, to } = last ? throughOf(model, last) : {};
  if (!to) return null;
  const next = JSON.parse(JSON.stringify(model));
  const { same, around, locked, ...like } = JSON.parse(JSON.stringify(last));
  const fresh = `p${next.nextId}`;
  const count = next.nodes.filter(isSet).length + 1;
  next.nextId += 1;
  next.nodes.push({
    ...like, id: fresh, name: /\d+$/.test(last.name ?? '') ? last.name.replace(/\d+$/, String(count)) : `${last.name || 'Planetary'} ${count}`,
    parent: last.id, link: 'shaft', attach: from, parentMember: to, side: sidesOf(model, last)[to] === 'top' ? 'below' : undefined, angle: 0,
  });
  if (next.nodes.at(-1).side === undefined) delete next.nodes.at(-1).side;
  for (const member of MEMBERS) if (heldIn(model, last, member)) next.grounds.push(`${fresh}.${member}`);
  return { model: next, id: fresh };
}

/** Which side a gear has to go on, to be put on this part of a set. */
export const sideOn = (model, set, member) => (sidesOf(model, set)[member] === 'top' ? 'below' : undefined);

/** Send a shaft out of one side. Whatever else was asked of the same set gives way. */
export function sendOut(model, shaftId, exit) {
  const [setId, member] = shaftId.split('.');
  const shafts = { ...model.shafts, [shaftId]: { ...model.shafts?.[shaftId], exit } };
  if (member) for (const other of MEMBERS) {
    const key = `${setId}.${other}`;
    if (other !== member && shafts[key]?.exit) { shafts[key] = { ...shafts[key] }; delete shafts[key].exit; }
  }
  return { ...model, shafts };
}

/** Could this shaft come out of the other side as well? Not when something that hangs on the set decides it. */
export function canFlip(model, shaftId) {
  const [setId, member] = shaftId.split('.');
  const now = member && sidesOf(model, nodeById(model, setId))[member];
  return !!member && sidesOf(sendOut(model, shaftId, across(now)), nodeById(model, setId))[member] !== now;
}

/** What cannot go together in this set, in words. */
export function sideProblems(model, set) {
  const { clash, hollow } = sidesOf(model, set);
  const name = set.name || set.id;
  const part = (member) => MEMBER_LABEL[member].toLowerCase();
  if (clash) return [{ level: 'error', hits: [`${set.id}.${clash.member}`], text: `${name}: what is on the shaft of the ${part(clash.member)} is on the wrong side. The planets are in between, so the sun’s shaft leaves on one side and the ${part('carrier')}’s on the other. Move it with Sits.` }];
  if (hollow) return [{ level: 'warn', text: `${name}: the shaft of the ring has to go round the shaft of the sun, because the carrier’s is in the way on the other side. That takes a hollow shaft, and here it is drawn solid. Hold the ring or the carrier, and you do not need one.` }];
  return [];
}
