/**
 * A belt or a chain as the one closed line it is, and the loose wheels that keep
 * it tight. Pure.
 *
 * Between two wheels the shafts can stand anywhere, but a chain only comes in
 * whole links and a belt in whole teeth, so it is nearly always a little too
 * long. A tensioner is a wheel that carries no load and pushes one run of it
 * sideways until the extra has gone.
 *
 * So a tensioner is not placed by its coordinates. It is on a run, some way
 * along it, pushed in by so much, and it cannot be anywhere the chain is not.
 * How far it is pushed settles by itself at the nearest place where the chain is
 * tight with whole links. That is why nothing here ever says "too loose" for a
 * tensioner that has room to move.
 */

import { CHAINS } from './sprocket.js';
import { BELTS, beltWidthOf } from './pulley.js';
import { chainEnds, nodeById, geometryOf, gearSpec, sprocketsBeside, stepsFromInput, addGear, rowOf } from './train.js';

const TAU = Math.PI * 2;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export const isLoop = (node) => node?.link === 'belt' || node?.link === 'chain';
export const tensionersOn = (model, id) => model.nodes.filter((n) => n.link === 'tension' && n.parent === id);

/** The belt or chain a wheel is on or could be, as the gear that carries it. */
export function loopFor(model, id) {
  const node = nodeById(model, id);
  if (!node || node.kind !== 'gear') return null;
  if (isLoop(node)) return node;
  if (node.link === 'tension') return nodeById(model, node.parent);
  const beside = new Set([id, ...(node.chain ? sprocketsBeside(model, id).map((n) => n.id) : [])]);
  return model.nodes.find((n) => isLoop(n) && (beside.has(n.parent) || beside.has(n.id))) ?? null;
}

/**
 * Once round a list of wheels, the way a chain would go. `s` is 1 for a wheel
 * inside the loop, which it goes round anticlockwise, and −1 for one that pushes
 * from outside. `round` is how much of it one radian uses up.
 */
export function pathRound(wheels) {
  const runs = wheels.map((a, i) => {
    const b = wheels[(i + 1) % wheels.length];
    const away = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;       // two in one place is wrong, but not a crash
    const lean = Math.asin(clamp((b.s * b.r - a.s * a.r) / away, -1, 1));
    const at = Math.atan2(b.y - a.y, b.x - a.x) - lean;
    const touch = (w) => ({ x: w.x + w.s * w.r * Math.sin(at), y: w.y - w.s * w.r * Math.cos(at) });
    return { at, from: touch(a), to: touch(b), length: away * Math.cos(lean) };
  });
  const arcs = wheels.map((w, i) => {
    const into = runs[(i + wheels.length - 1) % wheels.length].at;
    const turn = (((w.s * (runs[i].at - into)) % TAU) + TAU) % TAU;
    return { ...w, into, out: runs[i].at, sweep: TAU - turn < 1e-6 ? 0 : turn };
  });
  return { runs, arcs, length: runs.reduce((sum, r) => sum + r.length, 0) + arcs.reduce((sum, w) => sum + w.sweep * (w.round ?? w.r), 0) };
}

/** Points along it, each with the way that faces out of the loop. */
export const pointsOn = ({ arcs }) => arcs.flatMap((w) => {
  const n = Math.ceil(w.sweep / 0.1);
  return Array.from({ length: n + 1 }, (_, i) => {
    const at = w.into + (n ? (w.s * w.sweep * i) / n : 0);
    const [nx, ny] = [Math.sin(at), -Math.cos(at)];
    return { x: w.x + w.s * w.r * nx, y: w.y + w.s * w.r * ny, nx, ny };
  });
});

/** Every belt and chain as the band it is: where it is on the wheels at its ends, its points, how thick and how wide. */
export function bandsOf(model, { gears, loops }) {
  return model.nodes.filter(isLoop).flatMap((node) => {
    const [a, b] = chainEnds(model, node).map((n) => gears.find((g) => g.id === n.id));
    if (!a?.geometry || !b?.geometry || !loops[node.id]) return [];
    const chain = CHAINS[node.chain];
    const belt = BELTS[node.belt];
    const size = belt ? { thick: belt.back, width: beltWidthOf(node) } : chain ? { thick: chain.roller * 0.9, width: chain.gap * 1.7 } : { thick: Math.max(1, a.geometry.m), width: Math.min(a.rowWidth, b.rowWidth) * 0.9 };
    return [{ node, ends: [a, b].map((g) => ({ x: g.x, y: g.y, z: g.rows[rowOf(model, node, g.id)] })), size, points: pointsOn(loops[node.id]), name: chain ? `${chain.label} chain` : belt ? `${belt.label} belt` : 'Toothed belt' }];
  });
}

/**
 * The loop one belt or chain makes, and where its tensioners stand on it.
 *
 * ponytail: with several tensioners the last one takes up the slack and the
 * others stay where they were put. That is one unknown instead of many, and it
 * is also how it is done by hand.
 */
export function loopOf(model, node, positions) {
  const [front, rear] = chainEnds(model, node);
  const chain = CHAINS[node.chain];
  const pitch = chain ? chain.p : Math.PI * gearSpec(model, front).m;
  const step = chain ? 2 : 1;                                 // a chain is joined by pairs of links
  const thick = chain ? chain.roller * 1.4 : pitch * 0.6;
  const list = tensionersOn(model, node.id);
  const wheel = (n) => { const { r, ra, reach } = geometryOf(model, n); return { id: n.id, r, ra: reach ?? ra, round: chain ? (n.z * pitch) / TAU : r }; };
  const own = new Map(list.map((t) => [t.id, { ...wheel(t), s: t.inside ? 1 : -1 }]));

  /** Put the tensioners on the runs between two wheels, pushed in this far. */
  const lay = (a, b, pushes) => {
    const [A, B] = [a, b].map((n) => ({ ...wheel(n), ...positions[n.id], s: 1 }));
    const [out, back] = pathRound([A, B]).runs;
    const placed = list.map((t) => {
      const [run, other] = t.run === 1 ? [back, out] : [out, back];
      // Both runs are measured from the first wheel, whichever way the chain goes.
      const [from, to] = t.run === 1 ? [run.to, run.from] : [run.from, run.to];
      const dir = { x: Math.sin(run.at), y: -Math.cos(run.at) };
      const w = own.get(t.id);
      const least = pitch / 2;
      // It may not run into the wheels at the ends. From outside that decides how
      // near it can come, and how deep; from inside, how far out it has to be.
      const near = (end) => end.ra + w.ra + thick;
      const beside = (end) => Math.sqrt(Math.max(0, near(end) ** 2 - (end.r + w.r - least) ** 2)) / run.length;
      const [low, high] = w.s < 0 && beside(A) + beside(B) < 1 ? [beside(A), 1 - beside(B)] : w.s < 0 ? [0.5, 0.5] : [0.05, 0.95];
      const along = clamp(t.along ?? 0.5, low, high);
      const depth = (end, part) => Math.sqrt(Math.max(0, near(end) ** 2 - (part * run.length) ** 2));
      const ends = [[A, along], [B, 1 - along]];
      const p = { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along };
      const gap = Math.abs((p.x - other.from.x) * Math.sin(other.at) - (p.y - other.from.y) * Math.cos(other.at));
      const first = w.s < 0 ? least : Math.max(least, ...ends.map(([end, part]) => (depth(end, part) ? depth(end, part) + w.r - end.r : 0)));
      const most = Math.max(first, w.s > 0 ? run.length / 2 : Math.min(gap - thick, ...ends.map(([end, part]) => (depth(end, part) ? end.r + w.r - depth(end, part) : Infinity))));
      const push = clamp(pushes[t.id] ?? t.push ?? run.length * 0.12, first, most);
      const reach = w.s * (push - w.r);
      return { ...w, x: p.x + dir.x * reach, y: p.y + dir.y * reach, run: t.run === 1 ? 1 : -1, along, low, high, dir, push, least: first, most, from, to };
    });
    let wheels = [A, ...placed.filter((t) => t.run < 0).sort((p, q) => p.along - q.along), B, ...placed.filter((t) => t.run > 0).sort((p, q) => q.along - p.along)];
    let path = pathRound(wheels);
    // One that is not touched would have to bend the chain backwards. Leave it out.
    for (let off; (off = path.arcs.find((w) => w.run && w.sweep > Math.PI * 1.5));) {
      wheels = wheels.filter((w) => w.id !== off.id);
      path = pathRound(wheels);
    }
    return { placed, path };
  };

  const last = list[list.length - 1];
  let laid = lay(front, rear, {});
  let count = null;
  let loose = 0;
  if (last) {
    // It has to be long enough for the biggest pair it can be shifted to.
    const most = (n) => (chain ? sprocketsBeside(model, n.id).reduce((p, q) => (q.z > p.z ? q : p), n) : n);
    const big = [most(front), most(rear)];
    const long = (pair, push) => lay(...pair, { [last.id]: push }).path.length / pitch / step;
    const wanted = lay(...big, {}).placed.find((t) => t.id === last.id);
    const few = Math.ceil(long(big, wanted.least) - 1e-9);
    count = Math.max(few, Math.min(Math.round(long(big, wanted.push)), Math.floor(long(big, wanted.most) + 1e-9)));
    const now = laid.placed.find((t) => t.id === last.id);
    let [low, high] = [now.least, now.most];
    for (let i = 0; i < 40; i += 1) {
      const middle = (low + high) / 2;
      if (long([front, rear], middle) < count) low = middle; else high = middle;
    }
    laid = lay(front, rear, { [last.id]: high });
    count *= step;
    loose = Math.max(0, count * pitch - laid.path.length);
    if (loose < 0.01) loose = 0;
  }

  const { placed, path } = laid;
  const tensioners = Object.fromEntries(placed.map((t) => {
    const arc = path.arcs.find((w) => w.id === t.id);
    return [t.id, { ...t, takesUp: t.id === last.id, teeth: arc ? (arc.sweep * arc.round) / pitch : 0, bend: arc ?? null }];
  }));
  return { id: node.id, front: front.id, rear: rear.id, pitch, thick, count, loose, tensioners, ...path };
}

/** What to write down for a tensioner that is held at a point. */
export function slideTo(spot, point) {
  const { from, to, dir, s, r, least, most, low, high } = spot;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy), low, high);
  const out = (point.x - from.x - dx * along) * dir.x + (point.y - from.y - dy * along) * dir.y;
  return { along: Math.round(along * 100) / 100, push: Math.round(clamp(r + s * out, least, most) * 10) / 10 };
}

/**
 * Which run is being pulled: 1, −1, or 0 when nothing turns. The wheel that
 * drives pulls the chain in, so it is the run on its way to that one.
 */
export function tightRun(model, node, speeds) {
  const [front, rear] = chainEnds(model, node);
  const steps = stepsFromInput(model);
  return Math.sign(speeds?.[front.id] || 0) * ((steps[front.id] ?? 0) <= (steps[rear.id] ?? 0) ? 1 : -1);
}

/** Put another one on, on the loose run and where there is room for it. */
export function addTensioner(model, id, speeds) {
  const node = loopFor(model, id);
  if (!node) return { model, id };
  const loose = -(tightRun(model, node, speeds) || 1);
  const others = tensionersOn(model, node.id);
  const [run, along] = [loose, -loose].flatMap((r) => [0.5, 0.25, 0.75].map((t) => [r, t]))
    .find(([r, t]) => others.every((o) => o.run !== r || Math.abs(o.along - t) > 0.1)) ?? [loose, 0.5];
  const n = model.nodes.filter((t) => t.link === 'tension').length;
  return addGear(model, node.id, 'tension', { z: node.chain ? 13 : 18, run, along, name: n ? `Tensioner ${n + 1}` : 'Tensioner' });
}

export function tensionerProblems(model, layout, result) {
  return Object.values(layout.loops ?? {}).flatMap((loop) => {
    const what = nodeById(model, loop.id).link;
    const tight = tightRun(model, nodeById(model, loop.id), result?.speeds);
    return Object.values(loop.tensioners).flatMap((t) => {
      const { name } = nodeById(model, t.id);
      if (!t.bend) return [{ level: 'warn', text: `${name} does not touch the ${what}: another tensioner holds it away. Move them further apart.` }];
      return [
        t.takesUp && loop.loose ? { level: 'warn', text: `${name} is pushed in as far as it will go and the ${what} is still ${Math.ceil(loop.loose)} mm too long. Move it nearer the middle of the run, add another, or move the shafts further apart.` } : null,
        tight && t.run === tight ? { level: 'info', text: `${name} is on the run that is being pulled, so it carries nearly the full pull. Put it on the other run, where the ${what} hangs loose.` } : null,
      ].filter(Boolean);
    });
  });
}
