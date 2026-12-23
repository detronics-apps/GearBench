/**
 * Every part of a gearbox as a solid, in its place. Pure.
 *
 * A part says how to build itself rather than arriving built, with a `key` that
 * changes only when its shape does. So turning a gear costs nothing, and moving
 * one gear rebuilds nothing at all.
 */

import { geometryOf, nodeById, handOf, sideOf } from './train.js';
import { partById } from './stages.js';
import { boreSpecOf, cupFloor } from './gearbox.js';
import { boreOutline, armOutline } from './bore.js';
import { rimRadius } from './involute.js';
import { partLabel, partKey } from './shaft.js';
import { bandsOf } from './loop.js';
import { wordFor } from './motor.js';
import { spotsOf } from './holes.js';
import { gearSolid, rackSolid, shaftSolid, tube, block, circleLoop, keySolid, bandSolid, housingSolids } from './solid.js';
import { boxHalves } from './box-halves.js';

const HOLE = { steps: 48 };
const mm = (v) => Math.round(v * 1e4) / 1e4;

/** One gear as a part, standing on its own z = 0. Its tooth details are finer in a file than on screen. */
export function gearPart(geometry, { width, hand = 1, bore = null, features = [], name = 'Gear' }) {
  const shape = [geometry.z, geometry.m, geometry.x, geometry.alphaDeg, geometry.haCoef, geometry.internal, geometry.betaDeg, geometry.helix, geometry.groove, geometry.grooveW, geometry.chain, geometry.belt, geometry.flange, geometry.rows, geometry.smooth, geometry.rim, geometry.cut?.teeth, geometry.cut?.turn, geometry.shape, width, hand, bore, features.map((f) => [f.kind, f.d, f.r, f.count, f.start, f.side, f.height])];
  return {
    kind: 'gear', name, print: true, key: `gear ${JSON.stringify(shape)}`,
    // Pins stand up from the print bed. With pins on both sides one lot has to be supported.
    // The same goes for the hollow for the arm of a servo, which has to be on top.
    flip: (features.some((f) => f.kind === 'pin') || bore?.pocket?.side === 'top') && !features.some((f) => f.kind === 'pin' && f.side === 'bottom'),
    build: (fine = false) => gearSolid(geometry, { width, hand, bore: bore && boreOutline(bore, HOLE), features, fine }),
  };
}

/** A rack, lying on its side. */
export const rackPart = (spec, { width, hand = 1 }) => ({
  kind: 'gear', name: spec.name, print: true,
  key: `rack ${JSON.stringify([spec.teeth, spec.pitch, spec.thick, spec.ha, spec.hf, spec.back, spec.geometry.alphaDeg, spec.geometry.betaDeg, spec.geometry.helix, spec.geometry.r, spec.block, spec.holes?.spots, width, hand])}`,
  build: () => rackSolid(spec, { width, hand }),
});

export const shaftPart = (shaft) => ({
  // The shaft of a motor comes with the motor.
  kind: 'shaft', name: `Shaft ${shaft.name}`, print: !shaft.motor, shaftId: shaft.id,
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
    if (p.kind === 'motor') {
      const { face, pilot, high, body, servo } = p.motor;
      const down = p.side === 'bottom';
      const still = { kind: 'motor', name, print: false, shaftId: shaft.id, part: on, still: true };
      if (servo) {
        // Its ears against the outside of the wall, its case through that, and the round part on top of the case.
        const long = servo.up + body;
        const ear = p.ears.z1 - p.ears.z0;
        out.push(
          { ...still, z: p.z0, key: `motor ${JSON.stringify([servo.case, long])}`, build: () => block(servo.case, 0, long) },
          { ...still, z: p.ears.z0, key: `motor ${JSON.stringify([face, ear])}`, build: () => block(face, 0, ear) },
          ...(pilot && high > servo.up ? [{ ...still, z: down ? p.z0 - (high - servo.up) : p.z1, key: `tube ${[mm(high - servo.up), pilot, p.d]}`, build: () => tube(0, high - servo.up, pilot / 2, p.d / 2) }] : []),
        );
      } else out.push(
        { ...still, z: p.z0, key: `motor ${JSON.stringify([face, body])}`, build: () => block(face, 0, body) },
        // Not every motor has a rim round its shaft.
        ...(pilot > p.d + 0.1 ? [{ ...still, z: down ? p.z0 - high : p.z1, key: `tube ${[mm(high), pilot, p.d]}`, build: () => tube(0, high, pilot / 2, p.d / 2) }] : []),
      );
    } else if (p.kind === 'arm') {
      const { long, thick } = p.arm;
      out.push({ kind: 'collar', name, print: false, shaftId: shaft.id, part: on, z: p.z0, key: `arm ${JSON.stringify(p.arm)}`, build: () => block(armOutline({ ...p.arm, long }), 0, thick) });
    } else if (p.bush || p.kind === 'bush') ring('bush', name, p.z0, p.z1, p.D, p.d);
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
    // The rings of stages with the same teeth are one tube, and the first of them stands for all.
    if (gear.within) continue;
    const { node, x, y } = gear;
    const { z0, z1 } = gear.tube ?? gear;
    const at = { x, y, z: z0, nodeId: gear.set ?? node.id, angleKey: node.id };
    if (gear.member === 'carrier') { parts.push(...carrierParts(model, box, gear, at)); continue; }
    const shaft = box.shafts.find((s) => s.gearIds.includes(node.id));
    parts.push({
      ...gearPart(gear.geometry, {
        width: z1 - z0, hand: handOf(model, node), name: node.name || node.id, bore: gear.internal ? null : boreSpecOf(node, shaft), features: gear.features,
      }), ...at,
    });
    if (gear.internal && shaft) {
      // A ring is a cup: this is the bottom of it, which its shaft is fixed to.
      const thick = cupFloor(box.clearance);
      const r = rimRadius(gear.geometry);
      const z = shaft.cup === 'bottom' ? z1 : z0 - thick;
      parts.push({ kind: 'gear', name: `${node.name || node.id}, back plate`, print: true, key: `tube ${[0, thick, r]}`, build: () => tube(0, thick, r), ...at, z });
    }
  }
  for (const { id, parent, place, z0, width } of box.racks) {
    parts.push({ ...rackPart(place, { width, hand: handOf(model, nodeById(model, parent)) }), x: place.x, y: place.y, z: z0, nodeId: id, rack: { id, along: place.along, turn: place.turn } });
  }
  for (const shaft of box.shafts) {
    const at = { x: shaft.x, y: shaft.y, angleKey: shaft.still ? null : shaft.turning[0] ?? null };
    for (const { still, ...part } of [shaftPart(shaft), ...fittings(shaft)]) parts.push({ ...part, ...at, ...(still ? { angleKey: null } : {}), z: part.z ?? 0 });
    // Its screws go in from inside the box, with their heads against the wall.
    const { screws } = shaft.design;
    if (screws && !box.open) {
      const { side, spots } = shaft.motor;
      parts.push({ ...bolts(`Screws of the ${wordFor(shaft.motor)}`, spots, { screw: screws, side, head: side === 'bottom' ? shaft.z1 - box.wall : shaft.z0 + box.wall, length: screws.length ?? box.wall + (shaft.motor.deep ?? 2 * screws.d) }), shaftId: shaft.id, x: shaft.x, y: shaft.y });
    }
  }
  for (const { screws, tube: whole, x, y, set } of box.gears.filter((g) => g.screws?.side)) {
    parts.push({ ...bolts('Screws of the ring', screws.spots, { screw: screws, side: screws.side, head: screws.side === 'bottom' ? whole.z0 : whole.z1, length: screws.length ?? screws.most ?? whole.z1 - whole.z0 + box.wall + screws.d }), nodeId: set, x, y });
  }
  // Loose pins through two gears. They go round with the shaft, and nobody prints them.
  for (const p of box.dowels.filter((d) => d.length)) {
    const shaft = box.shafts.find((s) => s.id === p.shaftId);
    parts.push({
      kind: 'dowel', name: 'Pins between gears', print: false, shaftId: shaft.id, x: shaft.x, y: shaft.y, z: p.z0, angleKey: p.owner,
      key: `dowels ${[p.d, p.length, p.r, p.count, p.start]}`, build: () => spotsOf(p).flatMap((at) => tube(0, p.length, p.d / 2, 0, at)),
    });
  }
  for (const { node, ends, size, points, name } of bandsOf(model, box)) {
    parts.push({
      kind: node.link, name, print: false, band: node.id,
      key: `band ${JSON.stringify([...ends, size, box.loops[node.id].arcs])}`, build: () => bandSolid(points, ...ends, size), x: 0, y: 0, z: 0,
    });
  }
  if (!box.open) {
    // Both pieces come out of one calculation, so do it once and only when asked.
    let made = null;
    const { split } = box;
    const make = () => { made ??= split ? boxHalves(box) : housingSolids(box); return made; };
    const key = JSON.stringify([box.side, box.outer, box.wall, box.shafts.map((s) => [s.x, s.y, s.design.seat, s.bearing?.D, s.reach, s.slot]), box.openings, box.mount, box.fixings]);
    for (const [piece, name] of split ? [['lower', split.names[0]], ['upper', split.names[1]]] : [['tray', 'Box'], ['lid', 'Lid']]) {
      parts.push({ kind: 'box', name, flip: piece === 'tray', print: true, key: `${piece} ${key}`, build: () => make()[piece], ...(split ? { bed: () => make().bed[piece]() } : {}), x: 0, y: 0, z: 0 });
    }
    if (split) parts.push(...splitParts(split, key, make));
    const { screws } = box.mount ?? {};
    // A cap head is as high as its thread is thick.
    if (screws?.length) parts.push({
      kind: 'dowel', name: 'Screws of the lid', print: false, ofBox: true, x: 0, y: 0, z: box.outer.z0 - screws.d, key: `screws ${JSON.stringify([screws.spots, screws.d, screws.length])}`,
      build: () => screws.spots.flatMap((at) => [...tube(0, screws.d, screws.head / 2, 0, at), ...tube(screws.d, screws.d + screws.length, screws.d / 2, 0, at)]),
    });
  }
  if (!box.corner) return parts;
  // Round a corner every part keeps the place it has in the flat drawing, and `frame` says how that is folded. The box is made folded.
  const { sides } = box.corner;
  const onSide = (p) => (p.shaftId ? box.shafts.find((s) => s.id === p.shaftId)?.side : sideOf(model, p.band ?? box.racks.find((r) => r.id === p.nodeId)?.parent ?? p.nodeId));
  return parts.map((p) => (p.kind === 'box' || p.ofBox ? p : { ...p, frame: sides.find((s) => s.id === onSide(p)).frame }));
}

/** Cap screws all in one go, with their heads at `head` and pointing out of the box at `side`. A head is as high as its thread is thick. */
function bolts(name, spots, { screw, side, head, length }) {
  const down = side === 'bottom';
  const [cap, thread] = down ? [[0, screw.d], [screw.d, screw.d + length]] : [[length, length + screw.d], [0, length]];
  return {
    kind: 'dowel', name, print: false, z: down ? head - screw.d : head - length, key: `bolts ${JSON.stringify([spots, screw.d, length, side])}`,
    build: () => spots.flatMap((at) => [...tube(...cap, screw.head / 2, 0, at), ...tube(...thread, screw.d / 2, 0, at)]),
  };
}

/** What holds the two halves of a box together, and what goes between them. */
function splitParts(split, key, make) {
  const { d, head, washer, high, line, length, bolts: spots, pins, pin, seal } = split;
  // Made standing up, and then laid down square to the split.
  const laid = (t, { u, z }) => { const out = []; for (let i = 0; i < t.length; i += 3) { const p = line.at(u + t[i], t[i + 2]); out.push(p.x, p.y, z - t[i + 1]); } return out; };
  const nut = 0.8 * d;
  const bolt = () => [
    ...tube(high, high + 0.2 * d, washer / 2, 0), ...tube(high + 0.2 * d, high + 1.2 * d, head / 2, 0), ...tube(-high - 0.2 * d, -high, washer / 2, 0),
    ...block(circleLoop(0.54 * head, 6), -high - 0.2 * d - nut, -high - 0.2 * d), ...tube(high + 0.2 * d - (length ?? 2 * high + 2 * d), -high - 0.2 * d - nut, d / 2, 0),
  ];
  const own = { print: false, ofBox: true, x: 0, y: 0, z: 0 };
  return [
    { ...own, kind: 'dowel', name: 'Bolts of the box', key: `split bolts ${key}`, build: () => { const one = bolt(); return spots.flatMap((at) => laid(one, at)); } },
    pins.length && pin ? { ...own, kind: 'dowel', name: 'Pins of the box', key: `split pins ${key}`, build: () => pins.flatMap((at) => laid(tube(-pin / 2, pin / 2, d / 2, 0), at)) } : null,
    // Only the thick soft one can come out of a printer. The others are cut, out of the DXF.
    seal > 0 ? { ...own, kind: 'belt', name: 'Gasket', print: seal >= 1, key: `gasket ${key}`, build: () => make().laid(make().gasket), bed: () => make().gasket } : null,
  ].filter(Boolean);
}

/** The carrier of a planetary set: a plate with a pin for every planet, and the planets that turn on them. */
function carrierParts(model, box, gear, at) {
  const { build, geometry, set } = gear;
  const { pin, planets, arm, sides } = build;
  const { z0, z1 } = gear.tube ?? gear;
  // Holes are counted from the top of the circle, and planets from its right.
  const row = { d: pin.d, r: arm, count: planets, start: 90 };
  const shaft = box.shafts.find((s) => s.gearIds.includes(gear.id));
  const sun = box.gears.find((g) => g.id === `${set}.sun`);
  const planet = partById(model, `${set}.planet`);
  // Flush with the plate on the outside, and with the planets at the other end.
  const from = sides.carrier === 'top' ? gear.z0 : sun.z0;
  return [
    { ...gearPart(geometry, { width: z1 - z0, name: gear.node.name, bore: shaft ? boreSpecOf(gear.node, shaft) : { type: 'plain', diameter: gear.hole }, features: [{ kind: 'hole', ...row }] }), kind: 'collar', ...at },
    { kind: 'dowel', name: `${nodeById(model, set).name || set} planet pins`, print: false, key: `dowels ${[pin.d, pin.length, arm, planets, 0]}`, build: () => spotsOf(row).flatMap((spot) => tube(0, pin.length, pin.d / 2, 0, spot)), ...at, z: from },
    ...Array.from({ length: planets }, (_, index) => ({
      ...gearPart(geometryOf(model, planet), { width: sun.z1 - sun.z0, bore: { type: 'plain', diameter: pin.hole }, name: planet.name }), ...at, z: sun.z0, angleKey: null, orbit: { set, index, radius: arm },
    })),
  ];
}

/** The space it all takes up, shaft ends included. */
export function reachOf(box) {
  if (box.corner) return box.corner.reach;
  const ends = [...box.shafts.map((s) => s.design), ...box.shafts.flatMap((s) => s.design.parts.filter((p) => p.kind === 'motor')), ...box.gears.flatMap((g) => g.features.filter((f) => f.kind === 'pin').map((f) => ({ z0: g.z0 - f.height, z1: g.z1 + f.height })))];
  const all = [...ends, ...(box.split?.pads ?? [])];
  return { ...box.outer, ...box.reach, z0: Math.min(box.outer.z0 - (box.mount?.screws?.d ?? 0), ...all.map((d) => d.z0)), z1: Math.max(box.outer.z1, ...all.map((d) => d.z1)) };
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
  const pose = flatPose(part, phases);
  return part.frame ? { ...pose, frame: part.frame } : pose;
}
function flatPose(part, phases) {
  const { x = 0, y = 0, z = 0, orbit, rack } = part;
  if (rack) {
    const s = phases?.racks?.[rack.id] ?? 0;
    return { x: x + rack.along.x * s, y: y + rack.along.y * s, z, angle: rack.turn };
  }
  if (orbit) {
    const theta = phases?.orbits?.[orbit.set]?.[orbit.index] ?? 0;
    return { x: x + orbit.radius * Math.cos(theta), y: y + orbit.radius * Math.sin(theta), z, angle: phases?.planets?.[orbit.set]?.[orbit.index] ?? 0 };
  }
  return { x, y, z, angle: phases?.angles?.[part.angleKey] ?? 0 };
}
