/**
 * Where every gear physically sits. Pure.
 *
 * Positions are not stored — they are *derived*. A gear's centre follows from
 * its parent's centre, the two tooth counts and one angle, because that is the
 * only place two meshing gears can be: a = m·(z₁ + z₂)/2 and nothing else will
 * do. Storing coordinates instead would let the picture drift away from the
 * arithmetic, which is exactly the confusion this app exists to remove.
 *
 * So the user drags a gear *around* its parent rather than away from it. The
 * angle is theirs; the distance is physics.
 *
 * Coordinates are millimetres, maths convention: x right, y up.
 */

import { rimRadius } from './involute.js';
import { isLoop, loopOf } from './loop.js';
import { racksOf, placeRack } from './rack.js';
import { ringMount } from './stages.js';
import { closingOf } from './halves.js';
import { fold } from './corner.js';
import { geometryOf, gearSpec, meshApart, planetarySpec, nodeById, shaftIdOf, hostOf, sprocketsBeside, subtree, updateNode, rowsOf, rowOf, sideOf, hasCorner, wheelsOn, widthOf, turnsCorner } from './train.js';

const DEG = Math.PI / 180;

/** The natural centre distance for a belt: far enough to be worth a belt. */
export function defaultBeltDistance(parentGeometry, childGeometry) {
  const minimum = (parentGeometry.reach ?? parentGeometry.ra) + (childGeometry.reach ?? childGeometry.ra) + 2 * parentGeometry.m;
  return Math.max(minimum, 2 * (parentGeometry.r + childGeometry.r));
}

/** How far a child sits from its parent, for each kind of link. */
export function linkDistance(model, node) {
  const parent = nodeById(model, node.parent);
  if (!parent || !node.link || node.link === 'shaft') return 0;
  if (parent.kind === 'planetary' || node.kind === 'planetary') return 0;

  const parentGeometry = geometryOf(model, parent);
  const childGeometry = geometryOf(model, node);
  const m = gearSpec(model, parent).m;

  if (node.link === 'belt' || node.link === 'chain') {
    const wanted = Number(node.distance);
    // A chain has to clear every sprocket on both shafts, whichever pair it is on.
    const most = (n, own) => Math.max(own.reach ?? own.ra, ...(n.chain ? sprocketsBeside(model, n.id).map((s) => geometryOf(model, s).ra) : []));
    const minimum = most(parent, parentGeometry) + most(node, childGeometry) + 2 * m;
    if (Number.isFinite(wanted) && wanted > 0) return Math.max(minimum, wanted);
    // Until somebody says how far, a pulley starts clear of every gear beside the one it hangs on, or its shaft would run through them.
    const beside = node.belt ? model.nodes.filter((n) => n.kind === 'gear' && shaftIdOf(model, n.id) === shaftIdOf(model, parent.id)).map((n) => outerRadius(model, n)) : [];
    return Math.max(minimum, defaultBeltDistance(parentGeometry, childGeometry), ...beside.map((r) => r + most(node, childGeometry) + 2 * m));
  }
  return meshApart(model, parent, node);
}

/** The radius the node takes up on the drawing, teeth and rim included. */
export function outerRadius(model, node) {
  if (node.kind === 'planetary') {
    const spec = planetarySpec(model, node);
    return rimRadius({ rf: (spec.m * spec.zRing) / 2 + 1.25 * spec.m, m: spec.m, rim: ringMount(model, node)?.rim });
  }
  const geometry = geometryOf(model, node);
  return geometry.internal ? rimRadius(geometry) : geometry.reach ?? geometry.ra;
}

/**
 * Which axial plane a node sits in.
 *
 * This is the part a flat drawing hides. Two gears on one shaft are *not* in
 * the same plane — they sit side by side along the shaft — which is exactly why
 * a compound train works at all. Drawn from above they appear to overlap, and
 * they are perfectly happy: they never touch. Gears that mesh, by contrast,
 * must share a plane.
 *
 * So a shaft link steps to the next plane and every other link stays put, and
 * the overlap check only ever compares gears in the same plane.
 *
 * A wheel with two belts is in two planes at once: this one and the next, a row of
 * teeth in each. The second belt, and the wheel at the far end of it, are in the next.
 */
export function planeOf(model, node, planes) {
  if (!node.parent) return 0;
  const parentPlane = planes[node.parent] ?? 0;
  if (node.link !== 'shaft') return parentPlane + rowOf(model, node, node.parent);
  // `skip` leaves the place in between free, for gears that sit beside this shaft and not on it.
  return parentPlane + (node.side === 'below' ? -rowsOf(model, node) - (node.skip ? 1 : 0) : 1 + (node.skip ? 1 : 0));
}

/**
 * Place the whole train.
 *
 * Nodes are walked parent-first, so a child always has somewhere to hang from.
 */
export function layoutTrain(model) {
  const positions = {};
  const planets = {};
  const radii = {};
  const planes = {};
  const taken = new Set();          // `x|y|plane`, so no two gears share a spot on one shaft

  const place = (node, x, y) => {
    positions[node.id] = { x, y };
    radii[node.id] = outerRadius(model, node);
    if (node.kind === 'planetary') {
      const spec = planetarySpec(model, node);
      const base = (Number(node.angle) || 0) * DEG;
      planets[node.id] = Array.from({ length: Math.max(1, spec.planets) }, (_, i) => {
        const angle = base + (i * 2 * Math.PI) / Math.max(1, spec.planets);
        return {
          index: i,
          angle,
          x: x + spec.carrierR * Math.cos(angle),
          y: y + spec.carrierR * Math.sin(angle),
        };
      });
    }
  };

  const spots = (node) => {
    const p = positions[node.id];
    return Array.from({ length: rowsOf(model, node) }, (_, i) => `${p.x.toFixed(3)}|${p.y.toFixed(3)}|${planes[node.id] + i}`);
  };
  const take = (node) => spots(node).forEach((s) => taken.add(s));

  // Parent-first, and tolerant of a list that is not already in that order.
  const pending = model.nodes.filter((n) => n.link !== 'tension');
  const closing = closingOf(model);
  let guard = pending.length * pending.length + 8;
  while (pending.length && guard > 0) {
    guard -= 1;
    const node = pending.shift();
    if (!node.parent) { planes[node.id] = 0; place(node, 0, 0); take(node); continue; }
    const anchor = positions[node.parent];
    const host = hostOf(model, node);
    const closes = closing.find((c) => c.id === node.id);
    if (!anchor || (host && !positions[host.id]) || (closes && !positions[closes.to])) { pending.push(node); continue; }

    planes[node.id] = planeOf(model, node, planes);
    const distance = linkDistance(model, node);
    const angle = closes ? closes.angle(anchor, positions[closes.to], distance, (Number(node.angle) || 0) * DEG) : (Number(node.angle) || 0) * DEG;
    // Back on a shaft that is already there, its place is not a choice any more.
    if (host) place(node, positions[host.id].x, positions[host.id].y);
    else place(node, anchor.x + distance * Math.cos(angle), anchor.y + distance * Math.sin(angle));
    // A third gear on the same shaft goes past the second, not through it.
    if (node.link === 'shaft') while (spots(node).some((s) => taken.has(s))) planes[node.id] += node.side === 'below' ? -1 : 1;
    if (host || node.link === 'shaft' || rowsOf(model, node) > 1) take(node);
  }
  for (const node of pending) { planes[node.id] = 0; place(node, 0, 0); }   // be safe

  // A tensioner stands wherever the belt or chain it leans on is tight, so it waits
  // until both ends of that are known.
  const loops = {};
  for (const node of model.nodes.filter(isLoop)) {
    loops[node.id] = loopOf(model, node, positions);
    for (const spot of Object.values(loops[node.id].tensioners)) {
      planes[spot.id] = planes[node.id];
      place(nodeById(model, spot.id), spot.x, spot.y);
    }
  }

  // Gears can be stacked below the first one as well as above it; the lowest
  // plane is still called 0, so everything downstream can count from there.
  const lowest = Math.min(0, ...Object.values(planes));
  if (lowest) for (const id of Object.keys(planes)) planes[id] -= lowest;

  const racks = Object.fromEntries(racksOf(model).map((rack) => [rack.id, placeRack(model, rack, positions[rack.parent])]));

  return {
    positions,
    planets,
    radii,
    planes,
    loops,
    racks,
    planeCount: Math.max(1, ...model.nodes.map((n) => planes[n.id] + rowsOf(model, n))),
    bounds: boundsOf(model, positions, radii, planets, racks),
    collisions: collisionsIn(model, positions, radii, planes),
  };
}

/** How far a shaft is drawn sticking out of a worm that lies across, in modules. */
export const WORM_STUB = 2.5;
/**
 * From the front a worm is drawn as its wheel sees it: lying across, like a screw. That can only be done if
 * nothing else has to be seen on its shaft, and its wheels are straight across from each other.
 * @returns the direction of the wheel, in radians, or null for a worm that is seen from its end
 */
export function wormAcross(model, positions, node) {
  const wheels = wheelsOn(model, node);
  if (!wheels.length || model.nodes.some((n) => n !== node && shaftIdOf(model, n.id) === shaftIdOf(model, node.id))) return null;
  const [first, ...rest] = wheels.map((n) => Math.atan2(positions[n.id].y - positions[node.id].y, positions[n.id].x - positions[node.id].x));
  return rest.some((a) => Math.abs(Math.sin(a - first)) > 1e-6) ? null : first;
}

/** Is this the wheel of a worm that is drawn lying across? Then the two are drawn as they are, and nothing is folded between them. */
export const besideWorm = (model, positions, node) => node.link === 'worm' && wormAcross(model, positions, nodeById(model, node.parent)) !== null;
/** Is there a corner in the front drawing where it is folded? */
export const hasFold = (model, positions) => model.nodes.some((n) => turnsCorner(n) && positions[n.id] && !besideWorm(model, positions, n));

function boundsOf(model, positions, radii, planets, racks) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x, y, r) => {
    minX = Math.min(minX, x - r);
    minY = Math.min(minY, y - r);
    maxX = Math.max(maxX, x + r);
    maxY = Math.max(maxY, y + r);
  };
  for (const node of model.nodes) {
    const p = positions[node.id];
    if (!p) continue;
    grow(p.x, p.y, radii[node.id] || 0);
    const across = node.kind === 'gear' ? wormAcross(model, positions, node) : null;
    if (across !== null) for (const end of [-1, 1]) for (const side of [-1, 1]) {
      const [along, out] = [end * (widthOf(model, node) / 2 + WORM_STUB * gearSpec(model, node).worm.m), side * radii[node.id]];
      grow(p.x + along * Math.sin(across) + out * Math.cos(across), p.y - along * Math.cos(across) + out * Math.sin(across), 0);
    }
    for (const planet of planets[node.id] || []) {
      const spec = planetarySpec(model, node);
      grow(planet.x, planet.y, (spec.m * (spec.zPlanet + 2)) / 2);
    }
  }
  // Room for a rack from one end of its travel to the other.
  for (const { corners } of Object.values(racks)) for (const { x, y } of corners) grow(x, y, 0);
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Gears that are trying to occupy the same space.
 *
 * Pairs that are *meant* to overlap are excluded: a pinion inside its ring, a
 * mesh (which touches by definition), anything sharing a centre, and anything
 * in a different axial plane, which only overlaps on paper.
 */
export function collisionsIn(model, positions, radii, planes = {}) {
  const out = [];
  const corner = hasCorner(model);
  const related = new Set();
  for (const node of model.nodes) {
    if (node.parent && node.link !== 'tension') related.add(key(node.parent, node.id));
    if (node.also) related.add(key(node.also, node.id));
  }

  for (let i = 0; i < model.nodes.length; i += 1) {
    for (let j = i + 1; j < model.nodes.length; j += 1) {
      const a = model.nodes[i];
      const b = model.nodes[j];
      if (related.has(key(a.id, b.id))) continue;
      // Round a corner is somewhere else altogether. js/corner.js looks at what can run into what there.
      if (corner && sideOf(model, a.id) !== sideOf(model, b.id)) continue;
      const [from, to] = [planes[a.id] ?? 0, planes[b.id] ?? 0];
      if (from + rowsOf(model, a) <= to || to + rowsOf(model, b) <= from) continue;   // different plane, no contact

      const pa = positions[a.id];
      const pb = positions[b.id];
      if (!pa || !pb) continue;

      const gap = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      // One shaft, and one layer: only a gear that came back to a shaft can end up there.
      if (gap < 1e-6 && !hostOf(model, a) && !hostOf(model, b)) continue;
      // Inside a ring there is room, as long as it stays clear of the teeth.
      if ([[a, b], [b, a]].some(([ring, other]) => ring.link === 'internal' && gap + (radii[other.id] || 0) < geometryOf(model, ring).ra - 1e-6)) continue;
      const reach = (radii[a.id] || 0) + (radii[b.id] || 0);
      if (gap < reach - 1e-6) out.push({ a: a.id, b: b.id, overlap: reach - gap, gap });
    }
  }
  return out;
}

const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * The angle a gear would have to sit at to be under a given point. Used by the
 * drag handler: the pointer chooses the direction, the tooth counts choose the
 * distance, so a dragged gear stays in mesh however far the pointer wanders.
 */
export function angleTowards(anchor, point) {
  return (Math.atan2(point.y - anchor.y, point.x - anchor.x) / DEG + 360) % 360;
}

/** Snap an angle to a step, for tidy layouts. Pass 0 to leave it alone. */
export function snapAngle(degrees, step = 15) {
  if (!step) return degrees;
  return Math.round(degrees / step) * step;
}

/* ------------------------------------------------- moving and locking -- */

const coaxial = (model, node) => !!node.parent
  && (node.link === 'shaft' || node.kind === 'planetary' || nodeById(model, node.parent)?.kind === 'planetary');

/** Everything on one axis. It moves as one, so it is locked as one. */
export function centreGroup(model, id) {
  const group = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const node of model.nodes) {
      const beside = coaxial(model, node) ? node.parent : hostOf(model, node)?.id;
      if (!beside || group.has(node.id) === group.has(beside)) continue;
      group.add(node.id).add(beside);
      grew = true;
    }
  }
  return group;
}

/**
 * How a gear can be moved, if at all.
 *
 * It can only swing round a gear it touches, and everything on its far side
 * comes along. Which neighbour that is follows from the locks: the way towards
 * the locked gear has to stay put, so that is the one it swings round. With
 * nothing locked it goes round the gear it hangs off.
 *
 * Swinging is one angle, the one between the two. `edge` is the gear that angle
 * is kept with, and `turn` is 180 when it is measured from the other end.
 *
 * ponytail: a gear with locks on both sides counts as stuck. A chain of two or
 * more loose gears between two locks could still move as a linkage; solve that
 * if anybody asks for it.
 *
 * @returns {{group:Set, away:?string, why:?string, edge:?string, pivot:?string, turn:?number}}
 *
 * A tensioner is different: it slides along the run it leans on.
 */
export function moveOf(model, id) {
  const node = nodeById(model, id);
  if (node?.link === 'tension') return { group: new Set([id]), away: null, why: node.locked ? 'locked' : null, edge: id, pivot: null, slide: true };
  const group = centreGroup(model, id);
  const edges = model.nodes.filter((n) => n.parent && n.link !== 'tension' && !hostOf(model, n) && group.has(n.id) !== group.has(n.parent));
  const across = (edge) => (group.has(edge.id) ? edge.parent : edge.id);
  const lockedBeyond = (edge) => {
    const below = new Set(subtree(model, edge.id).map((n) => n.id));
    return model.nodes.some((n) => n.locked && n.link !== 'tension' && below.has(hostOf(model, n)?.id ?? n.id) !== group.has(edge.id));
  };
  const usual = edges.find((edge) => group.has(edge.id)) ?? edges[0];
  const away = usual ? across(usual) : null;
  if (model.nodes.some((n) => n.locked && group.has(n.id))) return { group, away, why: 'locked' };
  const held = edges.filter(lockedBeyond);
  if (held.length > 1) return { group, away, why: 'between' };
  const edge = held[0] ?? usual;
  if (!edge) return { group, away, why: 'alone' };
  return { group, away: across(edge), why: null, edge: edge.id, pivot: across(edge), turn: group.has(edge.id) ? 0 : 180 };
}

/** Swing a gear to an angle, seen from the gear it swings round. */
export const swing = (model, move, angle) => updateNode(model, move.edge, {
  angle: Math.round((((angle + move.turn + 180) % 360 + 360) % 360 - 180) * 10) / 10,
});

/** Lock a gear where it is, or let it go. Its whole shaft goes with it. */
export function setLock(model, id, on) {
  const group = centreGroup(model, id);
  return {
    ...model,
    nodes: model.nodes.map((node) => {
      if (!group.has(node.id)) return node;
      const { locked, ...rest } = node;
      return on && node.id === id ? { ...rest, locked: true } : rest;
    }),
  };
}

/* ---------------------------------------------------- global coordinates -- */

/**
 * Every centre in one coordinate frame, with the driving gear at the origin.
 *
 * This is the drawing turned into numbers you can take to a machine: where to
 * put each shaft, and how far apart each meshing pair sits. The origin is the
 * gear the train is driven from, because that is the one a build starts from.
 *
 * Two centre distances are reported per gear and they are worth comparing. The
 * *actual* one is measured from the laid-out positions; the *required* one
 * comes from m·(z₁ + z₂)/2. They agree by construction here — a gear's position
 * is derived from its parent rather than stored — and seeing them agree is the
 * point: it is what says the picture and the arithmetic are the same object.
 *
 * Coordinates are millimetres, x right and y **up**, as in every other pure
 * module. The renderer flips y; these numbers do not.
 */
export function coordinateTable(model, layout, originId = null, box = null) {
  // Behind a corner the flat drawing says nothing about where a gear is. Folded up, it has three sizes.
  const real = box?.corner && ((id) => { const g = box.gears.find((it) => it.id === id || it.set === id); return fold(box.corner.sides.find((s) => s.id === g.side).frame, [g.x, g.y, (g.z0 + g.z1) / 2]); });
  const from = real?.(originId ?? model.nodes[0].id);
  const origin = layout.positions[originId] || layout.positions[model.nodes[0]?.id] || { x: 0, y: 0 };

  return model.nodes.map((node) => {
    const position = layout.positions[node.id];
    if (!position) return null;

    const parent = node.parent ? nodeById(model, node.parent) : null;
    const parentPosition = parent ? layout.positions[parent.id] : null;
    const actual = parentPosition
      ? Math.hypot(position.x - parentPosition.x, position.y - parentPosition.y)
      : null;

    return {
      id: node.id,
      name: node.name || node.id,
      kind: node.kind,
      x: real ? real(node.id)[0] - from[0] : position.x - origin.x,
      y: real ? real(node.id)[1] - from[1] : position.y - origin.y,
      ...(real ? { z: real(node.id)[2] - from[2] } : {}),
      plane: layout.planes[node.id] ?? 0,
      parentId: parent?.id ?? null,
      parentName: parent ? (parent.name || parent.id) : null,
      link: node.link,
      centreDistance: actual,
      requiredDistance: parent ? linkDistance(model, node) : null,
      // Non-zero only if something has gone wrong, which is the useful part.
      distanceError: parent && actual !== null ? actual - linkDistance(model, node) : null,
    };
  }).filter(Boolean);
}

/**
 * The gear a build should be measured from: whatever is driven, else the root.
 */
export function originNode(model) {
  const driven = Object.keys(model.drives || {})[0];
  if (driven) {
    const id = driven.split('.')[0];
    if (nodeById(model, id)) return id;
  }
  return model.nodes[0]?.id ?? null;
}
