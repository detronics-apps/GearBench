/**
 * Things that happen and are gone: a gear dragged, a file saved, a link copied.
 * js/finds.js asks about them later, so they are written down as they occur.
 */

export const seen = new Set();
let tell = () => {};
export const onMoment = (fn) => { tell = fn; };

export function note(what) {
  if (seen.has(what)) return;
  seen.add(what);
  // After whatever is going on has finished, since this is often half way through an edit.
  setTimeout(tell);
}
