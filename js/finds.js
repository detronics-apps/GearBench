/**
 * Things worth finding, and how the app knows you found them. Pure.
 *
 * A list of features is read once, before any of it means anything. This says
 * the same things at the moment they do: you did it, and here is what you did.
 *
 * Each one fires once, reads what really happened, and never the clock. Nothing
 * is locked behind them and there is no score. An app nobody has touched earns
 * none, because a badge for turning up teaches people to ignore the next one.
 */

import { nodeById, geometryOf } from './train.js';
import { gcd } from './format.js';
import { swungBy } from './halves.js';

const touching = (model) => model.nodes.filter((n) => ['mesh', 'internal', 'bevel', 'worm'].includes(n.link) && nodeById(model, n.parent)?.kind === 'gear');
const did = (what) => ({ events }) => events.includes(what);

export const FINDS = [
  /* -------------------------------------------------------- getting going -- */
  {
    id: 'ratio', name: 'Changed the ratio', group: 'Getting going',
    what: 'Slower always means stronger, by exactly the same amount. A pair of gears cannot give you both, and everything else on this bench is that one trade, repeated.',
    hint: 'Give a gear a different number of teeth and watch the numbers.',
    // Not with a worm: that loses too much for "exactly".
    earn: ({ model, ratio }) => model.nodes.length === 2 && !model.nodes.some((n) => n.link === 'worm') && !!ratio && Math.abs(Math.abs(ratio) - 3) > 1e-6,
  },
  {
    id: 'grew', name: 'Grew the train', group: 'Getting going',
    what: 'The gearbox grew with it: a shaft, two bearings and longer walls, all worked out from the one gear you added. Everything you add can be taken off again.',
    hint: 'One pair of gears is only the start. Add something to it.',
    earn: did('add'),
  },
  {
    id: 'expert', name: 'Read the small print', group: 'Getting going',
    what: 'Expert shows how each setting pulls on the others and what this bench leaves out. The sums are the same at every level. Only the amount on screen changes.',
    hint: 'There are three levels at the top. Try the far one.',
    earn: ({ state }) => state.ui.level === 'expert',
  },

  /* ---------------------------------------------- what gears really do -- */
  {
    id: 'idler', name: 'Found the gear that changes nothing', group: 'What gears really do',
    what: 'However big you make the middle gear, the ratio stays the same: it only turns the direction round. It works the hardest, though, because its teeth are bent both ways.',
    hint: 'Put a third gear in between two others, then change its size.',
    earn: ({ model, strength }) => Object.entries(strength.gears).some(([id, g]) => g.idler && !id.includes('.')) && !swungBy(model).size,
  },
  {
    id: 'hunting', name: 'Shared out the wear', group: 'What gears really do',
    what: 'These two tooth counts share no divisor, so every tooth meets every other one before the pattern repeats. That is why real gearboxes are full of odd numbers like 11 and 41.',
    hint: 'Find two tooth counts that nothing divides into both of.',
    // A worm has one tooth, or a few, and those meet every other one anyway.
    earn: ({ model }) => touching(model).some((n) => n.link !== 'worm' && gcd(n.z, nodeById(model, n.parent).z) === 1),
  },
  {
    id: 'corner', name: 'Turned a corner', group: 'What gears really do',
    what: 'Two cones roll on each other just as well as two tins, as long as their points come together. That is where the two shafts would cross.',
    hint: 'Not every shaft lies beside the last one. Add a gear that goes round a corner.',
    earn: ({ model }) => model.nodes.some((n) => n.link === 'bevel'),
  },
  {
    id: 'worm', name: 'Turned it with a screw', group: 'What gears really do',
    what: 'One turn of the worm moves the wheel on by one tooth, so a single step gives what would take an ordinary train two or three. The price is that it slides instead of rolls, and a good part of the work turns into heat.',
    hint: 'There is a gear that has only one tooth. Let it turn another one.',
    earn: ({ model }) => model.nodes.some((n) => n.link === 'worm'),
  },
  {
    id: 'uneven', name: 'Left the circle behind', group: 'What gears really do',
    what: 'The shafts stay where they are, because the wide place of one always meets the narrow place of the other. What it turns goes faster and slower on every turn, and that is just what a pump for oil or a machine with a quick way back needs.',
    hint: 'Who says that a gear has to be round?',
    earn: ({ model }) => model.nodes.some((n) => n.shape),
  },
  {
    id: 'undercut', name: 'Went below seventeen', group: 'What gears really do',
    what: 'With this few teeth the cutter digs into the foot of each one, right where it bends. Profile shift pulls the cutter back out, and then even eleven teeth will do.',
    hint: 'How few teeth can a gear have before something goes wrong?',
    earn: ({ model }) => model.nodes.some((n) => n.kind === 'gear' && !n.chain && geometryOf(model, n).undercut),
  },
  {
    id: 'multiplied', name: 'Multiplied two stages', group: 'What gears really do',
    what: 'Two gears on one shaft let the ratios multiply: three times three is nine. One pair giving nine would need a wheel nine times the size of the other.',
    hint: 'Get more than eight to one without a giant wheel.',
    earn: ({ model, ratio }) => Math.abs(ratio || 0) >= 8 && touching(model).length >= 2 && model.nodes.every((n) => !n.z || n.z <= 100),
  },
  {
    id: 'reverse', name: 'Found reverse', group: 'What gears really do',
    what: 'Hold the carrier and the planets can only spin on the spot, so they pass the turning on backwards. This is how an automatic gearbox reverses without a single gear being moved.',
    hint: 'In a planetary set, hold the part that carries the planets.',
    earn: ({ state }) => state.planetary.fixed === 'carrier',
  },
  {
    id: 'stages', name: 'Stacked two stages', group: 'What gears really do',
    what: 'The carrier of one set turns the sun of the next, so the ratios multiply while the gearbox stays as thin as it was. Every small gearmotor is a row of these inside one long ring.',
    hint: 'One planetary set can turn the next one.',
    earn: ({ model, state }) => state.planetary.stages > 1 || model.nodes.some((n) => n.kind === 'planetary' && nodeById(model, n.parent)?.kind === 'planetary'),
  },
  {
    id: 'herringbone', name: 'Cancelled the push', group: 'What gears really do',
    what: 'Slanted teeth run quietly but shove the shaft sideways. Two slants the opposite way in one gear shove against each other, and the bearings never feel it.',
    hint: 'Slanted teeth push sideways. There is a tooth shape that does not.',
    earn: ({ model, state }) => model.nodes.some((n) => n.helix === 'double') || state.gear.helix === 'double',
  },
  {
    id: 'shifted', name: 'Changed gear', group: 'What gears really do',
    what: 'All you did was move the chain to another wheel on the same shaft. Look down the list of ratios: on most bicycles two or three of them are nearly the same.',
    hint: 'Start from the bicycle and make the back wheel go faster.',
    earn: did('shift'),
  },
  {
    id: 'straight', name: 'Made something slide', group: 'What gears really do',
    what: 'A rack is a gear so big that its edge is straight. Turning becomes sliding, π times the pitch diameter for every turn, until the teeth run out. That is why it always has to come back.',
    hint: 'Every gear here goes round. One kind of gear goes along.',
    earn: ({ model }) => (model.racks ?? []).length > 0,
  },
  {
    id: 'halves', name: 'Went back without turning back', group: 'What gears really do',
    what: 'The motor only ever goes one way, and still something goes there and back. Where a gear has no teeth it lets go, so two of them can take turns: one pushes it there, and the other brings it back.',
    hint: 'Take teeth out of two gears that both push the same one.',
    earn: ({ model }) => swungBy(model).size > 0,
  },

  /* ------------------------------------------------------- worth finding -- */
  {
    id: 'swapped', name: 'Swapped the pictures', group: 'Worth finding',
    what: 'The small window is a button, like on a video call. It works the same on every tab, and whichever picture is big is the one that zooms.',
    hint: 'Tap the little picture in the corner.',
    earn: ({ state }) => state.view.main !== 'gears',
  },
  {
    id: 'turned', name: 'Walked round it', group: 'Worth finding',
    what: 'In 3D you can see what the flat drawings only hint at: the slant of the teeth, the keys in the shafts and which gears sit behind which. Turn the walls off under View to look inside.',
    hint: 'One of the pictures can be turned round with a finger.',
    earn: did('orbit'),
  },
  {
    id: 'swung', name: 'Swung a gear round', group: 'Worth finding',
    what: 'The teeth stay in mesh wherever you put it, and no speed changes. The box does, so this is the cheapest way there is to make a gearbox fit.',
    hint: 'A selected gear has a handle.',
    earn: did('swing'),
  },
  {
    id: 'shaft', name: 'Took a shaft out', group: 'Worth finding',
    what: 'The shaft you are working on is still the one in the gearbox. Change a step or a bearing here and the train, the box and the parts list change with it.',
    hint: 'A shaft in the train has a page of its own.',
    earn: ({ state }) => state.tool === 'shaft' && !!state.shaftOf,
  },
  {
    id: 'made', name: 'Took it off the screen', group: 'Worth finding',
    what: 'Those files are full size, in millimetres, holes and keyways included. Cut or print one pair first and see how they run before you make the rest.',
    hint: 'What you draw here can be cut or printed.',
    earn: did('export'),
  },
  {
    id: 'shared', name: 'Sent one on', group: 'Worth finding',
    what: 'The whole design is inside the link itself. Nothing was uploaded, so the link works for as long as the app does and nobody else has a copy.',
    hint: 'Somebody else can open exactly what you have here.',
    earn: did('share'),
  },
];

export const FIND_GROUPS = [...new Set(FINDS.map((f) => f.group))];

/** What this snapshot earns that is not held yet. One bad condition never takes the rest down. */
export function newlyFound(snap, held = {}) {
  return FINDS.filter((f) => {
    if (held[f.id]) return false;
    try { return !!f.earn(snap); } catch { return false; }
  }).map((f) => f.id);
}

export const findCount = (held = {}) => ({ found: FINDS.filter((f) => held[f.id]).length, all: FINDS.length });

/** Only finds that exist, and only dates, whatever a saved file says. */
export const cleanFound = (raw) => Object.fromEntries(FINDS
  .filter((f) => typeof raw?.[f.id] === 'string').map((f) => [f.id, raw[f.id].slice(0, 30)]));
