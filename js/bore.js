/**
 * Bores, keyways and splines. Pure.
 *
 * A gear that cannot be fixed to its shaft is an ornament. This is the part
 * that turns a profile into a component: how the torque actually gets from the
 * shaft into the teeth.
 *
 * Every feature here is the same shape underneath — a circle with slots cut
 * radially outward from it. A single keyway is one slot. A double keyway is two
 * at 180°. A straight-sided spline is six or eight of them evenly spaced. So
 * there is one generator, and the standards tables only choose its numbers. The
 * hexagon is the exception: six corners, and nothing else to work out.
 *
 * Coordinates match `involute.js`: x right, y **up**, origin at the axis.
 */

const TAU = Math.PI * 2;

export const BORE_TYPES = {
  plain: { id: 'plain', label: 'Plain', hint: 'A round hole. Held by a grub screw, a press fit or adhesive.' },
  keyway: { id: 'keyway', label: 'Keyway', hint: 'One parallel key. The usual way of driving a gear from a shaft.' },
  keyway2: { id: 'keyway2', label: 'Two keyways', hint: 'Two keys at 180°. Twice the torque, and balanced.' },
  spline: { id: 'spline', label: 'Spline', hint: 'Straight-sided splines. Much more torque, and the gear can slide along the shaft.' },
  hex: { id: 'hex', label: 'Hexagon', hint: 'A six-sided hole on a six-sided shaft. No key to make or lose, and easy to print.' },
  flat: { id: 'flat', label: 'Flat side', hint: 'A round hole with one flat side, for a shaft with a flat on it. Many small motors have one, and it is easy to print.' },
};

/* ------------------------------------------------------------ hexagons -- */

/**
 * Hexagonal bar that is sold, mm across the flats: 10 and up from one stockist's
 * list (Voss, cold drawn to EN 10278, h11). 6 and 8 are where the ranges of two
 * others start.
 */
export const HEX_BARS = Object.freeze([6, 8, 10, 12, 13, 14, 17, 19, 22, 24, 27, 30, 32, 36, 41, 46, 50, 55, 60, 65]);

/** The two ways to get a hexagon: buy the whole bar six-sided, or cut flats on a round one. */
export const HEX_SHAFTS = { bar: 'Hex bar', cut: 'Cut on round bar' };

/** How much wider than the shaft the hole is, mm across the flats. A printed one does not go on without it. */
export const HEX_PLAY = 0.2;

/** Across the flats of the shaft: the bar itself, or the biggest hexagon a round bar has room for, to the half millimetre. */
export const flatsOf = (d, kind = 'bar') => (kind === 'cut' ? Math.floor(d * Math.sqrt(3)) / 2 || d * 0.8 : d);

/** From corner to corner of a hexagon. */
export const cornersOf = (flats) => (flats * 2) / Math.sqrt(3);

/** A hexagon with a corner on the +y axis, where a keyway would be. */
export const hexagon = (flats, phase = 0) => Array.from({ length: 6 }, (_, i) => {
  const a = phase + TAU / 4 + (TAU * i) / 6;
  return { x: (cornersOf(flats) / 2) * Math.cos(a), y: (cornersOf(flats) / 2) * Math.sin(a) };
});

/**
 * A circle with one side cut off flat, at height `y` above its middle: the shaft of
 * many small motors, and the hole for it. The flat is on top, where a keyway would be.
 */
export const flatted = (r, y, { phase = 0, steps = 48 } = {}) => {
  const end = Math.asin(Math.max(-1, Math.min(1, y / r)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = phase + TAU / 2 - end + ((TAU / 2 + 2 * end) * i) / steps;
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
};

/* ------------------------------------------------------------- keyways -- */

/**
 * Parallel keys to DIN 6885-1 / ISO 773, by shaft diameter.
 *
 * `b` is the key width, `h` its height, `t2` how deep the slot goes into the
 * hub, measured out from the bore surface, and `t1` how deep it goes into the
 * shaft, measured in. Together they are a little more than `h`, so the key never
 * bottoms out.
 * `upTo` is the largest shaft the row covers.
 */
export const KEY_TABLE = Object.freeze([
  { upTo: 8, b: 2, h: 2, t1: 1.2, t2: 1.0 },
  { upTo: 10, b: 3, h: 3, t1: 1.8, t2: 1.4 },
  { upTo: 12, b: 4, h: 4, t1: 2.5, t2: 1.8 },
  { upTo: 17, b: 5, h: 5, t1: 3, t2: 2.3 },
  { upTo: 22, b: 6, h: 6, t1: 3.5, t2: 2.8 },
  { upTo: 30, b: 8, h: 7, t1: 4, t2: 3.3 },
  { upTo: 38, b: 10, h: 8, t1: 5, t2: 3.3 },
  { upTo: 44, b: 12, h: 8, t1: 5, t2: 3.3 },
  { upTo: 50, b: 14, h: 9, t1: 5.5, t2: 3.8 },
  { upTo: 58, b: 16, h: 10, t1: 6, t2: 4.3 },
  { upTo: 65, b: 18, h: 11, t1: 7, t2: 4.4 },
  { upTo: 75, b: 20, h: 12, t1: 7.5, t2: 4.9 },
  { upTo: 85, b: 22, h: 14, t1: 9, t2: 5.4 },
  { upTo: 95, b: 25, h: 14, t1: 9, t2: 5.4 },
  { upTo: 110, b: 28, h: 16, t1: 10, t2: 6.4 },
  { upTo: 130, b: 32, h: 18, t1: 11, t2: 7.4 },
]);

/**
 * The standard key for a given bore. Returns the nearest row rather than
 * nothing at all when the bore runs off the end of the table, because a
 * sensible starting number beats an empty field — the caller can override it.
 */
export function keyForBore(diameter) {
  const d = Number(diameter);
  if (!Number.isFinite(d) || d <= 0) return null;
  const row = KEY_TABLE.find((entry) => d <= entry.upTo) || KEY_TABLE[KEY_TABLE.length - 1];
  return {
    b: row.b, h: row.h, t1: row.t1, t2: row.t2,
    standard: d <= KEY_TABLE[KEY_TABLE.length - 1].upTo && d > 6,
  };
}

/* ------------------------------------------------------------- splines -- */

/**
 * Straight-sided splines to DIN 5463, medium series: `N × d × D × B`, where
 * `d` is the minor (bore) diameter, `D` the major diameter and `B` the width
 * of each spline.
 *
 * Indicative dimensions only — no fits, tolerances or root radii. Enough to
 * draw and to cut a first article from, not enough to specify a gearbox.
 */
export const SPLINE_TABLE = Object.freeze([
  { count: 6, d: 11, D: 14, B: 3 },
  { count: 6, d: 13, D: 16, B: 3.5 },
  { count: 6, d: 16, D: 20, B: 4 },
  { count: 6, d: 18, D: 22, B: 5 },
  { count: 6, d: 21, D: 25, B: 5 },
  { count: 6, d: 23, D: 28, B: 6 },
  { count: 6, d: 26, D: 32, B: 6 },
  { count: 6, d: 28, D: 34, B: 7 },
  { count: 8, d: 32, D: 38, B: 6 },
  { count: 8, d: 36, D: 42, B: 7 },
  { count: 8, d: 42, D: 48, B: 8 },
  { count: 8, d: 46, D: 54, B: 9 },
  { count: 8, d: 52, D: 60, B: 10 },
  { count: 8, d: 56, D: 65, B: 10 },
  { count: 8, d: 62, D: 72, B: 12 },
]);

/** The nearest standard spline to a wanted minor diameter. */
export function splineForBore(diameter) {
  const d = Number(diameter);
  if (!Number.isFinite(d) || d <= 0) return null;
  let best = SPLINE_TABLE[0];
  for (const row of SPLINE_TABLE) {
    if (Math.abs(row.d - d) < Math.abs(best.d - d)) best = row;
  }
  return { ...best, exact: Math.abs(best.d - d) < 1e-9 };
}

/* ------------------------------------------------------------ geometry -- */

/**
 * A bore with `count` slots cut radially outward from it.
 *
 * One keyway, two keyways and a spline are the same construction with a
 * different count, so they cannot drift apart. Slots are centred on the +y axis
 * and spaced evenly from there.
 *
 * @param {object} spec
 * @param {number} spec.radius     bore radius
 * @param {number} spec.slotWidth  chordal width of each slot
 * @param {number} spec.slotDepth  how far it reaches past the bore
 * @param {number} spec.count      how many
 * @param {number} [spec.phaseDeg] rotate the whole pattern
 * @param {number} [spec.steps]    arc samples between slots
 */
export function slottedBore({ radius, slotWidth, slotDepth, count, phaseDeg = 0, steps = 24 }) {
  const r = Number(radius);
  const half = Number(slotWidth) / 2;
  const depth = Number(slotDepth);
  const n = Math.max(0, Math.round(count));

  if (!(r > 0)) return [];
  if (!n || !(half > 0) || !(depth > 0) || half >= r) return circle(r, Math.max(24, steps * 2));

  const phase = (phaseDeg * Math.PI) / 180;
  // Where the slot walls meet the bore circle.
  const wallY = Math.sqrt(r * r - half * half);
  const halfAngle = Math.atan2(half, wallY);
  const pitch = TAU / n;
  if (halfAngle * 2 >= pitch) return circle(r, Math.max(24, steps * 2));   // slots would merge

  const points = [];
  const rotate = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });

  for (let i = 0; i < n; i += 1) {
    // Slot i is centred on +y, turned by i pitches. Walk it anticlockwise:
    // up the trailing wall, across the top, down the leading wall.
    const a = phase + i * pitch;
    const outer = r + depth;
    for (const p of [
      { x: half, y: wallY },
      { x: half, y: outer },
      { x: -half, y: outer },
      { x: -half, y: wallY },
    ]) points.push(rotate(p.x, p.y, a));

    // Then the bore arc across to the next slot.
    const from = a + Math.PI / 2 + halfAngle;
    const to = a + pitch + Math.PI / 2 - halfAngle;
    const arcSteps = Math.max(2, Math.round((steps * (to - from)) / pitch));
    for (let s = 1; s < arcSteps; s += 1) {
      const t = from + ((to - from) * s) / arcSteps;
      points.push({ x: r * Math.cos(t), y: r * Math.sin(t) });
    }
  }
  return points;
}

function circle(radius, steps) {
  const points = [];
  for (let i = 0; i < steps; i += 1) {
    const a = (TAU * i) / steps;
    points.push({ x: radius * Math.cos(a), y: radius * Math.sin(a) });
  }
  return points;
}

/* ------------------------------------------------- the arm of a servo -- */

export const ARMS = { two: 'Two arms', four: 'Four arms', round: 'Round' };
/** How much bigger the hollow for the arm is than the arm, all round. */
export const ARM_PLAY = 0.2;

/** The arm of a servo, seen flat and anticlockwise: a disc, or arms that get narrower from the hub to their round tips. The first of them points up. */
export function armOutline({ shape, long, hub, tip, play = 0 }) {
  const count = { two: 2, four: 4 }[shape];
  if (!count) return circle(long / 2 + play, 64);
  const [h, t, out] = [hub / 2 + play, tip / 2 + play, long / 2 - tip / 2];
  // The straight sides just touch both circles, at this angle from the arm.
  const a = Math.acos(Math.max(-1, Math.min(1, (h - t) / out)));
  const half = TAU / 2 / count;
  const arc = (r, from, to, x = 0, y = 0) => { const n = Math.max(2, Math.ceil((to - from) / 0.2)); return Array.from({ length: n + 1 }, (_, i) => { const at = from + ((to - from) * i) / n; return { x: x + r * Math.cos(at), y: y + r * Math.sin(at) }; }); };
  return Array.from({ length: count }, (_, i) => TAU / 4 + 2 * half * i).flatMap((way) => [
    ...arc(t, way - a, way + a, out * Math.cos(way), out * Math.sin(way)),
    // Four wide arms meet before they get to the hub.
    ...(a < half - 1e-6 ? arc(h, way + a, way + 2 * half - a) : [{ x: (h / Math.cos(a - half)) * Math.cos(way + half), y: (h / Math.cos(a - half)) * Math.sin(way + half) }]),
  ]);
}

/**
 * Resolve a bore specification into the numbers the generator needs.
 *
 * Anything the user has not overridden comes from the standard for that bore
 * size, so a keyway is right by default and can still be wrong on purpose.
 */
export function resolveBore(spec = {}) {
  const type = BORE_TYPES[spec.type] ? spec.type : 'plain';
  const diameter = Math.max(0.5, Number(spec.diameter) || 6);
  const radius = diameter / 2;

  if (type === 'plain') {
    // A gear on a servo has a hollow round its hole as well, for the arm. How deep, and on which side, comes with it.
    return { type, diameter, radius, count: 0, slotWidth: 0, slotDepth: 0, standard: true, ...(spec.pocket ? { pocket: spec.pocket } : {}) };
  }

  if (type === 'hex') {
    const bar = flatsOf(diameter, spec.cut ? 'cut' : 'bar');
    const play = Number(spec.play ?? HEX_PLAY) || 0;
    const flats = bar + play;
    return {
      // `radius` reaches the flats and `slotDepth` the rest of the way to the corners.
      type, diameter, radius: flats / 2, slotDepth: (cornersOf(flats) - flats) / 2, slotWidth: 0, count: 6,
      bar, play, flats, standard: !!spec.cut || HEX_BARS.includes(bar),
    };
  }

  if (type === 'flat') {
    // `slotDepth` is what was filed off the shaft. Past the middle there would be nothing left to hold.
    const deep = Math.min(Number(spec.slotDepth) || diameter / 10, diameter * 0.45);
    const play = Number(spec.play ?? HEX_PLAY) || 0;
    // `flat` is measured the way a caliper does: from the flat to the other side of the shaft.
    return { type, diameter, radius: (diameter + play) / 2, slotDepth: 0, slotWidth: 0, count: 0, play, flat: diameter - deep, standard: true };
  }

  if (type === 'spline') {
    const table = splineForBore(diameter);
    const count = Math.max(3, Math.round(Number(spec.count) || table.count));
    const major = Number(spec.majorDiameter) || table.D;
    const width = Number(spec.slotWidth) || table.B;
    return {
      type, diameter, radius, count,
      slotWidth: width,
      slotDepth: Math.max(0, (major - diameter) / 2),
      majorDiameter: major,
      standard: table.exact && count === table.count && major === table.D && width === table.B,
      reference: table,
    };
  }

  const key = keyForBore(diameter);
  const width = Number(spec.slotWidth) || key.b;
  const depth = Number(spec.slotDepth) || key.t2;
  return {
    type, diameter, radius,
    count: type === 'keyway2' ? 2 : 1,
    slotWidth: width,
    slotDepth: depth,
    standard: key.standard && width === key.b && depth === key.t2,
    reference: key,
  };
}

/** The bore outline for a specification, ready to draw or cut. With a hollow round it that goes along, as `pocket` on the outline. */
export function boreOutline(spec, { steps = 24 } = {}) {
  const bore = resolveBore(spec);
  if (bore.pocket) return Object.assign(circle(bore.radius, Math.max(24, steps * 2)), { pocket: { ...bore.pocket, loop: armOutline({ ...bore.pocket, play: ARM_PLAY }) } });
  const phase = ((Number(spec.phaseDeg) || 0) * Math.PI) / 180;
  if (bore.type === 'hex') return hexagon(bore.flats, phase);
  if (bore.type === 'flat') return flatted(bore.radius, bore.flat + bore.play - bore.radius, { phase, steps: Math.max(24, steps * 2) });
  return slottedBore({
    radius: bore.radius,
    slotWidth: bore.slotWidth,
    slotDepth: bore.slotDepth,
    count: bore.count,
    phaseDeg: Number(spec.phaseDeg) || 0,
    steps,
  });
}

/**
 * What is wrong with a bore, in plain language.
 *
 * The one that actually bites: a keyway cut into a gear with a small root
 * diameter breaks through into the tooth space. The wall left between the slot
 * and the root circle is the number that matters, and it is easy not to notice
 * until the part is on the machine.
 */
export function boreProblems(spec, geometry) {
  const problems = [];
  const bore = resolveBore(spec);
  if (!geometry) return problems;
  const what = { plain: 'hole', spline: 'spline', hex: 'hexagonal hole' }[bore.type] || 'keyway';

  const outer = bore.radius + bore.slotDepth;
  const thin = geometry.core ?? geometry.rf;
  const wall = thin - outer;

  if (bore.radius >= thin) {
    problems.push({
      level: 'error',
      text: `A ${bore.diameter} mm bore is bigger than ${geometry.core ? 'the gear is at its narrow end' : 'the root circle'} (${(thin * 2).toFixed(1)} mm). There would be no gear left.${geometry.worm ? ' Give the worm a bigger pitch diameter.' : ''}`,
    });
  } else if (wall <= 0) {
    problems.push({
      level: 'error',
      text: `The ${what} breaks through into the tooth roots. Reduce the bore, or use a bigger gear.`,
    });
  } else if (wall < geometry.m) {
    problems.push({
      level: 'warn',
      text: `Only ${wall.toFixed(2)} mm of metal between the ${what} and the tooth roots. Under about one module that is where the gear will crack.`,
    });
  }

  if (bore.type !== 'plain' && bore.slotWidth >= bore.radius) {
    problems.push({
      level: 'error',
      text: 'The slot is wider than the bore radius. Nothing sensible can be cut from that.',
    });
  }
  if (bore.type !== 'plain' && !bore.standard) {
    problems.push({
      level: 'info',
      text: bore.type === 'hex'
        ? `Hex bar is not usually sold ${Number(bore.bar.toFixed(2))} mm across the flats. The nearest that is: ${HEX_BARS.reduce((a, b) => (Math.abs(b - bore.bar) < Math.abs(a - bore.bar) ? b : a))} mm.`
        : bore.type === 'spline'
        ? `Not a DIN 5463 size. The nearest standard is ${bore.reference.count}×${bore.reference.d}×${bore.reference.D}, ${bore.reference.B} mm wide.`
        : `Not a DIN 6885 key for this bore. The standard one is ${bore.reference.b} mm wide, ${bore.reference.t2} mm deep.`,
    });
  }
  return problems;
}
