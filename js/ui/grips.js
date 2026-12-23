/**
 * The handle that moves a gear, and the padlock that keeps it where it is.
 *
 * A gear used to move by dragging it, which meant a tap that slipped moved it
 * too. Now only the handle moves anything, and it stands beside the gear, on the
 * far side from the one it swings round, so it goes where your hand goes.
 *
 * Which gear that is, and whether it can move at all, is decided in js/layout.js.
 */

import { svg, LOCK_CLOSED, LOCK_OPEN } from './dom.js';
import { moveOf } from '../layout.js';

const MOVE = ['M12 3v18', 'M3 12h18', 'M9 6l3-3 3 3', 'M9 18l3 3 3-3', 'M6 9l-3 3 3 3', 'M18 9l3 3-3 3'];
const OUT = 26;           // from the rim to the middle of the handle, px
const APART = 44;         // so a finger can hit one and not the other

const icon = (paths, size) => svg('g', {
  transform: `translate(${-size / 2} ${-size / 2}) scale(${size / 24})`, fill: 'none', stroke: 'currentColor',
  'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
}, paths.map((d) => svg('path', { d })));

/** Things that keep their size while the drawing under them is zoomed by `k`. */
export function keepSize(picture, k) {
  for (const node of picture.querySelectorAll('[data-steady]')) {
    node.setAttribute('transform', `${node.dataset.steady} scale(${(1 / k).toFixed(4)})`);
  }
}
const steady = (x, y, attrs, children) => {
  const at = `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
  return svg('g', { ...attrs, 'data-steady': at, transform: at }, children);
};

/**
 * @param {object} scene from `buildTrainScene`
 * @returns {{node: SVGElement, move: ?object}} `move` is what the handle does
 */
export function buildGrips(scene, model, layout, selectedId, nameOf) {
  const node = svg('g', { class: 'grips' });
  const move = selectedId ? moveOf(model, selectedId) : null;
  const rim = (group) => Math.max(...[...group].map((id) => layout.radii[id] || 0)) * scene.scale;
  const at = (id) => ({ x: scene.px(layout.positions[id].x), y: scene.py(layout.positions[id].y) });

  if (move) {
    const here = at(selectedId);
    // A tensioner has nothing to swing round: its handle stands out from the chain.
    const dir = move.slide && Object.values(layout.loops).map((loop) => loop.tensioners[selectedId]).find(Boolean).dir;
    const there = dir ? { x: here.x - dir.x, y: here.y + dir.y } : move.away ? at(move.away) : { x: here.x, y: here.y + 1 };
    const far = Math.hypot(here.x - there.x, here.y - there.y) || 1;
    const [ux, uy] = [(here.x - there.x) / far, (here.y - there.y) / far];
    // The padlock goes beside the handle, below it where there is a below.
    const side = ux > 1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0) ? 1 : -1;
    const handle = [ux * OUT, uy * OUT];
    const lock = move.why ? handle : [handle[0] - uy * APART * side, handle[1] + ux * APART * side];
    const r = rim(move.group);
    const locked = move.why === 'locked';
    const grip = (kind, [x, y], paths, label, extra = {}) => svg('g', {
      class: `grip grip--${kind}`, 'data-grip': kind, 'data-field': `grip:${kind}`, 'data-clear': '',
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, role: 'button', tabindex: 0, 'aria-label': label, ...extra,
    }, [svg('title', {}, label), svg('circle', { r: 22, class: 'grip__reach' }), svg('circle', { r: 15, class: 'grip__face' }), icon(paths, 17)]);

    node.appendChild(steady(here.x + ux * r, here.y + uy * r, {}, [
      move.why ? null : grip('move', handle, MOVE, move.slide ? `Drag to slide ${nameOf(selectedId)} along, or push it in further` : `Drag to swing ${nameOf(selectedId)} round ${nameOf(move.pivot)}`),
      grip('lock', lock, locked ? LOCK_CLOSED : LOCK_OPEN, locked ? `Unlock ${nameOf(selectedId)}` : `Lock ${nameOf(selectedId)} where it is`, { 'aria-pressed': String(locked) }),
    ].filter(Boolean)));
  }

  // The other locked ones say so, small, on their rim.
  const said = new Set();
  for (const gear of model.nodes.filter((n) => n.locked && !move?.group.has(n.id))) {
    const { group } = moveOf(model, gear.id);
    if (said.has(gear.id)) continue;
    for (const id of group) said.add(id);
    const { x, y } = at(gear.id);
    const r = rim(group) * Math.SQRT1_2;
    node.appendChild(steady(x + r, y - r, { class: 'grip grip--badge' }, [svg('title', {}, `${nameOf(gear.id)} is locked`), svg('circle', { r: 9, class: 'grip__face' }), icon(LOCK_CLOSED, 11)]));
  }
  return { node, move };
}
