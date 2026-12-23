/**
 * DXF export. Pure — takes geometry, returns a string.
 *
 * R12 (AC1009) on purpose. It is the oldest and dullest DXF there is, which is
 * exactly why every CAM package, laser cutter and CNC controller still reads
 * it. Everything is a POLYLINE of straight segments or a CIRCLE, so there is no
 * spline interpretation to disagree about — what the tool cuts is what the
 * profile generator produced, to the number of samples it was given.
 *
 * DXF is a stream of (group code, value) pairs on alternate lines. That is the
 * whole format.
 *
 * Model coordinates are already y-up millimetres, which is exactly what DXF
 * wants, so unlike the SVG renderer nothing is flipped on the way out.
 */

import { gearGeometry } from './gearmath.js';
import { gearOutline, rimRadius } from './involute.js';
import { curveOf } from './oval.js';
import { bevelBlank } from './bevel.js';
import { wormSide } from './worm.js';
import { geometryOf, planetarySpec } from './train.js';
import { shaftOutline, slotOutline } from './shaft.js';
import { ringMount } from './stages.js';
import { spotsOf } from './holes.js';
import { racksOf, rackOutline } from './rack.js';

/** The layers a gear drawing is split across, so the cutter can pick one. */
export const DXF_LAYERS = {
  profile: { name: 'GEAR_PROFILE', colour: 7 },
  bore: { name: 'BORE', colour: 7 },
  pins: { name: 'PINS', colour: 6 },
  hollow: { name: 'HOLLOW', colour: 6 },
  pitch: { name: 'PITCH_CIRCLE', colour: 3 },
  reference: { name: 'REFERENCE', colour: 8 },
  centre: { name: 'CENTRE_MARK', colour: 1 },
  box: { name: 'ENCLOSURE', colour: 5 },
};

const n = (value) => (Number.isFinite(value) ? Number(value).toFixed(6) : '0.000000');

/** One (code, value) pair. */
const pair = (code, value) => `${code}\n${value}\n`;

export const polyline = (points, { layer = 'GEAR_PROFILE', closed = true } = {}) =>
  ({ type: 'polyline', points, layer, closed });

export const circle = (cx, cy, r, { layer = 'REFERENCE' } = {}) =>
  ({ type: 'circle', cx, cy, r, layer });

export const line = (x1, y1, x2, y2, { layer = 'CENTRE_MARK' } = {}) =>
  ({ type: 'line', x1, y1, x2, y2, layer });

function entityText(entity) {
  if (entity.type === 'circle') {
    return pair(0, 'CIRCLE') + pair(8, entity.layer)
      + pair(10, n(entity.cx)) + pair(20, n(entity.cy)) + pair(30, '0.000000')
      + pair(40, n(entity.r));
  }
  if (entity.type === 'line') {
    return pair(0, 'LINE') + pair(8, entity.layer)
      + pair(10, n(entity.x1)) + pair(20, n(entity.y1)) + pair(30, '0.000000')
      + pair(11, n(entity.x2)) + pair(21, n(entity.y2)) + pair(31, '0.000000');
  }
  // A closed POLYLINE: flag 70 = 1, then one VERTEX each, then SEQEND.
  let out = pair(0, 'POLYLINE') + pair(8, entity.layer) + pair(66, 1)
    + pair(70, entity.closed ? 1 : 0)
    + pair(10, '0.000000') + pair(20, '0.000000') + pair(30, '0.000000');
  for (const point of entity.points) {
    out += pair(0, 'VERTEX') + pair(8, entity.layer)
      + pair(10, n(point.x)) + pair(20, n(point.y)) + pair(30, '0.000000');
  }
  return out + pair(0, 'SEQEND') + pair(8, entity.layer);
}

/** A complete DXF document holding the given entities. */
export function dxfDocument(entities, { units = 4 } = {}) {
  const layers = [...new Set(entities.map((e) => e.layer))];
  const known = Object.values(DXF_LAYERS);

  let out = '';
  // HEADER — $INSUNITS 4 means millimetres, so nothing arrives scaled by 25.4.
  out += pair(0, 'SECTION') + pair(2, 'HEADER')
    + pair(9, '$ACADVER') + pair(1, 'AC1009')
    + pair(9, '$INSUNITS') + pair(70, units)
    + pair(0, 'ENDSEC');

  out += pair(0, 'SECTION') + pair(2, 'TABLES')
    + pair(0, 'TABLE') + pair(2, 'LAYER') + pair(70, layers.length);
  for (const name of layers) {
    const colour = known.find((l) => l.name === name)?.colour ?? 7;
    out += pair(0, 'LAYER') + pair(2, name) + pair(70, 0) + pair(62, colour) + pair(6, 'CONTINUOUS');
  }
  out += pair(0, 'ENDTAB') + pair(0, 'ENDSEC');

  out += pair(0, 'SECTION') + pair(2, 'ENTITIES');
  for (const entity of entities) out += entityText(entity);
  out += pair(0, 'ENDSEC') + pair(0, 'EOF');
  return out;
}

/**
 * One gear as DXF entities, at a given centre and rotation.
 *
 * `reference` adds the pitch, base and root circles on their own layer — not
 * cutting geometry, but the lines an inspector or a drawing wants.
 */
export function gearEntities(geometry, outline, {
  cx = 0, cy = 0, angle = 0, bore = 0, reference = true, rim = null, boreProfile = null, features = [],
} = {}) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const place = (p) => ({ x: cx + p.x * cos - p.y * sin, y: cy + p.x * sin + p.y * cos });

  // A cone or a worm cannot be cut out of a plate, so its teeth are only there to look at.
  const entities = [polyline(outline.map(place), { layer: (geometry.cone || geometry.worm ? DXF_LAYERS.reference : DXF_LAYERS.profile).name })];

  if (geometry.internal && rim) {
    entities.push(circle(cx, cy, rim, { layer: DXF_LAYERS.profile.name }));
  }
  // A keyway or a spline is a shape, not a circle, so it goes out as a
  // polyline on the same layer — and it turns with the gear, because a keyway
  // has to line up with the shaft.
  if (boreProfile?.length) {
    entities.push(polyline(boreProfile.map(place), { layer: DXF_LAYERS.bore.name }));
    // The hollow for the arm of a servo does not go through, so a cutter has to leave it alone.
    if (boreProfile.pocket) entities.push(polyline(boreProfile.pocket.loop.map(place), { layer: DXF_LAYERS.hollow.name }));
  } else if (bore > 0) {
    entities.push(circle(cx, cy, bore, { layer: DXF_LAYERS.bore.name }));
  }

  // Holes are cut with the shaft hole. Pins stand on the gear, so they get a layer of
  // their own that a cutter can leave alone.
  for (const f of features) for (const spot of spotsOf(f)) {
    const { x, y } = place(spot);
    entities.push(circle(x, y, f.d / 2, { layer: (f.kind === 'pin' ? DXF_LAYERS.pins : DXF_LAYERS.bore).name }));
  }

  if (reference) {
    if (geometry.shape) entities.push(polyline(curveOf(geometry.shape).map(place), { layer: DXF_LAYERS.pitch.name }));
    else {
      entities.push(circle(cx, cy, geometry.r, { layer: DXF_LAYERS.pitch.name }));
      entities.push(circle(cx, cy, geometry.rb, { layer: DXF_LAYERS.reference.name }));
    }
    if (geometry.reach > geometry.ra) entities.push(circle(cx, cy, geometry.reach, { layer: DXF_LAYERS.reference.name }));
    const mark = geometry.m * 1.5;
    entities.push(line(cx - mark, cy, cx + mark, cy));
    entities.push(line(cx, cy - mark, cx, cy + mark));
  }
  return entities;
}

/**
 * A bevel gear before its teeth are cut, seen from the side with its shaft lying down: what to turn on a lathe. The crossing is at 0.
 * Or a worm, with its thread drawn on it for the eye.
 */
export function blankEntities(geometry, { bore = 0, width = 0, hand = 1 } = {}) {
  const { cone, worm } = geometry;
  if (worm) {
    const { edge, crests } = wormSide(geometry, width, hand);
    const lay = ({ u, z }) => ({ x: z, y: u });
    return [
      polyline([[0, -1], [width, -1], [width, 1], [0, 1]].map(([x, way]) => ({ x, y: way * geometry.ra })), { layer: DXF_LAYERS.profile.name }),
      polyline(edge.map(lay), { layer: DXF_LAYERS.reference.name }),
      ...crests.flatMap((c) => c.slice(1).map((p, i) => line(c[i].z, c[i].u, p.z, p.u, { layer: DXF_LAYERS.reference.name }))),
      ...(bore > 0 ? [1, -1].map((way) => line(0, way * bore, width, way * bore, { layer: DXF_LAYERS.bore.name })) : []),
      ...[1, -1].map((way) => line(0, way * geometry.r, width, way * geometry.r, { layer: DXF_LAYERS.pitch.name })),
      line(-geometry.m, 0, width + geometry.m, 0),
    ];
  }
  const side = bevelBlank(cone);
  const at = (way) => ({ a, r }) => ({ x: a, y: way * r });
  return [
    polyline([...side.map(at(1)), ...[...side].reverse().map(at(-1))], { layer: DXF_LAYERS.profile.name }),
    ...(bore > 0 ? [1, -1].map((way) => line(cone.front, way * bore, cone.back, way * bore, { layer: DXF_LAYERS.bore.name })) : []),
    // The pitch cone, all the way to where the shafts cross.
    ...[1, -1].map((way) => line(0, 0, cone.pitch, way * geometry.r, { layer: DXF_LAYERS.pitch.name })),
    line(-geometry.m, 0, cone.back + geometry.m, 0),
  ];
}

/** A bare shaft seen from the side, its key slots as seen from above, and its centre line. */
export const shaftEntities = (design) => [
  polyline(shaftOutline(design), { layer: DXF_LAYERS.profile.name }),
  // Seen with a corner of the hexagon at the top, its other two edges are halfway.
  ...design.steps.filter((s) => s.hex).flatMap((s) => [s.d / 4, -s.d / 4].map((y) => line(s.z0, y, s.z1, y))),
  ...design.cuts.filter((cut) => cut.kind === 'key').map((cut) => polyline(slotOutline(cut), { layer: DXF_LAYERS.bore.name })),
  line(design.z0 - 5, 0, design.z1 + 5, 0),
];

/** Filename-safe name for a gear, so downloads do not collide. */
export const dxfFilename = (parts) =>
  `${parts.filter(Boolean).join('-').replace(/[^\w.-]+/g, '_')}.dxf`;

/** Flat shapes with holes in them, such as a gasket. Round holes go out as circles. */
export const sheetEntities = (shapes) => shapes.flatMap(({ loop, holes, round }) => [
  ...[loop, ...holes].map((l) => polyline(l, { layer: DXF_LAYERS.box.name })),
  ...round.map((l) => {
    const [x, y] = ['x', 'y'].map((k) => l.reduce((sum, p) => sum + p[k], 0) / l.length);
    return circle(x, y, Math.hypot(l[0].x - x, l[0].y - y), { layer: DXF_LAYERS.bore.name });
  }),
]);

/* ------------------------------------------------------------- a train -- */

/**
 * A whole gear train as DXF entities, in real millimetres at real centres.
 *
 * This is the reason positions are derived rather than stored: what comes out
 * here is a drawing you could cut and bolt together, with every centre distance
 * exactly m·(z₁ + z₂)/2, because that is the only number the layout could have
 * produced.
 *
 * Each gear is put on its own layer so a cutter can take one at a time.
 */
export function trainEntities(model, layout, {
  phases = null, reference = false, bore = 0, steps = 20, boreFor = null, featuresFor = null, setFor = null, enclosure = [], drills = [], split = null,
} = {}) {
  const entities = [];
  const at = (nodeId) => layout.positions[nodeId];
  // What would lie on top of something else goes in a row below: the plate of every carrier,
  // and each stage that stands right behind another one.
  const seen = [];
  const row = { x: layout.bounds.minX, y: Math.min(layout.bounds.minY, ...enclosure.flat().map((p) => p.y)) - 10 };
  const beside = (r) => { const spot = { x: row.x + r, y: row.y - r }; row.x += 2 * r + 10; return spot; };
  for (const loop of enclosure) entities.push(polyline(loop, { layer: DXF_LAYERS.box.name }));
  if (split) entities.push(line(split.from.x, split.from.y, split.to.x, split.to.y));
  for (const { x, y, r, loop } of drills) entities.push(loop ? polyline(loop, { layer: DXF_LAYERS.bore.name }) : circle(x, y, r, { layer: DXF_LAYERS.bore.name }));

  for (const node of model.nodes) {
    const centre = at(node.id);
    if (!centre) continue;

    if (node.kind === 'planetary') {
      const spec = planetarySpec(model, node);
      const ring = { ...gearGeometry({ m: spec.m, z: spec.zRing, alphaDeg: spec.alphaDeg, play: spec.play, internal: true }), rim: ringMount(model, node)?.rim };
      const behind = seen.some((p) => Math.hypot(p.x - centre.x, p.y - centre.y) < 1e-6);
      seen.push(centre);
      const { x, y } = behind ? beside(rimRadius(ring)) : centre;
      const cuts = setFor?.(node.id);
      entities.push(...gearEntities(ring, gearOutline(ring, { flankSteps: steps }), {
        cx: x, cy: y, angle: phases?.angles?.[`${node.id}.ring`] || 0,
        reference, rim: rimRadius(ring), features: cuts?.ring,
      }));

      const sun = gearGeometry({ m: spec.m, z: spec.zSun, alphaDeg: spec.alphaDeg, play: spec.play });
      entities.push(...gearEntities(sun, gearOutline(sun, { flankSteps: steps }), {
        cx: x, cy: y, angle: phases?.angles?.[`${node.id}.sun`] || 0, reference, bore, boreProfile: cuts?.sun,
      }));

      const planet = gearGeometry({ m: spec.m, z: spec.zPlanet, alphaDeg: spec.alphaDeg, play: spec.play });
      const planetOutline = gearOutline(planet, { flankSteps: steps });
      (layout.planets[node.id] || []).forEach((position, index) => {
        entities.push(...gearEntities(planet, planetOutline, {
          cx: position.x + x - centre.x, cy: position.y + y - centre.y,
          angle: phases?.planets?.[node.id]?.[index] || 0,
          reference, bore, boreProfile: cuts?.planet,
        }));
      });
      if (cuts) {
        const { r, bore: hole, pins } = cuts.carrier;
        const spot = beside(r);
        const place = (p) => ({ x: spot.x + p.x, y: spot.y + p.y });
        entities.push(circle(spot.x, spot.y, r, { layer: DXF_LAYERS.profile.name }), polyline(hole.map(place), { layer: DXF_LAYERS.bore.name }),
          ...spotsOf(pins).map((p) => circle(place(p).x, place(p).y, pins.d / 2, { layer: DXF_LAYERS.bore.name })));
      }
      continue;
    }

    const geometry = geometryOf(model, node);
    entities.push(...gearEntities(geometry, gearOutline(geometry, { flankSteps: steps }), {
      cx: centre.x, cy: centre.y, angle: phases?.angles?.[node.id] || 0,
      reference, bore: geometry.internal ? 0 : bore,
      boreProfile: geometry.internal ? null : boreFor?.(node) ?? null,
      features: featuresFor?.(node) ?? [],
      rim: geometry.internal ? rimRadius(geometry) : null,
    }));
  }
  for (const { id } of racksOf(model)) {
    const place = layout.racks[id];
    const s = phases?.racks?.[id] ?? 0;
    // Drawn on its own its teeth point up; here they point at the gear.
    const put = ({ x, y }) => ({ x: place.x + place.along.x * (x + s) - place.dir.x * y, y: place.y + place.along.y * (x + s) - place.dir.y * y });
    entities.push(polyline(rackOutline(place).map(put), { layer: DXF_LAYERS.profile.name }));
    for (const spot of place.holes?.spots ?? []) { const { x, y } = put(spot); entities.push(circle(x, y, spot.r, { layer: DXF_LAYERS.bore.name })); }
  }
  return entities;
}
