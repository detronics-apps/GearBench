/**
 * A rack: a gear that has been rolled out straight. Pure.
 *
 * It is not one of the gears of the train. It has no shaft, it does not go round,
 * and nothing can hang off it, so it lives in a list of its own, `model.racks`,
 * and every rack belongs to the gear that moves it: its pinion.
 *
 * It also has an end, which no gear has. So a train with a rack goes back and
 * forth, all of it, the motor as well: `shuttle` is where that happens.
 *
 * A rack is stored as the travel you asked for or the teeth you asked for, and
 * the other one follows (`rackSpec`). Its own directions are `s`, along the rack
 * the way its pinion moves it when that turns anticlockwise, and `n`, away from
 * the pinion. Drawn on its own its teeth point up, so there x is `s` and y is -`n`.
 */

import { nodeById, geometryOf, turnsWith, widthOf, missesTeeth, shaftIdOf, updateShaft, solveTrain, isBevel, isWorm } from './train.js';
import { swungBy } from './halves.js';
import { screwOf, rimOf } from './mount.js';
import { motorOf } from './motor.js';
import { rpmToRadPerSecond } from './phase.js';

const DEG = Math.PI / 180;

/** Teeth past each end of the travel, so the last ones that push are whole and have a neighbour. */
export const SPARE = 2;
const TEETH = [2 * SPARE + 1, 600];
export const TRAVEL = [1, 5000];
/** Part of a stroke, at each end of it, that goes into speeding up or slowing down. */
export const RAMP = 0.2;
/** What the opening in a wall leaves free on every side of the rack, mm. */
export const SLIDE = 0.3;
/** Holes to screw something to a rack. */
export const MOST_HOLES = 40;
export const HOLES_AT = { all: 'All along it', start: 'At one end', end: 'At the other end' };

/* --------------------------------------------------------------- the list -- */

/** Only a gear with ordinary teeth on the outside can push one. */
export const canRack = (model, node) => node?.kind === 'gear' && !isBevel(model, node) && !isWorm(model, node) && node.link !== 'worm' && !node.chain && !node.belt && !missesTeeth(node) && !['internal', 'tension', 'belt', 'chain'].includes(node.link);

export const racksOf = (model) => (model.racks ?? []).filter((r) => canRack(model, nodeById(model, r.parent)));
export const racksOn = (model, id) => racksOf(model).filter((r) => r.parent === id);
export const rackById = (model, id) => racksOf(model).find((r) => r.id === id) ?? null;

const withRacks = (model, racks) => { const { racks: _, ...rest } = model; return racks.length ? { ...rest, racks } : rest; };

export function addRack(model, parent) {
  if (!canRack(model, nodeById(model, parent))) return { model, id: null };
  const id = `r${model.nextId}`;
  // As far as its gear is wide, as a round number: about a third of a turn.
  const { d } = geometryOf(model, nodeById(model, parent));
  const travel = Math.min(TRAVEL[1], Math.max(TRAVEL[0], d < 10 ? Math.round(d) : Math.round(d / 10) * 10));
  const rack = { id, name: `Rack ${racksOf(model).length + 1}`, parent, angle: 270, travel };
  return { model: withRacks({ ...model, nextId: model.nextId + 1 }, [...(model.racks ?? []), rack]), id };
}

/** Change a rack. Asking for a travel lets go of the teeth, and the other way round. */
export function updateRack(model, id, values) {
  const drop = values.travel !== undefined ? 'teeth' : values.teeth !== undefined ? 'travel' : null;
  return withRacks(model, (model.racks ?? []).map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, ...values };
    if (drop) delete next[drop];
    return next;
  }));
}

export const removeRack = (model, id) => withRacks(model, (model.racks ?? []).filter((r) => r.id !== id));
/** The racks of gears that are gone go with them. */
export const dropRacks = (model, gone) => withRacks(model, (model.racks ?? []).filter((r) => !gone.has(r.parent)));

/* -------------------------------------------------------------- its shape -- */

export function rackSpec(model, rack) {
  const pinion = nodeById(model, rack.parent);
  const g = geometryOf(model, pinion);
  const pitch = Math.PI * g.m;
  const most = (TEETH[1] - 2 * SPARE) * pitch;
  const ha = g.m * g.haCoef;
  const hf = g.m * g.hfCoef;
  const ref = g.r + g.x * g.m;
  // How far a slanted tooth has run along the rack by the time it is at its side.
  const lean = g.betaDeg ? (widthOf(model, pinion) / 2) * Math.tan(g.betaDeg * DEG) : 0;
  // Solid ends start just past where the tips of the gear still reach, which for a big gear is further than the spare teeth.
  const dip = Math.sqrt(Math.max(0, g.ra ** 2 - (ref - ha) ** 2));
  const spare = rack.solid ? Math.max(SPARE, Math.ceil((dip + lean) / pitch + 0.5)) : SPARE;
  const block = rack.solid ? 1.5 * pitch : 0;
  const asked = rack.teeth ? Math.max(1, rack.teeth - 2 * spare) * pitch : rack.travel;
  const travel = Math.min(asked, most);
  const teeth = Math.min(TEETH[1], Math.ceil(travel / pitch - 1e-6) + 2 * spare);
  const length = teeth * pitch + 2 * block;
  const screw = rack.holes ? screwOf(rack.holes.d) : null;
  // Enough behind the teeth that it does not bend away from the gear. In modules, so it scales with the rest, unless a screw needs more.
  const back = Math.max(4 * g.mn, screw ? screw.hole + 2 * rimOf(screw) : 0);
  const holes = screw ? drilled(rack.holes, screw, { length, y: -hf - back / 2, edge: screw.washer / 2 + 1 + lean }) : null;
  return {
    id: rack.id, name: rack.name, parent: pinion.id, geometry: g,
    pitch, teeth, travel, spare, block, holes, length, perTurn: Math.PI * g.d,
    ha, hf, back, height: ha + hf + back,
    // From the middle of the gear: a gear with a profile shift stands that much further off.
    ref,
    // Both sides give up half of the play, as two gears do.
    thick: pitch / 2 - Math.min(Math.max(0, model.defaults.backlash || 0), g.m * 0.6) / 2,
  };
}

/** Holes through the side of it, in the back behind the teeth, where a finger or a table can be screwed on. */
function drilled({ count, at }, screw, { length, y, edge }) {
  const room = Math.max(0, length - 2 * edge);
  const least = screw.washer + 1;
  const n = Math.max(1, Math.min(count, 1 + Math.floor(room / least + 1e-9)));
  const step = n > 1 ? (at === 'all' ? room / (n - 1) : Math.min(room / (n - 1), Math.max(least, 4 * screw.d))) : 0;
  const from = { all: n > 1 ? -room / 2 : 0, start: -room / 2, end: room / 2 - step * (n - 1) }[at];
  return { d: screw.d, hole: screw.hole, step, asked: count, spots: Array.from({ length: n }, (_, i) => ({ x: from + step * i, y, r: screw.hole / 2 })) };
}

/** The outline, teeth up, going round anticlockwise. */
export function rackOutline({ teeth, pitch, thick, ha, hf, back, length, block, geometry }) {
  const slope = Math.tan(geometry.alphaRad);
  const [out, face] = [length / 2, length / 2 - block];
  const points = [{ x: -out, y: -hf - back }, { x: out, y: -hf - back }, ...(block ? [{ x: out, y: ha }, { x: face, y: ha }] : []), { x: face, y: -hf }];
  for (let i = teeth - 1; i >= 0; i -= 1) {
    const at = (i - (teeth - 1) / 2) * pitch;
    const root = thick / 2 + hf * slope;
    const tip = Math.max(0.01 * pitch, thick / 2 - ha * slope);
    points.push({ x: at + root, y: -hf }, { x: at + tip, y: ha }, { x: at - tip, y: ha }, { x: at - root, y: -hf });
  }
  return [...points, { x: -face, y: -hf }, ...(block ? [{ x: -face, y: ha }, { x: -out, y: ha }] : [])];
}

/**
 * Where a rack is, in the plane of the gears, with everything half-way.
 * `reach` is how far either end of it ever gets from the middle.
 */
export function placeRack(model, rack, centre) {
  const spec = rackSpec(model, rack);
  const theta = (Number(rack.angle) || 0) * DEG;
  const dir = { x: Math.cos(theta), y: Math.sin(theta) };
  const along = { x: -dir.y, y: dir.x };
  const at = (s, n) => ({ x: centre.x + along.x * s + dir.x * n, y: centre.y + along.y * s + dir.y * n });
  // Which tooth is in the middle depends on how the gear stands, so it may be half a tooth off.
  const reach = (spec.length + spec.travel + spec.pitch) / 2;
  const near = spec.ref - spec.ha;
  const far = spec.ref + spec.hf + spec.back;
  return { ...spec, ...at(0, spec.ref), centre, theta, dir, along, turn: theta + Math.PI / 2, reach, near, far, at, corners: corners(at, reach, near, far) };
}

/** A rectangle along the rack, `s` to both sides, from `near` to `far`. Anticlockwise. */
const corners = (at, s, near, far) => [at(-s, near), at(-s, far), at(s, far), at(s, near)];
/** What it needs of a wall it goes through. */
export const opening = (place, play = SLIDE) => corners(place.at, place.reach + play, place.near - play, place.far + play);

/* ------------------------------------------------------- back and forth -- */

/**
 * The servo that turns a train, if that is what turns it: the gear it is on, the shaft of
 * that, and how many degrees it goes from one end to the other.
 */
export function servoOn(model) {
  for (const id of Object.keys(model.drives ?? {})) {
    const shaftId = shaftIdOf(model, id);
    const servo = motorOf(model.shafts?.[shaftId]?.motor)?.servo;
    if (servo) return { id, shaftId, angle: servo.angle };
  }
  return null;
}

/** How far a rack goes for every degree of the servo. Nothing if it does not move, or is moved in another way. */
function perDegree(model, rack, servo) {
  const speeds = swungBy(model).has(rack.parent) ? {} : solveTrain(model).speeds;
  const ratio = Math.abs(speeds[rack.parent] / speeds[servo.id]);
  return Number.isFinite(ratio) && ratio > 1e-9 ? (ratio * rackSpec(model, rack).perTurn) / 360 : null;
}

/** After every edit: with a servo a rack goes exactly as far as that moves it. */
export function settleServo(model) {
  const servo = model.racks?.length ? servoOn(model) : null;
  if (!servo) return model;
  return racksOf(model).reduce((next, rack) => {
    const per = perDegree(next, rack, servo);
    const travel = per && Math.max(TRAVEL[0], Math.min(TRAVEL[1], Math.round(per * servo.angle * 1000) / 1000));
    return !per || (!rack.teeth && Math.abs(rack.travel - travel) < 1e-3) ? next : updateRack(next, rack.id, { travel });
  }, model);
}

/** The same the other way round: let the servo turn as far as this rack has to go. */
export function setServoTravel(model, rack, travel) {
  const servo = servoOn(model);
  const per = servo && perDegree(model, rack, servo);
  if (!per) return model;
  const { motor } = model.shafts[servo.shaftId];
  return updateShaft(model, servo.shaftId, { motor: { ...motor, angle: Math.max(5, Math.min(3600, Math.round((travel / per) * 1000) / 1000)) } });
}

/**
 * How long a stroke is. The whole train turns round when the first rack is at its
 * end, so the shortest one counts. A servo turns round when it is at its own end.
 *
 * @returns {null|{full:number, seconds:number, limit:string|null, racks:Array, servo:object|null}} `full` is
 *          the time it would take at full speed; `seconds` has the slowing down in it.
 */
export function strokeOf(model, speeds) {
  // One that is brought back by missing teeth never needs the motor to turn round.
  const swung = swungBy(model);
  const racks = racksOf(model).filter((rack) => !swung.has(rack.parent)).map((rack) => {
    const { travel, perTurn, name } = rackSpec(model, rack);
    const rpm = speeds?.[rack.parent];
    const speed = Number.isFinite(rpm) ? (Math.abs(rpm) / 60) * perTurn : 0;
    return { id: rack.id, name, parent: rack.parent, travel, perTurn, speed, full: speed > 1e-9 ? travel / speed : Infinity };
  });
  const limit = racks.reduce((least, r) => (r.full < (least?.full ?? Infinity) ? r : least), null);
  const servo = servoOn(model);
  const rpm = servo ? Math.abs(speeds?.[servo.id] ?? 0) : 0;
  if (!limit && !(rpm > 1e-9)) return null;
  // The teeth are worked out for the servo, so they end together. Only the very longest rack there can be may still be too short.
  const full = Math.min(limit?.full ?? Infinity, rpm > 1e-9 ? servo.angle / (rpm * 6) : Infinity);
  return {
    full, seconds: full * (1 + RAMP), limit: limit?.id ?? null, servo: rpm > 1e-9 ? servo : null,
    racks: racks.map((r) => ({ ...r, moves: r.speed * full, turns: (r.speed * full) / r.perTurn })),
  };
}

/** How often anything in the train goes round in one stroke. */
export const turnsPerStroke = (stroke, rpm) => (Math.abs(rpm) / 60) * stroke.full;

/**
 * The time on the clock of a train that goes back and forth.
 *
 * Every angle is a speed times a time, so to turn a whole train round it is enough
 * to let that time run back. It goes from -full/2 to full/2, so at 0 all is half-way,
 * which is how a drawing that stands still shows it.
 *
 * @returns {{t:number, way:1|-1}} `way` is -1 on the way back
 */
export function shuttle(seconds, full) {
  if (!(full > 0) || !Number.isFinite(full)) return { t: seconds, way: 1 };
  const ramp = full * RAMP;
  const one = full + ramp;
  const u = (((seconds + one / 2) % (2 * one)) + 2 * one) % (2 * one);
  const way = u < one ? 1 : -1;
  const v = u < one ? u : u - one;
  const gone = v < ramp ? (v * v) / (2 * ramp) : v < one - ramp ? v - ramp / 2 : full - (one - v) ** 2 / (2 * ramp);
  return { t: way * (gone - full / 2), way };
}

/**
 * How far each rack is from the middle of its room, given how its gear stands.
 * `angle` is that of the gear at time `t`, so what it was at 0 can be had from it.
 */
export function rackShift(place, angle, rpm, t) {
  const turnedBy = rpmToRadPerSecond(rpm || 0) * t;
  // Halfway along a rack is a gap if it has an even number of teeth, and a tooth if not. The gear puts a tooth in a gap.
  const gap = place.geometry.r * (angle - turnedBy - place.theta) - (place.teeth % 2 ? place.pitch / 2 : 0);
  const rest = gap - place.pitch * Math.round(gap / place.pitch);
  return rest + place.geometry.r * turnedBy;
}

/* ------------------------------------------------------- what it pushes with -- */

/**
 * The push along each rack, N, if it is the only thing taking power out, as with
 * every torque on this bench. Racks that are moved by one shaft share it.
 */
export function rackForces(model, result) {
  const together = turnsWith(model);
  const racks = racksOf(model);
  return Object.fromEntries(racks.map((rack) => {
    const torque = Math.abs(result?.bodies.find((b) => b.id === rack.parent)?.torque ?? NaN);
    const sharing = racks.filter((r) => together[r.parent] === together[rack.parent]).length;
    const force = (2000 * torque) / geometryOf(model, nodeById(model, rack.parent)).d / sharing;
    return [rack.id, Number.isFinite(force) ? force : null];
  }));
}

/* --------------------------------------------------------- what is in its way -- */

const overlapZ = (a, b) => a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;

/** How far a round thing gets into the room a rack needs, mm. */
export function intoRack(place, { x, y, r }) {
  const [dx, dy] = [x - place.centre.x, y - place.centre.y];
  const s = dx * place.along.x + dy * place.along.y;
  const n = dx * place.dir.x + dy * place.dir.y;
  const gap = Math.hypot(Math.max(0, Math.abs(s) - place.reach), Math.max(0, place.near - n, n - place.far));
  return r - gap;
}

/** Do two rectangles overlap? They do unless a side of one of them has all of the other behind it. */
export const crossed = (a, b) => ![a, b].some((box) => box.some((p, i) => {
  const q = box[(i + 1) % 4];
  const other = box === a ? b : a;
  return other.every((o) => (q.x - p.x) * (o.y - p.y) - (q.y - p.y) * (o.x - p.x) <= 1e-6);
}));

export function rackProblems(model, layout, box, result) {
  const out = [];
  const name = (id) => nodeById(model, id)?.name || id;
  for (const [i, rack] of box.racks.entries()) {
    const hits = new Map();
    for (const g of box.gears) if (g.id !== rack.parent && overlapZ(g, rack) && intoRack(rack.place, g) > 1e-6) hits.set(name(g.set ?? g.id), g.id);
    for (const s of box.shafts) {
      if (s.gearIds.includes(rack.parent) || s.gearIds.some((id) => hits.has(name(id.split('.')[0])))) continue;
      if (overlapZ({ z0: s.design.z0, z1: s.design.z1 }, rack) && intoRack(rack.place, { x: s.x, y: s.y, r: (s.design.body || s.d || 0) / 2 }) > 1e-6) hits.set(`the shaft of ${s.name}`, `shaft ${s.id}`);
    }
    for (const other of box.racks.slice(i + 1)) if (overlapZ(other, rack) && crossed(other.place.corners, rack.place.corners)) hits.set(other.name, other.id);
    if (hits.size) out.push({ level: 'error', hits: [rack.id, ...hits.values()], text: `${rack.name} runs into ${[...hits.keys()].join(' and ')} on its way. Point it another way, let it travel less, or put it on a gear further along the shaft.` });
    const { holes, geometry } = rack.place;
    if (holes && holes.spots.length < holes.asked) out.push({ level: 'warn', text: `Only ${holes.spots.length} M${holes.d} ${holes.spots.length > 1 ? 'holes fit' : 'hole fits'} in ${rack.name}, not ${holes.asked}.` });
    if (rack.place.block && geometry.helix === 'double' && !box.open) out.push({ level: 'warn', text: `${rack.name} has solid ends, and the teeth of its gear slant both ways. Neither can go into the box past the other. Leave the ends open, or choose teeth that are straight or slant one way.` });
    if (!box.open && box.base !== null && Math.min(...rack.place.corners.map((p) => p.y)) < box.outer.y0 - 1e-6) {
      out.push({ level: 'warn', hits: [rack.id, 'box'], text: `${rack.name} comes out underneath the gearbox, which stands on a flat base. Point it another way, or leave the base off.` });
    }
  }

  const stroke = strokeOf(model, result.speeds);
  if (stroke?.servo) {
    const { angle } = stroke.servo;
    const going = stroke.racks.map((r) => `${r.name} ${round(r.moves)} mm`);
    out.push({ level: 'info', text: `The servo turns ${round(angle)}° one way and the same back, and everything it moves goes along${going.length ? `: ${going.join(', ')}` : ''}. Something has to tell it where to go, such as a servo tester or a small computer. What it cannot do is keep going round.` });
    if (stroke.full < (angle / (Math.abs(result.speeds[stroke.servo.id]) * 6)) * 0.999) out.push({ level: 'warn', rack: stroke.limit, text: `${stroke.racks.find((r) => r.id === stroke.limit).name} would have to be longer than ${TEETH[1]} teeth for the servo to turn that far. Let the servo turn less, or use a smaller gear for the rack.` });
    if (swungBy(model).size) out.push({ level: 'warn', text: 'The gears with missing teeth need a motor that keeps turning one way, and a servo cannot. Use another motor, or give the gears all their teeth: a servo goes back and forth by itself.' });
  } else if (stroke) {
    const short = stroke.racks.find((r) => r.id === stroke.limit);
    const cut = stroke.racks.filter((r) => r.moves < r.travel * 0.999);
    const input = result.bodies.find((b) => b.id === result.referenceId);
    const turns = input ? turnsPerStroke(stroke, input.rpm) : 0;
    out.push({
      level: 'info', rack: stroke.limit,
      text: `A rack has an end, so this train goes back and forth${turns ? `: ${round(turns)} ${Math.abs(turns - 1) < 0.005 ? 'turn' : 'turns'} of ${input.label} one way, and the same back` : ''}. A real one needs a motor that can go both ways, and something at each end to tell it to stop, such as a switch.${
        cut.length ? ` ${short.name} is at its end first, so ${cut.map((r) => `${r.name} moves ${round(r.moves)} of its ${round(r.travel)} mm`).join(' and ')}.` : ''}`,
    });
  }
  return out;
}

const round = (v) => Number(v.toFixed(v < 10 ? 2 : 1));

/* ------------------------------------------------------------ from a file -- */

/** Racks from a file or a link: only what a rack has, and only on a gear that can push one. */
export function racksFrom(list, model, { ownId, nameFrom, within, most }) {
  const out = [];
  for (const raw of (Array.isArray(list) ? list : []).slice(0, most)) {
    if (!ownId(raw?.id) || nodeById(model, raw.id) || out.some((r) => r.id === raw.id) || !canRack(model, nodeById(model, raw.parent))) continue;
    const teeth = Math.round(within(raw.teeth, 0, TEETH[1], 0));
    out.push({
      id: raw.id, name: nameFrom(raw), parent: raw.parent, angle: within(raw.angle, -1e9, 1e9, 270) % 360,
      ...(teeth > 0 ? { teeth: Math.max(TEETH[0], teeth) } : { travel: within(raw.travel, ...TRAVEL, 50) }),
      ...(raw.solid === true ? { solid: true } : {}),
      ...(raw.holes && typeof raw.holes === 'object' ? { holes: { d: screwOf(within(raw.holes.d, 2, 10, 4)).d, count: Math.round(within(raw.holes.count, 1, MOST_HOLES, 2)), at: Object.hasOwn(HOLES_AT, raw.holes.at) ? raw.holes.at : 'all' } } : {}),
    });
  }
  return out;
}

export const RACK_TEETH = TEETH;
