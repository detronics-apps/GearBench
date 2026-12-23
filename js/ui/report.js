/**
 * The report on paper: real pages of a fixed size, on screen as they will print.
 *
 * The browser makes the PDF (Print, then Save as PDF), so there is no library in
 * here. It cannot tell a page what number it got, though, so the pages are filled
 * here, one piece at a time, and the index is written once they are full.
 *
 * What the words say is up to js/report.js. The explanations at the back are the
 * very same ones as on screen.
 */

import { el, field } from './dom.js';
import { button, chipField, selectField, toggleField } from './widgets.js';
import { buildTrainScene, renderSingleGear, renderRack } from './gear-svg.js';
import { rackPanels } from './rack-panel.js';
import { shapePanels } from './shape-panel.js';
import { cornerPanels, conePanel } from './corner-panel.js';
import { wormPanels } from './worm-panel.js';
import { buildTopView } from './top-view.js';
import { buildShaftView } from './shaft-view.js';
import { buildForceView } from './force-view.js';
import { picture3d } from './view3d.js';
import { explainPanels, chainPanels, toothPanel, upkeepPanels } from './tools/train.js';
import { gearPanels } from './tools/gear.js';
import { shaftPanels } from './tools/shaft.js';
import { reportOf, atWork, gearSheets, mergeExplained, assumptionsOf, SCOPES, SYMBOLS, SOURCES } from '../report.js';
import { workOut } from '../bench.js';
import { partName, outputBody } from '../stages.js';
import { assemblyOf, reachOf } from '../assembly.js';
import { trainPhases } from '../phase.js';
import { boreOutline } from '../bore.js';
import { beamOf } from '../loads.js';
import { factorsOf } from '../strength.js';

/** As big as it will be on the page, in px, so the lettering of a drawing comes out at its own size. See css/report.css. */
const ROOM = { width: 656, small: false, canvas: false };
/** What was chosen last. Not worth saving, but worth surviving a second look. */
const chosen = { sums: true, name: '' };
let shown = null;

/**
 * @param {object} model a train
 * @param {{ id?: string, scopes?: string[], own?: boolean, version?: string, after?: Function }} options
 *   `own` is a shaft that is not in a train; `after` draws the screen again, because the 3D picture borrows its canvas.
 */
export function openReport(model, { id = null, scopes = Object.keys(SCOPES), own = false, name = 'Gearbox', after = () => {} } = {}) {
  closeReport();
  const work = { ...workOut(model), own };
  const gears = gearSheets(work);
  const known = gears.some((s) => s.ids.includes(id)) ? id : gears.find((s) => s.ids[0].startsWith(`${id}.`))?.ids[0] ?? gears[0].ids[0];
  const pick = { scope: scopes[0], id: known };
  const was = document.title;

  const pages = el('div', { class: 'report__pages' });
  const bar = el('div', { class: 'report__bar' });
  const root = el('div', { class: 'report', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Report' }, [bar, pages]);
  const fit = () => { pages.style.zoom = Math.min(1, (root.clientWidth - 16) / pages.firstChild?.offsetWidth || 1); };
  const onKey = (event) => { if (event.key === 'Escape') closeReport(); };

  const draw = () => {
    const title = chosen.name.trim() || name;
    bar.replaceChildren(
      el('div', { class: 'report__choices' }, [
        scopes.length > 1 ? chipField('What goes in it', scopes.map((value) => ({ value, label: SCOPES[value] })), pick.scope, (scope) => { pick.scope = scope; draw(); }) : null,
        pick.scope !== 'all' && gears.length > 1 ? selectField('Which gear', gears.flatMap((s) => s.ids.map((value, i) => ({ value, label: s.names[i] }))), pick.id, (value) => { pick.id = value; draw(); }) : null,
        field('Name on it', el('input', { class: 'input', type: 'text', maxlength: 80, value: chosen.name, placeholder: name, on: { change: (event) => { chosen.name = event.target.value; draw(); } } })),
        toggleField('Explanations and sums at the back', chosen.sums, (on) => { chosen.sums = on; draw(); }),
      ]),
      el('div', { class: 'report__do' }, [
        button('Save as PDF, or print', () => window.print(), { primary: true, key: 'report-print', title: 'In the window that opens, choose “Save as PDF” as the printer' }),
        el('button', { class: 'modal__close', type: 'button', 'aria-label': 'Close the report', title: 'Close', text: '×', on: { click: closeReport } }),
      ]),
      el('p', { class: 'report__hint', text: 'In the window that opens, choose “Save as PDF” as the printer. The pages are A4.' }),
    );
    pages.style.zoom = 1;
    fill(pages, work, { ...pick, title, sums: chosen.sums });
    document.title = title;
    fit();
    root.scrollTop = 0;
  };

  document.body.append(root);
  document.documentElement.dataset.print = 'report';
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', fit);
  shown = () => {
    root.remove();
    delete document.documentElement.dataset.print;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', fit);
    document.title = was;
    document.querySelector('[data-field="report"]')?.focus({ preventScroll: true });
  };
  draw();
  after();
  bar.querySelector('[data-field="report-print"]')?.focus();
}

export function closeReport() {
  shown?.();
  shown = null;
}

/* --------------------------------------------------------------- pages -- */

function fill(host, work, { scope, id, title, sums }) {
  host.replaceChildren();
  const report = reportOf(work, { scope, id });
  const papers = [];
  let paper = null;
  let chapter = null;

  const fresh = (keep = []) => {
    const body = el('div', { class: 'paper__body' }, keep);
    const nr = el('span');
    const node = el('section', { class: 'paper' }, [
      el('header', { class: 'paper__head' }, [el('span', { text: title }), el('span', { text: chapter?.title ?? '' })]),
      body,
      el('footer', { class: 'paper__foot' }, [el('span', { text: `Detronics Gear Bench ${window.GearBench?.APP_VERSION ?? ''} · ${new Date().toLocaleDateString()}` }), nr]),
    ]);
    host.append(node);
    paper = { node, body, nr };
    papers.push(paper);
  };
  const full = () => paper.body.scrollHeight > paper.body.clientHeight + 1;

  /** Put a piece on the page. What does not fit goes over to the next: whole, or a list in two parts. */
  const put = (piece) => {
    paper.body.append(piece);
    if (!full()) return;
    const rest = piece.cloneNode(true);
    const [here, there] = [piece, rest].map((p) => (p.matches('[data-rows]') ? p : p.querySelector('[data-rows]')));
    // A short list is not worth cutting in two.
    if (here && (here.children.length > 7 || !paper.body.querySelector(':scope > :not([data-keep])') || paper.body.firstChild === piece)) {
      there.replaceChildren();
      const all = [...here.children];
      while (full() && here.children.length) there.prepend(here.lastChild);
      // One line by itself at the foot of a page, or at the top of the next, is worse than a gap.
      if (here.children.length === 0 || (here.children.length < 2 && all.length > 2)) here.replaceChildren(...all);
      else {
        if (there.children.length === 1 && here.children.length > 2) there.prepend(here.lastChild);
        if (here.tagName === 'OL') there.start = here.start + here.children.length;
        fresh();
        put(rest);
        return;
      }
    }
    // A heading stays with what it is the heading of.
    const keep = [];
    piece.remove();
    while (paper.body.lastChild?.dataset?.keep) { keep.unshift(paper.body.lastChild); paper.body.lastChild.remove(); }
    if (!paper.body.childElementCount) { paper.body.append(...keep, piece); return; }   // it is alone and still too big
    fresh(keep);
    put(piece);
  };

  const index = [];
  const start = (to) => {
    chapter = to;
    fresh();
    paper.node.id = `report-${to.id}`;
    index.push({ ...to, page: papers.length });
    put(el('h1', { 'data-keep': 1, text: to.title }));
  };

  /* -- the front, and room for the index -- */
  let contents = null;
  if (report.front) {
    fresh();
    paper.node.classList.add('paper--front');
    paper.body.append(
      el('img', { class: 'paper__logo', src: 'assets/logo.png', alt: 'Detronics' }),
      el('h1', { class: 'paper__title', text: title }),
      drawing(work, { what: 'solid' }) ?? '',
      block(work, { kind: 'facts', rows: report.front.facts }),
      el('p', { class: 'paper__small', text: 'These numbers are good for comparing designs and for building models, tools and machines that cannot hurt anybody. A gearbox that people depend on needs a proper calculation.' }),
    );
    chapter = { title: 'Contents' };
    fresh();
    contents = papers.length;
  }

  // The index takes as many pages as it has lines for, and it has to be known before the rest is numbered.
  const back = sums ? [{ id: 'sums', title: 'Explanations and sums', level: 1 }, { id: 'signs', title: 'What the letters mean', level: 1 }, { id: 'sources', title: 'Where the sums come from', level: 1 }] : [];
  if (contents) {
    paper.body.append(el('h1', { 'data-keep': 1, text: 'Contents' }));
    put(el('ul', { class: 'toc', 'data-rows': 1 }, tocRows([...report.chapters, ...back]).map((row) => el('li', { class: `toc__row toc__row--${row.level}` }, [
      el('a', { href: `#report-${row.id}`, 'data-to': row.id, text: row.text }), el('span', { class: 'toc__dots' }), el('span', { class: 'toc__nr', text: '00' }),
    ]))));
  }

  /* -- the chapters -- */
  for (const c of report.chapters) {
    start(c);
    for (const b of c.blocks) { const node = block(work, b); if (node) put(node); }
  }

  /* -- the back -- */
  if (sums) {
    start(back[0]);
    put(el('p', { text: 'Every number in this report is worked out here, with the values of this design filled in. An explanation is printed once, with the sums of every part it goes for under it.' }));
    for (const spec of mergeExplained(explained(work, report, scope))) for (const piece of explanation(spec)) put(piece);
    start(back[1]);
    put(block(work, { kind: 'grid', columns: [{ key: 'sign', label: 'Letter' }, { key: 'means', label: 'What it is' }, { key: 'unit', label: 'In' }], rows: SYMBOLS }));
    start(back[2]);
    put(block(work, { kind: 'grid', columns: [{ key: 'what', label: 'What' }, { key: 'from', label: 'From' }], rows: SOURCES }));
    put(el('h2', { 'data-keep': 1, text: 'What is assumed' }));
    put(block(work, { kind: 'facts', rows: assumptionsOf(work.model) }));
    put(el('p', { text: 'The standards are followed for shapes and sizes. The strength sums are simpler than those in the standards, and leave out how accurately the parts are made and how evenly they are loaded.' }));
  }

  papers.forEach((p, i) => { p.nr.textContent = `Page ${i + 1} of ${papers.length}`; });
  for (const link of host.querySelectorAll('[data-to]')) {
    link.parentElement.lastChild.textContent = String(index.find((c) => c.id === link.dataset.to)?.page ?? '');
    // The address of the app holds shared designs, so a click here may not change it. In the PDF the link just works.
    link.addEventListener('click', (event) => { event.preventDefault(); document.getElementById(`report-${link.dataset.to}`)?.scrollIntoView(); });
  }
}

/** Gears and shafts each get a line of their own above them. */
function tocRows(chapters) {
  const rows = [];
  let group = null;
  for (const c of chapters) {
    const now = c.sheet || c.rack ? 'Gears' : c.shaft ? 'Shafts' : null;
    if (now && now !== group) rows.push({ id: c.id, level: 1, text: now });
    group = now;
    rows.push({ id: c.id, level: c.level, text: `${c.title}${c.also ? `, and ${c.also} the same` : ''}` });
  }
  return rows;
}

/* -------------------------------------------------------------- pieces -- */

function block(work, b) {
  switch (b.kind) {
    case 'head': return el('h2', { 'data-keep': 1, text: b.text });
    case 'text': return el('p', { text: b.text });
    case 'facts': return el('dl', { class: b.small ? 'paper__facts is-small' : 'paper__facts' }, b.rows.map(([label, value, from]) => el('div', {}, [el('dt', {}, [label, from ? el('small', { text: ` ${from}` }) : null]), el('dd', { text: String(value) })])));
    case 'steps': return el('ol', { class: 'paper__steps', 'data-rows': 1 }, b.lines.map((line) => el('li', { text: line })));
    case 'notes': return el('ul', { class: 'paper__notes', 'data-rows': 1 }, b.notes.map((n) => el('li', {}, [el('strong', { text: n.level === 'error' ? 'This stops it working. ' : 'Watch out. ' }), n.text])));
    case 'grid': return el('table', { class: 'paper__grid' }, [
      el('thead', {}, el('tr', {}, b.columns.map((c) => el('th', { class: c.num ? 'num' : null, text: c.label })))),
      el('tbody', { 'data-rows': 1 }, b.rows.map((row) => el('tr', {}, b.columns.map((c) => el('td', { class: c.num ? 'num' : null, text: String(row[c.key] ?? '') }))))),
    ]);
    case 'draw': return drawing(work, b);
    default: return null;
  }
}

function drawing(work, { what, id }) {
  const { model, layout, result, box, own } = work;
  const wrap = (node, extra = '') => el('figure', { class: `paper__draw paper__draw--${what}${extra}` }, node);
  if (what === 'solid') {
    const parts = assemblyOf(model, layout, box).filter((p) => p.kind !== 'box');
    const { url, width, height } = picture3d(parts, { of: 'train', bounds: reachOf(box) }) ?? {};
    return url ? wrap(el('img', { src: url, width, height, alt: 'The gearbox in 3D, without its walls' })) : null;
  }
  if (what === 'gears') {
    const scene = buildTrainScene(model, layout, result, { ...ROOM, height: 345, box, showBox: !box.open });
    scene.apply(trainPhases(model, layout, result.speeds, 0), result);
    return wrap(scene.svg);
  }
  if (what === 'box') return wrap(buildTopView(model, layout, box, { ...ROOM, height: 240, showLabels: true }).node);
  if (what === 'gear') {
    const { geometry, bore, features } = gearSheets(work).find((s) => s.ids.includes(id));
    return wrap(renderSingleGear(geometry, { width: 230, wide: 420, showCircles: !geometry.disc, boreProfile: bore ? boreOutline(bore, { steps: 40 }) : null, features }));
  }
  if (what === 'rack') return wrap(renderRack(box.racks.find((r) => r.id === id).place, { width: ROOM.width }));
  const shaft = box.shafts.find((s) => s.id === id);
  if (what === 'shaft') return wrap(buildShaftView(shaft, { ...ROOM, height: 290, wall: box.wall, dowels: box.dowels.filter((p) => p.shaftId === id && p.length) }).node);
  const beam = beamOf(shaft, atWork(work, shaft).loads);
  return beam ? wrap(buildForceView(shaft, beam, { ...ROOM, height: 400, nameOf: (gear) => partName(model, gear) }).node, own ? ' is-own' : '') : null;
}

/** Every explanation on screen that has to do with what is in this report. */
function explained(work, report, scope) {
  const { model, layout, result, box, strength, chains, upkeep, own } = work;
  const items = [];
  const put = (about, specs) => { for (const spec of specs) if (spec) items.push({ about, spec }); };
  if (scope === 'all') {
    const output = outputBody(model, result);
    for (const node of model.nodes) put(null, explainPanels(model, layout, result, output, box, strength, node, () => {}, []));
    for (const chain of chains) put(null, chainPanels(chain, result));
    for (const id of Object.keys(strength.gears)) put(null, [toothPanel(model, strength, id)]);
  }
  for (const { sheet, title } of report.chapters.filter((c) => c.sheet)) {
    const { geometry: g, ids } = sheet;
    if (scope !== 'all' && strength.gears[ids[0]]) put(null, [toothPanel(model, strength, ids[0])]);
    if (g.shape) put(null, shapePanels(model, layout, result, ids[0]));
    else if (g.worm || g.onWorm) put(null, wormPanels(model, result, box, ids[0]));
    else if (g.cone) put(null, model.nodes.length > 1 ? cornerPanels(model, result, strength, ids[0]) : [conePanel(g, title)]);
    else if (!g.sprocket && !g.pulley && !g.disc) put(title, gearPanels(g, { name: title, load: strength.gears[ids[0]]?.load ?? 0 }));
  }
  for (const { rack } of report.chapters.filter((c) => c.rack)) put(null, rackPanels(model, box, result, rack));
  for (const { shaft, title } of report.chapters.filter((c) => c.shaft)) {
    const { loads, duty } = atWork(work, shaft);
    put(title, shaftPanels({
      shaft, design: shaft.design, duty, own, limit: factorsOf(model).bend, beam: beamOf(shaft, loads), nameOf: (id) => partName(model, id),
    }));
  }
  if (scope === 'all') put(null, upkeepPanels(upkeep));
  return items;
}

function explanation({ title, plain, formula, worked, notes, visual }) {
  const many = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean);
  const sums = (text) => el('div', { class: 'paper__sums', 'data-rows': 1 }, text.split('\n').map((line) => el('div', { text: line || '\u00a0' })));
  return [
    el('h2', { 'data-keep': 1, text: title }),
    ...many(plain).map((text) => el('p', { text })),
    visual ?? null,
    formula ? el('div', { class: 'paper__formula' }, sums(formula)) : null,
    ...worked.flatMap(({ about, text }) => [about ? el('h3', { 'data-keep': 1, text: about }) : null, sums(text)]),
    ...many(notes).map((text) => el('p', { text })),
  ].filter(Boolean);
}
