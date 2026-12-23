/**
 * The controls for holes and pins, for both pages that have a gear to put them on.
 *
 * Every entry is a card with its own numbers and a way to take it off. Nothing can
 * be typed bigger than it fits, and the hint says what is in the way.
 */

import { el, toast } from './dom.js';
import { section, numberField, chipField, selectField, buttonRow, button } from './widgets.js';
import { fmtNum } from '../format.js';
import {
  biggest, labelOf, suggestHoles, suggestHandle, suggestPin, suggestDowels, pinLength, pinSize, stockOf, dowelTorque, gramsOf, PIN_STOCK, MAX_FEATURES, MAX_COUNT, PIN_PLAY,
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
export function sideChoices({ own, all, room, free, tall, shut, mates }) {
  if (own.length >= MAX_FEATURES) return [];
  return [
    own.some((f) => f.kind === 'hole') ? null : { label: 'Holes to save weight', note: 'As big as they can be, with a rim, a hub and spokes left over.', add: () => suggestHoles(room, all) },
    ...mates.map(({ gear, room: there, clear, gap, long }) => (own.some((f) => f.into === gear.id) || all.some((f) => f.from === gear.id) ? null : {
      label: `Lock to ${gear.node.name || gear.id}`, note: 'Loose pins through the same holes in both, so one drives the other without going through the shaft.',
      add: () => suggestDowels(room, there, { into: gear.id, gap, long, clear, on: all, under: gear.features }),
      why: `There is no place where both gears have room for a pin. Holes that are smaller, or a bigger ${there.outer < room.outer ? gear.node.name || gear.id : 'gear'}, would make some.`,
    })),
    { label: 'Handle', note: 'One thick pin near the edge, to turn it by hand.', add: () => (shut ? null : suggestHandle(room, all, free)), why: shut ? 'A handle has to come out of the box, and this gear is shut in it. Take the box away first, under Gearbox.' : null },
    { label: 'Pin', note: 'One thin pin, for a lever or a rod to follow as the gear goes round.', add: () => suggestPin(room, all, { side: free, tall }) },
    own.some((f) => f.kind === 'hole') ? { label: 'More holes', note: 'Another ring of them.', add: () => suggestHoles(room, all) } : null,
  ].filter(Boolean);
}

/** Put one of those on, or say why not. */
export function putOn(gear, choice, name, onChange) {
  const next = choice.add();
  if (next) onChange([...gear.own, next]);
  else toast(choice.why ?? `There is no room left on ${name} for that. A bigger gear, a smaller shaft hole or smaller holes would make some.`);
}

export function holesSection(gear, { group, name, geometry, width, bore, material, materialFor, onChange, goTo = null }) {
  const { id, own, all, room } = gear;
  const change = (i, values) => onChange(own.map((f, k) => (k === i ? { ...f, ...values } : f)));

  const off = (i, text) => buttonRow([button(text, () => onChange(own.filter((_, k) => k !== i)), { small: true, key: `side-off-${i}` })]);
  const howMany = (f, i) => numberField('How many', f.count, (count) => change(i, { count }), { min: 1, max: MAX_COUNT, step: 1, integer: true, key: `side-n-${i}`, hint: f.count > 1 ? `One every ${fmtNum(360 / f.count, 4)}°.` : null });
  const turnedTo = (f, i) => numberField(f.count > 1 ? 'First one at' : 'Turned to', f.start, (start) => change(i, { start }), {
    min: -360, max: 360, step: 5, unit: '°', key: `side-a-${i}`, info: 'Clockwise from the top, which is where a key slot is.',
  });
  const fromMiddle = (f, i, outer, wide, hint) => numberField('From the middle', f.r, (r) => change(i, { r }), {
    min: 0, max: Math.max(0, Math.floor((outer - wide / 2) * 10) / 10), step: 0.5, unit: 'mm', key: `side-r-${i}`, hint,
  });

  /** Loose pins through this gear and the next. They are part of neither, so this is about the holes and what goes in them. */
  const dowelCard = (f, i) => {
    const p = gear.dowels.find((x) => x.nr === i);
    const mate = gear.mates.find((m) => m.gear.id === f.into);
    const them = f.count > 1 ? 'pins' : 'pin';
    const stock = stockOf(f);
    const title = capital(`${f.count > 1 ? `${f.count} ` : ''}${stock.cut ? '' : 'dowel '}${them} Ø${f.d}`);
    if (!p || p.idle || !mate) {
      return el('div', { class: 'part-card' }, [
        el('p', { class: 'part-card__name', text: `${title}, joining nothing` }),
        el('p', { class: 'field__hint', text: 'The gear they went to is no longer next to this one on the shaft.' }),
        off(i, `Take the ${them} out`),
      ]);
    }
    const other = mate.gear.node.name || mate.gear.id;
    const play = f.play ?? PIN_PLAY;
    const hole = all.find((x) => x.nr === i && x.to);
    const fits = Math.min(biggest(hole, room, all.filter((x) => x !== hole)).d, biggest(hole, mate.room, mate.gear.features.filter((x) => x.from !== id)).d);
    const sizes = stock.sizes.filter((d) => d === f.d || (d + play <= fits + 1e-6 && pinLength({ ...f, d }, mate.long) > 0));
    const { torque, by } = dowelTorque(p, material, materialFor(mate.gear));
    const reaches = `${mm(p.depth)} mm of it in each gear${p.gap > 0.05 ? `, and ${mm(p.gap)} mm across the gap` : ''}.`;
    return el('div', { class: 'part-card' }, [
      el('p', { class: 'part-card__name', text: `${title}${p.length ? ` × ${mm(p.length)}` : ''}, to ${other}` }),
      el('p', { class: 'field__hint', text: `Both gears get Ø${fmtNum(f.d + play, 4)} holes in the same place. The ${them} ${f.count > 1 ? 'are' : 'is'} part of neither, and on the parts list.` }),
      chipField('Made from', Object.values(PIN_STOCK).map((s) => ({ value: s.id, label: s.label, title: s.hint })), stock.id, (id) => change(i, { stock: id, d: pinSize(Math.min(f.d, fits - play), id), length: undefined })),
      el('p', { class: 'field__hint', text: stock.hint }),
      selectField('Diameter', sizes.map((d) => ({ value: String(d), label: `${d} mm` })), String(f.d), (d) => change(i, { d: Number(d), length: stock.cut ? f.length : undefined }), { key: `side-d-${i}`, hint: 'Only sizes that are sold and fit in both gears here.' }),
      stock.cut ? numberField('Length', p.length, (length) => change(i, { length }), {
        min: 1, max: Math.floor(p.long * 10 + 1e-6) / 10, step: 1, unit: 'mm', key: `side-l-${i}`, hint: reaches,
      }) : p.lengths.length ? selectField('Length', [{ value: '', label: `As long as fits, ${p.lengths.at(-1)} mm` }, ...p.lengths.filter((l) => l > p.gap).map((l) => ({ value: String(l), label: `${l} mm` }))],
        p.lengths.includes(f.length) ? String(f.length) : '', (l) => change(i, { length: l ? Number(l) : undefined }), {
          key: `side-l-${i}`, hint: reaches,
        }) : null,
      howMany(f, i),
      fromMiddle(f, i, Math.min(room.outer, mate.room.outer), f.d + play, 'To the middle of the pin, in both gears.'),
      turnedTo(f, i),
      numberField('Play in the holes', play, (v) => change(i, { play: v }), {
        min: 0, max: 5, step: 0.05, unit: 'mm', key: `side-p-${i}`, info: 'About 0.2 mm suits a 3D print. For metal, type 0 and give the fit to whoever makes it.',
        hint: 'Glue them, or press them into one of the gears, or they work their way out.',
      }),
      el('p', { class: 'field__hint', text: `Together they pass on about ${fmtNum(torque, 2)} N·m. After that they ${{ bend: 'bend', shear: 'shear off', crush: 'crush the holes' }[by]}.${by === 'shear' || p.gap < 0.05 ? '' : ' Less gap between the gears makes them stronger.'}` }),
      off(i, `Take the ${them} out`),
    ]);
  };

  const cards = own.map((f, i) => {
    if (f.kind === 'dowel') return dowelCard(f, i);
    const most = biggest(f, room, all.filter((x) => x.from || x.nr !== i));
    const pin = f.kind === 'pin';
    const word = f.count > 1 ? `${f.kind}s` : f.kind;
    return el('div', { class: 'part-card' }, [
      el('p', { class: 'part-card__name', text: capital(labelOf(f)) }),
      numberField('Diameter', f.d, (d) => change(i, { d }), {
        min: 0.5, max: Math.max(0.5, Math.floor(most.d * 100) / 100), step: 0.5, unit: 'mm', key: `side-d-${i}`,
        hint: most.d > 0.5 ? `Up to ${fmtNum(Math.floor(most.d * 10) / 10, 4)} mm here. Then ${f.count > 1 ? 'they meet' : 'it meets'} ${most.by}.` : `There is no room for ${f.count > 1 ? 'them' : 'it'} here: ${most.by} is in the way.`,
      }),
      howMany(f, i),
      fromMiddle(f, i, room.outer, f.d, `To the middle of ${f.count > 1 ? 'each one' : `the ${word}`}.`),
      turnedTo(f, i),
      pin ? numberField('Stands out', f.height, (height) => change(i, { height }), { min: 0.5, max: 500, step: 1, unit: 'mm', key: `side-h-${i}` }) : null,
      pin ? chipField('On the', SIDES, f.side, (side) => change(i, { side })) : null,
      off(i, `Take the ${word} off`),
    ]);
  });

  const guests = all.filter((f) => f.from);
  const about = { width, bore, material };
  const grams = gramsOf(geometry, { ...about, features: all });
  const solid = gramsOf(geometry, about);
  const weight = (g) => (g >= 1000 ? `${fmtNum(g / 1000, 3)} kg` : `${fmtNum(g, 3)} g`);
  return section('Holes and pins', [
    own.length || guests.length ? null : el('p', { class: 'field__hint', text: 'Holes through the side of the gear make it lighter. A pin on it makes a handle. Pins through it and the gear beside it lock the two together.' }),
    ...cards,
    ...guests.map((f) => el('div', { class: 'part-card' }, [
      el('p', { class: 'part-card__name', text: `${capital(labelOf(f))}, for the pins to ${f.toName}` }),
      el('p', { class: 'field__hint', text: `The same holes as in ${f.toName}. Change them there and these follow.` }),
      goTo ? buttonRow([button(`Go to ${f.toName}`, () => goTo(f.from), { small: true, key: `side-go-${f.from}` })]) : null,
    ])),
    buttonRow(sideChoices(gear).map((choice) => button(choice.label, () => putOn(gear, choice, name, onChange), { small: true, title: choice.note, key: `side-add-${choice.label}` }))),
    el('dl', { class: 'dims' }, [
      ['Weighs about', weight(grams)],
      ...(grams < solid * 0.9995 ? [['Saved', `${weight(solid - grams)}, ${Math.round((1 - grams / solid) * 100)}% lighter`]] : grams > solid * 1.0005 ? [['Added', weight(grams - solid)]] : []),
    ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
  ], {
    key: 'holes', group,
    info: 'They turn with the gear, and they are in the 3D files and the DXF. In the DXF the holes are on the layer that is cut, and pins that are part of the gear on one of their own.',
  });
}
