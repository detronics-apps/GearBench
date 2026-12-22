/**
 * Which drawing is big and which is small. Pure.
 *
 * The same three names mean the nearest thing each tool has: face on, from
 * above, and in 3D. So swapping on one tab leaves the next one the way you like
 * to work.
 */

export const VIEWS = ['gears', 'box', 'solid'];
export const INSETS = ['open', 'min', 'off'];

/** What to show, given what this tool can draw. `small` is null if there is only one. */
export function pickViews({ main, small } = {}, can = VIEWS) {
  const big = can.includes(main) ? main : can[0];
  const others = can.filter((id) => id !== big);
  return { main: big, small: others.includes(small) ? small : others[0] ?? null };
}

export const swapViews = (main, small) => ({ main: small, small: main });

/** Make one the big one. The one it pushes out goes in the corner. */
export function showBig(view, id, can = VIEWS) {
  const now = pickViews(view, can);
  return id === now.main ? now : { main: id, small: now.main };
}
