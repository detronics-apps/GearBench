/**
 * One state object, three ways of keeping it.
 *
 * | Session persistence | localStorage        | stays on this device        |
 * | Sharing             | the URL fragment    | never sent to a server       |
 * | Save / open         | a local JSON file   | a plain file on your disk    |
 *
 * The fragment is the important one: everything after the `#` is handled by the
 * browser alone and is never transmitted with the request, which is what makes
 * "share this exact gearbox" a private operation.
 *
 * Everything arriving from any of those three routes is older than the code
 * reading it, so it all goes through `migrate` — and nothing is merged with a
 * bare spread, because a key that is present but `undefined` will happily
 * overwrite a perfectly good default. See references/pitfalls.md #8.
 */

import { partById } from './stages.js';
import { createTrain, createShaft, migrateTrain, featuresFrom, goneFrom, nodeById, within, MODEL_VERSION, TOOTH_CUTS, GROOVES, DEFAULT_HELIX_DEG } from './train.js';
import { followCopies } from './copies.js';
import { settleHalves } from './halves.js';
import { LEVELS, LAYOUTS } from './levels.js';
import { partnersOf } from './hunting.js';
import { BORE_TYPES, HEX_PLAY } from './bore.js';
import { MATERIALS } from './strength.js';
import { cleanFound } from './finds.js';
import { VIEWS, INSETS, pickViews } from './views.js';
import { shaftIdOf } from './gearbox.js';
import { PLANES } from './loads.js';

const KEY = 'gear-bench';
export const STATE_VERSION = 3;

/** More than this multiplies to ratios nobody can use. */
export const MAX_STAGES = 6;

export const TOOLS = ['train', 'gear', 'shaft', 'planetary', 'ratio', 'find', 'guide'];

export const defaults = () => ({
  version: STATE_VERSION,
  tool: 'train',
  theme: 'system',
  selectedId: 'g1',
  // The gear of the train the Single gear tab is working on, or null for the
  // loose one that belongs to that tab.
  gearOf: null,
  // The same for the Shafts tab: a shaft of the train, or null for its own.
  shaftOf: null,
  shaftGear: 'g1',
  // Which thing on the shaft is picked, when it is not a gear: js/shaft.js `partKey`.
  shaftPart: null,

  train: createTrain(),
  // The reader's own work, while an example, somebody's link or a file stands in
  // its place. From a lesson that is the train; otherwise it is every tool.
  kept: null,

  // A shaft of its own is a train with one shaft in it.
  shaft: createShaft(),

  planetary: {
    m: 2,
    zSun: 24,
    zPlanet: 18,
    planets: 3,
    fixed: 'ring',
    input: 'sun',
    inputRpm: 10,
    inputTorque: 5,
    stages: 1,
    shown: 1,              // which of them is drawn, because they stand right behind each other
  },

  gear: {
    m: 2,
    z: 24,
    alphaDeg: 20,
    x: 0,
    internal: false,
    bore: 10,
    boreType: 'plain',
    boreSlotWidth: 0,      // 0 means "use the standard for this bore"
    boreSlotDepth: 0,
    boreCount: 0,
    boreMajor: 0,
    borePlay: HEX_PLAY,
    features: [],
    gone: [],
    mate: 0,               // teeth on the other one, for a gear that turns a corner
    series: 'I',
    width: 20,
    material: 'steel',
    helix: 'spur',
    betaDeg: DEFAULT_HELIX_DEG,
    groove: 'none',
    grooveW: 0,           // 0 means "the usual width for this tooth"
    backlash: 0,
  },

  ratio: {
    // 12.5:1 from a single pair would need a 150-tooth wheel off a 12-tooth
    // pinion, so the honest default is the two-stage search.
    target: 12.5,
    mode: 'compound',
    minTeeth: 12,
    maxTeeth: 90,
    planets: 3,
  },

  view: {
    zoom: 1,
    showPitch: true,
    showLabels: true,
    showGrid: true,
    showBox: true,
    // Which drawing is big, which is in the corner, and whether the corner one
    // is open, put away at the bottom, or off. See js/views.js.
    main: 'gears',
    small: 'box',
    inset: 'open',
    // Which way you look at the forces on a shaft: js/loads.js `PLANES`.
    plane: 'worst',
    // The gear with a painted tooth, to see which teeth it meets. See `followMark` in js/hunting.js.
    mark: null,
    animate: true,
    speed: 1,
  },

  // Which sidebar panels are open, keyed `tool:section`. Chrome, not design —
  // but it has to survive a re-render or every edit would spring them all open.
  // `level` is Simple / Advanced / Expert — it only ever hides controls, never
  // changes a value, so switching down and back leaves every number alone.
  ui: {
    sections: {},
    // Sections locked open, keyed `tool:section`. A locked one is exempt from
    // the accordion closing it when another section is opened.
    locked: {},
    level: 'simple',
    // null until somebody picks: the device decides, on every read.
    layout: null,
    guideQuery: '',
    guideCategory: 'all',
    quickStartSeen: false,
    // What the reader has found, and when. Theirs, not the design's: it stays
    // through a reset and never travels in a file or a link.
    found: {},
  },
});

export const state = defaults();

const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** A train from outside, with every gear that says it is the same as another made so. */
const openTrain = (incoming) => settleHalves(followCopies(null, migrateTrain(incoming)));

/** Bring any incoming state — old, partial or hostile — up to the current shape. */
export function migrate(incoming) {
  const base = defaults();
  if (!incoming || typeof incoming !== 'object') return base;
  const train = openTrain(incoming.train);

  return {
    version: STATE_VERSION,
    tool: oneOf(incoming.tool, TOOLS, base.tool),
    theme: oneOf(incoming.theme, ['system', 'light', 'dark'], base.theme),
    selectedId: typeof incoming.selectedId === 'string' || incoming.selectedId === null ? incoming.selectedId : base.selectedId,

    gearOf: nodeById(train, incoming.gearOf)?.kind === 'gear' ? incoming.gearOf : null,

    shaftOf: partById(train, incoming.shaftOf) && shaftIdOf(train, incoming.shaftOf) === incoming.shaftOf ? incoming.shaftOf : null,
    shaftGear: typeof incoming.shaftGear === 'string' ? incoming.shaftGear : base.shaftGear,
    shaftPart: typeof incoming.shaftPart === 'string' ? incoming.shaftPart.slice(0, 40) : null,

    train,
    kept: keptFrom(incoming.kept, base),
    ...otherTools(incoming, base),

    view: {
      zoom: within(incoming.view?.zoom, 0.25, 4, base.view.zoom),
      showPitch: bool(incoming.view?.showPitch, base.view.showPitch),
      showLabels: bool(incoming.view?.showLabels, base.view.showLabels),
      showGrid: bool(incoming.view?.showGrid, base.view.showGrid),
      showBox: bool(incoming.view?.showBox, base.view.showBox),
      ...viewsFrom(incoming.view, base.view),
      plane: oneOf(incoming.view?.plane, Object.keys(PLANES), base.view.plane),
      mark: partnersOf(train, incoming.view?.mark).length ? incoming.view.mark : null,
      animate: bool(incoming.view?.animate, base.view.animate),
      speed: within(incoming.view?.speed, 0.05, 8, base.view.speed),
    },

    ui: {
      sections: sectionFlags(incoming.ui?.sections),
      level: oneOf(incoming.ui?.level, LEVELS, base.ui.level),
      layout: oneOf(incoming.ui?.layout, LAYOUTS, null),
      guideQuery: String(incoming.ui?.guideQuery ?? base.ui.guideQuery).slice(0, 80),
      guideCategory: typeof incoming.ui?.guideCategory === 'string'
        ? incoming.ui.guideCategory : base.ui.guideCategory,
      locked: sectionFlags(incoming.ui?.locked),
      quickStartSeen: bool(incoming.ui?.quickStartSeen, base.ui.quickStartSeen),
      found: cleanFound(incoming.ui?.found),
    },
  };
}

/** The tools that have a design of their own: a lone shaft, one planetary set, one gear, a ratio. */
function otherTools(incoming, base) {
  // Every number is held to what the controls can reach. A million planets would
  // not be wrong, only never finished.
  const held = (tool) => (key, low, high) => within(incoming[tool]?.[key], low, high, base[tool][key]);
  const whole = (tool) => (key, low, high) => Math.round(held(tool)(key, low, high));
  const pick = (tool) => (key, allowed) => oneOf(incoming[tool]?.[key], allowed, base[tool][key]);
  const [set, setWhole, setPick] = [held('planetary'), whole('planetary'), pick('planetary')];
  const [gear, gearWhole, gearPick] = [held('gear'), whole('gear'), pick('gear')];
  const [ratioWhole, ratioPick] = [whole('ratio'), pick('ratio')];

  return {
    shaft: loneShaft(incoming.shaft),

    planetary: {
      m: set('m', 0.05, 1000),
      zSun: setWhole('zSun', 3, 1000),
      zPlanet: setWhole('zPlanet', 3, 1000),
      planets: setWhole('planets', 1, 12),
      fixed: setPick('fixed', ['sun', 'ring', 'carrier', 'none']),
      input: setPick('input', ['sun', 'ring', 'carrier']),
      inputRpm: set('inputRpm', -1e6, 1e6),
      inputTorque: set('inputTorque', 0, 1e6),
      stages: setWhole('stages', 1, MAX_STAGES),
      shown: setWhole('shown', 1, MAX_STAGES),
    },

    gear: {
      m: gear('m', 0.05, 1000),
      z: gearWhole('z', 3, 1000),
      alphaDeg: gear('alphaDeg', 5, 45),
      x: gear('x', -3, 3),
      internal: bool(incoming.gear?.internal, base.gear.internal),
      bore: gear('bore', 0, 5000),
      // Added after v1.2: an older save has none of these, and every one of
      // them means "use the standard", so the defaults are the migration.
      boreType: gearPick('boreType', Object.keys(BORE_TYPES)),
      boreSlotWidth: gear('boreSlotWidth', 0, 5000),
      boreSlotDepth: gear('boreSlotDepth', 0, 5000),
      boreCount: gearWhole('boreCount', 0, 60),
      boreMajor: gear('boreMajor', 0, 5000),
      borePlay: gear('borePlay', 0, 5),
      features: featuresFrom(incoming.gear?.features).filter((f) => f.kind !== 'dowel'),
      gone: goneFrom(incoming.gear?.gone),
      mate: gearWhole('mate', 0, 400),
      series: gearPick('series', ['I', 'II', 'any']),
      width: gear('width', 0.1, 5000),
      material: gearPick('material', Object.keys(MATERIALS)),
      helix: gearPick('helix', Object.keys(TOOTH_CUTS)),
      betaDeg: gear('betaDeg', 5, 45),
      groove: gearPick('groove', Object.keys(GROOVES)),
      grooveW: gear('grooveW', 0, 5000),
      backlash: gear('backlash', 0, 2),
    },

    ratio: {
      target: within(incoming.ratio?.target, 0.001, 1e6, base.ratio.target),
      mode: ratioPick('mode', ['single', 'compound', 'planetary']),
      minTeeth: ratioWhole('minTeeth', 6, 60),
      maxTeeth: ratioWhole('maxTeeth', 20, 200),
      planets: ratioWhole('planets', 1, 12),
    },
  };
}

/** What was set aside, or null. A lesson sets aside only the train. */
function keptFrom(kept, base) {
  if (!kept?.train) return null;
  return {
    train: openTrain(kept.train), selectedId: String(kept.selectedId ?? 'g1').slice(0, 40),
    ...(['link', 'file'].includes(kept.from) ? { from: kept.from, ...otherTools(kept, base) } : {}),
  };
}

/** Whatever comes in, the Shafts tab's own model has one shaft on it and nothing else. */
function loneShaft(incoming) {
  if (!incoming || typeof incoming !== 'object') return createShaft();
  const model = migrateTrain(incoming);
  // Copies are followed in the train only.
  for (const node of model.nodes) delete node.same;
  const alone = model.nodes.every((n, i) => n.kind === 'gear' && (i === 0 ? !n.parent : n.link === 'shaft'));
  return alone && model.nodes.length ? model : createShaft();
}

/** Before the drawings could swap there was one `topView`: small, big or off. */
function viewsFrom(incoming, base) {
  const old = incoming?.topView;
  const wanted = old === 'big' ? { main: 'box', small: 'gears' } : incoming;
  return {
    ...pickViews({ main: oneOf(wanted?.main, VIEWS, base.main), small: oneOf(wanted?.small, VIEWS, base.small) }),
    inset: oneOf(incoming?.inset, INSETS, old === 'off' ? 'off' : base.inset),
  };
}

/** Only `tool:section -> boolean` survives; anything else in there is noise. */
function sectionFlags(incoming) {
  const out = {};
  if (!incoming || typeof incoming !== 'object') return out;
  for (const [key, value] of Object.entries(incoming)) {
    if (typeof key === 'string' && key.length <= 80 && typeof value === 'boolean') out[key] = value;
  }
  return out;
}

/** Everything somebody designed, as against how they like to look at it. */
const DESIGN = ['train', 'shaft', 'gear', 'planetary', 'ratio'];
const designOf = (from) => JSON.stringify(DESIGN.map((key) => from[key]));

/**
 * What the reader had, for when something from outside takes its place. A link
 * is opened with one click, often without knowing what is behind it, and that
 * must never cost anybody their own work.
 */
function setAside(own, next, from) {
  const theirs = own.kept ? { ...own, ...own.kept } : own;
  if ([designOf(next), designOf(defaults())].includes(designOf(theirs))) return null;
  return { ...Object.fromEntries(DESIGN.map((key) => [key, theirs[key]])), selectedId: theirs.selectedId, from };
}

/** Put back what was set aside. */
export function restoreKept(draft) {
  const { from, ...theirs } = draft.kept;
  Object.assign(draft, theirs, { kept: null });
}

/**
 * The design in something that came from outside, or an Error in words a person
 * can use. A design from a newer Gear Bench is refused, not half read.
 */
export function readDesign(parsed) {
  if (parsed?.app !== undefined && parsed.app !== 'gear-bench') throw new Error('That was saved by another program, not by Gear Bench.');
  const design = parsed?.state ?? parsed;
  if (!Array.isArray(design?.train?.nodes)) throw new Error('There is no Gear Bench design in that.');
  if (design.version > STATE_VERSION || design.train.version > MODEL_VERSION) throw new Error('That was made with a newer Gear Bench. Reload this page to get it, then try again.');
  return migrate(design);
}

/**
 * Load from localStorage, then let a share link stand in front of it. Gives back
 * what went wrong with the link, or null.
 */
export function load({ link = true } = {}) {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { stored = null; }
  const own = migrate(stored);
  Object.assign(state, own);
  if (!link || typeof location === 'undefined' || location.hash.length < 2) return null;

  let parsed = null;
  // Not one of ours: an ordinary #anchor, or a link cut short in a message.
  try { parsed = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { return 'That link is damaged, so your own bench is open instead.'; }
  try {
    const next = readDesign(parsed);
    Object.assign(state, next, { kept: setAside(own, next, 'link') });
    mine(own.ui);
    return null;
  } catch (error) { return error.message; }
}

/** Start again, and keep what could not be shown where it can still be fetched. */
export function startOver() {
  try { localStorage.setItem(`${KEY}-unreadable`, localStorage.getItem(KEY) || ''); } catch { /* no storage, nothing to keep */ }
  Object.assign(state, defaults());
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: carry on */ }
}

let pending = null;
/** Writing on every keystroke is wasteful; writing never loses work. */
export function saveSoon() {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => { pending = null; save(); }, 400);
}

/**
 * The state as it leaves this device. What belongs to the reader stays behind: a
 * link made on a phone should not open somebody's desktop in the phone's layout,
 * and what one person found is still there for the next one to find.
 */
export const portable = (from) => ({ ...from, kept: null, ui: { ...from.ui, layout: null, found: {} } });
const mine = ({ layout, found }) => { state.ui.layout = layout; state.ui.found = found; };

/** A link that reopens this exact bench. The fragment never leaves the browser. */
export function shareLink() {
  const base = location.origin + location.pathname;
  return `${base}#${encodeURIComponent(JSON.stringify(portable(state)))}`;
}

/** The contents of a saved project file. */
export function projectJson() {
  return JSON.stringify({ app: 'gear-bench', saved: new Date().toISOString(), state: portable(state) }, null, 2);
}

/**
 * Read a project file back, tolerating both the wrapper and a bare state.
 * `show` draws it. If that fails, the bench is back as it was before.
 */
export function loadProject(text, show = () => {}) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('That file could not be read. Is it a Gear Bench project?'); }
  const before = { ...state };
  const next = readDesign(parsed);
  try {
    Object.assign(state, next, { kept: setAside(migrate(before), next, 'file') });
    mine(before.ui);
    show();
  } catch {
    Object.assign(state, before);
    show();
    throw new Error('That project could not be drawn, so your bench is as it was.');
  }
  return state;
}

export function reset() {
  const { ui } = state;
  Object.assign(state, defaults());
  mine(ui);
  return state;
}
