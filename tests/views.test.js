import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickViews, swapViews, showBig } from '../js/views.js';
import { migrate } from '../js/state.js';

test('a swap and a swap back is where you started, and the two are never the same', () => {
  const now = pickViews({ main: 'gears', small: 'box' });
  const swapped = swapViews(now.main, now.small);
  assert.deepEqual(swapped, { main: 'box', small: 'gears' });
  assert.deepEqual(swapViews(swapped.main, swapped.small), now);
  assert.deepEqual(pickViews({ main: 'box', small: 'box' }), { main: 'box', small: 'gears' });
});

test('a tool that can draw one thing has no small window', () => {
  assert.deepEqual(pickViews({ main: 'box', small: 'gears' }, ['gears']), { main: 'gears', small: null });
});

test('making another one big sends the old one to the corner', () => {
  assert.deepEqual(showBig({ main: 'gears', small: 'box' }, 'solid'), { main: 'solid', small: 'gears' });
  assert.deepEqual(showBig({ main: 'gears', small: 'solid' }, 'gears'), { main: 'gears', small: 'solid' });
});

test('an older save keeps the top view the way it was', () => {
  const pick = (view) => { const { main, small, inset } = migrate({ view }).view; return { main, small, inset }; };
  assert.deepEqual(pick({ topView: 'small' }), { main: 'gears', small: 'box', inset: 'open' });
  assert.deepEqual(pick({ topView: 'big' }), { main: 'box', small: 'gears', inset: 'open' });
  assert.deepEqual(pick({ topView: 'off' }), { main: 'gears', small: 'box', inset: 'off' });
  assert.deepEqual(pick({ main: 'nonsense', small: 7, inset: 'min' }), { main: 'gears', small: 'box', inset: 'min' });
});
