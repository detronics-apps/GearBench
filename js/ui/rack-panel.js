/**
 * Everything the gear train page says about its racks: the panel to change one,
 * the numbers at the top, and why it works.
 */

import { el } from './dom.js';
import { section, numberField, sliderField, selectField, chipField, buttonRow, button, stat, atLeast } from './widgets.js';
import { nodeById } from '../train.js';
import { updateRack, removeRack, addRack, strokeOf, turnsPerStroke, setServoTravel, TRAVEL, RACK_TEETH, RAMP, HOLES_AT, MOST_HOLES } from '../rack.js';
import { SCREWS } from '../mount.js';
import { workOut } from '../bench.js';
import { fmtNum } from '../format.js';
import { note } from './moments.js';
import { rackSwings } from './swing-panel.js';

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 5);
const turnsOf = (n) => `${fmtNum(n, 3)} ${Math.abs(n - 1) < 0.005 ? 'turn' : 'turns'}`;
const nameOf = (model, id) => nodeById(model, id)?.name || id;

/** Put a rack on a gear, on the first side of it where nothing is in the way. */
export function addRackTo(update, parent) {
  note('add');
  update((draft) => {
    const { model, id } = addRack(draft.train, parent);
    if (!id) return;
    const wrong = (angle) => workOut(updateRack(model, id, { angle })).problems.filter((p) => p.level === 'error').length;
    const [best] = [270, 90, 180, 0, 225, 315, 135, 45].map((angle) => ({ angle, n: wrong(angle) })).sort((a, b) => a.n - b.n);
    draft.train = updateRack(model, id, { angle: best.angle });
    draft.selectedId = id;
  });
}

export function takeRackOff(update, rack) {
  update((draft) => { draft.train = removeRack(draft.train, rack.id); draft.selectedId = rack.parent; });
}

/** `rack` is an entry of `box.racks`. */
export function rackSection(model, rack, result, force, update) {
  const { place, id, parent } = rack;
  const set = (values) => update((draft) => { draft.train = updateRack(draft.train, id, values); });
  const stroke = strokeOf(model, result.speeds);
  const own = stroke?.racks.find((r) => r.id === id);
  const { holes } = place;
  const drill = (values) => set({ holes: { d: 4, count: 2, at: 'all', ...rack.holes, ...values } });
  // Missing teeth bring this one back, so they say how far it goes.
  const swings = rackSwings(model, rack);
  const facts = [
    swings && ['Travel', `${mm(place.travel)} mm`],
    (swings || stroke?.servo) && ['Teeth', `${place.teeth}, of which ${place.spare} at each end are spare`],
    ['Length', `${mm(place.length)} mm`],
    ['Room it needs, end to end', `${mm(place.reach * 2)} mm`],
    [`For every turn of ${nameOf(model, parent)}`, `${mm(place.perTurn)} mm`],
    own?.turns && [`Turns of ${nameOf(model, parent)} in one stroke`, fmtNum(own.turns, 3)],
    own?.speed && ['Speed', `${fmtNum(own.speed, 3)} mm/s`],
    ...(atLeast('advanced') ? [
      ['Height, back to tooth tip', `${mm(place.height)} mm`],
      ['Width', `${mm(rack.width)} mm, the same as its gear`],
      holes?.step && ['From one hole to the next', `${mm(holes.step)} mm`],
      ['From the middle of the gear to its pitch line', `${mm(place.ref)} mm`],
      Number.isFinite(force) && force > 0 && ['Pushes with', `${fmtNum(force, 3)} N`],
    ] : []),
  ].filter(Boolean);

  return section(`Selected — ${rack.name}`, [
    atLeast('advanced') && el('div', { class: 'field' }, [
      el('div', { class: 'field__label', text: 'Name' }),
      el('input', { class: 'input', type: 'text', value: rack.name, style: { fontFamily: 'var(--font)' }, on: { change: (event) => set({ name: event.target.value.slice(0, 28) || id }) } }),
    ]),
    swings && el('p', { class: 'field__hint', text: 'How far it goes follows from the teeth that are left on the gears that push it. Change that under Back and forth.' }),
    !swings && numberField('Travel', Math.round(place.travel * 100) / 100, (travel) => (stroke?.servo ? update((draft) => { draft.train = setServoTravel(draft.train, rack, travel); }) : set({ travel })), {
      min: TRAVEL[0], max: TRAVEL[1], step: 5, unit: 'mm', key: 'rack-travel',
      info: 'How far it goes from one end to the other. It may take many turns of the gear. Choose this and the number of teeth follows.',
      hint: stroke?.servo ? `For this the servo turns ${fmtNum(stroke.servo.angle, 4)}°. The two go together, so you can change either.` : own && own.moves < own.travel * 0.999 ? `It gets ${mm(own.moves)} mm, because ${stroke.racks.find((r) => r.id === stroke.limit).name} is at its end first and everything turns round together.` : null,
    }),
    !swings && !stroke?.servo && numberField('Teeth', place.teeth, (teeth) => set({ teeth }), {
      min: RACK_TEETH[0], max: RACK_TEETH[1], step: 1, integer: true, key: 'rack-teeth',
      hint: `${place.spare} of them at each end are spare, so it cannot run off.`,
      info: 'Choose this instead and the travel follows. The teeth are as big as those of its gear, or they would not fit.',
    }),
    sliderField(`Where it sits on ${nameOf(model, parent)}`, ((rack.angle % 360) + 360) % 360, (angle) => set({ angle }), {
      min: 0, max: 355, step: 5, format: (v) => `${v}°`, key: 'rack-angle',
      info: '0° is to the right of the gear, 90° above it, 180° to the left and 270° below. The rack always slides square to that.',
    }),
    atLeast('advanced') && chipField('Its ends', [
      { value: 'open', label: 'Open', title: 'Teeth right to the end, so it can slide out' },
      { value: 'solid', label: 'Solid', title: 'A block at each end that the gear cannot get past' },
    ], place.block ? 'solid' : 'open', (value) => set({ solid: value === 'solid' || undefined }), {
      info: 'If the motor does not stop in time, a block at the end keeps the rack from running off its gear. It is there for when something goes wrong. A switch is still what stops it every time.',
    }),
    atLeast('advanced') && selectField('Holes to screw something on', [{ value: 0, label: 'None' }, ...SCREWS.map(({ d }) => ({ value: d, label: `For M${d}` }))], holes?.d ?? 0,
      (d) => (Number(d) ? drill({ d: Number(d) }) : set({ holes: undefined })), {
        key: 'rack-holes', info: 'Straight through from side to side, behind the teeth: for the finger of a gripper, a table or a switch. For big screws the rack gets thicker there.',
        hint: holes ? 'Keep whatever you screw on outside the box. The rack only just fits through the wall.' : null,
      }),
    atLeast('advanced') && holes && numberField('How many holes', rack.holes.count, (count) => drill({ count }), { min: 1, max: MOST_HOLES, step: 1, integer: true, key: 'rack-hole-count' }),
    atLeast('advanced') && holes && chipField('Where', Object.entries(HOLES_AT).map(([value, label]) => ({ value, label })), rack.holes.at, (at) => drill({ at })),
    el('dl', { class: 'dims' }, facts.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
    buttonRow([
      button(`Go to ${nameOf(model, parent)}`, () => update((draft) => { draft.selectedId = parent; }), { small: true, key: 'rack-gear' }),
      button('Take it off', () => takeRackOff(update, rack), { small: true, key: 'rack-off' }),
    ]),
  ].filter(Boolean), { key: 'rack', group: 'train', info: 'A rack is a gear rolled out straight, so it slides where a gear would turn. It has the teeth, the width and the material of the gear that moves it.' });
}

/** The two numbers a train with a rack is about. */
export function rackStats(model, result) {
  const stroke = strokeOf(model, result.speeds);
  if (!stroke) return [];
  const least = stroke.racks.find((r) => r.id === stroke.limit);
  const input = result.bodies.find((b) => b.id === result.referenceId);
  const { servo } = stroke;
  return [
    servo && stat('The servo turns', fmtNum(servo.angle, 4), { note: '° there and back', info: 'It stops at both ends by itself, and everything it moves goes back and forth with it. Change the angle under Motor.' }),
    least &&
    stat('Travel', mm(least.travel), {
      note: `mm · ${least.name} · ${fmtNum(least.speed, 3)} mm/s`,
      info: servo ? 'How far the rack slides while the servo goes from one end to the other.' : 'How far the rack slides before it has to come back. With more than one rack this is the one that is at its end first.',
    }),
    stat('One way takes', fmtNum(stroke.seconds, 3), {
      note: `s${input ? ` · ${turnsOf(turnsPerStroke(stroke, input.rpm))} of ${input.label}` : ''}`,
      info: `Slowing down and speeding up again are in it: ${Math.round(RAMP * 100)}% on top of the time at full speed. After that everything turns the other way, the ${servo ? 'servo' : 'motor'} as well.`,
    }),
  ].filter(Boolean);
}

export function rackPanels(model, box, result, picked) {
  const rack = picked ?? box.racks[0];
  if (!rack) return [];
  const { place, parent } = rack;
  const { geometry: g } = place;
  const stroke = strokeOf(model, result.speeds);
  return [{
    level: 'simple',
    title: 'From round to straight',
    plain: [
      'Make a gear bigger and bigger and its rim gets flatter and flatter. A rack is where that ends: a gear so big that its rim is a straight line. So it does not turn, it slides, just as far as the rim of its gear moves.',
      stroke?.servo ? 'But a straight line has an end. Before the last tooth is reached the gear has to stop and turn back. That is just what a servo does: it turns to the angle it is told, waits there, and comes back when it is told to.'
        : stroke ? 'But a straight line has an end. Before the last tooth is reached the gear has to stop and turn back. That is why this whole train goes back and forth, and why a real one needs a motor that can turn both ways and something that says when, such as a switch at each end.'
        : 'But a straight line has an end. Before the last tooth is reached the gear has to stop and turn back. Here gears with missing teeth see to that, so the motor can just keep turning one way.',
    ],
    formula: 'travel for one turn = π · m · z\n\n  m  module, mm\n  z  teeth on the gear, not on the rack',
    worked: [
      `${nameOf(model, parent)}: π × ${fmtNum(g.m, 4)} × ${g.z} = ${mm(place.perTurn)} mm a turn`,
      `${rack.name} travels ${mm(place.travel)} mm, and that is ${turnsOf(place.travel / place.perTurn)}`,
      `Teeth: ${mm(place.travel)} / ${mm(place.pitch)} = ${Math.ceil(place.travel / place.pitch - 1e-6)}, and ${place.spare} spare at each end makes ${place.teeth}`,
      ...(stroke ? [`One way at full speed: ${fmtNum(stroke.full, 3)} s, with the slowing down ${fmtNum(stroke.seconds, 3)} s`] : []),
    ].join('\n'),
  }, {
    level: 'advanced',
    title: 'Why the teeth of a rack are straight',
    plain: [
      'The curve on the side of a gear tooth is an involute, and it gets straighter as the gear gets bigger. On a rack it is simply a flat side, leaning over by the pressure angle.',
      'It also works the other way round: a rack of hard steel, moved along a turning blank, cuts the right curve into it by itself. That is how many gears are made, and why the size of a tooth is still given by the rack that would cut it.',
    ],
    formula: 'tooth to tooth = π · m\nside of the tooth leans over by α',
    worked: `m = ${fmtNum(g.m, 4)}, so ${mm(place.pitch)} mm from tooth to tooth, and the sides lean ${fmtNum(g.alphaDeg, 4)}°`,
  }];
}
