/**
 * The app shell: chrome, tool routing, rendering and the animation clock.
 *
 * There is one render path. Any edit calls `update`, which mutates the state
 * object, saves it and re-renders the current tool from scratch — no diffing,
 * no partial updates, nothing that can drift out of step with the state. The
 * only thing that does *not* go through it is the animation, which rewrites a
 * transform per gear per frame and touches nothing else.
 */

import { load, save, saveSoon, startOver, state, reset } from './state.js';
import { el, clear, toast, hideTooltip, icon } from './ui/dom.js';
import { capDiagramScale, dualLabel } from './ui/patterns.js';
import { configureSections, levelBar } from './ui/widgets.js';
import { createStageUi } from './ui/stage-ui.js';
import { copyLink, saveProject, openProject, printSheet } from './ui/export.js';
import { openModal, closeModal, docBody, quickStartBody } from './ui/modals.js';
import { LICENCE_DOC, PRIVACY_DOC, QUICK_START } from './legal.js';

import * as trainTool from './ui/tools/train.js';
import * as planetaryTool from './ui/tools/planetary.js';
import * as gearTool from './ui/tools/gear.js';
import * as shaftTool from './ui/tools/shaft.js';
import * as ratioTool from './ui/tools/ratio.js';
import * as guideTool from './ui/tools/guide.js';
import * as findTool from './ui/tools/find.js';
import { seen, onMoment } from './ui/moments.js';
import { FINDS, newlyFound } from './finds.js';
import { READING } from './levels.js';
import { solveTrain, outputOf } from './train.js';
import { followCopies } from './copies.js';
import { settleHalves } from './halves.js';
import { trainStrength } from './gearbox.js';

/** Bumped on every release. Read it before debugging anything: a stale cache
 *  serving yesterday's build has cost more time here than any actual bug. */
export const APP_VERSION = '2.16.0';

/*
 * Tab order tells the story: build a train, then design a gear for it and the
 * shaft that gear goes on, then the one arrangement that needs its own tool, then work backwards from a ratio.
 * Things to find and the guide are last, and separated, because they are about
 * the app rather than part of the job.
 */
const TOOLS = [trainTool, gearTool, shaftTool, planetaryTool, ratioTool, findTool, guideTool];

/** A rule is drawn before these tabs, blocking the bar into groups. */
const TAB_GROUP_BREAK = new Set(['find']);
const byId = Object.fromEntries(TOOLS.map((tool) => [tool.meta.id, tool]));

const dom = {};
let current = null;
let clock = { last: 0, seconds: 0, raf: 0 };

/* ---------------------------------------------------------------- theme -- */

function applyTheme() {
  if (state.theme === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', state.theme);
}

const THEME_ORDER = ['system', 'light', 'dark'];
const THEME_LABEL = { system: 'Auto', light: 'Light', dark: 'Dark' };
// Monochrome, state-bearing glyphs: the glyph itself reports the current theme
// and takes the palette text colour. Anything depicting an object gets an SVG.
const THEME_GLYPH = { system: '◐', light: '☀', dark: '☾' };

const nextTheme = () => update((draft) => {
  draft.theme = THEME_ORDER[(THEME_ORDER.indexOf(draft.theme) + 1) % THEME_ORDER.length];
});

/* ---------------------------------------------------------------- chrome -- */

/* A side-view cup. Never the emoji: it carries its own off-palette colours. */
const COFFEE_PATHS = [
  'M6.5 8 H15.5 V13 A4.5 4.5 0 0 1 6.5 13 Z',
  'M15.5 9.5 h1.8 a2.6 2.6 0 0 1 0 5.2 h-1.8',
  'M4 19.5 Q 11 21.8 18 19.5',
  'M9.3 5.2 q -1.4 -1.1 0 -2.2 q 1.4 -1.1 0 -2.2',
  'M12.7 5.2 q -1.4 -1.1 0 -2.2 q 1.4 -1.1 0 -2.2',
];

function buildHeader() {
  const themeButton = el('button', {
    class: 'btn btn-icon', type: 'button', id: 'theme-toggle',
    title: `Theme: ${THEME_LABEL[state.theme]} — click to change`,
    'aria-label': `Theme: ${THEME_LABEL[state.theme]} — click to change`,
    on: { click: () => nextTheme() },
  }, el('span', { 'aria-hidden': 'true', text: THEME_GLYPH[state.theme] }));
  dom.themeButton = themeButton;

  const coffee = el('a', {
    class: 'btn btn-icon',
    href: 'https://buymeacoffee.com/detronics',
    target: '_blank',
    rel: 'noopener noreferrer',
    title: 'Buy me a coffee (opens in a new tab)',
    'aria-label': 'Buy me a coffee (opens in a new tab)',
  }, icon(COFFEE_PATHS));

  return el('header', { class: 'app-header' }, [
    el('div', { class: 'brand' }, [
      // The logo is the home link: clicking the brand goes to the site.
      el('a', {
        class: 'brand__home',
        href: 'https://www.detronics.co.za/',
        target: '_blank',
        rel: 'noopener noreferrer',
        title: 'detronics.co.za (opens in a new tab)',
      }, el('img', { class: 'brand__logo', src: 'assets/logo.png', alt: 'Detronics' })),
      el('span', { class: 'brand__sep', 'aria-hidden': 'true' }),
      el('span', { class: 'brand__tool', text: 'Gear Bench' }),
    ]),
    // Only the three things you reach for while working: keep the project,
    // fetch a project, change the theme. Sharing and printing are things you
    // do when you have finished, so they live at the bottom with Reset, where
    // they cannot crowd the wordmark on a phone.
    el('div', { class: 'header-actions' }, [
      el('button', {
        class: 'btn', type: 'button', title: 'Save this bench as a file on your own machine',
        on: { click: () => saveProject('gear-bench') },
      }, dualLabel('Save project', 'Save')),
      el('button', {
        class: 'btn', type: 'button', title: 'Load a saved bench',
        on: { click: () => openProject(() => render()) },
      }, dualLabel('Load project', 'Load')),
      coffee,
      themeButton,
    ]),
  ]);
}

/*
 * Two rows. How much to show comes first, straight under the logo, because it
 * governs everything below it; then what you are working on.
 */
function buildBars() {
  dom.levels = el('div', { class: 'levelbar' });
  dom.tabs = el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Tools' });
  return [dom.levels, dom.tabs];
}

function renderTabs() {
  clear(dom.tabs);
  for (const tool of TOOLS) {
    if (TAB_GROUP_BREAK.has(tool.meta.id)) {
      dom.tabs.appendChild(el('span', { class: 'segmented__sep', 'aria-hidden': 'true' }));
    }
    dom.tabs.appendChild(el('button', {
      class: 'segmented__btn',
      type: 'button',
      role: 'tab',
      'data-field': `tab-${tool.meta.id}`,
      'aria-selected': String(tool.meta.id === state.tool),
      on: { click: () => update((draft) => { draft.tool = tool.meta.id; }) },
    }, [
      el('span', { class: 'tab-label tab-label--long', text: tool.meta.label }),
      el('span', { class: 'tab-label tab-label--short', text: tool.meta.short }),
    ]));
  }

  clear(dom.levels);
  dom.levels.append(...levelBar(
    state.ui.level,
    (level) => update((draft) => { draft.ui.level = level; }),
    () => update((draft) => {
      draft.ui.layout = 'interactive';
      // A page of reading has nothing to go full screen.
      if (READING.includes(draft.tool)) draft.tool = 'train';
    }),
  ));
}

/**
 * Tools legitimately pass null for a section or a tile that does not apply:
 * nothing is selected, or it is above the current detail level. Native
 * `append()` stringifies that null and drops the word "null" into the panel, so
 * it is filtered once here rather than at every call site.
 */
function skipNulls(node) {
  const native = node.append.bind(node);
  node.append = (...kids) => native(...kids.filter(Boolean));
}

function buildViewport() {
  dom.stage = el('div', { class: 'viewport__stage', id: 'stage' });
  // A press that travelled was a drag, whatever it ends on. It picks nothing and lets go of nothing.
  let from = null;
  dom.stage.addEventListener('pointerdown', (event) => { from = { x: event.clientX, y: event.clientY }; }, true);
  dom.stage.addEventListener('click', (event) => {
    // detail 0 is a click from the keyboard, which has no place.
    if (event.detail && from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) event.stopPropagation();
  }, true);
  // Click on nothing and nothing is selected: a clean drawing to look at.
  dom.stage.addEventListener('click', (event) => {
    if (!event.target.closest('button, canvas, .inset, .view-tools, [data-node], [data-shaft], [data-part], [data-box], [data-grip]')) current?.clear?.();
  });
  dom.readout = el('div', { class: 'readout', id: 'readout' });
  skipNulls(dom.readout);
  dom.banners = el('div', { class: 'banners', id: 'banners' });
  dom.explain = el('div', { class: 'explain-host', id: 'explain' });
  dom.stageUi = createStageUi({
    stage: dom.stage,
    sources: dom,
    state,
    update,
    render,
    tools: TOOLS,
    menu: [
      { label: 'Save project', run: () => saveProject('gear-bench') },
      { label: 'Load project', run: () => openProject(() => render()) },
      { label: 'Copy share link', run: () => copyLink() },
      { label: 'Change theme', run: () => nextTheme() },
      { label: 'Quick start', run: () => showQuickStart() },
    ],
  });
  dom.viewport = el('section', { class: 'viewport' }, [
    ...buildBars(),
    el('div', { class: 'stage-wrap' }, [dom.stage, dom.stageUi.node]),
    dom.readout, dom.banners, dom.explain,
  ]);
  return dom.viewport;
}

function buildFooter() {
  return el('footer', { class: 'app-footer' }, [
    el('span', { text: 'Everything runs in your browser. Nothing is uploaded, and the share link keeps its data in the URL fragment, which is never sent to a server.' }),
    el('nav', {}, [
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Share link',
        title: 'Copy a link that reopens this exact bench',
        on: { click: () => copyLink() },
      }),
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Print',
        title: 'Print the drawing, the numbers and the working',
        on: { click: () => printSheet() },
      }),
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Licence & terms',
        title: 'What you may do with this tool, and what it does not promise',
        on: { click: () => openModal(LICENCE_DOC.title, docBody(LICENCE_DOC)) },
      }),
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Imprint & privacy',
        title: 'Who made it, and what happens to your data',
        on: { click: () => openModal(PRIVACY_DOC.title, docBody(PRIVACY_DOC)) },
      }),
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Quick start',
        title: 'What this is and the first five things to do',
        on: { click: () => showQuickStart() },
      }),
      el('button', {
        class: 'btn btn-sm', type: 'button', text: 'Reset',
        title: 'Back to the default bench',
        on: {
          click: () => {
            reset();
            render();
            toast('Reset to the default bench');
          },
        },
      }),
      el('a', {
        class: 'linkish',
        href: 'https://buymeacoffee.com/detronics',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: 'Buy me a coffee',
      }),
      el('span', { class: 'muted', text: `v${APP_VERSION}` }),
    ]),
  ]);
}

/**
 * The quick start, which is also the first-run onboarding.
 *
 * Shown once, automatically, the first time the app is opened, and available
 * from the footer forever after — the same content at two moments, so nobody
 * has to remember what it said.
 */
function showQuickStart({ firstRun = false } = {}) {
  const dismiss = el('label', { class: 'field field--toggle' }, [
    el('input', {
      type: 'checkbox',
      checked: state.ui.quickStartSeen ? '' : null,
      on: {
        change: (event) => {
          state.ui.quickStartSeen = event.target.checked;
          saveSoon();
        },
      },
    }),
    el('span', { class: 'field__label field__label--inline', text: "Don't show this when I open the app" }),
  ]);

  openModal(QUICK_START.title, quickStartBody(QUICK_START, { extra: firstRun ? dismiss : null }), {
    actions: [
      el('button', {
        class: 'btn btn-primary', type: 'button', text: 'Start designing',
        on: { click: () => closeModal() },
      }),
    ],
  });
}

/* ---------------------------------------------------------------- render -- */

/**
 * Mutate the state and redraw. Everything the user does comes through here, so
 * there is exactly one place where the state and the screen are reconciled.
 */
export function update(mutate) {
  const { train } = state;
  mutate(state);
  // The one place every edit passes, so no edit has to know that some gears are the same, or that some take turns.
  if (state.train !== train) state.train = settleHalves(followCopies(train, state.train));
  saveSoon();
  render();
}

/*
 * Rebuilding the whole sidebar on every edit is what keeps the state and the
 * screen honest — but it also throws away everything the browser was holding
 * on the user's behalf: where the panel was scrolled to, which field had the
 * caret, where in that field the caret was.
 *
 * Losing those turns the tool into a form you fight. Type a speed four
 * sections down, press Enter, and the panel snaps back to the top with the
 * field you were using now off screen — which reads as "I cannot change this".
 * So they are captured before the teardown and put back afterwards.
 *
 * Controls carry a stable `data-field` name for exactly this.
 */
function captureFocus() {
  const active = document.activeElement;
  const key = active?.dataset?.field;
  return {
    sidebar: dom.sidebar?.scrollTop ?? 0,
    viewport: dom.viewport?.scrollTop ?? 0,
    key: key || null,
    start: key && active.selectionStart != null ? active.selectionStart : null,
    end: key && active.selectionEnd != null ? active.selectionEnd : null,
  };
}

function restoreFocus(snapshot) {
  if (dom.sidebar) dom.sidebar.scrollTop = snapshot.sidebar;
  if (dom.viewport) dom.viewport.scrollTop = snapshot.viewport;
  if (!snapshot.key) return;

  const target = document.querySelector(`[data-field="${CSS.escape(snapshot.key)}"]`);
  if (!target) return;
  target.focus({ preventScroll: true });
  if (snapshot.start != null && target.setSelectionRange) {
    try { target.setSelectionRange(snapshot.start, snapshot.end); } catch { /* not a text field */ }
  }
  // Focusing can nudge a scroll container even with preventScroll, so put the
  // scroll back after, not before.
  if (dom.sidebar) dom.sidebar.scrollTop = snapshot.sidebar;
  if (dom.viewport) dom.viewport.scrollTop = snapshot.viewport;
}

export function render() {
  const snapshot = captureFocus();
  hideTooltip();
  // Applied here rather than only at the toggle, so every route that can change
  // the theme — the button, opening a project, a share link — takes effect.
  applyTheme();
  document.documentElement.dataset.level = state.ui.level;
  renderTabs();
  // The guide switches the stage to a reading column; reset it so the next tool
  // gets the drawing canvas back.
  dom.stage.className = 'viewport__stage';
  clear(dom.stage);
  clear(dom.sidebar);
  clear(dom.readout);
  clear(dom.banners);
  clear(dom.explain);

  if (dom.themeButton) {
    const label = `Theme: ${THEME_LABEL[state.theme]} — click to change`;
    dom.themeButton.firstChild.textContent = THEME_GLYPH[state.theme];
    dom.themeButton.title = label;
    dom.themeButton.setAttribute('aria-label', label);
  }

  const tool = byId[state.tool] || TOOLS[0];
  const canvas = dom.stageUi.begin();
  current = tool.render({
    // How every drawing is drawn, whichever tool it belongs to. Full screen the
    // zoom belongs to the fingers; on the page js/ui/views.js does it.
    drawing: {
      canvas,
      showPitch: state.view.showPitch,
      showLabels: state.view.showLabels,
      showGrid: state.view.showGrid,
    },
    // Stretch the time so far, so that gears at a new speed go on from where they are.
    retime: (factor) => { clock.seconds *= factor; },
    // Move the picture on by so many seconds, playing or not.
    skip: (seconds) => { clock.seconds += seconds; current?.frame?.(clock.seconds); },
    openSheet: canvas ? dom.stageUi.openSheet : null,
    // The same section, wherever it is: in the sheet, or in the sidebar.
    openSection: canvas ? dom.stageUi.openSheet : (key) => {
      const section = dom.sidebar.querySelector(`details[data-section="${CSS.escape(key)}"]`);
      if (!section) return;
      // The others first: one that was just drawn open has yet to say so, and would close this again.
      for (const other of dom.sidebar.querySelectorAll('details.section[open]:not([data-locked="true"])')) other.open = other === section;
      section.open = true;
      section.scrollIntoView({ block: 'nearest' });
    },
    state,
    tool: tool.meta.id,
    stage: dom.stage,
    sidebar: dom.sidebar,
    readout: dom.readout,
    banners: dom.banners,
    explainHost: dom.explain,
    update,
  }) || null;

  // A warning may ask for something this level does not show. Say where it is.
  if (state.ui.level === 'simple' && dom.banners.querySelector('.banner-warn, .banner-danger, .notices__item--warn, .notices__item--error')) {
    dom.banners.append(el('p', { class: 'more-settings' }, [
      'Not on your screen? ',
      el('button', {
        class: 'linkish', type: 'button', text: 'Show the Advanced settings', 'data-field': 'show-advanced',
        on: { click: () => update((draft) => { draft.ui.level = 'advanced'; }) },
      }),
    ]));
  }

  // A drawing sized to its contents must never be magnified to fill the panel.
  // Called after the stage has been replaced, on every render — pitfalls.md #3.
  if (!canvas) capDiagramScale(dom.stage);
  dom.stageUi.paint(tool, current?.touch);

  restoreFocus(snapshot);

  // Draw frame zero, so a paused bench still shows its teeth in mesh.
  current?.frame?.(clock.seconds);
  startClock();
  lookForFinds();
}

/* ------------------------------------------------------- things to find -- */

/** Four times as long as a toast: it is there to be read. */
const CARD_MS = 10400;
let card = null;

/**
 * Has the reader just found something? Asked after every change and every noted
 * moment. One at a time: two cards at once and the second is never read, so the
 * next one waits until this one has gone.
 */
function lookForFinds() {
  if (card || FINDS.every((f) => state.ui.found[f.id])) return;
  const result = solveTrain(state.train);
  const [id] = newlyFound({
    state, model: state.train, result, strength: trainStrength(state.train, result), ratio: outputOf(result)?.ratio ?? null, events: [...seen],
  }, state.ui.found);
  if (!id) return;
  state.ui.found[id] = new Date().toISOString();
  save();
  if (state.tool === 'find') setTimeout(render); else renderTabs();

  let timer = 0;
  card = findTool.foundCard(FINDS.find((f) => f.id === id), {
    onOpen: () => update((draft) => { draft.tool = 'find'; }),
    onClose: () => { clearTimeout(timer); card = null; setTimeout(lookForFinds, 400); },
  });
  document.body.append(card.card);
  timer = setTimeout(card.shut, CARD_MS);
}
onMoment(lookForFinds);

/* ----------------------------------------------------------------- clock -- */

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function startClock() {
  cancelAnimationFrame(clock.raf);
  if (!current?.frame) return;
  // Someone who has asked their system not to animate things is not asking for
  // an exception here; the drawing still shows the mesh, it just holds still.
  if (!state.view.animate || reducedMotion()) return;

  clock.last = performance.now();
  const step = (now) => {
    const delta = Math.min(0.1, (now - clock.last) / 1000);
    clock.last = now;
    clock.seconds += delta * (state.view.speed || 1);
    current.frame(clock.seconds);
    clock.raf = requestAnimationFrame(step);
  };
  clock.raf = requestAnimationFrame(step);
}

// A tab in the background should not be burning a core on gears nobody is
// watching, and returning to it should not jump the animation forward.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelAnimationFrame(clock.raf);
  else startClock();
});

/* ------------------------------------------------------------------ init -- */

function init() {
  const trouble = load();
  applyTheme();

  // Which sidebar panels are open is remembered per tool, and remembered
  // between visits — but it is chrome, not design, so changing it never
  // triggers a re-render.
  configureSections({
    // One nobody has touched starts closed, unless nothing here has been touched
    // at all. Otherwise a section added in an update opens on top of the one the
    // reader left open, and the two close each other.
    get: (id) => state.ui.sections[`${state.tool}:${id}`]
      ?? (id === 'notices' || !Object.keys(state.ui.sections)
        .some((key) => key.startsWith(`${state.tool}:`) && !key.endsWith(':notices'))),
    set: (id, open) => { state.ui.sections[`${state.tool}:${id}`] = open; saveSoon(); },
    level: () => state.ui.level,
    locked: (id) => !!state.ui.locked[`${state.tool}:${id}`],
    setLocked: (id, value) => {
      if (value) state.ui.locked[`${state.tool}:${id}`] = true;
      else delete state.ui.locked[`${state.tool}:${id}`];
      // Saved at once rather than debounced: locking is a deliberate, rare
      // click, and it is often the last thing done before closing the tab.
      save();
    },
  });

  dom.sidebar = el('aside', { class: 'sidebar', id: 'sidebar', 'aria-label': 'Controls' });

  skipNulls(dom.sidebar);
  document.body.append(
    buildHeader(),
    el('main', { class: 'app-main' }, [buildViewport(), dom.sidebar]),
    buildFooter(),
  );

  // Whatever comes in is held to what can be drawn. If something gets past that
  // all the same, a blank page would come back on every visit, so step down:
  // the link, then the reader's own bench, then a new one.
  const attempts = [
    [() => {}, trouble],
    [() => load({ link: false }), 'That link could not be drawn, so your own bench is open instead.'],
    [startOver, 'Your saved bench could not be drawn, so this is a new one. The old one is still in this browser: write to us and we will help you get it out.'],
  ];
  for (const [step, message] of attempts) {
    try { step(); render(); if (message) toast(message); break; } catch (error) { console.error(error); }
  }
  save();

  // First run: tell the app's story before anything else is asked of them.
  if (!state.ui.quickStartSeen) {
    state.ui.quickStartSeen = true;
    save();
    showQuickStart({ firstRun: true });
  }

  // The share link has done its job once it has been read; leaving it in the
  // address bar means a later reload silently overrides the saved bench.
  if (location.hash.length > 1) history.replaceState(null, '', location.pathname + location.search);
}

init();

// Exposed for the in-browser verification pass: assert on real values rather
// than looking at a screenshot. `tick` drives one animation frame by hand, so
// the mesh can be checked at a given instant without waiting for the clock.
window.GearBench = {
  state, render, update, APP_VERSION,
  tick: (seconds) => current?.frame?.(seconds),
};
