/**
 * The gear train model and its solver. Pure.
 *
 * A train is a tree: every gear after the first is attached to one already in
 * the train, by a named relationship. That is deliberate. It means a train can
 * never be geometrically impossible — a gear's position follows from its
 * parent, its tooth count and one angle — and it means the thing on screen and
 * the thing in the equations are the same object.
 *
 * Speeds are not propagated down the tree, though. They are solved as
 * simultaneous equations, because a planetary set couples three shafts at once
 * and has two degrees of freedom, so there is no "downstream" to propagate to.
 * Solving instead of propagating is what lets the app answer "you have not
 * said enough yet" rather than quietly inventing a number.
 */

import { gearGeometry, centreDistance, meshProblems, grooveOf, DEG } from './gearmath.js';
import { shapeOf, fits, shaftsApart, mostHeight, MOST_BUMPS } from './oval.js';
import { BORE_TYPES } from './bore.js';
import { MAX_FEATURES, MAX_COUNT, PIN_STOCK, pinSize } from './holes.js';
import { createService, migrateService } from './service.js';
import { MATERIALS, FACTORS, migrateFactors } from './strength.js';
import { CHAINS, DEFAULT_CHAIN, sprocketGeometry, sprocketWidth } from './sprocket.js';
import { BELTS, FLANGES, pulleyGeometry, pulleyWidth } from './pulley.js';
import { solveLinear } from './linalg.js';
import {
  ringTeeth, planetTeeth, carrierRadius, planetaryProblems, MEMBER_LABEL,
} from './planetary.js';
import { sideOn, MOST_RING_HOLES } from './stages.js';
import { racksOn, dropRacks, racksFrom } from './rack.js';
import { motorFrom } from './motor.js';
import { mountFrom, screwOf } from './mount.js';
import { coneOf, MOST_FACE } from './bevel.js';
import { wormOf, wormTooth, wheelTooth, wormFriction, wormForces, wormWork, MOST_THREADS } from './worm.js';

export const MODEL_VERSION = 6;

/**
 * The speed a new bench is driven at, in rpm.
 *
 * Deliberately slow. A gear train is something you watch, and at motor speeds
 * the animation is a blur and the output shaft barely appears to move. Ten rpm
 * makes the mesh legible and keeps the arithmetic in your head — a 3:1
 * reduction reads as 10 in, 3.33 out.
 */
export const DEFAULT_RPM = 10;

/** The ways one gear can be attached to another. */
export const LINKS = {
  mesh: {
    id: 'mesh',
    label: 'Meshed',
    short: 'Mesh',
    summary: 'Teeth engaged, side by side. Reverses direction.',
    detail: 'The pitch circles roll on each other, so the rim speeds match: n₂ = −n₁·z₁/z₂. The minus sign is the whole story — every external mesh reverses direction, which is why an idler costs you nothing but a direction.',
  },
  internal: {
    id: 'internal',
    label: 'Inside a ring',
    short: 'Ring',
    summary: 'A pinion running inside a ring gear. Keeps direction.',
    detail: 'The teeth still roll at the same rim speed, but the pinion is inside, so both turn the same way: n₂ = +n₁·z₁/z₂. Internal meshes are also quieter and stronger, because the flanks curve the same way and share more contact.',
  },
  bevel: {
    id: 'bevel',
    label: 'Round a corner',
    short: 'Round the corner from',
    summary: 'Two gears shaped like cones, with their shafts square to each other. It turns the drive round a corner.',
    detail: 'The two roll on each other like cones whose points meet, and that is where the shafts would cross. Speeds go by the teeth as always: n₂ = n₁·z₁/z₂. The front drawing is laid flat, as if you had folded the corner open, so there they turn opposite ways like any two gears.',
  },
  worm: {
    id: 'worm',
    label: 'Worm',
    short: 'Turned by the worm',
    summary: 'A screw that turns a wheel. Very slow and strong in one step, and round a corner.',
    detail: 'A worm is a gear with one tooth, or a few, that goes round it like the thread of a screw. It goes by the teeth as always: n₂ = n₁·z₁/z₂, but with z₁ = 1 a wheel of 40 teeth turns 40 times slower. The thread slides along the teeth instead of rolling, so a good part of the work turns into heat.',
  },
  shaft: {
    id: 'shaft',
    label: 'Same shaft',
    short: 'Shaft',
    summary: 'Two gears on one shaft. The same speed, unless you let one turn freely.',
    detail: 'Nothing is geared here at all: n₂ = n₁. This is how a train gets a second stage — a big gear takes the drive in, a small gear on the same shaft passes it on, and the reductions multiply. A gear can also be only held up by the shaft and turn freely on it, on a bush.',
  },
  belt: {
    id: 'belt',
    label: 'Toothed belt',
    short: 'Belt',
    summary: 'A timing belt between two pulleys. Keeps direction.',
    detail: 'A belt behaves like a very long internal mesh: n₂ = +n₁·z₁/z₂, same direction, and the centre distance is yours to choose rather than fixed by the tooth counts.',
  },
  chain: {
    id: 'chain',
    label: 'Chain',
    short: 'Chain',
    summary: 'A roller chain between two sprockets, as on a bicycle. Keeps direction.',
    detail: 'One link goes over for every tooth on both wheels, so n₂ = +n₁·z₁/z₂, the same way round. It carries more than a belt and does not slip, but it is noisy, needs oil, and stretches as it wears.',
  },
  tension: {
    id: 'tension',
    label: 'Tensioner',
    short: 'On the loop to',
    summary: 'A loose wheel that pushes on a chain or belt and takes up the slack. Changes no speed.',
    detail: 'Its teeth go at the speed of the chain or belt like all the others, so it is an idler: whatever its size, the ratio stays the same. Pushing from outside it turns the other way.',
  },
};

/**
 * How the teeth run across the face of the gear.
 *
 * It only shows from above, which is why the side view alone could never draw
 * it. Whatever a gear is, everything meshing with it has to be the same.
 */
export const TOOTH_CUTS = {
  spur: { id: 'spur', label: 'Straight', hint: 'Teeth parallel to the shaft. Simple to make, no sideways push, and the noisiest.' },
  helical: { id: 'helical', label: 'Helical', hint: 'Slanted teeth slide into mesh gradually, so they run quieter and carry more — but they push the shaft sideways.' },
  double: { id: 'double', label: 'Double helical', hint: 'Two slants, mirrored. The sideways pushes cancel out inside the gear. With no gap between them it is called a herringbone.' },
};
/** What is between the two halves of a double helical gear. See `grooveOf` in js/gearmath.js. */
export const GROOVES = {
  none: { id: 'none', label: 'No gap', hint: 'The two halves meet in a point. That point is stiff and sharp, so it carries more than its share.' },
  square: { id: 'square', label: 'Square', hint: 'A straight-sided groove down to the foot of the teeth. It gives a cutter room to run out and oil a way through. Printed lying flat, its upper edge hangs over nothing and needs support.' },
  vee: { id: 'vee', label: 'V', hint: 'A groove with sloping sides, down to the foot of the teeth. The slope holds itself up while it is being printed.' },
};
export const DEFAULT_HELIX_DEG = 20;

export const PLANET_ATTACH = {
  none: { id: 'none', label: 'Free-standing' },
  sun: { id: 'sun', label: "On the sun's shaft" },
  ring: { id: 'ring', label: "On the ring's shaft" },
  carrier: { id: 'carrier', label: "On the carrier's shaft" },
};

/* ---------------------------------------------------------------- model -- */

/**
 * The bench a first-time user opens onto.
 *
 * Deliberately the simplest thing that is still a gear train: one pinion, one
 * wheel, one mesh, a round 3:1. Everything the app can do is reachable from it,
 * and nothing has to be deleted first. A newcomer's first screen should be a
 * worked example, not an empty canvas — and not a three-gear arrangement whose
 * middle gear raises a question before they have asked one.
 */
export function createTrain() {
  return {
    version: MODEL_VERSION,
    // `backlash` is the play between two teeth. It belongs to how the gears are made, so it never scales.
    defaults: { m: 2, alphaDeg: 20, width: 20, material: 'steel', backlash: 0 },
    nodes: [
      // 18 teeth, not 12: below about 17 a 20° gear undercuts, and the first
      // screen anyone sees must not open on a complaint.
      { id: 'g1', kind: 'gear', name: 'Pinion', z: 18, parent: null, link: null, angle: 0 },
      { id: 'g2', kind: 'gear', name: 'Wheel', z: 54, parent: 'g1', link: 'mesh', angle: 0 },
    ],
    drives: { g1: DEFAULT_RPM },
    grounds: [],
    inputTorque: 1,
    shafts: {},
    // `base` is how far a shrink-wrapped box is carried down to stand on. Null is no base.
    box: { mode: 'rect', clearance: 10, wall: 6, base: null },
    fit: { length: 0, height: 0, width: 0 },
    service: createService(),
    factors: { ...FACTORS },
    nextId: 3,
  };
}

/** One shaft with one keyed gear on it, turned at 100 rpm: where the Shafts tab starts. */
export function createShaft() {
  return {
    ...createTrain(),
    nodes: [{
      id: 'g1', kind: 'gear', name: 'Gear', z: 30, parent: null, link: null, angle: 0,
      fix: { type: 'keyway', slotWidth: 0, slotDepth: 0, count: 0, major: 0 },
    }],
    drives: { g1: 100 },
    inputTorque: 5,
    shafts: { g1: { exit: 'bottom' } },
    // Room for a collar beside the gear, which the tighter box of a train has not.
    box: { mode: 'rect', clearance: 16, wall: 6, base: null },
    nextId: 2,
  };
}

export const nodeById = (model, id) => model.nodes.find((n) => n.id === id) || null;
export const childrenOf = (model, id) => model.nodes.filter((n) => n.parent === id);

/** A node and everything hanging off it. */
export function subtree(model, id) {
  const out = [];
  const walk = (nodeId) => {
    const node = nodeById(model, nodeId);
    if (!node) return;
    out.push(node);
    for (const child of childrenOf(model, nodeId)) walk(child.id);
  };
  walk(id);
  return out;
}

/**
 * Every gear-shaped value for a node, with the train defaults filled in.
 *
 * `mn`, `alphaN` and `xn` are the tooth as the cutter sees it, square across
 * the slant. `m`, `alphaDeg` and `x` are the same tooth seen from the end of
 * the shaft, which is the view that decides the diameter and the drawing. On a
 * straight-cut gear the two are the same numbers; on a helical one the end view
 * is stretched by 1/cos β, so the gear comes out bigger for the same cutter.
 */
export function gearSpec(model, node) {
  if (node.chain) return sprocketGeometry(node.chain, node.z);
  if (node.belt) return pulleyGeometry(node.belt, node.z, { flange: node.flange, smooth: isSmooth(node) });
  const mn = node.m ?? model.defaults.m;
  const alphaN = node.alphaDeg ?? model.defaults.alphaDeg;
  const mate = mateOf(model, node);
  if (mate) {
    const play = model.defaults.backlash || 0;
    const base = { z: node.z, m: mn, mn, alphaDeg: alphaN, alphaN, x: 0, xn: 0, helix: 'spur', betaDeg: 0, internal: false, play };
    return { ...base, cone: coneOf({ z: node.z, mate: mate.z, m: mn, alphaDeg: alphaN, play, width: node.width ?? model.defaults.width ?? 10 * mn, own: !!node.width }), tip: tipOf(model, node) };
  }
  const [worm, play] = [wormFor(model, node), model.defaults.backlash || 0];
  if (worm) return wormTurns(node) ? { ...wheelTooth(worm, node.z, alphaN, play), onWorm: worm } : { ...wormTooth(worm, alphaN, play), worm };
  const shape = isShaped(node) ? shapeOf(node.shape, mn) : null;
  const xn = shape ? 0 : node.x ?? 0;
  const helix = TOOTH_CUTS[node.helix] && !shape ? node.helix : 'spur';
  const base = { z: node.z, internal: node.link === 'internal', mn, alphaN, xn, helix, play };
  if (helix === 'spur') return { ...base, m: mn, alphaDeg: alphaN, x: xn, betaDeg: 0, ...(shape ? { shape } : {}) };

  const betaDeg = node.betaDeg ?? DEFAULT_HELIX_DEG;
  const cos = Math.cos(betaDeg * DEG);
  return {
    ...base,
    betaDeg,
    m: mn / cos,
    alphaDeg: Math.atan(Math.tan(alphaN * DEG) / cos) / DEG,
    x: xn * cos,
    // The tooth is still one cutter-module tall, whatever the slant.
    haCoef: cos,
    hfCoef: 1.25 * cos,
    ...(helix === 'double' && node.groove ? { groove: node.groove, grooveW: node.grooveW || 0 } : {}),
  };
}

/** Is it a gear that is not round? Then what it meshes with is not either: `settleShapes` sees to that. */
export const isShaped = (node) => !!node?.shape && node.kind === 'gear' && !isWheel(node) && !['internal', 'tension'].includes(node.link);

export function geometryOf(model, node) {
  const spec = gearSpec(model, node);
  if (spec.sprocket || spec.pulley) return spec;
  if (spec.shape) {
    // As much room as it takes while it goes round, and as thin as it is in the narrowest place.
    const round = gearGeometry(spec);
    const [ra, rf] = [spec.shape.most + round.addendum, spec.shape.least - round.dedendum];
    return { ...round, mn: spec.mn, alphaN: spec.alphaN, xn: 0, helix: 'spur', betaDeg: 0, shape: spec.shape, ra, da: 2 * ra, rf, df: 2 * rf, undercut: false, pointed: false };
  }
  if (spec.cone) {
    // As it is seen from the front, at its wide end. `core` is how thin the body gets, which is what a hole has to stay inside.
    const { cone } = spec;
    return {
      ...gearGeometry(spec), ...spec, core: cone.core, ra: cone.tip, da: 2 * cone.tip, rf: cone.foot, df: 2 * cone.foot,
      zMin: cone.like.zMin * Math.cos(cone.delta), undercut: cone.like.undercut, pointed: cone.like.pointed,
    };
  }
  const { mn, alphaN, xn, helix, betaDeg, groove, grooveW, worm, onWorm } = spec;
  const geometry = { ...gearGeometry(spec), mn, alphaN, xn, helix, betaDeg, ...(groove ? { groove, grooveW } : {}), ...(worm ? { worm, m: worm.m } : {}), ...(onWorm ? { onWorm } : {}) };
  if (missesTeeth(node)) {
    const [teeth, from] = [teethOf(node), (node.from || 0) * DEG];
    geometry.cut = { teeth, left: teeth.length, from, turn: from - (node.gone ? 0 : ((node.left - 1) * Math.PI) / node.z) };
  }
  const { d, r } = geometry;
  if (node.rim) geometry.rim = node.rim;
  return isSmooth(node) ? { ...geometry, smooth: true, da: d, ra: r, df: d, rf: r, undercut: false } : geometry;
}

/**
 * Is any of its teeth taken out? Either `gone` names the ones that are, counted from 0, with
 * the middle of tooth 0 at `from` degrees. Or `left` is how many there still are, in one run
 * with its middle at `from`, and js/halves.js sees to it that two such gears take turns.
 */
export const missesTeeth = (node) => !isShaped(node) && (node?.gone?.length > 0 || (node?.left > 0 && node.left < node.z)) && node.kind === 'gear' && !isWheel(node) && node.link !== 'tension';
/** The teeth it still has. There is always one, or it would be no gear. */
export const teethOf = (node) => {
  if (!missesTeeth(node)) return Array.from({ length: node.z }, (_, k) => k);
  if (!node.gone) return Array.from({ length: node.left }, (_, k) => k);
  const out = new Set(node.gone);
  const teeth = Array.from({ length: node.z }, (_, k) => k).filter((k) => !out.has(k));
  return teeth.length ? teeth : [0];
};

/** A loose wheel pressed on the back of a toothed belt has nothing to put teeth in. */
const isSmooth = (node) => node.link === 'tension' && !node.chain && !node.inside;

/** A wheel cut to suit something you buy, a chain or a belt, so its teeth are not yours to design. */
export const isWheel = (node) => !!(node?.chain || node?.belt);

export const widthOf = (model, node) => (node.chain ? sprocketWidth(node.chain) : node.belt ? pulleyWidth(node) : null) ?? coneFor(model, node)?.length ?? wormWidth(model, node) ??
  node.width ?? model.defaults.width ?? 10 * (node.m ?? model.defaults.m);
/** The width of tooth that carries the load: all of it, less any groove round the middle. */
export const faceOf = (model, node) => {
  const cone = coneFor(model, node);
  if (cone) return cone.face;
  const width = widthOf(model, node);
  // A worm and its wheel only touch near the middle of the wheel, so that much of the wheel is what carries, for both of them.
  const worm = wormFor(model, node);
  if (worm) return Math.min(worm.carries, ...(wormTurns(node) ? [node] : wheelsOn(model, node)).map((n) => widthOf(model, n)));
  return width - (node.groove ? grooveOf(geometryOf(model, node), width)?.lost ?? 0 : 0);
};

/* ----------------------------------------------------- round a corner -- */

/*
 * A `bevel` link turns the drive through a right angle. What hangs on the far gear stands square to
 * what came before, but it is laid out flat with the rest, as if the corner were folded open: both
 * gears are then seen from the crossing, side by side, like any two that mesh. js/corner.js folds it.
 */

/** One of the gears this one meets round a corner, or null. All of them have as many teeth. */
export const mateOf = (model, node) => (node?.kind !== 'gear' ? null : node.mate ? { z: node.mate } : (node.link === 'bevel' && nodeById(model, node.parent)) || model.nodes.find((n) => n.link === 'bevel' && n.parent === node.id) || null);
export const isBevel = (model, node) => !!mateOf(model, node);
const coneFor = (model, node) => (isBevel(model, node) ? gearSpec(model, node).cone : null);

/** Which end of its shaft the narrow end of a bevel gear points to: 1 to the bottom of the box, -1 to the top. The gears it meets go by the first. */
export function tipOf(model, node) {
  let first = node;
  while (first.link === 'bevel' && nodeById(model, first.parent)) first = nodeById(model, first.parent);
  if (first.tip) return first.tip;
  // Away from the other gears on its shaft, or they would be in the way of the shaft it meets.
  const sides = model.nodes.filter((n) => n.link === 'shaft' && n.parent === first.id).map((n) => (n.side === 'below' ? -1 : 1));
  if (first.link === 'shaft') sides.push(first.side === 'below' ? 1 : -1);
  return sides.length && sides.every((s) => s > 0) ? -1 : 1;
}

/** The first gear on the same side of every corner as this one. Whatever has the same answer lies in one flat drawing. */
export function sideOf(model, id) {
  const above = (n) => (n?.parent ? nodeById(model, n.parent) : null);
  let node = nodeById(model, id);
  while (above(node) && !turnsCorner(node)) node = above(node);
  // What a spoiled file has cut loose lies flat with the rest.
  return above(node) ? node.id : model.nodes.find((n) => !above(n))?.id ?? null;
}
export const hasCorner = (model) => model.nodes.some(turnsCorner);

const FLAT_LINKS = ['mesh', 'internal', 'belt', 'chain', 'tension'];
/** Could this gear turn a corner itself? If not it gets one beside it on its shaft that does. */
export const canBevel = (model, node) => node?.kind === 'gear' && !isWheel(node) && !FLAT_LINKS.includes(node.link)
  && !model.nodes.some((n) => n.parent === node.id && n.link === 'worm') && node.link !== 'worm' && plainGear(model, node);
/** Nothing on it, or running on it, that a gear for a corner cannot have. */
const plainGear = (model, node) => !model.nodes.some((n) => (n.parent === node.id && FLAT_LINKS.includes(n.link)) || n.also === node.id) && !(model.racks ?? []).some((r) => r.parent === node.id)
  && !node.shape && !node.left && !node.gone && !node.also && !node.features?.length;

/** All that mesh round corners with this one, and with those: an even and an odd half, and within a half all have as many teeth. */
function coneGroup(model, id) {
  const half = { [id]: 0 };
  for (let grew = true; grew;) {
    grew = false;
    for (const n of model.nodes) if (n.link === 'bevel' && (n.id in half) !== (n.parent in half)) {
      if (n.id in half) half[n.parent] = 1 - half[n.id]; else half[n.id] = 1 - half[n.parent];
      grew = true;
    }
  }
  return half;
}

/** The walls of a box are square to each other, so there are four ways to go round a corner. */
const squareAngle = (angle) => { const a = ((Math.round((Number(angle) || 0) / 90) * 90 + 540) % 360) - 180; return a === -180 ? 180 : a; };
/** What only an ordinary gear can have. */
const ORDINARY = ['x', 'helix', 'betaDeg', 'groove', 'grooveW', 'shape', 'gone', 'left', 'from', 'also', 'over', 'rim', 'distance', 'belt', 'beltW', 'flange', 'chain', 'on', 'same', 'around'];

/** Keep the corners such that they can be made. Changes `model`. */
function settleCorners(model) {
  if (!model.nodes.some((n) => n.link === 'bevel')) return;
  for (const node of parentFirst(model)) {
    const parent = nodeById(model, node.parent);
    if (node.link === 'bevel' && (!parent || !canBevel(model, parent))) node.link = parent?.kind === 'gear' ? 'mesh' : parent ? 'shaft' : null;
    // What would run on a cone with ordinary teeth becomes a cone too.
    if (parent && ['mesh', 'internal', 'belt'].includes(node.link) && isBevel(model, parent)) { node.link = 'bevel'; delete node.over; }
  }
  const seen = new Set();
  for (const node of model.nodes) {
    if (!isBevel(model, node)) { delete node.tip; continue; }
    if (node.link === 'bevel') {
      node.angle = squareAngle(node.angle);
      delete node.tip;
    }
    for (const key of [...ORDINARY, 'features']) delete node[key];
    if (seen.has(node.id)) continue;
    const half = coneGroup(model, node.id);
    const first = [0, 1].map((k) => model.nodes.find((n) => half[n.id] === k));
    for (const id of Object.keys(half)) { seen.add(id); nodeById(model, id).z = first[half[id]].z; }
  }
}

/* -------------------------------------------------------- worms -- */

/*
 * A `worm` link: the gear above is the worm, and the one below is the wheel it turns. The number of
 * teeth of a worm is how many threads it has. The wheel's shaft lies square to that of the worm and passes it.
 */

/** Does it go on square to what came before? */
export const turnsCorner = (node) => node.link === 'bevel' || node.link === 'worm';
/** The wheels a worm turns. */
export const wheelsOn = (model, node) => model.nodes.filter((n) => n.link === 'worm' && n.parent === node.id);
/** Is it a worm? One on its own says so itself, in `mate`: the teeth of a wheel it could turn. */
export const isWorm = (model, node) => node?.kind === 'gear' && (!!node.worm?.mate || wheelsOn(model, node).length > 0);
/** Does a worm turn it? One on its own, on the gear page, brings that worm along. */
const wormTurns = (node) => node.link === 'worm' || !!node.onWorm;
/** The worm a gear is, or the one that turns it, as js/worm.js has it. Null for any other gear. */
function wormFor(model, node) {
  if (node.onWorm) return node.onWorm;
  const worm = node.link === 'worm' ? nodeById(model, node.parent) : isWorm(model, node) ? node : null;
  if (!worm) return null;
  const mates = wheelsOn(model, worm).map((n) => n.z);
  return wormOf({ m: worm.m ?? model.defaults.m, threads: worm.z, d: worm.worm?.d, mates: mates.length ? mates : [worm.worm?.mate], length: worm.width });
}
const wormWidth = (model, node) => {
  const worm = wormFor(model, node);
  return !worm ? null : !wormTurns(node) ? worm.length : node.width ?? Math.min(model.defaults.width ?? Infinity, worm.wheel);
};
/** Could this gear be a worm? If not it gets one beside it on its shaft. */
export const canWorm = (model, node) => node?.kind === 'gear' && !isWheel(node) && !turnsCorner(node) && !FLAT_LINKS.includes(node.link)
  && !model.nodes.some((n) => n.parent === node.id && n.link === 'bevel') && plainGear(model, node);

/** Keep the worms such that they can be made, and make a gear of one that has lost its wheel. Changes `model`. */
function settleWorms(model) {
  if (!model.nodes.some((n) => n.link === 'worm' || n.worm)) return;
  for (const node of parentFirst(model)) {
    const parent = nodeById(model, node.parent);
    if (node.link === 'worm' && (!parent || !canWorm(model, parent))) node.link = parent?.kind === 'gear' ? 'mesh' : parent ? 'shaft' : null;
    // The teeth of the wheel are as steep as the thread, and no other gear's are. So all it can do is turn its shaft.
    if (parent?.link === 'worm' && node.link !== 'shaft') { node.link = 'shaft'; delete node.over; }
  }
  for (const node of model.nodes) {
    if (isWorm(model, node)) {
      if (!node.worm) { node.worm = {}; delete node.width; }
      if (node.z > MOST_THREADS) node.z = 1;
      for (const key of [...ORDINARY, 'features']) delete node[key];
    } else if (node.worm) {
      delete node.worm;
      delete node.width;
      if (node.z <= MOST_THREADS) node.z = 20;
    }
    if (node.link !== 'worm') continue;
    node.angle = squareAngle(node.angle);
    for (const key of ORDINARY) delete node[key];
  }
}

/**
 * The belts on a wheel, its own first. Two belts cannot run on the same teeth, so a
 * wheel has a row of teeth for each, side by side and made as one part.
 */
const beltsOn = (model, id) => {
  const on = model.nodes.filter((n) => n.link === 'belt' && (n.id === id || n.parent === id));
  return [...on.filter((n) => n.id === id), ...on.filter((n) => n.id !== id)];
};
/** How many rows of teeth it has. `widthOf` is the width of one. */
export const rowsOf = (model, node) => Math.max(1, beltsOn(model, node.id).length);
/** Which row of a wheel something runs on. Whatever is not a belt is on the first. */
export const rowOf = (model, node, wheelId) => Math.max(0, beltsOn(model, wheelId).findIndex((n) => n.id === node.id));

export const materialIdOf = (model, node) => node.material ?? model.defaults.material ?? 'steel';

/** The first gear on a shaft, going by what was hung on what. */
function homeOf(model, nodeId) {
  let node = nodeById(model, nodeId);
  while (node?.parent && node.link === 'shaft') node = nodeById(model, node.parent);
  return node ?? null;
}

/**
 * What a shaft is named after: the first gear hung on it, or the part of a planetary set
 * it carries, such as `p1.carrier`. A set has a shaft for each part, so asked about the
 * whole of it the answer is the part that hangs on the rest of the train.
 */
export function shaftIdOf(model, id) {
  const [nodeId, asked] = String(id ?? '').split('.');
  let node = nodeById(model, nodeId);
  if (!node) return null;
  let body = asked && node.kind === 'planetary' ? `${nodeId}.${asked}` : bodyOf(model, node);
  while (node.parent && (node.link === 'shaft' || node.kind === 'planetary') && body === bodyOf(model, node)) {
    const parent = nodeById(model, node.parent);
    if (!parent) break;
    body = parentBodyOf(model, node);
    node = parent;
  }
  return node.kind === 'planetary' ? body : (hostOf(model, node) ?? node).id;
}

/* ----------------------------------------- one shaft, more than one speed -- */

/*
 * Two ways for gears on one shaft not to turn alike. One can be `loose`: it runs on a
 * bush, and the shaft only holds it up. And a gear can come back to a shaft the train
 * has been on before, like the hour hand of a clock. A train is a tree, so such a gear
 * hangs off the one it meshes with, and `over` names the shaft it sits on.
 */

/** How far apart two gears are that mesh, or a gear and the ring round it. */
export function meshApart(model, a, b, z = b.z) {
  const [first, second] = [a, b].map((n) => (isShaped(n) ? gearSpec(model, n).shape : null));
  if (fits(first, second)) return shaftsApart(first, second);
  if (b.link === 'worm') { const worm = wormFor(model, b); return (worm.d + worm.m * z) / 2; }
  return centreDistance({ m: gearSpec(model, a).m, z1: a.z, z2: z, internal: b.link === 'internal' });
}

const meshDistance = (model, node, z = node.z) => {
  const parent = nodeById(model, node.parent);
  if (z === node.z) return meshApart(model, parent, node);
  return centreDistance({ m: gearSpec(model, parent).m, z1: parent.z, z2: z, internal: node.link === 'internal' });
};

/** The mesh that joins one shaft straight to another, if there is one. */
const meshBetween = (model, a, b) => model.nodes.find((n) => {
  if (n.link !== 'mesh' || !n.parent) return false;
  const ends = [homeOf(model, n.id), homeOf(model, n.parent)];
  return ends.includes(a) && ends.includes(b);
}) ?? null;

/** The shaft this gear asks to sit on, and how far that is from the gear it meshes with. */
function askedHost(model, node) {
  if (!node?.over || node.kind !== 'gear' || !['mesh', 'internal'].includes(node.link)) return null;
  const host = homeOf(model, node.over);
  // One step only: a shaft that is itself somewhere else's guest has none.
  if (!host || host === node || host.kind !== 'gear' || host.over) return null;
  const beside = homeOf(model, node.parent);
  const between = host !== beside && sideOf(model, host.id) === sideOf(model, beside.id) && meshBetween(model, host, beside);
  return between && between !== node ? { host, far: meshDistance(model, between) } : null;
}

/** The first gear of the shaft this one comes back to, if its teeth do reach that far. */
export function hostOf(model, node) {
  const asked = askedHost(model, node);
  return asked && Math.abs(asked.far - meshDistance(model, node)) < 0.005 ? asked.host : null;
}

/** The teeth a gear needs to sit on the shaft `far` away, or null if no whole number does it. */
function teethToReach(model, node, far) {
  const parent = nodeById(model, node.parent);
  const z = Math.round((2 * far) / gearSpec(model, parent).m + (node.link === 'internal' ? parent.z : -parent.z));
  return z >= 6 && z <= TEETH[1] && Math.abs(meshDistance(model, node, z) - far) < 0.005 ? z : null;
}

/** The shafts a gear could sit on besides one of its own, and the teeth it needs for each. */
export function shaftsInReach(model, id) {
  const node = nodeById(model, id);
  if (node?.kind !== 'gear' || !['mesh', 'internal'].includes(node.link) || model.nodes.some((n) => n.over && homeOf(model, n.over) === node)) return [];
  const homes = [...new Set(model.nodes.map((n) => homeOf(model, n.id)))];
  return homes.map((host) => {
    const asked = askedHost(model, { ...node, over: host.id });
    const z = asked && host !== node ? teethToReach(model, node, asked.far) : null;
    return z && { id: host.id, z };
  }).filter(Boolean);
}

/** Put a gear on a shaft it can reach, with the teeth for it, turning freely. Or, with no `hostId`, back on its own. */
export function shareShaft(model, id, hostId) {
  const next = copy(model);
  const node = nodeById(next, id);
  const there = shaftsInReach(model, id).find((s) => s.id === hostId);
  // A ring is made in one with what is inside it, so that turns with it.
  if (there) Object.assign(node, { over: there.id, z: there.z, ...(node.link === 'internal' ? {} : { loose: true }) });
  else { delete node.over; delete node.loose; }
  return next;
}

/**
 * Could this gear turn freely on its shaft? Not the one that is driven, because that is
 * where the motor holds the shaft, nor a sprocket: those turn as one, or a chain could not
 * change between them.
 * ponytail: not on the shafts of a planetary set, where nothing but the set holds them in the middle.
 */
export const canTurnFree = (model, node) => node?.kind === 'gear' && !node.chain && !['tension', 'internal'].includes(node.link)
  && !Object.hasOwn(model.drives ?? {}, node.id) && homeOf(model, node.id).link !== 'shaft'
  && !model.nodes.some((n) => n.parent === node.id && n.link === 'internal');
export const isLoose = (model, node) => node?.loose === true && canTurnFree(model, node);

/**
 * Which gears turn as one: held by the same shaft, or pinned to each other. For every
 * gear, the first of the ones it turns with.
 * ponytail: pins count wherever the two are on the shaft; js/gearbox.js says so if they do not meet.
 */
export function turnsWith(model) {
  const first = Object.fromEntries(model.nodes.map((n) => [n.id, n.id]));
  const place = Object.fromEntries(model.nodes.map((n, i) => [n.id, i]));
  const join = (a, b) => {
    const [to, from] = [first[a], first[b]].sort((x, y) => place[x] - place[y]);
    for (const id of Object.keys(first)) if (first[id] === from) first[id] = to;
  };
  // Past a planetary set the shaft is another one, whatever it is called.
  const along = (node) => { let at = node; while (at.link === 'shaft' && nodeById(model, at.parent)?.kind === 'gear') at = nodeById(model, at.parent); return (hostOf(model, at) ?? at).id; };
  const gears = model.nodes.filter((n) => n.kind === 'gear');
  const on = Object.fromEntries(gears.map((n) => [n.id, along(n)]));
  const held = {};
  for (const n of gears) {
    if (isLoose(model, n)) continue;
    if (held[on[n.id]]) join(held[on[n.id]], n.id); else held[on[n.id]] = n.id;
  }
  for (const n of gears) for (const f of n.features ?? []) if (f.kind === 'dowel' && on[f.into] === on[n.id]) join(n.id, f.into);
  return first;
}

/* --------------------------------------------------------------- chains -- */

/** Links that are teeth of the ordinary kind, which a sprocket has not got. */
const TOOTHED = ['mesh', 'internal', 'bevel', 'worm', 'belt'];

/** Could this be a sprocket? Not while anything meshes with it. */
export const canSprocket = (model, node) => node?.kind === 'gear' && !TOOTHED.includes(node.link)
  && !model.nodes.some((n) => n.parent === node.id && TOOTHED.includes(n.link)) && !racksOn(model, node.id).length;

/** Every sprocket on the same shaft as this one, itself included. */
export const sprocketsBeside = (model, id) => model.nodes.filter((n) => n.chain && shaftIdOf(model, n.id) === shaftIdOf(model, id));

/* --------------------------------------------------------------- belts -- */

const MESHING = ['mesh', 'internal', 'bevel', 'worm'];
const BELTED = ['belt', 'tension'];
const meshed = (model, id) => model.nodes.some((n) => n.parent === id && MESHING.includes(n.link));

/** Could this be a pulley? Not while a gear or a chain runs on it. */
export const canPulley = (model, node) => node?.kind === 'gear' && !node.chain && !MESHING.includes(node.link) && !meshed(model, node.id) && !racksOn(model, node.id).length;

/** The wheel that stops this belt from being one you can buy, if there is one. */
export const beltStopper = (model, id) => [...meshGroup(model, id, BELTED)].map((n) => nodeById(model, n)).find((n) => !canPulley(model, n)) ?? null;

/**
 * Change the belt for every pulley it runs on: its kind (`belt`, or null for teeth
 * like the gears have) or its width (`beltW`). A belt that also has to mesh with a
 * gear cannot be a bought one, and then nothing changes.
 */
export function setBelt(model, id, values) {
  if (values.belt && beltStopper(model, id)) return model;
  const next = copy(model);
  for (const n of meshGroup(next, id, BELTED)) {
    const node = nodeById(next, n);
    Object.assign(node, values);
    if ('belt' in values) delete node.beltW;
    if (!node.belt) { delete node.belt; delete node.flange; }
  }
  return settleChains(next);
}

const parentFirst = (model) => {
  const depth = (node) => { let n = 0; for (let at = node; at?.parent; at = nodeById(model, at.parent)) n += 1; return n; };
  return [...model.nodes].sort((a, b) => depth(a) - depth(b));
};

/** Gears do not run on a pulley. One with gears of its own goes beside it instead. Changes `model`. */
function settlePulleys(model) {
  for (const node of parentFirst(model)) {
    if (nodeById(model, node.parent)?.belt && [...MESHING, 'belt'].includes(node.link)) node.link = meshed(model, node.id) ? 'shaft' : 'belt';
  }
}

/** Pulleys on one belt have the same teeth. Changes `model`. */
function settleBelts(model) {
  const list = parentFirst(model);
  const done = new Set();
  for (const first of list) {
    if (done.has(first.id)) continue;
    const group = [...meshGroup(model, first.id, BELTED)];
    group.forEach((id) => done.add(id));
    const nodes = list.filter((n) => group.includes(n.id));
    const from = nodes.every((n) => canPulley(model, n)) && nodes.find((n) => n.belt);
    for (const node of nodes) {
      if (from) node.belt = from.belt; else { delete node.belt; delete node.flange; }
      if (from?.beltW) node.beltW = from.beltW; else delete node.beltW;
    }
  }
}

/* ---------------------------------------------------- chains, continued -- */

/**
 * The two sprockets a chain is on just now.
 *
 * A chain joins two shafts. Which sprocket it runs on at each end can be
 * changed without moving either shaft: that is all a derailleur does. Until
 * somebody shifts it, it is on the two it was hung between.
 */
export function chainEnds(model, node) {
  const parent = nodeById(model, node.parent);
  const pick = (id, home) => (id && nodeById(model, id)?.chain && shaftIdOf(model, id) === shaftIdOf(model, home.id) ? nodeById(model, id) : home);
  return node.link === 'chain' ? [pick(node.on?.[0], parent), pick(node.on?.[1], node)] : [parent, node];
}

/** Move a chain onto other sprockets of the same two shafts. */
export function shiftChain(model, id, front, rear) {
  const next = copy(model);
  const node = nodeById(next, id);
  if (node?.link !== 'chain') return model;
  node.on = [front, rear];
  return settleChains(next);
}

/** Change the chain size, for every sprocket the same chain could ever run on. */
export function setChain(model, id, chain) {
  if (!CHAINS[chain]) return model;
  const next = copy(model);
  const group = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const node of next.nodes) {
      if (!node.chain || group.has(node.id)) continue;
      const near = [...group].some((other) => shaftIdOf(next, other) === shaftIdOf(next, node.id)
        || (node.link === 'chain' && node.parent === other) || (nodeById(next, other).link === 'chain' && nodeById(next, other).parent === node.id));
      if (near) { group.add(node.id); grew = true; }
    }
  }
  for (const node of next.nodes) if (group.has(node.id)) node.chain = chain;
  return settleChains(next);
}

/**
 * Keep sprockets and gears apart. Changes `model`.
 *
 * A chain needs a sprocket at each end and teeth cannot run on one, so after any
 * edit, and on anything loaded, this puts right whatever does not go together.
 */
export function settleChains(model) {
  for (const node of model.nodes) {
    if (node.kind !== 'gear') continue;
    const parent = nodeById(model, node.parent);
    // A set has shafts to hang something on, and no pulley or teeth on the outside.
    if (parent?.kind === 'planetary') node.link = 'shaft';
    if (TOOTHED.includes(node.link) && parent?.chain) node.link = 'chain';
    if (node.link === 'chain') {
      if (parent && !parent.chain && !canSprocket(model, parent)) node.link = 'belt';
      else {
        const chain = parent.chain || node.chain || DEFAULT_CHAIN;
        node.chain = chain;
        parent.chain = chain;
      }
    }
    if (TOOTHED.includes(node.link)) delete node.chain;
    if (node.link !== 'chain') delete node.on;
  }
  // Before the tensioners, because this is what decides which belts there are.
  settlePulleys(model);
  // Nor can a gear come back to a shaft that has gone, or that is no longer next to its own.
  for (const node of model.nodes) if (node.over && !askedHost(model, node)) delete node.over;
  // A tensioner is nothing without a belt or chain to lean on, and runs on whichever it is.
  model.nodes = model.nodes.filter((n) => n.link !== 'tension' || ['belt', 'chain'].includes(nodeById(model, n.parent)?.link));
  for (const node of model.nodes) {
    if (node.parent && !nodeById(model, node.parent)) Object.assign(node, { parent: null, link: null });
    if (node.link !== 'tension') continue;
    const { chain } = nodeById(model, node.parent);
    if (chain) node.chain = chain; else delete node.chain;
  }
  // Only once every sprocket is known: is each chain still on two that exist?
  for (const node of model.nodes) {
    if (!node.on) continue;
    const [front, rear] = chainEnds(model, node);
    if (front.id === node.parent && rear.id === node.id) delete node.on;
    else node.on = [front.id, rear.id];
  }
  settleBelts(model);
  settleCorners(model);
  settleWorms(model);
  return model;
}

/**
 * Which way the teeth slant: +1 right-hand, −1 left-hand.
 *
 * Not a setting, because it is not a choice. Two gears meshing side by side
 * must slant opposite ways; inside a ring they slant the same way. Two gears on
 * one shaft are given the *same* hand, which is what a designer does: one is
 * driven and the other drives, so their sideways pushes oppose. Only the thread
 * of a worm is a choice, because it decides which way the wheel goes.
 */
export function handOf(model, node) {
  let hand = 1;
  for (let n = node; n; n = nodeById(model, n.parent)) {
    if (isWorm(model, n)) return n.worm?.left ? -hand : hand;
    if (n.parent && n.link === 'mesh') hand = -hand;
  }
  return hand;
}

/** Every gear that has to share a tooth size with this one, itself included. */
export function meshGroup(model, id, links = ['mesh', 'internal', 'bevel', 'worm', 'belt', 'tension']) {
  const group = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const node of model.nodes) {
      // A gear with missing teeth can push two gears, and the second one is in `also`.
      for (const other of [links.includes(node.link) && node.parent, links.includes('mesh') && node.also]) {
        if (!other || group.has(node.id) === group.has(other)) continue;
        group.add(node.id).add(other);
        grew = true;
      }
    }
  }
  return group;
}

/** Everything whose teeth follow these: what they mesh with, and every gear that is the same as one of those (js/copies.js). */
function toothGroup(model, id) {
  const group = new Set();
  const add = (start) => {
    for (const n of [...meshGroup(model, start)].filter((x) => !group.has(x))) {
      group.add(n);
      const { same } = nodeById(model, n);
      if (same) for (const other of model.nodes) if (other.same === same && !group.has(other.id)) add(other.id);
    }
  };
  add(id);
  return group;
}

/** The parts of a tooth that everything meshing with it must share. */
export const SHARED = ['m', 'alphaDeg', 'helix', 'betaDeg', 'groove', 'grooveW'];

/** Change a shared tooth value on a gear and everything that has to have the same teeth. */
export function setGroup(model, id, patch) {
  const next = copy(model);
  for (const nodeId of toothGroup(next, id)) {
    const node = next.nodes.find((n) => n.id === nodeId);
    if (node.kind !== 'planetary') Object.assign(node, patch);
  }
  return next;
}

const parentCut = (model, id) => {
  const { helix, betaDeg, groove, grooveW } = nodeById(model, id) || {};
  return helix ? { helix, ...(betaDeg ? { betaDeg } : {}), ...(groove ? { groove } : {}), ...(grooveW ? { grooveW } : {}) } : {};
};

/* ------------------------------------------------- gears that are not round -- */

/** Everything that has to be the same kind of shape as this gear, because their teeth run into each other. */
const shapeGroup = (model, id) => [...meshGroup(model, id, ['mesh'])].map((n) => nodeById(model, n)).filter((n) => n?.kind === 'gear');

function roundFor(model, n) {
  const on = model.nodes.filter((o) => o.parent === n.id).map((o) => o.link);
  if (isWheel(n) || [n.link, ...on].some((link) => ['tension', 'belt', 'chain'].includes(link))) return 'A chain or a belt needs a round wheel.';
  if ([n.link, ...on].includes('internal')) return 'A gear in a ring has to be round.';
  if ([n.link, ...on].some((link) => ['bevel', 'worm'].includes(link))) return 'A gear that turns a corner has to be round.';
  if ((model.racks ?? []).some((r) => r.parent === n.id)) return 'A gear that moves a rack has to be round.';
  if (n.also || model.nodes.some((o) => o.also === n.id)) return 'It takes turns with a gear that has missing teeth, so it has to be round.';
  return null;
}
/** Why this gear has to be round, or null if it may be something else. The ones it meshes with count too. */
export const mustBeRound = (model, id) => shapeGroup(model, id).reduce((why, n) => why ?? roundFor(model, n), null);

const bumpsFor = (z, per) => Math.max(1, Math.min(MOST_BUMPS, Math.floor(TEETH[1] / per), Math.round(z / per)));
/** The fewest teeth on a bump, so that even an oval still has some. */
const LEAST_PER = 3;

/** Make a gear, and all that meshes with it, another shape. `n` is the number of bumps, or 0 for round. */
export function setShape(model, id, { n, flat }) {
  const next = copy(model);
  const group = shapeGroup(next, id);
  const node = nodeById(next, id);
  if (n === 0) { for (const g of group) delete g.shape; return next; }
  const bumps = n ?? node.shape?.n ?? 2;
  const per = Math.max(LEAST_PER, Math.min(Math.floor(TEETH[1] / bumps), node.shape?.n === bumps ? node.shape.per : Math.round(node.z / bumps)));
  const by = flat ?? node.shape?.flat ?? 0.8;
  // Those that were alike stay alike, and the rest get as many bumps as suit the teeth they have.
  for (const g of group) { const k = g === node || g.z === node.z ? bumps : bumpsFor(g.z, per); Object.assign(g, { z: k * per, shape: { n: k, per, flat: by, by: 0 } }); }
  return settleShapes(next);
}

/**
 * Gears that are not round only fit each other when all have as many teeth on a bump and are just as far from
 * round. So after every edit the rest follows: another number of teeth is another number of bumps, except on the
 * gear the others hang on, which keeps its bumps and gets more teeth on each.
 */
export function settleShapes(model) {
  if (!model.nodes.some((n) => n.shape)) return model;
  const next = copy(model);
  const seen = new Set();
  for (const { id } of next.nodes) {
    if (seen.has(id)) continue;
    const group = shapeGroup(next, id);
    for (const g of group) seen.add(g.id);
    for (const g of group) if (g.shape && !isShaped(g)) delete g.shape;
    const lead = group.find((g) => g.shape);
    if (!lead) continue;
    const [first] = next.nodes.filter((n) => group.includes(n));
    let { per } = lead.shape;
    if (first.shape && first.z !== first.shape.n * first.shape.per) {
      // One tooth more or fewer is a whole step: there is nothing in between.
      const want = Math.round(first.z / first.shape.n);
      per = Math.max(LEAST_PER, Math.min(Math.floor(TEETH[1] / first.shape.n), want === per ? per + Math.sign(first.z - first.shape.n * per) : want));
    }
    const members = group.filter((g) => !isWheel(g) && !['internal', 'tension'].includes(g.link));
    for (const g of members) {
      const n = g === first && g.shape ? g.shape.n : g.shape && g.z === g.shape.n * g.shape.per && g.shape.n * per <= TEETH[1] ? g.shape.n : bumpsFor(g.z, per);
      g.shape = { n, per, flat: lead.shape.flat, by: 0 };
      g.z = n * per;
      for (const key of ['x', 'helix', 'betaDeg', 'groove', 'grooveW', 'left', 'gone', 'from', 'skip']) delete g[key];
    }
    // As far from round as the one with the most bumps can be, and then as much of that as was asked for.
    const by = Math.min(...members.map((g) => mostHeight(g.shape.n, per))) * lead.shape.flat;
    for (const g of members) g.shape.by = by;
  }
  return JSON.stringify(next) === JSON.stringify(model) ? model : next;
}

/** By how many teeth a gear that is not round can change, and whether the others in its group follow from it. */
export function shapeStep(model, id) {
  const { shape } = nodeById(model, id);
  const group = shapeGroup(model, id);
  const first = model.nodes.find((n) => group.includes(n))?.id === id;
  return { first, step: first ? shape.n : shape.per };
}

/** What is wrong with a gear that is not round, or with what it is next to. */
export function shapeProblems(model, node) {
  const name = node.name || node.id;
  const parent = node.parent && nodeById(model, node.parent);
  const problems = [];
  if (node.shape || parent?.shape) {
    const why = isShaped(node) ? roundFor(model, node) : null;
    if (why) problems.push({ level: 'error', nodeId: node.id, text: `${name} is not round. ${why}`, hits: [node.id] });
    else if (parent && node.link === 'mesh' && !fits(isShaped(node) ? node.shape : null, isShaped(parent) ? parent.shape : null)) {
      problems.push({ level: 'error', nodeId: node.id, text: `${name} does not fit ${parent.name || parent.id}: gears that are not round need as many teeth on every bump, and have to be just as far from round.`, hits: [node.id, parent.id] });
    }
  }
  if (!isShaped(node)) return problems;
  const { shape, m, zMin } = geometryOf(model, node);
  const like = Math.round((2 * shape.sharpest) / m);
  if (like < zMin * 0.82) problems.push({ level: 'warn', nodeId: node.id, text: `${name} is so sharp at its corners that the teeth there are cut away at the bottom, as on a gear with only ${like} teeth. Give it more teeth, or make it rounder.` });
  if (shape.lean > 0.55) problems.push({ level: 'warn', nodeId: node.id, text: `${name} is so far from round that at some moments its teeth push more sideways than round. It turns heavily then, and with dry or rough teeth it can jam. Make it rounder.` });
  return problems;
}

/** After a gear is hung on another by its teeth, give it that gear's teeth. */
function matchParent(model, id) {
  const node = nodeById(model, id);
  const parent = node?.parent && nodeById(model, node.parent);
  if (!parent || node.link === 'shaft' || node.link === 'chain' || isWheel(parent) || parent.kind === 'planetary') return model;
  return setGroup(model, id, Object.fromEntries(SHARED.map((key) => [key, parent[key]])));
}

/** The planetary tooth counts, with the ring worked out from sun and planet. */
export function planetarySpec(model, node) {
  const m = node.m ?? model.defaults.m;
  const zSun = node.zSun ?? 24;
  const zPlanet = node.zPlanet ?? 18;
  return {
    m,
    alphaDeg: node.alphaDeg ?? model.defaults.alphaDeg,
    zSun,
    zPlanet,
    // Never what the node says: a file could name a ring that the planets do not fit in.
    zRing: ringTeeth(zSun, zPlanet),
    planets: node.planets ?? 3,
    play: model.defaults.backlash || 0,
    carrierR: carrierRadius(m, zSun, zPlanet),
  };
}

/* --------------------------------------------------------------- bodies -- */

/**
 * Every independently-rotating thing in the train.
 *
 * A plain gear is one body. A planetary set is four — sun, ring, carrier and
 * the planets' own spin — which is why it needs its own node type rather than
 * being faked with three gears.
 */
export function bodies(model) {
  const out = [];
  for (const node of model.nodes) {
    if (node.kind === 'planetary') {
      const spec = planetarySpec(model, node);
      for (const member of ['sun', 'ring', 'carrier', 'planet']) {
        out.push({
          id: `${node.id}.${member}`,
          nodeId: node.id,
          member,
          kind: 'planetary',
          label: `${node.name || node.id} ${member === 'planet' ? 'planet spin' : MEMBER_LABEL[member].toLowerCase()}`,
          z: member === 'sun' ? spec.zSun : member === 'ring' ? spec.zRing : member === 'planet' ? spec.zPlanet : null,
          m: spec.m,
          driveable: member !== 'planet',
        });
      }
    } else {
      out.push({
        id: node.id,
        nodeId: node.id,
        member: null,
        kind: 'gear',
        label: node.name || node.id,
        z: node.z,
        m: gearSpec(model, node).m,
        driveable: node.link !== 'tension',
        idle: node.link === 'tension',
      });
    }
  }
  return out;
}

export const bodyLabel = (model, id) => bodies(model).find((b) => b.id === id)?.label || id;

/** The body a node presents when it is the child in a link. */
export function bodyOf(model, node) {
  if (node.kind !== 'planetary') return node.id;
  return `${node.id}.${node.attach && node.attach !== 'none' ? node.attach : 'carrier'}`;
}

/**
 * The body of a node's parent that it actually attaches to. A planetary set
 * has three shafts on one axis, so a gear hung off it has to say which.
 */
export function parentBodyOf(model, node) {
  const parent = nodeById(model, node.parent);
  if (!parent) return null;
  if (parent.kind !== 'planetary') return parent.id;
  const member = ['sun', 'ring', 'carrier'].includes(node.parentMember) ? node.parentMember : 'carrier';
  return `${parent.id}.${member}`;
}

/* --------------------------------------------------------------- system -- */

/**
 * Turn the train into simultaneous equations.
 *
 * Each row is one physical statement, kept alongside the plain-language reason
 * it exists so the "How this works" panel can show the actual equations rather
 * than a paraphrase of them.
 */
export function buildSystem(model) {
  const list = bodies(model);
  const ids = list.map((b) => b.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const A = [];
  const b = [];
  const rows = [];

  const row = () => new Array(ids.length).fill(0);
  const together = turnsWith(model);
  const add = (coefficients, rhs, meta) => {
    A.push(coefficients);
    b.push(rhs);
    rows.push(meta);
  };

  for (const node of model.nodes) {
    if (node.kind === 'planetary') {
      const { zSun, zRing, zPlanet } = planetarySpec(model, node);
      const sun = index.get(`${node.id}.sun`);
      const ring = index.get(`${node.id}.ring`);
      const carrier = index.get(`${node.id}.carrier`);
      const planet = index.get(`${node.id}.planet`);

      // z_s·n_s + z_r·n_r = (z_s + z_r)·n_c
      const willisRow = row();
      willisRow[sun] = zSun;
      willisRow[ring] = zRing;
      willisRow[carrier] = -(zSun + zRing);
      add(willisRow, 0, {
        kind: 'planetary',
        nodeId: node.id,
        text: `${zSun}·n_sun + ${zRing}·n_ring = ${zSun + zRing}·n_carrier`,
        why: 'Willis: seen from the carrier, the set is a plain sun-to-ring train.',
      });

      // n_p = n_c + (n_s − n_c)·(−z_s/z_p)
      const planetRow = row();
      planetRow[planet] = 1;
      planetRow[sun] = zSun / zPlanet;
      planetRow[carrier] = -(1 + zSun / zPlanet);
      add(planetRow, 0, {
        kind: 'planetary',
        nodeId: node.id,
        text: `n_planet = n_carrier + (n_sun − n_carrier)·(−${zSun}/${zPlanet})`,
        why: 'The planet is an idler on the sun — but only relative to the carrier it rides on.',
      });
    }

    if (!node.parent || !node.link) continue;
    const parent = nodeById(model, node.parent);
    if (!parent) continue;

    // The ring that brings a gear back is not at work on the way there. The speeds are those of the way there.
    if (bringsBack(model, node, together)) continue;

    const childBody = bodyOf(model, node);
    const parentBody = parentBodyOf(model, node);
    const i = index.get(parentBody);
    const j = index.get(childBody);
    if (i === undefined || j === undefined) continue;

    const link = LINKS[node.link] ? node.link : 'shaft';
    const [front, rear] = chainEnds(model, node);
    const zParent = link === 'chain' ? front.z : teethOfBody(model, parent, parentBody);
    const zChild = link === 'chain' ? rear.z : teethOfBody(model, node, childBody);

    const coefficients = row();
    if (link === 'tension') {
      const [on] = chainEnds(model, parent);
      coefficients[index.get(on.id)] = on.z;
      coefficients[j] = node.inside ? -node.z : node.z;
      add(coefficients, 0, {
        kind: link, nodeId: node.id,
        text: `${on.z}·n_${on.id} ${node.inside ? '−' : '+'} ${node.z}·n_${node.id} = 0`,
        why: LINKS.tension.summary,
      });
    } else if (link === 'shaft' || node.kind === 'planetary') {
      // One of them turns freely, so the shaft says nothing about its speed.
      if (node.kind === 'gear' && parent.kind === 'gear' && together[node.id] !== together[parent.id]) continue;
      coefficients[i] = 1;
      coefficients[j] = -1;
      add(coefficients, 0, {
        kind: 'shaft', nodeId: node.id,
        text: `n_${label(model, childBody)} = n_${label(model, parentBody)}`,
        why: 'Same shaft: nothing is geared, so the speeds are identical.',
      });
    } else {
      // External meshes reverse, and so do cones seen from where they meet. With a worm it depends on which way its thread goes round.
      const sign = link === 'worm' ? handOf(model, parent) : ['mesh', 'bevel'].includes(link) ? 1 : -1;
      coefficients[i] = zParent;
      coefficients[j] = sign * zChild;
      add(coefficients, 0, {
        kind: link, nodeId: node.id,
        text: `${zParent}·n_${label(model, parentBody)} ${sign > 0 ? '+' : '−'} ${zChild}·n_${label(model, childBody)} = 0`,
        why: LINKS[link].summary,
      });
    }
  }

  // What the train itself does not say: gears that turn as one with something in between.
  for (const node of model.nodes) {
    const mate = together[node.id];
    if (mate === node.id || (node.link === 'shaft' && together[node.parent] === mate)) continue;
    const coefficients = row();
    coefficients[index.get(mate)] = 1;
    coefficients[index.get(node.id)] = -1;
    add(coefficients, 0, {
      kind: 'shaft', nodeId: node.id,
      text: `n_${label(model, node.id)} = n_${label(model, mate)}`,
      why: 'Held by the same shaft, or pinned to each other, so the speeds are identical.',
    });
  }

  for (const [id, rpm] of Object.entries(model.drives || {})) {
    const i = index.get(id);
    if (i === undefined) continue;
    const coefficients = row();
    coefficients[i] = 1;
    add(coefficients, Number(rpm) || 0, {
      kind: 'drive', bodyId: id,
      text: `n_${label(model, id)} = ${Number(rpm) || 0} rpm`,
      why: 'Driven at a stated speed.',
    });
  }

  for (const id of model.grounds || []) {
    const i = index.get(id);
    if (i === undefined) continue;
    const coefficients = row();
    coefficients[i] = 1;
    add(coefficients, 0, {
      kind: 'ground', bodyId: id,
      text: `n_${label(model, id)} = 0`,
      why: 'Held to the casing.',
    });
  }

  return { ids, bodies: list, A, b, rows };
}

/** A ring on one shaft with the gear inside it, both with teeth missing, so that they take turns on the gear between them. */
export const bringsBack = (model, node, together = turnsWith(model)) => {
  if (node.link !== 'internal' || !missesTeeth(node) || !node.over) return false;
  const host = hostOf(model, node);
  const mate = host && nodeById(model, node.over);
  return !!mate && missesTeeth(mate) && mate.link === 'mesh' && mate.parent === node.parent && together[mate.id] === together[node.id];
};

function label(model, bodyId) {
  const short = bodyId.includes('.') ? bodyId.split('.')[1] : bodyId;
  const node = nodeById(model, bodyId.split('.')[0]);
  if (!node) return short;
  return bodyId.includes('.') ? `${node.id}.${short}` : node.id;
}

function teethOfBody(model, node, bodyId) {
  if (node.kind === 'planetary') {
    const spec = planetarySpec(model, node);
    if (bodyId.endsWith('.sun')) return spec.zSun;
    if (bodyId.endsWith('.ring')) return spec.zRing;
    if (bodyId.endsWith('.planet')) return spec.zPlanet;
    return spec.zSun + spec.zRing;      // the carrier has no teeth of its own
  }
  return node.z;
}

/** How many links away each gear is from the input, so we know who drives whom. */
export function stepsFromInput(model) {
  const startId = Object.keys(model.drives || {})[0]?.split('.')[0];
  const steps = {};
  const together = turnsWith(model);
  // The drive does not get past a gear that turns freely, but it does reach everything else on the shaft.
  const apart = (node) => node.link === 'shaft' && node.kind === 'gear' && nodeById(model, node.parent)?.kind === 'gear' && together[node.id] !== together[node.parent];
  let edge = startId && nodeById(model, startId) ? [startId] : [model.nodes[0]?.id];
  for (let n = 0; edge.length; n += 1) {
    for (const id of edge) steps[id] = n;
    const at = new Set(edge.map((id) => together[id]));
    edge = model.nodes.flatMap((node) => [
      edge.includes(node.parent) && !apart(node) ? node.id : null,
      edge.includes(node.id) && !apart(node) ? node.parent : null,
      at.has(together[node.id]) ? node.id : null,
    ]).filter((id) => id && !(id in steps));
  }
  return steps;
}

/* --------------------------------------------------------------- solver -- */

/**
 * Solve the whole train.
 *
 * `status` is the interesting part: `underdetermined` is not an error, it is
 * the honest answer for a differential, and `dof` says how many more speeds
 * have to be pinned down before there is a single answer.
 */
export function solveTrain(model) {
  const system = buildSystem(model);
  let solution = solveLinear(system.A, system.b);
  // A loose gear that nothing turns stands still, and so does whatever hangs on it.
  const standing = [];
  for (const node of solution.status === 'underdetermined' ? model.nodes.filter((n) => isLoose(model, n)) : []) {
    const row = system.ids.map((id) => (id === node.id ? 1 : 0));
    const next = solveLinear([...system.A, row], [...system.b, 0]);
    if (next.status === 'inconsistent' || next.rank === solution.rank) continue;
    system.A.push(row);
    system.b.push(0);
    system.rows.push({ kind: 'loose', nodeId: node.id, text: `n_${label(model, node.id)} = 0`, why: 'It turns freely on its shaft and nothing turns it, so it stands still.' });
    standing.push(node.id);
    solution = next;
  }
  const speeds = {};
  if (solution.x) system.ids.forEach((id, i) => { speeds[id] = clean(solution.x[i]); });

  const referenceId = referenceBody(model, system);
  const reference = speeds[referenceId];
  const torque = Number(model.inputTorque) || 0;
  const worms = solution.x ? wormsAt(model, speeds, referenceId) : {};

  const results = system.bodies.map((body) => {
    const rpm = solution.x ? speeds[body.id] : null;
    const ratio = rpm && reference ? reference / rpm : null;
    return {
      ...body,
      rpm,
      // Signed: n_reference / n_this. −3 means "three times slower, and backwards".
      ratio,
      reverses: rpm !== null && reference !== null && rpm !== 0 && Math.sign(rpm) !== Math.sign(reference),
      // Only true if this shaft is the only one taking power out — said so in the UI.
      torque: ratio === null ? null : body.idle ? 0 : clean(torque * ratio * shareAt(model, referenceId, body.id, worms)),
      // A loose wheel passes nothing on, but its shaft still has to stand up to the pull.
      ...(body.idle && ratio !== null ? { stands: clean(torque * ratio * shareAt(model, referenceId, body.id, worms)) } : {}),
    };
  });
  // What each worm turns into heat, in W: what goes in there, less what comes out.
  for (const [id, worm] of Object.entries(worms)) {
    const { parent } = nodeById(model, id);
    const [out, into] = [id, parent].map((b) => { const body = results.find((r) => r.id === b); return Math.abs((body.torque ?? 0) * (body.rpm ?? 0) * Math.PI) / 30; });
    worm.lost = Math.abs(into - out);
  }

  return {
    status: solution.status,
    dof: solution.dof,
    rank: solution.rank,
    referenceId,
    referenceRpm: reference ?? null,
    speeds,
    worms,
    bodies: results,
    rows: system.rows,
    system,
    problems: [...trainProblems(model, solution, standing), ...stuckWorms(model, referenceId, results, worms)],
  };
}

/* ---- what a worm keeps for itself ---- */

/** Every worm and wheel at these speeds, by the id of the wheel: how much they rub, what gets through, and if it is the wheel that turns the worm. */
function wormsAt(model, speeds, from) {
  return Object.fromEntries(model.nodes.filter((n) => n.link === 'worm').map((wheel) => {
    const worm = nodeById(model, wheel.parent);
    const spec = gearSpec(model, worm);
    const slide = (Math.PI * spec.worm.d * Math.abs(speeds[worm.id] ?? 0)) / 60000 / Math.cos(spec.worm.gamma);
    const friction = wormFriction([worm, wheel].map((n) => materialIdOf(model, n)), slide, { dry: model.service?.oil === 'dry', own: model.factors?.friction || null });
    return [wheel.id, { ...wormWork(spec.worm, spec.alphaN, friction), slide, backwards: wormsAbove(model, from).includes(wheel.id) }];
  }));
}

const wormsAbove = (model, id) => { const out = []; for (let n = nodeById(model, String(id).split('.')[0]); n; n = nodeById(model, n.parent)) if (n.link === 'worm') out.push(n.id); return out; };

/** The worms between two parts of the train: those on the way `up` to the first gear, turned by their wheels, and those on the way `down`. */
function wormsBetween(model, from, to) {
  const [a, b] = [from, to].map((id) => wormsAbove(model, id));
  return { up: a.filter((id) => !b.includes(id)), down: b.filter((id) => !a.includes(id)) };
}
/**
 * What the thread and the teeth push on each other, in N, or null while nothing is known. The rubbing goes against
 * whichever of the two is turned by the other, and so it is part of it.
 */
export function wormPush(model, wheel, result) {
  const torque = result?.bodies.find((b) => b.id === wheel.id)?.torque;
  const worm = result?.worms?.[wheel.id];
  if (!worm || !Number.isFinite(torque)) return null;
  const { onWorm, alphaN, z } = gearSpec(model, wheel);
  return wormForces(onWorm, z, alphaN, worm.mu, torque, worm.backwards);
}
/** How much of the work that goes in at one part of the train is left at another. */
function shareAt(model, from, to, worms) {
  const { up, down } = wormsBetween(model, from, to);
  return [...up.map((id) => worms[id].back), ...down.map((id) => worms[id].eta)].reduce((all, share) => all * share, 1);
}

/** A wheel that is made to turn its worm, and cannot. */
function stuckWorms(model, from, results, worms) {
  const ids = new Set(results.flatMap((body) => wormsBetween(model, from, body.id).up));
  const name = (id) => nodeById(model, id).name || id;
  const stuck = (id) => worms[id].back === 0 || worms[id].holds === 'yes';
  return [...ids].filter((id) => worms[id] && worms[id].holds !== 'no').map((id) => {
    const { parent } = nodeById(model, id);
    return stuck(id)
      ? { level: 'error', nodeId: id, hits: [id, parent], text: `${name(id)} cannot turn ${name(parent)}, so nothing moves. The thread of the worm is so flat that pushing on it only presses it harder. Drive the worm instead, or give it more threads.` }
      : { level: 'warn', nodeId: id, text: `${name(id)} turns ${name(parent)}, and that may stick when it has to start from standing still. A worm with more threads turns back more easily.` };
  });
}

/** Float noise from the elimination is not information. */
const clean = (value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(12)));

function referenceBody(model, system) {
  const driven = Object.entries(model.drives || {}).find(([, rpm]) => Number(rpm) !== 0);
  if (driven && system.ids.includes(driven[0])) return driven[0];
  return system.ids[0] ?? null;
}

/** The ratio between any two shafts, however far apart they are in the train. */
export function ratioBetween(result, fromId, toId) {
  const from = result.speeds?.[fromId];
  const to = result.speeds?.[toId];
  if (!Number.isFinite(from) || !Number.isFinite(to) || to === 0) return null;
  return from / to;
}

/* ------------------------------------------------------------- problems -- */

export function trainProblems(model, solution, standing = []) {
  const problems = [];
  const named = (id) => nodeById(model, id)?.name || id;

  const together = turnsWith(model);
  // ponytail: a sprocket for two chains is not drawn with two rows, as a pulley is. Say so until it is.
  const chained = model.nodes.filter((n) => n.link === 'chain').flatMap((n) => chainEnds(model, n).map((end) => end.id));
  for (const id of new Set(chained.filter((id, i) => chained.indexOf(id) !== i))) {
    problems.push({ level: 'warn', nodeId: id, text: `Two chains run on ${named(id)}, and they cannot share its teeth. Put another sprocket on the same shaft and hang one of the chains off that.` });
  }
  const jam = solution.status === 'inconsistent' && model.nodes.find((n) => hostOf(model, n) && together[n.id] !== n.id);
  for (const id of standing) {
    problems.push({ level: 'warn', nodeId: id, text: `${named(id)} turns freely on its shaft and nothing else turns it, so it stands still, and so does whatever it should drive. Let it mesh with a gear that turns, or fix it to the shaft.` });
  }
  for (const node of model.nodes) {
    const asked = askedHost(model, node);
    if (!asked || hostOf(model, node)) continue;
    const z = teethToReach(model, node, asked.far);
    problems.push({ level: 'warn', nodeId: node.id, text: `${named(node.id)} no longer reaches the shaft of ${named(asked.host.id)}, so it has one of its own. ${z ? `With ${z} teeth it would.` : 'No whole number of teeth fits.'}` });
  }
  if (jam) {
    problems.push({
      level: 'error', nodeId: jam.id, hits: [jam.id, together[jam.id]],
      text: `${named(jam.id)} and ${named(together[jam.id])} are both fixed to one shaft, and their teeth would turn it at two speeds, so nothing can move. ${jam.link === 'internal' ? 'Take teeth out of both, so that they take turns.' : 'Let one of them turn freely.'}`,
    });
  } else if (solution.status === 'inconsistent') {
    problems.push({
      level: 'error',
      text: 'These speeds cannot all be true at once. Something is driven and held at the same time, or two drives disagree through the gearing.',
    });
  }
  if (solution.status === 'underdetermined') {
    const n = solution.dof;
    problems.push({
      level: 'warn',
      text: `${n} degree${n === 1 ? '' : 's'} of freedom left. ${n === 1 ? 'One more shaft' : `${n} more shafts`} must be driven or held before there is a single answer — an epicyclic set with nothing held is a differential, not a gearbox.`,
    });
  }
  if (!Object.keys(model.drives || {}).length) {
    problems.push({ level: 'warn', text: 'Nothing is driving the train yet. Pick a gear and give it a speed.' });
  }

  for (const node of model.nodes) {
    if (node.kind === 'planetary') {
      const spec = planetarySpec(model, node);
      for (const problem of planetaryProblems({
        m: spec.m, zSun: spec.zSun, zRing: spec.zRing, zPlanet: spec.zPlanet, count: spec.planets,
      })) {
        const { parts, ...rest } = problem;
        problems.push({ ...rest, nodeId: node.id, hits: (parts ?? (problem.level === 'error' ? ['planet'] : [])).map((part) => `${node.id}.${part}`) });
      }
      continue;
    }
    if (!isWorm(model, node) && (!Number.isFinite(node.z) || node.z < 6)) {
      problems.push({
        level: 'error', nodeId: node.id,
        text: `${node.name || node.id} has ${node.z} teeth. Below about 6 there is no usable tooth left after undercut.`,
      });
    }
    problems.push(...shapeProblems(model, node));
    if (!node.parent || ['shaft', 'belt', 'chain', 'tension'].includes(node.link)) continue;

    const parent = nodeById(model, node.parent);
    if (!parent || parent.kind === 'planetary') continue;
    if (node.link === 'bevel') { problems.push(...coneProblems(model, node)); continue; }
    if (node.link === 'worm') {
      const { undercut, zMin } = geometryOf(model, node);
      if (undercut) problems.push({ level: 'warn', nodeId: node.id, text: `${node.name || node.id} has ${node.z} teeth, and with this worm fewer than ${Math.ceil(zMin)} are cut away at the bottom, which makes them weaker. Give it more teeth.` });
      continue;
    }
    for (const problem of meshProblems(geometryOf(model, parent), geometryOf(model, node), {
      internal: node.link === 'internal',
    })) {
      problems.push({ ...problem, nodeId: node.id, ...(problem.level === 'error' ? { hits: [node.id, parent.id] } : {}) });
    }
  }
  return problems;
}

function coneProblems(model, node) {
  const first = nodeById(model, node.parent);
  // Several gears can meet the same one, and that one only has to be mentioned once.
  const both = model.nodes.find((n) => n.link === 'bevel' && n.parent === first.id) === node && first.link !== 'bevel' ? [first, node] : [node];
  return both.flatMap((n) => {
    const { cone, undercut, zMin } = geometryOf(model, n);
    const name = n.name || n.id;
    return [
      undercut ? { level: 'warn', nodeId: n.id, text: `${name} has ${n.z} teeth, and on a cone like this fewer than ${Math.ceil(zMin)} are cut away at the bottom, which makes them weaker. Give it more teeth.` } : null,
      cone.face > cone.R * MOST_FACE + 1e-6 ? { level: 'warn', nodeId: n.id, text: `The teeth of ${name} are ${Number(cone.face.toFixed(1))} mm long. That is more than a third of the way to the point of the cone, and so close to it they are too thin to carry much. Up to ${Math.floor(cone.R * MOST_FACE * 10) / 10} mm is useful.` } : null,
    ].filter(Boolean);
  });
}

/* ---------------------------------------------------------------- edits -- */

const copy = (model) => JSON.parse(JSON.stringify(model));

export function addGear(model, parentId, link, spec = {}) {
  const host = nodeById(model, parentId);
  if (link === 'chain' && !host?.chain) {
    // A gear cannot carry a chain, so it gets a sprocket beside it on its shaft.
    const { model: ready, id: sprocket } = addGear(model, parentId, 'shaft', { z: spec.z, chain: spec.chain ?? DEFAULT_CHAIN, name: spec.name });
    return addGear(ready, sprocket, 'chain', spec);
  }
  if (link === 'belt' && spec.belt && !host?.belt && !canPulley(model, host)) {
    // Nor can one that meshes carry a belt you can buy: a pulley beside it.
    const { model: ready, id: pulley } = addGear(model, parentId, 'shaft', { z: spec.z, belt: spec.belt, name: spec.name });
    return addGear(ready, pulley, 'belt', spec);
  }
  const screw = isWorm(model, host);
  if (host?.kind === 'gear' && (link === 'worm' ? !screw && !canWorm(model, host) : (screw || host.link === 'worm') && link !== 'shaft')) {
    // Any other gear keeps the teeth it has, and gets a worm beside it on its shaft. And a worm or its wheel gets a gear for what cannot run on it.
    const { model: ready, id: beside } = addGear(model, parentId, 'shaft', { chain: null, belt: null, ...(link === 'worm' ? { name: 'Worm' } : { z: screw ? spec.z : host.z }) });
    return addGear(ready, beside, link, spec);
  }
  if (host?.kind === 'gear' && !host.chain && !host.belt && (link === 'bevel' ? !isBevel(model, host) && !canBevel(model, host) : ['mesh', 'internal', 'belt'].includes(link) && isBevel(model, host))) {
    // The teeth of a cone and those of an ordinary gear do not go together: a second gear beside it, of the right kind.
    const { model: ready, id: beside } = addGear(model, parentId, 'shaft', { z: link === 'bevel' ? spec.z : host.z });
    return addGear(ready, beside, link, spec);
  }
  if (link === 'bevel' || (link === 'worm' && host)) {
    // The four ways are taken one by one, and never the one the gear itself came from.
    const taken = model.nodes.filter((n) => n.link === link && n.parent === parentId).map((n) => n.angle).concat(host.link === 'bevel' ? [host.angle <= 0 ? host.angle + 180 : host.angle - 180] : []);
    const asked = Math.round((spec.angle ?? 0) / 90) * 90;
    const free = [asked, 0, 180, 90, -90].find((a) => !taken.some((t) => (a - t) % 360 === 0));
    spec = { ...spec, angle: free ?? asked };
  }
  // Behind a corner the next gear goes on the end of the shaft that is not at the crossing.
  const cone = link === 'shaft' && host?.kind === 'gear' ? model.nodes.filter((n) => isBevel(model, n) && shaftIdOf(model, n.id) === shaftIdOf(model, parentId)) : [];
  const chain = link === 'chain' || (link === 'shaft' && spec.chain === undefined && !spec.belt) ? host?.chain : spec.chain;
  const belt = spec.belt === null ? null : (['belt', 'shaft'].includes(link) && !chain && host?.belt) || spec.belt;
  const next = copy(model);
  const id = `g${next.nextId}`;
  next.nextId += 1;
  next.nodes.push({
    id,
    kind: 'gear',
    name: spec.name || `${belt ? 'Pulley' : 'Gear'} ${next.nodes.filter((n) => n.kind === 'gear').length + 1}`,
    z: spec.z ?? (link === 'worm' ? 40 : 20),
    parent: parentId,
    link,
    angle: spec.angle ?? 0,
    ...(link === 'belt' || link === 'chain' ? { distance: spec.distance ?? null } : {}),
    ...(cone.length === 1 && tipOf(model, cone[0]) > 0 ? { side: 'below' } : {}),
    ...(host?.kind === 'planetary' ? onPart(model, host, spec.parentMember ?? 'carrier') : {}),
    ...(link === 'tension' ? { run: spec.run === 1 ? 1 : -1, along: spec.along ?? 0.5 } : {}),
    ...(spec.m ? { m: spec.m } : {}),
    // Steel on steel rubs twice as much, so the wheel of a worm is bronze unless the train is of something softer.
    ...(link === 'worm' && ['steel', 'hardened'].includes(model.defaults.material ?? 'steel') ? { material: 'bronze' } : {}),
    // A shaft does not force the teeth to match, but the same cut is the
    // likeliest wish, and it is one tap to change.
    ...(link === 'shaft' && !chain && !belt && parentCut(model, parentId)),
    ...(chain ? { chain } : {}),
    ...(belt ? { belt, ...(host?.beltW ? { beltW: host.beltW } : {}) } : {}),
  });
  return { model: settleChains(spec.m ? next : matchParent(next, id)), id };
}

export function addPlanetary(model, parentId, attach = 'none', spec = {}) {
  const next = copy(model);
  const id = `p${next.nextId}`;
  next.nextId += 1;
  const zSun = spec.zSun ?? 24;
  const zPlanet = spec.zPlanet ?? 18;
  next.nodes.push({
    id,
    kind: 'planetary',
    name: spec.name || `Planetary ${next.nodes.filter((n) => n.kind === 'planetary').length + 1}`,
    zSun,
    zPlanet,
    zRing: ringTeeth(zSun, zPlanet),
    planets: spec.planets ?? 3,
    parent: parentId || null,
    link: parentId ? 'shaft' : null,
    attach: parentId ? attach : 'none',
    angle: spec.angle ?? 0,
  });
  return { model: next, id };
}

/** Remove a node and everything that hangs off it. The root cannot go. */
export function removeNode(model, id) {
  const node = nodeById(model, id);
  if (!node || !node.parent) return model;
  const doomed = new Set(subtree(model, id).map((n) => n.id));
  const next = copy(model);
  next.nodes = next.nodes.filter((n) => !doomed.has(n.id));
  for (const n of next.nodes) for (const key of ['also', 'over']) if (doomed.has(n[key])) delete n[key];
  // Pins that went into a gear that is gone have nothing left to do.
  for (const n of next.nodes) if (n.features) n.features = n.features.filter((f) => !doomed.has(f.into));
  next.grounds = (next.grounds || []).filter((bodyId) => !doomed.has(bodyId.split('.')[0]));
  for (const key of Object.keys(next.drives || {})) {
    if (doomed.has(key.split('.')[0])) delete next.drives[key];
  }
  for (const key of Object.keys(next.shafts ?? {})) if (doomed.has(key.split('.')[0])) delete next.shafts[key];
  return settleChains(dropRacks(next, doomed));
}

/** Every node hanging below `id`, itself included. */
export const descendantIds = (model, id) => new Set(subtree(model, id).map((n) => n.id));

/**
 * Can this gear be re-hung off that one?
 *
 * A train is a tree, so the only illegal moves are onto itself or onto one of
 * its own descendants — either would make a loop, and a loop has no root to lay
 * the drawing out from.
 */
export function canReparent(model, id, parentId) {
  if (!id || !parentId || id === parentId) return false;
  if (!nodeById(model, id) || !nodeById(model, parentId)) return false;
  return !descendantIds(model, id).has(parentId);
}

/** The gears a given gear could legally be re-hung from. */
export const reparentOptions = (model, id) =>
  model.nodes.filter((node) => node.link !== 'tension' && canReparent(model, id, node.id));

/**
 * Move a gear onto a different parent, keeping its link type where that still
 * makes sense. A gear hung off a planetary set can only be on a shaft, because
 * the set presents three coaxial shafts and no teeth of its own.
 */
export function setParent(model, id, parentId, link = null) {
  if (!canReparent(model, id, parentId)) return model;
  const next = copy(model);
  const node = next.nodes.find((n) => n.id === id);
  const parent = next.nodes.find((n) => n.id === parentId);

  node.parent = parentId;
  if (parent.kind === 'planetary') {
    node.link = 'shaft';
    const member = MEMBER.includes(node.parentMember) ? node.parentMember : 'carrier';
    delete node.side;
    Object.assign(node, onPart({ ...next, nodes: next.nodes.filter((n) => n !== node) }, parent, member));
  } else {
    delete node.parentMember;
    // A planetary set has no teeth on the outside: all it can do is sit on a shaft.
    node.link = node.kind === 'planetary' ? 'shaft' : LINKS[link] ? link : (LINKS[node.link] ? node.link : 'mesh');
  }
  return settleChains(matchParent(next, id));
}

/** What puts a gear on one shaft of a planetary set, on the side where that shaft comes out. */
const onPart = (model, set, member) => ({ parentMember: member, ...(sideOn(model, set, member) ? { side: sideOn(model, set, member) } : {}) });

/** Move a gear to another shaft of the planetary set it hangs on. */
export function setMember(model, id, member) {
  const next = copy(model);
  const node = nodeById(next, id);
  const set = nodeById(next, node?.parent);
  if (set?.kind !== 'planetary') return model;
  delete node.side;
  return updateNode(next, id, onPart({ ...next, nodes: next.nodes.filter((n) => n !== node) }, set, member));
}

export function updateNode(model, id, patch) {
  const next = copy(model);
  const node = next.nodes.find((n) => n.id === id);
  if (!node) return model;
  Object.assign(node, patch);
  if (node.kind === 'planetary') node.zRing = ringTeeth(node.zSun, node.zPlanet);
  // Two gears that meet the same cone are the same cone.
  if (patch.z && isBevel(next, node)) for (const [other, half] of Object.entries(coneGroup(next, id))) if (!half) nodeById(next, other).z = patch.z;
  return settleChains(patch.link ? matchParent(next, id) : next);
}

/** Settings for one shaft, keyed by the gear it starts from (see gearbox.js). */
export function updateShaft(model, shaftId, patch) {
  const next = copy(model);
  next.shafts = { ...next.shafts, [shaftId]: { ...next.shafts?.[shaftId], ...patch } };
  return next;
}

/**
 * Make everything smaller or bigger by one factor.
 *
 * No ratio changes and no tooth count changes: the module does, and every
 * length goes with it — widths, bores, belts, the clearance and the walls.
 * Rounded *down*, so something scaled to fit a space still fits it.
 */
export function scaleTrain(model, factor) {
  if (!(factor > 0) || !Number.isFinite(factor)) return model;
  const next = copy(model);
  const scale = (host, keys) => {
    for (const key of keys) if (host?.[key]) host[key] = Math.floor(host[key] * factor * 1000 + 1e-6) / 1000;
  };
  scale(next.defaults, ['m', 'width']);
  scale(next.box, ['clearance', 'wall', 'base']);
  for (const node of next.nodes) {
    scale(node, ['m', 'width', 'distance', 'push']);
    scale(node.worm, ['d']);
    for (const fix of [node.fix, ...Object.values(node.fixes ?? {})]) scale(fix, ['slotWidth', 'slotDepth', 'major']);
    for (const f of node.features ?? []) {
      scale(f, ['d', 'r', 'height', 'length']);
      // Loose pins only come in the sizes they come in.
      if (f.kind === 'dowel') f.d = pinSize(f.d, f.stock);
    }
  }
  for (const rack of next.racks ?? []) scale(rack, ['travel']);
  for (const shaft of Object.values(next.shafts || {})) scale(shaft, ['d', 'tail', 'stopD', 'stopW', 'travel']);
  return next;
}

export function setDrive(model, bodyId, rpm) {
  const next = copy(model);
  next.drives = { ...next.drives };
  if (rpm === null || rpm === undefined || rpm === '') delete next.drives[bodyId];
  else next.drives[bodyId] = Number(rpm);
  next.grounds = (next.grounds || []).filter((id) => id !== bodyId);
  return next;
}

/**
 * Make this the shaft the train is driven from, and the only one.
 *
 * Picking a new input almost always means *moving* the input rather than adding
 * a second one — two drives usually contradict each other through the gearing.
 * The speed comes along with it, so the ratio on screen stays comparable.
 * Adding a genuine second input, for a differential, is still possible from the
 * drive field itself.
 */
export function setSoleDrive(model, bodyId, rpm = null) {
  const speed = rpm ?? Object.values(model.drives || {}).find((v) => Number(v) !== 0) ?? DEFAULT_RPM;
  let next = model;
  for (const id of Object.keys(model.drives || {})) next = setDrive(next, id, null);
  return setDrive(next, bodyId, speed);
}

export function toggleGround(model, bodyId) {
  const next = copy(model);
  const grounds = new Set(next.grounds || []);
  if (grounds.has(bodyId)) grounds.delete(bodyId);
  else {
    grounds.add(bodyId);
    delete next.drives[bodyId];
  }
  next.grounds = [...grounds];
  return next;
}

/* -------------------------------------------------------------- storage -- */

/** Which sides of the box a shaft can come out of, and how heavy its bearings are. */
export const SHAFT_EXITS = ['none', 'top', 'bottom', 'both'];
/** What a shaft runs in: a ball bearing by weight, a plain bush, a slotted hole (tensioners only), or nothing. */
export const BEARING_SERIES = ['light', 'standard', 'heavy', 'bush', 'slot', 'press', 'bolt', 'none'];
/** How a shaft is made and what holds things on it. Left out, js/shaft.js decides. */
const SHAFT_CHOICES = {
  ends: ['straight', 'stepped'],       // whether the ends are thinner than the middle
  stop: ['top', 'bottom', 'none'],     // which side the end stop is
  hold: ['collar', 'ring', 'none'],    // what keeps the gears against it
  tailFix: ['plain', 'keyway'],        // what is cut into an end that sticks out
  fixed: ['top', 'bottom'],            // the bearing that may not slide
  hex: ['cut'],                        // under hexagonal holes: flats on a round bar, not hex bar
};

/** A number from outside, held to what the bench can draw. Anything else gives `fallback`. */
export const within = (value, low, high, fallback) => {
  const n = ['number', 'string'].includes(typeof value) && value !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

/** A usable length from an untrusted value, or 0 for "not set". */
const positive = (value, low = 0.01, high = 5000) => (Number(value) > 0 ? within(value, low, high, 0) : 0);

/** More than anybody draws, and few enough to work out while you wait. */
export const MAX_GEARS = 300;
const MODULE = [0.05, 1000];
const TEETH = [3, 1000];
/** Whether a word from outside names a row. `table[word]` is not enough: every object has a `constructor`. */
const inTable = (table, word) => typeof word === 'string' && Object.hasOwn(table, word);
/** The bench names its own gears, so no other name is one: `__proto__` is not a gear. */
const ownId = (id) => typeof id === 'string' && /^[a-z]{1,8}\d{1,9}$/i.test(id);
/** The teeth that are taken out, from outside. */
/** What a file says about a shape that is not round. The rest of it follows from the gears round it. */
const shapeFrom = (raw) => (raw && typeof raw === 'object' && within(raw.n, 1, MOST_BUMPS, null) !== null && within(raw.per, 1, TEETH[1], null) !== null
  ? { n: Math.round(within(raw.n, 1, MOST_BUMPS, 2)), per: Math.max(LEAST_PER, Math.round(within(raw.per, 1, TEETH[1], 12))), flat: within(raw.flat, 0, 1, 0.8), by: within(raw.by, 0, 1000, 0) } : null);
export const goneFrom = (list) => [...new Set((Array.isArray(list) ? list : []).slice(0, TEETH[1]).filter((k) => Number.isInteger(k) && k >= 0 && k < TEETH[1]))].sort((a, b) => a - b);
/** What is on the side of a gear, from outside: the entries js/holes.js describes. */
export const featuresFrom = (list) => (Array.isArray(list) ? list : [])
  // A dowel joins two gears, so without the other one it is nothing.
  .filter((f) => ['hole', 'pin', 'dowel'].includes(f?.kind) && positive(f.d) && (f.kind !== 'dowel' || ownId(f.into))).slice(0, MAX_FEATURES)
  .map((f) => ({
    kind: f.kind, d: f.kind === 'dowel' ? pinSize(positive(f.d), inTable(PIN_STOCK, f.stock) ? f.stock : 'dowel') : positive(f.d, 0.2, 2000), r: within(f.r, 0, 5000, 0),
    count: Math.round(within(f.count, 1, MAX_COUNT, 1)), start: turned(f.start),
    ...(f.kind === 'pin' ? {
      side: f.side === 'top' ? 'top' : 'bottom', height: positive(f.height, 0.2, 2000) || 5,
    } : {}),
    ...(f.kind === 'dowel' ? {
      stock: inTable(PIN_STOCK, f.stock) ? f.stock : 'dowel', into: f.into, ...(positive(f.length) ? { length: positive(f.length, 1, 200) } : {}),
      ...(within(f.play, 0, 5, null) === null ? {} : { play: within(f.play, 0, 5, 0) }),
    } : {}),
  }));
const turned = (angle) => within(angle, -1e9, 1e9, 0) % 360;
const nameFrom = (raw) => (['string', 'number'].includes(typeof raw.name) && String(raw.name).slice(0, 80)) || raw.id;

/**
 * Bring an older saved train up to date.
 *
 * Share links and saved files outlive the code, so every shape change needs a
 * migration — and a key that is present but `undefined` will happily overwrite
 * a perfectly good default, so nothing here uses a bare spread.
 * See references/pitfalls.md #8.
 */
const MEMBER = ['sun', 'ring', 'carrier'];

/** How a gear is fixed to its shaft, as a file says it. Null if it says nothing that can be made. */
const fixFrom = (raw) => (!inTable(BORE_TYPES, raw?.type) ? null : {
  type: raw.type,
  ...Object.fromEntries(['slotWidth', 'slotDepth', 'count', 'major'].map((key) => [key, positive(raw[key], 0.01, key === 'count' ? 60 : 5000)])),
  ...(within(raw.play, 0, 5, null) === null ? {} : { play: within(raw.play, 0, 5, 0) }),
});

/** The holes in the ring of a planetary set, as a file says them. */
const ringHolesFrom = (raw) => (!positive(raw?.d) ? null : {
  d: screwOf(within(raw.d, 2, 10, 3)).d, count: Math.round(within(raw.count, 2, MOST_RING_HOLES, 4)), ...(raw.motor === true ? { motor: true } : {}),
});

export function migrateTrain(incoming) {
  if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.nodes)) return createTrain();

  const base = createTrain();
  const model = {
    version: MODEL_VERSION,
    defaults: {
      m: positive(incoming.defaults?.m, ...MODULE) || base.defaults.m,
      alphaDeg: positive(incoming.defaults?.alphaDeg, 5, 45) || base.defaults.alphaDeg,
      // Before v4 a gear had no thickness. Ten modules is the usual proportion.
      width: positive(incoming.defaults?.width) || 10 * (positive(incoming.defaults?.m, ...MODULE) || base.defaults.m),
      material: inTable(MATERIALS, incoming.defaults?.material) ? incoming.defaults.material : base.defaults.material,
      backlash: Math.min(2, positive(incoming.defaults?.backlash)),
    },
    nodes: [],
    drives: {},
    grounds: [],
    inputTorque: within(incoming.inputTorque, 0, 1e6, base.inputTorque),
    shafts: {},
    box: {
      mode: ['wrap', 'none'].includes(incoming.box?.mode) ? incoming.box.mode : 'rect',
      clearance: positive(incoming.box?.clearance) || base.box.clearance,
      wall: positive(incoming.box?.wall) || base.box.wall,
      base: typeof incoming.box?.base === 'number' && incoming.box.base >= 0 ? within(incoming.box.base, 0, 5000, null) : null,
      ...mountFrom(incoming.box, { within }),
    },
    fit: Object.fromEntries(Object.keys(base.fit).map((key) => [key, positive(incoming.fit?.[key])])),
    service: migrateService(incoming.service),
    factors: migrateFactors(incoming.factors),
    nextId: Math.round(within(incoming.nextId, 1, 1e9, 1)),
  };

  for (const raw of incoming.nodes.slice(0, MAX_GEARS)) {
    if (!ownId(raw?.id) || model.nodes.some((n) => n.id === raw.id)) continue;
    // v1 called a same-shaft link "compound"; v2 called an internal one "annulus".
    const link = raw.link === 'compound' ? 'shaft' : raw.link === 'annulus' ? 'internal' : raw.link;
    if (raw.kind === 'planetary') {
      const zSun = positive(raw.zSun, ...TEETH) || 24;
      const zPlanet = positive(raw.zPlanet, ...TEETH) || 18;
      model.nodes.push({
        id: raw.id, kind: 'planetary', name: nameFrom(raw),
        zSun, zPlanet, zRing: positive(raw.zRing, 3, 3000) || ringTeeth(zSun, zPlanet),
        planets: Math.round(positive(raw.planets, 1, 12)) || 3,
        parent: raw.parent || null,
        link: raw.parent ? 'shaft' : null,
        attach: inTable(PLANET_ATTACH, raw.attach) ? raw.attach : 'none',
        angle: turned(raw.angle),
        ...(MEMBER.includes(raw.parentMember) ? { parentMember: raw.parentMember } : {}),
        ...(positive(raw.m) ? { m: positive(raw.m, ...MODULE) } : {}),
        ...(positive(raw.width) ? { width: positive(raw.width) } : {}),
        ...(inTable(MATERIALS, raw.material) ? { material: raw.material } : {}),
        ...(raw.side === 'below' ? { side: 'below' } : {}),
        ...(raw.locked === true ? { locked: true } : {}),
        ...(ownId(raw.same) ? { same: raw.same, ...(raw.around === true ? { around: true } : {}) } : {}),
        ...(ringHolesFrom(raw.ringHoles) ? { ringHoles: ringHolesFrom(raw.ringHoles) } : {}),
        ...(MEMBER.some((key) => fixFrom(raw.fixes?.[key])) ? { fixes: Object.fromEntries(MEMBER.map((key) => [key, fixFrom(raw.fixes?.[key])]).filter(([, fix]) => fix)) } : {}),
      });
      continue;
    }
    model.nodes.push({
      id: raw.id, kind: 'gear', name: nameFrom(raw),
      z: positive(raw.z, ...(raw.worm ? [1, TEETH[1]] : TEETH)) || 20,
      parent: raw.parent || null,
      link: raw.parent ? (inTable(LINKS, link) ? link : 'mesh') : null,
      angle: turned(raw.angle),
      ...(MEMBER.includes(raw.parentMember) ? { parentMember: raw.parentMember } : {}),
      ...(positive(raw.m) ? { m: positive(raw.m, ...MODULE) } : {}),
      ...(within(raw.x, -3, 3, 0) ? { x: within(raw.x, -3, 3, 0) } : {}),
      ...(positive(raw.distance) ? { distance: positive(raw.distance) } : {}),
      ...(link === 'tension' ? {
        run: raw.run === 1 ? 1 : -1, along: Math.min(0.95, positive(raw.along) || 0.5),
        ...(positive(raw.push) ? { push: positive(raw.push) } : {}), ...(raw.inside === true ? { inside: true } : {}),
      } : {}),
      ...(positive(raw.alphaDeg) ? { alphaDeg: positive(raw.alphaDeg, 5, 45) } : {}),
      ...(positive(raw.width) ? { width: positive(raw.width) } : {}),
      ...(inTable(MATERIALS, raw.material) ? { material: raw.material } : {}),
      ...(raw.helix !== 'spur' && inTable(TOOTH_CUTS, raw.helix) ? { helix: raw.helix } : {}),
      ...(positive(raw.betaDeg) ? { betaDeg: positive(raw.betaDeg, 1, 45) } : {}),
      ...(raw.groove !== 'none' && inTable(GROOVES, raw.groove) ? { groove: raw.groove } : {}),
      ...(positive(raw.grooveW) ? { grooveW: positive(raw.grooveW) } : {}),
      ...(raw.side === 'below' ? { side: 'below' } : {}),
      ...(raw.locked === true ? { locked: true } : {}),
      ...(raw.tip === 1 || raw.tip === -1 ? { tip: raw.tip } : {}),
      ...(raw.worm && typeof raw.worm === 'object' ? { worm: { ...(positive(raw.worm.d) ? { d: positive(raw.worm.d) } : {}), ...(raw.worm.left === true ? { left: true } : {}) } } : {}),
      ...(ownId(raw.over) ? { over: raw.over } : {}),
      ...(goneFrom(raw.gone).length ? { gone: goneFrom(raw.gone) } : positive(raw.left) ? { left: Math.round(positive(raw.left, 1, TEETH[1])) } : {}),
      ...(within(raw.from, -1e9, 1e9, 0) % 360 ? { from: within(raw.from, -1e9, 1e9, 0) % 360 } : {}),
      ...(ownId(raw.also) ? { also: raw.also } : {}),
      ...(raw.skip === 1 ? { skip: 1 } : {}),
      ...(shapeFrom(raw.shape) ? { shape: shapeFrom(raw.shape) } : {}),
      ...(raw.way === 1 ? { way: 1 } : {}),
      ...(raw.loose === true ? { loose: true } : {}),
      ...(ownId(raw.same) ? { same: raw.same, ...(raw.around === true ? { around: true } : {}) } : {}),
      ...(inTable(CHAINS, raw.chain) ? { chain: raw.chain } : {}),
      ...(inTable(BELTS, raw.belt) ? { belt: raw.belt } : {}),
      ...(positive(raw.beltW) ? { beltW: positive(raw.beltW) } : {}),
      ...(raw.flange !== 'slope' && inTable(FLANGES, raw.flange) ? { flange: raw.flange } : {}),
      ...(Array.isArray(raw.on) ? { on: raw.on.slice(0, 2).map(String) } : {}),
      ...(featuresFrom(raw.features).length ? { features: featuresFrom(raw.features) } : {}),
      ...(fixFrom(raw.fix) ? { fix: fixFrom(raw.fix) } : {}),
    });
  }
  if (!model.nodes.length) return createTrain();
  // An orphaned node would be invisible and unsolvable, so re-root it rather
  // than dropping it — a saved train should never come back smaller.
  for (const node of model.nodes) {
    if (node.parent && !model.nodes.some((p) => p.id === node.parent)) {
      node.parent = null;
      node.link = null;
    }
  }
  // Two gears that each hang on the other would be followed round for ever.
  for (const node of model.nodes) {
    const above = new Set([node.id]);
    for (let at = node; at.parent; at = nodeById(model, at.parent)) {
      if (above.has(at.parent)) { at.parent = null; at.link = null; break; }
      above.add(at.parent);
    }
  }
  settleChains(model);
  const racks = racksFrom(incoming.racks, model, { ownId, nameFrom, within, most: MAX_GEARS });
  if (racks.length) model.racks = racks;

  const shaftIds = new Set(bodies(model).filter((b) => b.member !== 'planet').map((b) => b.id));
  for (const [key, raw] of Object.entries(incoming.shafts || {})) {
    // Before v6 a planetary set had one shaft for all of its parts.
    const id = nodeById(model, key)?.kind === 'planetary' ? shaftIdOf(model, key) : key;
    if (!raw || !shaftIds.has(id)) continue;
    model.shafts[id] = {
      ...(positive(raw.d) ? { d: positive(raw.d) } : {}),
      ...(SHAFT_EXITS.includes(raw.exit) ? { exit: raw.exit } : {}),
      ...(BEARING_SERIES.includes(raw.bearing) ? { bearing: raw.bearing } : {}),
      ...(motorFrom(raw.motor, { within }) ? { motor: motorFrom(raw.motor, { within }) } : {}),
      ...Object.fromEntries(Object.entries(SHAFT_CHOICES).filter(([key, allowed]) => allowed.includes(raw[key])).map(([key]) => [key, raw[key]])),
      ...Object.fromEntries(['tail', 'stopD', 'stopW', 'travel'].filter((key) => positive(raw[key])).map((key) => [key, positive(raw[key])])),
    };
  }

  const known = new Set(bodies(model).map((b) => b.id));
  for (const [id, rpm] of Object.entries(incoming.drives || {})) {
    if (known.has(id) && within(rpm, -1e6, 1e6, null) !== null) model.drives[id] = within(rpm, -1e6, 1e6, 0);
  }
  if (Array.isArray(incoming.grounds)) model.grounds.push(...new Set(incoming.grounds.filter((id) => known.has(id))));

  const maxId = Math.max(0, ...[...model.nodes, ...racks].map((n) => Number(String(n.id).slice(1)) || 0));
  model.nextId = Math.max(model.nextId, maxId + 1);
  return model;
}

/**
 * The shaft whose numbers the readout shows.
 *
 * The selected gear, by preference — but a held ring is nobody's output, and
 * neither is a planet's own spin, so a turning shaft wins over a stationary
 * one. Otherwise the reading for a planetary set would be a permanent dash.
 */
export function outputOf(result, selectedId = null) {
  const turning = (body) => Number.isFinite(body.rpm) && Math.abs(body.rpm) > 1e-9;
  const usable = result.bodies.filter((body) => body.id !== result.referenceId && body.member !== 'planet' && !body.idle);

  const mine = usable.filter((body) => body.nodeId === selectedId);
  return usable.find((body) => body.id === selectedId) || mine.find(turning) || mine[0]
    || [...usable].reverse().find(turning) || usable[usable.length - 1] || null;
}

/** A worked example per link type, for the teaching panel and the presets. */
// Each one shows something the others do not, so that somebody sees it and wonders how it was done.
export const PRESETS = {
  simple: {
    label: 'Simple train',
    hint: 'One mesh. The classic 3:1 reduction.',
    // This *is* the default bench, so the app opens on the preset a newcomer
    // would have picked anyway, and "Simple train" reads as already selected.
    build: () => createTrain(),
  },
  idler: {
    label: 'Idler',
    hint: 'The middle gear changes the direction and nothing else. It turns freely on a shaft that stands still. Double helical teeth, with a V-shaped groove round the middle. They cannot slide into each other from the end, so the box opens between the shafts, with bolts, pins and a gasket.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Input', z: 18, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Idler', z: 30, parent: 'g1', link: 'mesh', angle: 0 },
        { id: 'g3', kind: 'gear', name: 'Output', z: 54, parent: 'g2', link: 'mesh', angle: 0 },
      ].map((node) => ({ ...node, helix: 'double', groove: 'vee', grooveW: 5, ...(node.id === 'g2' ? { loose: true } : {}) })),
      box: { ...createTrain().box, split: { d: 5, seal: 0.5 } },
      nextId: 4,
    }),
  },
  compound: {
    label: 'Compound train',
    hint: 'Two stages, and the reductions multiply. Every gear has a hexagonal hole and sits on hex bar, so nothing slips and there is no key to cut. The lid is screwed on, and the box has feet to bolt it down.',
    build: () => ({
      ...createTrain(),
      box: { mode: 'rect', clearance: 10, wall: 6, base: null, screws: { d: 4, count: 0 }, feet: { d: 5, count: 2 } },
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Input', z: 18, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Counter A', z: 54, parent: 'g1', link: 'mesh', angle: 0 },
        { id: 'g3', kind: 'gear', name: 'Counter B', z: 18, parent: 'g2', link: 'shaft', angle: 0 },
        { id: 'g4', kind: 'gear', name: 'Output', z: 54, parent: 'g3', link: 'mesh', angle: -50 },
      ].map((node) => ({ ...node, fix: { type: 'hex', slotWidth: 0, slotDepth: 0, count: 0, major: 0 } })),
      drives: { g1: DEFAULT_RPM },
      nextId: 5,
    }),
  },
  clock: {
    label: 'Clock hands',
    hint: 'Two gears on one shaft at two speeds: the hour gear turns freely on the shaft of the minute gear, 12 times slower.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Minutes', z: 25, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Counter A', z: 75, parent: 'g1', link: 'mesh', angle: 0 },
        { id: 'g3', kind: 'gear', name: 'Counter B', z: 20, parent: 'g2', link: 'shaft', angle: 0 },
        { id: 'g4', kind: 'gear', name: 'Hours', z: 80, parent: 'g3', link: 'mesh', angle: 180, over: 'g1', loose: true },
      ],
      drives: { g1: DEFAULT_RPM },
      nextId: 5,
    }),
  },
  ring: {
    label: 'Ring drive',
    hint: 'A pinion inside a ring gear: it turns the same way, and quieter than two gears side by side. The pin on the pinion is a handle to turn it by, so there is no box round it.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Pinion', z: 24, parent: null, link: null, angle: 0, features: [{ kind: 'pin', d: 6, r: 17.7, count: 1, start: 0, side: 'bottom', height: 32 }] },
        { id: 'g2', kind: 'gear', name: 'Ring', z: 72, parent: 'g1', link: 'internal', angle: 0 },
      ],
      box: { ...createTrain().box, mode: 'none' },
      drives: { g1: DEFAULT_RPM },
      nextId: 3,
    }),
  },
  threeOut: {
    label: 'One in, three out', short: '1I3O',
    hint: 'One shaft in from one side, three out of the other, all at the same speed. The three are the same gear: change one and all of them change. With holes to save weight, in a box that stands flat.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Input', z: 18, parent: null, link: null, angle: 0 },
        // A third of a turn apart, which leaves room between them. The holes are the ones "Holes to save weight" gives.
        ...[['g2', 'Output A', 90], ['g3', 'Output B', -30], ['g4', 'Output C', -150]].map(([id, name, angle]) => ({
          id, kind: 'gear', name, z: 54, parent: 'g1', link: 'mesh', angle, same: 's1', around: true, features: [{ kind: 'hole', d: 33, r: 29.6, count: 4, start: 0 }],
        })),
      ],
      box: { ...createTrain().box, mode: 'wrap', base: 10 },
      nextId: 5,
    }),
  },
  bicycle: {
    label: 'Bicycle gears',
    hint: 'Two chainrings, three cogs, one chain. Shift it and watch the back wheel change speed.',
    // Pedalled at an easy 60 rpm. No box: a bicycle has none.
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Big ring', z: 46, parent: null, link: null, angle: 0, chain: 'bike' },
        { id: 'g2', kind: 'gear', name: 'Small ring', z: 30, parent: 'g1', link: 'shaft', angle: 0, chain: 'bike' },
        { id: 'g3', kind: 'gear', name: 'Fast cog', z: 11, parent: 'g1', link: 'chain', angle: 0, distance: 420, chain: 'bike', on: ['g1', 'g4'] },
        { id: 'g4', kind: 'gear', name: 'Middle cog', z: 17, parent: 'g3', link: 'shaft', angle: 0, chain: 'bike' },
        { id: 'g5', kind: 'gear', name: 'Climbing cog', z: 28, parent: 'g4', link: 'shaft', angle: 0, chain: 'bike' },
      ],
      drives: { g1: 60 },
      inputTorque: 40,
      box: { mode: 'none', clearance: 6, wall: 16, base: null },
      nextId: 6,
    }),
  },
  printer: {
    label: '3D printer belt',
    hint: 'Two GT2 belts, like the ones that move a 3D printer. A NEMA 17 motor on the wall turns the first one, which sits right on its shaft. Two belts cannot share teeth, so the pulley in the corner has a row for each, made as one part. Twenty teeth, so one turn is 40 mm.',
    build: () => ({
      ...createTrain(),
      inputTorque: 0.1,
      box: { mode: 'rect', clearance: 5, wall: 5, base: null },
      shafts: { g1: { exit: 'top', motor: { type: 'nema17' } } },
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Motor pulley', z: 20, parent: null, link: null, angle: 0, belt: 'gt2' },
        { id: 'g2', kind: 'gear', name: 'Double pulley', z: 20, parent: 'g1', link: 'belt', angle: -90, distance: 50, belt: 'gt2' },
        { id: 'g3', kind: 'gear', name: 'Output', z: 20, parent: 'g2', link: 'belt', angle: 0, distance: 50, belt: 'gt2' },
      ],
      nextId: 4,
    }),
  },
  rack: {
    label: 'Rack gripper',
    hint: 'A hand that opens and closes while the motor just keeps turning one way. Two gears with missing teeth take turns on the middle gear, one each way. The racks slide opposite ways, with holes to screw a finger on, and steel pins lock the gears together that sit on one shaft.',
    build: () => ({
      ...createTrain(),
      // Narrow, with little room round it, so that the shaft of the motor reaches both of the gears on it.
      defaults: { m: 1.5, alphaDeg: 20, width: 8, material: 'pla', backlash: 0.1 },
      box: { mode: 'wrap', clearance: 4, wall: 4, base: null },
      inputTorque: 0.1,
      // What js/halves.js makes of the gear with the racks and a motor, with names that say what they do here.
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Rack gear', z: 28, parent: null, link: null, angle: 0, features: [{ kind: 'dowel', d: 3, r: 7.5, count: 3, start: 0, stock: 'dowel', into: 'g2' }] },
        { id: 'g2', kind: 'gear', name: 'Middle gear', z: 18, parent: 'g1', link: 'shaft', angle: 0, skip: 1 },
        { id: 'g3', kind: 'gear', name: 'Half gear 1', z: 18, parent: 'g2', link: 'mesh', angle: -35.69, left: 6, same: 's1', features: [{ kind: 'dowel', d: 3, r: 7.5, count: 3, start: 0, stock: 'dowel', into: 'g4' }] },
        { id: 'g4', kind: 'gear', name: 'Full gear 1', z: 21, parent: 'g3', link: 'shaft', angle: 0, side: 'below', same: 's2' },
        { id: 'g5', kind: 'gear', name: 'Full gear 2', z: 21, parent: 'g4', link: 'mesh', angle: 90, same: 's2' },
        { id: 'g6', kind: 'gear', name: 'Half gear 2', z: 18, parent: 'g5', link: 'shaft', angle: 0, left: 6, from: -171.42857, also: 'g2', same: 's1', features: [{ kind: 'dowel', d: 3, r: 7.5, count: 3, start: 0, stock: 'dowel', into: 'g5' }] },
      ],
      drives: { g4: DEFAULT_RPM },
      shafts: { g3: { exit: 'bottom', motor: { type: 'nema17', turn: 45 } } },
      nextId: 9,
      racks: [
        { id: 'r7', name: 'Upper finger', parent: 'g1', angle: 90, travel: 53.786, solid: true, holes: { d: 3, count: 2, at: 'end' } },
        { id: 'r8', name: 'Lower finger', parent: 'g1', angle: 270, travel: 53.786, solid: true, holes: { d: 3, count: 2, at: 'start' } },
      ],
    }),
  },
  servo: {
    label: 'Servo rack',
    hint: 'A servo turns half a turn and back, and the rack slides 66 mm with it. Its case goes through an opening in the wall, and its plastic arm lies in a hollow in the gear. Change the angle under Motor, or how far the rack has to go: the other one follows.',
    build: () => ({
      ...createTrain(),
      defaults: { m: 1.5, alphaDeg: 20, width: 8, material: 'pla', backlash: 0.1 },
      box: { mode: 'wrap', clearance: 4, wall: 4, base: null },
      inputTorque: 0.1,
      // Just big enough for the arm to lie in it.
      nodes: [{ id: 'g1', kind: 'gear', name: 'Servo gear', z: 28, parent: null, link: null, angle: 0 }],
      drives: { g1: 30 },
      shafts: { g1: { exit: 'bottom', motor: { type: 'servo40' } } },
      nextId: 3,
      racks: [{ id: 'r2', name: 'Slide', parent: 'g1', angle: 270, travel: 65.973 }],
    }),
  },
  oval: {
    label: 'Oval gears',
    hint: 'The first and the last one turn exactly alike, and the middle one goes faster and slower twice in every turn. Pick a gear to see the shape of it, and try Square.',
    build: () => settleShapes({
      ...createTrain(),
      box: { mode: 'none', clearance: 6, wall: 6, base: null },
      nodes: [['g1', 'First', null], ['g2', 'Middle', 'g1'], ['g3', 'Last', 'g2']].map(([id, name, parent]) => ({
        id, kind: 'gear', name, z: 36, parent, link: parent ? 'mesh' : null, angle: 0, shape: { n: 2, per: 18, flat: 0.8, by: 0 },
      })),
      nextId: 4,
    }),
  },
  corner: {
    label: 'Round a corner',
    hint: 'One shaft in, and two out of the sides, in one line. Look along that line and they turn opposite ways: in a boat, coupling to the one or the other makes it go ahead or back. Have a look in 3D and from above.',
    build: () => settleChains({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Input', z: 18, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Ahead', z: 27, parent: 'g1', link: 'bevel', angle: 0 },
        { id: 'g3', kind: 'gear', name: 'Back', z: 27, parent: 'g1', link: 'bevel', angle: 180 },
      ],
      nextId: 4,
    }),
  },
  worm: {
    label: 'Worm gear',
    hint: 'A screw turns a wheel, and each turn of it moves the wheel on by one tooth. So a single step makes it 40 times slower, and a lot stronger. Let go, and the wheel usually stays where it is: that is how a guitar string keeps its note.',
    build: () => settleChains({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Worm', z: 1, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Wheel', z: 40, parent: 'g1', link: 'worm', angle: -90, material: 'bronze' },
      ],
      nextId: 3,
    }),
  },
  halfRing: {
    label: 'Half ring',
    hint: 'The ring keeps turning one way, and the two gears in it go there and back. It only has teeth on a part of it, and pushes the one gear and then the other. Click its teeth away under Missing teeth, and see what they do then.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Gear 1', z: 20, parent: null, link: null, angle: 0, same: 's1' },
        { id: 'g2', kind: 'gear', name: 'Half ring', z: 40, parent: 'g1', link: 'internal', angle: 0, left: 14, also: 'g3' },
        { id: 'g3', kind: 'gear', name: 'Gear 2', z: 20, parent: 'g1', link: 'mesh', angle: 0, same: 's1' },
      ],
      box: { ...createTrain().box, mode: 'none' },
      drives: { g2: DEFAULT_RPM },
      nextId: 4,
    }),
  },
  ringAndGear: {
    label: 'Ring and gear',
    hint: 'A gear and the ring round it are one part, and both miss teeth. The gear pushes the middle gear one way, and the ring brings it back, faster than it went. So one part that only turns one way moves the other there and back.',
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Middle gear', z: 21, parent: null, link: null, angle: 0 },
        { id: 'g2', kind: 'gear', name: 'Half gear', z: 24, parent: 'g1', link: 'mesh', angle: 0, left: 15 },
        { id: 'g3', kind: 'gear', name: 'Half ring', z: 66, parent: 'g1', link: 'internal', angle: 0, over: 'g2', left: 13, from: -180 },
      ],
      box: { ...createTrain().box, mode: 'none' },
      drives: { g2: DEFAULT_RPM },
      nextId: 4,
    }),
  },
  hunting: {
    label: 'Hunting pair 11:41', short: 'Hunting pair', mark: 'g1',
    hint: 'Why real gears have odd tooth counts: every tooth takes a turn with every other. One tooth is marked, and it marks every tooth it meets.',
    // Eleven teeth undercut on their own. Shifting the pair by equal and
    // opposite amounts cures that without moving the shafts.
    build: () => ({
      ...createTrain(),
      nodes: [
        { id: 'g1', kind: 'gear', name: 'Pinion', z: 11, parent: null, link: null, angle: 0, x: 0.4 },
        { id: 'g2', kind: 'gear', name: 'Wheel', z: 41, parent: 'g1', link: 'mesh', angle: 0, x: -0.4 },
      ],
      nextId: 3,
    }),
  },
};

export { ringTeeth, planetTeeth, centreDistance };
