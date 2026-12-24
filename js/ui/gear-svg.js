/**
 * Drawing gears.
 *
 * Two decisions shape this file.
 *
 * 1. **The scene is built once and animated by transform.** A 127-tooth gear is
 *    six thousand points; regenerating that path sixty times a second would be
 *    absurd. Each gear is drawn once into its own group, and a frame only
 *    rewrites `transform` and a couple of text nodes.
 *
 * 2. **Colour means something.** Gears are tinted by which axial plane they sit
 *    in and outlined by what the shaft is doing — driven, held, selected.
 *    Nothing is coloured merely to tell it apart from its neighbour; the label
 *    does that. Every colour is a token, so both themes come out right.
 *
 * Gear geometry arrives in maths coordinates (y up) and is drawn in screen
 * coordinates (y down). The flip happens once, in JS, so that no text ever
 * ends up inside a mirrored transform.
 */

import { svg } from './dom.js';
import { gearOutline, toPath, rimRadius } from '../involute.js';
import { wormSide } from '../worm.js';
import { wormAcross, besideWorm, WORM_STUB } from '../layout.js';
import { curveOf } from '../oval.js';
import { geometryOf, planetarySpec, chainEnds, nodeById, handOf, turnsCorner } from '../train.js';
import { partById, ringMount } from '../stages.js';
import { gearGeometry } from '../gearmath.js';
import { fmtNum, turnsClockwise } from '../format.js';
import { screenRotationDeg } from '../phase.js';
import { boreSpecOf, shaftOf } from '../gearbox.js';
import { boreOutline } from '../bore.js';
import { BELTS } from '../pulley.js';
import { slotOutline } from '../shaft.js';
import { spotsOf } from '../holes.js';
import { racksOn, rackOutline } from '../rack.js';
import { isRed } from '../clash.js';
import { cutsFor } from '../motor.js';


/* ------------------------------------------------------- outline cache -- */

const cache = new Map();

/** Which way something goes at the moment: 1, -1, or 0 while it waits for the next tooth. */
const wayAt = (phases, body) => phases.ways?.[String(body ?? '').split('.')[0]] ?? phases.way ?? 1;

/** The tooth outline for a spec, generated once and kept. */
export function outlineFor(geometry, steps = 10) {
  const key = [geometry.m, geometry.z, geometry.alphaDeg, geometry.x, geometry.internal, geometry.haCoef, geometry.smooth, geometry.belt, geometry.chain, geometry.cone?.delta, geometry.cone?.R, geometry.hfCoef, geometry.toothThickness, geometry.cut?.teeth, geometry.cut?.turn, geometry.shape?.n, geometry.shape?.by, steps].join('|');
  let value = cache.get(key);
  if (!value) {
    const points = gearOutline(geometry, {
      flankSteps: steps, tipSteps: 3, rootSteps: Math.max(3, steps >> 1),
    });
    value = { points, path: toPath(points) };
    cache.set(key, value);
    if (cache.size > 240) cache.delete(cache.keys().next().value);
  }
  return value;
}

/** The line it rolls along: a circle, unless it has another shape. */
const rolling = ({ shape, r }, look) => (shape ? svg('path', { d: toPath(curveOf(shape)), ...look }) : svg('circle', { r, ...look }));

/** Tooth 0 by itself, down to the bottom of the gap, to be painted over the gear. */
function toothPath(geometry, steps) {
  const { points } = outlineFor(geometry, steps);
  const half = Math.PI / geometry.z;
  const deep = Math.abs(geometry.ra - geometry.rf) * 0.12;
  const mine = points.map((p) => Math.abs(Math.atan2(p.y, p.x)) < half && Math.abs(Math.hypot(p.x, p.y) - geometry.rf) > deep);
  // The outline may start in the middle of this tooth, so begin where it does.
  const start = mine.findIndex((on, i) => on && !mine.at(i - 1));
  const at = (i) => (start + i) % points.length;
  let n = 0;
  while (n < points.length && mine[at(n)]) n += 1;
  return toPath(Array.from({ length: n }, (_, i) => points[at(i)]));
}

/** Hub size: big enough to look like a part, never bigger than the root. */
export const boreRadius = (geometry) =>
  Math.max(0.8, Math.min(geometry.d * 0.11, Math.max(1, (geometry.core ?? geometry.rf) - 2.2 * geometry.m)));

/* ------------------------------------------------------------ one gear -- */

/**
 * One gear as a `<g>`, drawn in millimetres about its own centre. The caller
 * supplies the transform that places, scales and rotates it, so animating is a
 * single attribute write.
 */
export function gearGroup(geometry, {
  fill = 'var(--plane-0)',
  stroke = 'var(--border-strong)',
  strokeWidth = 1,
  alike = 0,
  steps = 10,
  showPitch = true,
  showBore = true,
  showMark = true,
  halo = false,
  boreProfile = null,
  shaftD = 0,
  features = [],
  from = 1,                       // seen from the high end of the shaft, or -1 for the other
} = {}) {
  const group = svg('g', { class: 'gear' });
  const { path } = outlineFor(geometry, steps);

  // The same gear as the one that is picked: a dashed line round it, `alike` away from its teeth.
  if (alike) {
    group.appendChild(svg('circle', {
      r: (geometry.internal ? rimRadius(geometry) : geometry.reach ?? geometry.ra) + alike, fill: 'none', stroke: 'var(--accent-strong)',
      'stroke-width': alike / 2, 'stroke-dasharray': `${alike * 2} ${alike * 1.4}`, class: 'alike',
    }));
  }

  // The flanges stand out behind the teeth, faintly, so the teeth can be seen.
  if (geometry.reach > geometry.ra) {
    if (halo) group.appendChild(svg('circle', { r: geometry.reach, fill: 'var(--panel)' }));
    group.appendChild(svg('circle', { r: geometry.reach, fill, 'fill-opacity': 0.45, stroke, 'stroke-width': strokeWidth * 0.8 }));
  }

  // A gear on a higher axial plane sits *in front* of the one below it, and a
  // tint alone does not say so — least of all in dark mode, where the panel
  // shades are close together. Painting the same outline in the panel colour
  // first cuts a clean gap around it, so the stack reads as a stack.
  if (halo && !geometry.internal) {
    group.appendChild(svg('path', {
      d: path, fill: 'var(--panel)', stroke: 'var(--panel)',
      'stroke-width': strokeWidth * 4, 'stroke-linejoin': 'round',
    }));
  }

  if (geometry.internal) {
    // A ring gear is an annulus: the rim, minus the toothed bore. Even-odd fill
    // turns the two subpaths into a hole rather than a blob.
    const rim = rimRadius(geometry);
    group.appendChild(svg('path', {
      d: `M ${-rim} 0 A ${rim} ${rim} 0 1 0 ${rim} 0 A ${rim} ${rim} 0 1 0 ${-rim} 0 Z ${path}`,
      fill, stroke, 'stroke-width': strokeWidth, 'fill-rule': 'evenodd', 'stroke-linejoin': 'round',
    }));
    // Screw holes in the rim, to fix it to the wall or to a motor.
    for (const f of features) for (const { x, y } of spotsOf(f)) group.appendChild(svg('circle', { cx: x.toFixed(4), cy: (-y).toFixed(4), r: f.d / 2, fill: 'var(--panel)', stroke, 'stroke-width': strokeWidth * 0.8 }));
  } else {
    group.appendChild(svg('path', {
      d: path, fill, stroke, 'stroke-width': strokeWidth, 'stroke-linejoin': 'round',
    }));
    // Of a bevel gear you see its narrow end, with the teeth running out from there, or its back.
    const { cone } = geometry;
    if (cone && geometry.tip * from > 0) {
      group.append(
        svg('path', { d: path, transform: `scale(${cone.k.toFixed(5)})`, fill: 'var(--panel)', 'fill-opacity': 0.55, stroke, 'stroke-width': (strokeWidth * 0.8) / cone.k, 'stroke-linejoin': 'round' }),
        svg('path', {
          d: Array.from({ length: geometry.z }, (_, i) => { const [x, y] = [Math.cos((i * 2 * Math.PI) / geometry.z) * cone.tip, -Math.sin((i * 2 * Math.PI) / geometry.z) * cone.tip]; return `M${(x * cone.k).toFixed(3)} ${(y * cone.k).toFixed(3)}L${x.toFixed(3)} ${y.toFixed(3)}`; }).join(''),
          fill: 'none', stroke, 'stroke-width': strokeWidth * 0.6, opacity: 0.7,
        }),
      );
    } else if (cone) group.appendChild(svg('circle', { r: cone.heel, fill, stroke, 'stroke-width': strokeWidth * 0.8 }));
    if (showBore) {
      // A keyway or a spline is a shape rather than a hole, so it is drawn as
      // a path when one is supplied. It sits inside the gear group so it turns
      // with the teeth — which is the point of a keyway.
      // The hollow for the arm of a servo is dashed when it is on the far side.
      const { pocket } = boreProfile ?? {};
      if (pocket) group.appendChild(svg('path', {
        d: toPath(pocket.loop), stroke, 'stroke-width': strokeWidth * 0.8, 'stroke-linejoin': 'round',
        ...(pocket.side === 'top' ? { fill: 'var(--border-strong)' } : { fill: 'none', 'stroke-dasharray': `${(strokeWidth * 3).toFixed(3)} ${(strokeWidth * 2).toFixed(3)}` }),
      }));
      group.appendChild(boreProfile?.length
        ? svg('path', {
          d: toPath(boreProfile), fill: 'var(--panel)', stroke,
          'stroke-width': strokeWidth * 0.8, 'stroke-linejoin': 'round',
        })
        : svg('circle', {
          r: boreRadius(geometry), fill: 'var(--panel)', stroke, 'stroke-width': strokeWidth * 0.8,
        }));
    }
    // It turns freely: the ring between the gear and its shaft is the bush.
    if (shaftD) {
      group.lastChild.setAttribute('fill', 'var(--solid-bush)');
      group.appendChild(svg('circle', { r: shaftD / 2, fill: 'var(--panel)', stroke, 'stroke-width': strokeWidth * 0.8 }));
    }
    // A pin on the far side is dashed, as anything hidden is on a drawing.
    for (const f of features) for (const { x, y } of spotsOf(f)) {
      const look = f.kind === 'hole' ? { fill: 'var(--panel)' } : (f.side === 'bottom') === (from > 0) ? { fill: 'var(--border-strong)' }
        : { fill: 'none', 'stroke-dasharray': `${(strokeWidth * 3).toFixed(3)} ${(strokeWidth * 2).toFixed(3)}` };
      group.appendChild(svg('circle', { cx: x.toFixed(4), cy: (-y).toFixed(4), r: f.d / 2, stroke, 'stroke-width': strokeWidth * 0.8, ...look }));
      // The end of the loose pin that goes through it.
      if (f.dowel) group.appendChild(svg('circle', { cx: x.toFixed(4), cy: (-y).toFixed(4), r: f.dowel / 2, fill: 'var(--accent)' }));
    }
  }

  if (showPitch) {
    group.appendChild(rolling(geometry, {
      fill: 'none', stroke: 'var(--accent)', 'stroke-width': strokeWidth * 0.9,
      'stroke-dasharray': `${(geometry.m * 1.6).toFixed(2)} ${(geometry.m * 1.1).toFixed(2)}`,
    }));
  }

  // One tooth marked. Without it a spinning 60-tooth gear looks entirely still.
  if (showMark) {
    const from = Math.min(geometry.rf, geometry.ra);
    // Of a shape that is not round this is the narrowest place.
    const to = geometry.shape ? geometry.shape.least : Math.max(geometry.rf, geometry.ra);
    group.appendChild(svg('path', {
      d: `M ${from.toFixed(3)} 0 L ${to.toFixed(3)} 0`,
      stroke: 'var(--accent-strong)', 'stroke-width': strokeWidth * 1.8, 'stroke-linecap': 'round',
    }));
  }
  return group;
}

/**
 * A worm lying across, the way its wheel sees it: its shaft from top to bottom, and the thread going over the side that
 * faces you. In millimetres about its own middle. `turn` draws it as it is when it has turned that far, in radians.
 */
export function wormGroup(geometry, { hand = 1, fill = 'var(--plane-0)', stroke = 'var(--border-strong)', strokeWidth = 1, shaft = 0 } = {}) {
  const { length, m } = geometry.worm;
  const line = { stroke, 'stroke-width': strokeWidth, 'stroke-linejoin': 'round' };
  const [body, crests] = [svg('path', { ...line, fill }), svg('path', { ...line, fill: 'none', 'stroke-width': strokeWidth * 0.8 })];
  const long = length / 2 + WORM_STUB * m;
  const node = svg('g', { class: 'gear' }, [
    shaft ? svg('rect', { x: -shaft / 2, y: -long, width: shaft, height: 2 * long, rx: Math.min(1, shaft / 6), fill: 'var(--panel-2)', stroke: 'var(--text-faint)', 'stroke-width': strokeWidth }) : null,
    body, crests,
    ...[-1, 1].map((side) => svg('path', { d: `M${side * geometry.r} ${-length / 2}V${length / 2}`, fill: 'none', stroke: 'var(--accent)', 'stroke-width': strokeWidth * 0.9, 'stroke-dasharray': `${m * 1.6} ${m * 1.1}` })),
  ].filter(Boolean));
  const turn = (angle) => {
    const side = wormSide(geometry, length, hand, angle);
    const path = (points) => points.map(({ u, z }, i) => `${i ? 'L' : 'M'}${u.toFixed(3)} ${(z - length / 2).toFixed(3)}`).join('');
    body.setAttribute('d', `${path(side.edge)}Z`);
    crests.setAttribute('d', side.crests.map(path).join(''));
  };
  turn(0);
  return { node, turn };
}

/* ------------------------------------------------------------ overlays -- */

/**
 * A curved arrow showing which way a shaft turns.
 *
 * An arrowhead is barb → apex → barb, with the apex exactly on the tip of the
 * arc and the barbs trailing back along it. Drawn any other way it reads as
 * pointing backwards. See references/pitfalls.md #6.
 *
 * Drawn **anticlockwise** by default, because a positive speed turns
 * anticlockwise on screen — see `turnsClockwise` in js/format.js, which is the
 * one place that convention is decided. Mirroring the group reverses it, which
 * is how `apply` switches direction without rebuilding anything.
 */
export function directionArrow(radius, { colour = 'var(--text-dim)', width = 1.3, clockwise = false } = {}) {
  const group = svg('g', { class: 'direction' });
  const r = Math.max(4, radius);

  // Screen coordinates: y points down, so *increasing* angle sweeps clockwise.
  // The head goes at whichever end the travel actually finishes at, and the
  // barbs are built from that travel direction rather than assumed — drawing
  // the arc one way and the head the other is what makes an arrow read
  // backwards. See references/pitfalls.md #6.
  const from = clockwise ? -2.2 : -0.5;
  const to = clockwise ? -0.5 : -2.2;
  const point = (a) => [r * Math.cos(a), r * Math.sin(a)];
  const [x0, y0] = point(from);
  const [x1, y1] = point(to);

  group.appendChild(svg('path', {
    d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${clockwise ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round',
  }));

  // Tangent at the tip, pointing the way of travel; barbs trail back from it.
  const sense = clockwise ? 1 : -1;
  const ux = sense * -Math.sin(to);
  const uy = sense * Math.cos(to);
  const size = Math.max(2.4, r * 0.3);
  const barb = (turn) => [
    x1 - size * (ux * Math.cos(turn) - uy * Math.sin(turn)),
    y1 - size * (ux * Math.sin(turn) + uy * Math.cos(turn)),
  ];
  const [bx1, by1] = barb(0.42);
  const [bx2, by2] = barb(-0.42);
  group.appendChild(svg('path', {
    d: `M ${bx1.toFixed(2)} ${by1.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)} L ${bx2.toFixed(2)} ${by2.toFixed(2)}`,
    fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
  }));
  return group;
}

/** The same for something that you see from the side: the near side goes to the left when it turns anticlockwise. */
function straightArrow(half) {
  return svg('path', { class: 'direction', d: `M${half} 0H${-half}M${-half + 5} -4L${-half} 0L${-half + 5} 4`, fill: 'none', stroke: 'var(--text-dim)', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
}

/**
 * A belt or chain from js/loop.js, drawn the way it runs when its first wheel
 * turns anticlockwise. The page has y pointing down, so the arcs change hands.
 */
export function loopPath({ runs, arcs }, px, py, scale) {
  const at = (p) => `${px(p.x).toFixed(2)} ${py(p.y).toFixed(2)}`;
  return `M ${at(runs[0].from)}${runs.map((run, i) => {
    const next = arcs[(i + 1) % arcs.length];
    const r = (next.r * scale).toFixed(2);
    return ` L ${at(run.to)} A ${r} ${r} 0 ${next.sweep > Math.PI ? 1 : 0} ${next.s > 0 ? 0 : 1} ${at(runs[(i + 1) % runs.length].from)}`;
  }).join('')}`;
}

/** A scale bar, so a drawing that has been fitted still states its real size. */
export function scaleBar(pxPerMm, { x = 0, y = 0, grid = 0 } = {}) {
  const targets = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const wanted = 90 / pxPerMm;
  const mm = targets.reduce((best, t) => (Math.abs(t - wanted) < Math.abs(best - wanted) ? t : best), targets[0]);
  const width = mm * pxPerMm;

  const group = svg('g', { class: 'scale-bar', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
  group.appendChild(svg('path', {
    d: `M 0 0 L 0 6 M 0 3 L ${width.toFixed(2)} 3 M ${width.toFixed(2)} 0 L ${width.toFixed(2)} 6`,
    stroke: 'var(--text-faint)', 'stroke-width': 1, fill: 'none',
  }));
  group.appendChild(svg('text', {
    x: 0, y: 17, 'font-size': 10,
    fill: 'var(--text-faint)', 'font-family': 'var(--font)',
  }, `${mm} mm${grid ? ` · squares are ${grid} mm` : ''}`));
  return group;
}

/** Squares of a round number of millimetres, big enough on screen to count. */
export const gridStep = (pxPerMm) =>
  [1, 2, 5, 10, 20, 50, 100, 200, 500].find((mm) => mm * pxPerMm >= 18) || 1000;

let grids = 0;

/** Graph paper behind a drawing, lined up on (x, y) and running well past its edges. */
export function gridLayer(pxPerMm, x, y) {
  const cell = gridStep(pxPerMm) * pxPerMm;
  const id = `grid-${grids += 1}`;
  return svg('g', { class: 'grid', 'aria-hidden': 'true' }, [
    svg('defs', {}, [svg('pattern', {
      id, width: cell, height: cell, patternUnits: 'userSpaceOnUse', x, y,
    }, [svg('path', {
      d: `M ${cell} 0 L 0 0 L 0 ${cell}`, fill: 'none', stroke: 'var(--border)', 'stroke-width': 1, opacity: '0.6',
    })])]),
    svg('rect', { x: -6000, y: -6000, width: 14000, height: 14000, fill: `url(#${id})` }),
  ]);
}

/* -------------------------------------------------------- the palette --- */

/** Fill tint by axial plane; outline colour by what the shaft is doing. */
export const planeFill = (plane) => `var(--plane-${((plane % 3) + 3) % 3})`;

/** What runs into something is tinted red, whatever line is round it: a gear that is picked keeps its own. */
export const RED = 'var(--danger-soft)';

export function strokeFor({ selected, driven, grounded, clash }) {
  if (selected) return { stroke: 'var(--accent-strong)', width: 2 };
  if (clash) return { stroke: 'var(--danger)', width: 2 };
  if (grounded) return { stroke: 'var(--warn)', width: 1.6 };
  if (driven) return { stroke: 'var(--ok)', width: 1.6 };
  return { stroke: 'var(--border-strong)', width: 1 };
}

/* ------------------------------------------------------- a single gear -- */

/** One rack on its own, teeth up, with its pitch line. */
export function renderRack(place, { width = 660, most = 150 } = {}) {
  const margin = 24;
  const scale = Math.min(7, (width - margin * 2) / place.length, (most - margin * 2) / place.height);
  const [w, h] = [place.length * scale + margin * 2, place.height * scale + margin * 2 + 16];
  const root = svg('svg', { viewBox: `${((w - width) / 2).toFixed(1)} 0 ${width.toFixed(1)} ${h.toFixed(1)}`, class: 'gear-svg', role: 'img', 'aria-label': `Rack with ${place.teeth} teeth` });
  root.append(svg('g', { transform: `translate(${(w / 2).toFixed(2)} ${(margin + place.ha * scale).toFixed(2)}) scale(${scale.toFixed(5)})` }, [
    svg('path', { d: rackPath(place), 'fill-rule': 'evenodd', fill: 'var(--plane-0)', stroke: 'var(--border-strong)', 'stroke-width': 1 / scale, 'stroke-linejoin': 'round' }),
    svg('path', { d: `M${-place.length / 2} 0H${place.length / 2}`, fill: 'none', stroke: 'var(--accent-strong)', 'stroke-width': 1 / scale, 'stroke-dasharray': `${4 / scale} ${3 / scale}` }),
  ]), scaleBar(scale, { x: (w - width) / 2 + 10, y: h - 18, grid: 0 }));
  return root;
}

/**
 * One gear on its own, with its reference circles — the drawing for the
 * single-gear tool.
 *
 * The caption is a full-width line centred under the drawing, never text hung
 * off the side of the gear: a label of unpredictable length run leftwards ends
 * up outside the canvas and vanishes from the export, even though it still
 * paints on screen. See references/pitfalls.md #4.
 */
export function renderSingleGear(geometry, {
  width = 520, wide: atLeast = 0, showCircles = true, caption = '', boreProfile = null, features = [], showGrid = false, small = false, hand = 1, shaft = 0,
} = {}) {
  const { worm } = geometry;
  // Of a worm the end says nothing. It is drawn from the side, lying down.
  const reach = worm ? Math.max(geometry.ra, worm.length / 2 + WORM_STUB * worm.m) : geometry.internal ? rimRadius(geometry) : Math.max(geometry.ra, geometry.reach ?? 0);
  const margin = small ? 8 : 24;
  const captionRoom = caption ? 24 : 0;
  const scale = Math.max(0.3, Math.min(7, (width - margin * 2) / (reach * 2)));
  const size = reach * 2 * scale + margin * 2;
  // A small gear is narrower than the sentence under it.
  const wide = Math.max(size, atLeast, caption.length * 6.4 + 16);

  const root = svg('svg', {
    viewBox: `${((size - wide) / 2).toFixed(1)} 0 ${wide.toFixed(1)} ${(size + captionRoom).toFixed(1)}`,
    class: 'gear-svg', role: 'img',
    'aria-label': worm ? `Worm with ${geometry.z} thread${geometry.z > 1 ? 's' : ''}, module ${geometry.m}` : `${geometry.z} tooth gear, module ${geometry.m}`,
  });

  const centre = size / 2;
  if (showGrid) root.appendChild(gridLayer(scale, centre, centre));
  const scene = svg('g', { transform: `translate(${centre.toFixed(2)} ${centre.toFixed(2)}) scale(${scale.toFixed(5)})` });
  scene.appendChild(worm ? svg('g', { transform: 'rotate(-90)' }, [wormGroup(geometry, { hand, strokeWidth: 1 / scale, shaft }).node]) : gearGroup(geometry, {
    strokeWidth: 1 / scale, steps: 18, showPitch: false, boreProfile, features,
  }));

  if (showCircles && !worm) {
    const ring = (r, colour, dashed) => rolling({ ...geometry, r }, {
      fill: 'none', stroke: colour, 'stroke-width': 1 / scale,
      'stroke-dasharray': dashed ? `${(4 / scale).toFixed(3)} ${(3 / scale).toFixed(3)}` : null,
    });
    scene.appendChild(ring(geometry.r, 'var(--accent-strong)', true));
    if (!geometry.shape) scene.appendChild(ring(geometry.rb, 'var(--warn)', true));
  }
  root.appendChild(scene);

  if (caption) {
    root.appendChild(svg('text', {
      x: size / 2, y: size + 15, 'text-anchor': 'middle', 'font-size': 12,
      fill: 'var(--text-dim)', 'font-family': 'var(--font)',
    }, caption));
  }
  if (!small) root.appendChild(scaleBar(scale, { x: (size - wide) / 2 + 10, y: size - 26, grid: showGrid ? gridStep(scale) : 0 }));
  return root;
}

/* ----------------------------------------------------------- the train -- */

/** How far a concentric member's label sits outside the ring, in pixels. */
export const CONCENTRIC_LABEL_GAP = 16;

const STAGE_WIDTH = 860;
const STAGE_MIN_WIDTH = 380;

/**
 * The whole train, built once.
 *
 * Returns the SVG plus `apply(phases, result)`, which rewrites only what
 * changes with time: each gear's transform, each arrow's direction, each speed
 * label. Nothing is regenerated per frame.
 */
export function buildTrainScene(model, layout, result, {
  zoom = 1, selectedId = null, rackId = null, front = null, showPitch = true, showLabels = true, steps = 10,
  showGrid = false, box = null, showBox = false, boxPicked = false, red = null, small = false, canvas = false, hold = null, hands = false,
  width: roomWidth = STAGE_WIDTH, height: roomHeight = STAGE_WIDTH * 0.6,
} = {}) {
  // With the enclosure drawn, that is the outside edge rather than the gears.
  // A worm that lies across may stick out of that.
  const { reach } = box ?? {};
  const [first, last] = box && showBox ? [
    { x: Math.min(reach.x0, layout.bounds.minX), y: Math.min(reach.y0, layout.bounds.minY) }, { x: Math.max(reach.x1, layout.bounds.maxX), y: Math.max(reach.y1, layout.bounds.maxY) },
  ] : [];
  const bounds = first ? { minX: first.x, maxX: last.x, minY: first.y, maxY: last.y, width: last.x - first.x, height: last.y - first.y } : layout.bounds;
  const contentWidth = Math.max(bounds.width, 1);
  const contentHeight = Math.max(bounds.height, 1);

  // Fit to the stage, then clamp. A lone 10 mm pinion should not be blown up to
  // fill an 860 px panel, and a 900 mm train should not shrink to nothing.
  //
  // Full screen, the canvas *is* the screen, so the text comes out at its real
  // size on a phone instead of being shrunk along with an 860 px drawing.
  const MARGIN = small ? 8 : hands ? 44 : 34;       // room for the handle beside the outermost gear
  const room = { width: roomWidth, height: roomHeight };
  const fit = Math.min(
    (room.width - MARGIN * 2) / contentWidth,
    (room.height - MARGIN * 2) / contentHeight,
  );
  // While a gear is being moved the picture holds still round the one it swings
  // about. Refitting on every step would slide the whole train under your hand.
  const scale = hold?.scale ?? Math.max(0.25, Math.min(9, fit)) * zoom;

  // A planetary set hangs two labels outside its rim, so it needs the room.
  const labelPad = showLabels && model.nodes.some((n) => n.kind === 'planetary')
    ? CONCENTRIC_LABEL_GAP + 20
    : 0;

  const width = hold?.width ?? Math.max(canvas || small ? 0 : STAGE_MIN_WIDTH, contentWidth * scale + MARGIN * 2);
  const height = hold?.height ?? contentHeight * scale + MARGIN * 2 + (small ? 0 : 16) + labelPad * 2;

  const root = svg('svg', {
    viewBox: `0 0 ${width.toFixed(1)} ${height.toFixed(1)}`,
    class: 'train-svg', role: 'img', 'aria-label': 'Gear train',
  });

  const still = hold && layout.positions[hold.id];
  const offsetX = still ? hold.x - (still.x - bounds.minX) * scale : MARGIN + (width - MARGIN * 2 - contentWidth * scale) / 2;
  const offsetY = still ? hold.y - (bounds.maxY - still.y) * scale : MARGIN + labelPad;
  const px = (x) => offsetX + (x - bounds.minX) * scale;
  const py = (y) => offsetY + (bounds.maxY - y) * scale;

  // The worms that lie across, by the direction of their wheel.
  const across = new Map(model.nodes.filter((n) => n.kind === 'gear' && layout.positions[n.id]).map((n) => [n.id, wormAcross(model, layout.positions, n)]));
  const lies = (id) => across.get(id) ?? null;
  const belts = svg('g', { class: 'belts' });
  const stack = svg('g', { class: 'planes' });
  // A sprocket's teeth go between the plates, so a chain is drawn over its wheels.
  const chains = svg('g', { class: 'chains', 'pointer-events': 'none' });
  const running = [];
  const overlay = svg('g', { class: 'overlay' });
  if (showGrid) root.appendChild(gridLayer(scale, px(0), py(0)));
  if (box && showBox) root.appendChild(enclosurePath(box.pierced, px, py, boxPicked, box.drills, isRed(red, 'box')));
  // Where it opens, and the flange in front of it.
  if (box?.split && showBox) {
    const { from, to, pads } = box.split;
    const line = { fill: 'none', stroke: 'var(--text-dim)', 'stroke-width': 1 };
    root.appendChild(svg('g', { class: 'split', 'pointer-events': 'none' }, [
      ...pads.filter((p) => p.side === 'top').map((p) => svg('path', { ...line, d: `${p.rect.map(({ x, y }, i) => `${i ? 'L' : 'M'}${px(x).toFixed(2)} ${py(y).toFixed(2)}`).join('')}Z` })),
      svg('path', { ...line, 'stroke-width': 1.5, d: `M${px(from.x).toFixed(2)} ${py(from.y).toFixed(2)}L${px(to.x).toFixed(2)} ${py(to.y).toFixed(2)}` }),
    ]));
  }
  root.append(belts, stack, chains, overlay);
  // What is behind the wall is dashed: a motor, its big hole and its screws.
  for (const { x, y, motor, id } of showBox ? box?.shafts.filter((s) => s.motor && lies(s.id) === null) ?? [] : []) {
    const at = (p) => ({ x: px(x + p.x), y: py(y + p.y) });
    const hit = isRed(red, `motor ${id}`);
    const line = { fill: 'none', stroke: hit ? 'var(--danger)' : 'var(--text-dim)', 'stroke-width': hit ? 2 : 1, 'stroke-dasharray': '5 3' };
    overlay.appendChild(svg('g', { class: 'motor', 'data-shaft': id, 'pointer-events': 'none' }, [
      ...[motor.face, ...cutsFor(motor).loops].map((loop) => svg('path', { ...line, d: `${loop.map((p, i) => `${i ? 'L' : 'M'}${at(p).x.toFixed(2)} ${at(p).y.toFixed(2)}`).join('')}Z` })),
      ...cutsFor(motor).rounds.map((h) => svg('circle', { ...line, 'stroke-dasharray': '3 2', cx: at(h).x.toFixed(2), cy: at(h).y.toFixed(2), r: (h.r * scale).toFixed(2) })),
    ]));
  }

  const drives = model.drives || {};
  const grounds = new Set(model.grounds || []);
  const chosen = nodeById(model, selectedId);
  const parts = [];
  const sliding = [];

  // Lower planes first, so a compound stack reads as a stack. A set of sprockets
  // goes biggest first instead, or one big cog hides the ones you shift between.
  const ordered = [...model.nodes].sort((a, b) => (a.chain && b.chain ? b.z - a.z
    : (layout.planes[a.id] ?? 0) - (layout.planes[b.id] ?? 0)));

  // Stages stand right behind each other, so only one can be looked at: the one that is picked, or the first.
  const sets = model.nodes.filter((n) => n.kind === 'planetary');
  const inFront = (set) => {
    const row = sets.filter((n) => Math.hypot(layout.positions[n.id].x - layout.positions[set.id].x, layout.positions[n.id].y - layout.positions[set.id].y) < 1e-6);
    return (row.find((n) => n.id === (front ?? selectedId)) ?? row[0]) === set;
  };

  for (const node of ordered) {
    const position = layout.positions[node.id];
    if (!position) continue;

    if (node.kind === 'planetary') {
      if (inFront(node)) parts.push(...planetaryParts(model, node, layout, {
        px, py, scale, plane: layout.planes[node.id] ?? 0, selectedId, showPitch, steps, drives, grounds, box, red,
      }, stack));
      continue;
    }

    const geometry = geometryOf(model, node);
    const clash = isRed(red, node.id);
    const look = strokeFor({
      clash, selected: node.id === selectedId,
      driven: drives[node.id] !== undefined,
      grounded: grounds.has(node.id),
    });
    const holder = svg('g', { class: 'gear-holder', 'data-node': node.id, 'data-body': node.id });
    const lying = lies(node.id) === null ? null : wormGroup(geometry, {
      hand: handOf(model, node), fill: clash ? RED : planeFill(layout.planes[node.id] ?? 0), stroke: look.stroke, strokeWidth: look.width / scale,
      shaft: (box && shaftOf(box.shafts, node.id)?.d) || boreRadius(geometry) * 2,
    });
    holder.appendChild(lying?.node ?? gearGroup(geometry, {
      fill: clash ? RED : planeFill(layout.planes[node.id] ?? 0),
      stroke: look.stroke,
      strokeWidth: look.width / scale,
      alike: node.same && node.id !== selectedId && node.same === chosen?.same ? 3 / scale : 0,
      halo: (layout.planes[node.id] ?? 0) > 0,
      steps, showPitch,
      boreProfile: box && !geometry.internal
        ? boreOutline(boreSpecOf(node, shaftOf(box.shafts, node.id)), { steps: 24 }) : null,
      features: box?.gears.find((g) => g.id === node.id)?.features,
      shaftD: box && shaftOf(box.shafts, node.id)?.loose.includes(node.id) ? shaftOf(box.shafts, node.id).thick : 0,
    }));
    stack.appendChild(holder);
    const shaft = box && shaftOf(box.shafts, node.id);
    if (shaft?.slot) {
      // The slot in the wall, and the shaft that is clamped in it. Neither turns.
      const { dx, dy, travel, width: wide } = shaft.slot;
      const outline = slotOutline({ z0: -(travel + wide) / 2, z1: (travel + wide) / 2, width: wide })
        .map(({ x, y }, i) => `${i ? 'L' : 'M'}${px(position.x + x * dx - y * dy).toFixed(2)} ${py(position.y + x * dy + y * dx).toFixed(2)}`);
      stack.append(
        svg('path', { d: `${outline.join('')}Z`, fill: 'none', stroke: 'var(--text-dim)', 'stroke-width': 1.2, 'stroke-dasharray': '4 2', 'pointer-events': 'none' }),
        svg('circle', { cx: px(position.x), cy: py(position.y), r: (shaft.bearing.d / 2) * scale, fill: 'var(--border-strong)', stroke: 'var(--text-dim)', 'stroke-width': 1, 'pointer-events': 'none' }),
      );
    }

    for (const rack of racksOn(model, node.id)) {
      const drawn = rackGroup(layout.racks[rack.id], { px, py, scale, selected: rack.id === rackId, clash: isRed(red, rack.id), fill: planeFill(layout.planes[node.id] ?? 0), small, label: showLabels ? rack.name : '', rpm: result?.speeds?.[node.id] });
      stack.appendChild(drawn.node);
      overlay.appendChild(drawn.mark);
      sliding.push(drawn);
    }

    parts.push({
      nodeId: node.id,
      bodyId: node.id,
      angleKey: node.id,
      holder,
      cx: px(position.x),
      cy: py(position.y),
      radius: (geometry.internal ? geometry.r : geometry.reach ?? geometry.ra) * scale,
      label: node.name || node.id,
      geometry, lying,
    });

    if ((node.link === 'belt' || node.link === 'chain') && node.parent) {
      const [front, rear] = chainEnds(model, node);
      const loop = layout.loops[node.id];
      if (loop) {
        const d = loopPath(loop, px, py, scale);
        if (node.link === 'chain') {
          const { pitch, roller } = geometryOf(model, rear);
          // Plates and rollers: a line of links with a dot at every pin.
          const links = [
            svg('path', { d, stroke: isRed(red, `band ${node.id}`) ? 'var(--danger)' : 'var(--text-dim)', 'stroke-width': Math.max(2, roller * 0.9 * scale), 'stroke-dasharray': `${(pitch * 0.86 * scale).toFixed(2)} ${(pitch * 0.14 * scale).toFixed(2)}`, fill: 'none', opacity: '0.45' }),
            svg('path', { d, stroke: 'var(--text)', 'stroke-width': Math.max(1.2, roller * 0.45 * scale), 'stroke-dasharray': `0 ${(pitch * scale).toFixed(2)}`, 'stroke-linecap': 'round', fill: 'none', opacity: '0.7' }),
          ];
          chains.append(...links);
          running.push({ links, key: front.id, r: geometryOf(model, front).r * scale, pitch: pitch * scale });
        } else {
          belts.appendChild(svg('path', {
            d, stroke: isRed(red, `band ${node.id}`) ? 'var(--danger)' : 'var(--text-faint)', 'stroke-width': Math.max(3, (BELTS[node.belt]?.back ?? 0) * scale), fill: 'none', 'stroke-linecap': 'round', opacity: '0.75',
          }));
        }
      }
    }
  }

  /*
   * Anything coaxial shares a centre, and so would share a label position.
   * Two gears on one shaft are the common case; a planetary set is the extreme
   * one, and it places its own labels outside the rim because stacking three
   * in the middle of a ring gear would be unreadable.
   *
   * Whatever has not already been placed deliberately gets stacked, smallest
   * gear nearest the middle, so the label belongs to the gear you can see.
   */
  if (showLabels) {
    const coaxial = new Map();
    for (const part of parts) {
      if (part.labelOffset || !part.label) continue;
      const key = `${Math.round(part.cx)}:${Math.round(part.cy)}`;
      if (!coaxial.has(key)) coaxial.set(key, []);
      coaxial.get(key).push(part);
    }
    for (const group of coaxial.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => a.radius - b.radius);
      // A label is two lines — the name at −3 and the speed at +10 — so a pair
      // stands about 28px tall. The step has to clear that, not merely differ.
      const step = 34;
      const first = -((group.length - 1) * step) / 2;
      group.forEach((part, index) => { part.labelOffset = { x: 0, y: first + index * step }; });
    }
  }

  // A shaft is hardly seen from here, so one that is in the way gets a red ring.
  for (const s of box?.shafts.filter((it) => isRed(red, `shaft ${it.id}`) && lies(it.id) === null) ?? []) {
    overlay.appendChild(svg('circle', {
      class: 'clash', cx: px(s.x).toFixed(2), cy: py(s.y).toFixed(2), r: Math.max(5, ((s.design.body || s.d) / 2) * scale).toFixed(2),
      fill: RED, stroke: 'var(--danger)', 'stroke-width': 2, 'pointer-events': 'none',
    }));
  }

  // Where a corner is folded. The drawing is laid flat, so both gears of it are seen from where their shafts cross.
  // With a worm that lies across there is nothing to fold: the two are drawn as they are.
  for (const node of model.nodes.filter((n) => turnsCorner(n) && layout.positions[n.id] && !besideWorm(model, layout.positions, n))) {
    const [a, b] = [layout.positions[node.parent], layout.positions[node.id]];
    const [r1, r2] = [node.parent, node.id].map((id) => geometryOf(model, nodeById(model, id)).r);
    const [ux, uy] = [(b.x - a.x) / (r1 + r2), (b.y - a.y) / (r1 + r2)];
    const [x, y, long] = [px(a.x + ux * r1), py(a.y + uy * r1), Math.max(r1, r2) * 1.25 * scale];
    overlay.appendChild(svg('path', {
      class: 'fold', d: `M${(x - uy * long).toFixed(1)} ${(y - ux * long).toFixed(1)}L${(x + uy * long).toFixed(1)} ${(y + ux * long).toFixed(1)}`,
      stroke: 'var(--accent)', 'stroke-width': 1.6, 'stroke-dasharray': '9 4 2 4', fill: 'none', 'pointer-events': 'none',
    }));
    if (showLabels && !small) overlay.appendChild(svg('text', {
      // Beside a line that stands up, or above one that lies down.
      x: (x + (Math.abs(ux) > 0.5 ? 6 : long - 4)).toFixed(1), y: (y - (Math.abs(ux) > 0.5 ? long - 8 : 6)).toFixed(1), 'text-anchor': Math.abs(ux) > 0.5 ? 'start' : 'end', 'font-size': 10.5, fill: 'var(--accent-strong)',
      'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3.5, 'pointer-events': 'none',
    }, 'folds 90° here'));
  }

  // Direction arrows and labels sit in an overlay, because they must stay
  // upright while the gear under them turns.
  for (const part of parts) {
    part.arrow = part.lying ? straightArrow(Math.max(8, part.radius * 0.8)) : directionArrow(Math.max(6, part.radius * 0.46));
    part.arrowHolder = svg('g', {
      class: 'gear-mark', 'data-node': part.nodeId,
      transform: `translate(${part.cx.toFixed(2)} ${part.cy.toFixed(2)})`,
    });
    part.arrowHolder.appendChild(part.arrow);

    if (showLabels && part.label) {
      const text = (attrs, content) => svg('text', {
        'text-anchor': 'middle', 'font-family': 'var(--font)', 'paint-order': 'stroke',
        stroke: 'var(--panel)', 'stroke-width': 3.5, 'stroke-linejoin': 'round', ...attrs,
      }, content);
      // Offsets live on the text rather than on the holder, so a planet that
      // orbits still carries its label with it.
      const dx = part.labelOffset?.x ?? 0;
      const dy = part.labelOffset?.y ?? 0;
      part.arrowHolder.appendChild(text({
        x: dx, y: dy - 3, 'font-size': 11, 'font-weight': '600', fill: 'var(--text)',
      }, part.label));
      part.speedText = text({
        x: dx, y: dy + 10, 'font-size': 10.5, fill: 'var(--text-dim)', 'font-family': 'var(--font-mono)',
      }, '');
      part.arrowHolder.appendChild(part.speedText);
    }
    overlay.appendChild(part.arrowHolder);
  }

  if (!small) root.appendChild(scaleBar(scale, { x: 10, y: height - 22, grid: showGrid ? gridStep(scale) : 0 }));

  // The marked tooth, and a fainter one over every tooth it has met. Each hit makes that one stronger.
  const paint = (part, k, strength) => {
    part.painted ??= [];
    if (part.painted[k]?.strength === strength) return;
    const path = part.painted[k]?.path ?? svg('path', {
      d: toothPath(part.geometry, steps), fill: 'var(--danger)', 'pointer-events': 'none', transform: `rotate(${((-360 * k) / part.geometry.z).toFixed(4)})`,
    });
    path.setAttribute('fill-opacity', strength.toFixed(3));
    if (!part.painted[k]) part.holder.firstChild.appendChild(path);
    part.painted[k] = { path, strength };
  };

  const apply = (phases, solved) => {
    for (const part of phases.wear ? parts : []) {
      if (!part.geometry || part.lying) continue;
      if (part.nodeId === phases.wear.id) paint(part, 0, 1);
      else phases.wear.hits[part.nodeId]?.forEach((n, k) => { if (n) paint(part, k, 1 - 0.75 * 0.85 ** (n - 1)); });
    }
    for (const { links, key, r, pitch } of running) {
      const along = -((phases.angles?.[key] ?? 0) * r) % pitch;
      for (const link of links) link.setAttribute('stroke-dashoffset', along.toFixed(2));
    }
    for (const rack of sliding) rack.apply(phases);
    for (const part of parts) {
      const angle = part.orbit
        ? phases.planets?.[part.setId]?.[part.planetIndex] ?? 0
        : phases.angles?.[part.angleKey] ?? 0;

      if (part.orbit) {
        const theta = phases.orbits?.[part.setId]?.[part.planetIndex] ?? 0;
        const centre = layout.positions[part.setId];
        part.cx = px(centre.x + part.orbitRadius * Math.cos(theta));
        part.cy = py(centre.y + part.orbitRadius * Math.sin(theta));
        part.arrowHolder.setAttribute('transform', `translate(${part.cx.toFixed(2)} ${part.cy.toFixed(2)})`);
      }
      // One that lies across stays as it lies, and its thread runs along.
      const lean = lies(part.bodyId);
      part.lying?.turn(angle - lean);
      part.holder.setAttribute(
        'transform',
        `translate(${part.cx.toFixed(2)} ${part.cy.toFixed(2)}) scale(${scale.toFixed(5)}) rotate(${screenRotationDeg(part.lying ? lean : angle).toFixed(3)})`,
      );

      const rpm = solved?.speeds?.[part.bodyId];
      const way = wayAt(phases, part.bodyId);
      const spinning = Number.isFinite(rpm) && Math.abs(rpm) > 1e-9 && way !== 0;
      part.arrow.setAttribute('opacity', spinning ? '0.9' : '0.2');
      // The arrow is drawn anticlockwise, which is what a positive speed does.
      // Mirroring it in x gives the clockwise one.
      const turn = spinning && turnsClockwise(rpm * way) ? 'scale(-1 1)' : 'scale(1 1)';
      // Of a worm you see the side that faces you go across, beyond the end of its thread.
      part.arrow.setAttribute('transform', part.lying ? `rotate(${screenRotationDeg(lean).toFixed(2)}) translate(0 ${((part.geometry.worm.length / 2 + part.geometry.m * WORM_STUB * 0.6) * scale).toFixed(1)}) ${turn}` : turn);
      if (part.speedText) {
        part.speedText.textContent = Number.isFinite(rpm) ? `${fmtNum(rpm, 4)} rpm` : '— rpm';
      }
    }
  };

  apply({ angles: {}, planets: {}, orbits: {} }, result);

  // The inverse mapping, so a pointer landing on the drawing can be turned back
  // into millimetres — which is what the drag handler needs to work out what
  // angle a gear has been swung to.
  const unpx = (screenX) => (screenX - offsetX) / scale + bounds.minX;
  const unpy = (screenY) => bounds.maxY - (screenY - offsetY) / scale;

  return { svg: root, apply, scale, width, height, parts, px, py, unpx, unpy };
}

/**
 * A rack: it slides along instead of turning. The dashed line is all the room it
 * needs, from one end of its travel to the other.
 */
function rackGroup(place, { px, py, scale, selected, clash, fill, small, label, rpm }) {
  const { id, along, dir, turn, corners, hf, back } = place;
  const look = strokeFor({ selected, clash });
  const outline = (points) => `M${points.map((p) => `${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join('L')}Z`;
  const body = svg('g', {}, [svg('path', { d: rackPath(place), 'fill-rule': 'evenodd', fill: clash ? RED : fill, stroke: look.stroke, 'stroke-width': look.width / scale, 'stroke-linejoin': 'round' })]);
  const node = svg('g', { class: 'gear-holder', 'data-node': id, 'data-body': id }, [
    svg('path', { d: outline(corners), fill: 'transparent', stroke: selected ? 'var(--accent-strong)' : 'var(--text-faint)', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: small ? 0.5 : 0.9 }),
    body,
  ]);
  // The arrow lies in the back of the rack, and the name stands outside it.
  const long = Math.min(26, place.length * scale * 0.3);
  const arrow = svg('path', { d: `M${-long} 0H${long}M${long - 5} -4L${long} 0L${long - 5} 4`, fill: 'none', stroke: 'var(--text-dim)', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const mark = svg('g', { class: 'gear-mark', 'data-node': id }, small ? [] : [arrow]);
  const speed = Math.abs(rpm || 0) / 60 * place.perTurn;
  const text = label && svg('text', {
    'text-anchor': dir.x > 0.5 ? 'start' : dir.x < -0.5 ? 'end' : 'middle', 'font-size': 11, 'font-family': 'var(--font)', 'paint-order': 'stroke',
    stroke: 'var(--panel)', 'stroke-width': 3.5, 'stroke-linejoin': 'round', fill: 'var(--text-dim)',
  }, [svg('tspan', { 'font-weight': '600', fill: 'var(--text)' }, label), speed ? ` ${fmtNum(speed, 3)} mm/s` : '']);
  if (text) mark.appendChild(text);
  // Halfway through the back, and just outside it.
  const [middle, outside] = [hf + back * 0.5, hf + back + 9 / scale];
  const apply = (phases) => {
    const s = phases.racks?.[id] ?? 0;
    const at = (n) => `translate(${px(place.x + along.x * s + dir.x * n).toFixed(2)} ${py(place.y + along.y * s + dir.y * n).toFixed(2)})`;
    body.setAttribute('transform', `${at(0)} scale(${scale.toFixed(5)}) rotate(${screenRotationDeg(turn).toFixed(3)})`);
    // It goes along the way its gear turns, so an arrow drawn that way turns round with it.
    const way = Math.sign(rpm || 0) * wayAt(phases, place.parent);
    arrow.setAttribute('transform', `${at(middle)} rotate(${screenRotationDeg(turn).toFixed(1)}) scale(${way < 0 ? -1 : 1} 1)`);
    arrow.setAttribute('opacity', way ? '0.9' : '0.2');
    if (text) text.setAttribute('transform', `${at(outside)} translate(0 ${dir.y > 0.5 ? 0 : dir.y < -0.5 ? 9 : 4})`);
  };
  return { node, mark, apply };
}

const roundHole = (x, y, r) => `M${(x - r).toFixed(3)} ${y.toFixed(3)}a${r.toFixed(3)} ${r.toFixed(3)} 0 1 0 ${(2 * r).toFixed(3)} 0a${r.toFixed(3)} ${r.toFixed(3)} 0 1 0 ${(-2 * r).toFixed(3)} 0Z`;
/** A rack as one path, with its holes left open. */
const rackPath = (place) => `${toPath(rackOutline(place))}${(place.holes?.spots ?? []).map(({ x, y, r }) => roundHole(x, -y, r)).join('')}`;

/**
 * The walls of the box: the space between its outside line and its inside one.
 * The same shape in both views, which is why it takes the two axes as functions.
 * A wall is thin, so the part of it a finger can hit is wider than the part you see.
 */
export function enclosurePath({ outer, inner }, px, py, picked = false, holes = [], clash = false) {
  const path = (loops) => loops.map((loop) =>
    `M ${loop.map((p) => `${px(p.x).toFixed(2)} ${py(p.y).toFixed(2)}`).join(' L ')} Z`).join(' ');
  const round = holes.map((h) => roundHole(px(h.x), py(h.y), Math.abs(px(h.r) - px(0)))).join('');
  return svg('g', { class: 'enclosure', 'data-box': '' }, [
    svg('path', { d: path(outer), fill: 'none', stroke: 'transparent', 'stroke-width': 26, 'pointer-events': 'stroke' }),
    svg('path', {
      d: `${path(outer)} ${path(inner)} ${round}`, 'fill-rule': 'evenodd', fill: clash ? RED : picked ? 'var(--accent-soft)' : 'var(--panel-3)',
      stroke: picked ? 'var(--accent-strong)' : clash ? 'var(--danger)' : 'var(--border-strong)', 'stroke-width': picked || clash ? 2 : 1, 'stroke-linejoin': 'round',
    }),
  ]);
}

/** The pieces of one planetary set: ring, carrier arms, planets and sun. */
function planetaryParts(model, node, layout, ctx, host) {
  const { px, py, scale, plane, selectedId, showPitch, steps, drives, grounds, box, red } = ctx;
  const sunShaft = box && shaftOf(box.shafts, `${node.id}.sun`);
  const build = box?.gears.find((g) => g.set === node.id).build;
  const holes = !box ? {} : {
    sun: boreOutline(boreSpecOf(partById(model, `${node.id}.sun`), sunShaft), { steps: 24 }),
    planet: boreOutline({ type: 'plain', diameter: build.pin.hole }, { steps: 24 }),
  };
  const spec = planetarySpec(model, node);
  const centre = layout.positions[node.id];
  const name = node.name || node.id;
  const selected = node.id === selectedId;
  const parts = [];

  const add = (geometry, bodyId, extra) => {
    const clash = isRed(red, bodyId);
    const look = strokeFor({
      clash, selected,
      driven: drives[bodyId] !== undefined,
      grounded: grounds.has(bodyId),
    });
    const holder = svg('g', { class: 'gear-holder', 'data-node': node.id, 'data-body': bodyId });
    holder.appendChild(gearGroup(geometry, {
      fill: clash ? RED : planeFill(plane + (extra.planetIndex === undefined ? 0 : 1)),
      stroke: look.stroke,
      strokeWidth: look.width / scale,
      halo: extra.planetIndex !== undefined, features: extra.features,
      boreProfile: holes[bodyId.split('.')[1]] ?? null,
      steps, showPitch,
    }));
    // The pin it turns on, in its hole.
    if (build && extra.planetIndex !== undefined) holder.firstChild.appendChild(svg('circle', { r: build.pin.d / 2, fill: 'var(--text-faint)' }));
    host.appendChild(holder);
    parts.push({
      nodeId: node.id, bodyId, holder, angleKey: bodyId,
      cx: px(centre.x), cy: py(centre.y),
      radius: (geometry.internal ? geometry.r : geometry.reach ?? geometry.ra) * scale,
      ...extra,
    });
    return holder;
  };

  /*
   * The sun, the ring and the carrier are all on one axis, so a label at each
   * part's own centre puts three of them in exactly the same place. They are
   * pushed clear along y instead: the ring above the rim, the carrier below it,
   * the sun left in the middle where there is nothing else. The offsets are in
   * screen pixels because that is what keeps them legible at any zoom, and the
   * scene adds matching padding so nothing lands outside the viewBox.
   */
  const ringGeometry = { ...gearGeometry({ m: spec.m, z: spec.zRing, alphaDeg: spec.alphaDeg, play: spec.play, internal: true }), rim: ringMount(model, node)?.rim };
  const rimPx = rimRadius(ringGeometry) * scale;

  add(ringGeometry, `${node.id}.ring`, {
    label: `${name} ring`, features: box?.gears.find((g) => g.id === `${node.id}.ring`)?.features,
    labelOffset: { x: 0, y: -(rimPx + CONCENTRIC_LABEL_GAP) },
  });

  // The carrier: arms from the axis out to each planet, drawn in local
  // millimetres so the same translate-scale-rotate animates them.
  const arms = svg('g', { class: 'carrier', 'data-node': node.id, 'data-body': `${node.id}.carrier` });
  const armWidth = Math.max(1.2, spec.m * 0.85);
  const held = grounds.has(`${node.id}.carrier`);
  // With the box worked out it is a real plate.
  const plate = isRed(red, `${node.id}.carrier`);
  if (build) arms.appendChild(svg('circle', { r: build.r, fill: plate ? RED : 'var(--panel-3)', stroke: plate ? 'var(--danger)' : held ? 'var(--warn)' : 'var(--border-strong)', 'stroke-width': (plate ? 2 : 1) / scale }));
  for (let i = 0; i < Math.max(1, spec.planets); i += 1) {
    const a = (i * 2 * Math.PI) / Math.max(1, spec.planets);
    arms.appendChild(svg('line', {
      x1: 0, y1: 0,
      x2: (spec.carrierR * Math.cos(a)).toFixed(3),
      y2: (-spec.carrierR * Math.sin(a)).toFixed(3),
      stroke: held ? 'var(--warn)' : 'var(--text-faint)',
      'stroke-width': armWidth, 'stroke-linecap': 'round', opacity: '0.5',
    }));
  }
  arms.appendChild(svg('circle', { r: armWidth * 1.2, fill: held ? 'var(--warn)' : 'var(--text-faint)', opacity: '0.5' }));
  host.appendChild(arms);
  parts.push({
    nodeId: node.id, bodyId: `${node.id}.carrier`, angleKey: `${node.id}.carrier`,
    holder: arms, cx: px(centre.x), cy: py(centre.y),
    radius: spec.carrierR * scale, label: `${name} carrier`,
    labelOffset: { x: 0, y: rimPx + CONCENTRIC_LABEL_GAP + 4 },
  });

  const planetGeometry = gearGeometry({ m: spec.m, z: spec.zPlanet, alphaDeg: spec.alphaDeg, play: spec.play });
  (layout.planets[node.id] || []).forEach((planet, index) => {
    const holder = add(planetGeometry, `${node.id}.planet`, {
      label: index === 0 ? `${name} planet` : '',
      setId: node.id,
      planetIndex: index,
      orbit: true,
      orbitRadius: spec.carrierR,
      angleKey: null,
    });
    holder.setAttribute('data-planet', String(index));
    const part = parts[parts.length - 1];
    part.cx = px(planet.x);
    part.cy = py(planet.y);
  });

  add(
    gearGeometry({ m: spec.m, z: spec.zSun, alphaDeg: spec.alphaDeg, play: spec.play }),
    `${node.id}.sun`,
    { label: `${name} sun` },
  );
  return parts;
}
