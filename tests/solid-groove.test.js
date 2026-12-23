// In a file of its own because it is the slowest: files run side by side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  gearSolid, tube, keySolid, bandSolid, block, circleLoop, volumeOf, stlBinary, twistAt,
} from '../js/solid.js';
import { gearGeometry, grooveOf } from '../js/gearmath.js';
import { pathRound, pointsOn } from '../js/loop.js';
import { sprocketGeometry } from '../js/sprocket.js';
import { gearOutline, rimRadius } from '../js/involute.js';
import { closed } from './closed.js';
import { boreOutline } from '../js/bore.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const area = (loop) => Math.abs(loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2);

const bores = {
  none: null,
  plain: boreOutline({ type: 'plain', diameter: 8 }),
  keyway: boreOutline({ type: 'keyway', diameter: 8 }),
  keyway2: boreOutline({ type: 'keyway2', diameter: 8 }),
  spline: boreOutline({ type: 'spline', diameter: 11, majorDiameter: 14, slotWidth: 3, count: 6 }),
};
const gear = (z, helix = 'spur', betaDeg = 0, extra = {}) => ({ ...gearGeometry({ m: 2, z, ...extra }), helix, betaDeg });

test('a groove round the middle keeps a gear closed and takes out what it should', () => {
  for (const z of [12, 24, 61]) for (const internal of [false, true]) for (const fine of [true, false]) {
    if (internal && z < 40) continue;
    const plain = { ...gear(z, 'double', 20, { internal }), mn: 2 };
    const solid = (x) => gearSolid(x, { width: 24, bore: internal ? null : bores.keyway, fine });
    const whole = volumeOf(solid(plain));
    for (const groove of ['square', 'vee']) for (const grooveW of [0, 3]) {
    const g = { ...plain, groove, grooveW };
    const cut = solid(g);
    closed(cut, `${z} ${groove} ${grooveW} ${internal ? 'ring' : ''}`);
    // The teeth are gone from the groove: all of them from a square one, about half from a V.
    const outline = gearOutline(g, fine ? { flankSteps: 14, tipSteps: 4, rootSteps: 6 } : { flankSteps: 6, tipSteps: 2, rootSteps: 3 });
    const teeth = Math.abs(area(outline) - Math.PI * g.rf ** 2) * grooveOf(g, 24).width;
    const gone = (whole - volumeOf(cut)) / teeth;
    if (groove === 'square') near(gone, 1, 0.12); else assert.ok(gone > 0.35 && gone < 0.75, `${gone}`);
    }
  }
});
