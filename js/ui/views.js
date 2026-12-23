/**
 * Two drawings of one thing, like the two people on a video call.
 *
 * One is big and gets worked in; the other sits small in the corner. Tap the
 * small one and they change places. It can be put away along the bottom edge
 * and pulled up again, or switched off altogether, and whichever is big is the
 * one that zooms.
 *
 * A tool hands over what it can draw, keyed by the names in js/views.js:
 *   { gears: { label, aspect, draw(room) }, box: {…}, solid: {…} }
 * where `room` is `{ width, height, small, canvas }` and `draw` returns
 * `{ node, apply?, camera? }`. Nothing here knows what is in the picture.
 */

import { el, icon } from './dom.js';
import { chipField } from './widgets.js';
import { pickViews, swapViews, showBig } from '../views.js';
import { keepSize } from './grips.js';

const ICONS = {
  down: ['M6 9l6 6 6-6'],
  up: ['M6 15l6-6 6 6'],
  zoomIn: ['M12 5v14', 'M5 12h14'],
  zoomOut: ['M5 12h14'],
  pause: ['M9 5v14', 'M15 5v14'],
  play: ['M7 4.5l12 7.5-12 7.5z'],
  home: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
  graph: ['M4 4v16h16', 'M7 15l4-5 3 3 6-7'],
};

const PAGE = { width: 860, height: 516 };
const BESIDE = { width: 580, height: 516 };
const ZOOM = { min: 0.5, max: 6 };

/** Where the page's drawing has been dragged to, in its own units. */
let pan = { of: '', x: 0, y: 0 };

/** @param {?{label, pressed, run}} graph a button for the diagrams, where a tool has them */
export function placeViews({ state, stage, update, drawing, tool }, views, graph = null) {
  const can = Object.keys(views);
  const { main, small } = pickViews(state.view, can);
  // The next one round, so with four of them every one gets its turn.
  const rest = can.filter((id) => id !== main);
  const third = rest.length > 1 ? rest[(rest.indexOf(small) + 1) % rest.length] : null;
  const { canvas } = drawing;
  const { inset } = state.view;
  const set = (patch) => update((draft) => Object.assign(draft.view, patch));

  // On the page they share a line when the big one is tall enough to leave the
  // room; a long, low drawing keeps the full width and the small one goes under.
  // On a phone the drawing is made for the phone: shrinking a wide one to fit
  // would shrink its lettering too.
  const across = stage.clientWidth - 32;
  const narrow = across > 0 && across < 640;
  const beside = !canvas && !narrow && small && inset === 'open' && views[main].aspect < 1.7;
  const page = narrow ? { width: Math.max(300, across), height: Math.max(280, across * 0.95) } : beside ? BESIDE : PAGE;
  const big = views[main].draw({ ...(canvas || page), small: false, canvas: !!canvas });
  if (!canvas && !beside && inset === 'open') big.node.style.flexBasis = '100%';
  stage.appendChild(big.node);
  if (!canvas) stage.appendChild(pageZoom({ state, set, node: big.node, camera: big.camera, of: `${tool}:${main}`, turns: typeof big.apply === 'function', graph }));

  let corner = null;
  if (small && inset === 'open') {
    const room = canvas
      ? { width: Math.min(260, canvas.width * 0.5), height: Math.max(110, Math.min(190, canvas.height * 0.26)) }
      : { width: 300, height: 180 };
    corner = views[small].draw({ ...room, small: true, canvas: !!canvas });
    // Never blown up past the size it was drawn for.
    const drawn = corner.node.viewBox?.baseVal.width;
    if (drawn) corner.node.style.maxWidth = `${Math.ceil(drawn)}px`;
    stage.appendChild(el('figure', { class: 'inset' }, [
      el('button', {
        class: 'inset__swap', type: 'button', 'data-field': 'view:swap',
        title: `Swap: make “${views[small].label}” the big one`,
        'aria-label': `Swap: make “${views[small].label}” the big one`,
        on: { click: () => set(swapViews(main, small)) },
      }, corner.node),
      el('figcaption', {}, [
        el('span', { text: views[small].caption || views[small].label }),
        third ? el('button', {
          class: 'inset__next', type: 'button', 'data-field': 'view:next', text: views[third].label,
          title: `Show “${views[third].label}” here instead`, on: { click: () => set({ main, small: third }) },
        }) : null,
        el('button', {
          class: 'inset__down', type: 'button', 'data-field': 'view:min',
          title: 'Put this away at the bottom', 'aria-label': 'Put this away at the bottom',
          on: { click: () => set({ inset: 'min' }) },
        }, icon(ICONS.down, { size: 16, strokeWidth: 2 })),
      ]),
    ]));
  } else if (small && inset === 'min') {
    stage.appendChild(el('button', {
      class: 'inset-tab', type: 'button', 'data-field': 'view:open',
      title: `Pull “${views[small].label}” back up`,
      on: { click: () => set({ inset: 'open' }) },
    }, [icon(ICONS.up, { size: 14, strokeWidth: 2.2 }), el('span', { text: views[small].label })]));
  }

  return { main, small, big, corner, apply: (...args) => { big.apply?.(...args); corner?.apply?.(...args); } };
}

/** The same choices as fields, for the View section. */
export function viewChips(state, update, views) {
  const can = Object.keys(views);
  const now = pickViews(state.view, can);
  const chips = (ids) => ids.map((id) => ({ value: id, label: views[id].label }));
  return [
    chipField('Big window', chips(can), now.main, (id) => update((draft) => Object.assign(draft.view, showBig(draft.view, id, can)))),
    can.length > 2 && state.view.inset !== 'off' ? chipField('In the small one', chips(can.filter((id) => id !== now.main)), now.small,
      (small) => update((draft) => Object.assign(draft.view, { main: now.main, small, inset: 'open' }))) : null,
    chipField('Small window', [
      { value: 'open', label: 'Show' }, { value: 'min', label: 'Put away' }, { value: 'off', label: 'Off' },
    ], state.view.inset, (inset) => update((draft) => { draft.view.inset = inset; }), {
      info: 'Tap the small window to make it the big one. Put away, it waits as a tab at the bottom.',
    }),
  ].filter(Boolean);
}

/** Zoom buttons for the page layout. Interactive has its own, in stage-ui.js. */
function pageZoom({ state, set, node, camera, of, turns, graph }) {
  if (pan.of !== of) pan = { of, x: 0, y: 0 };
  const zoom = state.view.zoom;
  const isSvg = node.namespaceURI === 'http://www.w3.org/2000/svg';
  const by = (factor) => {
    if (camera) camera.zoom(factor);
    else set({ zoom: Math.round(Math.min(ZOOM.max, Math.max(ZOOM.min, zoom * factor)) * 100) / 100 });
  };
  const home = () => { pan = { of, x: 0, y: 0 }; if (camera) camera.home(); else set({ zoom: 1 }); };

  if (isSvg) {
    node.dataset.home = node.getAttribute('viewBox');
    const [X, Y, W, H] = node.dataset.home.split(/\s+/).map(Number);
    const look = () => {
      const w = W / zoom;
      const h = H / zoom;
      const keep = (value, half) => Math.max(-half, Math.min(half, value));
      if (zoom > 1) { pan.x = keep(pan.x, (W - w) / 2); pan.y = keep(pan.y, (H - h) / 2); } else { pan.x = 0; pan.y = 0; }
      node.setAttribute('viewBox', `${(X + (W - w) / 2 + pan.x).toFixed(2)} ${(Y + (H - h) / 2 + pan.y).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
      keepSize(node, zoom);
    };
    look();
    if (zoom > 1) {
      node.classList.add('is-zoomed');
      node.addEventListener('pointerdown', (event) => {
        if (event.target.closest('[data-grip]')) return;
        const from = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y };
        const k = W / zoom / node.getBoundingClientRect().width;
        const move = (e) => { pan.x = from.px - (e.clientX - from.x) * k; pan.y = from.py - (e.clientY - from.y) * k; look(); };
        const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', stop);
      });
    }
  }

  const button = (which, label, run, key) => el('button', {
    class: 'view-tools__btn', type: 'button', title: label, 'aria-label': label, 'data-field': `view:${key}`, on: { click: run },
  }, icon(ICONS[which], { size: 16, strokeWidth: 2 }));
  const running = state.view.animate;
  return el('div', { class: 'view-tools', role: 'group', 'aria-label': 'Movement and zoom' }, [
    // Anything that moves has to have a stop beside it, at every level.
    turns ? button(running ? 'pause' : 'play', running ? 'Stop the gears' : 'Turn the gears', () => set({ animate: !running }), 'play') : null,
    button('zoomOut', 'Zoom out', () => by(1 / 1.3), 'zoom-out'),
    camera ? null : el('span', { class: 'view-tools__now', text: `${Math.round(zoom * 100)}%` }),
    button('zoomIn', 'Zoom in', () => by(1.3), 'zoom-in'),
    button('home', 'Show it all', home, 'zoom-home'),
    graph ? el('button', {
      class: 'view-tools__btn', type: 'button', title: graph.label, 'aria-label': graph.label, 'aria-pressed': String(graph.pressed), 'data-field': 'view:graph', on: { click: graph.run },
    }, icon(ICONS.graph, { size: 16, strokeWidth: 2 })) : null,
  ]);
}
