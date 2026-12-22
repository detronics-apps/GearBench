/**
 * A sheet of paper: the upkeep plan and the parts list on their own, without
 * the bench around them. It only exists while it is being printed.
 */

import { el } from './dom.js';
import { table } from './widgets.js';

/** @param {Array<{title, note?, columns, rows}>} blocks */
export function printTables(title, blocks) {
  const sheet = el('section', { class: 'sheet-print' }, [
    el('h1', { text: title }),
    el('p', { text: `Detronics Gear Bench · ${new Date().toLocaleDateString()}` }),
    ...blocks.flatMap((block) => [
      el('h2', { text: block.title }),
      table(block.columns, block.rows),
      block.note ? el('p', { class: 'sheet-print__note', text: block.note }) : null,
    ].filter(Boolean)),
  ]);
  document.body.append(sheet);
  document.documentElement.dataset.print = 'sheet';
  const done = () => { sheet.remove(); delete document.documentElement.dataset.print; };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}
