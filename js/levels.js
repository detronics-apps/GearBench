/**
 * How much to show, and in what shape. Pure.
 *
 * Two separate questions that share one row of chips. The *level* is how much
 * detail there is: Simple, Advanced or Expert. The *layout* is where it goes:
 * a page with a sidebar, or the drawing full screen with the controls on it.
 * Interactive is therefore not a fourth level — it can be used at all three.
 */

export const LEVELS = ['simple', 'advanced', 'expert'];

export const LEVEL_LABEL = { simple: 'Simple', advanced: 'Advanced', expert: 'Expert' };

export const LEVEL_HINT = {
  simple: 'Just what you need to get started and play.',
  advanced: 'More settings, finer control, and the numbers behind the result.',
  expert: 'Everything, including how the tool works and what it assumes.',
};

export const INTERACTIVE = {
  id: 'interactive',
  label: 'Interactive',
  hint: 'The drawing, full screen. Tap a gear to change it, + to add one. Made for a phone.',
};

export const LAYOUTS = ['page', 'interactive'];

/** Pages of reading. They scroll, so they are never full screen. */
export const READING = ['find', 'guide'];

/** A phone, held either way: nothing else is this narrow on its short side. */
export const PHONE_SIDE = 560;

/** What opens when nobody has chosen. Read every time, never written down. */
export const defaultLayout = ({ coarse = false, minSide = Infinity } = {}) =>
  (coarse && minSide <= PHONE_SIDE ? 'interactive' : 'page');

export const levelReaches = (level, need) =>
  LEVELS.indexOf(level) >= LEVELS.indexOf(need || 'simple');
