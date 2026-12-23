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
import { shaftOutline, slotOutline, nutOutline, partLabel, partKey, endMark } from '../shaft.js';
import { spread } from './force-view.js';
import { fmtNum } from '../format.js';

const FONT = { 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3 };
const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);

export function buildShaftView(shaft, {
  dowels = [], wall, width = 860, height = 516, small = false, canvas = false, showGrid = false, picked = null, onPick = null,
} = {}) {
  const { design } = shaft;
  // Full screen, the buttons for the picked part stand above the numbers.
  const pad = small ? { x: 8, top: 8, bottom: 8 } : { x: 46, top: canvas ? 86 : 58, bottom: 82 };
  const room = { w: width - pad.x * 2, h: (height - pad.top - pad.bottom) / 2 };

  // Tall enough for everything but the gears; those take what is left.
  const others = Math.max(design.thickest, ...design.parts.filter((p) => p.kind !== 'gear').map((p) => p.D)) / 2;
  const gears = design.parts.filter((p) => p.kind === 'gear');
  const most = Math.max(others, ...gears.map((p) => p.D / 2));
  // A handle can stand out past the end of the shaft it is on.
  const pins = gears.flatMap((p) => (p.features ?? []).filter((f) => f.kind === 'pin').map((f) => (f.side === 'bottom' ? p.z1 + f.height : p.z0 - f.height)));
  // The shaft of a motor can end inside the gear, and the motor itself is behind it.
  const motor = shaft.motor ? design.parts : [];
  const from = Math.min(design.z0, ...pins, ...motor.map((p) => p.z0));
  const long = Math.max(design.z1, ...pins, ...motor.map((p) => p.z1)) - from;
  const scale = Math.min(room.w / long, room.h / Math.min(most, others * 1.5), 14);
  const reach = Math.min(most, room.h / scale);

  const W = long * scale + pad.x * 2;
  const H = reach * scale * 2 + pad.top + pad.bottom;
  const axis = pad.top + reach * scale;
  const px = (z) => pad.x + (z - from) * scale;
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
    root.append(...ring(z0, z0 + wall, shaft.bearing.D / 2, reach, { fill: 'var(--border)', stroke: 'var(--border)', opacity: '0.7' }));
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
  for (const step of design.steps.filter((s) => s.flat)) {
    // The flat is on top, so what you see of it from the side is where it ends.
    const y = py(step.flat - step.d / 2).toFixed(1);
    root.appendChild(svg('path', { d: `M${px(step.z0)} ${y}H${px(step.z1).toFixed(1)}`, stroke: 'var(--accent-strong)', 'stroke-width': 1.6 }));
  }
  for (const step of design.steps.filter((s) => s.hex)) {
    // Seen with a corner at the top, the other two edges you can see are halfway.
    const d = [1, -1].map((s) => `M${px(step.z0)} ${py((s * step.d) / 4).toFixed(1)}H${px(step.z1).toFixed(1)}`).join('');
    root.appendChild(svg('path', { d, stroke: 'var(--accent-strong)', 'stroke-width': 0.8, opacity: '0.7' }));
  }
  // The end stop is part of the shaft, so it is marked rather than drawn again.
  for (const part of design.parts.filter((p) => p.kind === 'stop')) {
    root.appendChild(svg('rect', {
      'data-part': partKey(part), class: 'shaft-part', x: px(part.z0), y: py(part.D / 2), width: (part.z1 - part.z0) * scale, height: part.D * scale,
      fill: partKey(part) === picked ? 'var(--accent)' : 'transparent', 'fill-opacity': '0.55', stroke: partKey(part) === picked ? 'var(--accent-strong)' : 'none', 'stroke-width': 2,
    }, [svg('title', {}, partLabel(part))]));
  }
  for (const cut of design.cuts) {
    if (cut.kind === 'key') {
      root.appendChild(svg('path', { d: path(slotOutline(cut)), fill: 'var(--panel)', stroke: 'var(--accent-strong)', 'stroke-width': 1 }));
    } else if (cut.kind === 'groove') {
      root.append(...ring(cut.z0, cut.z1, cut.d / 2, design.body / 2, { fill: 'var(--panel)', stroke: 'none' }));
    }
  }

  // What goes on it.
  // The arm of a servo is in a hollow in its gear, so it goes on top of that.
  for (const part of [...design.parts].sort((a, b) => (a.kind === 'arm') - (b.kind === 'arm'))) {
    if (part.kind === 'stop') continue;
    const holder = svg('g', { 'data-part': partKey(part), class: 'shaft-part' }, [svg('title', {}, partLabel(part))]);
    const chosen = partKey(part) === picked;
    const edge = { stroke: chosen ? 'var(--accent-strong)' : 'var(--text-dim)', 'stroke-width': chosen ? 1.8 : 1 };
    const [x0, x1] = [px(part.z0), px(part.z1)];
    if (part.bush || part.kind === 'bush') {
      holder.append(...ring(part.z0, part.z1, part.d / 2, part.D / 2, { fill: 'var(--solid-bush)', ...edge }));
    } else if (part.kind === 'nut') {
      const [from, way] = part.side === 'top' ? [part.z1, -1] : [part.z0, 1];
      for (const shape of nutOutline(part.nut)) {
        holder.appendChild(svg('path', { d: path(shape.map(({ a, r }) => ({ x: from + way * a, y: r }))), fill: chosen ? 'var(--accent)' : 'var(--border-strong)', 'stroke-linejoin': 'round', ...edge }));
      }
    } else if (part.kind === 'bearing') {
      holder.append(...ring(part.z0, part.z1, part.d / 2, part.D / 2, { fill: chosen ? 'var(--accent-soft)' : 'var(--panel)', ...edge }));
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
        const at = (z, y) => `L${px(z).toFixed(1)} ${y.toFixed(1)}`;
        const g = part.groove;
        const middle = (part.z0 + part.z1) / 2;
        const deep = g ? py(s * (r - g.depth)) : 0;
        const notch = !g ? '' : at(middle - g.width / 2, y1) + (g.shape === 'vee' ? at(middle, deep) : at(middle - g.width / 2, deep) + at(middle + g.width / 2, deep)) + at(middle + g.width / 2, y1);
        const skirt = part.skirt?.map(({ z, r: out }) => at(part.z0 + z, py(s * Math.min(out, r)))).join('');
        const teeth = cut ? Array.from({ length: 7 }, (_, i) => `L${(x0 + ((x1 - x0) * i) / 6).toFixed(1)} ${(y1 + (i % 2 ? s * 6 : 0)).toFixed(1)}`).join('') : skirt ?? `L${x0} ${y1}${notch}L${x1} ${y1}`;
        holder.appendChild(svg('path', {
          d: `M${x0} ${y0}${teeth}L${x1} ${y0}Z`, fill: 'var(--panel-2)', 'stroke-linejoin': 'round', ...edge,
        }));
      }
      for (const f of part.features ?? []) {
        // Out where the gear is cut short on the drawing, there is nothing to draw it on.
        if (f.r + f.d / 2 > r) continue;
        const [a, b] = f.kind === 'hole' ? [part.z0, part.z1] : f.side === 'bottom' ? [part.z1, part.z1 + f.height] : [part.z0 - f.height, part.z0];
        const look = f.kind === 'hole' ? { fill: 'var(--panel)', 'stroke-dasharray': '3 2' } : { fill: 'var(--border-strong)' };
        holder.append(...ring(a, b, f.r - f.d / 2, f.r + f.d / 2, { stroke: 'var(--text-dim)', ...look }).slice(0, f.count > 1 ? 2 : 1));
      }
      if (part.bore && part.bore.type.startsWith('keyway')) {
        // The slot in the gear, above the shaft, where the key stands up into it.
        const [k] = ring(part.z0, part.z1, part.d / 2, part.d / 2 + part.bore.slotDepth, { fill: 'var(--panel)', stroke: 'var(--accent-strong)' });
        holder.appendChild(k);
      }
    } else {
      holder.append(...ring(part.z0, part.z1, ['screw', 'motor'].includes(part.kind) ? 0 : part.d / 2, part.D / 2, { fill: chosen ? 'var(--accent)' : 'var(--border-strong)', ...edge }));
    }
    root.appendChild(holder);
  }

  // Loose pins through two of the gears, whole, as if the gears were cut open.
  for (const p of dowels) {
    if (p.r + p.d / 2 > reach) continue;
    root.append(...ring(p.z0, p.z1, p.r - p.d / 2, p.r + p.d / 2, { fill: 'var(--accent)', stroke: 'var(--accent-strong)', 'pointer-events': 'none' }).slice(0, p.count > 1 ? 2 : 1));
  }

  // Centre line, on top of everything, as it is on paper.
  root.appendChild(svg('line', { x1: 4, x2: W - 4, y1: axis, y2: axis, stroke: 'var(--text-faint)', 'stroke-width': 0.8, 'stroke-dasharray': '14 4 3 4' }));

  if (!small) {
    root.append(...balloons(design.parts, { px, py, reach, W, picked, y: pad.top - 24, named: !canvas }), ...dimensions(design, { px, W, y: axis + reach * scale }));
    root.appendChild(scaleBar(scale, { x: 10, y: H - 20, grid: showGrid ? gridStep(scale) : 0 }));
    // Which end is which, in the words the box uses.
    for (const [side, x, anchor] of [['top', px(design.z0) - 7, 'end'], ['bottom', px(design.z1) + 7, 'start']]) {
      root.appendChild(svg('text', { x, y: axis + reach * scale + 55, 'text-anchor': anchor, 'font-size': 11, 'font-weight': '600', fill: 'var(--text-dim)', ...FONT }, endMark(shaft, side)));
    }
  }
  if (onPick) {
    root.addEventListener('click', (event) => {
      const key = event.target.closest('[data-part]')?.dataset.part;
      if (key) onPick(key);
    });
  }
  return { node: root, scale };
}

/**
 * Numbers along the top, one for each thing, spread so none sits on another.
 * Each is a button for the thing it points at, which may be a ring a millimetre wide.
 */
function balloons(parts, { px, py, reach, W, picked, y, named }) {
  const at = parts.map((p) => px((p.z0 + p.z1) / 2));
  const xs = spread(at, Math.min(28, (W - 24) / parts.length), 12, W - 12);
  return parts.map((part, i) => {
    const chosen = partKey(part) === picked;
    const top = py(Math.min(reach, part.D / 2)) + 3;
    return svg('g', { 'data-part': partKey(part), 'data-clear': '', class: 'shaft-part balloon' }, [
      svg('title', {}, partLabel(part)),
      svg('path', { d: `M${xs[i].toFixed(1)} ${y + 10}L${at[i].toFixed(1)} ${Math.max(y + 12, top).toFixed(1)}`, stroke: chosen ? 'var(--accent-strong)' : 'var(--text-faint)', 'stroke-width': chosen ? 1.4 : 0.8, fill: 'none', 'pointer-events': 'none' }),
      svg('circle', { cx: xs[i], cy: y, r: 18, fill: 'transparent' }),
      svg('circle', { cx: xs[i], cy: y, r: 10, fill: chosen ? 'var(--accent-strong)' : 'var(--panel)', stroke: chosen ? 'var(--accent-strong)' : 'var(--text-dim)', 'stroke-width': 1 }),
      svg('text', { x: xs[i], y: y + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': '600', fill: chosen ? 'var(--accent-ink)' : 'var(--text)', 'font-family': 'var(--font)' }, String(part.n)),
      // On the page the name goes over it; full screen it is on a button there.
      chosen && named ? svg('text', { x: Math.max(70, Math.min(W - 70, xs[i])), y: y - 17, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': '600', fill: 'var(--text)', ...FONT }, partLabel(part)) : null,
    ].filter(Boolean));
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
    if (wide > 24) out.push(text(x, row - 4, step.hex ? `hex ${mm(step.hex.flats)}` : `Ø${mm(step.d)}${step.flat ? ', flat' : ''}`), text(x, row + 11, mm(step.z1 - step.z0)));
  }
  return [svg('path', { d, stroke: 'var(--text-faint)', 'stroke-width': 0.8, fill: 'none' }), ...out,
    text((px(design.z0) + px(design.z1)) / 2, whole - 4, `${mm(design.length)} mm`, { 'font-weight': '600', fill: 'var(--text)' })];
}
