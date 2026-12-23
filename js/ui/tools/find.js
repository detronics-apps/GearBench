/**
 * Things to find, and what engineers know.
 *
 * A page of its own beside the how-to, because somebody who has just found
 * something arrives from the card that said so, and somebody looking for what
 * is left is not looking for help. The lessons sit under it: the same idea, for
 * people who would rather be told.
 */

import { el, toast } from '../dom.js';
import { section, button } from '../widgets.js';
import { FINDS, FIND_GROUPS, findCount } from '../../finds.js';
import { LESSONS } from '../../lessons.js';
import { solveTrain, outputOf } from '../../train.js';
import { layoutTrain } from '../../layout.js';
import { gearboxOf, trainStrength } from '../../gearbox.js';
import { chainReport } from '../../chain.js';
import { state, restoreKept } from '../../state.js';

const count = () => { const { found, all } = findCount(state.ui.found); return `${found}/${all}`; };

// The count is on the label, because how much is left is the one question
// anybody has about a page like this.
export const meta = {
  id: 'find',
  get label() { return `Things to find (${count()})`; },
  get short() { return `Find ${count()}`; },
};

/** Which lessons are open. Not worth saving, but worth surviving a redraw. */
const open = new Set();

export function render({ stage, sidebar, update }) {
  stage.className = 'viewport__stage viewport__stage--text';
  const { found, all } = findCount(state.ui.found);
  const model = state.train;
  const layout = layoutTrain(model);
  const result = solveTrain(model);
  const box = gearboxOf(model, layout, result);
  const ctx = {
    model, layout, result, box, strength: trainStrength(model, result), ratio: outputOf(result)?.ratio ?? null,
    chains: model.nodes.filter((n) => n.link === 'chain').map((n) => chainReport(model, n, layout, result)),
  };
  const go = (tool) => () => update((draft) => { draft.tool = tool; });

  stage.append(el('div', { class: 'guide' }, [
    el('h1', { class: 'guide__title', text: 'Things to find' }),
    el('p', { text: 'Everything this bench does that you would never find from a label.' }),
    el('div', { class: 'btn-row' }, [
      button('← Back to the bench', go('train'), { small: true, key: 'find-back' }),
      button('How to use', go('guide'), { small: true, key: 'find-guide' }),
    ]),
    el('p', { class: 'muted', text: 'Each one turns up once, at the moment you do the thing, and says what you just found. Nothing is locked behind them and there is no score. The ones you have not found yet show a hint.' }),

    el('section', { class: 'found' }, [
      el('p', { class: 'found__count', text: `${found} of ${all} found` }),
      el('div', { class: 'found__bar', role: 'img', 'aria-label': `${found} of ${all} found` },
        el('div', { class: 'found__bar-fill', style: { width: `${Math.round((found / all) * 100)}%` } })),
      ...FIND_GROUPS.map((group) => el('div', {}, [
        el('h2', { class: 'guide__heading', text: group }),
        el('div', { class: 'found__grid' }, FINDS.filter((f) => f.group === group).map((f) => {
          const got = !!state.ui.found[f.id];
          return el('div', { class: `found__item${got ? ' is-found' : ''}` }, [
            el('h3', { class: 'found__name', text: got ? f.name : 'Not found yet' }),
            el('p', { class: 'found__text', text: got ? f.what : f.hint }),
          ]);
        })),
      ])),
    ]),

    el('h2', { class: 'guide__heading' }, [el('span', { text: 'What engineers know' }), el('span', { class: 'guide__count', text: String(LESSONS.length) })]),
    el('p', { class: 'muted', text: 'What you would do at first, what goes wrong, and what people who do this for a living do instead. The numbers come from your own train where they can.' }),
    state.kept ? keptRow(update) : null,
    el('div', {}, LESSONS.map((lesson) => lessonBlock(lesson, ctx, update))),
  ]));

  sidebar.append(section('What engineers know', [
    el('div', { class: 'link-list' }, LESSONS.map((lesson) => el('button', {
      class: 'linkish', type: 'button', text: lesson.title, 'data-field': `lesson-link:${lesson.id}`,
      on: { click: () => { const node = document.getElementById(`lesson-${lesson.id}`); node.open = true; node.scrollIntoView({ block: 'start' }); } },
    }))),
  ], { key: 'lessons', group: 'find' }));
  return null;
}

function lessonBlock(lesson, ctx, update) {
  const applied = lesson.apply?.(ctx.model);
  const run = lesson.go ? () => update((draft) => { draft.tool = lesson.go; })
    : lesson.example ? () => update((draft) => {
      draft.kept ??= { train: draft.train, selectedId: draft.selectedId };
      showTrain(draft, lesson.example(), lesson.selected, lesson.view, lesson.mark);
      toast('An example. Your own train is kept: Start from puts it back.');
    })
      : applied ? () => update((draft) => { showTrain(draft, applied.model, applied.selected, applied.view); toast('Done, on your own train.'); }) : null;
  const part = (label, text) => el('p', {}, [el('strong', { text: `${label} ` }), text]);

  return el('details', {
    class: 'explain', id: `lesson-${lesson.id}`, open: open.has(lesson.id) ? '' : null,
    on: { toggle: (event) => { if (event.target.isConnected) open[event.target.open ? 'add' : 'delete'](lesson.id); } },
  }, [
    el('summary', { text: lesson.title }),
    el('div', { class: 'explain__body' }, [
      part('At first.', lesson.start),
      part('What goes wrong.', lesson.wrong),
      part('What engineers do.', lesson.instead),
      el('pre', { class: 'explain__worked', text: lesson.numbers(ctx) }),
      run ? el('div', { class: 'btn-row' }, [button(lesson.label, run, { small: true, key: `lesson:${lesson.id}` })])
        : lesson.apply ? el('p', { class: 'muted', text: 'Your train is already like this, or it does not apply to it.' }) : null,
    ]),
  ]);
}

function showTrain(draft, train, selected = null, view = null, mark = null) {
  draft.train = train;
  draft.view.mark = mark;
  if (selected) draft.selectedId = selected;
  draft.gearOf = null;
  draft.shaftOf = null;
  if (view) draft.view = { ...draft.view, main: view, small: view === 'gears' ? 'box' : 'gears' };
  draft.tool = 'train';
}

/** The reader's own work, while an example, a link or a file stands in its place. */
export const keptRow = (update) => el('div', { class: 'btn-row' }, [
  button(`Put my own ${state.kept.from ? 'bench' : 'train'} back`, () => update((draft) => {
    const { train, selectedId } = draft.kept;
    restoreKept(draft);
    showTrain(draft, train, selectedId);
  }), { small: true, primary: true, key: 'kept-back' }),
  button('Keep this one', () => update((draft) => { draft.kept = null; }), { small: true, key: 'kept-drop', title: 'Forget what you had before this' }),
]);

/** "Found something": the name, the sentence, and a way to the page. */
export function foundCard(find, { onOpen, onClose }) {
  const shut = () => { card.remove(); onClose?.(); };
  const card = el('div', { class: 'unlock', role: 'status' }, [
    el('button', { class: 'unlock__body', type: 'button', title: 'See everything there is to find', on: { click: () => { shut(); onOpen(); } } }, [
      el('span', { class: 'unlock__eyebrow', text: 'Found something' }),
      el('span', { class: 'unlock__name', text: find.name }),
      el('span', { class: 'unlock__what', text: find.what }),
    ]),
    el('button', { class: 'unlock__close', type: 'button', 'aria-label': 'Close', title: 'Close', text: '✕', on: { click: shut } }),
  ]);
  return { card, shut };
}
