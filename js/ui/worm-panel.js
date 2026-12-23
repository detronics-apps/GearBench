/**
 * What there is to choose and to know about a worm and the wheel it turns.
 */

import { svg } from './dom.js';
import { chipField, numberField, atLeast } from './widgets.js';
import { nodeById, isWorm, wheelsOn, geometryOf, widthOf, wormPush, materialIdOf } from '../train.js';
import { MOST_THREADS, THICKNESS } from '../worm.js';
import { warmthOf } from '../bench.js';
import { layoutTrain } from '../layout.js';
import { trainPhases } from '../phase.js';
import { materialOf } from '../strength.js';
import { gearGroup, wormGroup } from './gear-svg.js';
import { fmtNum } from '../format.js';

const mm = (v) => fmtNum(Math.round(v * 100) / 100, 5);
const FONT = { 'font-family': 'var(--font)' };
const SIDES = [['Right of it', 0], ['Above it', 90], ['Left of it', 180], ['Below it', -90]];

/** The choices of a worm. Its threads are its teeth, and everything else has a sensible answer already. */
export function wormFields(model, node, patch) {
  if (node.link === 'worm') return [
    chipField('It sits', SIDES.map(([label, value]) => ({ value, label })), Number(node.angle) || 0, (angle) => patch({ angle: Number(angle) }), {
      key: 'corner-way', info: 'Where the wheel is, as you see it from the worm in the front drawing. The walls of a box are square to each other, so there are four ways to go.',
    }),
  ];
  if (!isWorm(model, node)) return [];
  const { worm, d } = geometryOf(model, node);
  const own = (values) => patch({ worm: { ...node.worm, ...values } });
  return [
    chipField('Threads', Array.from({ length: MOST_THREADS }, (_, i) => ({ value: i + 1, label: String(i + 1) })), node.z, (z) => patch({ z: Number(z) }), {
      key: 'worm-threads', info: 'How many teeth the worm has. Each goes round it like the thread of a screw, and the wheel moves on by this many teeth in every turn. One is the slowest and strongest. More of them waste less, but then the wheel can turn the worm back.',
    }),
    ...(atLeast('advanced') ? [
      chipField('The thread goes round', [{ value: 'right', label: 'Right-hand' }, { value: 'left', label: 'Left-hand' }], node.worm?.left ? 'left' : 'right', (way) => own({ left: way === 'left' }), {
        key: 'worm-hand', info: 'Right-hand is the way an ordinary screw goes. The other one makes the wheel turn the other way.',
      }),
      numberField('Pitch diameter', d, (v) => own({ d: v }), {
        min: THICKNESS[0] * worm.m, max: THICKNESS[1] * worm.m, step: worm.m, unit: 'mm', digits: 4, key: 'worm-thick',
        hint: `Yours to choose, and it does not change the speed. The thread now climbs at ${fmtNum(worm.gammaDeg, 3)}°. A thinner worm has a steeper thread, which wastes less, but it bends more.`,
      }),
      numberField('Length of the thread', widthOf(model, node), (width) => patch({ width: width || undefined }), {
        min: 0, max: 1000, step: 1, unit: 'mm', digits: 4, optional: true, key: 'node-width',
        hint: node.width ? 'Set for this worm. Empty it and the app picks one.' : 'Long enough for every tooth that can touch. The app picked it.',
      }),
    ] : []),
  ];
}

/** What to say about the width of a wheel. */
export const wheelHint = ({ onWorm }) => `Up to ${mm(onWorm.wheel)} mm is of use here. Further out the worm curves away and nothing touches.`;

/** Worm and wheel as they are, turned so that the wheel is under the worm. */
function wormFigure(model, result, worm, wheel) {
  const [a, b] = [worm, wheel].map((n) => geometryOf(model, n));
  const layout = layoutTrain(model);
  const { angles } = trainPhases(model, layout, result.speeds, 0);
  const [p, q] = [layout.positions[worm.id], layout.positions[wheel.id]];
  const [apart, way] = [Math.hypot(q.x - p.x, q.y - p.y), Math.atan2(q.y - p.y, q.x - p.x)];
  const half = Math.max(b.ra, a.worm.length / 2 + 3 * a.m);
  const tall = a.ra + apart + b.ra;
  const scale = Math.min(330 / (2 * half), 280 / tall);
  const [cx, top, W, H] = [half * scale + 10, a.ra * scale + 10, 2 * half * scale + 150, tall * scale + 20];
  const low = top + apart * scale;
  const deg = (angle) => (angle * 180) / Math.PI;
  const lying = wormGroup(a, { hand: worm.worm?.left ? -1 : 1, strokeWidth: 1 / scale, shaft: a.rf * 1.1 });
  lying.turn((angles[worm.id] ?? 0) - way);
  const text = (x, y, string, more = {}) => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'font-size': 11, fill: 'var(--text)', ...FONT, ...more }, string);
  const right = cx + half * scale + 14;
  const size = { stroke: 'var(--text-dim)', 'stroke-width': 1, fill: 'none' };
  return svg('svg', { viewBox: `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`, class: 'force-svg', role: 'img', style: 'width:100%;max-width:480px;height:auto;display:block', 'aria-label': `${worm.name || worm.id} lying on top of ${wheel.name || wheel.id}, with its thread between the teeth` }, [
    svg('g', { transform: `translate(${cx.toFixed(1)} ${low.toFixed(1)}) scale(${scale.toFixed(4)}) rotate(${(90 + deg(way) - deg(angles[wheel.id] ?? 0)).toFixed(3)})` }, [gearGroup(b, { fill: 'var(--plane-1)', strokeWidth: 1 / scale, showMark: false })]),
    svg('g', { transform: `translate(${cx.toFixed(1)} ${top.toFixed(1)}) scale(${scale.toFixed(4)}) rotate(90)` }, [lying.node]),
    svg('path', { ...size, d: `M${right.toFixed(1)} ${top.toFixed(1)}V${low.toFixed(1)}M${(right - 4).toFixed(1)} ${top.toFixed(1)}h8M${(right - 4).toFixed(1)} ${low.toFixed(1)}h8` }),
    text(right + 8, (top + low) / 2 + 4, `${mm(apart)} mm`),
    text(right + 8, top + 4, worm.name || worm.id, { 'font-weight': '600' }),
    text(right + 8, low + 4, wheel.name || wheel.id, { 'font-weight': '600' }),
  ]);
}

const HOLDS = {
  yes: 'Let go of the worm and the wheel stays where it is, because its teeth cannot push so flat a thread round.',
  maybe: 'Let go of the worm and the wheel will usually stay where it is, but a little shaking can make it creep.',
  no: 'The thread of this one is so steep that the wheel can also turn the worm. So it does not hold anything by itself.',
};

/** Why it is so slow and so strong, what that costs, and what it does to the bearings. */
export function wormPanels(model, result, box, pickedId) {
  const picked = nodeById(model, pickedId);
  const wheel = picked?.link === 'worm' ? picked : isWorm(model, picked) ? wheelsOn(model, picked)[0] : model.nodes.find((n) => n.link === 'worm');
  if (!wheel) return [];
  const worm = nodeById(model, wheel.parent);
  const [a, b] = [worm, wheel].map((n) => geometryOf(model, n));
  const [A, B] = [worm, wheel].map((n) => n.name || n.id);
  const [n1, n2] = [worm, wheel].map((n) => Math.abs(result.speeds[n.id] ?? 0));
  const it = result.worms[wheel.id];
  const many = a.z > 1;
  const panels = [{
    level: 'simple',
    title: 'How a screw turns a wheel',
    plain: [
      `A worm is a gear with only one tooth, or a few, that go round it like the thread of a screw. In one turn it moves the wheel on by ${many ? `${a.z} teeth, one for every thread` : 'one tooth'}. So with ${b.z} teeth on the wheel it takes ${fmtNum(b.z / a.z, 4)} turns, where ordinary gears need two or three steps for as much.`,
      'Their shafts stand square to each other, and pass at a distance.',
      `${it ? HOLDS[it.holds] : ''} Never count on that where something could fall on somebody: use a brake as well.`.trim(),
    ],
    visual: wormFigure(model, result, worm, wheel),
    formula: 'n₂ = n₁ · z₁ / z₂\n\n  n   speed, rpm\n  z₁  threads on the worm\n  z₂  teeth on the wheel',
    worked: `${A}: ${a.z} thread${many ? 's' : ''} at ${fmtNum(n1, 4)} rpm\n${B}: ${b.z} teeth\n\nn₂ = ${fmtNum(n1, 4)} × ${a.z} / ${b.z} = ${fmtNum(n2, 4)} rpm`,
  }];
  if (!it) return panels;
  const flat = Math.cos((a.alphaN * Math.PI) / 180);
  const rho = (f) => fmtNum((Math.atan(f / flat) * 180) / Math.PI, 3);
  const [first, second] = [worm, wheel].map((n) => materialOf(materialIdOf(model, n)).label);
  const through = it.backwards ? it.back : it.eta;
  panels.push({
    level: 'advanced',
    title: 'What the rubbing costs',
    plain: [
      'The teeth of ordinary gears roll on each other. A thread slides along the teeth of the wheel all the time, and that rubbing turns a good part of the work into heat. The steeper the thread, the more gets through. So take more threads, or a thinner worm.',
      'The same rubbing is what holds the wheel. If the thread climbs at a smaller angle than the one at which the two materials start to slide, the wheel cannot push the worm round. Oil, shaking and a worn-in thread make them slide sooner, so what holds today may creep next year.',
      'The worm is usually of hard steel and the wheel of bronze. Bronze slides well on steel, and it is the wheel that wears, which is the one that is easy to replace.',
    ],
    formula: 'tan γ = m · z₁ / d₁          how steep the thread climbs\ntan ρ = μ / cos α            the angle at which they start to slide\nη = tan γ / tan(γ + ρ)       what gets through, worm turns wheel\nη = tan(γ − ρ) / tan γ       and when the wheel turns the worm\n\nit holds when γ is smaller than ρ, with μ for standing still',
    worked: `tan γ = ${fmtNum(a.m, 4)} × ${a.z} / ${mm(a.d)}, so γ = ${fmtNum(a.worm.gammaDeg, 3)}°\n${first} on ${second}, sliding at ${fmtNum(it.slide, 2)} m/s: μ = ${fmtNum(it.mu, 2)}, so ρ = ${rho(it.mu)}°\n\nη = ${fmtNum(through * 100, 3)}% gets through\n\nstanding still: μ = ${fmtNum(it.rest, 2)}, so ρ = ${rho(it.rest)}°\nγ is ${it.holds === 'no' ? 'bigger, so it does not hold by itself' : it.holds === 'yes' ? 'less than half of that, so it holds' : 'only a little smaller, so it may creep'}\n\nμ is an estimate. Try your own pair, and put what you find under What the bench assumes.`,
  });
  const heat = warmthOf(box, result);
  if (heat) {
    const { length: L, width: w, height: h } = box.size;
    panels.push({
      level: 'advanced',
      title: 'Where the heat goes',
      plain: [
        'What does not come out at the wheel warms up the box, until the outside gets rid of as much as comes in. A small box that works hard gets hot. That is why worm gearboxes have ribs all over them, and often a fan.',
        'This is for a box that runs all day in still air. One that only runs for a minute at a time never gets that far.',
      ],
      formula: 'ΔT = P / (15 · A)\n\n  P  what is lost, W\n  A  the outside of the box, m²\n  15 W for every m² and °C, in still air',
      worked: `P = ${fmtNum(heat.lost, 3)} W\nA = 2 × (${mm(L)} × ${mm(w)} + ${mm(w)} × ${mm(h)} + ${mm(h)} × ${mm(L)}) mm² = ${fmtNum((2 * (L * w + w * h + h * L)) / 1e6, 3)} m²\n\nΔT = ${fmtNum(heat.warmer, 3)} °C warmer than the room`,
    });
  }
  const push = wormPush(model, wheel, result);
  panels.push({
    level: 'expert',
    title: 'Where they push, and where they touch',
    plain: [
      'What turns the wheel round pushes the worm along its shaft, and that is by far the biggest push here. So a bearing of the worm has to hold it, and when the drive goes back it comes from the other side. Give the worm a step or a collar at both ends.',
      'The two are also pushed apart, which bends the shaft of the worm. If it gives way, the thread only touches the tips of the teeth.',
      'This wheel is cut straight across, so the thread touches it in one place, in the middle. Bought wheels are often hollowed out to go round the worm. Those touch along a line, carry more and last longer, but they are harder to make and have to sit exactly right. Here only the middle of the teeth counts, two thirds of the thickness of the worm wide.',
    ],
    formula: 'F_t2 = 2 · T₂ / d₂ = F_a1     round the wheel, along the worm\nF_t1 = F_a2                    round the worm, along the wheel\nF_r                            apart, the same for both',
    worked: push && push.wheel.tangential > 0 ? `F_t2 = F_a1 = ${fmtNum(push.wheel.tangential, 3)} N\nF_t1 = F_a2 = ${fmtNum(push.worm.tangential, 3)} N\nF_r = ${fmtNum(push.wheel.radial, 3)} N\n\n${B} is ${mm(widthOf(model, wheel))} mm wide, and ${mm(Math.min(a.worm.carries, widthOf(model, wheel)))} mm of that counts` : 'Give the train some torque to see the pushes.',
  });
  return panels;
}

/** The sizes of a worm that people ask for first. */
export const wormSizes = ({ worm, d, da, df }) => [
  ['Pitch Ø', d, 'yours to choose, it does not change the speed'],
  ['Over the thread Ø', da, 'the bar you start from'],
  ['Root Ø', df, 'the bottom of the thread, and it has to be thicker than the shaft'],
  ['Slope of the thread', worm.gammaDeg, 'how steep it climbs', '°'],
  ['Per turn', worm.lead, 'how far the wheel moves on at its pitch circle'],
];
