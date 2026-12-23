import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  LEVELS, INTERACTIVE, LAYOUTS, PHONE_SIDE, defaultLayout, levelReaches, SIMPLE, EXPERT, CONNECTS, sectionLevel,
} from '../js/levels.js';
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

/* ---- what each level shows: one list, so it cannot drift section by section ---- */

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const TOOL_FILES = readdirSync(new URL('../js/ui/tools/', import.meta.url)).map((f) => `js/ui/tools/${f}`);
const SECTIONS = [...TOOL_FILES, 'js/ui/rack-panel.js', 'js/ui/motor-panel.js', 'js/ui/swing-panel.js', 'js/ui/teeth-panel.js', 'js/ui/shape-panel.js'].flatMap((f) => [...read(f).matchAll(/key: '([a-z-]+)', group: '([a-z]+)'/g)].map((m) => `${m[2]}:${m[1]}`));
// One section is written once and used on two pages, which say where it goes.
for (const f of TOOL_FILES) for (const m of read(f).matchAll(/holesSection\(side, \{\s*group: '([a-z]+)'/g)) SECTIONS.push(`${m[1]}:holes`);

test('every section named in the lists is a real one', () => {
  const named = [SIMPLE, EXPERT].flatMap((list) => Object.entries(list).flatMap(([group, keys]) => keys.map((key) => `${group}:${key}`)));
  for (const id of [...named, ...Object.keys(CONNECTS)]) assert.ok(SECTIONS.includes(id), `there is no ${id}`);
});

test('a section nobody has thought about is Advanced', () => {
  assert.equal(sectionLevel('train', 'something-new'), 'advanced');
  assert.equal(sectionLevel('train', 'factors'), 'expert');
  assert.equal(sectionLevel('train', 'add'), 'simple');
  assert.equal(sectionLevel(null, 'notices'), 'simple');
});

test('Simple gets you from a start to a file, on every tab that makes something', () => {
  for (const group of ['train', 'gear', 'shaft', 'planetary']) assert.ok(SIMPLE[group].includes('export'), group);
  assert.ok(SIMPLE.train.includes('presets') && SIMPLE.ratio.includes('use'));
  for (const key of ['strength', 'geometry', 'drive', 'upkeep', 'parts', 'view', 'defaults']) assert.equal(sectionLevel('train', key), 'advanced', key);
});

test('no section says its own level, because the list does', () => {
  for (const file of TOOL_FILES) {
    for (const [line] of read(file).matchAll(/key: '[a-z-]+', group: '[a-z]+'[^}\n]*/g)) assert.doesNotMatch(line, /level:/, `${file}: ${line}`);
  }
});

test('the bench explains how its parts connect, in plain sentences', () => {
  for (const [id, text] of Object.entries(CONNECTS)) {
    assert.ok(text.length > 50 && text.length < 260, `${id}: ${text.length}`);
    assert.doesNotMatch(text, /\b(ISO|DIN|AGMA) ?\d/, id);
  }
  const builds = SECTIONS.filter((id) => ['train', 'shaft', 'gear', 'planetary'].includes(id.split(':')[0]));
  const silent = builds.filter((id) => !CONNECTS[id] && !/:(which|view|order|steps|dimensions|configurations|torque|export)$/.test(id));
  assert.deepEqual(silent, [], 'a section with nothing to say about the rest');
});

test('no sentence under a control at Simple, and all of them on paper', () => {
  assert.match(read('css/components.css'), /html\[data-level='simple'\] \.field__hint \{ display: none; \}/);
  assert.match(read('css/print.css'), /html\[data-level='simple'\] \.field__hint \{ display: block; \}/);
});

test('changing the level changes no number', () => {
  const state = migrate({ ...defaults(), ui: { level: 'expert' }, train: { ...defaults().train, factors: { margin: 2, idler: 0.5, twist: 20, bend: 40 } } });
  const simple = migrate({ ...JSON.parse(JSON.stringify(state)), ui: { ...state.ui, level: 'simple' } });
  assert.deepEqual(simple.train, state.train);
});
