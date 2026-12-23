/**
 * Gears that are one design, made more than once. Pure.
 *
 * Three output gears that should be alike are three gears, each with a speed and a place
 * of its own. They share a word in `same`, and nothing says which of them came first.
 * After every edit `followCopies` compares the train with what it was: whichever of them
 * was changed, the others are changed to match. So no edit has to know about copies.
 *
 * Copies set round one gear go further. They are marked `around`, and what is true of one
 * is true of everything that hangs on it: put a second gear on the shaft of one, and all
 * of them get it. Each of those is again a gear like any other, with a word in `same`.
 */

import {
  nodeById, childrenOf, subtree, shaftIdOf, removeNode, isBevel, isWorm, setGroup, setBelt, setChain, settleChains, isWheel, geometryOf, meshApart, SHARED,
} from './train.js';
import { MEMBERS } from './stages.js';
import { MAX_FEATURES } from './holes.js';

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** What is the same in all of them, besides the teeth that whatever meshes with them has too. */
const PART = ['z', 'shape', 'x', 'left', 'gone', 'width', 'material', 'fix', 'fixes', 'loose', 'flange', 'zSun', 'zPlanet', 'zRing', 'planets', 'run', 'along', 'push', 'inside', 'ringHoles'];
/** What of the shaft decides the hole in the gear. */
const HOLE = ['d', 'hex'];

/** Only gears of one kind can be the same gear. */
const kindOf = (node) => (!node ? null : node.kind === 'planetary' ? 'set' : node.link === 'tension' ? 'tension'
  : node.chain ? 'chain' : node.belt ? 'belt' : node.link === 'internal' ? 'ring' : 'gear');

/** Every gear that is the same as this one, itself included. */
export const copiesOf = (model, id) => {
  const node = nodeById(model, id);
  return node?.same ? model.nodes.filter((n) => n.same === node.same) : [node].filter(Boolean);
};

/** The gears this one could be made the same as. */
export const likenessOptions = (model, id) => {
  const node = nodeById(model, id);
  const kind = kindOf(node);
  // A loose tensioning wheel belongs to its own belt.
  if (isBevel(model, node) || isWorm(model, node) || node.link === 'worm') return [];     // its teeth go by the one round the corner
  return kind && kind !== 'tension' ? model.nodes.filter((n) => n !== node && kindOf(n) === kind && !isBevel(model, n) && !isWorm(model, n) && n.link !== 'worm' && !(n.same && n.same === node.same)) : [];
};

/* ----------------------------------------------------- what they share -- */

/** The first gear on a shaft that nothing drives. Then the shaft is the same too, and not only its thickness. */
const leads = (model, id) => shaftIdOf(model, id) === id && !Object.keys(model.drives ?? {}).some((body) => shaftIdOf(model, body) === id);
/** The shafts a planetary set has of its own, which are those of the parts that do not hang on something else. */
const ownShafts = (model, id) => (nodeById(model, id)?.kind === 'planetary' ? MEMBERS.filter((member) => shaftIdOf(model, `${id}.${member}`) === `${id}.${member}`) : []);
const sorted = (setting) => Object.entries(setting ?? {}).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
/** Do two copies share all of their shaft? */
export const shaftsAlike = (model, a, b) => leads(model, a) && leads(model, b);

/** The gear on the shaft of `id` that is the same as `into`: where a pin of a copy goes. */
const partner = (model, into, id) => {
  const word = nodeById(model, into)?.same;
  return word && word !== nodeById(model, id).same
    ? model.nodes.find((n) => n.same === word && shaftIdOf(model, n.id) === shaftIdOf(model, id))?.id ?? null : null;
};

/** What is on the side of `id` that `other` has as well. A pin into the next gear only counts if both have that gear. */
const sidesFor = (model, id, other) => (nodeById(model, id).features ?? []).map((f) => (f.kind !== 'dowel' ? f
  : partner(model, f.into, other) ? { ...f, into: nodeById(model, f.into).same } : null)).filter(Boolean);

/** Everything about a gear that `other` should have too, as text to compare. */
function look(model, id, other = id) {
  const node = nodeById(model, id);
  const pick = (from, keys) => keys.map((key) => from?.[key] ?? null);
  const shaft = model.shafts?.[shaftIdOf(model, id)] ?? {};
  return JSON.stringify([
    kindOf(node), pick(node, PART), isWheel(node) ? pick(node, ['chain', 'belt', 'beltW']) : pick(node, SHARED), sidesFor(model, id, other),
    shaftsAlike(model, id, other) ? sorted(shaft) : pick(shaft, HOLE),
    ...ownShafts(model, id).filter((member) => ownShafts(model, other).includes(member)).map((member) => sorted(model.shafts?.[`${id}.${member}`])),
  ]);
}
const alike = (model, a, b) => look(model, a, b) === look(model, b, a);

/** Make one gear, and what it needs of its shaft, the same as another. */
function dress(model, from, to) {
  const source = nodeById(model, from);
  let next = clone(model);
  if (source.belt) {
    next = setBelt(next, to, { belt: source.belt });
    next = setBelt(next, to, { beltW: source.beltW });
  } else if (source.chain) next = setChain(next, to, source.chain);
  else if (source.kind === 'planetary') for (const key of SHARED) nodeById(next, to)[key] = source[key];
  else next = setGroup(next, to, Object.fromEntries(SHARED.map((key) => [key, source[key]])));

  const node = nodeById(next, to);
  if (!node) return model;
  for (const key of PART) if (source[key] === undefined) delete node[key]; else node[key] = clone(source[key]);
  const own = (node.features ?? []).filter((f) => f.kind === 'dowel' && !partner(model, f.into, from));
  node.features = [
    ...(source.features ?? []).map((f) => (f.kind !== 'dowel' ? clone(f) : { ...clone(f), into: partner(model, f.into, to) })).filter((f) => f.kind !== 'dowel' || f.into),
    ...own,
  ].slice(0, MAX_FEATURES);
  if (!node.features.length) delete node.features;

  const [mine, theirs] = [shaftIdOf(next, from), shaftIdOf(next, to)];
  if (mine !== theirs) {
    const setting = next.shafts?.[mine] ?? {};
    const kept = shaftsAlike(next, from, to) ? {} : { ...next.shafts?.[theirs], ...Object.fromEntries(HOLE.map((key) => [key, undefined])) };
    next.shafts = { ...next.shafts, [theirs]: clone({ ...kept, ...(shaftsAlike(next, from, to) ? setting : Object.fromEntries(HOLE.map((key) => [key, setting[key]]))) }) };
    if (!Object.keys(next.shafts[theirs]).length) delete next.shafts[theirs];
  }
  for (const member of ownShafts(next, from).filter((m) => ownShafts(next, to).includes(m))) {
    next.shafts = { ...next.shafts, [`${to}.${member}`]: clone(next.shafts?.[`${from}.${member}`]) };
    if (!next.shafts[`${to}.${member}`]) delete next.shafts[`${to}.${member}`];
  }
  return settleChains(next);
}

/* ----------------------------------------------- copies round one gear -- */

/** What settles where something is on the one it hangs on, besides its angle. */
const PLACE = ['link', 'side', 'parentMember', 'attach', 'distance'];
const heldOn = (model, id) => (model.grounds ?? []).filter((body) => body.split('.')[0] === id).map((body) => body.slice(id.length)).sort();

/** How everything hangs together below a gear, as text to compare. The angles differ from copy to copy, so those only when asked. */
const shape = (model, id, angles = false) => JSON.stringify(childrenOf(model, id).map((n) => [
  n.same ?? n.id, n.kind, PLACE.map((key) => n[key] ?? null), heldOn(model, n.id), !!n.around, angles ? n.angle : 0, shape(model, n.id, angles),
]).sort());

export const freshWord = (model) => { for (let k = 1; ; k += 1) if (!model.nodes.some((n) => n.same === `s${k}`)) return `s${k}`; };
const turnedTo = (angle) => Math.round((((angle % 360) + 540) % 360 - 180) * 1000) / 1000;

/** The gears set round the same one as this, itself included, or none. */
export const ringOf = (model, id) => {
  const node = nodeById(model, id);
  return node?.around ? model.nodes.filter((n) => n.around && n.same === node.same && n.parent === node.parent) : [];
};
const ringsIn = (model) => model.nodes.filter((n) => n.around && ringOf(model, n.id)[0] === n).map((n) => ringOf(model, n.id).map((m) => m.id));

/** The nearest gear above this one, or itself, that is one of a ring. */
const ringRoot = (model, id) => { let at = nodeById(model, id); while (at && !at.around) at = nodeById(model, at.parent); return at; };

/** What the `k`th copy is called: "Wheel 2", but "Gear 5b", because "Gear 5 2" is no name. */
const numbered = (name, k) => (/\d$/.test(name) && k <= 26 ? `${name}${String.fromCharCode(96 + k)}` : `${name} ${k}`);

/** Give `to`, the `k`th copy, everything that hangs on `from`, and nothing else. `turn` is how far round it is, and `was` the train before. */
function mirror(model, from, to, k, turn, was) {
  let next = model;
  const left = childrenOf(next, to).map((n) => n.id);
  for (const { id } of childrenOf(next, from)) {
    const child = nodeById(next, id);
    child.same ??= freshWord(next);
    const i = left.findIndex((other) => nodeById(next, other).same === child.same);
    let other = i < 0 ? null : nodeById(next, left.splice(i, 1)[0]);
    if (!other) {
      const { over, on, locked, ...rest } = clone(child);
      other = { ...rest, id: `${child.id[0]}${next.nextId}`, parent: to, name: numbered(child.name || child.id, k), angle: turnedTo((child.angle || 0) + turn) };
      next.nextId += 1;
      next.nodes.push(other);
    } else {
      for (const key of [...PLACE, 'around']) if (child[key] === undefined) delete other[key]; else other[key] = child[key];
      const old = was && nodeById(was, id);
      if (old && old.angle !== child.angle) other.angle = turnedTo((other.angle || 0) + child.angle - old.angle);
    }
    const held = heldOn(next, id).map((member) => other.id + member);
    next.grounds = [...(next.grounds ?? []).filter((body) => body.split('.')[0] !== other.id), ...held];
    next = mirror(next, id, other.id, k, turn, was);
  }
  for (const id of left) if (nodeById(next, id)) next = removeNode(next, id);
  return next;
}

/** Turn a gear round the one it hangs on, with everything on it. Changes `model`. */
function turnAlong(model, id, to) {
  const by = to - (nodeById(model, id).angle || 0);
  for (const n of subtree(model, id)) n.angle = turnedTo((n.angle || 0) + by);
}
const isEven = (angles) => {
  const sorted = angles.map((a) => ((a % 360) + 360) % 360).sort((a, b) => a - b);
  return sorted.every((a, i) => Math.abs((i ? a - sorted[i - 1] : a + 360 - sorted.at(-1)) - 360 / sorted.length) < 0.1);
};
/** Space them evenly again, from the first one on. Changes `model`. */
function space(model, ids) {
  const start = nodeById(model, ids[0]).angle || 0;
  ids.forEach((id, i) => turnAlong(model, id, start + (i * 360) / ids.length));
}

/** After an edit: whatever hangs on one of a ring hangs on all of them. */
function followRings(before, after) {
  const shaped = new Map((before?.nodes ?? []).filter((n) => n.around).map((n) => [n.id, shape(before, n.id, true)]));
  let next = after;
  for (const { id } of next.nodes.filter((n) => n.around)) {
    const ids = ringOf(next, id).map((n) => n.id);
    if (ids[0] !== id) continue;                                   // done with the first of them
    const source = ids.find((n) => shaped.has(n) && shaped.get(n) !== shape(next, n, true));
    if (source) {
      ids.filter((n) => n !== source).forEach((to, i) => {
        next = mirror(next, source, to, i + 2, (nodeById(next, to).angle || 0) - (nodeById(next, source).angle || 0), before);
      });
    } else if (ids.some((n) => shape(next, n) !== shape(next, id))) for (const n of ids) delete nodeById(next, n).around;
    if (!nodeById(next, id)?.around) continue;
    // One of them has gone, so the rest close up, unless they had places of their own.
    const old = before && nodeById(before, id)?.around ? ringOf(before, id) : [];
    if (old.length > ids.length && isEven(old.map((n) => n.angle || 0))) space(next, ids);
  }
  return next;
}

/** What can be set round the gear it meshes with. Not something that has to come back to a shaft that is there once. */
export const canRepeat = (model, id) => {
  const node = nodeById(model, id);
  return node?.kind === 'gear' && node.link === 'mesh' && !subtree(model, id).some((n) => n.over);
};

/** How many fit side by side round the gear it meshes with, going by the widest thing on its shaft. */
export function roomAround(model, id) {
  const node = nodeById(model, id);
  const parent = nodeById(model, node.parent);
  const far = meshApart(model, parent, node);
  const wide = Math.max(...subtree(model, id).filter((n) => n.kind === 'gear' && shaftIdOf(model, n.id) === shaftIdOf(model, id)).map((n) => { const g = geometryOf(model, n); return g.reach ?? g.ra; }));
  return wide >= far ? 1 : Math.max(1, Math.floor(Math.PI / Math.asin(wide / far) + 1e-9));
}

/** Set `count` of a gear round the one it meshes with, each with its own copy of everything on it. */
export function repeatAround(model, id, count) {
  if (!canRepeat(model, id)) return model;
  let next = clone(model);
  let ids = nodeById(next, id).around ? ringOf(next, id).map((n) => n.id) : [id];
  const want = Math.max(1, Math.round(count));
  // The one you are looking at is the last to go.
  for (const gone of ids.filter((n) => n !== id).reverse().slice(0, Math.max(0, ids.length - want))) { next = removeNode(next, gone); ids = ids.filter((n) => n !== gone); }
  const node = nodeById(next, id);
  if (want > 1) Object.assign(node, { same: node.around ? node.same : freshWord(next), around: true });
  else delete node.around;
  while (ids.length < want) {
    const { over, on, locked, ...first } = clone(nodeById(next, ids[0]));
    const copy = { ...first, id: `g${next.nextId}`, name: numbered(first.name || first.id, ids.length + 1) };
    next.nextId += 1;
    next.nodes.push(copy);
    next = mirror(next, first.id, copy.id, ids.length + 1, 0, null);
    ids.push(copy.id);
  }
  space(next, [id, ...ids.filter((n) => n !== id)]);
  return followCopies(null, settleChains(next));
}

/* --------------------------------------------------------------- edits -- */

const setsIn = (model) => [...new Set(model.nodes.map((n) => n.same).filter(Boolean))].map((word) => model.nodes.filter((n) => n.same === word).map((n) => n.id));

/**
 * After an edit: whatever was done to one of a set is done to the rest of it.
 * `before` is the train as it was, or null for one that was just opened; then the first of
 * each set is what the others go by.
 */
export function followCopies(before, after) {
  if (!after.nodes.some((n) => n.same)) return after;
  const was = new Map((before?.nodes ?? []).filter((n) => n.same).map((n) => [n.id, look(before, n.id)]));
  let next = followRings(before, clone(after));
  // One set can pull on another, through a shaft or a chain, so go round until nothing moves.
  for (let left = setsIn(next).length + 1, calm = false; left && !calm; left -= 1) {
    calm = true;
    for (const ids of setsIn(next)) {
      const source = ids.find((id) => was.has(id) && was.get(id) !== look(next, id)) ?? ids[0];
      for (const id of ids) {
        if (!nodeById(next, id) || !nodeById(next, source) || alike(next, source, id)) continue;
        next = dress(next, source, id);
        calm = false;
      }
    }
  }
  // Whoever cannot be the same, because it became a sprocket for instance, no longer is.
  for (const [first, ...rest] of setsIn(next)) {
    for (const id of rest) if (!kindOf(nodeById(next, first)) || !alike(next, first, id)) delete nodeById(next, id).same;
  }
  for (const ids of setsIn(next)) if (ids.length < 2) delete nodeById(next, ids[0]).same;
  for (const ids of ringsIn(next)) {
    if (ids.length < 2 || !nodeById(next, ids[0]).same || ids.some((id) => shape(next, id) !== shape(next, ids[0]))) for (const id of ids) delete nodeById(next, id).around;
  }
  return next;
}

/** Make a gear the same as another, from now on. It takes over everything but its name and its place. */
export function makeSame(model, id, like) {
  if (!likenessOptions(model, id).some((n) => n.id === like)) return model;
  const next = clone(model);
  const other = nodeById(next, like);
  other.same ??= freshWord(next);
  nodeById(next, id).same = other.same;
  return followCopies(null, dress(next, like, id));
}

/** Let one go its own way. It stays as it is until somebody changes it. One of a ring takes along all that hangs on it. */
export function makeDifferent(model, id) {
  const next = clone(model);
  const root = ringRoot(next, id);
  for (const node of root ? subtree(next, root.id) : [nodeById(next, id)].filter(Boolean)) { delete node.same; delete node.around; }
  return followCopies(model, next);
}
