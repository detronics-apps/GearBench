/**
 * The controls for holes and pins, for both pages that have a gear to put them on.
 *
 * Every entry is a card with its own numbers and a way to take it off. Nothing can
 * be typed bigger than it fits, and the hint says what is in the way.
 */

import { el, toast } from './dom.js';
import { section, numberField, chipField, buttonRow, button } from './widgets.js';
import { fmtNum } from '../format.js';
import {
  biggest, labelOf, suggestHoles, suggestHandle, suggestPin, suggestLock, gramsOf, pinTorque, MAX_FEATURES, MAX_COUNT, PIN_PLAY,
} from '../holes.js';

const mm = (v) => fmtNum(Math.round(v * 10) / 10, 5);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const SIDES = [
  { value: 'bottom', label: 'Front', title: 'Towards you in the face-on drawing. The bottom end of the shaft.' },
  { value: 'top', label: 'Back', title: 'Away from you in the face-on drawing. The top end of the shaft.' },
];

/**
 * What can be put on a gear, each with the entry it would add. Also what
 * Interactive offers, so the two can never differ.
 *
 * @param {object} gear from `sideFacts` in js/gearbox.js
 */
export function sideChoices({ id, width, own, all, room, free, mates }) {
  if (own.length >= MAX_FEATURES) return [];
  return [
    own.some((f) => f.kind === 'hole') ? null : { label: 'Holes to save weight', note: 'As big as they can be, with a rim, a hub and spokes left over.', add: () => suggestHoles(room, all) },
    ...mates.map(({ gear, side, room: there, clear }) => (all.some((f) => f.into === gear.id || f.from === gear.id) ? null : {
      label: `Lock to ${gear.node.name || gear.id}`, note: 'Pins on one go into holes in the other, so one drives the other without going through the shaft.',
      add: () => {
        const mine = suggestLock(room, there, { into: gear.id, width: gear.width, clear, side, on: all, under: gear.features });
        if (mine) return mine;
        // A small gear has room for pins where it has none for holes, so try it the other way round.
        const theirs = suggestLock(there, room, { into: id, width, clear, side: side === 'top' ? 'bottom' : 'top', on: gear.features, under: all });
        return theirs && { ...theirs, on: gear };
      },
    })),
    { label: 'Handle', note: 'One thick pin near the edge, to turn it by hand.', add: () => suggestHandle(room, all, free) },
    { label: 'Pin', note: 'One thin pin, for a lever or a rod to follow as the gear goes round.', add: () => suggestPin(room, all, { side: free }) },
    own.some((f) => f.kind === 'hole') ? { label: 'More holes', note: 'Another ring of them.', add: () => suggestHoles(room, all) } : null,
  ].filter(Boolean);
}

/** Put one of those on, or say why not. `onChange(list, id)` has an id when it is another gear's list. */
export function putOn(gear, choice, name, onChange) {
  const { on = null, ...next } = choice.add() ?? {};
  if (on) {
    onChange([...(on.node.features ?? []), next], on.id);
    toast(`The pins are on ${on.node.name || on.id}, because ${name} has the room for the holes.`);
  } else if (next.kind) onChange([...gear.own, next]);
  else toast(`There is no room left on ${name} for that. A bigger gear, a smaller shaft hole or smaller holes would make some.`);
}

export function holesSection(gear, { group, name, geometry, width, bore, material, materialFor, onChange, goTo = null }) {
  const { own, all, room } = gear;
  const change = (i, values) => onChange(own.map((f, k) => (k === i ? { ...f, ...values } : f)));

  const cards = own.map((f, i) => {
    // The same entry as it comes out: a pin that goes into another gear has its gap added.
    const real = all.filter((x) => !x.from)[i] ?? f;
    const others = all.filter((x) => x !== real);
    const most = biggest(real, room, others);
    const pin = f.kind === 'pin';
    const mate = pin && real.into ? gear.mates.find((m) => m.gear.id === real.into) : null;
    const word = f.count > 1 ? `${f.kind}s` : f.kind;
    const grip = mate ? pinTorque(real, material, materialFor(mate.gear)) : null;
    return el('div', { class: 'part-card' }, [
      el('p', { class: 'part-card__name', text: mate ? `${capital(labelOf(real))}, into ${mate.gear.node.name || mate.gear.id}` : capital(labelOf(f)) }),
      numberField('Diameter', f.d, (d) => change(i, { d }), {
        min: 0.5, max: Math.max(0.5, Math.floor(most.d * 100) / 100), step: 0.5, unit: 'mm', key: `side-d-${i}`,
        hint: most.d > 0.5 ? `Up to ${fmtNum(Math.floor(most.d * 10) / 10, 4)} mm here. Then ${f.count > 1 ? 'they meet' : 'it meets'} ${most.by}.` : `There is no room for ${f.count > 1 ? 'them' : 'it'} here: ${most.by} is in the way.`,
      }),
      numberField('How many', f.count, (count) => change(i, { count }), { min: 1, max: MAX_COUNT, step: 1, integer: true, key: `side-n-${i}`, hint: f.count > 1 ? `One every ${fmtNum(360 / f.count, 4)}°.` : null }),
      numberField('From the middle', f.r, (r) => change(i, { r }), {
        min: 0, max: Math.max(0, Math.floor((room.outer - f.d / 2) * 10) / 10), step: 0.5, unit: 'mm', key: `side-r-${i}`,
        hint: `To the middle of ${f.count > 1 ? 'each one' : `the ${word}`}.`,
      }),
      numberField(f.count > 1 ? 'First one at' : 'Turned to', f.start, (start) => change(i, { start }), {
        min: -360, max: 360, step: 5, unit: '°', key: `side-a-${i}`, info: 'Clockwise from the top, which is where a key slot is.',
      }),
      pin ? numberField(mate ? `How far into ${mate.gear.node.name || mate.gear.id}` : 'Stands out', f.height, (height) => change(i, { height }), {
        min: 0.5, max: mate ? mate.gear.width : 500, step: 1, unit: 'mm', key: `side-h-${i}`,
        hint: mate ? `${mm(real.height)} mm long, because there are ${mm(real.gap)} mm between the gears.` : null,
      }) : null,
      pin && !mate ? chipField('On the', SIDES, f.side, (side) => change(i, { side })) : null,
      mate ? numberField('Play in the holes', f.play ?? PIN_PLAY, (play) => change(i, { play }), {
        min: 0, max: 5, step: 0.05, unit: 'mm', key: `side-p-${i}`, hint: `The holes in ${mate.gear.node.name || mate.gear.id} become ${fmtNum(f.d + (f.play ?? PIN_PLAY), 4)} mm.`,
      }) : null,
      mate ? el('p', { class: 'field__hint', text: `Together they pass on about ${fmtNum(grip.torque, 2)} N·m. After that they ${{ bend: 'break off at the foot', shear: 'shear off', crush: 'crush the holes' }[grip.by]}. Less gap between the gears makes them stronger.` }) : null,
      buttonRow([button(`Take the ${word} off`, () => onChange(own.filter((_, k) => k !== i)), { small: true, key: `side-off-${i}` })]),
    ]);
  });

  const guests = all.filter((f) => f.from);
  const about = { width, bore, material };
  const grams = gramsOf(geometry, { ...about, features: all });
  const solid = gramsOf(geometry, about);
  const weight = (g) => (g >= 1000 ? `${fmtNum(g / 1000, 3)} kg` : `${fmtNum(g, 3)} g`);
  return section('Holes and pins', [
    own.length || guests.length ? null : el('p', { class: 'field__hint', text: 'Holes through the side of the gear make it lighter. Pins on it make a handle, or lock it to the gear beside it.' }),
    ...cards,
    ...guests.map((f) => el('div', { class: 'part-card' }, [
      el('p', { class: 'part-card__name', text: `${capital(labelOf(f))}, for the pins of ${f.fromName}` }),
      el('p', { class: 'field__hint', text: 'They follow the pins, so change them there.' }),
      goTo ? buttonRow([button(`Go to ${f.fromName}`, () => goTo(f.from), { small: true, key: `side-go-${f.from}` })]) : null,
    ])),
    buttonRow(sideChoices(gear).map((choice) => button(choice.label, () => putOn(gear, choice, name, onChange), { small: true, title: choice.note, key: `side-add-${choice.label}` }))),
    el('dl', { class: 'dims' }, [
      ['Weighs about', weight(grams)],
      ...(grams < solid * 0.9995 ? [['Saved', `${weight(solid - grams)}, ${Math.round((1 - grams / solid) * 100)}% lighter`]] : grams > solid * 1.0005 ? [['Added', weight(grams - solid)]] : []),
    ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
  ], {
    key: 'holes', group,
    info: 'They turn with the gear, and they are in the 3D files and the DXF. In the DXF the holes are on the layer that is cut, and the pins on one of their own.',
  });
}
