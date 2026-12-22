/**
 * One shaft from the side, with everything that goes on it cut open.
 *
 * The shaft itself is drawn whole, because its steps and slots are the point.
 * What sits round it is drawn in section, above and below, so you can see what
 * it slides on over and what it stops against. Everything along the shaft is to
 * scale. A gear too big for the picture is cut short with a jagged edge, as on
 * any workshop drawing: how far out it goes changes nothing about the shaft.
 *
 * Left is the top of the box in the view from above, right is the bottom.
 */

import { svg } from './dom.js';
import { gridLayer, gridStep, scaleBar } from './gear-svg.js';
import { shaftOutline, slotOutline, partLabel } from '../shaft.js';
import { fmtNum } from '../format.js';

const FONT = { 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3 };
const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);

export function buildShaftView(shaft, {
  wall, width = 860, height = 516, small = false, showGrid = false, selectedId = null, onPick = null,
} = {}) {
  const { design } = shaft;
  const pad = small ? { x: 8, top: 8, bottom: 8 } : { x: 46, top: 52, bottom: 82 };
  const room = { w: width - pad.x * 2, h: (height - pad.top - pad.bottom) / 2 };

  // Tall enough for everything but the gears; those take what is left.
  const others = Math.max(design.thickest, ...design.parts.filter((p) => p.kind !== 'gear').map((p) => p.D)) / 2;
  const gears = design.parts.filter((p) => p.kind === 'gear');
  const most = Math.max(others, ...gears.map((p) => p.D / 2));
  const scale = Math.min(room.w / design.length, room.h / Math.min(most, others * 1.5), 14);
  const reach = Math.min(most, room.h / scale);

  const W = design.length * scale + pad.x * 2;
  const H = reach * scale * 2 + pad.top + pad.bottom;
  const axis = pad.top + reach * scale;
  const px = (z) => pad.x + (z - design.z0) * scale;
  const py = (r) => axis - r * scale;
  const path = (points, close = true) => points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(2)} ${py(p.y).toFixed(2)}`).join('') + (close ? 'Z' : '');

  const root = svg('svg', {
    viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'top-svg', role: 'img',
    'aria-label': `Shaft ${shaft.name}, ${mm(design.length)} millimetres long, with ${design.parts.length} things on it`,
  });
  if (showGrid && !small) root.appendChild(gridLayer(scale, px(0), axis));

  /** The same thing above and below the shaft, from radius `r0` out to `r1`. */
  const ring = (z0, z1, r0, r1, attrs) => [1, -1].map((side) => svg('rect', {
    x: px(z0), y: side > 0 ? py(r1) : py(-r0), width: Math.max(1, (z1 - z0) * scale), height: Math.max(0.5, (r1 - r0) * scale),
    'stroke-width': 1, ...attrs,
  }));

  // The walls the bearings sit in.
  for (const b of shaft.bearings) {
    const z0 = b.side === 'top' ? shaft.z0 : shaft.z1 - wall;
    root.append(...ring(z0, z0 + wall, shaft.bearing.D / 2, reach, { fill: 'var(--box-fill, var(--border))', stroke: 'var(--border)', opacity: '0.7' }));
  }

  // The shaft.
  root.appendChild(svg('path', {
    d: path(shaftOutline(design)), fill: 'var(--accent-soft)', stroke: 'var(--accent-strong)', 'stroke-width': small ? 1.2 : 1.6, 'stroke-linejoin': 'round',
  }));
  for (let i = 1; i < design.steps.length; i += 1) {
    const [a, b] = [design.steps[i - 1], design.steps[i]];
    if (a.d === b.d) continue;
    const r = Math.min(a.d, b.d) / 2;
    root.appendChild(svg('line', { x1: px(b.z0), x2: px(b.z0), y1: py(r), y2: py(-r), stroke: 'var(--accent-strong)', 'stroke-width': 0.8 }));
  }
  for (const step of design.steps.filter((s) => s.spline)) {
    // Half of them face you, closing up towards the edges.
    const n = step.spline.count;
    let d = '';
    for (let i = 0; i <= n / 2; i += 1) {
      const y = py((step.d / 2) * Math.cos((2 * Math.PI * i) / n));
      d += `M${px(step.z0)} ${y.toFixed(1)}H${px(step.z1).toFixed(1)}`;
    }
    root.appendChild(svg('path', { d, stroke: 'var(--accent-strong)', 'stroke-width': 0.8, opacity: '0.7' }));
  }
  for (const cut of design.cuts) {
    if (cut.kind === 'key') {
      root.appendChild(svg('path', { d: path(slotOutline(cut)), fill: 'var(--panel)', stroke: 'var(--accent-strong)', 'stroke-width': 1 }));
    } else if (cut.kind === 'groove') {
      root.append(...ring(cut.z0, cut.z1, cut.d / 2, design.body / 2, { fill: 'var(--panel)', stroke: 'none' }));
    }
  }

  // What goes on it.
  for (const part of design.parts) {
    if (part.kind === 'stop') continue;
    const holder = svg('g', part.id ? { 'data-node': part.id, class: 'shaft-part is-gear' } : { class: 'shaft-part' }, [svg('title', {}, partLabel(part))]);
    const chosen = part.id && part.id === selectedId;
    const edge = { stroke: chosen ? 'var(--accent-strong)' : 'var(--text-dim)', 'stroke-width': chosen ? 1.8 : 1 };
    const [x0, x1] = [px(part.z0), px(part.z1)];
    if (part.kind === 'bearing') {
      holder.append(...ring(part.z0, part.z1, part.d / 2, part.D / 2, { fill: 'var(--panel)', ...edge }));
      for (const s of [1, -1]) {
        const [y0, y1] = [py((s * part.d) / 2), py((s * part.D) / 2)];
        holder.appendChild(svg('path', { d: `M${x0} ${y0}L${x1} ${y1}M${x1} ${y0}L${x0} ${y1}`, stroke: 'var(--text-dim)', 'stroke-width': 0.8 }));
      }
    } else if (part.kind === 'gear') {
      const r = Math.min(part.D / 2, reach);
      const cut = part.D / 2 > reach + 1e-6;
      const from = part.held ? part.d / 2 : 0;
      for (const s of [1, -1]) {
        const [y0, y1] = [py(s * from), py(s * r)];
        // Cut short: a jagged edge where the rest of the gear was.
        const teeth = cut ? Array.from({ length: 7 }, (_, i) => `L${(x0 + ((x1 - x0) * i) / 6).toFixed(1)} ${(y1 + (i % 2 ? s * 6 : 0)).toFixed(1)}`).join('') : `L${x0} ${y1}L${x1} ${y1}`;
        holder.appendChild(svg('path', {
          d: `M${x0} ${y0}${teeth}L${x1} ${y0}Z`, fill: 'var(--panel-2)', 'stroke-linejoin': 'round', ...edge,
        }));
      }
      if (part.bore && part.bore.type.startsWith('keyway')) {
        // The slot in the gear, above the shaft, where the key stands up into it.
        const [k] = ring(part.z0, part.z1, part.d / 2, part.d / 2 + part.bore.slotDepth, { fill: 'var(--panel)', stroke: 'var(--accent-strong)' });
        holder.appendChild(k);
      }
    } else {
      holder.append(...ring(part.z0, part.z1, part.kind === 'screw' ? 0 : part.d / 2, part.D / 2, { fill: 'var(--border-strong, var(--border))', ...edge }));
    }
    root.appendChild(holder);
  }

  // Centre line, on top of everything, as it is on paper.
  root.appendChild(svg('line', { x1: 4, x2: W - 4, y1: axis, y2: axis, stroke: 'var(--text-faint)', 'stroke-width': 0.8, 'stroke-dasharray': '14 4 3 4' }));

  if (!small) {
    root.append(...balloons(design.parts, { px, py, reach, W }), ...dimensions(design, { px, W, y: axis + reach * scale }));
    root.appendChild(scaleBar(scale, { x: 10, y: H - 20, grid: showGrid ? gridStep(scale) : 0 }));
    // Which end is which, in the words the box uses.
    for (const [side, x, anchor] of [['top', px(design.z0) - 7, 'end'], ['bottom', px(design.z1) + 7, 'start']]) {
      root.appendChild(svg('text', { x, y: axis + reach * scale + 55, 'text-anchor': anchor, 'font-size': 11, 'font-weight': '600', fill: 'var(--text-dim)', ...FONT }, side));
    }
  }
  if (onPick) {
    root.addEventListener('click', (event) => {
      const id = event.target.closest('[data-node]')?.dataset.node;
      if (id) onPick(id);
    });
  }
  return { node: root, scale };
}

/** Numbers along the top, one for each thing, spread so none sits on another. */
function balloons(parts, { px, py, reach, W }) {
  const gap = 21;
  const at = parts.map((p) => px((p.z0 + p.z1) / 2));
  const xs = [...at];
  for (let i = 1; i < xs.length; i += 1) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
  xs[xs.length - 1] = Math.min(xs[xs.length - 1], W - 12);
  for (let i = xs.length - 2; i >= 0; i -= 1) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
  const y = 30;
  return parts.flatMap((part, i) => {
    const top = py(Math.min(reach, part.D / 2)) + 3;
    return [
      svg('path', { d: `M${xs[i].toFixed(1)} ${y + 9}L${at[i].toFixed(1)} ${Math.max(y + 12, top).toFixed(1)}`, stroke: 'var(--text-faint)', 'stroke-width': 0.8, fill: 'none' }),
      svg('circle', { cx: xs[i], cy: y, r: 9, fill: 'var(--panel)', stroke: 'var(--text-dim)', 'stroke-width': 1 }),
      svg('text', { x: xs[i], y: y + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': '600', fill: 'var(--text)', 'font-family': 'var(--font)' }, String(part.n)),
    ];
  });
}

/** Thickness and length of each step along the bottom, and the whole length under them. */
function dimensions(design, { px, W, y }) {
  const mark = (x, at) => `M${x.toFixed(1)} ${at - 4}V${at + 4}`;
  const text = (x, at, string, attrs = {}) => svg('text', { x, y: at, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--text-dim)', ...FONT, ...attrs }, string);
  const row = y + 22;
  const whole = y + 52;
  let d = `M${px(design.z0)} ${row}H${px(design.z1)}M${px(design.z0)} ${whole}H${px(design.z1)}${mark(px(design.z0), whole)}${mark(px(design.z1), whole)}${mark(px(design.z0), row)}`;
  const out = [];
  for (const step of design.steps) {
    d += mark(px(step.z1), row);
    const wide = px(step.z1) - px(step.z0);
    const x = (px(step.z0) + px(step.z1)) / 2;
    // A step too short to write under is in the list of steps instead.
    if (wide > 24) out.push(text(x, row - 4, `Ø${mm(step.d)}`), text(x, row + 11, mm(step.z1 - step.z0)));
  }
  return [svg('path', { d, stroke: 'var(--text-faint)', 'stroke-width': 0.8, fill: 'none' }), ...out,
    text(W / 2, whole - 4, `${mm(design.length)} mm`, { 'font-weight': '600', fill: 'var(--text)' })];
}
