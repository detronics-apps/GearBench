import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, INTERACTIVE, LAYOUTS, PHONE_SIDE, defaultLayout, levelReaches } from '../js/levels.js';
import { defaults, migrate, portable } from '../js/state.js';

test('a phone opens in Interactive, and nothing else does', () => {
  assert.equal(defaultLayout({ coarse: true, minSide: 375 }), 'interactive');
  assert.equal(defaultLayout({ coarse: true, minSide: PHONE_SIDE + 1 }), 'page', 'a tablet');
  assert.equal(defaultLayout({ coarse: false, minSide: 375 }), 'page', 'a narrow window');
  assert.equal(defaultLayout(), 'page');
});

test('Interactive is a layout, not a fourth level', () => {
  assert.ok(!LEVELS.includes(INTERACTIVE.id));
  assert.ok(LAYOUTS.includes(INTERACTIVE.id));
  assert.ok(levelReaches('expert', 'advanced') && !levelReaches('simple', 'advanced'));
});

test('the layout is kept on this device and never travels with a design', () => {
  assert.equal(defaults().ui.layout, null);
  assert.equal(migrate({ ui: { layout: 'interactive' } }).ui.layout, 'interactive');
  assert.equal(migrate({ ui: { layout: 'sideways' } }).ui.layout, null);
  const state = migrate({ ui: { layout: 'interactive', level: 'expert' } });
  assert.equal(portable(state).ui.layout, null);
  assert.equal(portable(state).ui.level, 'expert');
  assert.equal(state.ui.layout, 'interactive', 'the original is left alone');
});
