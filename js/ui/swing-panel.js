/**
 * Everything the gear train page says about gears that miss teeth: the ways to make a
 * motor that only turns one way move something there and back, the numbers at the top,
 * and why it works. The sums are in js/halves.js.
 */

import { el } from './dom.js';
import { section, numberField, selectField, buttonRow, button, stat, atLeast } from './widgets.js';
import { nodeById, missesTeeth, teethOf } from '../train.js';
import { partById } from '../stages.js';
import { WAYS, wayOf, addWay, removeWay, setLeft, movesOf, swungBy, turnsPerMove, lineUp } from '../halves.js';
import { racksOf, rackSpec } from '../rack.js';
import { workOut } from '../bench.js';
import { fmtNum } from '../format.js';
import { note } from './moments.js';

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 5);
const nameOf = (model, id) => nodeById(model, id)?.name || id;
const turnsOf = (n) => `${fmtNum(n, 3)} of a turn`;

/** The gears that the bench put in for it, which would be nothing without the others. Those you made yourself are yours to change one by one. */
export const inWay = (model, id) => !!nodeById(model, id)?.way && !!wayOf(model);

/** Choose one of the ways, another one, or none. */
export function putWay(update, way) {
  if (way) note('add');
  update((draft) => {
    takeWayOut(draft);
    if (way) draft.train = addWay(draft.train, way, (model) => workOut(model).problems.filter((p) => p.level !== 'info').length);
  });
}
/** One of the gears for it is nothing without the others, so they go together. */
export function takeWayOut(draft) {
  draft.train = removeWay(draft.train);
  if (!nodeById(draft.train, draft.gearOf)) draft.gearOf = null;
  if (!partById(draft.train, draft.shaftOf)) draft.shaftOf = null;
  if (draft.selectedId && draft.selectedId !== 'box' && !partById(draft.train, draft.selectedId) && !racksOf(draft.train).some((r) => r.id === draft.selectedId)) draft.selectedId = draft.train.nodes[0].id;
}

/** What there is to say about the way it moves, or null if nothing goes back and forth by missing teeth. */
export function swingOf(model, layout, result) {
  const way = wayOf(model);
  const move = way && movesOf(model, layout, result.speeds).find((m) => m.swings);
  if (!move) return null;
  const rpm = Math.abs(result.speeds[way.middle] ?? 0);
  return {
    ...way, move, works: !move.error && move.seconds > 0, rpm,
    turns: move.seconds ? turnsPerMove(move, rpm) : 0, times: move.cycle ? (60 * move.beats) / move.cycle : 0,
    still: move.busy ? 1 - move.busy.reduce((sum, b) => sum + b, 0) / move.cycle : 0,
    racks: racksOf(model).filter((r) => move.ids.includes(r.parent)).map((r) => ({ name: r.name, travel: turnsPerMove(move, result.speeds[r.parent]) * rackSpec(model, r).perTurn })),
  };
}

/** Is there something to put it in front of, and does nothing miss teeth yet? */
export const canSwing = (model) => Object.values(model.drives ?? {}).some(Number) && !model.nodes.some(missesTeeth);

export function swingSection(model, layout, result, update) {
  const swing = swingOf(model, layout, result);
  if (!swing && (!atLeast('advanced') || !canSwing(model))) return null;
  const { move } = swing ?? {};
  const [first, second] = swing?.halves ?? [];
  const own = swing?.halves.some((id) => nodeById(model, id).gone);
  const facts = swing?.works ? [
    [nameOf(model, swing.middle), `${turnsOf(swing.turns)} there and back`],
    ...swing.racks.map((r) => [r.name, `${mm(r.travel)} mm there and back`]),
    ['Times a minute', fmtNum(swing.times, 3)],
    ...(atLeast('advanced') ? [
      ['Speed there', `${fmtNum(swing.rpm, 3)} rpm`],
      ['Speed back', `${fmtNum(swing.rpm * move.back, 3)} rpm`],
      ['Stands still', `${Math.round(swing.still * 100)}% of the time`],
    ] : []),
  ] : [];
  return section('Back and forth', [
    selectField('With gears that miss teeth', [{ value: '', label: 'No' }, ...Object.entries(WAYS).map(([value, { label }]) => ({ value, label }))], swing?.way ?? '', (way) => putWay(update, way || null), {
      key: 'swing-way', hint: swing ? WAYS[swing.way].detail : 'The motor keeps turning one way, and what it turns now goes there and back. The gears for it are put in between.',
      info: 'A gear with only a part of its teeth pushes for a while and then lets go. Two of those in turn, one each way, turn something there and back again.',
    }),
    swing && numberField(second ? `Teeth left on ${nameOf(model, first)}` : 'Teeth left', teethOf(nodeById(model, first)).length, (left) => update((draft) => { draft.train = setLeft(draft.train, first, left); }), {
      min: 1, max: Math.max(1, move.most?.[first] ?? nodeById(model, first).z - 1), step: 1, integer: true, key: 'swing-left',
      hint: own ? 'You picked the teeth yourself. Type a number here, and the bench picks them and lines the halves up.' : `${move.most ? `There is room for ${Math.max(1, move.most[first])}. ` : ''}${second ? `${nameOf(model, second)} follows: it has ${teethOf(nodeById(model, second)).length}.` : 'More of them make it go further.'}`,
      info: 'How far it goes. One push has to be over before the next one starts, so there is a most.',
    }),
    facts.length ? el('dl', { class: 'dims' }, facts.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])) : null,
    swing?.works && atLeast('advanced') ? el('p', { class: 'field__hint', text: lineUp(model, swing) }) : null,
    swing && buttonRow([button('Take it out', () => putWay(update, null), { small: true, key: 'swing-off' })]),
  ].filter(Boolean), { key: 'swing', group: 'train', info: 'For something that has to go there and back, such as the rack of a gripper, with a motor that only turns one way.' });
}

/** "Teeth left", for the gear that is picked: the quick way, where the bench chooses which. */
export function leftField(model, node, layout, result, update) {
  const move = movesOf(model, layout, result.speeds).find((m) => m.by.includes(node.id));
  const swings = move?.swings;
  return numberField('Teeth left', teethOf(node).length, (left) => update((draft) => { draft.train = setLeft(draft.train, node.id, left); }), {
    min: 1, max: swings ? Math.max(1, move.most?.[node.id] ?? node.z - 1) : node.z, step: 1, integer: true, key: 'node-left',
    hint: `${node.gone ? 'You picked them yourself. Type' : 'Or just type'} how many to keep, side by side${swings && new Set(move.by).size > 1 ? ', and the other half follows' : ''}.`,
  });
}
/** The numbers a train like this is about. */
export function swingStats(model, layout, result) {
  const swing = swingOf(model, layout, result);
  if (!swing?.works) return [];
  const [rack] = swing.racks;
  return [
    rack ? stat('Travel', mm(rack.travel), { note: `mm there and back · ${rack.name}`, info: 'It follows from how many teeth are left on the gears that push it. The motor just keeps turning one way.' })
      : stat('Goes there and back', fmtNum(swing.turns, 3), { note: `of a turn · ${nameOf(model, swing.middle)}`, info: 'It follows from how many teeth are left. The motor just keeps turning one way.' }),
    stat('Times a minute', fmtNum(swing.times, 3), { note: `${swing.move.beats > 1 ? `${swing.move.beats} times` : 'once'} for every turn of the gears with missing teeth` }),
  ];
}

/** For the top of the Interactive page. */
export function swingHeadline(model, layout, result, rpm) {
  const swing = swingOf(model, layout, result);
  if (!swing?.works) return null;
  return `${fmtNum(rpm, 3)} rpm → ${swing.racks.length ? `${mm(swing.racks[0].travel)} mm` : turnsOf(swing.turns)} there and back, ${fmtNum(swing.times, 3)} × a minute`;
}

export function swingPanels(model, layout, result) {
  const swing = swingOf(model, layout, result);
  if (!swing?.works) return [];
  const { move } = swing;
  const [first] = swing.halves;
  const [half, on] = [nodeById(model, first), nodeById(model, swing.middle)];
  const how = {
    pair: 'Here two full gears turn each other, so they turn opposite ways, and each has a gear with missing teeth beside it. When the teeth of one have gone past the gear in the middle, those of the other arrive and push it back.',
    ring: 'Here two full gears mesh inside a ring with missing teeth, so those two always turn opposite ways. The ring pushes one of them, and then the other. Pushing the second turns the first one back.',
    both: 'Here a gear and the ring round it are one part. The gear pushes on one side of the gear in between, and the ring on the other side, which turns it back.',
  }[swing.way];
  return [{
    level: 'simple',
    title: 'There and back, with a motor that goes round',
    plain: [
      'A gear with missing teeth pushes until its last tooth has gone past. Then it lets go, and what it turned stands still.',
      how,
      'It turns round with a knock, and for a moment nothing holds it. So it is for slow and light things. A crank does the same job more gently, but only over a short way.',
    ],
    formula: 'teeth it moves ≈ teeth left + 1 to 2\nturns ≈ that / z\n\n  z  teeth on the gear that is pushed',
    worked: `${nameOf(model, first)} has ${teethOf(half).length} teeth left, and moves ${nameOf(model, swing.middle)} by ${fmtNum(move.teeth, 3)} teeth\n${fmtNum(move.teeth, 3)} / ${on.z} = ${turnsOf(swing.turns)}${swing.racks.length ? `\n${swing.racks[0].name}: ${mm(swing.racks[0].travel)} mm` : ''}`,
  }, {
    level: 'advanced',
    title: 'Why some tooth counts jam',
    plain: [
      'Two ordinary gears never let go of each other, so a tooth always finds its gap. Here it has to find one again every time. The gear that is pushed stands wherever the last tooth left it, and the next tooth comes in somewhere between two of its teeth, or on top of one.',
      'Where it stands depends on the tooth counts and on where the gears are, and not on luck: it is the same every time. That is why this bench works it out from the real shape of the teeth, says so when it would jam, and why one tooth more or less can cure it.',
      'It also moves a little further than the teeth that are left. A tooth starts to push before the line between the two shafts, and lets go after it, and there is no next tooth to take over.',
    ],
    formula: 'room = 1 − (in + out) / p\n\n  in, out  where a tooth is first touched and let go\n  p  from one tooth to the next\n\nThe first tooth fits if it comes in within that room',
    worked: move.runs.map(({ p, wait }) => `${p.by.name || p.by.id}: room ${fmtNum(1 - (p.shape.enter + p.shape.most) / p.shape.pitchOn, 2)} of a tooth, and it comes in at ${fmtNum(wait, 2)}`).join('\n'),
  }];
}

/** Does this rack go back and forth by missing teeth, so that its length follows from them? */
export const rackSwings = (model, rack) => swungBy(model).has(rack.parent);
