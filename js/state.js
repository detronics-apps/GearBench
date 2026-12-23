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

import { createTrain, createShaft, migrateTrain, nodeById, TOOTH_CUTS, GROOVES, DEFAULT_HELIX_DEG } from './train.js';
import { LEVELS, LAYOUTS } from './levels.js';
import { MATERIALS } from './strength.js';
import { cleanFound } from './finds.js';
import { VIEWS, INSETS, pickViews } from './views.js';
import { shaftIdOf } from './gearbox.js';
import { PLANES } from './loads.js';

const KEY = 'gear-bench';
export const STATE_VERSION = 3;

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
  // The reader's own train, while an example from a lesson stands in its place.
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

const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** Bring any incoming state — old, partial or hostile — up to the current shape. */
export function migrate(incoming) {
  const base = defaults();
  if (!incoming || typeof incoming !== 'object') return base;
  const train = migrateTrain(incoming.train);

  return {
    version: STATE_VERSION,
    tool: oneOf(incoming.tool, TOOLS, base.tool),
    theme: oneOf(incoming.theme, ['system', 'light', 'dark'], base.theme),
    selectedId: typeof incoming.selectedId === 'string' || incoming.selectedId === null ? incoming.selectedId : base.selectedId,

    gearOf: nodeById(train, incoming.gearOf)?.kind === 'gear' ? incoming.gearOf : null,

    shaftOf: nodeById(train, incoming.shaftOf) && shaftIdOf(train, incoming.shaftOf) === incoming.shaftOf ? incoming.shaftOf : null,
    shaftGear: typeof incoming.shaftGear === 'string' ? incoming.shaftGear : base.shaftGear,
    shaftPart: typeof incoming.shaftPart === 'string' ? incoming.shaftPart.slice(0, 40) : null,

    train,
    kept: incoming.kept?.train ? { train: migrateTrain(incoming.kept.train), selectedId: String(incoming.kept.selectedId ?? 'g1') } : null,
    shaft: loneShaft(incoming.shaft),

    planetary: {
      m: number(incoming.planetary?.m, base.planetary.m),
      zSun: Math.round(number(incoming.planetary?.zSun, base.planetary.zSun)),
      zPlanet: Math.round(number(incoming.planetary?.zPlanet, base.planetary.zPlanet)),
      planets: Math.round(number(incoming.planetary?.planets, base.planetary.planets)),
      fixed: oneOf(incoming.planetary?.fixed, ['sun', 'ring', 'carrier', 'none'], base.planetary.fixed),
      input: oneOf(incoming.planetary?.input, ['sun', 'ring', 'carrier'], base.planetary.input),
      inputRpm: number(incoming.planetary?.inputRpm, base.planetary.inputRpm),
      inputTorque: number(incoming.planetary?.inputTorque, base.planetary.inputTorque),
    },

    gear: {
      m: number(incoming.gear?.m, base.gear.m),
      z: Math.round(number(incoming.gear?.z, base.gear.z)),
      alphaDeg: number(incoming.gear?.alphaDeg, base.gear.alphaDeg),
      x: number(incoming.gear?.x, base.gear.x),
      internal: bool(incoming.gear?.internal, base.gear.internal),
      bore: number(incoming.gear?.bore, base.gear.bore),
      // Added after v1.2: an older save has none of these, and every one of
      // them means "use the standard", so the defaults are the migration.
      boreType: oneOf(incoming.gear?.boreType, ['plain', 'keyway', 'keyway2', 'spline'], base.gear.boreType),
      boreSlotWidth: Math.max(0, number(incoming.gear?.boreSlotWidth, base.gear.boreSlotWidth)),
      boreSlotDepth: Math.max(0, number(incoming.gear?.boreSlotDepth, base.gear.boreSlotDepth)),
      boreCount: Math.max(0, Math.round(number(incoming.gear?.boreCount, base.gear.boreCount))),
      boreMajor: Math.max(0, number(incoming.gear?.boreMajor, base.gear.boreMajor)),
      series: oneOf(incoming.gear?.series, ['I', 'II', 'any'], base.gear.series),
      width: Math.max(0.1, number(incoming.gear?.width, base.gear.width)),
      material: oneOf(incoming.gear?.material, Object.keys(MATERIALS), base.gear.material),
      helix: oneOf(incoming.gear?.helix, Object.keys(TOOTH_CUTS), base.gear.helix),
      betaDeg: Math.max(5, Math.min(45, number(incoming.gear?.betaDeg, base.gear.betaDeg))),
      groove: oneOf(incoming.gear?.groove, Object.keys(GROOVES), base.gear.groove),
      grooveW: Math.max(0, number(incoming.gear?.grooveW, base.gear.grooveW)),
      backlash: Math.max(0, Math.min(2, number(incoming.gear?.backlash, base.gear.backlash))),
    },

    ratio: {
      target: number(incoming.ratio?.target, base.ratio.target),
      mode: oneOf(incoming.ratio?.mode, ['single', 'compound', 'planetary'], base.ratio.mode),
      minTeeth: Math.round(number(incoming.ratio?.minTeeth, base.ratio.minTeeth)),
      maxTeeth: Math.round(number(incoming.ratio?.maxTeeth, base.ratio.maxTeeth)),
      planets: Math.round(number(incoming.ratio?.planets, base.ratio.planets)),
    },

    view: {
      zoom: Math.max(0.25, Math.min(4, number(incoming.view?.zoom, base.view.zoom))),
      showPitch: bool(incoming.view?.showPitch, base.view.showPitch),
      showLabels: bool(incoming.view?.showLabels, base.view.showLabels),
      showGrid: bool(incoming.view?.showGrid, base.view.showGrid),
      showBox: bool(incoming.view?.showBox, base.view.showBox),
      ...viewsFrom(incoming.view, base.view),
      plane: oneOf(incoming.view?.plane, Object.keys(PLANES), base.view.plane),
      animate: bool(incoming.view?.animate, base.view.animate),
      speed: Math.max(0.05, Math.min(8, number(incoming.view?.speed, base.view.speed))),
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

/** Whatever comes in, the Shafts tab's own model has one shaft on it and nothing else. */
function loneShaft(incoming) {
  if (!incoming || typeof incoming !== 'object') return createShaft();
  const model = migrateTrain(incoming);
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

/** Load from localStorage, then let a share link override it. */
export function load() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { stored = null; }

  let shared = null;
  if (typeof location !== 'undefined' && location.hash.length > 1) {
    try { shared = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { shared = null; }
  }

  Object.assign(state, migrate(shared || stored));
  if (shared) mine(migrate(stored).ui);
  return state;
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

/** Read a project file back, tolerating both the wrapper and a bare state. */
export function loadProject(text) {
  const parsed = JSON.parse(text);
  const { ui } = state;
  Object.assign(state, migrate(parsed?.state ?? parsed));
  mine(ui);
  return state;
}

export function reset() {
  const { ui } = state;
  Object.assign(state, defaults());
  mine(ui);
  return state;
}
