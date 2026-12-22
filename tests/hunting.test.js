import test from 'node:test';
import assert from 'node:assert/strict';
import { huntingOf, toothHits, nearestHunting } from '../js/hunting.js';

const hit = (z1, z2, turns) => toothHits(z1, z2, turns).filter(Boolean).length;

test('10:40 hits the same four teeth for ever; 11:41 gets round all of them', () => {
  assert.deepEqual(toothHits(10, 40, 100).flatMap((n, i) => (n ? [i] : [])), [0, 10, 20, 30]);
  assert.equal(hit(11, 41, 41), 41);
  assert.equal(huntingOf(10, 40).partners, 4);
  assert.equal(huntingOf(11, 41).partners, 41);
  assert.ok(huntingOf(11, 41).hunting && !huntingOf(10, 40).hunting);
});

test('the formula agrees with counting, for every pair', () => {
  for (let a = 6; a < 40; a += 1) {
    for (let b = 6; b < 80; b += 1) {
      const { partners, turns } = huntingOf(a, b);
      assert.equal(hit(a, b, turns), partners, `${a}:${b}`);
      assert.equal(hit(a, b, turns * 3), partners, `${a}:${b} later`);
    }
  }
});

test('the suggested wheel really is a hunting one, and close by', () => {
  for (let a = 7; a < 60; a += 1) {
    const z = nearestHunting(a, 54);
    assert.ok(huntingOf(a, z).hunting && Math.abs(z - 54) <= 3, `${a}:${z}`);
  }
  assert.equal(nearestHunting(18, 54), 55);
});
