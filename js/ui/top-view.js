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
 */

import { el, svg } from './dom.js';
import { enclosurePath, planeFill, strokeFor } from './gear-svg.js';
import { handOf } from '../train.js';
import { DEG } from '../gearmath.js';

const STUB = 24;          // how far a shaft is drawn sticking out, px
const EDGE = 14;

export function buildTopView(model, layout, box, {
  selectedShaft = null, width = 300, height = 150, bare = false,
} = {}) {
  // A bearing can be wider than the box is long. That is a problem, and it is
  // reported; the drawing still has to show it.
  const reach = box.shafts.map((s) => (s.bearing && !bare ? s.bearing.D / 2 : 0));
  const x0 = Math.min(box.outer.x0, ...box.shafts.map((s, i) => s.x - reach[i]));
  const x1 = Math.max(box.outer.x1, ...box.shafts.map((s, i) => s.x + reach[i]));
  const inside = { w: width - EDGE * 2, h: height - (STUB + EDGE) * 2 };
  const scale = Math.min(inside.w / (x1 - x0), inside.h / box.size.width);
  const W = (x1 - x0) * scale + EDGE * 2;
  const H = box.size.width * scale + (STUB + EDGE) * 2;
  const px = (x) => EDGE + (x - x0) * scale;
  const pz = (z) => EDGE + STUB + (z - box.outer.z0) * scale;

  const root = svg('svg', {
    viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'top-svg', role: 'img',
    'aria-label': `Gearbox from above, ${box.size.length.toFixed(0)} by ${box.size.width.toFixed(0)} millimetres`,
  });
  // One gear on its own has no box, and nothing is driving it either.
  if (!bare) root.appendChild(enclosurePath(box.top, px, pz));

  const turning = [];
  // Highest last, because from above the highest is the nearest.
  for (const shaft of [...box.shafts].sort((a, b) => a.y - b.y)) {
    const selected = shaft.id === selectedShaft;
    const holder = svg('g', { class: 'top-shaft', 'data-shaft': shaft.id });
    const out = (side) => shaft.exit === side || shaft.exit === 'both';
    const half = Math.max(1.5, (shaft.d * scale) / 2);
    const x = px(shaft.x);
    const y0 = pz(shaft.z0) - (out('top') ? STUB : 0);
    const y1 = pz(shaft.z1) + (out('bottom') ? STUB : 0);

    holder.appendChild(svg('rect', {
      x: x - half, y: y0, width: half * 2, height: Math.max(1, y1 - y0), rx: Math.min(2, half),
      fill: selected ? 'var(--accent-soft)' : 'var(--panel-2)',
      stroke: selected ? 'var(--accent-strong)' : 'var(--text-faint)', 'stroke-width': selected ? 1.6 : 1,
    }));
    for (const b of shaft.bearings) holder.append(...bearingMarks(shaft, b, px, pz));

    for (const id of shaft.gearIds) {
      const gear = box.gears.find((g) => g.id === id);
      const look = strokeFor({
        selected, driven: shaft.role === 'input', grounded: (model.grounds || []).includes(id),
      });
      const body = {
        x: px(gear.x0), y: pz(gear.z0), width: gear.r * 2 * scale, height: gear.width * scale,
        fill: planeFill(layout.planes[id] ?? 0), stroke: look.stroke, 'stroke-width': look.width,
      };
      // A ring is hollow: its rim is drawn, and what runs inside shows through.
      if (gear.internal) Object.assign(body, { 'fill-opacity': '0.35' });
      holder.appendChild(svg('rect', body));
      if (gear.geometry && !gear.internal) {
        const teeth = svg('path', {
          fill: 'none', stroke: look.stroke, 'stroke-width': 0.7, opacity: '0.75',
        });
        holder.appendChild(teeth);
        turning.push({ id, gear, teeth, hand: handOf(model, gear.node) });
      }
    }

    for (const side of ['top', 'bottom']) if (out(side) && !bare) holder.append(...exitMark(shaft, side, x, side === 'top' ? y0 : y1, half));
    root.appendChild(holder);
  }

  const apply = (phases) => {
    for (const t of turning) t.teeth.setAttribute('d', toothLines(t.gear, t.hand, phases?.angles?.[t.id] ?? 0, px, pz));
  };
  apply(null);
  return { svg: root, apply, scale };
}

/**
 * The tooth lines you would see from above: the ones on the upper half of the
 * gear, crowding together towards its edges as they turn away from you.
 */
function toothLines(gear, hand, angle, px, pz) {
  const { z: count, r, ra, betaDeg = 0, helix } = gear.geometry;
  const twist = (hand * Math.tan(betaDeg * DEG)) / r;       // radians per mm along the shaft
  const middle = (gear.z0 + gear.z1) / 2;
  // A herringbone is two opposite halves meeting in the middle.
  const lean = (z) => (helix === 'double' ? Math.abs(z - middle) - gear.width / 4 : z - middle) * twist;
  const stops = helix === 'double' ? [gear.z0, middle, gear.z1] : [gear.z0, gear.z1];
  const pitch = (2 * Math.PI) / count;

  // More lines than pixels is just grey, so a very fine gear shows every other one.
  const every = Math.max(1, Math.ceil((count * 3) / ((px(gear.x1) - px(gear.x0)) * Math.PI)));
  let d = '';
  for (let i = 0; i < count; i += every) {
    const points = stops.map((z) => {
      const phi = angle + i * pitch + lean(z);
      return { up: Math.sin(phi), x: px(gear.x + ra * Math.cos(phi)), y: pz(z) };
    });
    if (points.some((p) => p.up < 0)) continue;
    d += points.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  }
  return d;
}

/** A ball bearing in section: a crossed box either side of the shaft. */
function bearingMarks(shaft, bearing, px, pz) {
  const { D, d } = shaft.bearing;
  const y0 = pz(bearing.z0);
  const y1 = pz(bearing.z1);
  return [[-D / 2, -d / 2], [d / 2, D / 2]].map(([from, to]) => {
    const x0 = px(shaft.x + from);
    const x1 = px(shaft.x + to);
    return svg('path', {
      class: 'bearing',
      d: `M ${x0} ${y0} H ${x1} V ${y1} H ${x0} Z M ${x0} ${y0} L ${x1} ${y1} M ${x1} ${y0} L ${x0} ${y1}`,
      fill: 'var(--panel)', stroke: 'var(--text-dim)', 'stroke-width': 0.8,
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

/**
 * The top view as it sits on the bench: small in the corner, or big when you
 * want to work in it. Clicking a shaft selects it.
 */
export function topViewPanel(model, layout, box, { selectedShaft, size, canvas, onSize, onPick, title = null, bare = false }) {
  if (size === 'off') return null;
  const big = size === 'big';
  // Full screen on a phone, "small" has to leave the gears some room. The floor
  // is for one lying flat, where a share of the height is less than the margins.
  const room = canvas
    ? { width: Math.min(big ? 560 : 260, canvas.width * (big ? 0.82 : 0.5)), height: Math.max(big ? 200 : 160, canvas.height * (big ? 0.45 : 0.28)) }
    : { width: big ? 820 : 320, height: big ? 420 : 190 };
  const view = buildTopView(model, layout, box, { selectedShaft, bare, ...room });

  view.svg.style.width = `${Math.round(Number(view.svg.getAttribute('viewBox').split(' ')[2]))}px`;
  view.svg.addEventListener('click', (event) => {
    const id = event.target.closest('[data-shaft]')?.dataset.shaft;
    if (id) onPick(id);
  });

  const mm = (value) => Math.round(value * 10) / 10;
  const node = el('figure', { class: `top-view top-view--${size}` }, [
    view.svg,
    el('figcaption', {}, [
      el('span', { text: title || `From above · ${mm(box.size.length)} × ${mm(box.size.width)} mm` }),
      el('button', {
        class: 'btn btn-sm', type: 'button', 'data-field': 'top-size',
        text: big ? 'Smaller' : 'Bigger',
        on: { click: () => onSize(big ? 'small' : 'big') },
      }),
    ]),
  ]);
  return { ...view, node };
}
