/**
 * A servo in the place of a motor: a small motor with gears in a box, that turns to an
 * angle and waits there. Pure.
 *
 * It is not held like a motor. Its case goes through an opening in the wall until its two
 * ears lie against the outside, and bolts go through those. On its shaft sits a flat plastic
 * arm, the horn. The gear has a hollow in the shape of that arm, so the arm turns it, and a
 * hole in the middle for the screw that holds the arm on.
 *
 * It cannot go round and round, so everything behind it goes back and forth. How far is a
 * matter of its angle: see `servoOn` in js/rack.js.
 */

import { ARMS, resolveBore } from './bore.js';
import { screwOf } from './mount.js';
import { gearOnShaft } from './shaft.js';

/**
 * One make of the two sizes nearly every servo comes in, mm, N·m and rpm, off the maker's
 * drawings. Heights are from the side of the ears that lies against the wall: `up` to the
 * top of the case, `boss` how thick the round part on that is and `bossUp` how high, `body`
 * the other way, and `reach` to the near side of the arm. `off` is from the shaft to the
 * middle of the case, `apart` and `across` between the holes in the ears. `holds` is where
 * it stalls and `top` how fast it is without a load, both at 6 V.
 *
 * The cases are alike whoever makes them. The arms are not at all, so those want measuring.
 */
export const SERVOS = Object.freeze({
  // FEETECH FS90. Its arm is not on the drawing: this one is in between the two smallest of Hitec.
  servo9: {
    label: 'Micro servo, 9 g', caseLong: 23.2, caseWide: 12.5, off: 5.5, up: 4.2, boss: 11.8, bossUp: 8.5, body: 18.8, apart: 27, across: 0, screw: 2, d: 4.8,
    arms: { two: 32, four: 32, round: 20 }, hub: 7, tip: 4, thick: 1.5, reach: 11.5, hole: 5, holds: 0.147, top: 100,
  },
  // FEETECH FS5103B, with the arms of Hitec: R-I25 with two and R-O25 round.
  servo40: {
    label: 'Standard servo', caseLong: 40.2, caseWide: 20.2, off: 10.05, up: 8.7, boss: 0, bossUp: 0, body: 28.6, apart: 49.5, across: 10, screw: 4, d: 5.9,
    arms: { two: 35, four: 35, round: 24 }, hub: 9, tip: 6, thick: 2, reach: 13.3, hole: 7, holds: 0.314, top: 80,
  },
});

/** What may be typed in, and between what. */
const LIMITS = {
  angle: [5, 3600], armLong: [6, 300], hub: [3, 100], tip: [1, 100], thick: [0.5, 20], reach: [1, 80],
  caseLong: [5, 200], caseWide: [5, 150], off: [0, 100], up: [0, 60], apart: [6, 250], across: [0, 140], holds: [0.001, 1000], top: [0.1, 2000],
};
/** How thick its ears are drawn. */
const EARS = 2.6;
/** How much wider the opening is than the case, all round. */
const PLAY = 0.2;

/** What a file or a link says about a servo, held to what can be drawn. */
export const servoFrom = (raw, { within }) => ({
  ...(Object.hasOwn(ARMS, raw.arm) ? { arm: raw.arm } : {}),
  ...Object.fromEntries(Object.entries(LIMITS).map(([key, [low, high]]) => [key, within(raw[key], low, high, null)]).filter(([, value]) => value !== null)),
  ...(raw.screw !== undefined ? { screw: screwOf(within(raw.screw, 2, 10, 3)).d } : {}),
});

const rect = (wide, long, y = 0) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => ({ x: (a * wide) / 2, y: y + (b * long) / 2 }));

/** A servo with every size filled in, seen from its shaft and with its case up. In the form of `motorOf` in js/motor.js, and `servo` on top of that. */
export function servoOf(setting) {
  const base = SERVOS[setting.type];
  const pick = (key) => setting[key] ?? base[key];
  const shape = Object.hasOwn(ARMS, setting.arm) ? setting.arm : 'two';
  const long = setting.armLong ?? base.arms[shape];
  const hub = Math.min(pick('hub'), long);
  const [caseLong, caseWide, up, thick, reach] = ['caseLong', 'caseWide', 'up', 'thick', 'reach'].map(pick);
  // Its shaft comes out of its case, so it cannot be further from the middle than the end of that.
  const off = Math.min(pick('off'), caseLong / 2);
  const screw = screwOf(pick('screw'));
  // The holes are in the ears, so they are past the case however short somebody says they are apart.
  const [apart, across] = [Math.max(pick('apart'), caseLong + screw.hole), pick('across')];
  const wide = Math.max(caseWide, across + screw.hole + 1);
  const a = ((setting.turn ?? 0) * Math.PI) / 180;
  const turned = ({ x, y }) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  const spots = [-1, 1].flatMap((s) => (across > screw.hole ? [-1, 1] : [0]).map((t) => ({ x: (t * across) / 2, y: off + (s * apart) / 2 })));
  return {
    type: setting.type, label: base.label, name: base.label, turn: setting.turn ?? 0,
    d: base.d, long: reach + thick, flat: 0, flatLong: reach + thick,
    pilot: base.boss, high: Math.max(up, base.bossUp), hole: caseWide + 2 * PLAY, body: base.body, holds: pick('holds'),
    screw, deep: null, spots: spots.map(turned), face: rect(wide, apart + screw.hole + 1, off).map(turned), middle: turned({ x: 0, y: off }), circle: null, across: caseWide,
    servo: {
      angle: setting.angle ?? 180, top: pick('top'), apart, across, caseLong, caseWide, off, up,
      case: rect(caseWide, caseLong, off).map(turned), window: rect(caseWide + 2 * PLAY, caseLong + 2 * PLAY, off).map(turned),
      arm: { shape, long, hub, tip: Math.min(pick('tip'), hub), thick, reach, hole: Math.max(1, Math.min(base.hole, hub - 1)) },
    },
  };
}

/**
 * The hollow for the arm in one gear, and how long the arm may be in it. Nothing if even the
 * middle of the arm is too big. `room` is the radius there is and `width` that of the gear.
 */
export function pocketIn({ side, servo: { arm } }, { r, width }) {
  const most = 2 * Math.min(r - 1, r * 0.95);
  if (most < arm.hub + 1 || width < arm.thick + 0.6) return null;
  const { shape, hub, tip, thick, hole } = arm;
  return { side, depth: thick, shape, long: Math.min(arm.long, most), hub, tip, hole };
}

/** The shaft of a servo with what is on it. As `layMotor` in js/motor.js, which calls this. */
export function layServo(shaft, gears, { open }) {
  const { motor, name } = shaft;
  const { servo, side, high, long, d, body } = motor;
  const { arm } = servo;
  const down = side === 'bottom';
  const face = down ? shaft.z1 : shaft.z0;
  const span = (a, b) => (down ? { z0: face - b, z1: face - a } : { z0: face + a, z1: face + b });
  const near = (g) => (down ? face - g.z1 : g.z0 - face);
  const on = gears.find((g) => g.id === motor.on);
  const pocket = on?.bore.pocket ?? null;

  // Its own shaft is inside the middle of the arm from the top of the case on.
  const from = Math.min(high, arm.reach);
  const steps = [{ kind: 'motor', ...span(0, from), d }, { kind: 'arm', ...span(from, long), d: arm.hub }].sort((a, b) => a.z0 - b.z0);
  const parts = [
    { kind: 'motor', side, ...span(-body, servo.up), d, D: motor.across, motor, ears: span(-Math.min(EARS, body / 2), 0) },
    { kind: 'arm', ...span(arm.reach, long), d: arm.hub, D: pocket?.long ?? arm.long, arm: { ...arm, long: pocket?.long ?? arm.long } },
    ...gears.flatMap((g) => gearOnShaft(g, { d: arm.hole, bore: g.held ? resolveBore(g.bore) : null, body: d })),
  ].sort((a, b) => a.z0 + a.z1 - b.z0 - b.z1);
  parts.forEach((part, i) => { part.n = i + 1; });

  const problems = [];
  const say = (level, text) => problems.push({ level, text: `${name}: ${text}` });
  const T = shaft.torque || 0;
  const away = near(on);
  const width = on.z1 - on.z0;
  if (!on.held) say('warn', `there is no hollow for the arm of the servo in the back of ${on.name}. Screw the arm flat against it, or put the servo on a gear with its teeth on the outside.`);
  else if (width < arm.thick + 0.6) say('warn', `${on.name} is ${mm(width)} wide and the arm of the servo is ${mm(arm.thick)} thick, so there is no room for a hollow in it. Make the gear wider.`);
  else if (!pocket) say('warn', `${on.name} is too small for the arm of the servo: the middle of that is already Ø${mm(arm.hub)}. Use a bigger gear, or bigger teeth.`);
  else if (pocket.long < arm.long - 0.05) say('info', `the arm of the servo is ${mm(arm.long)} long and ${on.name} has room for ${mm(Math.floor(pocket.long * 10) / 10)}. Cut the arm to that, or use a bigger gear.`);
  if (on.held && away > arm.reach + 0.05) say('warn', `the arm of the servo is ${mm(arm.reach)} from its ears and ${on.name} is ${mm(away)} from them, so the gear does not sit on the arm. Use a thinner wall or less gap${gears.length > 1 ? '' : ', or put the servo on the other side'}.`);
  if (away < high + 0.3) say('warn', `the case of the servo comes ${mm(high)} above its ears, and ${on.name} is only ${mm(away)} from them. They rub. Look at how far the arm is from the ears, under Motor.`);
  if (T > motor.holds) say('warn', `this asks for ${N(T)} N·m, and a servo like this stalls at about ${N(motor.holds)}. Use a stronger one, or let it turn slower through more reduction.`);
  else if (T > motor.holds / 3 + 1e-9) say('warn', `this asks for ${N(T)} N·m. A servo like this stalls at about ${N(motor.holds)}, and gets too hot if it has to give more than a third of that for long. Use a stronger one, or more reduction.`);
  if (Math.abs(shaft.rpm ?? 0) > servo.top) say('warn', `a servo like this turns at most ${N(servo.top)} rpm, without anything to move, and this asks for ${N(Math.abs(shaft.rpm))}.`);

  return {
    steps, cuts: [], parts, keys: [], grips: [], problems, stop: 'none', body: d, seat: d, spline: null, hex: null, flat: null, fixed: side, near: away,
    screws: { ...motor.screw, count: motor.spots.length, length: null, through: true, most: 0 },
    z0: steps[0].z0, z1: steps.at(-1).z1, length: long, thickest: arm.hub,
    order: [
      'Let the servo turn to the middle of its travel first, with a servo tester or with whatever is going to drive it, and leave it there.',
      ...(pocket ? [`${pocket.long < arm.long - 0.05 ? `Cut the arm to ${mm(Math.floor(pocket.long * 10) / 10)}. ` : ''}Press it into the hollow in ${on.name}. Fix it there with the small screws that came with it, or with a drop of glue.`] : []),
      open ? 'Fix the servo to something. There is no box to screw it to.'
        : `Put the servo through the opening in the wall from the outside, until its ears lie against the wall. Put ${motor.spots.length} M${motor.screw.d} bolts through both, with the nuts on the outside.`,
      `Turn everything that ${on.name} moves half-way. Then push ${on.name} on to the servo with its arm, and put the screw of the arm in through the hole in the middle.`,
    ],
  };
}

const mm = (value) => `${Number(value.toFixed(1))} mm`;
const N = (value) => Number(value.toPrecision(2));
