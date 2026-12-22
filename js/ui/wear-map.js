/**
 * One chipped pinion tooth, and every wheel tooth it lands on.
 *
 * Two wheels side by side, after the same number of turns. Where the counts
 * divide, a handful of teeth take every blow; where they share no factor, all
 * of them take one each. That is the whole lesson, and it is far easier to see
 * than to read.
 */

import { el, svg } from './dom.js';
import { huntingOf, toothHits } from '../hunting.js';

function wheel(z1, z2, turns, worstOf) {
  const hits = toothHits(z1, z2, turns);
  const size = 150;
  const c = size / 2;
  const step = (2 * Math.PI) / z2;
  const at = (r, a) => `${(c + r * Math.sin(a)).toFixed(2)} ${(c - r * Math.cos(a)).toFixed(2)}`;
  const worst = Math.max(...hits);

  return el('figure', { class: 'wear' }, [
    svg('svg', {
      viewBox: `0 0 ${size} ${size}`, role: 'img',
      'aria-label': `${z1} driving ${z2}: ${hits.filter(Boolean).length} of ${z2} teeth hit, up to ${worst} times each`,
    }, [
      svg('circle', { cx: c, cy: c, r: 55, fill: 'var(--panel-2)', stroke: 'var(--border-strong)' }),
      ...hits.map((n, i) => svg('path', {
        d: `M ${at(55, (i - 0.27) * step)} L ${at(68, (i - 0.17) * step)} L ${at(68, (i + 0.17) * step)} L ${at(55, (i + 0.27) * step)} Z`,
        fill: n ? 'var(--danger)' : 'var(--panel-3)',
        // Pale for one knock, solid for the tooth that takes them all.
        'fill-opacity': n ? (0.3 + (0.7 * n) / worstOf).toFixed(2) : 1,
        stroke: n ? 'var(--danger)' : 'var(--border-strong)', 'stroke-width': 0.7,
      })),
      svg('text', {
        x: c, y: c + 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 650,
        fill: 'var(--text)', 'font-family': 'var(--font)',
      }, `${z1}:${z2}`),
    ]),
    el('figcaption', {
      text: `${hits.filter(Boolean).length} of ${z2} teeth hit, ${worst === 1 ? 'once each' : `up to ${worst} times each`}`,
    }),
  ]);
}

export function wearMaps(pairs, turns = 41) {
  const worst = Math.max(...pairs.flatMap(([a, b]) => toothHits(a, b, turns)));
  return el('div', { class: 'wear-row' }, pairs.map(([a, b]) => wheel(a, b, turns, worst)));
}

/** The lesson itself, shared by the gear train and the ratio solver. */
export function huntingPanel(z1, z2, { actions = [] } = {}) {
  const small = Math.min(z1, z2);
  const big = Math.max(z1, z2);
  const { hunting, divisor, partners } = huntingOf(small, big);
  const familiar = [[10, 40], [11, 41]];
  const own = familiar.some(([a, b]) => a === small && b === big) ? [] : [[small, big]];
  return {
    level: 'simple',
    title: 'Why engineers pick 11:41 instead of 10:40',
    plain: [
      'No gear is perfect. Say one tooth on the small gear has a tiny bump. With 10 teeth driving 40, the big gear divides exactly by the small one, so that bump lands on the same 4 teeth, turn after turn, until it damages them.',
      'With 11 driving 41 the turns never line up, so the bump lands on a different tooth each time. It visits all 41 before it meets the first one again, so the knocks are shared and the gears wear each other in smoothly. It is called a hunting tooth. The ratio hardly changes: 3.73 instead of 4.',
      'Below: the big gear after 41 turns of the small one. The redder a tooth, the more often it was hit.',
    ],
    visual: wearMaps([...familiar, ...own]),
    actions,
    formula: 'hunting  ⇔  the two tooth counts share no factor:  gcd(z₁, z₂) = 1\n\nteeth that one tooth ever meets = z₂ / gcd(z₁, z₂)',
    worked: [
      `${small} and ${big}: largest shared factor = ${divisor}`,
      `teeth ever met = ${big} / ${divisor} = ${partners}`,
      '',
      hunting ? 'A hunting pair: the wear goes all the way round.' : `Not a hunting pair: each small tooth keeps meeting the same ${partners}.`,
    ].join('\n'),
  };
}
