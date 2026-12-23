/**
 * A motor on the wall of the gearbox, with its own shaft straight into the first gear. Pure.
 *
 * It sits flat against the outside, on the side the drive comes in. A ring round its shaft,
 * the pilot, drops into a hole in the wall and lines it up; the screws only hold it there.
 * So that shaft needs no bearings in the box. The motor has its own, and to the gears it is
 * a shaft held at one end, at the motor's face. A servo is held in another way, and has a
 * module of its own: js/servo.js.
 */

import { flatTorque, gearOnShaft, slipText } from './shaft.js';
import { resolveBore } from './bore.js';
import { screwOf, LENGTHS } from './mount.js';
import { rimRadius } from './involute.js';
import { SERVOS, servoFrom, servoOf, layServo } from './servo.js';

const TAU = Math.PI * 2;
const corners = (side) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => ({ x: (x * side) / 2, y: (y * side) / 2 }));
const round = (r, n, { x, y } = { x: 0, y: 0 }) => Array.from({ length: n }, (_, i) => ({ x: x + r * Math.cos((TAU * i) / n), y: y + r * Math.sin((TAU * i) / n) }));

/**
 * One make of each size, off the maker's drawing, mm and N·m. Everything is seen from the
 * shaft, so `middle` is where the middle of the face is. `long` is how far the shaft stands
 * out of the face, `flat` what is left of it from the flat to the other side, and `flatLong`
 * how much of the tip has that flat. `deep` is how far a screw may go into the motor; none
 * means its holes go straight through. `holds` is what it holds standing still.
 *
 * The front of a NEMA motor is a standard. Its shaft and its length are not, so those can be changed.
 */
export const MOTORS = Object.freeze({
  // Novanta IMS, 1.4" face.
  nema14: { label: 'NEMA 14', square: 35.3, spots: corners(26), screw: 3, deep: 3.5, pilot: 22, high: 2, d: 5, long: 24, flat: 4.5, flatLong: 15, body: 26, holds: 0.07 },
  // AutomationDirect STP-MTR-17048.
  nema17: { label: 'NEMA 17', square: 42.4, spots: corners(31), screw: 3, deep: 3.8, pilot: 22, high: 2, d: 5, long: 23.9, flat: 0, body: 47.9, holds: 0.59 },
  // AutomationDirect STP-MTR-23055.
  nema23: { label: 'NEMA 23', square: 57.2, spots: corners(47.2), screw: 5, deep: null, pilot: 38.1, high: 1.5, d: 6.35, long: 20.6, flat: 5.8, flatLong: 15, body: 55.1, holds: 1.17 },
  // Pololu 25D and 37D. How strong they are depends on the gears inside, so that is on their own page.
  gear25: { label: 'Geared motor, 25 mm', round: 25, spots: [{ x: 8.5, y: 0 }, { x: -8.5, y: 0 }], screw: 3, deep: 6, pilot: 7, high: 2.5, d: 4, long: 12.5, flat: 3.5, body: 52, holds: null },
  gear37: { label: 'Geared motor, 37 mm', round: 36.8, middle: { x: 0, y: 7 }, spots: round(15.5, 6, { x: 0, y: 7 }), screw: 3, deep: 3, pilot: 12, high: 6, d: 6, long: 22, flat: 5.4, body: 55, holds: null },
  ...SERVOS,
  own: { label: 'Another motor', pilot: 22, high: 2, circle: 44, count: 4, screw: 3, d: 5, long: 24, flat: 0, body: 40, holds: null },
});
const isServo = (type) => Object.hasOwn(SERVOS, type);
/** What to call it in a sentence. */
export const wordFor = (motor) => (motor?.servo ? 'servo' : 'motor');
/** Room round the pilot, so a printed hole still takes it. */
const PILOT_PLAY = 0.4;

/** What may be typed in, and between what. `flat` at 0 is a round shaft. */
const LIMITS = { d: [1, 100], long: [2, 500], flat: [0, 100], pilot: [0, 500], circle: [4, 1000] };

/** A motor from outside, held to what can be drawn. */
export function motorFrom(raw, { within }) {
  if (typeof raw?.type !== 'string' || !Object.hasOwn(MOTORS, raw.type)) return null;
  const own = raw.type === 'own';
  return {
    type: raw.type,
    ...(within(raw.turn, -360, 360, 0) ? { turn: within(raw.turn, -360, 360, 0) } : {}),
    ...(isServo(raw.type) ? servoFrom(raw, { within }) : {}),
    ...Object.fromEntries(Object.entries(isServo(raw.type) ? {} : LIMITS).filter(([key]) => own || !['pilot', 'circle'].includes(key))
      .map(([key, [low, high]]) => [key, within(raw[key], low, high, null)]).filter(([, value]) => value !== null)),
    ...(own && raw.count !== undefined ? { count: Math.round(within(raw.count, 1, 12, 4)) } : {}),
    ...(own && raw.screw !== undefined ? { screw: screwOf(within(raw.screw, 2, 10, 3)).d } : {}),
  };
}

/** The motor of a setting, with every size filled in and its holes where they are, seen from its shaft. */
export function motorOf(setting) {
  const base = setting && Object.hasOwn(MOTORS, setting.type) ? MOTORS[setting.type] : null;
  if (!base) return null;
  if (isServo(setting.type)) return servoOf(setting);
  const own = setting.type === 'own';
  const pick = (key) => setting[key] ?? base[key];
  const d = pick('d');
  const screw = screwOf(pick('screw'));
  const [circle, pilot] = [pick('circle'), pick('pilot')];
  const middle = base.middle ?? { x: 0, y: 0 };
  // Nobody types in how big the face of their own motor is. It has to go round the screws, so it is about this.
  const across = own ? Math.max(circle + 2.5 * screw.d, pilot + 2, d + 4) : null;
  const face = base.square ? corners(base.square) : round((base.round ?? across) / 2, 48, middle);
  const spots = own ? round(circle / 2, pick('count')) : base.spots;
  const a = ((setting.turn ?? 0) * Math.PI) / 180;
  const turned = ({ x, y }) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  // The flat of a thicker shaft is as deep as it was.
  const flat = setting.flat ?? (base.flat ? base.flat + d - base.d : 0);
  return {
    type: setting.type, label: own ? 'The motor' : base.label, name: own ? 'Motor' : /^NEMA/.test(base.label) ? `Motor, ${base.label}` : base.label, turn: setting.turn ?? 0,
    d, long: pick('long'), flat: flat > d / 2 && flat < d - 1e-6 ? Math.round(flat * 1e4) / 1e4 : 0, flatLong: Math.min(pick('long'), base.flatLong ?? Infinity),
    pilot: Math.max(pilot, d), high: base.high, hole: Math.max(pilot, d) + PILOT_PLAY, body: base.body, holds: base.holds,
    screw, deep: own ? screw.d : base.deep, spots: spots.map(turned), face: face.map(turned), middle: turned(middle), circle,
    across: base.square ?? base.round ?? across,
  };
}

/**
 * The screws through the wall. As long as they can be without touching the bottom of the
 * holes in the motor. `length` is null when bolts go straight through, or when no screw fits.
 */
export function motorScrews(motor, wall) {
  const { screw, spots, deep } = motor;
  const most = deep === null ? 0 : wall + deep;
  const length = LENGTHS.filter((l) => l <= most + 1e-9).at(-1) ?? null;
  return { ...screw, count: spots.length, length: length && length - wall >= Math.min(deep, screw.d) / 2 - 1e-9 ? length : null, through: deep === null, most };
}
export const screwText = (s, wall) => (s.through ? `M${s.d} bolts with a nut, long enough for the ${mm(wall)} wall, what they hold and the nut`
  : s.length ? `M${s.d} × ${s.length} mm` : `M${s.d} screws of at most ${mm(s.most)}`);

export const noScrew = (most) => `no standard screw is the right length for the motor. It has to be a little under ${mm(most)}. Put washers under the heads of a longer one, or change the wall a little.`;

/** The first thing to do with a motor that goes on a wall. */
export const HOLD = 'Hold the motor against the outside of the wall, with the rim round its shaft in the big hole.';

/** What the wall needs for it, round its shaft: round holes, and for a servo the opening its case goes through. */
export const cutsFor = (motor) => ({
  rounds: [...(motor.servo ? [] : [{ x: 0, y: 0, r: motor.hole / 2 }]), ...motor.spots.map((p) => ({ ...p, r: motor.screw.hole / 2 }))],
  loops: motor.servo ? [motor.servo.window] : [],
});

/**
 * The room the screws need on the inside of the wall, less the gap that comes round it anyway.
 * One circle round all of them: a small one for each could end up in a box of its own when the
 * motor is much bigger than the gear.
 */
export const motorRoom = ({ spots, screw, middle }, clearance) => ({
  ...middle, r: Math.max(0, Math.max(...spots.map((p) => Math.hypot(p.x - middle.x, p.y - middle.y))) + screw.head / 2 + 1 - clearance),
});

/** The motor's shaft with what is on it, in the form js/shaft.js gives any other. */
export function layMotor(shaft, gears, { wall, clearance, open = false }) {
  const { motor, name } = shaft;
  if (motor.servo) return layServo(shaft, gears, { open });
  const own = [...gears].sort((a, b) => a.z0 - b.z0);
  const { side } = motor;
  const down = side === 'bottom';
  const face = down ? shaft.z1 : shaft.z0;
  /** How far something is from the motor's face. */
  const off = (z) => (down ? face - z : z - face);
  const span = (a, b) => (down ? { z0: face - b, z1: face - a } : { z0: face + a, z1: face + b });
  const { d, long, flat, flatLong } = motor;

  const from = flat ? long - flatLong : long;
  const steps = [
    from > 1e-6 ? { kind: 'motor', ...span(0, from), d } : null,
    from < long - 1e-6 ? { kind: 'motor', ...span(from, long), d, flat } : null,
  ].filter(Boolean).sort((a, b) => a.z0 - b.z0);

  const bores = Object.fromEntries(own.filter((g) => g.held).map((g) => [g.id, resolveBore(g.bore)]));
  const parts = [{ kind: 'motor', side, ...span(-motor.body, 0), d, D: motor.across, motor }];
  own.forEach((gear, i) => {
    parts.push(...gearOnShaft(gear, { d, bore: bores[gear.id] || null, body: d }));
    const next = own[i + 1];
    if (next && next.z0 - gear.z1 > 0.5) parts.push({ kind: 'spacer', z0: gear.z1, z1: next.z0, d, D: Math.ceil((d * 1.3 + 1) * 2) / 2 });
  });
  parts.sort((a, b) => a.z0 + a.z1 - b.z0 - b.z1);
  parts.forEach((part, i) => { part.n = i + 1; });

  const problems = [];
  const warn = (text) => problems.push({ level: 'warn', text: `${name}: ${text}` });
  const T = shaft.torque || 0;
  // From the motor outwards.
  const row = own.map((g) => ({ ...g, near: Math.min(off(g.z0), off(g.z1)), far: Math.max(off(g.z0), off(g.z1)) })).sort((a, b) => a.near - b.near);
  for (const g of row) {
    const inside = Math.min(long, g.far) - g.near;
    if (inside <= 1e-6) warn(`the motor's shaft is ${mm(long)} long and ${g.name} starts ${mm(g.near)} from the motor, so it does not reach. Use a motor with a longer shaft, a thinner wall or less gap.`);
    else if (inside < Math.min(d, g.far - g.near) - 1e-6) warn(`only ${mm(inside)} of the motor's shaft is inside ${g.name}. That is less than the shaft is thick, and the gear would wobble on it. Use a longer shaft, a thinner wall or less gap.`);
    else if (g.held && !g.loose && bores[g.id].type === 'flat' && g.near < from - 0.5) warn(`the flat on the motor's shaft starts ${mm(from)} from the motor, so ${g.name} cannot slide further on than that. Give it a round hole, or leave more gap.`);
  }
  if (long > shaft.room - 0.5) warn(`the motor's shaft is ${mm(long)} long and would run into ${shaft.blocked}. Cut it shorter, or leave more gap.`);
  if (motor.high > wall + clearance - 0.5) warn(`the rim round the motor's shaft is ${mm(motor.high)} high and would rub on the gear. Use a thicker wall or more gap.`);
  if (motor.holds && T > motor.holds) warn(`this asks for ${N(T)} N·m, and a ${motor.label} like this holds about ${N(motor.holds)} standing still and less when it turns. Use a bigger motor, or more reduction.`);

  const grips = own.filter((g) => g.held && !g.loose && bores[g.id].type === 'flat').map((g) => {
    const [width, material] = [Math.max(0, Math.min(long, off(down ? g.z0 : g.z1)) - off(down ? g.z1 : g.z0)), g.material || 'steel'];
    return { for: g.id, name: g.name, width, material, torque: flatTorque(d, flat, width, material) };
  });
  const slips = grips.filter((g) => g.torque > 0 && T > g.torque).sort((a, b) => a.torque - b.torque)[0];
  if (slips) warn(`${slipText(slips, T, false)} Use a motor with a thicker shaft, or a stronger material.`);

  const screws = motorScrews(motor, wall);
  if (!open && !screws.through && !screws.length) problems.push({ level: 'info', text: `${name}: ${noScrew(screws.most)}` });

  return {
    steps, cuts: [], parts, keys: [], grips, problems, stop: 'none', body: d, seat: d, spline: null, hex: null, flat: flat || null, fixed: side, screws,
    z0: steps[0].z0, z1: steps.at(-1).z1, length: long, thickest: d,
    order: [
      open ? 'Fix the motor to something. There is no box to screw it to.'
        : `${HOLD} ${screws.through ? `Put ${screws.count} M${screws.d} bolts through both, with the nuts on the outside.` : `Put ${screws.count} screws in from the inside: ${screwText(screws, wall)}.`}`,
      ...row.map((g) => `Slide ${g.name} on to the motor's shaft${bores[g.id]?.type === 'flat' && !g.loose ? ', flat on flat,' : ''} until it is ${mm(g.near - (open ? 0 : wall))} from the ${open ? 'motor' : 'wall'}.`),
      'Fix it there with a grub screw or a drop of glue. Nothing else keeps it from sliding off.',
    ],
  };
}

/** How far a place is from the face of a motor, both seen from its shaft. Nothing when it is under it. */
export function besideMotor({ face }, p) {
  let [inside, least] = [true, Infinity];
  face.forEach((a, i) => {
    const b = face[(i + 1) % face.length];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    if (dx * (p.y - a.y) - dy * (p.x - a.x) < 0) inside = false;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y));
  });
  return inside ? 0 : least;
}

/** What a motor gets in the way of outside the box, and its screws inside it. */
export function motorProblems({ shafts, gears, open, wall, clearance, outer, stands, mount }) {
  const out = [];
  const seen = shafts.filter((s) => s.motor);
  for (const [i, shaft] of seen.entries()) {
    const { motor, name } = shaft;
    const own = `motor ${shaft.id}`;
    const it = wordFor(motor);
    // A servo stands further from its gear, so that the arm on it is just inside that.
    const gap = motor.servo ? shaft.design.near - wall : clearance;
    const say = (level, text, ...others) => out.push({ level, text: `${name}: ${text}`, hits: level === 'info' ? [] : [own, ...others] });
    if (open) { say('info', `there is no box round the gears, so nothing holds the ${it}.`); continue; }
    const from = (p) => ({ x: p.x - shaft.x, y: p.y - shaft.y });
    const low = shaft.y + Math.min(...motor.face.map((p) => p.y));
    const floor = mount?.feet?.floor ?? (stands ? outer.y0 : null);
    if (floor !== null && low < floor - 0.05) say('warn', `the ${it} hangs ${mm(floor - low)} below the bottom of the box, so the box does not stand flat. Turn the ${it}, make the base higher, or move the gear up.`);
    if (gap < motor.screw.d + 0.5) say('warn', `the heads of the ${it}'s screws are ${mm(motor.screw.d)} high and the gap beside the gears is ${mm(Math.max(0, gap))}, so the gears would rub on them. Leave more gap, or use screws with a flat head.`);
    const cuts = cutsFor(motor);
    // The case of a servo comes through the wall, further than the motors that lie against it.
    for (const other of motor.servo ? gears.filter((g) => !shaft.gearIds.includes(g.id)) : []) {
      const off = motor.side === 'bottom' ? outer.z1 - other.z1 : other.z0 - outer.z0;
      if (off < motor.high + 0.3 && besideMotor({ face: motor.servo.case }, from(other)) < other.r) say('warn', `the case of the servo comes ${mm(motor.high - wall)} into the box and runs into ${other.node.name || other.id}. Turn the servo, or put it on the other side.`, other.id);
    }
    for (const other of shafts.filter((s) => s !== shaft && s.reach[motor.side])) {
      const second = other.motor && other.motor.side === motor.side ? other.motor : null;
      const away = besideMotor(motor, from(other));
      if (second) {
        if (seen.indexOf(other) > i && second.face.some((p) => besideMotor(motor, from({ x: other.x + p.x, y: other.y + p.y })) < 1e-9)) say('warn', `this ${it} and the ${second.servo || motor.servo ? 'motor' : 'one'} on ${other.name} are in each other's way. Put one of them on the other side.`, `motor ${other.id}`);
      } else if (['both', motor.side].includes(other.exit) && away < other.d / 2) say('warn', `the shaft of ${other.name} comes out right where the ${it} is. Send one of them out of the other side.`, `shaft ${other.id}`);
      else if (Math.min(...cuts.rounds.map((h) => Math.hypot(from(other).x - h.x, from(other).y - h.y) - h.r), ...cuts.loops.map((face) => besideMotor({ face }, from(other)))) < (other.bearing?.D ?? other.d) / 2 + 1) {
        say('warn', `a hole for the ${it} runs into the one for the shaft of ${other.name}. Turn the ${it}, put it on the other side, or use bigger gears.`, `shaft ${other.id}`);
      }
    }
    if (motor.side === 'top' && mount?.screws?.spots.some((p) => besideMotor(motor, from(p)) < mount.screws.head / 2)) say('warn', `the ${it} covers a screw of the lid. Turn the ${it}, or put it on the other side.`, 'box');
    // The ring of a planetary set that is held stands against this wall.
    const ring = gears.find((g) => g.internal && g.tube && Math.hypot(g.x - shaft.x, g.y - shaft.y) < 1e-6 && (motor.side === 'bottom' ? g.tube.z1 > outer.z1 - wall - 1e-3 : g.tube.z0 < outer.z0 + wall + 1e-3));
    if (ring && !ring.screws?.both && !ring.misfit) {
      const [near, far] = [Math.min, Math.max].map((most) => most(...motor.spots.map((p) => Math.hypot(p.x, p.y))));
      if (far + motor.screw.head / 2 > (ring.geometry.reach ?? ring.geometry.ra) && near - motor.screw.head / 2 < rimRadius(ring.geometry)) {
        say('warn', `the screws of the ${it} come out where ${ring.node.name || ring.id} stands against the wall. Give the ring holes that match the ${it}, and they go through both.`, ring.id);
      } else if (ring.screws && Math.min(...ring.screws.spots.map((p) => besideMotor(motor, p))) < ring.screws.washer / 2) {
        say('warn', `the ${it} covers the nuts of ${ring.node.name || ring.id}. Give the ring holes that match the ${it}, and the same screws hold both.`, ring.id);
      }
    }
  }
  return out;
}

const mm = (value) => `${Number(value.toFixed(1))} mm`;
const N = (value) => Number(value.toPrecision(2));
