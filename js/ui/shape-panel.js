/**
 * Everything the gear train page says about gears that are not round: the shape to pick,
 * how fast it goes at its slowest and its fastest, the graph of that, and why it does it.
 * The sums are in js/oval.js and js/phase.js.
 */

import { el, svg } from './dom.js';
import { section, selectField, sliderField, stat, atLeast } from './widgets.js';
import { nodeById, geometryOf, isShaped, mustBeRound, setShape, shapeStep } from '../train.js';
import { SHAPES } from '../oval.js';
import { speedsOver } from '../phase.js';
import { shakeTorque } from '../bench.js';
import { fmtNum } from '../format.js';

const mm = (value) => fmtNum(Math.round(value * 100) / 100, 5);
const rpm = (value) => fmtNum(value, 3);
const FONT = { 'font-family': 'var(--font)' };
/** Below this a graph would be a flat line and a number would be the same twice. */
const uneven = (s) => s && s.high - s.low > 0.005 * s.high;
/** Offered under Shape. A five-sided gear is what you get from more teeth on one that meshes with a square one. */
const CHOICES = [1, 2, 3, 4];

export const shapeName = (node) => SHAPES[node.shape.n];
/** What the Teeth field says, because its steps are not one by one. */
export const teethHint = (model, node) => {
  const { step, first } = shapeStep(model, node.id);
  return first ? `In steps of ${step}, so that all its sides stay alike. What it turns gets more teeth as well.` : `In steps of ${step}, the teeth on one side: more teeth is more sides.`;
};

/** What there is to say about how it turns, or null if every gear is round. The gear that is picked if it can be, or else the one that is the most uneven. */
export function unevenOf(model, layout, result, pickedId) {
  if (!model.nodes.some(isShaped)) return null;
  const all = speedsOver(model, layout, result.speeds);
  if (!all) return null;
  const ids = model.nodes.map((n) => n.id).filter((id) => uneven(all[id]));
  if (!ids.length) return null;
  const id = ids.includes(pickedId) ? pickedId : ids.reduce((best, n) => (all[n].high / all[n].low > all[best].high / all[best].low * 1.001 ? n : best));
  return { id, all, ...all[id], mean: Math.abs(result.speeds[id]) };
}

export function shapeSection(model, node, layout, result, update) {
  if (node?.kind !== 'gear') return null;
  const has = isShaped(node);
  const why = mustBeRound(model, node.id);
  // At Simple only where there is one already, so that it can be made round again.
  if (!has && (why || !atLeast('advanced'))) return null;
  const set = (values) => update((draft) => { draft.train = setShape(draft.train, node.id, values); });
  const { shape } = has ? geometryOf(model, node) : {};
  const speed = has ? speedsOver(model, layout, result.speeds)?.[node.id] : null;
  const facts = has ? [
    ['Narrowest', `${mm(2 * shape.least)} mm`], ['Widest', `${mm(2 * shape.most)} mm`],
    ...(speed ? [['Speed', uneven(speed) ? `${rpm(speed.low)} to ${rpm(speed.high)} rpm` : `${rpm(speed.high)} rpm, evenly`]] : []),
    ...(atLeast('expert') ? [['Pushes harder than round', `${fmtNum(shape.peak, 3)} × at worst`]] : []),
  ] : [];
  // With one side it is not the same on both sides of its middle, so twice the radius is no size of it.
  if (has && shape.n % 2) facts.splice(0, 2, ['Closest to its middle', `${mm(shape.least)} mm`], ['Furthest from it', `${mm(shape.most)} mm`]);
  return section('Shape', [
    selectField('Shape', [{ value: 0, label: 'Round' }, ...[...new Set([...CHOICES, ...(has ? [node.shape.n] : [])])].map((n) => ({ value: n, label: SHAPES[n] }))], has ? node.shape.n : 0, (n) => set({ n: Number(n) }), {
      key: 'shape-n', hint: has ? 'The gears it meshes with have a shape that fits. Pick another one, and they follow.' : 'Not round, it turns the next gear faster and slower on every turn, while the shafts stay where they are.',
      info: 'Used in meters for oil and fuel, in machines that work slowly and go back quickly, and to even out a crank.',
    }),
    has ? sliderField('How far from round', Math.round(node.shape.flat * 100), (value) => set({ flat: value / 100 }), {
      min: 5, max: 100, step: 5, format: (v) => `${v}%`, key: 'shape-flat',
      info: 'At 100% the sides are flat, or with one side the gear goes three times as fast at one moment as at another. Further than that its teeth would no longer fit.',
    }) : null,
    facts.length ? el('dl', { class: 'dims' }, facts.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])) : null,
  ].filter(Boolean), { key: 'shape', group: 'train', info: 'Gears do not have to be round. Two of them fit when the wide place of the one always meets the narrow place of the other.' });
}

/** The number a train like this is about. */
export function shapeStats(model, layout, result, pickedId) {
  const it = unevenOf(model, layout, result, pickedId);
  if (!it) return [];
  return [stat('Faster and slower', `${rpm(it.low)}–${rpm(it.high)}`, {
    note: `rpm · ${nodeById(model, it.id).name || it.id} · ${rpm(it.mean)} on average`,
    info: 'A gear that is not round has a longer reach at one moment than at the next, so what it turns speeds up and slows down on every turn.',
  })];
}

/** How fast one gear goes while the input turns round once. */
function speedGraph(name, { curve, low, high, mean }) {
  const [W, H, left, right, top, bottom] = [520, 190, 40, 12, 30, 24];
  const max = high * 1.08;
  const px = (i) => left + (i / (curve.length - 1)) * (W - left - right);
  const py = (v) => H - bottom - (Math.abs(v) / max) * (H - top - bottom);
  const text = (x, y, string, attrs = {}) => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'font-size': 11, fill: 'var(--text-dim)', ...FONT, ...attrs }, string);
  const line = (x1, y1, x2, y2, attrs = {}) => svg('line', { x1, y1: y1.toFixed(1), x2, y2: y2.toFixed(1), stroke: 'var(--border-strong)', 'stroke-width': 1, ...attrs });
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'force-svg', role: 'img', style: 'width:100%;max-width:560px;height:auto;display:block', 'aria-label': `Speed of ${name} while the input turns round once: between ${rpm(low)} and ${rpm(high)} rpm` });
  const usual = `${rpm(low)} to ${rpm(high)} rpm`;
  const said = text(W - right, 14, usual, { 'text-anchor': 'end', fill: 'var(--text)' });
  const dot = svg('circle', { r: 4, fill: 'var(--accent-strong)', stroke: 'var(--panel)', 'stroke-width': 2, visibility: 'hidden' });
  root.append(
    text(left, 14, `Speed of ${name}`, { 'font-weight': '600', fill: 'var(--text)', 'font-size': 11.5 }), said,
    line(left, py(0), W - right, py(0)),
    line(left, py(mean), W - right, py(mean), { 'stroke-dasharray': '4 4' }),
    text(left - 6, py(0) + 4, '0', { 'text-anchor': 'end' }),
    text(left - 6, py(mean) + 4, rpm(mean), { 'text-anchor': 'end' }),
    text(W - right, py(mean) - 5, 'average', { 'text-anchor': 'end', 'font-size': 10 }),
    ...[0, 0.25, 0.5, 0.75, 1].map((f) => text(px(f * (curve.length - 1)), H - 8, `${360 * f}°`, { 'text-anchor': f === 1 ? 'end' : 'middle' })),
    svg('path', { d: curve.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(''), fill: 'none', stroke: 'var(--accent-strong)', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    dot,
  );
  const point = (event) => {
    const ctm = root.getScreenCTM();
    if (!ctm) return;
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    const i = Math.max(0, Math.min(curve.length - 1, Math.round(((x - left) / (W - left - right)) * (curve.length - 1))));
    dot.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', px(i).toFixed(1));
    dot.setAttribute('cy', py(curve[i]).toFixed(1));
    said.textContent = `${rpm(Math.abs(curve[i]))} rpm at ${Math.round((360 * i) / (curve.length - 1))}°`;
  };
  root.addEventListener('pointermove', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('pointerleave', () => { dot.setAttribute('visibility', 'hidden'); said.textContent = usual; });
  return root;
}

export function shapePanels(model, layout, result, pickedId) {
  const it = unevenOf(model, layout, result, pickedId);
  if (!it) return [];
  // One that meshes with another shape. What sits on a shaft with one goes up and down with it.
  const own = nodeById(model, it.id);
  const meets = (n) => isShaped(n) && [nodeById(model, n.link === 'mesh' ? n.parent : null), ...model.nodes.filter((o) => o.parent === n.id && o.link === 'mesh')].find((o) => o && isShaped(o));
  const node = isShaped(own) && meets(own) ? own : model.nodes.find((n) => meets(n));
  if (!node) return [];
  const other = meets(node);
  const [a, b] = [other, node].map((n) => ({ ...geometryOf(model, n), name: n.name || n.id }));
  const [sa, sb] = [a.shape, b.shape];
  return [{
    level: 'simple',
    title: 'Why it speeds up and slows down',
    plain: [
      'Where two gears touch, their edges go equally fast. When the wide place of one meets the narrow place of the other, the narrow one has to turn a long way for that. A moment later it is the other way round.',
      'The shafts can stay where they are, because the wide place of one always meets the narrow place of the other. Together they always reach just from shaft to shaft.',
      'Over whole turns it comes out just as with round gears: the numbers of teeth say how fast it goes on average.',
    ],
    visual: speedGraph(own.name || own.id, it),
    formula: 'speed of B = speed of A · r_A / r_B\nr_A + r_B  = from shaft to shaft, always\n\n  r  how far the place where they touch is from the middle of that gear',
    worked: `${a.name} from ${mm(sa.least)} to ${mm(sa.most)} mm, ${b.name} from ${mm(sb.least)} to ${mm(sb.most)} mm\n${mm(sa.most)} + ${mm(sb.least)} = ${mm(sa.most + sb.least)} mm\n${mm(sa.least)} + ${mm(sb.most)} = ${mm(sa.least + sb.most)} mm\n\n${b.name} goes ${fmtNum(sa.most / sb.least, 3)} × as fast as ${a.name} at one moment,\nand ${fmtNum(sa.least / sb.most, 3)} × at another`,
  }, {
    level: 'advanced',
    title: 'Which shapes fit each other',
    plain: [
      'Two shapes roll on each other when their two reaches always add up to the same, and when they have rolled equally far by then. The curve below does that with itself, for any number of sides, and with another number of sides too as long as every side has as many teeth.',
      'An ellipse that turns round its middle looks as if it should fit another one, but it does not: at the slanted places the two are too close together. The oval here is a little different. With one side it is a real ellipse, that turns round one of its two focus points.',
      'The teeth sit at equal steps along the curve, and are cut as if a rack rolled along it. So every tooth is a little different, but those on the sides are alike.',
    ],
    formula: 'r = p / (1 + e · cos(n · angle))\n\n  n  how many sides\n  e  how far from round: 0 is a circle\n  p  makes the edge as long as all the teeth need: z · π · m',
    worked: `${b.name}: n = ${sb.n}, e = ${fmtNum(sb.e, 4)}, p = ${mm(sb.p)} mm\nnarrowest r = p / (1 + e) = ${mm(sb.least)} mm\nwidest    r = p / (1 − e) = ${mm(sb.most)} mm\nedge = ${b.z} × π × ${fmtNum(b.m, 3)} = ${mm(b.z * Math.PI * b.m)} mm`,
  }, {
    level: 'expert',
    title: 'What it does to the teeth and the shafts',
    plain: [
      'The same torque pushes harder where the reach is short. And where the curve slants, the teeth push more sideways, which adds to it. The strength here is worked out for the worst place, and for the thinnest tooth, at the sharpest corner.',
      'Everything behind it has to speed up and slow down as well, on every turn. What that takes grows with the square of the speed. The bench works it out for the gears, each as a solid disc, and warns when it gets large. It does not know what you hang on the last shaft.',
    ],
    formula: 'worst push = 2 · T / d · worst of ( r_mean / r · cos 20° / cos(20° + slant) )\ntan slant  = n · e · sin(n · angle) / (1 + e · cos(n · angle))',
    worked: `${b.name}: at most ${fmtNum((sb.lean * 180) / Math.PI, 3)}° of slant\nworst push = ${fmtNum(sb.peak, 3)} × that of a round gear with ${b.z} teeth\n\nspeeding all the gears up and down = ${fmtNum(shakeTorque(model, layout, result), 2)} N·m at the input, at ${fmtNum(Math.abs(result.referenceRpm ?? 0), 4)} rpm`,
  }];
}
