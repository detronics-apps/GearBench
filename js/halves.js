/**
 * Gears that miss teeth. Pure.
 *
 * A gear with teeth taken out lets go of the gear it turns, which then stands still until
 * there are teeth again. Any teeth can go (`gone`), so it can push more than once a turn.
 * Two such pushes in turn, one each way, make a gear go back and forth while the motor just
 * keeps turning. `WAYS` are three ways to do that, which the bench can also put in by itself.
 * Each is made of ordinary gears, with one more place where teeth meet than a train, which is
 * a tree, has room for:
 *
 *   pair  two full gears that mesh, a half one on each, both on one gear in the middle.
 *         The second half has `also`: the gear in the middle.
 *   ring  a half-toothed ring round two full gears that mesh. The ring has `also`: the second.
 *   both  a gear and a ring as one part, both with half their teeth, and a gear between them.
 *         The ring comes back to the shaft of the gear with `over`, as the hand of a clock does.
 *
 * What is behind the missing teeth moves in steps, so it has a time of its own: `movesOf`
 * works out how far it goes, and `standing` where it is at any moment.
 *
 * Nothing here takes for granted that the teeth fall into place. When a tooth lets go, the
 * other gear stays wherever that tooth left it, and the next tooth to come has to find a
 * gap there. So `pushShape` follows the real flanks, tips and all: how far one tooth pushes
 * another from the moment it can touch it until it cannot. In the middle of that it is the
 * ordinary ratio, and at both ends it is not.
 */

import {
  teethOf, nodeById, geometryOf, turnsWith, isWheel, addGear, updateNode, removeNode, setSoleDrive, shaftIdOf, solveTrain, childrenOf, missesTeeth, bringsBack,
  settleShapes, isShaped, isBevel, isWorm,
} from './train.js';
import { flankAngle, profileRadii } from './involute.js';
import { centreDistance } from './gearmath.js';
import { layoutTrain } from './layout.js';
import { anglesAt, rpmToRadPerSecond } from './phase.js';
import { racksOf, racksOn, rackSpec, updateRack, settleServo, TRAVEL } from './rack.js';
import { freshWord } from './copies.js';

const TAU = Math.PI * 2;
const turn = (angle) => ((angle % TAU) + TAU) % TAU;
const part = (v) => ((v % 1) + 1) % 1;

export const WAYS = {
  pair: { label: 'Two half gears', detail: 'Two full gears turn each other, and each has a half-toothed gear beside it. Those take turns on the gear between them, one each way. The same speed there and back.' },
  ring: { label: 'A half ring round two gears', detail: 'A ring with half of its teeth pushes one gear and then the other. The two mesh, so they always turn opposite ways. The same speed there and back.' },
  both: { label: 'A ring and a gear in one', detail: 'A gear and the ring round it are one part, each with a part of its teeth. The gear between them is pushed one way by the gear and the other way by the ring. The smallest, but it goes back faster than it came.' },
};

/* ------------------------------------------------ one tooth on another -- */

const shapes = new Map();

/**
 * How a tooth of `by` pushes a tooth of `on`. Both are measured as an angle from the line
 * through the two middles, in the direction they move, to the middle of the tooth.
 *
 * @returns {{ first, last, enter, most, at, half, pitchBy, pitchOn }}
 *   `first`, `last`  where a tooth of `by` is when it can first and last touch
 *   `enter`          a tooth of `on` that rests at this or past it gets pushed
 *   `most`           where a tooth of `on` is when it is let go
 *   `at(u)`          where it is pushed to by a tooth at `u`
 *   `half`           half of what `by` turns while one tooth of it is anywhere between the others
 */
export function pushShape(by, on) {
  const key = [by, on].map((g) => [g.m, g.z, g.alphaDeg, g.x, g.internal, g.haCoef, g.toothThickness]).join('|');
  if (shapes.has(key)) return shapes.get(key);
  const inside = by.internal || on.internal;
  const a = centreDistance({ m: by.m, z1: by.z, z2: on.z, internal: inside });
  // `by` stands at 0, they touch to the right of it, and there it moves up.
  const middle = on.internal ? -a : a;
  const [tip, tipOn] = [profileRadii(by).tipR, profileRadii(on).tipR];
  const seen = (x, y) => (inside ? Math.atan2(y, x - middle) : Math.atan2(y, a - x));
  const reached = (r) => (on.internal ? r >= tipOn : r <= tipOn);
  const across = Math.acos(Math.max(-1, Math.min(1, (tip * tip + middle * middle - tipOn * tipOn) / (2 * middle * tip))));
  const thin = flankAngle(by, tip);
  const flank = Array.from({ length: 33 }, (_, i) => tip + ((by.rf - tip) * i) / 32);
  const place = (u, r) => {
    const angle = u + flankAngle(by, r);
    const [x, y] = [r * Math.cos(angle), r * Math.sin(angle)];
    return { x, y, r: Math.hypot(x - middle, y) };
  };
  const needs = (p) => seen(p.x, p.y) + flankAngle(on, on.internal ? Math.max(p.r, tipOn) : Math.min(p.r, tipOn));
  const at = (u) => {
    let most = -Infinity;
    let was = null;
    for (const r of flank) {
      const p = place(u, r);
      const now = reached(p.r);
      if (now) most = Math.max(most, needs(p));
      if (was && was.now !== now) {
        // The corner of the other tooth touches somewhere between these two.
        let [lo, hi] = [was.r, r];
        for (let i = 0; i < 24; i += 1) { const mid = (lo + hi) / 2; if (reached(place(u, mid).r) === was.now) lo = mid; else hi = mid; }
        most = Math.max(most, needs(place(u, (lo + hi) / 2)));
      }
      was = { now, r };
    }
    return most;
  };
  const [first, last] = [-across - thin, across - thin];
  let [most, top] = [-Infinity, last];
  for (let i = 0; i <= 80; i += 1) {
    const u = first + ((last - first) * i) / 80;
    const v = at(u);
    if (v > most) [most, top] = [v, u];
  }
  const corner = { x: tip * Math.cos(across), y: tip * Math.sin(across) };
  const end = seen(corner.x, corner.y) + flankAngle(on, tipOn);
  if (end > most) [most, top] = [end, last];
  const shape = {
    a, first, last, top, most, at, half: across + thin,
    enter: -seen(corner.x, corner.y) + flankAngle(on, tipOn),
    pitchBy: TAU / by.z, pitchOn: TAU / on.z,
  };
  shapes.set(key, shape);
  if (shapes.size > 200) shapes.delete(shapes.keys().next().value);
  return shape;
}

/** How far a run of teeth has pushed a gear that waited at `from`, with its first tooth at `u`. `run` is how far each is behind that one, in teeth. */
function pushed(shape, run, u, from) {
  let most = from;
  // Only the last few that came in can be the ones that push.
  for (let i = run.length - 1; i >= 0; i -= 1) {
    const own = u - run[i] * shape.pitchBy;
    if (own < shape.first) continue;
    if (own > shape.top) return Math.max(most, shape.most + run[i] * shape.pitchOn) - from;
    most = Math.max(most, shape.at(own) + run[i] * shape.pitchOn);
  }
  return most - from;
}

/* ------------------------------------------------------ who pushes whom -- */

const MESH = ['mesh', 'internal'];
const nameOf = (model, id) => nodeById(model, id)?.name || id;
const straight = (node) => !node.helix || node.helix === 'spur';

/** Could teeth be left out of this one? Not of a wheel for a belt or chain, nor where a rack or an ordinary train hangs on every tooth. */
export const canMiss = (model, node) => node?.kind === 'gear' && !isBevel(model, node) && !isWorm(model, node) && node.link !== 'worm' && !isWheel(node) && !isShaped(node) && node.link !== 'tension' && !racksOn(model, node.id).length;

/** Every place where a gear with missing teeth pushes another. `back` is one the tree of the train knows nothing about. */
function pushesOf(model) {
  const together = turnsWith(model);
  return model.nodes.filter(missesTeeth).flatMap((by) => {
    const beside = [
      MESH.includes(by.link) ? nodeById(model, by.parent) : null,
      ...childrenOf(model, by.id).filter((n) => MESH.includes(n.link)),
    ].filter((n) => n?.kind === 'gear');
    const also = nodeById(model, by.also);
    const back = bringsBack(model, by, together);
    return [...beside.map((on) => ({ by, on, back })), ...(also?.kind === 'gear' ? [{ by, on: also, back: true }] : [])];
  });
}

/** What turns as one, whatever the missing teeth do: for every gear a word, the same for all that hang together. */
function partsOf(model) {
  const together = turnsWith(model);
  const home = Object.fromEntries(model.nodes.map((n) => [n.id, n.id]));
  const root = (id) => { let at = id; while (home[at] !== at) at = home[at]; return at; };
  for (const n of model.nodes) {
    home[root(n.id)] = root(together[n.id]);
    const parent = nodeById(model, n.parent);
    if (!parent || (MESH.includes(n.link) && (missesTeeth(n) || missesTeeth(parent)))) continue;
    if (n.link === 'shaft' && n.kind === 'gear' && parent.kind === 'gear' && together[n.id] !== together[parent.id]) continue;
    home[root(n.id)] = root(parent.id);
  }
  return Object.fromEntries(model.nodes.map((n) => [n.id, root(n.id)]));
}

const inputOf = (model) => Object.entries(model.drives ?? {}).find(([, rpm]) => Number(rpm))?.[0].split('.')[0] ?? null;

/** The pushes sorted by what they push, with everything that hangs on that. */
function groupsOf(model) {
  if (!model.nodes.some(missesTeeth)) return [];
  const home = partsOf(model);
  const input = home[inputOf(model)];
  const groups = new Map();
  for (const push of pushesOf(model)) {
    const id = home[push.on.id];
    if (!groups.has(id)) groups.set(id, { home: id, ids: model.nodes.filter((n) => home[n.id] === id).map((n) => n.id), pushes: [], input, homes: home });
    groups.get(id).pushes.push(push);
  }
  for (const group of groups.values()) group.pushes.sort((a, b) => a.back - b.back);
  return [...groups.values()];
}

const swings = (group) => group.pushes.length === 2 && !group.pushes[0].back && group.pushes[1].back && group.home !== group.input;

/** The gears that are brought back by missing teeth, so that the motor need not turn round for them. */
export const swungBy = (model) => new Set(groupsOf(model).filter(swings).flatMap((g) => g.ids));

/**
 * Where a gear has to stand to close the ring of three shafts that a second push makes. It
 * keeps its distance to both of the others, which leaves two places. It takes the nearer.
 */
export function closingOf(model) {
  return model.nodes.filter((n) => n.also).flatMap((by) => {
    const on = nodeById(model, by.also);
    if (on?.kind !== 'gear') return [];
    const shaft = (n) => shaftIdOf(model, n.id);
    const pairs = model.nodes.filter((n) => MESH.includes(n.link) && nodeById(model, n.parent)?.kind === 'gear');
    const joins = (n, a, b) => [shaft(n), shaft(nodeById(model, n.parent))].sort().join() === [a, b].sort().join();
    for (const [own, other] of [[by, on], [on, by]]) {
      const swing = nodeById(model, shaft(own));
      if (swing?.link !== 'mesh' || !pairs.includes(swing)) continue;
      const pivot = shaft(nodeById(model, swing.parent));
      if (!pairs.some((n) => n !== swing && joins(n, pivot, shaft(other)))) continue;
      const far = farApart(model, by, on);
      return [{
        id: swing.id, to: other.id, by: by.id, on: on.id,
        angle: (from, to, reach, wanted) => {
          const base = Math.atan2(to.y - from.y, to.x - from.x);
          const away = Math.hypot(to.x - from.x, to.y - from.y);
          const open = Math.acos(Math.max(-1, Math.min(1, (reach * reach + away * away - far * far) / (2 * reach * away || 1))));
          return [base + open, base - open].sort((a, b) => Math.cos(b - wanted) - Math.cos(a - wanted))[0];
        },
      }];
    }
    return [];
  });
}

const farApart = (model, a, b) => centreDistance({ m: geometryOf(model, a).m, z1: a.z, z2: b.z, internal: a.link === 'internal' || b.link === 'internal' });

/* --------------------------------------------------------- how it moves -- */

/** What there has to be between the last tooth of one half and the first of the other, in teeth. */
const REST = 0.25;
const known = new WeakMap();

/**
 * Everything that a gear with missing teeth sets in motion, and how.
 *
 * `error` says why it cannot work, in words. Otherwise it `goes`, and `teeth` is how far it
 * gets from one end to the other, `mid` the time at which it is halfway, `cycle` how many
 * seconds until it all starts again, `beats` how often it turns round and comes back in that,
 * `busy` how much of it it moves and `back` how fast it comes back, next to how fast it went.
 * `runs` are the runs of teeth, in the order they come by, and `walks` is how many teeth it is
 * further on after all of them. `most` is how many teeth there is room for on each gear with
 * `left` teeth, where the bench picks which ones.
 */
export function movesOf(model, layout, speeds) {
  if (!model.nodes.some(missesTeeth)) return [];
  const was = known.get(layout);
  if (was && was.speeds === speeds) return was.moves;
  const rest = anglesAt(model, layout, speeds, 0).angles;
  const moves = groupsOf(model).map((group) => ({ ids: group.ids, swings: swings(group), by: group.pushes.map((p) => p.by.id), on: group.pushes.map((p) => p.on.id), ...moveOf(model, layout, speeds, rest, group) }));
  known.set(layout, { speeds, moves });
  return moves;
}

function moveOf(model, layout, speeds, rest, group) {
  const { pushes, homes, input, home } = group;
  const name = (n) => nameOf(model, n.id);
  const [one, two] = pushes;
  const no = (error, more = {}) => ({ error, goes: home !== input, ...more });
  const slanted = pushes.find((p) => !straight(p.by));
  if (slanted) return no(`${name(slanted.by)} misses teeth, and that only works with straight ones: a slanted tooth never lets go all at once. Choose straight teeth.`);
  const twice = pushes.find((p) => missesTeeth(p.on));
  if (twice) return no(`${name(twice.by)} and ${name(twice.on)} both miss teeth, so most of the time they would not touch at all. Give one of them all of its teeth back.`);
  if (!pushes.some((p) => speeds?.[p.by.id])) return { error: null, goes: false };
  const lost = pushes.find((p) => homes[p.by.id] !== input);
  if (lost) {
    return no(home === input ? `${name(lost.by)} misses teeth, so it cannot be the one that is turned: at the gap it would stop, and never start again. Put the motor on its side.`
      : `${name(lost.by)} misses teeth, and it does not turn steadily itself. This only works for the first gear with missing teeth, seen from the motor.`);
  }
  if (home === input) return no(`${name(one.by)} lets go of ${name(one.on)} at the gap in its teeth, but something else keeps them turning together, so the teeth would run into each other. Take teeth out of the other gear that turns it as well.`);
  if (pushes.length > 2 || (two && !two.back) || one.back) return no(`Too many gears with missing teeth push ${name(one.on)}. One can push it on, or two can push it there and back.`);

  const at = pushes.map(({ by, on }) => {
    const [mine, theirs] = [geometryOf(model, by), geometryOf(model, on)];
    const shape = pushShape(mine, theirs);
    const [here, there] = [layout.positions[by.id], layout.positions[on.id]];
    const [dx, dy] = [there.x - here.x, there.y - here.y];
    const [rate, follows] = [rpmToRadPerSecond(speeds?.[by.id] ?? 0), rpmToRadPerSecond(speeds?.[on.id] ?? 0)];
    const way = Math.sign(rate);
    const inside = theirs.internal || mine.internal;
    // Where they touch, seen from each. In a ring both look the same way: from the ring to the pinion.
    const out = Math.atan2(dy, dx);
    const facing = theirs.internal ? out + Math.PI : out;
    const seen = mine.internal ? out : out + Math.PI;
    const pushesTo = inside ? way : -way;
    return {
      by, on, shape, rate: Math.abs(rate), follows, way, left: mine.cut.left, z: by.z, facing, seen, pushesTo,
      // Where each of its teeth is at the start, from where they touch and the way it turns.
      teeth: mine.cut.teeth.map((k) => ({ k, u: way * (rest[by.id] + mine.cut.turn + (k * TAU) / by.z - facing) })),
      gap: Math.abs(Math.hypot(dx, dy) - shape.a),
      // The middle of its run of teeth from where they touch, the way it turns, at the start.
      middle: way * (rest[by.id] + (mine.cut.from) - facing),
      // One tooth further takes the other this many seconds at the speed of the way there. Its own speed is what it is on the way there.
      tooth: shape.pitchOn / Math.abs(follows), sense: pushesTo * Math.sign(follows),
      // When a tooth of the other is at angle v, and back.
      time: (v) => (seen + pushesTo * v - rest[on.id]) / follows,
      angle: (t) => pushesTo * (rest[on.id] + follows * t - seen),
    };
  });
  const [a, b] = at;
  if (at.some((p) => !(p.rate > 0) || !(Math.abs(p.follows) > 0))) return { error: null, goes: false };
  const apart = at.findIndex((p) => p.gap > 0.01 * p.shape.pitchOn);
  if (apart >= 0) return no(`${name(pushes[apart].by)} does not reach ${name(pushes[apart].on)}, so nothing brings it back. ${apart ? 'The two halves have to be on gears that mesh, and those may not have more teeth than a half and the gear in the middle together.' : ''}`.trim());

  // Where a tooth of the other waits, as a part of the room between two teeth, when it was let go by push `by`.
  const waits = (p, by) => part((p.angle(by.time(by.shape.most)) - p.shape.enter) / p.shape.pitchOn);
  const wait = at.map((p) => waits(p, b ? (p === a ? b : a) : a));
  const reach = at.map((p, i) => (p.shape.most - p.shape.enter) / p.shape.pitchOn - wait[i]);
  const cycle = TAU / a.rate;
  // Does the bench pick the teeth, or did somebody?
  const picks = pushes.every(({ by }) => !by.gone);

  // How many teeth there is room for. The second half has to give back exactly what the first one took.
  const more = b ? Math.round(reach[0] - reach[1]) : 0;
  const free = b && pushes[0].by !== pushes[1].by;
  const between = b ? (free ? Math.PI : Math.min(turn(a.middle - b.middle), turn(b.middle - a.middle))) : Math.PI;
  const [pa, pb] = [a.shape.pitchBy, (b ?? a).shape.pitchBy];
  const room = Math.floor((2 * between - a.shape.half * 2 - (b ?? a).shape.half * 2 - 2 * REST * Math.max(pa, pb) + pa + (1 - more) * pb) / (pa + pb) + 1e-9);
  const most = !picks ? null : { [pushes[0].by.id]: Math.min(room, a.z - 1), ...(free ? { [pushes[1].by.id]: Math.min(room, a.z - 1) + more } : {}) };
  // Where the middle of the second run of teeth has to be, so that the two are half a turn apart.
  const from = free && picks ? ((b.facing - rest[pushes[1].by.id] + b.way * (Math.PI + a.middle)) * 180) / Math.PI : null;
  const facts = { cycle, most, more, from, goes: true, pushes: at, start: 0, error: null };

  if (picks && (room < 1 || (b && room + more < 1))) return no(`There is no room for teeth on both halves of ${name(pushes[0].by)}: the first would still be in when the second comes. Give it more teeth, or make ${name(one.on)} smaller.`, { most, more, from });
  if (b && a.sense === b.sense) return no(`${name(pushes[0].by)} and ${name(pushes[1].by)} push ${name(one.on)} the same way, so nothing brings it back.`, { most, more, from });
  if (b && Math.abs(a.rate - b.rate) > 1e-6 * a.rate) return no(`${name(pushes[0].by)} and ${name(pushes[1].by)} do not turn equally fast, so they do not keep taking turns. Give the gears that join them equally many teeth.`, { most, more, from });

  const runs = at.flatMap((p) => runsOf(p).map((run) => ({ ...run, p, start: turn(p.shape.first - run.u) / p.rate }))).sort((p, q) => p.start - q.start);
  if (!b && !runs.length) return { ...facts, goes: false, error: `${name(one.by)} misses so few teeth in a row that it never lets go of ${name(one.on)}. The teeth just skip a beat, with a knock. ${most ? `Leave at most ${most[one.by.id]} on it.` : 'Take out more of them, side by side.'}` };
  // Two that push opposite ways may not both be in: from the first tooth that comes between the others to the last that leaves.
  const early = (u) => at[0].teeth.some((y) => { const d = turn(u - y.u); return Math.min(d, TAU - d) < a.shape.half + b.shape.half - 1e-6; });
  if (b && b.teeth.some((x) => early(x.u))) {
    // The places on the second gear that never come by while the first one is in.
    const clear = Array.from({ length: b.z }, (_, k) => k).filter((k) => !early(b.teeth[0].u + (b.way * (k - b.teeth[0].k) * TAU) / b.z));
    return no(picks ? `${name(pushes[0].by)} has too many teeth left: the first would still be in when the last ones come. There is room for ${Math.max(1, most[pushes[0].by.id])}.`
      : !free ? `${name(one.by)} has teeth in ${name(one.on)} and in ${name(two.on)} at the same time, and those two turn opposite ways, so it jams. There is room for ${Math.max(1, room)} teeth side by side, and the rest has to go.`
      : `${name(pushes[0].by)} and ${name(pushes[1].by)} both have teeth in ${name(one.on)} at the same time, and they push opposite ways, so it jams. ${clear.length ? `With the teeth ${name(pushes[0].by)} has now, ${name(pushes[1].by)} can only have ${clear.length > 1 ? 'teeth' : 'tooth'} ${teethText(clear)}.` : `There is no room for any on ${name(pushes[1].by)}: take more out of ${name(pushes[0].by)}, side by side.`}`, { most, more, from });
  }

  // Each run finds the other gear where the one before it left it.
  runs.forEach((run, i) => {
    run.wait = waits(run.p, runs.at(i - 1).p);
    run.moves = (run.p.shape.most - run.p.shape.enter) / run.p.shape.pitchOn - run.wait + run.teeth.at(-1);
    run.goes = run.p.sense * run.moves * run.p.tooth;
  });
  const blocked = runs.find(({ p, wait: w }) => w > 1 - (p.shape.enter + p.shape.most) / p.shape.pitchOn + 1e-6);
  if (blocked) return no(`The first tooth of ${name(blocked.p.by)} comes down on top of a tooth of ${name(blocked.p.on)}, and it jams. That depends on how many teeth they have: try one more or one less on ${name(blocked.p.on)}.`, { most, more, from });
  let far = 0;
  const ends = [0, ...runs.map((run) => { run.from = far; far += run.goes; return far; })];
  const [low, high] = [Math.min(...ends), Math.max(...ends)];
  const walks = Math.round(far / a.tooth);
  if (Math.abs(far / a.tooth - walks) < 1e-3) far = walks * a.tooth;

  // The place it starts from, chosen so that the middle of its way is where it is drawn standing still.
  const first = runs[0].p;
  const begin = first.time(first.shape.enter + runs[0].wait * first.shape.pitchOn);
  const start = begin + Math.round((-(low + high) / 2 - begin) / first.tooth) * first.tooth;
  // How long it is on its way: from when it is first touched until it is let go.
  const busy = runs.map(({ p, wait: w, teeth }) => {
    let [lo, hi] = [p.shape.first, p.shape.top];
    for (let k = 0; k < 30; k += 1) { const mid = (lo + hi) / 2; if (p.shape.at(mid) > p.shape.enter + w * p.shape.pitchOn) hi = mid; else lo = mid; }
    return (p.shape.top - lo + teeth.at(-1) * p.shape.pitchBy) / p.rate;
  });
  return {
    ...facts, runs, walks, teeth: (high - low) / a.tooth, start, far, mid: start + (low + high) / 2, seconds: high - low, busy,
    beats: b ? runs.filter((run, i) => run.p.sense !== runs.at(i - 1).p.sense).length / 2 : runs.length, back: b ? b.z / a.z : null,
  };
}

/**
 * The runs of teeth that push, each with where its first tooth is at the start and how far
 * the others are behind that one, in teeth. One missing tooth is not always the end of a run:
 * the one before it can still be pushing when the one after it comes in. None if it never lets go.
 */
function runsOf({ teeth, shape }) {
  const inOrder = [...teeth].sort((p, q) => q.u - p.u);
  const span = shape.top - shape.first;
  const gap = (i) => (inOrder[i].u - (inOrder[i + 1]?.u ?? inOrder[0].u - TAU));
  const last = inOrder.findIndex((_, i) => gap(i) > span);
  if (last < 0) return [];
  const runs = [];
  let u = null;
  for (let n = 1; n <= inOrder.length; n += 1) {
    const i = (last + n) % inOrder.length;
    const own = inOrder[i].u - (last + n >= inOrder.length ? TAU : 0);
    if (u === null) runs.push({ u: (u = own), teeth: [], k: [] });
    runs.at(-1).teeth.push(Math.round((u - own) / shape.pitchBy));
    runs.at(-1).k.push(inOrder[i].k);
    if (gap(i) > span) u = null;
  }
  return runs;
}

/** Where what it moves is at time `t` of the clock: a time of its own, which way it goes, and how much of that time is from walking on. */
export function standing(move, t) {
  const { runs, start, cycle, far } = move;
  if (move.error) return { t: 0, way: 0, walked: 0 };
  const since = t - runs[0].start;
  const turns = Math.floor(since / cycle);
  const now = since - turns * cycle + runs[0].start;
  const run = runs.findLast((r) => r.start <= now + 1e-12) ?? runs[0];
  const { p } = run;
  const gone = pushed(p.shape, run.teeth, p.shape.first + (now - run.start) * p.rate, p.shape.enter + run.wait * p.shape.pitchOn) / p.shape.pitchOn;
  const walked = turns * far;
  return { t: start + walked + run.from + p.sense * gone * p.tooth, way: gone > 1e-9 && gone < run.moves - 1e-9 ? p.sense : 0, walked };
}

/** How far anything in it turns in one go, in turns. */
export const turnsPerMove = (move, rpm) => (Math.abs(rpm) / 60) * move.seconds;
/** The move a gear is part of, if any. */
export const moveOn = (moves, id) => moves.find((m) => m.ids.includes(String(id ?? '').split('.')[0])) ?? null;

/* ------------------------------------------------ keeping it all fitting -- */

/**
 * After every edit: whatever follows from the rest. The ring that comes back to the shaft of
 * its gear, the teeth and the place of the second half, no more teeth than there is room for,
 * and racks exactly as long as they are moved, by missing teeth or by a servo.
 */
export const settleHalves = (model) => settleServo(settleTeeth(settleShapes(model)));

function settleTeeth(model) {
  if (!model.nodes.some((n) => n.left || n.gone || n.also || n.from)) return model;
  const next = JSON.parse(JSON.stringify(model));
  for (const n of next.nodes) {
    // Fewer teeth than are left: some have to be missing still. Only `setLeft` gives all of them back.
    if (n.gone) { delete n.left; n.gone = n.gone.filter((k) => k < n.z); if (n.gone.length >= n.z) n.gone.shift(); }
    if (n.left >= n.z) n.left = n.z - 1;
    if (!missesTeeth(n) || !canMiss(next, n)) for (const key of ['left', 'gone', 'from']) delete n[key];
    if (n.also && (!canMiss(next, n) || n.also === n.id || nodeById(next, n.also)?.kind !== 'gear')) delete n.also;
    const inner = missesTeeth(n) && n.link === 'internal' && nodeById(next, n.over);
    if (inner && missesTeeth(inner) && inner.link === 'mesh' && inner.parent === n.parent) n.z = inner.z + 2 * nodeById(next, n.parent).z;
  }
  const look = () => { const layout = layoutTrain(next); const result = solveTrain(next); return { layout, result, moves: movesOf(next, layout, result.speeds) }; };
  let { layout, result, moves } = look();
  for (const move of moves.filter((m) => m.most)) {
    const [one, two] = move.by.map((id) => nodeById(next, id));
    const room = Math.max(1, move.most[one.id]);
    if (move.swings) one.left = Math.max(1, 1 - move.more, Math.min(one.left, room));
    if (!two || two === one) continue;
    two.left = one.left + move.more;
    two.from = tidyAngle(move.from);
  }
  for (const { id } of closingOf(next)) {
    const node = nodeById(next, id);
    const [p, q] = [layout.positions[node.parent], layout.positions[id]];
    node.angle = Math.round((Math.atan2(q.y - p.y, q.x - p.x) * 1800) / Math.PI) / 10;
  }
  if (next.racks) {
    ({ result, moves } = look());
    for (const rack of racksOf(next)) {
      const move = moveOn(moves, rack.parent);
      if (!move?.swings || !move.seconds) continue;
      const travel = turnsPerMove(move, result.speeds[rack.parent]) * rackSpec(next, rack).perTurn;
      Object.assign(next, updateRack(next, rack.id, { travel: Math.max(TRAVEL[0], Math.ceil(travel * 1000 - 1e-3) / 1000) }));
    }
  }
  return next;
}
const tidyAngle = (degrees) => Math.round((((degrees + 180) % 360 + 360) % 360 - 180) * 1e5) / 1e5;

/** What brings the same gear back as this one pushes, and this one. */
const swingWith = (model, id) => movesOf(model, layoutTrain(model), solveTrain(model).speeds).find((m) => m.swings && m.by.includes(id));

/** Leave this many teeth on a gear, side by side, or all of them. Its other half follows. */
export function setLeft(model, id, left) {
  const all = { left: undefined, gone: undefined, from: undefined };
  const move = swingWith(model, id);
  if (!move) return updateNode(model, id, left > 0 && left < nodeById(model, id).z ? { ...all, left, from: middleOf(model, id) } : all);
  const next = [...new Set(move.by)].reduce((m, by) => updateNode(m, by, { ...all, left: teethOf(nodeById(model, by)).length, from: middleOf(model, by) }), model);
  return updateNode(next, move.by[0], { left: Math.max(1, left - (id === move.by[0] ? 0 : move.more)) });
}
/** Where the middle of its teeth is, in degrees: straight across from the middle of its widest gap. */
function middleOf(model, id) {
  const node = nodeById(model, id);
  if (!node.gone) return node.from;
  const teeth = teethOf(node);
  const gaps = teeth.map((k, i) => ({ to: i + 1 < teeth.length ? teeth[i + 1] : teeth[0] + node.z, wide: (i + 1 < teeth.length ? teeth[i + 1] : teeth[0] + node.z) - k }));
  const { to, wide } = gaps.reduce((a, b) => (b.wide > a.wide ? b : a));
  return tidyAngle((node.from || 0) + ((to + (node.z - wide) / 2) * 360) / node.z);
}

/**
 * Take exactly these teeth out of a gear, counted from 0, and put the others back. From then on
 * the teeth are somebody's own choice, so those of its other half stay where they are now too.
 */
export function setGone(model, id, gone) {
  const { z } = nodeById(model, id);
  const list = [...new Set(gone)].filter((k) => Number.isInteger(k) && k >= 0 && k < z).sort((a, b) => a - b);
  if (list.length >= z) return model;
  const next = [...new Set([id, ...(swingWith(model, id)?.by ?? [])])].reduce((m, each) => {
    const n = nodeById(m, each);
    if (!missesTeeth(n) || n.gone) return m;
    return updateNode(m, each, { left: undefined, gone: Array.from({ length: n.z - n.left }, (_, k) => n.left + k), from: tidyAngle((geometryOf(m, n).cut.turn * 180) / Math.PI) || undefined });
  }, model);
  return updateNode(next, id, list.length ? { gone: list } : { gone: undefined, from: undefined });
}

/** The numbers of some teeth, as you would write them down: "1, 7–18". The first tooth is 1. */
export function teethText(teeth) {
  const out = [];
  for (const k of teeth) if (out.length && out.at(-1)[1] === k - 1) out.at(-1)[1] = k; else out.push([k, k]);
  return out.map(([p, q]) => (p === q ? `${p + 1}` : `${p + 1}–${q + 1}`)).join(', ');
}
/** And back again: the teeth somebody wrote down, counted from 0, or null if it is not a list of teeth of this gear. */
export function teethFrom(text, z) {
  const out = new Set();
  for (const bit of String(text).split(/[,;]|\band\b/).map((s) => s.trim()).filter(Boolean)) {
    const [, p, q = p] = bit.match(/^(\d{1,4})(?:\s*(?:-|–|to)\s*(\d{1,4}))?$/) ?? [];
    if (!p || p < 1 || q < 1 || p > z || q > z) return null;
    // "17–2" goes on past the last tooth, round to the first ones.
    for (let k = Number(p); ; k = (k % z) + 1) { out.add(k - 1); if (k === Number(q)) break; }
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * The gears that this one could push as well as the one it already meshes with, once it misses teeth:
 * those the shafts can be swung to so that they touch. `side` is the side of its neighbour it
 * has to be on for that, as they have to be beside each other and not one above the other.
 */
export function alsoReach(model, id) {
  const by = nodeById(model, id);
  if (!canMiss(model, by) || !straight(by)) return [];
  const touches = (on) => (MESH.includes(by.link) && by.parent === on.id) || (MESH.includes(on.link) && on.parent === id);
  const own = geometryOf(model, by);
  return model.nodes.filter((on) => on.kind === 'gear' && on !== by && !isWheel(on) && on.link !== 'tension' && on.link !== 'internal' && !missesTeeth(on)
    && !touches(on) && shaftIdOf(model, on.id) !== shaftIdOf(model, id) && Math.abs(geometryOf(model, on).m - own.m) < 1e-9).flatMap((on) => {
    for (const side of by.link === 'shaft' ? [by.side, by.side === 'below' ? undefined : 'below'] : [by.side]) {
      const next = updateNode(model, id, { also: on.id, side });
      if (!closingOf(next).some((c) => c.by === id)) return [];
      const layout = layoutTrain(next);
      const [p, q] = [layout.positions[id], layout.positions[on.id]];
      if (layout.planes[id] === layout.planes[on.id] && Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - farApart(next, nodeById(next, id), on)) < 0.01 * own.m) return [{ id: on.id, side }];
    }
    return [];
  });
}

/* ------------------------------------------------------- the three ways -- */

/** The way a train goes back and forth, if it does by missing teeth, and which gears are part of that. */
export function wayOf(model) {
  const group = groupsOf(model).find(swings);
  if (!group) return null;
  const [one, two] = group.pushes;
  const way = one.by === two.by ? 'ring' : two.by.link === 'internal' ? 'both' : 'pair';
  const halves = [...new Set([one.by.id, two.by.id])];
  // The full gears that join the halves are on their shafts.
  const full = way !== 'pair' ? [] : model.nodes.filter((n) => !halves.includes(n.id) && halves.some((id) => shaftIdOf(model, id) === shaftIdOf(model, n.id))
    && model.nodes.some((o) => o.link === 'mesh' && ((o === n && halves.some((id) => shaftIdOf(model, id) === shaftIdOf(model, o.parent))) || (o.parent === n.id && halves.some((id) => shaftIdOf(model, id) === shaftIdOf(model, o.id)))))).map((n) => n.id);
  return { way, middle: one.on.id, second: two.on.id !== one.on.id ? two.on.id : null, halves, full };
}

/** Teeth that work well together, the smallest first: they let go and find a gap with room to spare on both sides. */
const SIZES = {
  // half, middle, full
  pair: [[18, 18, 25], [20, 20, 30], [20, 21, 25], [18, 25, 27], [24, 22, 27], [24, 20, 33]],
  // each of the two, ring
  ring: [[18, 40], [20, 44], [24, 52]],
  // inner gear, middle
  both: [[19, 19], [20, 19], [24, 21], [28, 23]],
};
/** Where the rest of it goes, seen from the gear that it moves. */
const PLACES = [90, -90, 0, 180, 45, 135, -45, -135];

/** Where the train is turned moves from one shaft to another: which side it sticks out of the box, and the motor if it has one. */
function moveInput(model, from, to, side) {
  const { motor, exit, ...rest } = model.shafts?.[from] ?? {};
  return { ...model, shafts: { ...model.shafts, [from]: rest, [to]: { ...model.shafts?.[to], exit: side ?? exit ?? 'top', ...(motor ? { motor } : {}) } } };
}

/**
 * Put one of the ways between the motor and the gear it turns, so that the gear goes back and
 * forth and the motor does not have to. It is hung on that gear's shaft and the motor moves
 * to the far end of it. `faults` counts what is wrong with a train; the first size and place
 * with nothing new wrong is taken, or else the one with the least.
 */
export function addWay(model, way, faults) {
  const body = Object.entries(model.drives ?? {}).find(([, rpm]) => Number(rpm));
  if (!body || !Object.hasOwn(WAYS, way) || wayOf(model)) return model;
  let best = null;
  const least = faults(model);
  for (const between of way === 'pair' ? [true, false] : [false]) for (const sizes of SIZES[way]) for (const angle of PLACES) {
    const next = settleHalves(build(model, way, body[0], sizes, angle, between));
    const wrong = faults(next);
    if (!best || wrong < best.wrong) best = { next, wrong };
    if (best.wrong <= least) return best.next;
  }
  return best.next;
}

function build(model, way, body, sizes, angle, between) {
  const [start, member] = body.split('.');
  const from = nodeById(model, start);
  // Straight teeth of its own, as big as those of the gear it moves.
  const m = from.kind === 'gear' && !isWheel(from) && from.m ? { m: from.m } : {};
  let next = model;
  // `way`: the bench put it there, so it goes again with the rest.
  const put = (parent, link, z, name, more = {}) => {
    const added = addGear(next, parent, link, { z, name, ...(member ? { parentMember: member } : {}), ...m });
    next = added.model;
    const { helix, betaDeg, groove, grooveW, chain, belt, beltW, same, ...node } = nodeById(next, added.id);
    // One shaft has one kind of hole in all of its gears.
    const like = parent === start && link === 'shaft' && from.kind === 'gear' && from.fix ? { fix: from.fix } : {};
    next = { ...next, nodes: next.nodes.map((n) => (n.id === added.id ? { ...node, ...like, ...more, way: 1 } : n)) };
    return added.id;
  };
  let input;
  if (way === 'pair') {
    const [half, middle, full] = sizes;
    const open = (Math.asin(Math.min(1, full / (half + middle))) * 180) / Math.PI;
    // The full gears go in between if there is room, so that the half ones are the ones you see. They are beside the shaft of the middle gear.
    const on = put(start, 'shaft', middle, 'Turned gear', between ? { skip: 1 } : {});
    const one = put(on, 'mesh', half, 'Half gear 1', { angle: angle - open, left: 1 });
    input = put(one, 'shaft', full, 'Full gear 1', between ? { side: 'below' } : {});
    const other = put(input, 'mesh', full, 'Full gear 2', { angle: angle + 90 });
    put(other, 'shaft', half, 'Half gear 2', { ...(between ? {} : { side: 'below' }), left: 1, also: on });
  } else if (way === 'ring') {
    const [each, ring] = sizes;
    const on = put(start, 'shaft', each, 'Turned gear 1');
    input = put(on, 'internal', ring, 'Half ring', { angle, left: 1 });
    const second = put(on, 'mesh', each, 'Turned gear 2', { angle: angle + 45 });
    next = updateNode(next, input, { also: second });
  } else {
    const [inner, middle] = sizes;
    const on = put(start, 'shaft', middle, 'Turned gear');
    input = put(on, 'mesh', inner, 'Half gear', { angle, left: 1 });
    put(on, 'internal', inner + 2 * middle, 'Half ring', { angle, left: 1, over: input });
  }
  // As many teeth as there is room for: more than that is taken back.
  next = { ...next, nodes: next.nodes.map((n) => (n.left ? { ...n, left: n.z - 1 } : n)) };
  // It all goes behind the gear it moves, and a ring is closed on the side it is held at, so the motor goes at the far end.
  const shaft = shaftIdOf(next, body);
  next = moveInput(setSoleDrive(next, input), shaft, shaftIdOf(next, input), 'bottom');
  // What comes in two is the same gear twice, so that changing one changes the other.
  const { middle, second, halves, full } = wayOf(next);
  for (const [a, b] of [way === 'pair' ? halves : [], full, second ? [middle, second] : []]) {
    if (b) next = updateNode(updateNode(next, a, { same: freshWord(next) }), b, { same: freshWord(next) });
  }
  return next;
}

/** Take the whole thing off again. The motor goes back to the gear that it moved. */
export function removeWay(model) {
  const found = wayOf(model);
  if (!found) return model;
  const middle = nodeById(model, found.middle);
  const input = inputOf(model);
  const was = shaftIdOf(model, input);
  const own = [...found.halves, ...found.full, found.second].filter(Boolean);
  // What hangs on the gear in the middle by its teeth goes, and so does that gear if nothing else is on it.
  let next = model;
  const place = middle.parent && middle.link === 'shaft' && childrenOf(model, middle.id).every((n) => own.includes(n.id)) && !racksOn(model, middle.id).length ? middle.parent : middle.id;
  next = moveInput(next, was, shaftIdOf(next, place));
  next = setSoleDrive(next, parentBody(model, middle, place));
  if (place !== middle.id) return removeNode(next, middle.id);
  for (const id of own) next = removeNode(next, id);
  return next;
}
/** The part of what a gear hangs on that it turns with: a gear, or one shaft of a planetary set. */
const parentBody = (model, node, place) => (place === node.id || nodeById(model, place).kind === 'gear' ? place : `${place}.${node.parentMember ?? 'carrier'}`);

/* -------------------------------------------------------- what to say -- */

const round = (v, n = 2) => Number(v.toFixed(n));

/** How to put it together so that the teeth take turns. The report says the same. */
export function lineUp(model, { way, halves: [first, second], middle }) {
  const [a, b, on] = [first, second, middle].map((id) => nameOf(model, id));
  const turn = ` Turn it round once by hand before the motor does. If a tooth comes down on top of another, turn ${on} a little.`;
  if (way !== 'ring' && [first, second].some((id) => nodeById(model, id).gone)) {
    return `The teeth of ${a} have to stand to those of ${b} as they do in the first drawing${way === 'both' ? ', so fix the two to each other like that' : ''}.${turn}`;
  }
  return ({
    pair: `When the middle of the teeth of ${a} is at ${on}, the middle of the teeth of ${b} has to point straight away from it.`,
    both: `The teeth of ${b} are on the other side from those of ${a}. The two are one part, so fix them to each other like that.`,
    ring: 'There is nothing to line up: the ring finds both gears by itself.',
  })[way] + turn;
}

/** What is wrong with it, or what it does, for the list under the drawing. */
export function halvesProblems(model, layout, result) {
  const out = [];
  for (const n of model.nodes.filter((x) => x.also && !missesTeeth(x))) {
    out.push({ level: 'error', nodeId: n.id, hits: [n.id, n.also], text: `${nameOf(model, n.id)} also turns ${nameOf(model, n.also)}, which something else turns already. With all of its teeth they lock. Take some out, under Missing teeth.` });
  }
  for (const n of model.nodes.filter((x) => missesTeeth(x) && straight(x) && !pushesOf(model).some((p) => p.by === x))) {
    out.push({ level: 'info', nodeId: n.id, text: `${nameOf(model, n.id)} misses teeth, and no gear runs on the ones that are left.` });
  }
  for (const move of movesOf(model, layout, result.speeds)) {
    const [on, by] = [nameOf(model, move.on[0]), nameOf(model, move.by[0])];
    if (move.error) { out.push({ level: 'error', nodeId: move.by[0], hits: [...new Set([...move.by, ...move.on])], text: move.error }); continue; }
    if (!move.seconds) continue;
    const turns = turnsPerMove(move, result.speeds[move.on[0]]);
    const per = round(60 / move.cycle, 1);
    if (move.swings) {
      if (move.walks) {
        const [there, back] = [...new Set(move.by)].map((id) => nameOf(model, id));
        const [n, far] = [Math.abs(move.walks), move.walks * move.pushes[0].sense > 0];
        const racks = racksOf(model).filter((r) => move.ids.includes(r.parent)).map((r) => r.name);
        out.push({ level: racks.length ? 'error' : 'warn', nodeId: move.on[0], text: `${on} does not come back to where it was: it ends up ${n} ${n > 1 ? 'teeth' : 'tooth'} ${far ? 'further on' : 'further back'} every time${racks.length ? `, so ${racks.join(' and ')} would run off the end` : ''}. ${back ? `Leave ${n} ${far ? 'more' : 'fewer'} on ${back}, or ${n} ${far ? 'fewer' : 'more'} on ${there}.` : 'Try one tooth more or one less.'}` });
        continue;
      }
      out.push({ level: 'info', nodeId: move.on[0], text: `The motor keeps turning one way. ${on} goes ${round(turns)} of a turn there and back, ${round(per * move.beats, 1)} times a minute. It turns round with a knock and nothing holds it for a moment, so keep it slow and light.` });
      continue;
    }
    out.push({ level: 'info', nodeId: move.on[0], text: `${by} misses teeth, so ${on} goes in ${move.beats > 1 ? `${move.beats} steps, together` : 'steps of'} ${round(turns)} of a turn, ${per} times a minute, and stands still for ${Math.round((1 - move.busy.reduce((sum, t) => sum + t, 0) / move.cycle) * 100)}% of the time. Nothing holds it then.` });
    for (const rack of racksOf(model).filter((r) => move.ids.includes(r.parent))) {
      out.push({ level: 'warn', nodeId: move.on[0], text: `${by} only ever pushes ${rack.name} one way, so it would run off its end. A second gear with missing teeth can bring it back: see Back and forth.` });
    }
  }
  return out;
}
