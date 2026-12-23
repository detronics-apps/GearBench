/**
 * What people who design gearboxes for a living know, and beginners do not. Pure.
 *
 * Every lesson has the same shape, taken from the one about 11 and 41 teeth:
 * what you would do at first, what goes wrong, and what engineers do instead.
 * Then the numbers from the reader's own train, and a button that shows it.
 *
 * `apply` changes the reader's own train. `example` puts another in its place,
 * and the page keeps theirs so they can have it back.
 */

import {
  PRESETS, isWheel, createTrain, createShaft, nodeById, updateNode, geometryOf, widthOf, materialIdOf, solveTrain,
} from './train.js';
import { layoutTrain } from './layout.js';
import { gearboxOf } from './gearbox.js';
import { shaftLoads, shaftStatics, assumedLoads } from './loads.js';
import { contactRatio, grooveOf } from './gearmath.js';
import { addTensioner, tightRun } from './loop.js';
import { keyTorque } from './shaft.js';
import { factorsOf } from './strength.js';
import { huntingOf } from './hunting.js';
import { fmtNum, gcd } from './format.js';

const boxOf = (model) => { const layout = layoutTrain(model); const result = solveTrain(model); return { layout, result, box: gearboxOf(model, layout, result) }; };
const size = (box) => ['length', 'height', 'width'].map((k) => Math.round(box.size[k])).join(' × ');

/** The first pair of plain gears that touch, small one first. */
export function firstPair(model) {
  for (const node of model.nodes) {
    const parent = node.parent && nodeById(model, node.parent);
    if (parent?.kind !== 'gear' || !['mesh', 'internal'].includes(node.link)) continue;
    const [small, big] = parent.z <= node.z ? [parent, node] : [node, parent];
    return { small, big, ratio: big.z / small.z, internal: node.link === 'internal' };
  }
  return null;
}
const NO_PAIR = 'Your train has no two gears that touch, so there is nothing to work out here.';
const onPair = (fn) => (ctx) => { const pair = firstPair(ctx.model); return pair ? fn(pair, ctx) : NO_PAIR; };
/** A small sprocket pulls a big one: the plainest chain there is, for the lessons about chains. */
export const chainDrive = () => ({
  ...createTrain(),
  nodes: [
    { id: 'g1', kind: 'gear', name: 'Motor', z: 17, parent: null, link: null, angle: 0, chain: '08B' },
    { id: 'g2', kind: 'gear', name: 'Wheel', z: 45, parent: 'g1', link: 'chain', angle: 0, distance: 300, chain: '08B' },
  ],
  inputTorque: 10,
  nextId: 3,
});
/** A starting point with a loose wheel on its slack run, and the push on it there and on the other run. */
const tensioned = () => { const model = chainDrive(); return addTensioner(model, 'g2', solveTrain(model).speeds); };
const slantAll = (model, helix) => ({ ...model, nodes: model.nodes.map((n) => (n.kind === 'gear' && !n.chain ? { ...n, helix, betaDeg: 20 } : n)) });

export const LESSONS = [
  {
    id: 'hunting', title: 'Why 11:41 and not 10:40',
    start: 'You need about four to one, so you cut 10 teeth and 40.',
    wrong: 'Ten goes into forty four times, so each tooth on the small gear meets the same four teeth for ever. One rough tooth hammers those four until they fail.',
    instead: 'Pick numbers that share no divisor. With 11 and 41 every tooth meets every other one in turn, and the wear is spread out so evenly that the gears polish each other.',
    numbers: onPair(({ small, big }) => {
      const h = huntingOf(small.z, big.z);
      return `Yours: ${small.z} and ${big.z}, biggest shared divisor ${gcd(small.z, big.z)}\nOne tooth on ${small.name} meets ${h.partners} of the ${big.z} on ${big.name}`;
    }),
    label: 'Show me 11 and 41', example: () => PRESETS.hunting.build(), selected: 'g2', mark: 'g1',
  },
  {
    id: 'split', title: 'Split a big reduction in two',
    start: 'You want nine to one, so you put a small gear on a gear nine times its size.',
    wrong: 'The big one gets enormous, and the box has to go round it. Nearly all of that box is air.',
    instead: 'Do it in two steps of three. Ratios multiply, sizes only add. Past about six to one in a single pair, two stages win.',
    numbers: () => {
      const one = { ...createTrain(), nodes: createTrain().nodes.map((n) => (n.id === 'g2' ? { ...n, z: 162 } : n)) };
      const two = PRESETS.compound.build();
      return `One pair, 18 : 162      ${size(boxOf(one).box)} mm\nTwo pairs of 18 : 54    ${size(boxOf(two).box)} mm\n\nThe same 9 : 1 out of both.`;
    },
    label: 'Show me two stages', example: () => PRESETS.compound.build(), selected: 'g2',
  },
  {
    id: 'pinion-first', title: 'The small gear dies first',
    start: 'You make both gears of the same steel, because they push on each other equally hard.',
    wrong: 'The small one goes round more often, so each of its teeth is used more. It also has the thinner teeth. It is worn out while the big one is hardly run in.',
    instead: 'Make the small gear of harder steel. It costs little, because it is small, and then the two wear out together.',
    numbers: onPair(({ small, big, ratio }, { strength }) => `${small.name} turns ${fmtNum(ratio, 3)} times for each turn of ${big.name}\nso each of its teeth is hit ${fmtNum(ratio, 3)} times as often.${strength.gears[small.id] && strength.gears[big.id] ? `\n\nBending, of what they can take: ${small.name} ${fmtNum(strength.gears[small.id].use * 100, 2)}%, ${big.name} ${fmtNum(strength.gears[big.id].use * 100, 2)}%` : ''}`),
    label: 'Harden my small gear', apply: (model) => { const p = firstPair(model); return p && materialIdOf(model, p.small) !== 'hardened' ? { model: updateNode(model, p.small.id, { material: 'hardened' }), selected: p.small.id } : null; },
  },
  {
    id: 'wider-pinion', title: 'Make the small gear a little wider',
    start: 'You make two gears of exactly the same width and line them up.',
    wrong: 'They never line up exactly. Half a millimetre out on the shaft and half a millimetre of tooth is doing nothing, while a step wears into the other gear.',
    instead: 'Give the small one a millimetre or two extra. Then the full width of the big one is always in use. It is the small one that gets it because extra width costs least there.',
    numbers: onPair(({ small, big }, { model }) => `Yours: ${small.name} ${fmtNum(widthOf(model, small), 4)} mm, ${big.name} ${fmtNum(widthOf(model, big), 4)} mm\nA good start: ${big.name}, plus one module (${fmtNum(geometryOf(model, big).mn, 3)} mm)`),
    label: 'Widen my small gear', apply: (model) => {
      const p = firstPair(model);
      if (!p || widthOf(model, p.small) > widthOf(model, p.big)) return null;
      return { model: updateNode(model, p.small.id, { width: Math.round((widthOf(model, p.big) + geometryOf(model, p.big).mn) * 10) / 10 }), selected: p.small.id, view: 'box' };
    },
  },
  {
    id: 'idler', title: 'A middle gear is bent both ways',
    start: 'You put a gear in between to turn the direction round. It changes no ratio, so you give it no thought.',
    wrong: 'The gear before pushes its teeth one way and the gear after pushes them the other. On every turn each tooth is bent back and forth, and steel tires much sooner from that than from bending one way.',
    instead: 'Count on a middle gear for about 70% of what the same gear could do elsewhere. Make it wider or harder, or do without it.',
    numbers: ({ strength, model }) => {
      const id = Object.keys(strength.gears).find((k) => strength.gears[k].idler && nodeById(model, k));
      return id ? `${nodeById(model, id).name} is one. It may carry ${fmtNum(strength.gears[id].torque, 3)} N·m, and would be allowed ${fmtNum(strength.gears[id].torque / factorsOf(model).idler, 3)} anywhere else.` : 'There is none in your train at the moment.';
    },
    label: 'Show me one', example: () => PRESETS.idler.build(), selected: 'g2',
  },
  {
    id: 'same-hand', title: 'Two slanted gears on one shaft lean the same way',
    start: 'You choose slanted teeth because they run quietly, and pick left or right as it comes.',
    wrong: 'Slanted teeth push sideways, like a screw. Two on one shaft can add up, and one bearing takes the whole lot.',
    instead: 'Give both gears on a shaft the same hand. One is being driven and the other is driving, so the two pushes go opposite ways and partly cancel. This bench does that for you.',
    numbers: () => {
      const model = slantAll(PRESETS.compound.build(), 'helical');
      const { box, result } = boxOf(model);
      const push = shaftLoads(model, box, result).g2.map((l) => l.fz);
      return `Middle shaft of a 9 : 1 train with 20° teeth, 1 N·m in:\n\nSame hand       ${fmtNum(Math.abs(push[0] + push[1]), 3)} N sideways\nOpposite hands  ${fmtNum(Math.abs(push[0]) + Math.abs(push[1]), 3)} N sideways`;
    },
    label: 'Show me that shaft', example: () => slantAll(PRESETS.compound.build(), 'helical'), selected: 'g2', view: 'box',
  },
  {
    id: 'middle-gap', title: 'Leave a gap in the middle of a double slant',
    start: 'You use double slanted teeth so the two sideways pushes cancel, and let the halves meet in a neat point.',
    wrong: 'That point is the stiffest spot on the tooth, so it takes the load first and chips. Oil is squeezed towards it with nowhere to go. And a cutter cannot reach into the corner.',
    instead: 'Cut a groove round the middle, down to the foot of the teeth. A square one is easy on a machine. A V holds itself up in a 3D printer, so it needs no support.',
    numbers: () => {
      const model = slantAll(createTrain(), 'double');
      const node = model.nodes[0];
      const width = widthOf(model, node);
      const [square, vee] = ['square', 'vee'].map((groove) => grooveOf(geometryOf(model, { ...node, groove }), width));
      return `Module ${fmtNum(model.defaults.m, 3)}, ${fmtNum(width, 3)} mm wide:\n\nSquare  ${fmtNum(square.width, 3)} mm gap, ${fmtNum(width - square.lost, 3)} mm of tooth left\nV       ${fmtNum(vee.width, 3)} mm gap, ${fmtNum(width - vee.lost, 3)} mm of tooth left\n\nMake the gear wider by what the gap takes.`;
    },
    label: 'Show me one', example: () => { const t = slantAll(createTrain(), 'double'); return { ...t, nodes: t.nodes.map((n) => ({ ...n, groove: 'vee' })) }; }, selected: 'g2', view: 'box',
  },
  {
    id: 'contact', title: 'More than one tooth must always be touching',
    start: 'You pick a few big teeth, because big teeth are strong.',
    wrong: 'With few teeth there is a moment when one pair lets go before the next has taken over. The load drops onto the next tooth with a knock, on every tooth, thousands of times an hour.',
    instead: 'Keep the average number of pairs touching above 1.2. More and smaller teeth give a higher number at the same size, and slanted teeth higher still.',
    numbers: onPair(({ small, big }, { model }) => {
      const [a, b] = [small, big].map((n) => geometryOf(model, n));
      return `${small.name} and ${big.name}: ${fmtNum(contactRatio(a, b), 3)} pairs touching on average`;
    }),
    label: 'Halve my teeth, double the count', apply: (model) => {
      if (model.nodes.some((n) => isWheel(n) || n.kind === 'planetary' || n.m) || model.defaults.m < 1 || model.nodes.some((n) => n.z > 150)) return null;
      return { model: { ...model, defaults: { ...model.defaults, m: model.defaults.m / 2 }, nodes: model.nodes.map((n) => ({ ...n, z: n.z * 2 })) } };
    },
  },
  {
    id: 'undercut', title: 'Seventeen teeth, and how to get away with twelve',
    start: 'You want a small gear, so you cut one with 12 teeth.',
    wrong: 'Below 17 teeth the cutter digs into the foot of each tooth on its way out. The tooth is thinnest exactly where it bends hardest.',
    instead: 'Use 17 or more where there is room. Where there is not, pull the cutter out a little: that is called profile shift, and it gives back the thick foot. Give the big gear the opposite shift and the shafts can stay where they are.',
    numbers: ({ model }) => {
      const low = model.nodes.filter((n) => n.kind === 'gear' && !isWheel(n) && n.link !== 'internal').sort((a, b) => a.z - b.z)[0];
      if (!low) return NO_PAIR;
      const g = geometryOf(model, low);
      return `Smallest of yours: ${low.name}, ${low.z} teeth. ${g.undercut ? `The cutter digs in. A shift of ${fmtNum(g.xMin / g.haCoef, 2)} cures it.` : 'The foot of the tooth is whole.'}`;
    },
    label: 'Show me 12, shifted', example: () => { const t = createTrain(); return { ...t, nodes: [{ ...t.nodes[0], z: 12, x: 0.3 }, { ...t.nodes[1], z: 37, x: -0.3 }] }; }, selected: 'g1',
  },
  {
    id: 'inertia', title: 'Gears make a heavy load feel light',
    start: 'You choose a motor strong enough to keep the load turning.',
    wrong: 'Then it will not get going. Speeding up a heavy wheel takes far more than keeping it turning, and that is what trips the motor.',
    instead: 'Look at the ratio squared. Through a reduction the load turns slower and the motor has more leverage on it, so its weight counts for the ratio times the ratio less.',
    numbers: ({ ratio }) => (ratio ? `Yours is ${fmtNum(Math.abs(ratio), 4)} : 1\nA wheel on the output feels ${fmtNum(ratio ** 2, 4)} times lighter to the motor.` : 'Your train has no single output, so there is no one answer.'),
    label: 'Show me nine to one', example: () => PRESETS.compound.build(), selected: 'g4',
  },
  {
    id: 'losses', title: 'Every pair takes its cut',
    start: 'You add stages until the ratio is right. The sums say no power is lost.',
    wrong: 'Each pair of gears loses a little to rubbing, one to three percent, and it goes into heat. Many small steps add up, and the box gets hot.',
    instead: 'Use as few stages as the size allows, and count about 2% for each. The heat matters more than the lost power: it is what ages the oil.',
    numbers: ({ model }) => {
      const n = model.nodes.filter((x) => ['mesh', 'internal', 'bevel'].includes(x.link)).length;
      const worms = model.nodes.some((x) => x.link === 'worm') ? '\nA worm is not in this: it loses far more. See its own explanation.' : '';
      return `Yours has ${n} pair${n === 1 ? '' : 's'} of gears.\n0.98${n > 1 ? `^${n}` : ''} = ${fmtNum(0.98 ** n * 100, 3)}% comes out, if every one is in the path.${worms}`;
    },
  },
  {
    id: 'near-bearing', title: 'Put the gear close to a bearing',
    start: 'You leave plenty of room and put the gear in the middle of a long shaft.',
    wrong: 'The shaft bends like a plank. When it bends the teeth meet at a corner instead of along their whole width, and it gets noisy long before anything breaks.',
    instead: 'Keep the shaft short, and put the hardest-pushed gear next to a bearing. Halving the distance between the bearings makes the same shaft eight times stiffer.',
    numbers: () => {
      const of = (clearance) => {
        const model = { ...createShaft(), inputTorque: 10, box: { mode: 'rect', clearance, wall: 6, base: null } };
        const { box } = boxOf(model);
        return shaftStatics(box.shafts[0], assumedLoads(model, box, box.shafts[0])).moment;
      };
      return `One gear, 10 N·m, between two bearings:\n\n16 mm of room beside it   bends the shaft with ${fmtNum(of(16), 3)} N·m\n60 mm of room beside it   ${fmtNum(of(60), 3)} N·m`;
    },
    label: 'Open the shafts page', go: 'shaft',
  },
  {
    id: 'play', title: 'Leave room between the teeth',
    start: 'You draw the gears so they fit perfectly, with no gap at all.',
    wrong: 'They jam. There is no room for oil, for the metal to grow as it warms up, or for a tooth that came out a hair too thick.',
    instead: 'Make every tooth a little thinner. The gap is called backlash. About a twentieth of the module does for cut metal, and a 3D printer needs more, around 0.2 mm.',
    numbers: ({ model }) => `Your module is ${fmtNum(model.defaults.m, 3)}, so about ${fmtNum(model.defaults.m / 20, 2)} mm for metal.\nIt is set to ${fmtNum(model.defaults.backlash, 3)} mm now.`,
    label: 'Add 0.2 mm to my train', apply: (model) => (model.defaults.backlash ? null : { model: { ...model, defaults: { ...model.defaults, backlash: 0.2 } } }),
  },
  {
    id: 'one-free', title: 'Hold one bearing, leave the other free',
    start: 'You fix both bearings firmly, so nothing can move.',
    wrong: 'The box warms up and the shaft grows longer. It has nowhere to go, so it squeezes the balls in both bearings and they wear out long before their time.',
    instead: 'Hold one bearing on both sides and let the other slide in its hole. The drawing on the Shafts page says which is which.',
    numbers: ({ box }) => {
      const longest = [...box.shafts].sort((a, b) => b.design.length - a.design.length)[0];
      const { length } = longest.design;
      return `${longest.name} is ${fmtNum(length, 3)} mm long. Steel grows 12 thousandths of a millimetre per metre per degree:\n\n${fmtNum(length, 3)} × 0.000012 × 50 °C = ${fmtNum(length * 0.000012 * 50, 2)} mm\n\nThe play inside a small ball bearing is about 0.01 mm.`;
    },
    label: 'Open the shafts page', go: 'shaft',
  },
  {
    id: 'weak-link', title: 'Choose what breaks',
    start: 'You make every part as strong as you can.',
    wrong: 'One day it jams, and something has to give. If you did not choose, it will be a gear, and that takes the whole box apart.',
    instead: 'Make one cheap part the weakest on purpose, usually the key in the shaft. A key costs a few cents and is changed in ten minutes.',
    numbers: () => {
      const model = createShaft();
      const { box } = boxOf(model);
      const [key] = box.shafts[0].design.keys.filter((k) => k.for === 'g1');
      return `A ${fmtNum(key.width, 3)} × ${fmtNum(key.height, 3)} key, ${fmtNum(key.length, 3)} mm long, on a ${fmtNum(key.d, 3)} mm shaft:\n\nin steel      holds ${fmtNum(keyTorque(key, key.d, 'steel'), 3)} N·m\nin aluminium  holds ${fmtNum(keyTorque(key, key.d, 'aluminium'), 3)} N·m, and lets go first`;
    },
    label: 'Open the shafts page', go: 'shaft',
  },
  {
    id: 'chain-wear', title: 'Odd teeth on an even chain',
    start: 'You put a chain with an even number of links on a wheel with an even number of teeth.',
    wrong: 'The same links land on the same teeth over and over, just like 10 and 40. A stiff link wears its own few teeth into hooks.',
    instead: 'A chain nearly always has an even number of links, because inner and outer ones take turns. So give the wheels an odd number of teeth: 17, 19, 21, 23.',
    numbers: ({ chains }) => {
      const links = chains[0]?.links ?? 98;
      const z = chains[0] ? Math.min(chains[0].front.z, chains[0].rear.z) : 17;
      return `${chains[0] ? 'Yours' : 'For example'}: ${links} links on ${z} teeth, biggest shared divisor ${gcd(links, z)}\nEach link comes back to the same tooth after ${z / gcd(links, z)} rounds of the chain.${z % 2 ? '' : `\nWith ${z + 1} teeth that would be ${(z + 1) / gcd(links, z + 1)}.`}`;
    },
    label: 'Show me a chain drive', example: chainDrive, selected: 'g1',
  },
  {
    id: 'loose-side', title: 'Push on the loose side',
    start: 'The chain hangs slack, so you press a small wheel against whichever side is easy to reach.',
    wrong: 'The wheel that drives pulls one side tight, and that side carries all the work. Press there and you fight the whole pull. The bearing of your little wheel wears out, and the slack is still on the other side.',
    instead: 'Put the tensioner on the side that comes loose off the driving wheel. If the machine also runs backwards, the sides swap, so give each side one.',
    numbers: () => {
      const { model, id } = tensioned();
      const run = tightRun(model, nodeById(model, 'g2'), solveTrain(model).speeds);
      const [loose, tight] = [-run, run].map((r) => {
        const next = updateNode(model, id, { run: r });
        const { box, result } = boxOf(next);
        const [load] = shaftLoads(next, box, result)[id];
        return Math.hypot(load.fx, load.fy);
      });
      return `17 and 45 teeth, 1 N·m in, the same wheel in the same place:\n\nLoose side  ${fmtNum(loose, 3)} N on its bearing\nTight side  ${fmtNum(tight, 3)} N on its bearing`;
    },
    label: 'Show me one', example: () => tensioned().model, selected: 'g3',
  },
];
