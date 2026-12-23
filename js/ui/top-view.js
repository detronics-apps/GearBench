/**
 * The gearbox from above, with its lid off.
 *
 * The side view shows which gears mesh. It cannot show how they are stacked
 * along their shafts, which side each shaft comes out of, or how a tooth
 * slants — and those three decide the shape of the box. This drawing shows
 * exactly those, to one scale, and nothing it draws is typed in: it is all
 * worked out in js/gearbox.js.
 *
 * Looking down from above, the edge nearest you in the side view is at the
 * bottom here. Gears higher up hide the ones beneath, as they would.
 *
 * Round a corner this is where things really are. A side whose shafts still lie down is drawn as
 * always and then turned to its place, and one whose shafts stand up is seen on its end.
 */

import { svg } from './dom.js';
import { enclosurePath, planeFill, strokeFor, RED, gridLayer, gridStep, scaleBar, gearGroup, loopPath } from './gear-svg.js';
import { handOf, chainEnds, rowOf, nodeById, geometryOf, sideOf } from '../train.js';
import { FLAT, fold, zAt } from '../corner.js';
import { bevelBlank } from '../bevel.js';
import { wormSide } from '../worm.js';
import { boreSpecOf } from '../gearbox.js';
import { boreOutline } from '../bore.js';
import { partById } from '../stages.js';
import { DEG, grooveOf } from '../gearmath.js';
import { flangeSteps, rowsIn, beltWidthOf } from '../pulley.js';
import { nutOutline } from '../shaft.js';
import { spotsOf } from '../holes.js';
import { isRed } from '../clash.js';

const MARK = 24;          // how far a shaft is drawn sticking out, px

const nutsOn = (shaft) => (shaft.design?.parts ?? []).filter((p) => p.kind === 'nut');
const motorsOn = (shaft) => (shaft.design?.parts ?? []).filter((p) => p.kind === 'motor');

export function buildTopView(model, layout, box, {
  selectedShaft = null, selectedRack = null, width = 300, height = 150, bare = false, small = false, showGrid = false, showLabels = true, onPick = null, onBox = null, boxPicked = false, red = null,
} = {}) {
  // A bearing can be wider than the box is long. That is a problem, and it is
  // reported; the drawing still has to show it.
  const { corner } = box;
  const reach = box.shafts.map((s) => (s.bearing && !bare ? (nutsOn(s)[0]?.D ?? s.bearing.D) / 2 : 0));
  const racks = bare ? [] : box.racks;
  const outer = corner?.outer ?? box.outer;
  const x0 = corner ? corner.reach.x0 : Math.min(bare ? box.outer.x0 : box.reach.x0, ...box.shafts.map((s, i) => s.x - reach[i]));
  const x1 = corner ? corner.reach.x1 : Math.max(bare ? box.outer.x1 : box.reach.x1, ...box.shafts.map((s, i) => s.x + reach[i]));
  // Round a corner a shaft can come out at the left and the right as well.
  const EDGE = corner ? MARK + 4 : 14;
  const inside = { w: width - EDGE * 2, h: height - (MARK + EDGE) * 2 };
  // A nut is drawn at its real size, and may need more room than the stub of a shaft.
  const pins = box.gears.flatMap((gear) => gear.features.filter((f) => f.kind === 'pin')
    .map((f) => ({ gear, f, look: 'var(--border-strong)', z0: f.side === 'bottom' ? gear.z1 : gear.z0 - f.height, z1: f.side === 'bottom' ? gear.z1 + f.height : gear.z0 })));
  // Loose pins between two gears are only seen where they cross the gap.
  for (const p of box.dowels.filter((d) => d.length)) pins.push({ gear: box.gears.find((g) => g.id === p.owner), f: p, look: 'var(--accent)', ...p.at });
  // And so may a handle that stands out of the end of it all.
  const bits = [...box.shafts.flatMap((s) => [...nutsOn(s), ...motorsOn(s)]), ...pins];
  const proud = corner ? { top: outer.z0 - corner.reach.z0, bottom: corner.reach.z1 - outer.z1 } : { top: Math.max(0, ...bits.map((p) => outer.z0 - p.z0)), bottom: Math.max(0, ...bits.map((p) => p.z1 - outer.z1)) };
  const scale = Math.min(inside.w / (x1 - x0), inside.h / box.size.width, (height - EDGE * 2) / (box.size.width + proud.top + proud.bottom), 9);
  const STUB = Math.max(MARK, proud.top * scale);
  const W = (x1 - x0) * scale + EDGE * 2;
  const bar = small ? 0 : 26;
  const H = box.size.width * scale + STUB + Math.max(MARK, proud.bottom * scale) + EDGE * 2 + bar;
  const toX = (x) => EDGE + (x - x0) * scale;
  const toZ = (z) => EDGE + STUB + (z - outer.z0) * scale;
  // What lies on a side is drawn in its own directions, and `seen` puts that in its place.
  const [px, pz] = corner ? [(x) => x * scale, (z) => z * scale] : [toX, toZ];
  const views = new Map((corner?.sides ?? [{ id: null, frame: FLAT }]).map(({ id, frame }) => [id, {
    frame, standing: Math.abs(frame.Z[1]) > 0.5, up: frame.Y[1] < -0.5 ? -1 : 1, height: (p) => fold(frame, p)[1],
    group: corner ? { transform: `matrix(${[frame.X[0], frame.X[2], frame.Z[0], frame.Z[2], toX(frame.O[0]).toFixed(2), toZ(frame.O[2]).toFixed(2)].join(' ')})` } : {},
    screen: corner ? (x, z) => { const p = fold(frame, [x / scale, 0, z / scale]); return [toX(p[0]), toZ(p[2])]; } : (x, z) => [x, z],
  }]));
  const viewOf = (it) => views.get(corner ? it.side : null);
  const sideView = (id) => views.get(corner ? sideOf(model, id.split('.')[0]) : null);

  const root = svg('svg', {
    viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'top-svg', role: 'img',
    'aria-label': `Gearbox from above, ${box.size.length.toFixed(0)} by ${box.size.width.toFixed(0)} millimetres`,
  });
  if (showGrid && !small) root.appendChild(gridLayer(scale, toX(0), toZ(0)));
  // One gear on its own has no box, and nothing is driving it either.
  const flat = (r) => [[{ x: r.x0, y: r.z0 }, { x: r.x1, y: r.z0 }, { x: r.x1, y: r.z1 }, { x: r.x0, y: r.z1 }]];
  if (!bare && !(corner && box.open)) root.appendChild(enclosurePath(corner ? { outer: flat(outer), inner: flat(corner.inner) } : box.top, toX, toZ, boxPicked, corner ? [] : box.bolts, isRed(red, 'box')));

  const turning = [];
  const going = [];
  const names = [];
  // Gears that are the same as one on the shaft that is picked get its outline, dashed.
  const chosen = (box.shafts.find((s) => s.id === selectedShaft)?.gearIds ?? []).map((id) => nodeById(model, id.split('.')[0]).same).filter(Boolean);
  const held = (gear) => gear.set && !box.shafts.some((s) => s.gearIds.includes(gear.id));
  // A ring goes round everything else in its set, so it is drawn first, and then the planets inside it.
  const orbiting = [];
  const drawPlanets = (ring) => {
    const { build, set, teeth, x } = ring;
    const wide = geometryOf(model, partById(model, `${set}.planet`)).da;
    const holder = svg('g', { class: 'top-shaft', 'data-shaft': set, ...viewOf(ring).group });
    const clash = isRed(red, `${set}.planet`);
    const rects = Array.from({ length: build.planets }, () => svg('rect', {
      y: pz(teeth.z0).toFixed(1), width: (wide * scale).toFixed(1), height: ((teeth.z1 - teeth.z0) * scale).toFixed(1), fill: clash ? RED : planeFill((layout.planes[set] ?? 0) + 1), stroke: clash ? 'var(--danger)' : 'var(--border-strong)', 'stroke-width': clash ? 1.6 : 0.8,
    }));
    holder.append(...rects);
    root.appendChild(holder);
    orbiting.push({ set, x, arm: build.arm, wide, rects });
    const [nameX, nameY] = viewOf(ring).screen(px(ring.x0) + (corner ? 0 : 6), pz((teeth.z0 + teeth.z1) / 2));
    if (!small && !bare && showLabels) names.push(svg('text', {
      x: nameX, y: nameY + 4, 'font-size': 11, 'font-weight': '600',
      fill: 'var(--text)', 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5,
    }, nodeById(model, set).name || set));
  };
  const drawGear = (gear, holder, selected, driven, x) => {
    // The rings of stages with the same teeth are one tube, drawn once.
    if (gear.within) return;
    const { id } = gear;
    const { z0, z1 } = gear.tube ?? gear;
    const clash = isRed(red, id);
    const look = strokeFor({ clash, selected, driven, grounded: (model.grounds || []).includes(id) });
    const alike = !selected && chosen.includes(gear.node.same);
    const body = {
      x: px(gear.x0), y: pz(z0), width: gear.r * 2 * scale, height: (z1 - z0) * scale,
      fill: clash ? RED : planeFill(layout.planes[gear.set ?? id] ?? 0), stroke: alike ? 'var(--accent-strong)' : look.stroke, 'stroke-width': alike ? 2 : look.width, 'stroke-dasharray': alike ? '6 4' : null,
    };
    // A ring is hollow: its rim is drawn, and what runs inside shows through.
    if (gear.internal) Object.assign(body, { 'fill-opacity': '0.35' });
    const cut = !gear.internal ? grooveOf(gear.geometry, gear.width) : null;
    const shape = gear.geometry.worm ? wormBody(gear, handOf(model, gear.node) * viewOf(gear).up, 0, px, pz).body : gear.geometry.cone ? coneBody(gear, px, pz) : cut ? groovedBody(gear, cut, px, pz) : gear.geometry.flange?.edge ? flangedBody(gear, px, pz) : null;
    const drawn = shape ? svg('path', { ...body, x: null, y: null, width: null, height: null, 'stroke-linejoin': 'round', d: shape }) : svg('rect', body);
    holder.appendChild(drawn);
    if (!gear.internal) {
      const teeth = svg('path', {
        fill: 'none', stroke: look.stroke, 'stroke-width': 0.7, opacity: '0.75',
      });
      holder.appendChild(teeth);
      if (!gear.geometry.smooth) turning.push({ id, gear, cut, teeth, body: gear.geometry.worm ? drawn : null, hand: handOf(model, gear.node) * viewOf(gear).up, up: viewOf(gear).up });
    }
    if (!small && !bare && !gear.set && showLabels && gear.width * scale > 15) {
      const [nameX, nameY] = viewOf(gear).screen(x, pz((gear.z0 + gear.z1) / 2));
      names.push(svg('text', {
        x: nameX, y: nameY + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': '600',
        fill: 'var(--text)', 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5,
      }, gear.node.name || id));
    }
  };
  const lying = (it) => !viewOf(it).standing;
  for (const gear of box.gears.filter((g) => held(g) && lying(g))) {
    const holder = svg('g', { class: 'top-shaft', 'data-shaft': gear.set, ...viewOf(gear).group });
    drawGear(gear, holder, false, false, px(gear.x));
    root.appendChild(holder);
  }
  for (const ring of box.gears.filter((g) => g.member === 'ring' && lying(g))) drawPlanets(ring);
  // A rack from above: a bar that slides out through the walls, with a line at every tooth if those are on top.
  const sliding = [];
  const drawRack = ({ id, parent, name, place, z0, z1 }) => {
    const { along, dir, length } = place;
    const [near, far] = [-place.ha, place.hf + place.back].map((n) => dir.x * n);
    const half = Math.abs(along.x) * (length / 2);
    const [from, to] = [Math.min(near, far) - half, Math.max(near, far) + half];
    const twist = (handOf(model, nodeById(model, parent)) * Math.tan((place.geometry.betaDeg || 0) * DEG));
    const middle = (z0 + z1) / 2;
    const lean = (z) => (place.geometry.helix === 'double' ? Math.abs(z - middle) : z - middle) * twist;
    const teeth = dir.y < -0.5 ? Array.from({ length: place.teeth }, (_, i) => (i - (place.teeth - 1) / 2) * place.pitch)
      .map((s) => [z0, middle, z1].map((z, k) => `${k ? 'L' : 'M'}${((along.x * (s + lean(z))) * scale).toFixed(1)} ${pz(z).toFixed(1)}`).join('')).join('') : '';
    const clash = isRed(red, id);
    const look = strokeFor({ selected: id === selectedRack, clash });
    const slide = svg('g', {}, [
      svg('rect', { x: (from * scale).toFixed(1), y: pz(z0).toFixed(1), width: ((to - from) * scale).toFixed(1), height: ((z1 - z0) * scale).toFixed(1), fill: clash ? RED : planeFill(layout.planes[parent] ?? 0), stroke: look.stroke, 'stroke-width': look.width }),
      svg('path', { d: teeth, fill: 'none', stroke: look.stroke, 'stroke-width': 0.7, opacity: '0.75' }),
    ]);
    root.appendChild(svg('g', { class: 'top-shaft', 'data-shaft': id, ...sideView(parent).group }, [slide]));
    const label = !small && showLabels && !corner ? svg('text', {
      x: (from * scale + 6).toFixed(1), y: pz(middle) + 4, 'font-size': 11, 'font-weight': '600',
      fill: 'var(--text)', 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5,
    }, name) : null;
    if (label) names.push(label);
    sliding.push({ id, place, moving: [slide, label].filter(Boolean) });
  };
  // Highest last, because from above the highest is the nearest.
  const standing = [];
  const all = [...box.shafts, ...racks.map((rack) => ({ rack, x: rack.place.x, y: rack.place.y, side: corner && sideOf(model, rack.parent) }))].flatMap((it) => {
    const view = viewOf(it);
    if (!view.standing) return [{ it, high: view.height([it.x, it.y, 0]) }];
    // One that stands up is as many things as there are on it, each at its own height.
    if (it.rack) return [{ high: view.height([0, 0, (it.rack.z0 + it.rack.z1) / 2]), draw: () => rackOnEnd(it.rack, view) }];
    return [
      ...box.gears.filter((g) => it.gearIds.includes(g.id) || it.members.some((m) => m.setId === g.set)).map((g) => ({ high: view.height([0, 0, (g.z0 + g.z1) / 2]), draw: () => gearOnEnd(g, it, view) })),
      { high: Math.max(...[it.design.z0, it.design.z1].map((z) => view.height([0, 0, z]))), draw: () => shaftOnEnd(it, view) },
    ];
  });
  // The same directions, and millimetres, with up as it is in a drawing.
  const onEnd = ({ frame: { X, Y, O } }) => ({ transform: `matrix(${[X[0], X[2], -Y[0], -Y[2]].map((n) => n * scale || 0).join(' ')} ${toX(O[0]).toFixed(2)} ${toZ(O[2]).toFixed(2)})` });
  const placeOnEnd = (view, { x, y }) => { const p = fold(view.frame, [x, y, 0]); return [toX(p[0]), toZ(p[2])]; };
  const say = (view, at, down, text, look = {}) => { const [x, y] = placeOnEnd(view, at); names.push(svg('text', { x, y: y + down, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': '600', fill: 'var(--text)', 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5, ...look }, text)); };
  const gearOnEnd = (gear, shaft, view) => {
    if (gear.within) return;
    const { id } = gear;
    const clash = isRed(red, id);
    const look = strokeFor({ clash, selected: shaft.id === selectedShaft, driven: shaft.role === 'input', grounded: (model.grounds || []).includes(id) });
    const plane = layout.planes[gear.set ?? id] ?? 0;
    const paint = (geometry, more = {}) => gearGroup(geometry, { fill: clash ? RED : planeFill(plane), stroke: look.stroke, strokeWidth: look.width / scale, showPitch: false, halo: true, from: view.frame.Z[1], ...more });
    const holder = svg('g', { class: 'top-shaft', 'data-shaft': gear.set ?? shaft.id, ...onEnd(view) });
    const drawn = gear.member === 'carrier' ? [svg('circle', { r: gear.r, fill: planeFill(plane), 'fill-opacity': 0.5, stroke: look.stroke, 'stroke-width': look.width / scale })]
      : [paint(gear.geometry, { boreProfile: gear.internal ? null : boreOutline(boreSpecOf(gear.node, shaft), { steps: 24 }), features: gear.features })];
    const it = svg('g', {}, drawn);
    holder.appendChild(it);
    standing.push({ it, x: gear.x, y: gear.y, turn: (p) => p?.angles?.[id] ?? 0 });
    if (gear.member === 'ring') for (let i = 0; i < gear.build.planets; i += 1) {
      const planet = svg('g', {}, [paint(geometryOf(model, partById(model, `${gear.set}.planet`)))]);
      holder.appendChild(planet);
      standing.push({ it: planet, x: gear.x, y: gear.y, turn: (p) => p?.planets?.[gear.set]?.[i] ?? 0, arm: gear.build.arm, at: (p) => p?.orbits?.[gear.set]?.[i] ?? (i * 2 * Math.PI) / gear.build.planets });
    }
    root.appendChild(holder);
    if (!small && showLabels && !gear.set) say(view, gear, gear.geometry.d * scale > 60 ? -((shaft.d / 2) * scale + 8) : 4, gear.node.name || id);
  };
  const shaftOnEnd = (shaft, view) => {
    const [selected, clash] = [shaft.id === selectedShaft, isRed(red, `shaft ${shaft.id}`)];
    const line = { stroke: selected ? 'var(--accent-strong)' : clash ? 'var(--danger)' : 'var(--text-dim)', 'stroke-width': (selected || clash ? 1.6 : 1) / scale };
    const at = { cx: shaft.x, cy: -shaft.y };
    const topEnd = view.frame.Z[1] > 0 ? 'bottom' : 'top';
    root.appendChild(svg('g', { class: 'top-shaft', 'data-shaft': shaft.id, ...onEnd(view) }, [
      ...(shaft.bearings.some((b) => b.side === topEnd) && !shaft.motor ? [svg('circle', { ...at, r: shaft.bearing.D / 2, fill: shaft.bearing.kind ? 'var(--solid-bush)' : 'var(--panel)', 'fill-opacity': 0.6, stroke: 'var(--text-dim)', 'stroke-width': 0.8 / scale, 'stroke-dasharray': `${4 / scale} ${2 / scale}` })] : []),
      ...(shaft.motor?.side === topEnd ? [svg('path', { d: `${shaft.motor.face.map((p, i) => `${i ? 'L' : 'M'}${shaft.x + p.x} ${-(shaft.y + p.y)}`).join('')}Z`, fill: 'var(--border-strong)', 'fill-opacity': 0.55, ...line })] : []),
      svg('circle', { ...at, r: Math.max(1.5 / scale, (shaft.design.body || shaft.d) / 2), fill: clash ? RED : selected ? 'var(--accent-soft)' : 'var(--panel-2)', ...line }),
    ]));
    const out = [topEnd, 'both'].includes(shaft.exit);
    if (!small && showLabels && (out || shaft.motor?.side === topEnd)) say(view, shaft, (shaft.d / 2) * scale + 13, shaft.motor ? 'Motor' : shaft.role === 'input' ? 'in' : 'out', { 'font-size': 10, fill: shaft.role === 'input' ? 'var(--ok)' : 'var(--accent-strong)' });
  };
  const rackOnEnd = ({ id, name, place }, view) => {
    const clash = isRed(red, id);
    const it = svg('path', { d: `${place.corners.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x} ${-y}`).join('')}Z`, fill: clash ? RED : planeFill(1), stroke: clash ? 'var(--danger)' : id === selectedRack ? 'var(--accent-strong)' : 'var(--border-strong)', 'stroke-width': 1 / scale });
    root.appendChild(svg('g', { class: 'top-shaft', 'data-shaft': id, ...onEnd(view) }, [it]));
    standing.push({ it, slide: place.along, id });
    if (!small && showLabels) say(view, place, 4, name);
  };
  for (const { it: shaft, draw } of all.sort((a, b) => a.high - b.high)) {
    if (draw) { draw(); continue; }
    if (shaft.rack) { drawRack(shaft.rack); continue; }
    const view = viewOf(shaft);
    const selected = shaft.id === selectedShaft;
    const holder = svg('g', { class: 'top-shaft', 'data-shaft': shaft.id, ...view.group });
    const out = (side) => shaft.exit === side || shaft.exit === 'both';
    const half = Math.max(1.5, (shaft.design.body * scale) / 2);
    const x = px(shaft.x);
    const asMade = shaft.still || shaft.motor;
    const y0 = asMade ? pz(shaft.design.z0) : pz(shaft.z0) - (out('top') ? MARK : 0);
    const y1 = asMade ? pz(shaft.design.z1) : pz(shaft.z1) + (out('bottom') ? MARK : 0);

    const clash = isRed(red, `shaft ${shaft.id}`);
    holder.appendChild(svg('rect', {
      x: x - half, y: y0, width: half * 2, height: Math.max(1, y1 - y0), rx: Math.min(2, half),
      fill: clash ? RED : selected ? 'var(--accent-soft)' : 'var(--panel-2)',
      stroke: selected ? 'var(--accent-strong)' : clash ? 'var(--danger)' : 'var(--text-faint)', 'stroke-width': selected || clash ? 1.6 : 1,
    }));
    if (!asMade) for (const b of shaft.bearings) holder.append(...bearingMarks(shaft, b, px, pz));
    for (const part of motorsOn(shaft)) {
      // The ears of a servo are wider than its case.
      const { servo } = shaft.motor;
      const [left, right] = [Math.min, Math.max].map((most) => px(shaft.x + most(...shaft.motor.face.map((p) => p.x))));
      const [y, tall] = [pz(part.z0), (part.z1 - part.z0) * scale];
      const hit = isRed(red, `motor ${shaft.id}`);
      for (const [face, z0, z1] of servo ? [[servo.case, part.z0, part.z1], [shaft.motor.face, part.ears.z0, part.ears.z1]] : [[shaft.motor.face, part.z0, part.z1]]) holder.appendChild(svg('rect', { x: px(shaft.x + Math.min(...face.map((p) => p.x))).toFixed(1), y: pz(z0).toFixed(1), width: ((Math.max(...face.map((p) => p.x)) - Math.min(...face.map((p) => p.x))) * scale).toFixed(1), height: ((z1 - z0) * scale).toFixed(1), rx: 2, fill: hit ? RED : 'var(--border-strong)', stroke: hit ? 'var(--danger)' : selected ? 'var(--accent-strong)' : 'var(--text-dim)', 'stroke-width': selected ? 1.6 : 1 }));
      const [nameX, nameY] = view.screen((left + right) / 2, y + tall / 2);
      if (!small && showLabels && tall > 16) names.push(svg('text', {
        x: nameX, y: nameY + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': '600', fill: 'var(--text)', 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5,
      }, shaft.motor.type === 'own' ? 'Motor' : shaft.motor.label));
    }
    for (const part of nutsOn(shaft)) {
      const [from, way] = part.side === 'top' ? [part.z1, -1] : [part.z0, 1];
      for (const shape of nutOutline(part.nut)) {
        holder.appendChild(svg('path', {
          d: `${shape.map(({ a, r }, i) => `${i ? 'L' : 'M'}${px(shaft.x + r).toFixed(1)} ${pz(from + way * a).toFixed(1)}`).join('')}Z`,
          fill: 'var(--border-strong)', stroke: selected ? 'var(--accent-strong)' : 'var(--text-dim)', 'stroke-width': 0.8, 'stroke-linejoin': 'round',
        }));
      }
    }

    for (const id of shaft.gearIds) drawGear(box.gears.find((g) => g.id === id), holder, selected, shaft.role === 'input', x);

    // Pins go round with their gear, so they are placed in `apply`.
    for (const pin of pins.filter((p) => shaft.gearIds.includes(p.gear.id))) {
      const rects = spotsOf(pin.f).map(() => svg('rect', {
        y: pz(pin.z0).toFixed(1), width: Math.max(1, pin.f.d * scale).toFixed(1), height: Math.max(1, (pin.z1 - pin.z0) * scale).toFixed(1),
        fill: pin.look, stroke: 'var(--text-dim)', 'stroke-width': 0.7,
      }));
      holder.append(...rects);
      going.push({ ...pin, rects });
    }

    for (const side of ['top', 'bottom']) if (out(side) && !bare && !shaft.motor) {
      const [arrow, word] = exitMark(shaft, side, x, side === 'top' ? y0 : y1, half);
      holder.append(arrow);
      if (!corner) { holder.append(word); continue; }
      // The word stays upright, just past the end of the arrow or beside it.
      const end = view.screen(x, (side === 'top' ? y0 : y1) + (side === 'top' ? -1 : 1) * 4);
      const flat = Math.abs(view.frame.Z[0]) > 0.5;
      word.setAttribute('x', (end[0] + (flat ? 0 : half + 5)).toFixed(1));
      word.setAttribute('y', (end[1] + (flat ? -half - 5 : 3)).toFixed(1));
      if (flat) word.setAttribute('text-anchor', 'middle');
      names.push(word);
    }
    root.appendChild(holder);
  }

  // Belts and chains run over the top of their wheels, straight from one to the
  // other: shifted across, a chain visibly runs at a slant.
  for (const node of model.nodes.filter((n) => n.link === 'belt' || n.link === 'chain')) {
    const [a, b] = chainEnds(model, node).map((n) => box.gears.find((g) => g.id === n.id));
    if (!a || !b) continue;
    const view = viewOf(a);
    if (view.standing) {
      if (layout.loops[node.id]) root.append(svg('g', { ...onEnd(view), 'pointer-events': 'none' }, [svg('path', { d: loopPath(layout.loops[node.id], (x) => x, (y) => -y, 1), fill: 'none', stroke: isRed(red, `band ${node.id}`) ? 'var(--danger)' : 'var(--text-dim)', 'stroke-width': 3 / scale, opacity: '0.6' })]));
      continue;
    }
    const line = { x1: px(a.x), x2: px(b.x), y1: pz(a.rows[rowOf(model, node, a.id)]), y2: pz(b.rows[rowOf(model, node, b.id)]), 'pointer-events': 'none' };
    const wide = Math.max(2, (node.belt ? beltWidthOf(node) : Math.min(a.rowWidth, b.rowWidth) * (node.link === 'chain' ? 1.6 : 0.8)) * scale);
    root.append(...[
      svg('line', { ...line, stroke: isRed(red, `band ${node.id}`) ? 'var(--danger)' : 'var(--text-dim)', 'stroke-width': wide, opacity: '0.35' }),
      ...(node.link === 'chain' ? [svg('line', { ...line, stroke: 'var(--text)', 'stroke-width': wide * 0.6, 'stroke-dasharray': `2 ${Math.max(2, a.geometry.pitch * scale - 2).toFixed(1)}`, opacity: '0.5' })] : []),
    ].map((it) => (corner ? svg('g', view.group, [it]) : it)));
  }
  root.append(...names);

  const apply = (phases) => {
    for (const { id, place, moving } of sliding) for (const it of moving) it.setAttribute('transform', `translate(${px(place.x + place.along.x * (phases?.racks?.[id] ?? 0)).toFixed(2)} 0)`);
    for (const t of turning) {
      const angle = t.up * (phases?.angles?.[t.id] ?? 0);
      if (!t.body) { t.teeth.setAttribute('d', toothLines(t.gear, t.hand, angle, px, pz, t.cut)); continue; }
      const { body, crests } = wormBody(t.gear, t.hand, angle, px, pz);
      t.body.setAttribute('d', body);
      t.teeth.setAttribute('d', crests);
    }
    for (const { it, x, y, turn, arm = 0, at, slide, id } of standing) {
      const [s, theta] = [phases?.racks?.[id] ?? 0, at?.(phases) ?? 0];
      it.setAttribute('transform', slide ? `translate(${(slide.x * s).toFixed(3)} ${(-slide.y * s).toFixed(3)})`
        : `translate(${(x + arm * Math.cos(theta)).toFixed(3)} ${(-y - arm * Math.sin(theta)).toFixed(3)}) rotate(${((-turn(phases) * 180) / Math.PI).toFixed(3)})`);
    }
    for (const { set, x, arm, wide, rects } of orbiting) rects.forEach((rect, i) => rect.setAttribute('x', px(x + arm * Math.cos(phases?.orbits?.[set]?.[i] ?? (i * 2 * Math.PI) / rects.length) - wide / 2).toFixed(1)));
    for (const { gear, f, rects } of going) {
      const turned = -((phases?.angles?.[gear.id] ?? 0) * 180) / Math.PI;
      spotsOf({ ...f, start: f.start + turned }).forEach(({ x }, i) => rects[i].setAttribute('x', px(gear.x + x - f.d / 2).toFixed(1)));
    }
  };
  apply(null);
  if (!small) root.appendChild(scaleBar(scale, { x: 10, y: H - 20, grid: showGrid ? gridStep(scale) : 0 }));
  if (onPick) {
    root.addEventListener('click', (event) => {
      const id = event.target.closest('[data-shaft]')?.dataset.shaft;
      if (id) onPick(id);
      else if (onBox && event.target.closest('[data-box]')) onBox();
    });
  }
  return { node: root, apply, scale };
}

/** A gear with a groove round it, seen on its edge: notched at both sides, with the groove running across. */
function groovedBody(gear, cut, px, pz) {
  const middle = (gear.z0 + gear.z1) / 2;
  const [a, b] = [middle - cut.width / 2, middle + cut.width / 2];
  const n = (v) => v.toFixed(2);
  const [left, right] = [[gear.x0, cut.depth], [gear.x1, -cut.depth]].map(([x, deep]) => ({ out: n(px(x)), in: n(px(x + deep)) }));
  const notch = ({ out, in: deep }, from, to) => (cut.shape === 'vee'
    ? `L${out} ${n(pz(from))}L${deep} ${n(pz(middle))}L${out} ${n(pz(to))}`
    : `L${out} ${n(pz(from))}L${deep} ${n(pz(from))}L${deep} ${n(pz(to))}L${out} ${n(pz(to))}`);
  const across = (z, deep) => `M${deep ? left.in : left.out} ${n(pz(z))}H${deep ? right.in : right.out}`;
  return `M${left.out} ${n(pz(gear.z0))}H${right.out}${notch(right, a, b)}L${right.out} ${n(pz(gear.z1))}H${left.out}${notch(left, b, a)}Z`
    + across(a, cut.shape === 'square') + across(b, cut.shape === 'square') + (cut.shape === 'vee' ? across(middle, true) : '');
}

/** A worm seen from the side: its edge goes in and out with the thread, and runs along as it turns. */
function wormBody(gear, hand, angle, px, pz) {
  const { edge, crests } = wormSide(gear.geometry, gear.width, hand, angle);
  const path = (points) => points.map(({ u, z }, i) => `${i ? 'L' : 'M'}${px(gear.x + u).toFixed(1)} ${pz(gear.z0 + z).toFixed(1)}`).join('');
  return { body: `${path(edge)}Z`, crests: crests.map(path).join('') };
}

/** A bevel gear seen on its edge: narrow at the end where its shaft crosses the other one. */
function coneBody(gear, px, pz) {
  const side = bevelBlank(gear.geometry.cone);
  const at = (way) => ({ a, r }) => `${px(gear.x + way * r).toFixed(1)} ${pz(zAt(gear, a)).toFixed(1)}`;
  return `M${[...side.map(at(1)), ...[...side].reverse().map(at(-1))].join('L')}Z`;
}

/** A pulley seen on its edge: a flange at each side, and the teeth between them. Or more rows of that. */
function flangedBody(gear, px, pz) {
  const { geometry: { ra, reach, flange }, x, z0, width } = gear;
  const steps = flangeSteps(gear.geometry, width);
  const at = (side, { z, r }) => `L${px(x + side * Math.max(r, ra)).toFixed(1)} ${pz(z0 + z).toFixed(1)}`;
  const across = (z, r) => rowsIn(gear.geometry, width).flatMap((row) => [row.z0 + z, row.z1 - z]).map((h) => `M${px(x - r).toFixed(1)} ${pz(z0 + h).toFixed(1)}H${px(x + r).toFixed(1)}`).join('');
  return `M${steps.map((p) => at(1, p)).join('').slice(1)}${steps.reverse().map((p) => at(-1, p)).join('')}Z${across(flange.foot, ra)}${flange.shape === 'slope' ? across(flange.rim, reach) : ''}`;
}

/**
 * The tooth lines you would see from above: the ones on the upper half of the
 * gear, crowding together towards its edges as they turn away from you.
 */
function toothLines(gear, hand, angle, px, pz, cut = null) {
  const { z: count, r, ra, betaDeg = 0, helix, flange, cone } = gear.geometry;
  const twist = (hand * Math.tan(betaDeg * DEG)) / r;       // radians per mm along the shaft
  const middle = (gear.z0 + gear.z1) / 2;
  // A herringbone is two opposite halves meeting in the middle.
  const lean = (z) => (helix === 'double' ? Math.abs(z - middle) - gear.width / 4 : z - middle) * twist;
  // Each run is one unbroken line; a groove breaks it in two.
  const edge = flange?.foot ?? 0;
  // How far out the tips are at a place along the shaft. On a cone they run in towards the crossing.
  const [wide, tall] = cone ? [zAt(gear, cone.tipAt), zAt(gear, cone.k * cone.tipAt)] : [];
  const out = (z) => (cone ? cone.tip * (1 + ((cone.k - 1) * (z - wide)) / (tall - wide)) : ra);
  const runs = cone ? [[wide, tall]] : helix !== 'double' ? rowsIn(gear.geometry, gear.width).map((row) => [gear.z0 + row.z0 + edge, gear.z0 + row.z1 - edge]) : !cut ? [[gear.z0, middle, gear.z1]]
    : [[gear.z0, middle - cut.width / 2], [middle + cut.width / 2, gear.z1]];
  const pitch = (2 * Math.PI) / count;
  const missing = gear.geometry.cut;

  // More lines than pixels is just grey, so a very fine gear shows every other one.
  const every = Math.max(1, Math.ceil((count * 3) / ((px(gear.x1) - px(gear.x0)) * Math.PI)));
  let d = '';
  for (let i = 0; i < count; i += every) for (const stops of missing && !missing.teeth.includes(i) ? [] : runs) {
    const points = stops.map((z) => {
      const phi = angle + (missing?.turn ?? 0) + i * pitch + lean(z);
      return { up: Math.sin(phi), x: px(gear.x + out(z) * Math.cos(phi)), y: pz(z) };
    });
    if (points.some((p) => p.up < 0)) continue;
    d += points.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  }
  return d;
}

/** A ball bearing in section: a crossed box either side of the shaft. A bush is plain brass. */
function bearingMarks(shaft, bearing, px, pz) {
  const { D, d } = shaft.bearing;
  const y0 = pz(bearing.z0);
  const y1 = pz(bearing.z1);
  return [[-D / 2, -d / 2], [d / 2, D / 2]].map(([from, to]) => {
    const x0 = px(shaft.x + from);
    const x1 = px(shaft.x + to);
    return svg('path', {
      class: 'bearing',
      d: `M ${x0} ${y0} H ${x1} V ${y1} H ${x0} Z${shaft.bearing.kind ? '' : ` M ${x0} ${y0} L ${x1} ${y1} M ${x1} ${y0} L ${x0} ${y1}`}`,
      fill: shaft.bearing.kind ? 'var(--solid-bush)' : 'var(--panel)', stroke: 'var(--text-dim)', 'stroke-width': 0.8,
    });
  });
}

/** Which way the power goes at a shaft end: an arrow in or out, and the word. */
function exitMark(shaft, side, x, y, half) {
  const outwards = side === 'top' ? -1 : 1;
  const way = shaft.role === 'input' ? -outwards : outwards;
  const colour = shaft.role === 'input' ? 'var(--ok)' : 'var(--accent-strong)';
  const at = y + outwards * 7;
  return [
    svg('path', {
      d: `M ${x - 4} ${at - way * 2} L ${x} ${at + way * 3} L ${x + 4} ${at - way * 2}`,
      fill: 'none', stroke: colour, 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }),
    svg('text', {
      x: x + half + 5, y: y - outwards * 8 + 3, 'font-size': 10, 'font-weight': '600', fill: colour,
      'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3,
    }, shaft.role === 'input' ? 'in' : 'out'),
  ];
}
