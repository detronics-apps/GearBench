import test from 'node:test';
import assert from 'node:assert/strict';

import { migrate, defaults, state, load, loadProject, readDesign, restoreKept, projectJson, startOver, STATE_VERSION } from '../js/state.js';
import { MAX_GEARS, MODEL_VERSION, PRESETS } from '../js/train.js';
import { workOut, scrambled } from './hostile.js';

/*
 * A share link can be typed by anybody and a project file can come from anywhere.
 * Whatever is in one, the app has to come up, and it must not cost the reader
 * the bench they had. Before 2.2.0 it could do neither: see CHANGELOG.
 */

const simple = () => JSON.parse(JSON.stringify({ version: STATE_VERSION, train: PRESETS.simple.build() }));
const HOSTILE = {
  'a billion teeth': (s) => { s.train.nodes[1].z = 1e9; },
  'half a tooth less than none': (s) => { s.train.nodes[1].z = -7.5; },
  'no end to a number': (s) => { s.train.nodes[1].z = '1e999'; s.train.defaults.m = '1e999'; },
  'teeth too small to see': (s) => { s.train.defaults.m = 1e-12; },
  'two gears that hang on each other': (s) => { s.train.nodes[0].parent = 'g2'; s.train.nodes[0].link = 'mesh'; },
  'a gear that hangs on itself': (s) => { s.train.nodes[1].parent = 'g2'; },
  'two gears of one name': (s) => { s.train.nodes[1].id = 'g1'; },
  'a gear whose name is a thing': (s) => { s.train.nodes[1].id = { a: 1 }; },
  'a label that is a thing': (s) => { s.train.nodes[1].name = { a: 1 }; },
  'a gear called __proto__': (s) => { s.train.nodes[1].id = '__proto__'; s.train.shafts = JSON.parse('{"__proto__":{"d":5}}'); },
  'thousands of gears': (s) => { for (let i = 3; i < 5000; i += 1) s.train.nodes.push({ id: `g${i}`, kind: 'gear', z: 20, parent: `g${i - 1}`, link: 'mesh' }); },
  'a hundred million planets': (s) => { s.train.nodes[1] = { id: 'p2', kind: 'planetary', zSun: 20, zPlanet: 20, planets: 1e8 }; },
  'a belt called constructor': (s) => { for (const n of s.train.nodes) n.belt = 'constructor'; s.train.nodes[1].link = 'belt'; },
  'a tensioner on nothing, with a gear on it': (s) => { s.train.nodes.push({ id: 'g3', kind: 'gear', z: 12, parent: 'g1', link: 'tension' }, { id: 'g4', kind: 'gear', z: 12, parent: 'g3', link: 'chain' }); },
  'numbers where a list belongs': (s) => { s.train.grounds = 5; s.train.shafts = 5; s.train.drives = 5; },
};

for (const [name, spoil] of Object.entries(HOSTILE)) {
  test(`${name} still opens as a bench that works`, () => {
    const bench = simple();
    spoil(bench);
    const { train } = workOut(bench);
    assert.ok(train.nodes.length >= 1 && train.nodes.length <= MAX_GEARS);
    for (const node of train.nodes) {
      assert.match(node.id, /^[a-z]+\d+$/i);
      assert.equal(typeof node.name, 'string');
      assert.ok(node.name.length <= 80);
    }
    assert.equal({}.d, undefined, 'and nothing leaked into every other object');
  });
}

test('neither does a design with any few of its values spoiled', () => {
  // Thousands more were run by hand; `scrambled(seed)` gives back the one that failed.
  for (let seed = 0; seed < 250; seed += 1) {
    try { workOut(scrambled(seed), { solids: seed % 25 === 0 }); } catch (error) { assert.fail(`scrambled(${seed}): ${error.stack}`); }
  }
});

test('the limits leave every design of our own exactly as it was', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    const bench = JSON.parse(JSON.stringify({ ...defaults(), train: preset.build() }));
    const once = migrate(bench);
    assert.deepEqual(JSON.parse(JSON.stringify(once.train.nodes)), bench.train.nodes, name);
    assert.deepEqual(migrate(JSON.parse(JSON.stringify(once))), once, name);
  }
});

test('a file from another program, without a design or from a newer version is refused in words', () => {
  assert.throws(() => readDesign({ app: 'physics-bench', state: simple() }), /another program/);
  for (const nothing of [null, 5, 'x', [], {}, { state: {} }, { train: { nodes: 'g1' } }]) assert.throws(() => readDesign(nothing), /no Gear Bench design/);
  assert.throws(() => readDesign({ ...simple(), version: STATE_VERSION + 1 }), /newer/);
  assert.throws(() => readDesign({ version: STATE_VERSION, train: { ...simple().train, version: MODEL_VERSION + 1 } }), /newer/);
  assert.ok(readDesign(simple()));
});

const own = () => { Object.assign(state, defaults()); state.train.nodes[0].name = 'Mine'; state.gear.z = 77; };

test('opening a file keeps the bench it replaces, and gives it back whole', () => {
  own();
  loadProject(JSON.stringify({ app: 'gear-bench', state: { ...defaults(), train: PRESETS.compound.build() } }));
  assert.equal(state.train.nodes.length, 4);
  assert.equal(state.gear.z, defaults().gear.z);
  assert.equal(state.kept.from, 'file');
  assert.equal(JSON.parse(projectJson()).state.kept, null, 'and it does not travel along in the next file');
  // Kept through a save and a reload.
  Object.assign(state, migrate(JSON.parse(JSON.stringify(state))));
  restoreKept(state);
  assert.equal(state.train.nodes[0].name, 'Mine');
  assert.equal(state.gear.z, 77);
  assert.equal(state.kept, null);
});

test('one file after another still gives back the first bench, not the file in between', () => {
  own();
  for (const preset of ['compound', 'ring']) loadProject(JSON.stringify({ ...defaults(), train: PRESETS[preset].build() }));
  restoreKept(state);
  assert.equal(state.train.nodes[0].name, 'Mine');
});

test('a file that cannot be read or drawn leaves everything as it was', () => {
  own();
  const before = JSON.stringify(state);
  assert.throws(() => loadProject('not json'), /could not be read/);
  assert.throws(() => loadProject('{"app":"other"}'), /another program/);
  let calls = 0;
  assert.throws(() => loadProject(JSON.stringify(simple()), () => { calls += 1; if (calls === 1) throw new Error('drawing'); }), /as it was/);
  assert.equal(calls, 2, 'the old bench was drawn again');
  assert.equal(JSON.stringify(state), before);
});

/** Just enough of a browser to open a link in. */
function visit(stored, hash) {
  const kept = new Map(stored ? [['gear-bench', JSON.stringify(stored)]] : []);
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  globalThis.location = { hash, origin: 'https://example.test', pathname: '/' };
  return kept;
}
const link = (bench) => `#${encodeURIComponent(JSON.stringify(bench))}`;

test('a share link stands in front of the bench you had, and never on top of it', () => {
  const mine = { ...defaults(), train: PRESETS.ring.build() };
  visit(mine, link({ ...defaults(), train: PRESETS.compound.build() }));
  assert.equal(load(), null);
  assert.equal(state.train.nodes.length, 4);
  assert.equal(state.kept.from, 'link');
  restoreKept(state);
  assert.deepEqual(state.train, migrate(mine).train);
  // Nothing to keep when there was nothing, or when it is the same bench.
  visit(null, link({ ...defaults(), train: PRESETS.compound.build() }));
  load();
  assert.equal(state.kept, null);
  visit(mine, link(mine));
  load();
  assert.equal(state.kept, null);
});

test('a damaged link opens your own bench and says so', () => {
  const mine = { ...defaults(), train: PRESETS.ring.build() };
  for (const hash of ['#%7B%22version', '#5', '#%E0%A4%A', link({ train: 5 }), link({ ...simple(), version: 99 })]) {
    visit(mine, hash);
    assert.equal(typeof load(), 'string', hash);
    assert.deepEqual(state.train, migrate(mine).train);
  }
});

test('starting over keeps what could not be shown', () => {
  const store = visit({ train: 'broken' }, '');
  startOver();
  assert.match(store.get('gear-bench-unreadable'), /broken/);
  assert.deepEqual(state, defaults());
  delete globalThis.localStorage;
  delete globalThis.location;
});
