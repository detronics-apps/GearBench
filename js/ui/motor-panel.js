/**
 * The controls for a motor on the wall, and for the screw holes in the ring of a
 * planetary set, which may be the same ones.
 */

import { el } from './dom.js';
import { section, numberField, selectField, buttonRow, button, atLeast } from './widgets.js';
import { MOTORS, motorScrews, screwText } from '../motor.js';
import { SCREWS } from '../mount.js';
import { shaftLoads, shaftDuty } from '../loads.js';
import { motorOn, setRingHoles, MOST_RING_HOLES } from '../stages.js';
import { fmtNum } from '../format.js';

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 5);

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

/** `sideField(shaft)` asks which side it is on: js/ui/tools/train.js has that, because a planetary set decides it for some shafts. */
export function motorSection(model, box, result, update, sideField) {
  const shafts = motorShafts(box);
  if (!shafts.length || (!atLeast('advanced') && !shafts.some((s) => s.motor))) return null;
  const loads = shafts.some((s) => s.motor) ? shaftLoads(model, box, result) : {};
  return section('Motor', shafts.flatMap((shaft) => {
    const { motor, id } = shaft;
    const set = (values) => setMotor(update, id, values);
    const own = motor?.type === 'own';
    const more = motor && atLeast('advanced');
    const size = (label, key, value, options) => numberField(label, value, (v) => set({ [key]: v }), { min: 0, max: 500, step: 0.5, unit: 'mm', key: `motor-${key}-${id}`, ...options });
    const screws = motor && motorScrews(motor, box.wall);
    // The ring goes between, so the screws are longer and on its own row.
    const ring = motor && box.gears.find((g) => g.screws?.both && g.x === shaft.x && g.y === shaft.y);
    const push = motor && shaftDuty(shaft, loads[id]).bearings[0]?.radial;
    return [
      selectField(shafts.length > 1 ? `On ${shaft.name}` : 'Motor', [{ value: '', label: 'None' }, ...Object.entries(MOTORS).map(([value, { label }]) => ({ value, label }))], motor?.type ?? '',
        // Another motor has other sizes. Which way round it goes can stay.
        (type) => (type && !motor ? addMotor(update, box, shaft, type) : setMotor(update, id, type ? { type, d: undefined, long: undefined, flat: undefined, pilot: undefined, circle: undefined, count: undefined, screw: undefined } : null)), {
          key: `motor-type-${id}`,
          info: 'It is screwed against the outside of the wall and its own shaft goes straight into the first gear. So that gear needs no shaft and no bearings of its own.',
          hint: !motor ? 'Without one the shaft comes out of the box, for a handle or a coupling.' : own ? 'Fill in the sizes of the motor you have.' : 'The front of these is the same whoever makes them. The shaft and the length are not, so measure yours.',
        }),
      more && sideField(shaft),
      more && size('Turned round by', 'turn', motor.turn, { min: -360, max: 360, step: 15, unit: '°', hint: 'To get its plug where you can reach it.' }),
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
      motor && buttonRow([button('Take the motor off', () => set(null), { small: true, key: `motor-off-${id}` })]),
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
