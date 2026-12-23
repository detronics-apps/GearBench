/**
 * The shaft as a beam: what pushes on it, and the shear, bending and twist that
 * follow, one under the other and lined up along the shaft. The drawing in any
 * handbook, worked out from the gears that are really on it.
 *
 * Every number comes from `beamOf` in js/loads.js. Each diagram has its own
 * scale, because they are three different things; what lines up is the length.
 */

import { svg } from './dom.js';
import { shaftOutline, endMark } from '../shaft.js';
import { fmtNum } from '../format.js';

const FONT = { 'font-family': 'var(--font)', 'paint-order': 'stroke', stroke: 'var(--panel)', 'stroke-width': 3 };
const PLOTS = [['shear', 'Shear force', 'N'], ['moment', 'Bending moment', 'N·m'], ['twist', 'Torque', 'N·m']];
const TURNED = { worst: 'Turned so it bends most in this picture', up: 'Up and down, as the gears are drawn', side: 'Seen from above: up here is right in the gear drawing' };
const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** Move things along a line until none is closer than `gap` to the next. */
export function spread(at, gap, low, high) {
  const xs = at.map((x) => Math.max(low, x));
  for (let i = 1; i < xs.length; i += 1) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
  if (xs.length) xs[xs.length - 1] = Math.min(xs[xs.length - 1], high);
  for (let i = xs.length - 2; i >= 0; i -= 1) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
  return xs;
}

export function buildForceView(shaft, beam, { width = 860, height = 516, small = false, nameOf = (id) => id } = {}) {
  const { design } = shaft;
  const W = width;
  const pad = small ? 26 : 48;
  // A gear on the arm of a servo, or a ring on the end like a cup, is pushed beyond the end of its shaft.
  const [from, to] = beam ? [beam.z0, beam.z1] : [design.z0, design.z1];
  const scale = (W - pad * 2) / (to - from);
  const px = (z) => pad + (z - from) * scale;
  const half = small ? 11 : clamp(height * 0.04, 8, 20);
  const longest = small ? 30 : clamp(height * 0.09, 26, 46);
  const stand = small ? 9 : 14;
  const words = small ? 15 : 32;
  const axis = small ? height / 2 - 4 : 20 + words + longest + half;
  const floor = axis + half + stand + longest + words;           // under the last label of the beam
  const beamH = small ? height : floor + 24;
  const rowH = small ? 0 : clamp((height - beamH) / 3, 62, 116);
  const H = beamH + rowH * 3;

  const root = svg('svg', {
    viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, class: 'top-svg force-svg', role: 'img',
    'aria-label': `The pushes on shaft ${shaft.name}, with its shear force, bending moment and torque`,
  });
  const text = (x, y, string, attrs = {}) => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'font-size': 11, fill: 'var(--text-dim)', ...FONT, ...attrs }, string);
  const line = (x1, y1, x2, y2, attrs = {}) => svg('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: 'var(--border-strong)', 'stroke-width': 1, ...attrs });

  // The shaft itself, thin enough that the pushes are what you see.
  const fat = Math.min(scale, half / (design.thickest / 2));
  root.appendChild(svg('path', {
    d: `${shaftOutline(design).map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${(axis - p.y * fat).toFixed(1)}`).join('')}Z`,
    fill: 'var(--panel-3)', stroke: 'var(--text-faint)', 'stroke-width': 1, 'stroke-linejoin': 'round',
  }));

  if (!beam) {
    root.appendChild(text(W / 2, axis + half + 24, 'There are no bearings on this shaft, so nothing holds it up.', { 'text-anchor': 'middle' }));
    return { node: root };
  }
  const loaded = beam.pushes.some((p) => Math.abs(p.f) > 1e-6 || Math.abs(p.along) > 1e-6);
  const hardest = Math.max(1e-9, ...beam.pushes.map((p) => Math.abs(p.f)));

  // What it rests on: a point where it is held, rollers where it may slide.
  for (const b of beam.pushes.filter((p) => p.kind === 'bearing')) {
    const [x, y] = [px(b.z), axis + half];
    const foot = b.held ? stand : stand - 4;
    root.appendChild(svg('path', { d: `M${x} ${y}l${foot * 0.7} ${foot}h${-foot * 1.4}Z`, fill: 'var(--panel)', stroke: 'var(--accent-strong)', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    if (!b.held) for (const s of [-1, 1]) root.appendChild(svg('circle', { cx: x + s * foot * 0.35, cy: y + foot + 2, r: 2, fill: 'var(--panel)', stroke: 'var(--accent-strong)', 'stroke-width': 1.2 }));
    root.appendChild(line(x - stand, y + stand + 0.5, x + stand, y + stand + 0.5, { stroke: 'var(--accent-strong)', 'stroke-width': 1.4 }));
  }

  // The pushes. Always drawn ending on the shaft, from the side they come from.
  const shown = beam.pushes.filter((p) => p.kind === 'bearing' || Math.abs(p.f) > hardest * 0.005 || Math.abs(p.along) > hardest * 0.005);
  for (const up of [true, false]) {
    const row = shown.filter((p) => (p.f > hardest * 1e-6 || (p.kind === 'bearing' && Math.abs(p.f) <= hardest * 1e-6)) === up);
    const wide = small ? 30 : 92;
    const xs = spread(row.map((p) => px(p.z)), wide, small ? 16 : 50, W - (small ? 16 : 50));
    row.forEach((p, i) => {
      const x = px(p.z);
      const colour = p.kind === 'bearing' ? 'var(--accent-strong)' : 'var(--text)';
      const size = Math.abs(p.f) <= hardest * 1e-6 ? 0 : 14 + (longest - 14) * (Math.abs(p.f) / hardest);
      const tip = up ? axis + half + (p.kind === 'bearing' ? stand + 3 : 2) : axis - half - 2;
      const tail = tip + (up ? size : -size);
      const back = up ? 1 : -1;
      if (size) {
        root.appendChild(svg('path', {
          d: `M${x} ${tail}V${tip + back * 5}M${x - 4.5} ${tip + back * 8}L${x} ${tip}L${x + 4.5} ${tip + back * 8}`,
          stroke: colour, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }));
      }
      const named = p.kind === 'bearing' ? `F${p.n}` : '';
      const y = up ? axis + half + stand + longest + 14 : axis - half - longest - (small ? 6 : 19);
      if (Math.abs(xs[i] - x) > 8 && !small) root.appendChild(svg('path', { d: `M${x} ${tail}L${xs[i].toFixed(1)} ${up ? y - 11 : y + 17}`, stroke: 'var(--border-strong)', 'stroke-width': 1, fill: 'none' }));
      if (small) {
        if (named) root.appendChild(text(xs[i], up ? Math.min(H - 5, tail + 13) : tail - 5, named, { 'text-anchor': 'middle', 'font-weight': '600', fill: 'var(--text)' }));
        return;
      }
      root.append(
        text(xs[i], y, `${named ? `${named} · ` : ''}${fmtNum(Math.abs(p.f), 3)} N`, { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': '600', fill: 'var(--text)' }),
        text(xs[i], y + 13, p.kind === 'bearing' ? `${endMark(shaft, p.side)} ${{ bush: 'bush', motor: 'motor', slot: 'nut', bolt: 'nut', press: 'wall' }[p.in] ?? 'bearing'}` : nameOf(p.id), { 'text-anchor': 'middle', 'font-size': 10.5 }),
      );
    });
  }

  // Slanted teeth also push along the shaft, and the held bearing pushes back.
  if (!small) {
    for (const p of beam.pushes.filter((q) => Math.abs(q.along) > hardest * 0.005)) {
      const way = Math.sign(p.along);
      const x = px(p.z);
      root.append(
        svg('path', { d: `M${x - way * 12} ${axis}h${way * 22}m${-way * 6} -4l${way * 6} 4l${-way * 6} 4`, stroke: p.kind === 'bearing' ? 'var(--accent-strong)' : 'var(--text)', 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        text(x + way * 15, axis + 4, `${fmtNum(Math.abs(p.along), 3)} N`, { 'font-size': 10, 'text-anchor': way > 0 ? 'start' : 'end' }),
      );
    }
  }
  if (small) return { node: root };

  /* -- distances between the pushes, for anybody checking by hand ---------- */

  root.appendChild(text(10, 14, TURNED[beam.plane], { fill: 'var(--text-faint)' }));
  const places = [...new Set(beam.pushes.map((p) => Math.round(p.z * 1e4) / 1e4))];
  const ruler = floor + 12;
  let marks = '';
  places.forEach((z, i) => {
    marks += `M${px(z).toFixed(1)} ${ruler - 4}v8`;
    if (!i) return;
    const x0 = px(places[i - 1]);
    marks += `M${x0.toFixed(1)} ${ruler}H${px(z).toFixed(1)}`;
    if (px(z) - x0 > 28) root.appendChild(text((x0 + px(z)) / 2, ruler - 3, `${mm(z - places[i - 1])} mm`, { 'text-anchor': 'middle', 'font-size': 10 }));
  });
  root.appendChild(svg('path', { d: marks, stroke: 'var(--text-faint)', 'stroke-width': 0.8, fill: 'none' }));

  /* -- the three diagrams --------------------------------------------------- */

  const guides = svg('g', { stroke: 'var(--border)', 'stroke-width': 1, 'stroke-dasharray': '3 4' });
  for (const z of places) guides.appendChild(line(px(z), ruler + 6, px(z), H - 8, { stroke: null, 'stroke-width': null }));
  root.appendChild(guides);
  const readings = PLOTS.map(([key, title, unit], i) => {
    const { points, most, at } = beam.curves[key];
    const [top, bottom] = [beamH + rowH * i + 22, beamH + rowH * (i + 1) - 10];
    const [low, high] = [Math.min(0, ...points.map((p) => p.v)), Math.max(0, ...points.map((p) => p.v))];
    // Nothing going on is a flat line in the middle, not one blown up out of rounding.
    const span = high - low > 1e-6 ? high - low : 0;
    const py = (v) => (span ? top + ((high - v) / span) * (bottom - top) : (top + bottom) / 2);
    const d = points.map((p, j) => `${j ? 'L' : 'M'}${px(p.z).toFixed(1)} ${py(p.v).toFixed(1)}`).join('');
    root.append(
      svg('path', { d: `${d}L${px(beam.z1).toFixed(1)} ${py(0).toFixed(1)}H${px(beam.z0).toFixed(1)}Z`, fill: 'var(--accent)', opacity: '0.22' }),
      line(px(beam.z0), py(0), px(beam.z1), py(0)),
      svg('path', { d, fill: 'none', stroke: 'var(--accent-strong)', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      text(10, top - 9, title, { 'font-weight': '600', fill: 'var(--text)', 'font-size': 11.5 }),
    );
    if (span) root.appendChild(svg('circle', { cx: px(most.z).toFixed(1), cy: py(most.v).toFixed(1), r: 4, fill: 'var(--accent-strong)', stroke: 'var(--panel)', 'stroke-width': 2 }));
    const usual = span ? `most ${fmtNum(Math.abs(most.v), 3)} ${unit}` : `0 ${unit}`;
    const said = root.appendChild(text(W - 10, top - 9, usual, { 'text-anchor': 'end', fill: 'var(--text)' }));
    return { said, usual, at, unit, flat: !span };
  });
  if (!loaded) root.appendChild(text(W / 2, beamH + 4, 'Nothing is loading this shaft yet. Give it a torque.', { 'text-anchor': 'middle' }));
  else if (beam.across > hardest * 0.05) root.appendChild(text(W - 10, 14, `Up to ${fmtNum(beam.across, 2)} N across, not drawn`, { 'text-anchor': 'end', fill: 'var(--text-faint)' }));

  // Point anywhere along the shaft and read all three off at once.
  const cursor = root.appendChild(line(0, axis - half - 4, 0, H - 8, { stroke: 'var(--text-dim)', visibility: 'hidden' }));
  const point = (event) => {
    const ctm = root.getScreenCTM();
    if (!ctm) return;
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    const z = clamp((x - pad) / scale + from, beam.z0, beam.z1);
    cursor.setAttribute('visibility', 'visible');
    cursor.setAttribute('x1', px(z).toFixed(1));
    cursor.setAttribute('x2', px(z).toFixed(1));
    for (const r of readings) r.said.textContent = `${fmtNum(r.flat ? 0 : Math.abs(r.at(z)), 3)} ${r.unit} at ${mm(z - beam.z0)} mm`;
  };
  root.addEventListener('pointermove', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('pointerleave', () => {
    cursor.setAttribute('visibility', 'hidden');
    for (const r of readings) r.said.textContent = r.usual;
  });
  return { node: root };
}
