/**
 * The controls for a motor or a servo on the wall, and for the screw holes in the ring of a
 * planetary set, which may be the same ones.
 */

import { el } from './dom.js';
import { section, numberField, selectField, chipField, buttonRow, button, atLeast } from './widgets.js';
import { MOTORS, motorScrews, screwText, wordFor } from '../motor.js';
import { SERVOS } from '../servo.js';
import { ARMS } from '../bore.js';
import { SCREWS } from '../mount.js';
import { shaftLoads, shaftDuty } from '../loads.js';
import { motorOn, setRingHoles, MOST_RING_HOLES } from '../stages.js';
import { fmtNum } from '../format.js';

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 5);

/** Another motor has other sizes. Which way round it goes can stay. */
const swapMotor = (update, shaftId, type) => update((draft) => {
  const { motor, ...rest } = draft.train.shafts?.[shaftId] ?? {};
  draft.train = { ...draft.train, shafts: { ...draft.train.shafts, [shaftId]: { ...rest, ...(type ? { motor: { type, ...(motor?.turn ? { turn: motor.turn } : {}), ...(motor?.angle && SERVOS[type] ? { angle: motor.angle } : {}) } } : {}) } } };
});

/** The shafts a motor can turn: driven, and with a gear fixed to them that has nothing round it. */
export const motorShafts = (box) => box.shafts.filter((s) => s.canMotor);

/** Change the motor of a shaft, or take it off with null. */
export const setMotor = (update, shaftId, values) => update((draft) => {
  const { motor, ...rest } = draft.train.shafts?.[shaftId] ?? {};
  const next = values && { ...motor, ...values };
  for (const key of Object.keys(next ?? {})) if (next[key] === undefined) delete next[key];
  draft.train = { ...draft.train, shafts: { ...draft.train.shafts, [shaftId]: { ...rest, ...(next ? { motor: next } : {}) } } };
});
/**
 * Put one on. On the side where the gear is closest to the wall, because its shaft is not long.
 * Which one: strong enough for what is asked, and otherwise the one most people have.
 */
export const addMotor = (update, box, shaft, type = shaft.torque > MOTORS.nema17.holds ? 'nema23' : 'nema17') => update((draft) => {
  const own = box.gears.filter((g) => shaft.gearIds.includes(g.id));
  const top = Math.min(...own.map((g) => g.z0)) - box.outer.z0 <= box.outer.z1 - Math.max(...own.map((g) => g.z1)) + 1e-6;
  const now = draft.train.shafts?.[shaft.id] ?? {};
  // A planetary set has its own reasons for the side its shaft is on.
  draft.train = { ...draft.train, shafts: { ...draft.train.shafts, [shaft.id]: { ...now, ...(shaft.members.length ? {} : { exit: top ? 'top' : 'bottom' }), motor: { type } } } };
});

const list = (rows) => el('dl', { class: 'dims' }, rows.filter(Boolean).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })]));

/** What there is to say about a servo: how far it turns, its arm, and at Expert everything else that can be measured on it. */
function servoFields({ motor, id }, set) {
  const { servo, screw } = motor;
  const { arm } = servo;
  const size = (label, key, value, options) => numberField(label, value, (v) => set({ [key]: v }), { min: 0, max: 300, step: 0.5, unit: 'mm', key: `servo-${key}-${id}`, ...options });
  const deep = atLeast('expert');
  return [
    numberField('Turns there and back over', servo.angle, (angle) => set({ angle }), {
      min: 5, max: 3600, step: 15, unit: '°', key: `servo-angle-${id}`,
      hint: 'Most servos can do 180°, and some only 120°. How far everything behind it goes follows from this.',
    }),
    ...(atLeast('advanced') ? [
      chipField('Its arm', Object.entries(ARMS).map(([value, label]) => ({ value, label })), arm.shape, (shape) => set({ arm: shape, armLong: undefined }), {
        info: 'The flat piece of plastic on its shaft, also called the horn. Most servos come with a few. The gear gets a hollow in the shape of the one you pick, so the arm turns it.',
      }),
      size(arm.shape === 'round' ? 'Across the arm' : 'Arm, from tip to tip', 'armLong', arm.long, { min: 6, hint: 'Arms are different for every make. Measure the one you have.' }),
      size('From the ears to the arm', 'reach', arm.reach, {
        min: 1, max: 80, info: 'Put the arm on the servo and measure from the top of its ears, the side that will lie against the wall, to the underside of the arm. The gear goes just that far from the outside of the wall.',
      }),
    ] : []),
    ...(deep ? [
      size('Thickness of the arm', 'thick', arm.thick, { min: 0.5, max: 20, step: 0.1 }),
      size('Round the middle of the arm', 'hub', arm.hub, { min: 3, max: 100, info: 'Across the round part in the middle, over the shaft of the servo.' }),
      arm.shape !== 'round' && size('Width of its tips', 'tip', arm.tip, { min: 1, max: 100 }),
      size('Length of the case', 'caseLong', servo.caseLong, { min: 5, info: 'Without the ears. The opening in the wall is 0.4 mm bigger.' }),
      size('Width of the case', 'caseWide', servo.caseWide, { min: 5, max: 150 }),
      size('Case above the ears', 'up', servo.up, { max: 60, info: 'How far the case comes through the wall, from the top of the ears.' }),
      size('Shaft to the middle of the case', 'off', servo.off, { max: 100 }),
      size('Holes in the ears, along the case', 'apart', servo.apart, { min: 6, max: 250 }),
      size('Holes in the ears, across', 'across', servo.across, { max: 140, hint: servo.across ? null : 'One hole in each ear.' }),
      selectField('Size of its screws', SCREWS.filter((s) => s.d <= 10).map(({ d }) => ({ value: d, label: `M${d}` })), screw.d, (d) => set({ screw: Number(d) }), { key: `servo-screw-${id}` }),
      size('Stalls at', 'holds', motor.holds, { min: 0.001, max: 1000, step: 0.01, unit: 'N·m', info: 'The most it can push, and then it stands still. Sellers write it in kg·cm: divide that by 10.2.' }),
      size('Fastest', 'top', servo.top, { min: 0.1, max: 2000, step: 5, unit: 'rpm', info: 'Without anything to move. Sellers write how many seconds it takes for 60°: divide 10 by that.' }),
    ] : []),
  ].filter(Boolean);
}

/** What follows from the sizes of a servo. */
const servoFacts = ({ motor, torque }, box) => list([
  !box.open && ['Opening in the wall', `${mm(motor.servo.caseLong + 0.4)} × ${mm(motor.servo.caseWide + 0.4)} mm`],
  !box.open && ['Bolts', `${motor.spots.length} × M${motor.screw.d}, holes Ø${motor.screw.hole} mm`],
  ['Hollow in the gear', motor.pocket ? `${mm(motor.pocket.depth)} mm deep` : 'none'],
  torque !== null && ['Has to give', `${fmtNum(torque, 3)} N·m`],
  ['Stalls at', `about ${fmtNum(motor.holds, 3)} N·m`],
  ['Fastest', `about ${fmtNum(motor.servo.top, 3)} rpm`],
]);

/** `sideField(shaft)` asks which side it is on: js/ui/tools/train.js has that, because a planetary set decides it for some shafts. */
export function motorSection(model, box, result, update, sideField) {
  const shafts = motorShafts(box);
  if (!shafts.length || (!atLeast('advanced') && !shafts.some((s) => s.motor))) return null;
  const loads = shafts.some((s) => s.motor) ? shaftLoads(model, box, result) : {};
  return section('Motor', shafts.flatMap((shaft) => {
    const { motor, id } = shaft;
    const set = (values) => setMotor(update, id, values);
    const own = motor?.type === 'own';
    // What a servo has to say about itself is above.
    const any = motor && atLeast('advanced');
    const more = any && !motor.servo;
    const size = (label, key, value, options) => numberField(label, value, (v) => set({ [key]: v }), { min: 0, max: 500, step: 0.5, unit: 'mm', key: `motor-${key}-${id}`, ...options });
    const screws = motor && motorScrews(motor, box.wall);
    // The ring goes between, so the screws are longer and on its own row.
    const ring = motor && box.gears.find((g) => g.screws?.both && g.x === shaft.x && g.y === shaft.y);
    const push = motor && shaftDuty(shaft, loads[id]).bearings[0]?.radial;
    return [
      selectField(shafts.length > 1 ? `On ${shaft.name}` : 'Motor', [{ value: '', label: 'None' }, ...Object.entries(MOTORS).map(([value, { label }]) => ({ value, label }))], motor?.type ?? '',
        (type) => (type && !motor ? addMotor(update, box, shaft, type) : swapMotor(update, id, type)), {
          key: `motor-type-${id}`,
          info: 'It is screwed against the outside of the wall and its own shaft goes straight into the first gear. So that gear needs no shaft and no bearings of its own.',
          hint: motor?.servo ? 'It turns to an angle, waits, and comes back. The cases of these are nearly the same whoever makes them, but the arms are not, so measure yours.' : !motor ? 'Without one the shaft comes out of the box, for a handle or a coupling.' : own ? 'Fill in the sizes of the motor you have.' : 'The front of these is the same whoever makes them. The shaft and the length are not, so measure yours.',
        }),
      ...(motor?.servo ? servoFields(shaft, set) : []),
      any && sideField(shaft),
      any && size('Turned round by', 'turn', motor.turn, { min: -360, max: 360, step: 15, unit: '°', hint: motor.servo ? 'At 0 the long end of its case is up.' : 'To get its plug where you can reach it.' }),
      any && motor.servo && servoFacts(shaft, box),
      own && more && size('Circle through the middle of its screws', 'circle', motor.circle, { min: 4, max: 1000 }),
      own && more && numberField('Screws', motor.spots.length, (count) => set({ count }), { min: 1, max: 12, step: 1, integer: true, key: `motor-count-${id}` }),
      own && more && selectField('Size of its screws', SCREWS.filter((s) => s.d <= 10).map(({ d }) => ({ value: d, label: `M${d}` })), motor.screw.d, (d) => set({ screw: Number(d) }), { key: `motor-screw-${id}` }),
      own && more && size('Rim round its shaft', 'pilot', motor.pilot, { info: 'Most motors have a low round rim there that drops into a hole and puts the motor exactly in the middle. Measure across it. No rim: fill in the thickness of the shaft.' }),
      more && size('Thickness of its shaft', 'd', motor.d, { min: 1, max: 100 }),
      more && size('Length of its shaft', 'long', motor.long, { min: 2, info: 'From the face of the motor to the tip.' }),
      more && size('Flat side of its shaft', 'flat', motor.flat, {
        max: 100, step: 0.1, hint: motor.flat ? 'Measured from the flat to the other side.' : 'It is round. If yours has a flat side, measure from the flat to the other side.',
        info: 'With a flat the hole in the gear gets one too, and it cannot slip. On a round shaft it has to be glued or held with a grub screw.',
      }),
      more && list([
        !box.open && !ring && ['Screws', `${screws.count} × ${screwText(screws, box.wall)}`],
        ring && ['Screws', `the same as those of ${ring.node.name}`],
        !box.open && ['Holes for them', `Ø${motor.screw.hole} mm`],
        !box.open && ['Big hole in the middle', `Ø${mm(motor.hole)} mm`],
        shaft.torque !== null && ['Has to give', `${fmtNum(shaft.torque, 3)} N·m`],
        motor.holds && ['Holds, standing still', `about ${motor.holds} N·m`],
        push > 0.05 && ['Pushed sideways with', `${fmtNum(push, 3)} N`],
      ]),
      more && push > 0.05 && el('p', { class: 'field__hint', text: 'How much sideways push its bearings take is in the datasheet of your motor. It is less the further out the gear is.' }),
      motor && buttonRow([button(`Take the ${wordFor(motor)} off`, () => set(null), { small: true, key: `motor-off-${id}` })]),
    ];
  }).filter(Boolean), { key: 'motor', group: 'train', info: 'A motor on the outside of the box, instead of a shaft that sticks out of it.' });
}

/** Screw holes in the ring of a set. Only one that stands still can be screwed to something. */
export function ringHoleFields(model, set, box, update) {
  if (!(model.grounds ?? []).includes(`${set.id}.ring`)) return [];
  const { screws, misfit } = box.gears.find((g) => g.id === `${set.id}.ring`) ?? {};
  const main = screws ?? box.gears.find((g) => g.screws && g.set !== set.id && g.member === 'ring' && box.gears.find((o) => o.id === `${set.id}.ring`)?.within === g.id)?.screws;
  const motor = motorOn(model, set);
  const asked = main || misfit ? (misfit || main.motor ? 'motor' : main.d) : 0;
  const put = (ringHoles) => update((draft) => { draft.train = setRingHoles(draft.train, set.id, ringHoles); });
  return [
    selectField('Holes to screw the ring on', [
      { value: 0, label: 'None' }, ...(motor || asked === 'motor' ? [{ value: 'motor', label: 'The same as the motor' }] : []), ...SCREWS.filter((s) => s.d <= 10).map(({ d }) => ({ value: d, label: `For M${d}` })),
    ], asked, (value) => put(value === 'motor' ? { motor: true, d: motor?.screw.d ?? 3, count: 4 } : Number(value) ? { d: Number(value), count: main?.count || 4 } : null), {
      key: 'ring-holes', info: 'Straight through the rim, from one side to the other. The rim gets thicker if they need it. The ring is held, so something has to stop it from turning, and this does.',
      hint: asked === 'motor' ? 'One set of screws goes through the ring and the wall and into the motor, and holds all three together.' : asked ? null : 'Without them it has to be glued, pressed in or printed as one part with the box.',
    }),
    main && !main.motor && numberField('How many', main.count, (count) => put({ d: main.d, count }), { min: 2, max: MOST_RING_HOLES, step: 1, integer: true, key: 'ring-hole-count' }),
    main && list([
      ['Holes in the ring', `${main.count} × Ø${main.hole} mm, ${mm(Math.hypot(main.spots[0].x, main.spots[0].y))} mm from the middle`],
      ['Screws', main.length ? `M${main.d} × ${main.length} mm${main.nut ? ', with a nut' : ''}` : `M${main.d}`],
    ]),
  ].filter(Boolean);
}
