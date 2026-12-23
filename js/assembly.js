/**
 * Every part of a gearbox as a solid, in its place. Pure.
 *
 * A part says how to build itself rather than arriving built, with a `key` that
 * changes only when its shape does. So turning a gear costs nothing, and moving
 * one gear rebuilds nothing at all.
 */

import { geometryOf, nodeById, planetarySpec, widthOf, handOf, chainEnds } from './train.js';
import { boreSpecOf } from './gearbox.js';
import { boreOutline } from './bore.js';
import { gearGeometry } from './gearmath.js';
import { rimRadius } from './involute.js';
import { CHAINS } from './sprocket.js';
import { BELTS, beltWidthOf } from './pulley.js';
import { partLabel, partKey } from './shaft.js';
import { pointsOn } from './loop.js';
import { gearSolid, shaftSolid, tube, block, keySolid, bandSolid, housingSolids } from './solid.js';

const HOLE = { steps: 48 };
const mm = (v) => Math.round(v * 1e4) / 1e4;

/** One gear as a part, standing on its own z = 0. Its tooth details are finer in a file than on screen. */
export function gearPart(geometry, { width, hand = 1, bore = null, features = [], name = 'Gear' }) {
  const shape = [geometry.z, geometry.m, geometry.x, geometry.alphaDeg, geometry.haCoef, geometry.internal, geometry.betaDeg, geometry.helix, geometry.groove, geometry.grooveW, geometry.chain, geometry.belt, geometry.flange, geometry.smooth, width, hand, bore, features.map((f) => [f.kind, f.d, f.r, f.count, f.start, f.side, f.height])];
  return {
    kind: 'gear', name, print: true, key: `gear ${JSON.stringify(shape)}`,
    // Pins stand up from the print bed. With pins on both sides one lot has to be supported.
    flip: features.some((f) => f.kind === 'pin') && !features.some((f) => f.kind === 'pin' && f.side === 'bottom'),
    build: (fine = false) => gearSolid(geometry, { width, hand, bore: bore && boreOutline(bore, HOLE), features, fine }),
  };
}

export const shaftPart = (shaft) => ({
  kind: 'shaft', name: `Shaft ${shaft.name}`, print: true, shaftId: shaft.id,
  key: `shaft ${JSON.stringify([shaft.design.steps, shaft.design.cuts])}`,
  build: () => shaftSolid(shaft.design),
});

/** What sits on one shaft besides its gears: bearings, collars, spacers and keys. */
export function fittings(shaft) {
  const out = [];
  let on = null;                                              // which numbered part these rings make up
  const ring = (kind, name, z0, z1, D, d, print = false) => out.push({
    kind, name, print, shaftId: shaft.id, part: on, z: z0, key: `tube ${[mm(z1 - z0), D, d]}`, build: () => tube(0, z1 - z0, D / 2, d / 2),
  });
  for (const p of shaft.design.parts) {
    const name = partLabel(p);
    on = partKey(p);
    if (p.bush || p.kind === 'bush') ring('bush', name, p.z0, p.z1, p.D, p.d);
    else if (p.kind === 'nut') {
      const { t, h, washer, boss, span, wing } = p.nut;
      // Measured out from the wall, whichever end it is on.
      const at = (a, b) => (p.side === 'top' ? [p.z1 - b, p.z1 - a] : [p.z0 + a, p.z0 + b]);
      ring('bearing', name, ...at(0, t), washer, p.d);
      ring('collar', name, ...at(t, t + h * (wing ? 0.5 : 1)), boss, p.d);
      const [z0, z1] = at(t + h * 0.2, t + h);
      const thick = p.d * 0.18;
      for (const s of wing ? [1, -1] : []) {
        const [x0, x1] = [Math.min(s * boss * 0.4, (s * span) / 2), Math.max(s * boss * 0.4, (s * span) / 2)];
        out.push({
          kind: 'collar', name, print: false, shaftId: shaft.id, part: on, z: z0, key: `wing ${[mm(z1 - z0), x0, x1, thick]}`,
          build: () => block([{ x: x0, y: -thick }, { x: x1, y: -thick }, { x: x1, y: thick }, { x: x0, y: thick }], 0, z1 - z0),
        });
      }
    } else if (p.kind === 'bearing') {
      // Two rings with a cage sunk between them, which is what a bearing looks like.
      const h = (p.D - p.d) * 0.14;
      const sink = (p.z1 - p.z0) * 0.12;
      ring('bearing', name, p.z0, p.z1, p.d + h * 2, p.d);
      ring('bearing', name, p.z0, p.z1, p.D, p.D - h * 2);
      ring('cage', name, p.z0 + sink, p.z1 - sink, p.D - h * 2, p.d + h * 2);
    } else if (['collar', 'spacer', 'ring'].includes(p.kind)) ring('collar', name, p.z0, p.z1, p.D, p.d, p.kind !== 'ring');
    else if (p.kind === 'screw') ring('collar', name, p.z0, p.z1, p.D, 0);
  }
  for (const cut of shaft.design.keys) {
    out.push({
      kind: 'key', name: 'Key', print: false, shaftId: shaft.id, z: cut.z0,
      key: `key ${[cut.d, cut.width, cut.height, cut.depth, mm(cut.z1 - cut.z0)]}`, build: () => keySolid({ ...cut, z0: 0, z1: cut.z1 - cut.z0 }),
    });
  }
  return out;
}

/** The whole gearbox. `angleKey` names the angle in js/phase.js that a part turns by. */
export function assemblyOf(model, layout, box) {
  const parts = [];
  for (const gear of box.gears) {
    const { node, x, y, z0 } = gear;
    const at = { x, y, z: z0, nodeId: node.id, angleKey: node.id };
    if (node.kind === 'planetary') { parts.push(...planetaryParts(model, layout, node, at)); continue; }
    const shaft = box.shafts.find((s) => s.gearIds.includes(node.id));
    parts.push({
      ...gearPart(gear.geometry, {
        width: gear.width, hand: handOf(model, node), name: node.name || node.id, bore: gear.internal ? null : boreSpecOf(node, shaft), features: gear.features,
      }), ...at,
    });
    if (gear.internal) {
      // A ring is a cup: this is the bottom of it, which its shaft is fixed to.
      const thick = Math.min(4, box.clearance * 0.4);
      const r = rimRadius(gear.geometry);
      const z = shaft.cup === 'bottom' ? gear.z1 : gear.z0 - thick;
      parts.push({ kind: 'gear', name: `${node.name || node.id}, back plate`, print: true, key: `tube ${[0, thick, r]}`, build: () => tube(0, thick, r), ...at, z });
    }
  }
  for (const shaft of box.shafts) {
    const at = { x: shaft.x, y: shaft.y, angleKey: shaft.still ? null : shaft.gearIds[0] };
    for (const part of [shaftPart(shaft), ...fittings(shaft)]) parts.push({ ...part, ...at, z: part.z ?? 0 });
  }
  for (const node of model.nodes.filter((n) => n.link === 'belt' || n.link === 'chain')) {
    const [a, b] = chainEnds(model, node).map((n) => box.gears.find((g) => g.id === n.id));
    if (!a?.geometry || !b?.geometry) continue;
    const end = (g) => ({ x: g.x, y: g.y, z: (g.z0 + g.z1) / 2 });
    const points = pointsOn(box.loops[node.id]);
    const chain = CHAINS[node.chain];
    const belt = BELTS[node.belt];
    const size = belt ? { thick: belt.back, width: beltWidthOf(node) } : chain ? { thick: chain.roller * 0.9, width: chain.gap * 1.7 } : { thick: Math.max(1, a.geometry.m), width: Math.min(a.width, b.width) * 0.9 };
    parts.push({
      kind: chain ? 'chain' : 'belt', name: chain ? `${chain.label} chain` : belt ? `${belt.label} belt` : 'Toothed belt', print: false,
      key: `band ${JSON.stringify([end(a), end(b), size, box.loops[node.id].arcs])}`, build: () => bandSolid(points, end(a), end(b), size), x: 0, y: 0, z: 0,
    });
  }
  if (!box.open) {
    // Both pieces come out of one calculation, so do it once and only when asked.
    let made = null;
    const make = () => { made ??= housingSolids(box); return made; };
    const key = JSON.stringify([box.side, box.outer, box.wall, box.shafts.map((s) => [s.x, s.y, s.design.seat, s.bearing?.D, s.reach, s.slot])]);
    for (const [piece, name] of [['tray', 'Box'], ['lid', 'Lid']]) {
      parts.push({ kind: 'box', name, flip: piece === 'tray', print: true, key: `${piece} ${key}`, build: () => make()[piece], x: 0, y: 0, z: 0 });
    }
  }
  return parts;
}

function planetaryParts(model, layout, node, at) {
  const spec = planetarySpec(model, node);
  const width = widthOf(model, node);
  const wheel = (z, internal = false) => gearGeometry({ m: spec.m, z, alphaDeg: spec.alphaDeg, play: spec.play, internal });
  const hole = { type: 'plain', diameter: Math.max(2, spec.m * spec.zSun * 0.3) };
  const small = { type: 'plain', diameter: Math.max(2, spec.m * spec.zPlanet * 0.3) };
  const planets = (layout.planets[node.id] || []).map((_, i) => ({
    ...gearPart(wheel(spec.zPlanet), { width, bore: small, name: `Planet ${i + 1}` }), ...at, angleKey: null, orbit: { set: node.id, index: i, radius: (spec.m * (spec.zSun + spec.zPlanet)) / 2 },
  }));
  // The carrier, as plain as it can be: a plate behind the planets with a pin for each.
  const arm = (spec.m * (spec.zSun + spec.zPlanet)) / 2;
  const plate = Math.max(2, spec.m * 1.5);
  const pin = small.diameter / 2 - 0.1;
  const carrier = [
    { kind: 'collar', name: 'Carrier', print: true, key: `tube ${[0, plate, arm + pin * 2, hole.diameter / 2]}`, build: () => tube(0, plate, arm + pin * 2, hole.diameter / 2), ...at, z: at.z - plate - spec.m * 0.5, angleKey: `${node.id}.carrier` },
    ...planets.map((planet) => ({ ...planet, kind: 'shaft', name: 'Planet pin', key: `tube ${[0, width + spec.m * 0.5, pin]}`, build: () => tube(0, width + spec.m * 0.5, pin), z: at.z - spec.m * 0.5 })),
  ];
  return [
    ...carrier,
    { ...gearPart(wheel(spec.zSun), { width, bore: hole, name: 'Sun' }), ...at, angleKey: `${node.id}.sun` },
    { ...gearPart(wheel(spec.zRing, true), { width, name: 'Ring' }), ...at, angleKey: `${node.id}.ring` },
    ...planets,
  ];
}

/** The space it all takes up, shaft ends included. */
export function reachOf(box) {
  const ends = [...box.shafts.map((s) => s.design), ...box.gears.flatMap((g) => g.features.filter((f) => f.kind === 'pin').map((f) => ({ z0: g.z0 - f.height, z1: g.z1 + f.height })))];
  return { ...box.outer, z0: Math.min(box.outer.z0, ...ends.map((d) => d.z0)), z1: Math.max(box.outer.z1, ...ends.map((d) => d.z1)) };
}

/** What has to be made, each shape once, with how many of it. */
export function printList(parts) {
  const found = new Map();
  for (const part of parts) {
    if (!part.print) continue;
    const have = found.get(part.key);
    if (have) have.count += 1; else found.set(part.key, { ...part, count: 1 });
  }
  return [...found.values()];
}

/** Where a part is and how far it has turned, at one moment. */
export function poseOf(part, phases) {
  const { x = 0, y = 0, z = 0, orbit } = part;
  if (orbit) {
    const theta = phases?.orbits?.[orbit.set]?.[orbit.index] ?? 0;
    return { x: x + orbit.radius * Math.cos(theta), y: y + orbit.radius * Math.sin(theta), z, angle: phases?.planets?.[orbit.set]?.[orbit.index] ?? 0 };
  }
  return { x, y, z, angle: phases?.angles?.[part.angleKey] ?? 0 };
}
