/**
 * The help content, and the search over it. Pure.
 *
 * A newcomer searches for what *they* would call the thing — "backwards",
 * "make it slower", "cut one" — not what the screen says. The alias map is the
 * translator between the two, and it is the reason the search finds anything.
 */

/** App term → the everyday phrases that mean it. */
export const SEARCH_ALIASES = {
  ratio: ['how much slower', 'speed up', 'slow down', 'gearing', 'reduction', 'step up', 'step down'],
  module: ['tooth size', 'how big', 'size of teeth', 'pitch', 'dp'],
  mesh: ['connect', 'join', 'touch', 'next to', 'engage', 'link'],
  shaft: ['same axle', 'stack', 'on top of', 'compound', 'two gears together'],
  ring: ['internal', 'inside', 'annulus', 'outer gear'],
  planetary: ['epicyclic', 'sun', 'carrier', 'planets', 'hub gear', 'gearmotor', 'stages', 'multi-stage'],
  direction: ['backwards', 'reverse', 'which way', 'clockwise', 'anticlockwise', 'turns the other way'],
  dxf: ['cad', 'cut', 'laser', 'cnc', 'export', 'fusion', 'machine it', '3d print'],
  stl: ['3d print', 'printer', 'slicer', '3d file', '3mf', 'step file', 'solid'],
  '3d': ['three d', 'turn it round', 'look inside', 'perspective', 'model'],
  chain: ['bicycle', 'bike', 'sprocket', 'cog', 'derailleur', 'links', 'motorbike'],
  oil: ['lubricant', 'grease', 'lubricate', 'maintenance', 'service', 'how often'],
  pdf: ['report', 'document', 'save as pdf', 'print everything', 'datasheet', 'drawing pack', 'assembly instructions', 'on paper'],
  'parts list': ['bill of materials', 'bom', 'shopping list', 'what do i buy', 'csv', 'spreadsheet'],
  belt: ['timing belt', 'gt2', 'htd', 't5', 't2.5', 'mxl', 'pulley', 'flange', '3d printer', 'steps per mm', 'toothed belt', 'double pulley', 'two belts'],
  bush: ['brass', 'bronze', 'bushing', 'sleeve', 'plain bearing', 'no ball bearing', 'sliding bearing'],
  slot: ['slotted hole', 'wing nut', 'butterfly nut', 'adjustable', 'clamp the shaft'],
  motor: ['nema', 'nema 17', 'nema 23', 'nema 14', 'stepper', 'step motor', 'gearmotor', 'geared motor', 'motor mount', 'flange', 'pilot', 'bolt pattern'],
  screws: ['bolt', 'bolts', 'fasten', 'close the lid', 'lid', 'm3', 'm4', 'thread', 'tap', 'cap head'],
  halves: ['split', 'split box', 'split housing', 'two halves', 'clamshell', 'open between the shafts', 'dowel pins', 'top half', 'bottom half', 'parting line'],
  gasket: ['seal', 'sealing', 'leak', 'oil leaks', 'o-ring', 'paper gasket', 'sealing paste', 'between the halves'],
  feet: ['flange', 'mounting holes', 'mount', 'bolt it down', 'fix to a table', 'bracket', 'mounting plate'],
  rack: ['straight gear', 'linear', 'slide', 'back and forth', 'rack and pinion', 'stroke', 'travel', 'gripper', 'steering', 'reciprocating'],
  'missing teeth': ['take teeth out', 'delete teeth', 'remove a tooth', 'hide teeth', 'half gear', 'mutilated gear', 'intermittent', 'index', 'step by step', 'sector gear', 'gap in the teeth'],
  worm: ['worm', 'worm gear', 'worm wheel', 'screw', 'thread', 'self-locking', 'self locking', 'holds by itself', 'hold a load', 'winch', 'hoist', 'tuning', 'efficiency', 'friction', 'lead angle', 'heat', 'big reduction', 'slow and strong'],
  corner: ['bevel', 'bevel gear', 'mitre', 'miter', 'right angle', '90 degrees', 'angle gear', 'cone', 'conical', 'crown', 'turn the drive', 'square shafts', 'crossing', 'mounting distance'],
  shape: ['oval', 'elliptical', 'ellipse', 'square gear', 'triangular', 'non-circular', 'noncircular', 'eccentric', 'off centre', 'cam', 'quick return', 'variable speed', 'flow meter', 'not round'],
  servo: ['rc servo', 'hobby servo', 'sg90', 'mg996r', 'mg90s', 'servo horn', 'servo arm', 'servo motor', '180 degrees'],
  'back and forth': ['reverse without a motor that reverses', 'oscillate', 'alternate', 'there and back', 'left and right', 'one-way motor', 'mangle', 'reciprocating'],
  tensioner: ['jockey wheel', 'idler', 'slack', 'too loose', 'tighten', 'sagging', 'spring'],
  groove: ['slot', 'gap', 'notch', 'relief', 'herringbone', 'double helical'],
  forces: ['force diagram', 'moment', 'bending', 'shear', 'beam', 'f1', 'free body'],
  handle: ['drag', 'move a gear', 'swing', 'rotate', 'lock', 'pin it'],
  'play between teeth': ['backlash', 'clearance', 'jam', 'too tight', 'gap', 'tolerance'],
  'end stop': ['shoulder', 'collar', 'snap ring', 'circlip', 'steps in the shaft', 'flange'],
  'things to find': ['achievements', 'hidden', 'explore', 'secrets', 'badges'],
  bore: ['hole', 'shaft hole', 'centre hole', 'mount'],
  keyway: ['key', 'slot', 'grub screw', 'fix to shaft', 'stop it slipping'],
  'free to turn': ['loose', 'idle', 'spins on the shaft', 'not driven', 'different speeds', 'coaxial', 'freewheel', 'clock', 'change gear', 'two speeds on one shaft'],
  'stands still': ['stationary shaft', 'fixed shaft', 'axle', 'no bearings', 'press fit', 'bolted shaft'],
  spline: ['splined', 'many keys', 'sliding gear'],
  hexagon: ['hex', 'hexagonal', 'six sided', 'hex bar', 'hex shaft', 'allen'],
  same: ['copy', 'copies', 'duplicate', 'identical', 'pattern', 'repeat', 'circular pattern', 'link gears', 'evenly spaced'],
  holes: ['cutout', 'cut out', 'lighter', 'weight', 'lightening', 'spokes', 'save material', 'drill'],
  pin: ['handle', 'crank', 'peg', 'cam follower', 'knob'],
  dowel: ['steel pin', 'rod', 'filament', 'lock gears together', 'stacked gears', 'join two gears', 'bolt together', 'pins between gears'],
  torque: ['force', 'strength', 'power', 'stronger', 'pulling power'],
  undercut: ['weak tooth', 'thin root', 'too few teeth'],
  share: ['send', 'link', 'url', 'show someone'],
  drive: ['input', 'motor', 'driven by', 'power it'],
  'marked tooth': ['defect', 'chipped tooth', 'broken tooth', 'paint a tooth', 'which teeth meet', 'damage', 'marker'],
  hunting: ['11:41', '10:40', 'odd teeth', 'wear', 'same teeth', 'prime', 'uneven wear', 'why not 4:1'],
  gearbox: ['box', 'housing', 'enclosure', 'case', 'casing', 'shrink wrap', 'walls'],
  fit: ['too big', 'scale', 'resize', 'make it smaller', 'space', 'maximum size'],
  helical: ['slanted', 'angled teeth', 'herringbone', 'double helical', 'quiet', 'noise'],
  bearing: ['ball bearing', '608', 'shaft support', 'how long does it last'],
  interactive: ['full screen', 'phone', 'touch', 'tap', 'pinch', 'zoom'],
  hold: ['fixed', 'stationary', 'ground', 'bolt it', 'casing'],
};

/**
 * Fold an item's alias phrases into its searchable text, so a query in the
 * user's words matches an item written in the app's words.
 */
export function searchText(text) {
  const low = String(text || '').toLowerCase();
  let extra = '';
  for (const [term, synonyms] of Object.entries(SEARCH_ALIASES)) {
    if (low.includes(term)) extra += ` ${synonyms.join(' ')}`;
  }
  return `${text}${extra}`;
}

/** Every word must appear — "ring ratio" narrows the list, it does not widen it. */
export function guideMatches(text, query) {
  if (!query) return true;
  const hay = searchText(text).toLowerCase();
  return String(query).toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** One searchable blob per item, so the same query filters every kind at once. */
export const howtoText = (h) => `${h.category} ${h.title} ${h.steps.join(' ')}`;
export const faqText = (f) => `${f.q} ${f.a}`;
export const featureText = (f) => `${f.name} ${f.where} ${f.what}`;

export const HOWTOS = [
  {
    id: 'first-train', title: 'Build a gear train from scratch', category: 'Getting started',
    steps: [
      'Open Gear train. Pick a starting point under "Start from" — Simple train is the shortest one.',
      'Click a gear in the Gears list to select it, then set its Teeth in the Selected panel.',
      'Under Add, choose how the next gear attaches: Meshed, Inside a ring, Same shaft or Toothed belt.',
      'Type the input speed straight into the Input tile under the drawing.',
      'Read the Overall ratio tile. Above 1 is a reduction — slower, and stronger by the same factor.',
    ],
  },
  {
    id: 'change-direction', title: 'Make the output turn the other way', category: 'Gear train',
    steps: [
      'Every external mesh reverses direction, so an odd number of meshes reverses the output and an even number does not.',
      'Add one more gear with Add → Meshed. Its size changes nothing about the ratio if it sits between two others — that is an idler.',
      'Or use Add → Inside a ring, which keeps the direction the same.',
      'Check the Output tile: it names the direction in words.',
    ],
  },
  {
    id: 'big-reduction', title: 'Get a large reduction without a huge gear', category: 'Gear train',
    steps: [
      'One mesh runs out of room past about 7:1 — the wheel gets absurd.',
      'Add a gear with Same shaft to the driven gear. That is a countershaft, and it costs no ratio by itself.',
      'Mesh the next gear onto that one. The two stages multiply: 3:1 then 3:1 is 9:1.',
      'Or use a planetary set, which gets 1 + z_ring/z_sun in line with the input shaft.',
    ],
  },
  {
    id: 'gearbox', title: 'Turn a gear train into a gearbox', category: 'Gearbox',
    steps: [
      'Open Gear train. The small picture in the corner is the same train from above, with the lid off. Tap it to make it the big one.',
      'Click a shaft in it. Under Shaft, say whether it is the input, an idler that stays inside, or an output.',
      'Pick which side an input or output comes out of: top, bottom or both.',
      'Under Gearbox, choose Rectangle, Shrink-wrap or No box.',
      'The shaft diameter and the bearings are picked for you. Switch to Advanced to set them yourself, or to give a shrink-wrapped box a flat base.',
    ],
  },
  {
    id: 'mount', title: 'Screw the lid on, and bolt the gearbox down', category: 'Gearbox',
    steps: [
      'Switch to Advanced and open Screws and feet on the Gear train tab. In Interactive, tap the wall of the box and press Screws.',
      'Choose a size under Screws in the lid. They go all round, one at every corner and never too far apart. A wall that is too thin gets a thicker place round each screw.',
      'Choose a size under Feet to bolt it down. Both sides of the flat bottom get a strip with holes in it. A shrink-wrapped box gets a flat base with them.',
      'A printed box needs nothing more: the screws cut their own thread in it. In metal, cut the thread first.',
      'Parts list says which screws to buy, and how long. The 3D files, the DXF and the report have all the holes in them.',
    ],
  },
  {
    id: 'split-box', title: 'Make a gearbox that opens between the shafts', category: 'Gearbox',
    steps: [
      'Switch to Advanced and open Screws and feet on the Gear train tab. In Interactive, tap the wall of the box, press + and choose Open it between the shafts.',
      'Under It opens, choose Between the shafts. The box is now two halves with an edge all round, and bolts and nuts through that. One bolt sits right beside every shaft, and two pins put the halves back in the same place every time.',
      'It needs all the shafts in one straight line, seen from the front. If they are not, the box keeps its lid and says which one is out of line. Put the shafts in line does it for you, if there is room.',
      'Choose what goes between the halves. The app takes its thickness off the two halves, so the holes for the bearings are round once it is in.',
      'Under Export, Gasket (DXF) is its shape with every hole in it. The 3D files have both halves, lying down to be printed.',
      'Start from the Idler example to see one. Its double helical gears cannot slide into each other from the end, so a box like this is the usual way to build them.',
    ],
  },
  {
    id: 'worm', title: 'Turn a wheel with a worm', category: 'Gear train',
    steps: [
      'The quickest way: Start from → Worm gear. The worm has one thread and the wheel 40 teeth, so it goes 40 times slower in one step.',
      'In a train of your own, pick a gear and click Add → Worm. If that gear already has ordinary teeth in it, a worm is put beside it on the same shaft.',
      'Pick the worm and choose how many threads it has. One is the slowest, and the wheel cannot turn it back. With more, less is lost to rubbing. Pick the wheel to choose its teeth and on which side of the worm it sits.',
      'At Advanced you choose which way the thread goes round, how thick the worm is and how long. How it works says how much gets through, if the wheel stays where it is by itself, and how warm the box gets.',
      'Do not let it hold up something that could fall on somebody. Shaking and oil can make it creep, so that needs a brake as well.',
      'Print the wheel flat and the worm standing on its end. Dry plastic rubs a lot and gets warm, so turn it slowly and put some grease on it.',
    ],
  },
  {
    id: 'corner', title: 'Turn the drive round a corner', category: 'Gear train',
    steps: [
      'The quickest way: Start from → Round a corner. One shaft goes in, and two come out of the sides.',
      'In a train of your own, pick a gear and click Add → Round a corner. If that gear already has ordinary teeth in it, a cone is put beside it on the same shaft.',
      'Under Selected, choose which way the corner goes: right, up, left or down, as in the front drawing. That drawing is laid flat at the dashed line. From above and in 3D you see it as it really is.',
      'Everything you add behind the corner goes along: more gears, belts, another corner. The box becomes one rectangle round all of it, with a bearing in every wall that a shaft comes to.',
      'At Advanced you choose which side the narrow end points to and how long the teeth are. How it works says how far from the crossing each gear has to sit.',
      'Print both gears with their wide end down. A cone cannot be cut out of a plate, so the DXF has its shape from the side, for a lathe.',
    ],
  },
  {
    id: 'shape', title: 'Make an oval or a square gear', category: 'Gear train',
    steps: [
      'Start from Oval gears to see three in a row. The first and the last one turn exactly alike, and the one in the middle goes faster and slower twice in every turn.',
      'In a train of your own, pick a gear and open Shape at Advanced. Every gear it meshes with gets a shape that fits, and the shafts move to where they have to be.',
      'How far from round sets how uneven it turns. The graph under How this works shows the speed over one turn.',
      'More teeth on the first gear makes all sides longer. More teeth on another one gives it more sides, so an oval gear can turn a square one at half the speed.',
      'Swing the last gear of the three round, and it is not in step with the first one any more. That is a second way to change how the speed goes.',
      'They come out in the DXF, the 3D files and the report like any other gear. A ring, a rack, a belt and a chain need a round gear.',
    ],
  },
  {
    id: 'servo', title: 'Move something with a servo', category: 'Gearbox',
    steps: [
      'Start from Servo rack and see how the parts go together. In a train of your own, open Motor at Advanced and pick a servo.',
      'Say how far it turns. A rack, or any gear behind it, goes there and back with it. Or say how far the rack has to go, and the angle follows.',
      'Pick the arm you will use: two arms, four, or round. The gear gets a hollow in that shape, and the box puts the gear just where the arm is.',
      'Measure your own arm and fill it in: from tip to tip, and from the ears of the servo up to the arm. At Expert you can change every other size too.',
      'Before you put it together, let the servo go to the middle of its travel. Then everything can go just as far both ways.',
    ],
  },
  {
    id: 'motor', title: 'Put a motor on the gearbox', category: 'Gearbox',
    steps: [
      'Switch to Advanced and open Motor on the Gear train tab. In Interactive, tap the first gear, press + and choose A motor on the wall.',
      'Choose yours. For one that is not on the list, choose Another motor and fill in its sizes.',
      'Its own shaft goes straight into the first gear, so there is no shaft to make and no bearings to buy for that gear. If its shaft has a flat side, the hole in the gear gets one too.',
      'If the app says the shaft does not reach, make the wall thinner, leave less gap beside the gears, or put the motor on the other side.',
      'Measure your motor before you print. The front of a NEMA motor is a standard, but its shaft and its length are not.',
      'The holes are in the 3D files and the DXF. The parts list says which screws to buy, and how long they may be.',
    ],
  },
  {
    id: 'ring-holes', title: 'Screw the ring of a planetary set to the box, or to the motor', category: 'Gearbox',
    steps: [
      'Hold the ring: open Drive and hold on the Gear train tab, and hold the ring of the set.',
      'Select the set. Under Holes to screw the ring on, choose a size and how many. The rim gets thicker if they need it.',
      'With a motor on the sun, choose The same as the motor. Then one set of screws goes through the ring and the wall and into the motor.',
      'If the ring is too big for the holes of the motor, the app says so and which module would fit.',
    ],
  },
  {
    id: 'fit-size', title: 'Make the gearbox fit a space you have', category: 'Gearbox',
    steps: [
      'Open Gear train and find the Gearbox section.',
      'Type the space you have into Fit in length, height or width. Leave empty the ones that do not matter.',
      'Every gear is resized together, so no ratio changes. The new tooth size is shown underneath.',
      'At Advanced, press Use standard module to round down to a size you can buy a cutter for.',
      'Check the Can take tile there too. Smaller teeth carry less.',
    ],
  },
  {
    id: 'two-outputs', title: 'Give one input more than one output', category: 'Gearbox',
    steps: [
      'Under Start from, pick 1I3O, which is one in, three out. Or select the input gear and use Add → Meshed once for every output.',
      'Click each driven shaft in the top view and set it to Output.',
      'Choose the side each one leaves by. Outputs can go out opposite the input.',
      'Click an output to read its speed and ratio in the tiles.',
    ],
  },
  {
    id: 'design-each-gear', title: 'Design each gear of a train in detail', category: 'Gearbox',
    steps: [
      'Open Single gear and pick the gear under Working on. At Advanced, Design this gear on the Gear train tab takes you straight there.',
      'Set the shaft hole, a keyway, spline or hexagon, and the width. Advanced adds the material and the cut of the teeth.',
      'Everything you change goes straight back into the train. Gears that mesh with it follow where they must.',
      'Press Back to the gear train, or pick the next gear from Working on.',
    ],
  },
  {
    id: 'interactive', title: 'Work full screen on a phone or tablet', category: 'Getting started',
    steps: [
      'Press Interactive, beside Simple, Advanced and Expert. A phone opens there by itself.',
      'Tap a gear or shaft, then a button above it, to change it. Drag its round handle to move it.',
      'Tap the wall of the gearbox to work on the box itself. Tap the empty background to let go of everything.',
      'The + adds to whatever is selected. The red bin at the top takes it away again.',
      'Drag the background to move, pinch to zoom, and press the house to see everything.',
      'The four squares take you to another tab, and the menu beside the cross has everything else.',
    ],
  },
  {
    id: 'planetary-config', title: 'Choose what to hold in a planetary set', category: 'Planetary',
    steps: [
      'Open Planetary set. Under Which member does what, choose what is driven and what is held. The one left over is the output.',
      'At Advanced, Every way of driving this set has all six side by side. Click a row to set it up.',
      'Ring held, sun driven, carrier out is the common reduction: 1 + z_ring/z_sun.',
      'Hold the carrier instead and the output reverses. Nothing else does.',
    ],
  },
  {
    id: 'stages', title: 'Put planetary sets in a row', category: 'Planetary',
    steps: [
      'Open Planetary set at Advanced. Under Stages, set Sets in a row to 2. The carrier of the first set now turns the sun of the second.',
      'The ratios multiply: two sets of 3.5 : 1 give 12.25 : 1. Click a row in the table to see that stage.',
      'The torque multiplies too, so look at Can take. If the last stage gives up first, make that one wider or harder than the others.',
      'Open in the train designer gives you the whole row with its shafts, bearings and box. There it is Another stage, under Add.',
      'To take one away, set Sets in a row lower, or in the train select the last stage and remove it.',
    ],
  },
  {
    id: 'carrier-shaft', title: 'Take the drive out of a planetary carrier', category: 'Planetary',
    steps: [
      'The part that is neither driven nor held is the output, and it gets a shaft by itself. With the ring held and the sun driven that is the carrier.',
      'In Gear train, select the set and open Shaft. Shaft of the lets you choose the sun, the carrier or the ring.',
      'Set its diameter, its bearings and how it is fixed there, or press Design this shaft for the steps and key slots.',
      'The sun leaves on one side and the carrier on the other, because the planets are in between.',
      'To put a gear on the carrier, add one on the same shaft and choose the carrier under On which shaft.',
    ],
  },
  {
    id: 'assembly', title: 'Fix "the planets will not fit"', category: 'Planetary',
    steps: [
      'The banner names the problem: the assembly condition, or planets overlapping.',
      'For assembly: (z_sun + z_ring) must divide exactly by the number of planets. The banner lists the counts that do work.',
      'For overlap: use fewer planets, a smaller planet, or a bigger sun.',
      'Both are checked live — you never have to build it to find out.',
    ],
  },
  {
    id: 'cut-a-gear', title: 'Export a gear to cut or print', category: 'Making it',
    steps: [
      'Open Single gear and set the module and tooth count. At Advanced you can type the pitch diameter you need instead.',
      'Under Bore and fixing, pick Plain, Keyway, Two keyways, Spline or Hexagon. Key sizes default to the DIN standard for that bore.',
      'Watch the banner: it warns if the keyway would break through into the tooth roots.',
      'Under Export, To cut (DXF) is full size in millimetres, with the profile, bore, pitch circle and centre marks on separate layers.',
      'To print (STL) is the same gear as a solid, slanted teeth and all.',
    ],
  },
  {
    id: 'holes-and-pins', title: 'Make a gear lighter, or put a handle on it', category: 'Making it',
    steps: [
      'At Advanced, select a gear on the Gear train tab, or open Single gear, and find Holes and pins.',
      'Holes to save weight cuts a ring of the biggest that leave a solid rim, a hub and spokes. The last lines say what the gear weighs and what you saved.',
      'Handle puts one thick pin near the edge. Pin puts a thin one, for a lever or a rod to follow. Inside a closed box there is no room for a handle.',
      'Change the size, the number and the distance from the middle. Each field says how big it can get and what is in the way.',
      'Take the holes off or Take the pin off removes that one again.',
    ],
  },
  {
    id: 'same-gears', title: 'Design one gear and let the others follow', category: 'Gear train',
    steps: [
      'At Advanced, select a gear and choose another under Same as. It takes over the teeth, the width, the material, the holes and pins, and the shaft.',
      'From then on they are one design. Change either and the other changes too. Pick one and the others get a dashed line round them.',
      'For gears spaced evenly round another, set How many round. Each gets a shaft of its own, and a copy of everything that hangs on the first.',
      'Make this one different lets one go its own way again. It stays as it is until you change it.',
    ],
  },
  {
    id: 'lock-gears', title: 'Lock two gears together with pins', category: 'Making it',
    steps: [
      'Put two gears next to each other on one shaft: Add, then Same shaft.',
      'At Advanced, select one of them and open Holes and pins. Press Lock to, with the name of the other gear.',
      'Both gears get holes in the same place. Loose pins go through them: dowel pins, a piece of rod, or a piece of 3D printer filament. They are on the parts list.',
      'It says how much the pins can pass on. More pins, thicker or further out, with less gap between the gears, can take more.',
      'For a 3D print, leave about 0.2 mm of play in the holes. Glue the pins, or press them into one of the gears, so they stay in.',
    ],
  },
  {
    id: 'mark-tooth', title: 'See which teeth meet: mark one tooth', category: 'Gear train',
    steps: [
      'Under Start from, pick Hunting pair. One tooth of the small gear is red, as if it had a chip in it.',
      'Watch the big gear. Every tooth the red one touches gets a faint mark, and a stronger one each time it is hit again.',
      'Under Marked tooth, 10 turns on jumps ahead. After 41 turns all 41 teeth have been hit once.',
      'Now give the gears 10 and 40 teeth. The same 4 teeth take every hit, and soon they are as red as the chipped one.',
      'It works on any two gears that mesh. At Advanced, select a gear and press Mark a tooth. Take the mark off puts everything back.',
    ],
  },
  {
    id: 'free-gear', title: 'Let a gear turn freely on its shaft', category: 'Gear train',
    steps: [
      'At Advanced, select a gear. Under On its shaft it is, choose Free to turn. The gear that is driven has no choice: it is fixed.',
      'It now runs on a brass bush, and the shaft only holds it up. If nothing else turns it, it stands still, and so does what hangs on it.',
      'To see two speeds on one shaft, pick Clock hands under Start from. The hour gear is turned by the counter shaft, 12 times slower than the shaft it sits on.',
      'To bring a gear of your own back to a shaft, select it and choose that shaft under Sits on. The bench gives it the number of teeth that reaches.',
      'If two fixed gears want to turn one shaft at two speeds, the bench says so. Let one of them turn freely.',
    ],
  },
  {
    id: 'still-shaft', title: 'Use a shaft that stands still, without bearings', category: 'Gearbox',
    steps: [
      'At Advanced, set every gear on the shaft to Free to turn. An idler is a good one to try.',
      'Nothing turns the shaft now, so it is pressed into the walls and the bearings are gone from the parts list.',
      'Under Held in the wall by, choose A nut at each end if it has to come out again, or Ball bearings if you want them anyway.',
    ],
  },
  {
    id: 'hex-shaft', title: 'Use hex bar for a shaft', category: 'Gearbox',
    steps: [
      'Open Shafts and bearings and pick the shaft. Under Gears are held by, choose Hexagon.',
      'At Advanced, choose Hex bar, or Cut on round bar if you only want flats where the gears are.',
      'The sizes offered are across the flats, as the bar is sold. The ends are turned round for the bearings.',
      'Every gear on that shaft gets a hexagonal hole. For a print, leave about 0.2 mm of play in it.',
    ],
  },
  {
    id: 'whole-train-dxf', title: 'Export the whole train at its real centre distances', category: 'Making it',
    steps: [
      'Open Gear train and build the arrangement you want.',
      'At Advanced, Positions and sizes is the table of where every shaft goes, with the driving gear at 0, 0.',
      'Under Export press To cut (DXF). Every gear comes out at its true centre distance, so the plate can be drilled from it.',
    ],
  },
  {
    id: 'see-3d', title: 'See it in 3D, or make the gearbox the big picture', category: 'Getting started',
    steps: [
      'The small picture works like the one in a video call. Tap it and the two change places.',
      'The word at its right edge brings up the third view. There are three: the gears face on, the gearbox from above, and 3D.',
      'In 3D, drag to turn it and scroll or pinch to zoom. Click a part to select it.',
      'The arrow puts the small picture away along the bottom edge. Tap the tab that is left to pull it up again.',
      'At Advanced, View can turn the gearbox walls off, so you see inside.',
    ],
  },
  {
    id: 'print-3d', title: '3D print a whole gearbox', category: 'Making it',
    steps: [
      'At Advanced, open Train defaults and set Play between teeth to about 0.2 mm. Printed teeth come out a little fat.',
      'Under Gearbox choose Shrink-wrap, and give it a flat base if it has to stand.',
      'Under Export press Parts to print (STL). You get a zip with one file for every different part, lying flat, with the box in two halves.',
      'Print one pair of gears first and turn them by hand. If they bind, give them more play.',
    ],
  },
  {
    id: 'bicycle', title: 'Start from a bicycle and change gear', category: 'Gear train',
    steps: [
      'Under Start from, pick Bicycle gears. It has two wheels at the front, three at the back, and one chain.',
      'Under Chain, press Easier or Faster, or click a row to put the chain on that pair.',
      'Rows marked with ≈ are nearly the same as another one. Most bicycles have a few.',
      'Select a wheel and change its teeth to design your own set. Add → Same shaft puts another one beside it.',
    ],
  },
  {
    id: 'move-lock', title: 'Move a gear, and lock it where it is', category: 'Gear train',
    steps: [
      'Select a gear. A round handle and a padlock appear beside it. Only the handle moves it, so a stray drag does nothing.',
      'Drag the handle to swing the gear round the one it touches. Hold Shift to go free of the 5° steps.',
      'Press the padlock when you are happy. That gear now stays put, and moving another one swings round it.',
      'Go on to the next gear. Press the padlock again to free one.',
    ],
  },
  {
    id: 'tensioner', title: 'Take the slack out of a chain or belt', category: 'Gear train',
    steps: [
      'Select either wheel of the chain or belt, and under Add press Tensioner. In Interactive it is under the +.',
      'It lands on the loose run, and settles where the chain is exactly tight at a whole number of links.',
      'Drag its handle to slide it along the run or push it further in. Add a second one if one cannot take up enough.',
      'At Advanced you choose which run it is on, and whether it pushes from outside or inside.',
      'Its shaft sits in a slot in each wall, with a wing nut on both ends. When the chain or belt has stretched: loosen both, slide it, do them up again.',
    ],
  },
  {
    id: 'belt-pulley', title: 'Make pulleys for a 3D printer belt', category: 'Making it',
    steps: [
      'Under Start from, choose 3D printer belt, which has a motor on it as well. Or add a Toothed belt to a train of your own.',
      'Select a pulley and set its Teeth. Twenty teeth on a GT2 belt moves it 40 mm for every turn.',
      'Hang a second belt on a pulley and it gets a second row of teeth, with a flange between the two, as one part. For two separate pulleys, add one on the Same shaft and hang the belt off that.',
      'At Advanced, open Belt to pick the Kind of belt and its width. Every pulley on it changes with it.',
      'Under Selected, choose the Flanges. Sloped, 45° prints standing on its side with no support.',
      'Export the parts as STL. Print one short piece first and try your own belt on it, because every printer makes grooves a little tight.',
    ],
  },
  {
    id: 'bush', title: 'Swap ball bearings for brass bushes', category: 'Gearbox',
    steps: [
      'Click the shaft in the view from above and open Shaft, or pick it in Shafts and bearings.',
      'At Advanced, set Runs in to Brass bushes. The holes in the box shrink to suit.',
      'Look at Bushes work at in Shafts and bearings. Over 100% means it runs too hot or is squeezed too hard.',
      'To cure that, take a thicker shaft, or go back to ball bearings.',
    ],
  },
  {
    id: 'middle-groove', title: 'Cut a groove in a double helical gear', category: 'Making it',
    steps: [
      'At Advanced, select the gear and under Teeth run choose Double helical.',
      'Under In the middle, choose Square or V. The gears it meshes with get the same groove.',
      'Set the Gap width if you want another. The line under it says how much tooth is left to carry the load.',
      'For 3D printing take the V. At the width it starts with, it needs no support.',
    ],
  },
  {
    id: 'shaft-forces', title: 'See the forces on a shaft', category: 'Gearbox',
    steps: [
      'Open Shafts and bearings and pick the shaft. In Interactive, press the graph button at the bottom right.',
      'The shaft is drawn as a beam: the gears push on it, and F1 and F2 are the bearings pushing back.',
      'Under it are the shear force, the bending moment and the torque. Point at any place to read all of them there.',
      'The shaft is most likely to break where the bending is highest. Move a bearing closer to that place, or make it thicker.',
    ],
  },
  {
    id: 'clean-picture', title: 'Take a clean picture', category: 'Making it',
    steps: [
      'Click the empty background of any view. Nothing is selected any more, and the handles and buttons go away.',
      'Take your screenshot. The files under Export never show a selection, whatever is on screen.',
    ],
  },
  {
    id: 'design-shaft', title: 'Design a shaft, with its steps and key slots', category: 'Gearbox',
    steps: [
      'Open Shafts and bearings, and under Which shaft pick one from the gear train. Or work on a shaft of its own.',
      'The drawing shows it from end to end: bearing, gap, end stop, gears, collar, bearing. The numbers match the list under What is on it.',
      'Choose how the gears are held. Keys, splines and the slots for them are drawn, and cut into the gears as well.',
      'Click a numbered balloon, or the part itself, to see what it is and change it.',
      'At Advanced, Stops, collars and ends has the end stop, collar or snap ring, and which bearing is held.',
      'Press Back to the gear train. The train, the box and the parts list have the shaft as you designed it.',
    ],
  },
  {
    id: 'rack', title: 'Make something slide with a rack', category: 'Gear train',
    steps: [
      'Select the gear that should move it, and choose Rack under Add. Or start from Rack gripper to see two of them at work.',
      'Set Travel to how far it has to go. The rack gets as many teeth as that takes, and a few spare at each end.',
      'Where it sits swings it round the gear: 0° is right, 90° is on top. Keep it clear of the other gears. The app says so if something is in the way.',
      'Press play. At the end of the rack everything slows down and turns back. One way takes says how long that is.',
      'A real one needs a motor that can go both ways, and a switch or a stop at each end. Or gears with missing teeth, as in Rack gripper: then the motor only ever turns one way.',
      'At Advanced, Holes to screw something on gives you somewhere to fix a finger or a table. Solid ends keep the rack from running off if the motor does not stop in time.',
      'To take it off, select the rack and press Take it off.',
    ],
  },
  {
    id: 'missing-teeth', title: 'Take teeth out of a gear', category: 'Gear train',
    steps: [
      'Go to Advanced, select the gear, and open Missing teeth.',
      'Click a tooth to take it out, and click it again to put it back. Drag to do more than one. Or write their numbers under Teeth taken out, like 1, 7–12.',
      'Press play. The gear it drives goes in steps, and stands still at the gap.',
      'Under Also turns you can give it a second gear to push. The gears are swung round until the two touch.',
      'If teeth would jam, the app says which ones can stay.',
      'The drawings, the DXF and the STL all leave the same teeth out. Put them all back makes it a whole gear again.',
    ],
  },
  {
    id: 'one-way-motor', title: 'Go back and forth with a motor that turns one way', category: 'Gear train',
    steps: [
      'The easy way: go to Advanced, select a gear with nothing in front of it but the motor, and choose Back and forth under Add. It puts two half gears in, and picks their teeth.',
      'Or build it yourself. Make two gears that mesh, and put a smaller gear on each with Same shaft.',
      'Let one of those small ones mesh with a gear in the middle. Under Missing teeth, take out a bit more than half of its teeth.',
      'Take the same number out of the other one, and set Also turns to that gear in the middle. Pick them for me puts the teeth where they have to be.',
      'For a half ring round two gears: select one of two gears that mesh, add Inside a ring, make the ring the one that is driven, and take its teeth out. Then set Also turns to the second gear.',
      'For a ring and a gear in one part: give a gear both a Meshed gear and Inside a ring. For the ring, set Sits on to the shaft of that gear, and take teeth out of both.',
      'Half ring and Ring and gear under Start from are those last two, and Rack gripper has the first.',
    ],
  },
  {
    id: 'upkeep', title: 'Make a maintenance plan', category: 'Gearbox',
    steps: [
      'At Advanced, open Oil and upkeep on the Gear train tab.',
      'Say how many hours a day it runs, how rough the work is, how hot the oil gets and what oil is in it.',
      'The list says when to change the oil, when to look inside and how long each pair of bearings should last.',
      'Bearing lives are worked out from the load. The oil times are rules of thumb: at Expert you can put in the ones from your oil maker.',
      'Under Parts list, Print parts and upkeep puts both on one sheet.',
    ],
  },
  {
    id: 'report', title: 'Put the whole design in a PDF', category: 'Making it',
    steps: [
      'Under Export press Report (PDF). The pages open as they will come out.',
      'Choose what goes in it: everything, a gear and its shaft, or one gear. Give it a name if you like.',
      'Leave out the explanations and sums if you only want the pages for the workshop.',
      'Press Save as PDF, or print. In the window that opens, choose Save as PDF as the printer.',
      'If the pages come out cut in odd places, set the paper to A4 and the margins to none in that same window.',
    ],
  },
  {
    id: 'parts', title: 'Get a parts list', category: 'Making it',
    steps: [
      'At Advanced, open Parts list on the Gear train tab. It counts every gear, shaft, bearing, key, collar, chain and half of the box.',
      'Parts (CSV) opens in any spreadsheet. Print parts and upkeep makes a sheet for the workshop.',
      'It is made from the design as it is now, so do this last.',
    ],
  },
  {
    id: 'assumptions', title: 'Change what the bench assumes', category: 'Getting started',
    steps: [
      'Switch to Expert and open What the bench assumes, at the bottom of the Gear train tab.',
      'Set your own safety margin for the teeth, what a gear bent both ways may carry, and how hard a shaft may be worked.',
      'Every warning and every size the bench picks for you follows at once. The numbers are saved with the design.',
      'At Expert each section also ends with a line on how it connects to the rest.',
    ],
  },
  {
    id: 'explore', title: 'Find what else is in here', category: 'Getting started',
    steps: [
      'Open Things to find. Every tile you have not found yet has a hint on it.',
      'Do the thing, and a card says what you just found. Each one turns up once.',
      'Under the tiles, What engineers know has seventeen short lessons. Each one does its sum on your own train where it can.',
      'A lesson that shows an example keeps your train. Put my own train back, under Start from, brings it back.',
    ],
  },
  {
    id: 'hit-a-ratio', title: 'Work backwards from a ratio you need', category: 'Getting started',
    steps: [
      'Open Ratio solver and type the ratio into Target ratio.',
      'Choose One pair, Two stages or Planetary under Arrangement.',
      'The Candidates list is real tooth counts, closest first, with how far each one misses by.',
      'Click a row to load it into the Gear train designer.',
    ],
  },
  {
    id: 'share', title: 'Send someone your exact bench', category: 'Getting started',
    steps: [
      'Press Share link in the footer.',
      'The whole design is encoded in the link itself, so nothing is uploaded anywhere.',
      'Or press Save project in the header for a file you keep on your own machine.',
    ],
  },
];

export const FAQS = [
  {
    q: 'Why can I not drag a gear any more?',
    a: 'Only its handle moves it now, so a gear cannot be moved by accident. Select the gear and drag the round handle beside it. If there is no handle, the gear is locked, or nothing it touches leaves it free to move. Press the padlock to free it.',
  },
  {
    q: 'Which side of the chain or belt does a tensioner go on?',
    a: 'The loose one. The driving wheel pulls one run tight and lets the other go slack. On the slack run a light push is enough; on the tight run the tensioner fights the whole pull. The bench puts a new one on the loose run, and tells you if you move it to the other.',
  },
  {
    q: 'What module is a 3D printer belt?',
    a: 'None: a belt has a pitch, the distance from one tooth to the next. Nearly every 3D printer uses GT2 with a 2 mm pitch. Divide by π and you get 0.637, and a gear of module 0.637 is indeed as big, but its teeth do not fit. GT2 teeth are round. The little square ones are T2.5, T5 and MXL. Choose the belt by name under Belt, at Advanced, and the pulleys get the right grooves.',
  },
  {
    q: 'Does a pulley need edges on both sides?',
    a: 'At least one of the two wheels does, or the belt walks off. The bench gives every pulley both. Sloped at 45° it prints in one piece without support, but it takes more room along the shaft. Straight ones are thinner, and the upper one needs support or has to be glued on.',
  },
  {
    q: 'Ball bearing or brass bush?',
    a: 'A bush is a plain brass sleeve. It is cheap, small, quiet and does not mind knocks, so it suits shafts that turn slowly or now and then. It rubs, so it gets hot when it is fast and loaded at the same time. A ball bearing takes both, but needs a bigger hole. The bench works out how hard a bush is rubbed and says when it is too much.',
  },
  {
    q: 'Why does the tensioner’s shaft not turn?',
    a: 'It is clamped by the wing nuts, so that you can move it. The wheel turns round it on a brass bush. If you would rather have it turn in bearings, change Runs in under Selected, at Advanced.',
  },
  {
    q: 'Why is a gear red?',
    a: 'It runs into something: another gear, a shaft, a rack, a belt, a motor or the box. Everything in its way is red as well, and the message says what is wrong. Press Show on the message to pick the part. Nothing is blocked, so go on trying things: the red is gone as soon as it fits.',
  },
  {
    q: 'Why does the tensioner jump a little when I let it go?',
    a: 'It settles at the nearest place where the chain has a whole, even number of links, or the belt a whole number of teeth. In between, there is no chain or belt you could buy that fits.',
  },
  {
    q: 'Why do engineers use 11:41 instead of 10:40?',
    a: 'So that wear is shared. With 10:40 one bad tooth hits the same 4 teeth on every turn until it damages them. 11 and 41 have no common factor, so that tooth meets all 41 before it meets the first one again, and the gears wear each other in evenly. It is called a hunting tooth. Load the Hunting pair preset and open "How this works" to see it.',
  },
  {
    q: 'What does the "Can take" number mean?',
    a: 'The most torque you can put in before the first tooth is overloaded in bending. It uses the Lewis formula with the width, material and tooth size you set, and lets a gear that is bent both ways carry 70%. It is a guide, not a rating: a real design is checked to ISO 6336. You find it at Advanced.',
  },
  {
    q: 'When should I use helical or double helical teeth?',
    a: 'Helical teeth come into contact gradually, so they are quieter and carry more. The price is a sideways push along the shaft, which the bearings have to hold. Double helical teeth push both ways at once and cancel it, but they are harder to make.',
  },
  {
    q: 'What is the difference between Rectangle and Shrink-wrap?',
    a: 'Rectangle is one plain box around everything, which is the easiest to make. Shrink-wrap follows the round of every gear with the same gap and the same wall all the way, and rounds off the hollows between them. It is lighter, and good for 3D printing. Add a flat base if it has to stand on something.',
  },
  {
    q: 'Does scaling the gearbox change my ratios?',
    a: 'No. Every gear is resized by the same amount and the tooth counts stay as they are. Only the tooth size changes, and with it how much torque the gears can take.',
  },
  {
    q: 'Why does the middle gear not change the ratio?',
    a: 'An idler reverses the direction and nothing else. The ratio depends only on the first and last gear in a chain of meshes — the ones between cancel out. Change the idler size and watch the Overall ratio tile stay put.',
  },
  {
    q: 'What is the module, and why do both gears need the same one?',
    a: 'The module is the tooth size: pitch diameter divided by tooth count, in millimetres. Two gears only mesh if their teeth are the same size, so the module must match. It is the gear equivalent of a thread pitch.',
  },
  {
    q: 'The app says my train has degrees of freedom left. What does that mean?',
    a: 'A planetary set couples three shafts, so it needs two of them pinned down before there is a single answer. With nothing held it is a differential, not a gearbox — genuinely free to turn more than one way. Drive or hold one more shaft.',
  },
  {
    q: 'Why is 17 teeth a magic number?',
    a: 'Below about 17 teeth at a 20° pressure angle the cutter carves into the root of the tooth as it forms it — undercut — which makes the tooth weaker exactly where it bends. Profile shift cures it, and the app tells you how much you need.',
  },
  {
    q: 'A positive speed turns anticlockwise. Is that not backwards?',
    a: 'It is a convention, and this one follows maths: x right, y up, positive angles anticlockwise. The drawing renders that faithfully, so a positive speed turns anticlockwise on screen. Every arrow and every word in the app reads it from one place, so they cannot disagree.',
  },
  {
    q: 'How accurate is the DXF?',
    a: 'The flanks are real involutes and the root fillet is a true tangent arc of 0.38·m — the tip radius of a standard hob, not the trochoid a hob actually cuts. The difference is hundredths of a millimetre at the root. The teeth fit with no gap unless you set Play between teeth, at Advanced.',
  },
  {
    q: 'Does anything I type get uploaded?',
    a: 'No. There is no server, no analytics and no request of any kind after the page loads. Share links carry the design in the part of the URL after the #, which browsers never send to a server.',
  },
  {
    q: 'What is the difference between Simple, Advanced and Expert?',
    a: 'Only how much is on screen. Simple is the shortest way from a starting point to a file you can make, with everything else picked for you. Advanced adds what makes the design better: materials, strength, shaft and bearing sizes, upkeep and the parts list. Expert opens up what the bench assumes, and says how each part pulls on the others. Switching never changes a number: hidden fields keep whatever they were set to. Interactive is separate: it is the same bench full screen, at whichever level you are on.',
  },
  {
    q: 'Why leave play between the teeth?',
    a: 'Without it they jam. Oil needs room, metal grows as it warms up, and no tooth is ever cut or printed perfectly. About a twentieth of the module is a normal start for metal, and around 0.2 mm for a 3D print. Set it under Train defaults at Advanced; every drawing and file then has it.',
  },
  {
    q: 'How often does the oil need changing?',
    a: 'It depends mostly on heat. The plan starts from 5000 hours for mineral oil and three times that for synthetic, halves it for every 10 °C above 80 °C, and never goes past what the oil lasts by age. The first change comes early, because new gears shed fine metal. These are rules of thumb, so put in the numbers from your oil maker at Expert.',
  },
  {
    q: 'Can I get a STEP file for my CAD program?',
    a: 'Not yet. You can have an STL of every part, which is right for printing but awkward to edit, and a full-size DXF. For straight teeth, pull the DXF up to the width of the gear in your CAD program and you have an exact solid.',
  },
];

export const FEATURES = [
  { name: 'The gearbox from above', where: 'Gear train → the small picture', what: 'Shows how gears stack along their shafts, which side each shaft leaves by, the bearings, and the slant of helical teeth. Tap it to make it the big one, then click a shaft to work on it.' },
  { name: 'Everything in 3D', where: 'the word on the small picture → 3D', what: 'Turn it with a finger, zoom in, click a part to select it. The box is see-through, so the shafts and keys show.' },
  { name: 'STL files, ready to print', where: 'Export → Parts to print (STL)', what: 'One file for every different part, in millimetres and lying flat. The box comes in two halves.' },
  { name: 'A page for shafts and bearings', where: 'Shafts and bearings', what: 'One shaft from end to end: steps, end stop, collar, key slots and how long the bearings last. It works on a shaft of its own or on one out of the train.' },
  { name: 'Shifting a chain', where: 'Gear train → Start from → Bicycle gears', what: 'Move the chain between the wheels and see every ratio side by side, with the ones that are nearly the same marked.' },
  { name: 'Upkeep plan', where: 'Gear train → Oil and upkeep, at Advanced', what: 'When to change the oil and look inside, and how long the bearings last, from the hours it runs and how rough the work is.' },
  { name: 'A motor on the wall', where: 'Gear train → Motor, at Advanced', what: 'NEMA 14, 17 and 23, two small geared motors, or your own. The wall gets its holes, the first gear goes straight on its shaft, and the screws are on the parts list.' },
  { name: 'Screws and feet', where: 'Gear train → Screws and feet, at Advanced', what: 'Screw holes all round the lid, and feet with holes to bolt the box to something. Both follow the box when it changes, and the screws are on the parts list.' },
  { name: 'A box that opens between the shafts', where: 'Gear train → Screws and feet → It opens, at Advanced', what: 'Two halves with bolts, pins and a gasket, so a finished shaft can be laid in with its bearings on. The Idler example has one.' },
  { name: 'Gears with teeth missing', where: 'Gear train → Missing teeth, at Advanced', what: 'Click any tooth away. The gear next to it then goes in steps, or there and back if two of them take turns, while the motor only turns one way. Half ring and Ring and gear show two ways to do that.' },
  { name: 'Worm gears', where: 'Gear train → Add → Worm, or Start from → Worm gear', what: 'A screw that turns a wheel, with their shafts square to each other. How much is lost to rubbing, whether the wheel holds by itself and how warm the box gets are worked out.' },
  { name: 'Bevel gears, round a corner', where: 'Gear train → Add → Round a corner, or Start from → Round a corner', what: 'Two cones that turn the drive square to where it came from, with a box that has a bearing in the right wall for every shaft. How far each gear has to sit from the crossing is worked out.' },
  { name: 'Gears that are not round', where: 'Gear train → Shape, at Advanced, or Start from → Oval gears', what: 'Off centre, oval, three-sided or square. What it meshes with gets a shape that fits, the shafts stay where they are, and a graph shows how the speed goes up and down.' },
  { name: 'A rack, for going back and forth', where: 'Gear train → Add → Rack, or Start from → Rack gripper', what: 'Turns turning into sliding. Give the travel and the length follows. The whole train turns back at each end, and the box gets an opening for it.' },
  { name: 'A report as a PDF', where: 'Export → Report (PDF)', what: 'One gear, a gear and its shaft, or the whole gearbox on A4: an index, a page for every gear and shaft, how to put it together, the parts list, and every sum at the back.' },
  { name: 'Parts list', where: 'Gear train → Parts list, at Advanced', what: 'Everything there is to make or buy, counted, as a spreadsheet file or a printed sheet.' },
  { name: 'Play between teeth', where: 'Gear train → Train defaults, at Advanced', what: 'Thins every tooth a little so they never jam. The drawing, the DXF and the STL all have it.' },
  { name: 'What the bench assumes', where: 'Gear train, at Expert', what: 'The safety margin and the limits behind every warning, open to your own numbers.' },
  { name: 'What engineers know', where: 'Things to find → below the tiles', what: 'Seventeen short lessons, such as why the small gear dies first. Most have a button that shows it.' },
  { name: 'Scale to fit', where: 'Gear train → Gearbox → Fit in', what: 'Give the space you have and every gear is resized to suit, without touching a ratio.' },
  { name: 'Hunting tooth, one press', where: 'Gear train → How this works', what: 'When a pair keeps hitting the same teeth, the panel offers the nearest tooth count that shares the wear.' },
  { name: 'Mark a tooth', where: 'Gear train → Marked tooth, at Advanced, or the Hunting pair example', what: 'Paints one tooth red and colours every tooth it meets, stronger with every hit, so you can see the wear being shared or not.' },
  { name: 'Grid on or off', where: 'Gear train → View, at Advanced', what: 'Graph paper behind the drawing. The size of a square is printed under the scale bar.' },
  { name: 'A handle to move, a padlock to stay', where: 'Gear train → select a gear', what: 'The distance is fixed by the tooth counts, so the handle only swings the angle. A locked gear stays put, and the next one swings round it.' },
  { name: 'Tensioner on a chain or belt', where: 'Gear train → Add → Tensioner', what: 'A loose wheel that slides along the run and settles where the chain is exactly tight at a length you can buy.' },
  { name: 'Real belts and their pulleys', where: 'Gear train → Belt, at Advanced', what: 'GT2, HTD, T2.5, T5 and MXL, with grooves that fit, flanges that print without support, the length in teeth and how far one turn moves it.' },
  { name: 'Ball bearing, brass bush or slot', where: 'Shafts and bearings → Runs in, at Advanced', what: 'Bushes are checked for squeeze and rubbing. A tensioner can be clamped in a slotted hole with a wing nut at each end.' },
  { name: 'A shaft as a beam', where: 'Shafts and bearings → Forces', what: 'The loads and bearing forces as arrows, with shear, bending and torque under them, the way a handbook draws it.' },
  { name: 'Groove in a double helical gear', where: 'Selected → In the middle, at Advanced', what: 'Takes away the sharp corner where the two slants meet. Square for a machine, V for printing without support.' },
  { name: 'Click nothing to let go', where: 'any view → the background', what: 'Deselects everything, so a screenshot shows only the design.' },
  { name: 'Planetary sets in stages', where: 'Planetary set → Stages, at Advanced', what: 'The carrier of one set turns the sun of the next. Rings that match become one long ring, as in a small gearmotor.' },
  { name: 'A shaft for the sun, the carrier and the ring', where: 'Gear train → Shaft → Shaft of the', what: 'Each turns at its own speed, so each has its own shaft, with its own bearings, keys and steps.' },
  { name: 'Drive and Hold on every shaft', where: 'Gear train → Gears', what: 'Drive moves the input to that shaft. Hold bolts it to the casing. A planetary set gets one row per member, which is the whole character of the set.' },
  { name: 'Re-hang a gear on a different parent', where: 'Gear train → Selected → Hangs off, at Advanced', what: 'Re-plumbs the train without rebuilding it. Only legal moves are offered — nothing can hang off itself.' },
  { name: 'Positions and sizes', where: 'Gear train → Positions and sizes, at Advanced', what: 'Every shaft centre in one frame with the driving gear at 0, 0, plus the centre distance to its parent. This is the table you drill a plate from.' },
  { name: 'Set the pitch diameter directly', where: 'Single gear → Pitch diameter, at Advanced', what: 'Type the diameter you need and the module follows from the tooth count. That is how you hit a centre distance you have been given.' },
  { name: 'Keyways and splines', where: 'Single gear → Bore and fixing', what: 'DIN 6885 keys and DIN 5463 splines, defaulting from the bore size. They are real geometry: they turn with the teeth and go out in the DXF and the STL.' },
  { name: 'Holes and pins', where: 'Single gear → Holes and pins, at Advanced', what: 'Take weight off, add a handle, or lock a gear to the one beside it with dowel pins, rod or filament. Both gears get the same holes.' },
  { name: 'Two speeds on one shaft', where: 'Gear train → Selected → On its shaft it is, at Advanced', what: 'A gear can turn freely on a shaft instead of with it, like the hands of a clock. If none is fixed to it, the shaft stands still and needs no bearings.' },
  { name: 'Hex bar for a shaft', where: 'Shafts and bearings → Gears are held by → Hexagon', what: 'No key to make. The hole, the shaft and the parts list all use the size across the flats, as the bar is sold.' },
  { name: 'The ratio solver loads into the designer', where: 'Ratio solver → Candidates', what: 'Click any candidate row and it becomes a real train you can keep building on.' },
  { name: 'Every tool explains itself', where: 'under the drawing, "How this works"', what: 'The concept in plain language, the formula, and that formula worked through with the numbers currently on screen.' },
  { name: 'Share link carries the whole design', where: 'footer → Share link', what: 'The bench is encoded in the URL fragment. Nothing is uploaded, and the link reopens exactly what you had.' },
];

export const CATEGORIES = [...new Set(HOWTOS.map((h) => h.category))];
