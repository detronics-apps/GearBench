/**
 * How much to show, and in what shape. Pure.
 *
 * Two separate questions that share one row of chips. The *level* is how much
 * detail there is: Simple, Advanced or Expert. The *layout* is where it goes:
 * a page with a sidebar, or the drawing full screen with the controls on it.
 * Interactive is therefore not a fourth level — it can be used at all three.
 */

export const LEVELS = ['simple', 'advanced', 'expert'];

export const LEVEL_LABEL = { simple: 'Simple', advanced: 'Advanced', expert: 'Expert' };

export const LEVEL_HINT = {
  simple: 'Just what you need to get started and play.',
  advanced: 'More settings, finer control, and the numbers behind the result.',
  expert: 'Everything, including how the tool works and what it assumes.',
};

export const INTERACTIVE = {
  id: 'interactive',
  label: 'Interactive',
  hint: 'The drawing, full screen. Tap a gear to change it, + to add one. Made for a phone.',
};

export const LAYOUTS = ['page', 'interactive'];

/** Pages of reading. They scroll, so they are never full screen. */
export const READING = ['find', 'guide'];

/** A phone, held either way: nothing else is this narrow on its short side. */
export const PHONE_SIDE = 560;

/** What opens when nobody has chosen. Read every time, never written down. */
export const defaultLayout = ({ coarse = false, minSide = Infinity } = {}) =>
  (coarse && minSide <= PHONE_SIDE ? 'interactive' : 'page');

/**
 * What Simple shows: the way from start to finish, and nothing else.
 *
 * The question for every line is "can somebody still get from an empty bench to
 * a file they can make without this?" If they can, it is not here. A section
 * nobody thought about is Advanced, so Simple cannot slowly become everything.
 */
export const SIMPLE = {
  // 'mark', 'shape', 'teeth', 'swing' and 'motor' are only there at Simple while there is one, so it can be taken off again.
  train: ['presets', 'gears', 'chain', 'mark', 'selected', 'shape', 'teeth', 'swing', 'rack', 'shaft', 'motor', 'add', 'box', 'export'],
  gear: ['which', 'gear', 'make', 'bore', 'missing', 'export'],
  shaft: ['which', 'on', 'shaft', 'export'],
  planetary: ['teeth', 'members', 'export'],
  ratio: ['target', 'candidates', 'use'],
  find: ['lessons'],
  guide: ['guide-filter', 'guide-map', 'guide-accuracy'],
};

/** The bench's own assumptions, for whoever wants to change them. */
export const EXPERT = { train: ['factors'] };

export const sectionLevel = (group, key) => (!SIMPLE[group] || SIMPLE[group].includes(key) ? 'simple'
  : EXPERT[group]?.includes(key) ? 'expert' : 'advanced');

/**
 * How one thing pulls on the others: a line at the foot of a section, at Expert.
 * Named `group:section`, so it is written once and found by whoever changes it.
 */
export const CONNECTS = {
  'train:presets': 'Replaces the whole train, with its gearbox, shafts and upkeep. The other pages go back to working on a part of their own.',
  'train:defaults': 'The module reaches everything: every diameter, the distance between the shafts, the size of the box and what the teeth can carry. It never touches a ratio.',
  'train:gears': 'Drive decides where the speed and the torque come in. The sizes of the shafts, the life of the bearings and the upkeep plan all follow from that.',
  'train:chain': 'The two wheels the chain is on set the ratio. Every other wheel still goes on the parts list, and the chain gets a line of its own in the upkeep plan.',
  'train:belt': 'The pitch of the belt sets how big its pulleys are, and its width how wide, so the box and the shafts follow. The belt gets a line of its own on the parts list.',
  'train:selected': 'The teeth set the diameter, the diameter sets where the next shaft goes, and that sets the size of the box. Gears that touch share a module and a tooth cut. A gear that is the same as others takes those along.',
  'train:teeth': 'Which teeth there are decides how far the next gear goes, and when it stands still. That sets the travel of any rack behind it. The drawing, the files for cutting and printing and the parts list all leave the same teeth out.',
  'train:shape': 'The shape decides how far apart the shafts are and how much faster and slower the next gear goes. The teeth push harder where the gear is narrow, so it can take less than a round one. Every gear it meshes with follows.',
  'train:swing': 'The teeth that are left decide how far it goes, and that sets the travel of any rack behind it. The speed decides how hard it knocks as it turns round. Everything behind it bends its teeth both ways, so those may carry less.',
  'train:rack': 'Its teeth, width and material are those of the gear that moves it. The push goes into the shaft of that gear, and the ends go out through the walls. Because the train turns back, every tooth in it may carry less.',
  'train:mark': 'Only the picture: nothing in the design or the files changes. Which teeth meet follows from the two tooth counts and from nothing else, not the module, the speed or the angle.',
  'train:holes': 'They are cut into this gear alone, except the holes that lock it to the gear beside it, which both get. Pins take up room beside the gear: the box, the shafts and the gears next to it are checked against them as they go round.',
  'train:shaft': 'The torque picks the diameter and the diameter picks the bearing. The hole and the key slot in every gear on this shaft follow, and so does the parts list.',
  'train:add': 'A gear beside another makes the box longer. One on the same shaft makes it wider, and starts a new stage as soon as something meshes with it.',
  'train:box': 'The gap and the wall also decide how long every shaft is, so they show up on the Shafts page and in how far a shaft bends.',
  'train:motor': 'Its shaft, or the arm of a servo, sets the hole in the first gear and where in the box that gear is. A thinner wall or less gap brings the gear closer to it. The torque it has to give is the one you asked for, under Strength.',
  'train:mount': 'Two halves need all the shafts in one line, so turning one gear round another can bring the lid back. Bolts, screws and feet all make the box longer, and that counts when it has to fit somewhere. They do not grow with the train: they come in fixed sizes.',
  'train:strength': 'The torque sizes the shafts and the bearings as well as the teeth. The width of a gear makes the box wider and its shaft longer.',
  'train:geometry': 'These come out of the tooth counts and the angles. The DXF uses the same numbers, so what you drill is what you see here.',
  'train:drive': 'Every shaft you drive or hold takes away one thing that could still move on its own. The speeds are decided when nothing is left.',
  'train:upkeep': 'The hours come from here, the loads from the torque, and the bearings from each shaft. The oil goes on the parts list.',
  'train:parts': 'Made from the design as it is now, so every gear, shaft and wall changes it. Print it last.',
  'train:view': 'Only the picture. What you turn off here is still in the box, the parts list and the DXF. The 3D files leave out nothing either.',
  'train:export': 'The holes, keys and walls come from the shafts and the gearbox. Play between teeth, under Train defaults, is in these files too.',
  'train:factors': 'Every warning, “Can take” and every shaft the bench sizes for you is measured against these. They travel with the design.',
  'gear:gear': 'A gear from the train takes the gears it touches along when its module changes, and the shafts move apart to suit.',
  'gear:make': 'Width and material set what the gear can carry. In a train the width also sets how long its shaft is.',
  'gear:bore': 'The hole is the shaft. In a train, changing it here changes the shaft, its bearings and the hole in every other gear on it.',
  'gear:missing': 'The drawing, the DXF and the STL leave the same teeth out. In a train, the gear next to it stands still while there are none, and that is worked out on the Gear train tab.',
  'gear:holes': 'A bigger shaft hole or fewer teeth leaves less flat to put them on. In a train, locking it to the next gear makes the same holes in both.',
  'gear:export': 'The file has the hole, the slot and the play in it. The other gears of a train are under Export on the Gear train tab.',
  'shaft:on': 'These are the gears of the train itself. A wider gear makes this shaft longer, and the box with it.',
  'shaft:shaft': 'The thickness here is the hole in every gear on the shaft. How the gears are held decides whether there is a key slot to cut.',
  'shaft:stops': 'The end stop and the collar stand in the gap beside the gears. A wider one needs more of it, under Room along the shaft.',
  'shaft:room': 'The gap and the wall are the gearbox’s, so every other shaft in it changes length as well.',
  'shaft:loads': 'Where the mating gear sits decides which way each push goes. Swinging a gear round in the train changes these numbers and the diagrams.',
  'planetary:teeth': 'Sun and planet decide the ring, and sun and ring decide the ratio. The planets themselves never show up in it.',
  'planetary:stages': 'Every stage multiplies the ratio, and the torque along with it. So the last one decides how wide the gears have to be.',
  'planetary:members': 'The same three gears give another ratio for every part you hold. “Every way of driving this set” has them side by side.',
  'ratio:target': 'The search only looks at whole gears between the fewest and the most teeth. A wider range finds closer answers and bigger gearboxes.',
  'ratio:candidates': 'Opening one puts it in the place of the train you have now. Save that first if you want it back.',
};

export const levelReaches = (level, need) =>
  LEVELS.indexOf(level) >= LEVELS.indexOf(need || 'simple');
