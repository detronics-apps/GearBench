/**
 * What there is to choose and to know about two gears that turn the drive round a corner.
 */

import { el, svg } from './dom.js';
import { chipField, numberField, atLeast } from './widgets.js';
import { nodeById, isBevel, tipOf, geometryOf, faceOf, childrenOf } from '../train.js';
import { bevelBlank, bevelForces, MOST_FACE } from '../bevel.js';
import { fmtNum } from '../format.js';

const mm = (v) => fmtNum(Math.round(v * 100) / 100, 5);
const FONT = { 'font-family': 'var(--font)' };
const WAYS = [['Right', 0], ['Up', 90], ['Left', 180], ['Down', -90]];
const capital = (word) => word[0].toUpperCase() + word.slice(1);

/** The gear it meets round the corner: the one it hangs on, or the first that hangs on it. */
const meets = (model, node) => (node.link === 'bevel' ? nodeById(model, node.parent) : childrenOf(model, node.id).find((n) => n.link === 'bevel'));

/** Which way the shaft of a bevel gear goes, and how long its teeth are. */
export function cornerFields(model, node, shaft, patch) {
  if (!isBevel(model, node)) return [];
  const { cone } = geometryOf(model, node);
  const ends = shaft?.ends ?? { top: 'top', bottom: 'bottom' };
  return [
    node.link === 'bevel' ? chipField('The corner goes', WAYS.map(([label, value]) => ({ value, label })), Number(node.angle) || 0, (angle) => patch({ angle: Number(angle) }), {
      key: 'corner-way', info: 'As you see it in the front drawing. The walls of a box are square to each other, so there are four ways to go.',
    }) : null,
    node.link !== 'bevel' && atLeast('advanced') ? chipField('The narrow end points to the', [{ value: -1, label: capital(ends.top) }, { value: 1, label: capital(ends.bottom) }], tipOf(model, node), (tip) => patch({ tip: Number(tip) }), {
      key: 'corner-tip', info: 'The shaft that goes round the corner is on the side of the narrow end. It is on its own when this points away from the other gears here.',
    }) : null,
    atLeast('advanced') ? numberField('Length of the teeth', faceOf(model, node), (width) => patch({ width }), {
      min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'node-width', digits: 4,
      hint: `Along the slope. At most ${mm(cone.R * MOST_FACE)} mm is wise here, a third of the way to the point: further in the teeth get too thin to help.`,
    }) : null,
  ].filter(Boolean);
}

/** A pair from the side, with where their shafts cross, and how far from there each of them has to sit. */
export function cornerFigure(a, b) {
  const [ca, cb] = [a.cone, b.cone];
  const [left, right, top, low] = [ca.back * 1.12, Math.max(cb.tip, ca.back * 0.3) * 1.05, Math.max(ca.tip, cb.back * 0.3) * 1.05, cb.back * 1.12];
  const scale = Math.min(400 / (left + right), 250 / (top + low));
  const [W, H] = [(left + right) * scale + 60, (top + low) * scale + 60];
  const [px, py] = [(x) => 34 + (x + left) * scale, (y) => 24 + (y + top) * scale];
  const path = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join('');
  const body = (cone, at) => `${path([1, -1].flatMap((way) => { const side = bevelBlank(cone).map(({ a: along, r }) => at(along, way * r)); return way > 0 ? side : side.reverse(); }))}Z`;
  const text = (x, y, string, more = {}) => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'font-size': 11, fill: 'var(--text)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5, ...FONT, ...more }, string);
  const thin = { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.2, 'stroke-dasharray': '5 3' };
  const gear = { fill: 'var(--plane-1)', stroke: 'var(--border-strong)', 'stroke-width': 1.2, 'stroke-linejoin': 'round' };
  const size = { stroke: 'var(--text-dim)', 'stroke-width': 1, fill: 'none' };
  const [across, down] = [py(top) + 14, px(-left) - 12];
  return svg('svg', { viewBox: `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`, class: 'force-svg', role: 'img', style: 'width:100%;max-width:500px;height:auto;display:block', 'aria-label': `${a.name} and ${b.name} from the side, with their shafts crossing at a right angle` }, [
    svg('path', { d: body(ca, (along, r) => [-along, r]), ...gear }), svg('path', { d: body(cb, (along, r) => [r, along]), ...gear }),
    // The pitch cones, which run to one point.
    svg('path', { d: path([[0, 0], [-ca.pitch, -a.r]]) + path([[0, 0], [-ca.pitch, a.r]]) + path([[0, 0], [cb.mate * cb.m / 2 > 0 ? b.r : 0, cb.pitch]]), ...thin }),
    svg('path', { d: path([[-left, 0], [right * 0.6, 0]]) + path([[0, -top * 0.6], [0, low]]), stroke: 'var(--text-faint)', 'stroke-width': 1, 'stroke-dasharray': '10 3 2 3', fill: 'none' }),
    svg('circle', { cx: px(0), cy: py(0), r: 4, fill: 'var(--accent-strong)' }),
    text(px(0) + 8, py(0) - 8, 'where the shafts cross', { fill: 'var(--accent-strong)', 'font-weight': '600' }),
    svg('path', { d: `M${px(-ca.back).toFixed(1)} ${(py(-top) - 6).toFixed(1)}H${px(0).toFixed(1)}M${px(-ca.back).toFixed(1)} ${(py(-top) - 10).toFixed(1)}v8M${px(0).toFixed(1)} ${(py(-top) - 10).toFixed(1)}v8`, ...size }),
    text(px(-ca.back / 2), py(-top) - 10, `${mm(ca.back)} mm`, { 'text-anchor': 'middle' }),
    svg('path', { d: `M${(px(right) + 6).toFixed(1)} ${py(0).toFixed(1)}V${py(cb.back).toFixed(1)}M${(px(right) + 2).toFixed(1)} ${py(0).toFixed(1)}h8M${(px(right) + 2).toFixed(1)} ${py(cb.back).toFixed(1)}h8`, ...size }),
    svg('g', { transform: `translate(${(px(right) + 18).toFixed(1)} ${py(cb.back / 2).toFixed(1)}) rotate(90)` }, [text(0, 0, `${mm(cb.back)} mm`, { 'text-anchor': 'middle' })]),
    text(px(-ca.back) + 4, py(ca.foot * 0.35), a.name, { 'font-weight': '600' }),
    text(px(0), py(cb.back) + 13, b.name, { 'font-weight': '600', 'text-anchor': 'middle' }),
  ].filter(Boolean));
}

/** Why it goes round the corner, where the gears have to sit, and what it does to the bearings. */
export function cornerPanels(model, result, strength, pickedId) {
  const picked = nodeById(model, pickedId);
  const node = isBevel(model, picked) ? picked : model.nodes.find((n) => n.link === 'bevel');
  if (!node) return [];
  const other = meets(model, node);
  const [first, second] = node.link === 'bevel' ? [other, node] : [node, other];
  const [a, b] = [first, second].map((n) => ({ ...geometryOf(model, n), name: n.name || n.id, id: n.id }));
  const [n1, n2] = [a, b].map((g) => Math.abs(result.speeds[g.id] ?? 0));
  const load = strength.gears[b.id];
  const forces = load && load.load > 0 ? bevelForces(b, load.load) : null;
  return [{
    level: 'simple',
    title: 'How two cones turn a corner',
    plain: [
      'Two ordinary gears are like two tins that roll on each other, so their shafts lie side by side. Make them cones instead, with their points in the same place, and they roll just as well, but now their shafts stand square to each other. Gears like this are called bevel gears.',
      'How fast they turn goes by their teeth, as with any two gears. With as many teeth on both, it only turns the corner.',
      'The front drawing is laid flat: imagine the paper folded at the dashed line. The drawing from above and the one in 3D show it as it really is.',
    ],
    visual: cornerFigure(a, b),
    formula: 'n₂ = n₁ · z₁ / z₂\n\n  n  speed, rpm\n  z  number of teeth',
    worked: `${a.name}: ${a.z} teeth at ${fmtNum(n1, 4)} rpm\n${b.name}: ${b.z} teeth\n\nn₂ = ${fmtNum(n1, 4)} × ${a.z} / ${b.z} = ${fmtNum(n2, 4)} rpm`,
  }, {
    level: 'advanced',
    title: 'Where they have to sit on their shafts',
    plain: [
      'Ordinary gears may slide along their shafts a little and nothing changes. These may not: a little closer and they jam, a little further and the teeth only touch at their tips. The points of both cones have to come together where the shafts cross.',
      'So measure from the crossing. The distance to the back of each gear is in the picture above. Put a thin ring behind one of them, and try thinner and thicker ones until they turn with a little play and no more.',
      'They also belong together: the slope of each comes from both numbers of teeth, so a gear made for a partner with 20 teeth does not fit one with 30.',
    ],
    formula: 'tan δ₁ = z₁ / z₂        slope of the first cone\nδ₁ + δ₂ = 90°\nR = m · z / (2 · sin δ)   from the wide end along the slope to the point',
    worked: `${a.name}: tan δ = ${a.z} / ${b.z}, so δ = ${fmtNum(a.cone.deltaDeg, 4)}°\n${b.name}: δ = ${fmtNum(b.cone.deltaDeg, 4)}°\nR = ${fmtNum(a.m, 4)} × ${a.z} / (2 × sin ${fmtNum(a.cone.deltaDeg, 4)}°) = ${mm(a.cone.R)} mm\nteeth ${mm(a.cone.face)} mm long, ${fmtNum((a.cone.face / a.cone.R) * 100, 2)}% of that\n\nfrom the crossing to the back of ${a.name} = ${mm(a.cone.back)} mm\nfrom the crossing to the back of ${b.name} = ${mm(b.cone.back)} mm`,
  }, {
    level: 'expert',
    title: 'What a cone does to the bearings and the teeth',
    plain: [
      'The slope of the teeth pushes the two gears apart along their shafts, even though the teeth are straight. So a bearing at each of them has to hold that push, and the back of the gear has to lean on something: a step in the shaft or a collar.',
      'The teeth get thinner towards the point. The strength here is worked out for their middle, where the push acts on a smaller circle than the pitch diameter. The shape of the tooth is that of a bigger gear, the one you get when you roll the cone at its wide end out flat.',
      'The shaft that goes round the corner stops before the crossing, so it is held at one end only. That bends it more, and it is why the first bearing should be close behind the gear.',
    ],
    formula: 'F_t = 2 · T / d_m               round\nF_r = F_t · tan α · cos δ       sideways\nF_a = F_t · tan α · sin δ       along the shaft, away from the crossing\nz_v = z / cos δ                 teeth of the bigger gear\n\n  d_m  diameter in the middle of the teeth',
    worked: forces ? `${b.name}, with ${fmtNum(load.load, 3)} N·m:\nd_m = ${mm(2 * b.cone.mean.r)} mm\nF_t = ${fmtNum(forces.tangential, 3)} N\nF_r = ${fmtNum(forces.radial, 3)} N\nF_a = ${fmtNum(forces.axial, 3)} N\nz_v = ${b.z} / cos ${fmtNum(b.cone.deltaDeg, 4)}° = ${fmtNum(b.cone.like.z, 4)}` : `d_m = ${mm(2 * b.cone.mean.r)} mm\nz_v = ${b.z} / cos ${fmtNum(b.cone.deltaDeg, 4)}° = ${fmtNum(b.cone.like.z, 4)}\n\nGive the train some torque to see the pushes.`,
  }];
}

/** For the gear page: one bevel gear by itself. */
export function conePanel(geometry, name) {
  const { cone } = geometry;
  return {
    level: 'simple',
    title: 'A gear on a cone',
    plain: [
      `Two gears like this turn a drive round a corner. ${name} rolls on another cone with ${cone.mate} teeth, and their points come together where the two shafts cross.`,
      'All its teeth run towards that point, so they get smaller on the way. The sizes here are those of the wide end, which is what you measure.',
      'It fits only a gear made for it: the same module, and the two numbers of teeth that both were worked out for.',
    ],
    formula: 'd     = m · z              pitch diameter, at the wide end\ntan δ = z / z of the other  the slope of the cone\nR     = d / (2 · sin δ)     along the slope to the point',
    worked: `d = ${fmtNum(cone.m, 4)} × ${cone.z} = ${mm(geometry.d)} mm\ntan δ = ${cone.z} / ${cone.mate}, so δ = ${fmtNum(cone.deltaDeg, 4)}°\nR = ${mm(cone.R)} mm\n\nover the tips ${mm(2 * cone.tip)} mm\nfrom its back to the crossing ${mm(cone.back)} mm`,
  };
}

/** The sizes of a bevel gear that people ask for first. */
export const coneSizes = ({ cone, d }) => [
  ['Pitch Ø', d, 'd = m·z, at the wide end'],
  ['Widest Ø', 2 * cone.tip, 'over the tips of the teeth'],
  ['Slope', cone.deltaDeg, 'the angle between its shaft and the cone it rolls on', '°'],
  ['Along its shaft', cone.length, 'from the tips at the narrow end to the back'],
  ['Back to the crossing', cone.back, 'along its shaft, to where it meets the middle of the other shaft'],
];

export const laidFlat = () => el('p', { class: 'field__hint', text: 'The front drawing is laid flat at the dashed line. From above and in 3D you see it as it really is.' });
