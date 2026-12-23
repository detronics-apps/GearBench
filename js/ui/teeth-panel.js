/**
 * Which teeth a gear has. Click them away or write down their numbers, and say which second
 * gear the ones that are left push, if any. What comes of it is worked out in js/halves.js.
 */

import { el, svg, field } from './dom.js';
import { section, selectField, buttonRow, button, atLeast } from './widgets.js';
import { geometryOf, missesTeeth, teethOf, nodeById, updateNode } from '../train.js';
import { canMiss, setGone, setLeft, teethText, teethFrom, alsoReach, movesOf, halvesProblems } from '../halves.js';
import { rimRadius } from '../involute.js';
import { outlineFor } from './gear-svg.js';
import { leftField } from './swing-panel.js';

const TAU = Math.PI * 2;

/** The gear with its teeth to click on, and their numbers to type. `pick` gets the list of those that are out. Also for a gear by itself. */
export function teethFields(geometry, pick) {
  const { z, cut } = geometry;
  const gone = cut ? Array.from({ length: z }, (_, k) => k).filter((k) => !cut.teeth.includes(k)) : [];
  return [
    teethDial(geometry, new Set(gone), pick),
    el('p', { class: 'field__hint', text: 'Click a tooth to take it out, and again to put it back. Drag to do more than one.' }),
    goneField(z, gone, pick),
  ];
}
/** Half of them out, or all of them back. */
export const teethButtons = (z, has, pick) => [
  !has && button('Take out half', () => pick(Array.from({ length: Math.floor(z / 2) }, (_, k) => z - 1 - k)), { small: true, key: 'teeth-half' }),
  has && button('Put them all back', () => pick([]), { small: true, key: 'teeth-back' }),
].filter(Boolean);

export function teethSection(model, node, layout, result, update) {
  const has = missesTeeth(node);
  const straight = !node.helix || node.helix === 'spur';
  // At Simple only where teeth are gone already, so that they can be put back.
  if (!canMiss(model, node) || (!has && (!atLeast('advanced') || !straight))) return null;
  const pick = (list) => update((draft) => { draft.train = setGone(draft.train, node.id, list); });
  const move = movesOf(model, layout, result.speeds).find((m) => m.by.includes(node.id));
  const says = has && halvesProblems(model, layout, result).find((p) => p.nodeId === node.id || move?.on.includes(p.nodeId) || move?.by.includes(p.nodeId));
  return section('Missing teeth', [
    ...teethFields(geometryOf(model, node), pick),
    leftField(model, node, layout, result, update),
    alsoField(model, node, update),
    says ? el('p', { class: 'field__hint', text: says.text }) : null,
    buttonRow([
      ...teethButtons(node.z, has, pick),
      node.gone && move?.swings && button('Pick them for me', () => update((draft) => { draft.train = setLeft(draft.train, node.id, teethOf(node).length); }), {
        small: true, key: 'teeth-auto', title: 'Side by side, just as many on both halves, and half a turn apart',
      }),
    ].filter(Boolean)),
  ].filter(Boolean), {
    key: 'teeth', group: 'train',
    info: 'A gear with teeth missing lets go of the other one at the gap. That then stands still until there are teeth again. Two such gears that take turns can move something there and back, with a motor that only turns one way.',
  });
}

/** The numbers of the teeth that are out, for whoever would sooner type than click. */
function goneField(z, gone, pick) {
  const input = el('input', {
    class: 'input', type: 'text', value: teethText(gone), placeholder: 'None', autocomplete: 'off', 'data-field': 'teeth-gone',
    on: {
      change: () => {
        const list = teethFrom(input.value, z);
        const wrong = !list ? `Write numbers from 1 to ${z}, like 1, 7–12.` : list.length >= z ? 'It has to keep at least one tooth.' : '';
        input.setCustomValidity(wrong);
        if (wrong) input.reportValidity(); else pick(list);
      },
      input: () => input.setCustomValidity(''),
    },
  });
  return field('Teeth taken out', input, { hint: `Of ${z}, counted anticlockwise. Like 1, 7–12.` });
}

/** The second gear it works on. That needs shafts in a triangle, so the bench swings the gears until they touch. */
function alsoField(model, node, update) {
  const options = alsoReach(model, node.id);
  if (!node.also && !options.length) return null;
  if (node.also && !options.some((o) => o.id === node.also)) options.push({ id: node.also, side: node.side });
  return selectField('Also turns', [{ value: '', label: 'No other gear' }, ...options.map(({ id }) => ({ value: id, label: nodeById(model, id).name || id }))], node.also ?? '', (id) => update((draft) => {
    draft.train = updateNode(draft.train, node.id, id ? { also: id, side: options.find((o) => o.id === id).side } : { also: undefined });
  }), {
    key: 'teeth-also',
    hint: node.also ? 'The gears are swung round until these two touch.' : 'A second gear for its teeth to push, on the way round. Only with teeth missing.',
    info: 'With all of its teeth a gear cannot be in two others that also turn each other: the three would lock. With teeth missing it can push one, and then the other. Only gears that can be made to touch it are in this list.',
  });
}

/** The gear by itself, with every tooth a button. For the mouse and for fingers: the field below it does the same with keys. */
function teethDial({ cut, ...whole }, gone, pick) {
  const { z, ra, rf, internal } = whole;
  const turn = cut?.turn ?? 0;
  const rim = internal ? rimRadius(whole) : ra;
  const reach = rim * 1.03;
  const at = (r, k) => { const a = turn + (k * TAU) / z; return `${(r * Math.cos(a)).toFixed(2)} ${(-r * Math.sin(a)).toFixed(2)}`; };
  const [near, out] = internal ? [Math.min(ra, rf) * 0.86, reach] : [rf * 0.72, reach];
  const wedges = Array.from({ length: z }, (_, k) => svg('path', {
    class: `teeth-dial__tooth${gone.has(k) ? ' is-gone' : ''}`, 'data-tooth': k,
    d: `M${at(near, k - 0.5)}L${at(out, k - 0.5)}A${out} ${out} 0 0 0 ${at(out, k + 0.5)}L${at(near, k + 0.5)}A${near} ${near} 0 0 1 ${at(near, k - 0.5)}z`,
  }, svg('title', {}, `Tooth ${k + 1}`)));
  const every = z <= 30 ? 1 : 5;
  const size = Math.min(reach * 0.09, (TAU * near * 0.9 * every) / z / 1.4);
  const numbers = Array.from({ length: z }, (_, k) => k).filter((k) => every === 1 || k === 0 || ((k + 1) % every === 0 && k < z - 1)).map((k) => {
    const [x, y] = at(near * 0.9, k).split(' ');
    return svg('text', { x, y, 'font-size': size.toFixed(2), 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(k + 1));
  });
  const root = svg('svg', { class: 'teeth-dial', viewBox: `${-reach} ${-reach} ${2 * reach} ${2 * reach}`, 'aria-hidden': 'true' }, [
    svg('path', { class: 'teeth-dial__whole', d: outlineFor(whole).path, transform: `rotate(${(-turn * 360) / TAU})` }),
    // Of a ring the teeth are the edge of the hole, so it gets its outside round them.
    svg('path', { class: 'teeth-dial__gear', d: `${internal ? `M${rim} 0A${rim} ${rim} 0 1 0 ${-rim} 0A${rim} ${rim} 0 1 0 ${rim} 0z` : ''}${outlineFor({ ...whole, ...(cut ? { cut } : {}) }).path}` }),
    ...numbers, ...wedges,
  ]);

  let taking = null;
  const next = new Set(gone);
  const paint = (event) => {
    const tooth = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.teeth-dial__tooth');
    if (!tooth || !root.contains(tooth)) return;
    const k = Number(tooth.dataset.tooth);
    taking ??= !gone.has(k);
    if (taking) next.add(k); else next.delete(k);
    tooth.classList.toggle('is-gone', taking);
  };
  root.addEventListener('pointerdown', (event) => { if (event.button) return; event.preventDefault(); root.setPointerCapture(event.pointerId); paint(event); });
  root.addEventListener('pointermove', (event) => { if (taking !== null) paint(event); });
  root.addEventListener('pointerup', () => { if (taking !== null) { taking = null; pick([...next]); } });
  root.addEventListener('pointercancel', () => { taking = null; pick([...gone]); });
  return root;
}
