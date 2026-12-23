/**
 * Interactive: the drawing takes the screen and the controls come to it.
 *
 * One rule keeps this honest: **nothing exists only here.** A sheet is a section
 * of the ordinary sidebar, picked up out of the hidden sidebar and set down over
 * the drawing — the same element, the same fields, the same checks. So a control
 * added to a tool turns up here without anybody remembering to add it.
 *
 * Each tool says what can be tapped, in the `touch` part of what it returns:
 * the headline, the selected thing and its actions, what can be added, and what
 * can be removed. This file draws the buttons and handles the fingers.
 */

import { el, clear, icon as lineIcon } from './dom.js';
import { LEVELS, LEVEL_LABEL, LEVEL_HINT, READING, defaultLayout } from '../levels.js';
import { keepSize } from './grips.js';

const ICONS = {
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M4 7h16', 'M9 7V4.5h6V7', 'M6.5 7l1 12.5h9l1-12.5', 'M10 11v5.5', 'M14 11v5.5'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  zoomIn: ['M10.5 4.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12', 'M15 15l5 5', 'M10.5 8v5', 'M8 10.5h5'],
  zoomOut: ['M10.5 4.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12', 'M15 15l5 5', 'M8 10.5h5'],
  home: ['M4 11.5L12 5l8 6.5', 'M6.5 10v9h11v-9'],
  pan: ['M12 3v18', 'M3 12h18', 'M9 6l3-3 3 3', 'M9 18l3 3 3-3', 'M6 9l-3 3 3 3', 'M18 9l3 3-3 3'],
  play: ['M8 5.5v13l10-6.5z'],
  pause: ['M8.5 6v12', 'M15.5 6v12'],
  graph: ['M4 4v16h16', 'M7 15l4-5 3 3 6-7'],
  tools: ['M4.5 5h6v6h-6z', 'M13.5 5h6v6h-6z', 'M4.5 14h6v5h-6z', 'M13.5 14h6v5h-6z'],
};

const EDGE = 56;                 // what the round buttons take off each edge
const TAP_SLOP = 10;             // a finger is never quite still
const SPEEDS = [0.25, 0.5, 1, 2, 4];
const ZOOM = { min: 0.4, max: 12 };

const landscape = (w, h) => w > h;

/** Is the reader in this layout? Nothing is written down until they choose. */
export function interactiveOn(state) {
  if (READING.includes(state.tool)) return false;        // a page of reading has to scroll
  const layout = state.ui.layout ?? defaultLayout({
    coarse: matchMedia('(pointer: coarse)').matches,
    minSide: Math.min(window.screen.width, window.screen.height),
  });
  return layout === 'interactive';
}

export function createStageUi({ stage, sources, state, update, render, tools, menu }) {
  const node = el('div', { class: 'stage-ui' });
  const chrome = el('div', { class: 'stage-ui__chrome' });
  const sheetTitle = el('h2', { class: 'sheet__title' });
  const sheetBody = el('div', { class: 'sheet__body' });
  const sheet = el('dialog', { class: 'sheet', 'aria-label': 'Settings' }, [
    el('div', { class: 'sheet__head' }, [
      sheetTitle,
      el('button', { class: 'sheet__close', type: 'button', autofocus: true, 'aria-label': 'Close', title: 'Close', text: '✕', on: { click: () => openSheet(null) } }),
    ]),
    sheetBody,
  ]);
  node.append(chrome, sheet);

  let on = false;
  let open = null;               // which sheet, by section key
  let touch = null;
  let free = null;               // the part of the stage the drawing is centred in
  let panning = false;
  let camera = { zoom: 1, dx: 0, dy: 0 };
  let cameraTool = null;
  let pictured = null;
  let satellites = null;
  let said = null;

  /* -- the canvas ------------------------------------------------------- */

  /** The room a tool has to draw in, or null when this is the page layout. */
  function begin() {
    on = interactiveOn(state);
    document.documentElement.toggleAttribute('data-interactive', on);
    if (!on) { open = null; sheet.close(); clear(chrome); return null; }
    if (cameraTool !== state.tool) open = null;
    // A different picture starts from the whole of it.
    const picture = `${state.tool}:${state.view.main}`;
    if (pictured !== picture) { camera = { zoom: 1, dx: 0, dy: 0 }; pictured = picture; }
    cameraTool = state.tool;

    const w = Math.max(200, stage.clientWidth);
    const h = Math.max(200, stage.clientHeight);
    // The small window sits bottom right, so the big one is centred in what it leaves.
    const above = state.view.inset === 'open' && tools.find((t) => t.meta.id === state.tool)?.meta.views;
    const side = landscape(w, h);
    const right = side ? (above ? Math.min(260, w * 0.5) + EDGE : EDGE) : 8;
    const bottom = EDGE + (above && !side ? Math.min(h * 0.28, 200) + 40 : 0);
    free = { x: 8, y: EDGE, w: Math.max(120, w - 8 - right), h: Math.max(120, h - EDGE - bottom), stageW: w, stageH: h };
    return { width: free.w, height: free.h, full: { width: w, height: h } };
  }

  const drawing = () => stage.querySelector(':scope > svg');

  /** Point the drawing's viewBox at what the camera sees. */
  function look() {
    const picture = drawing();
    if (!picture) { place(); return; }
    if (!picture.dataset.home) picture.dataset.home = picture.getAttribute('viewBox');
    const [X, Y, W, H] = picture.dataset.home.split(/\s+/).map(Number);
    const fit = Math.min(1, free.w / W, free.h / H);
    const k = fit * camera.zoom;
    // At zoom 1 the drawing's middle is at the middle of the free area.
    const cx = X + W / 2 - (free.x + free.w / 2 - free.stageW / 2) / fit + camera.dx;
    const cy = Y + H / 2 - (free.y + free.h / 2 - free.stageH / 2) / fit + camera.dy;
    const w = free.stageW / k;
    const h = free.stageH / k;
    picture.setAttribute('viewBox', `${(cx - w / 2).toFixed(2)} ${(cy - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
    camera.k = k;
    keepSize(picture, k);
    place();
  }

  /** Zoom, keeping whatever is under (x, y) on the screen where it is. */
  function zoomAt(x, y, factor) {
    const box = stage.getBoundingClientRect();
    const zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, camera.zoom * factor));
    const before = camera.k;
    const after = (before * zoom) / camera.zoom;
    const fromMiddle = { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 };
    camera.dx += fromMiddle.x * (1 / before - 1 / after);
    camera.dy += fromMiddle.y * (1 / before - 1 / after);
    camera.zoom = zoom;
    look();
    say(`${Math.round(zoom * 100)}%`);
  }

  function zoomMiddle(factor) {
    const box = stage.getBoundingClientRect();
    zoomAt(box.left + box.width / 2, box.top + box.height / 2, factor);
  }

  function say(text) {
    said?.remove();
    said = el('div', { class: 'zoom-said', role: 'status', text });
    node.appendChild(said);
    const mine = said;
    setTimeout(() => mine.remove(), 900);
  }

  /**
   * Put the buttons for the selected thing just above it, and on the screen.
   * Never on top of anything else that can be tapped: a drawing marks its own
   * numbers and handles with `data-clear`, and the buttons step over those.
   */
  function place() {
    if (!satellites || !touch?.anchor?.isConnected) { if (satellites) satellites.hidden = true; return; }
    satellites.hidden = false;
    const host = node.getBoundingClientRect();
    const target = touch.anchor.getBoundingClientRect();
    const own = satellites.getBoundingClientRect();
    const clamp = (value, low, high) => Math.max(low, Math.min(Math.max(low, high), value));
    const x = clamp(target.left + target.width / 2 - host.left - own.width / 2, 0, host.width - own.width);
    const clear = [...(drawing()?.querySelectorAll('[data-clear]') ?? [])].map((n) => n.getBoundingClientRect())
      .map((r) => ({ top: r.top - host.top, bottom: r.bottom - host.top, left: r.left - host.left, right: r.right - host.left }))
      .filter((r) => r.right > x && r.left < x + own.width).sort((a, b) => b.top - a.top);
    let y = target.top - host.top - own.height - 6;
    for (const r of clear) if (y < r.bottom && y + own.height > r.top - 4) y = r.top - own.height - 6;
    // No room above: under whatever is in the way instead.
    if (y < 50) y = Math.max(50, ...clear.filter((r) => r.top < 50 + own.height && r.bottom > 50).map((r) => r.bottom + 4));
    y = clamp(y, 50, host.height - own.height - EDGE);
    satellites.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  /* -- the buttons ------------------------------------------------------ */

  const round = (icon, label, onClick, { pressed = null, extra = '', key = label } = {}) => el('button', {
    class: `corner__btn${extra}`, type: 'button', 'aria-label': label, title: label,
    'aria-pressed': pressed === null ? null : String(pressed), 'data-field': `corner:${key}`,
    on: { click: onClick },
  }, ICONS[icon] ? lineIcon(ICONS[icon], { size: 20, strokeWidth: 1.9 }) : icon);

  const popup = (icon, label, side, items, { title = null, key = label } = {}) => {
    const box = el('details', { class: `corner corner--${side}` }, [
      el('summary', { class: 'corner__btn', 'aria-label': label, title: label, 'data-field': `corner:${key}` },
        ICONS[icon] ? lineIcon(ICONS[icon], { size: 20, strokeWidth: 1.9 }) : icon),
      el('div', { class: 'corner__menu' }, [
        title ? el('p', { class: 'corner__title', text: title }) : null,
        ...items.filter(Boolean).map((item) => (item === '-' ? el('hr') : el('button', {
          class: `corner__item${item.current ? ' is-current' : ''}`, type: 'button',
          'data-field': `corner:${key}:${item.label}`,
          on: { click: () => { box.open = false; item.run(); } },
        }, [
          el('span', { class: 'corner__label', text: item.label }),
          item.note ? el('span', { class: 'corner__note', text: item.note }) : null,
        ]))),
      ]),
    ]);
    return box;
  };

  function sections() {
    return [...sources.sidebar.querySelectorAll(':scope > details.section')].map((s) => ({
      key: s.dataset.section, title: s.querySelector('.section__name').textContent,
    }));
  }

  function openSheet(key) {
    open = key;
    render();
  }

  /** After a tool has drawn itself: build the furniture and refill the sheet. */
  function paint(tool, nextTouch) {
    if (!on) return;
    touch = nextTouch || {};
    stage.toggleAttribute('data-pan', panning);
    const running = state.view.animate;
    const speed = state.view.speed;
    const troubles = sources.banners.querySelectorAll('.banner-danger, .banner-warn, .notices__item--error, .notices__item--warn').length;

    clear(chrome);
    satellites = touch.actions?.length ? el('div', { class: 'satellites', role: 'group', 'aria-label': 'For the selected part' },
      touch.actions.map((a) => el('button', {
        class: `satellite${a.sheet && a.sheet === open ? ' is-open' : ''}`, type: 'button', text: a.label,
        'data-field': `corner:sat:${a.sheet || a.label}`,
        on: { click: () => (a.sheet ? openSheet(a.sheet === open ? null : a.sheet) : a.run()) },
      }))) : null;

    chrome.append(...[
      el('div', { class: 'stage-ui__cluster stage-ui__cluster--tl' }, [
        popup(LEVEL_LABEL[state.ui.level][0], `Detail: ${LEVEL_LABEL[state.ui.level]}`, 'left', LEVELS.map((id) => ({
          label: LEVEL_LABEL[id], note: LEVEL_HINT[id], current: id === state.ui.level,
          run: () => update((draft) => { draft.ui.level = id; }),
        })), { title: 'How much to show', key: 'level' }),
        popup('tools', `Working on: ${tool.meta.label}`, 'left', tools.map((t) => ({
          label: t.meta.label, current: t === tool, run: () => update((draft) => { draft.tool = t.meta.id; }),
        })), { title: 'What to work on', key: 'tool' }),
        touch.adds?.length ? popup('plus', touch.addTitle || 'Add', 'left', touch.adds, { title: touch.addTitle, key: 'add' }) : null,
      ]),
      touch.remove ? el('div', { class: 'stage-ui__cluster stage-ui__cluster--tc' }, [
        round('trash', touch.remove.label, touch.remove.run, { extra: ' corner__btn--danger', key: 'remove' }),
      ]) : null,
      el('div', { class: 'stage-ui__cluster stage-ui__cluster--tr' }, [
        popup('menu', 'Everything else', 'right', [
          { label: 'Results and warnings', run: () => openSheet('results') },
          ...sections().map(({ key, title }) => ({ label: title, run: () => openSheet(key) })),
          { label: 'How this works', run: () => openSheet('explain') },
          '-',
          ...menu,
        ], { key: 'menu' }),
        round('close', 'Leave Interactive', () => update((draft) => { draft.ui.layout = 'page'; }), { key: 'leave' }),
      ]),
      el('div', { class: 'stage-ui__cluster stage-ui__cluster--br' }, [
        round('pan', 'Drag to move the view', () => { panning = !panning; render(); }, { pressed: panning, key: 'pan' }),
        round('zoomIn', 'Zoom in', () => (touch.camera ? touch.camera.zoom(1.3) : zoomMiddle(1.3))),
        round('zoomOut', 'Zoom out', () => (touch.camera ? touch.camera.zoom(1 / 1.3) : zoomMiddle(1 / 1.3))),
        round('home', 'Show it all', () => { camera = { zoom: 1, dx: 0, dy: 0 }; touch.camera?.home(); look(); }, { key: 'home' }),
        touch.graph ? round('graph', touch.graph.label, touch.graph.run, { pressed: touch.graph.pressed, key: 'graph' }) : null,
      ]),
      el('div', { class: 'stage-ui__cluster stage-ui__cluster--bl' }, [
        state.tool === 'gear' ? null : round(running ? 'pause' : 'play', running ? 'Pause' : 'Play', () => update((draft) => { draft.view.animate = !running; }), { key: 'play' }),
        state.tool === 'gear' ? null : round(`${speed}×`, 'Animation speed', () => update((draft) => {
          draft.view.speed = SPEEDS.find((s) => s > speed + 1e-9) ?? SPEEDS[0];
        }), { key: 'speed' }),
        el('button', {
          class: `headline${troubles ? ' headline--warn' : ''}`, type: 'button', 'data-field': 'corner:headline',
          title: 'Results and warnings', on: { click: () => openSheet(open === 'results' ? null : 'results') },
        }, [
          troubles ? el('span', { class: 'headline__count', text: `! ${troubles}`, 'aria-label': `${troubles} warnings` }) : null,
          el('span', { class: 'headline__text', text: touch.headline || '' }),
        ]),
      ]),
      satellites,
    ].filter(Boolean));

    fillSheet();
    look();
  }

  function fillSheet() {
    const same = sheet.dataset.key === open;
    const scroll = same ? sheetBody.scrollTop : 0;
    clear(sheetBody);
    if (!open) { sheet.close(); sheet.dataset.key = ''; return; }

    if (open === 'results') {
      sheetTitle.textContent = 'Results and warnings';
      sheetBody.append(
        el('div', { class: 'banners' }, [...sources.banners.childNodes]),
        el('div', { class: 'readout' }, [...sources.readout.childNodes]),
      );
    } else if (open === 'explain') {
      sheetTitle.textContent = 'How this works';
      sheetBody.append(...sources.explain.childNodes);
    } else {
      const from = sources.sidebar.querySelector(`details.section[data-section="${CSS.escape(open)}"]`);
      // Gone: a lower level hides it, or there is nothing left for it to be about.
      if (!from) { open = null; fillSheet(); return; }
      sheetTitle.replaceChildren(from.querySelector('.section__name').textContent, ...[from.querySelector('.section__title .info')].filter(Boolean));
      sheetBody.append(...from.querySelector('.section__body').childNodes);
    }
    sheet.dataset.key = open;
    if (!sheet.open) sheet.show();
    sheetBody.scrollTop = scroll;
  }

  /* -- fingers ---------------------------------------------------------- */

  const fingers = new Map();
  let pinch = null;
  let drag = null;
  let dragged = false;

  const span = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
  const middle = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // Capturing, so a second finger or the hand tool is dealt with before the
  // drawing under it hears that somebody wants to swing a gear.
  stage.addEventListener('pointerdown', (event) => {
    // The 3D view has fingers of its own.
    if (!on || event.target.closest('.inset, .inset-tab, canvas')) return;
    dragged = false;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      window.dispatchEvent(new Event('pointercancel'));       // let go of any gear
      pinch = { span: span([...fingers.values()]), at: middle([...fingers.values()]) };
      drag = null;
      event.stopPropagation();
      return;
    }
    // Only a handle moves anything. Everywhere else a drag moves the view.
    if (panning) event.stopPropagation();
    if (panning || !event.target.closest('[data-grip]')) drag = { x: event.clientX, y: event.clientY, moved: false };
  }, true);

  window.addEventListener('pointermove', (event) => {
    if (!on || !fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = [...fingers.values()];
    if (pinch && now.length === 2) {
      const at = middle(now);
      pan(at.x - pinch.at.x, at.y - pinch.at.y);
      if (pinch.span > 0) zoomAt(at.x, at.y, span(now) / pinch.span);
      pinch = { span: span(now), at };
    } else if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
      drag = { x: event.clientX, y: event.clientY, moved: true };
      dragged = true;
      pan(dx, dy);
      look();
    }
  });

  function pan(dx, dy) {
    camera.dx -= dx / camera.k;
    camera.dy -= dy / camera.k;
  }

  const lift = (event) => {
    if (event.pointerId === undefined) return;                 // our own, sent above
    fingers.delete(event.pointerId);
    if (fingers.size < 2) pinch = null;
    if (!fingers.size) drag = null;
  };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);

  // Letting go after moving the view is not a tap on whatever is under it.
  stage.addEventListener('click', (event) => {
    if (on && dragged) { dragged = false; event.stopPropagation(); }
  }, true);

  stage.addEventListener('wheel', (event) => {
    if (!on || event.target.closest('canvas')) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
    zoomAt(event.clientX, event.clientY, Math.exp(-Math.max(-200, Math.min(200, pixels)) * 0.0016));
  }, { passive: false });

  // One menu at a time, and a tap anywhere else puts it away.
  document.addEventListener('pointerdown', (event) => {
    for (const menuNode of node.querySelectorAll('details.corner[open]')) {
      if (!menuNode.contains(event.target)) menuNode.open = false;
    }
  }, true);
  document.addEventListener('keydown', (event) => {
    if (!on || event.key !== 'Escape' || document.querySelector('.modal-backdrop, .report')) return;
    const menuNode = node.querySelector('details.corner[open]');
    if (menuNode) menuNode.open = false;
    else if (open) openSheet(null);
  });

  // The canvas is cut to the stage, so a turned phone needs a new one.
  let size = '';
  let timer = null;
  new ResizeObserver(() => {
    const now = `${stage.clientWidth}x${stage.clientHeight}`;
    if (now === size) return;
    size = now;
    clearTimeout(timer);
    timer = setTimeout(() => { if (on || interactiveOn(state)) render(); }, 60);
  }).observe(stage);

  return { node, begin, paint, openSheet, isOn: () => on };
}
