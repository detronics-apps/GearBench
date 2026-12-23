/**
 * What the teeth do to the shafts, and the shafts to their bearings. Pure.
 *
 * Meshing teeth push three ways at once: round (which is the useful one), apart,
 * and, if they are slanted, along the shaft. The shaft passes all of that on to
 * its bearings like a plank on two trestles, so the bearing nearer the gear
 * carries more. That is where bearing life comes from.
 *
 * Forces are in newtons on the shaft, x and y as in js/layout.js, z along it.
 */

import { nodeById, geometryOf, handOf, stepsFromInput, chainEnds, rowOf, bringsBack, wormPush } from './train.js';
import { torquesOf } from './stages.js';
import { tightRun } from './loop.js';
import { meshForces, FACTORS } from './strength.js';
import { rackForces } from './rack.js';
import { zAt } from './corner.js';

/** How much a belt or chain pulls its shafts together, for each newton it drives with. */
const PULL = { belt: 1.5, chain: 1.1 };

/**
 * Every push on every shaft.
 * `turn` is how hard it twists the shaft, N·m.
 * @returns {Object<string, Array<{gearId, z, fx, fy, fz, ux, uy, r, turn}>>} by shaft id
 */
export function shaftLoads(model, box, result) {
  const steps = stepsFromInput(model);
  const loads = Object.fromEntries(box.shafts.map((s) => [s.id, []]));
  const gearAt = (id) => box.gears.find((g) => g.id === id);
  const shaftFor = (id) => box.shafts.find((s) => s.gearIds.includes(id));
  // A gear that turns freely leans on the shaft but does not twist it.
  const twists = (id) => shaftFor(id).turning.includes(id);
  const body = (id) => result?.bodies.find((b) => b.id === id);

  // A tensioner feels the chain on both sides of it, so the more the chain bends
  // round it the harder it is pushed. On the loose run there is not much to feel.
  for (const loop of Object.values(box.loops ?? {})) {
    const node = nodeById(model, loop.id);
    const drives = Math.abs(body(loop.rear)?.torque ?? NaN) / gearAt(loop.rear).geometry.r * 1000;
    if (!Number.isFinite(drives)) continue;
    const tight = tightRun(model, node, result?.speeds);
    for (const t of Object.values(loop.tensioners)) {
      if (!t.bend) continue;
      const pull = (drives * (PULL[node.link] + (t.run === tight ? 1 : -1))) / 2;
      const gear = gearAt(t.id);
      loads[shaftFor(t.id).id].push({
        gearId: t.id, z: (gear.z0 + gear.z1) / 2, r: gear.geometry.r, ux: t.dir.x, uy: t.dir.y, fz: 0, turn: 0,
        fx: pull * (Math.cos(t.bend.out) - Math.cos(t.bend.into)), fy: pull * (Math.sin(t.bend.out) - Math.sin(t.bend.into)),
      });
    }
  }

  // Gears with missing teeth take turns, so two of them never push at the same time. What both of them
  // push gets the first. The ring that comes back pushes less than the gear in it does, and on the same shaft.
  for (const node of [...model.nodes.filter((n) => !bringsBack(model, n)), ...model.nodes.filter((n) => n.also).map((n) => ({ ...n, parent: n.also, second: true }))]) {
    const parent = node.parent && nodeById(model, node.parent);
    if (!parent || node.link === 'tension' || (node.link === 'shaft' && !node.second) || node.kind === 'planetary' || parent.kind === 'planetary') continue;
    const [a, b] = node.second ? [node, parent] : (steps[parent.id] ?? 0) <= (steps[node.id] ?? 0) ? chainEnds(model, node) : chainEnds(model, node).reverse();
    const [driver, follower] = [gearAt(a.id), gearAt(b.id)];
    const torque = Math.abs(body(b.id)?.torque ?? NaN);
    if (!Number.isFinite(torque) || !driver || !follower) continue;

    const away = Math.hypot(follower.x - driver.x, follower.y - driver.y) || 1;
    const ux = (follower.x - driver.x) / away;
    const uy = (follower.y - driver.y) / away;
    const push = (gear, fx, fy, fz, side, turn = (gear.geometry.r * side * (ux * fy - uy * fx)) / 1000 / (gear.geometry.shape?.peak ?? 1)) => loads[shaftFor(gear.id).id].push({
      gearId: gear.id, z: gear.rows[rowOf(model, node, gear.id)], fx, fy, fz, ux: ux * side, uy: uy * side, r: gear.geometry.r, turn: twists(gear.id) ? turn : 0,
    });

    if (PULL[node.link]) {
      const pull = (PULL[node.link] * 2000 * torque) / follower.geometry.d;
      // The pull is taken along the line between the shafts, so the twist has to be said.
      const way = (id) => Math.sign(body(id)?.rpm || 1);
      push(follower, -ux * pull, -uy * pull, 0, -1, way(b.id) * torque);
      push(driver, ux * pull, uy * pull, 0, 1, (-way(a.id) * torque * driver.geometry.r) / follower.geometry.r);
      continue;
    }

    const spec = geometryOf(model, b);
    const spin = Math.sign(body(a.id)?.rpm || 1);
    if (node.link === 'bevel') {
      // Laid flat the two push each other like any pair does, sideways and round. And both are pushed along their shafts, away from the crossing.
      for (const [gear, side, way] of [[follower, -1, 1], [driver, 1, -1]]) {
        const { cone, tip } = gear.geometry;
        const at = meshForces(gear.geometry, gear === follower ? torque : (torque * driver.geometry.z) / follower.geometry.z);
        const [fx, fy] = [way * (-uy * spin * at.tangential + ux * at.radial), way * (ux * spin * at.tangential + uy * at.radial)];
        loads[shaftFor(gear.id).id].push({
          gearId: gear.id, z: zAt(gear, cone.mean.a), r: cone.mean.r, fx, fy, fz: -tip * at.axial, ux: ux * side, uy: uy * side,
          turn: twists(gear.id) ? (cone.mean.r * side * (ux * fy - uy * fx)) / 1000 : 0,
        });
      }
      continue;
    }
    if (node.link === 'worm') {
      // In the flat drawing as well, the one is pushed round by what pushes the other along.
      const [worm, wheel] = [gearAt(node.parent), gearAt(node.id)];
      const forces = wormPush(model, node, result);
      const way = result.worms[node.id].backwards ? -1 : 1;
      const [turnsWorm, turnsWheel] = [worm, wheel].map((g) => Math.sign(body(g.id)?.rpm || 1) * way);
      const [ex, ey] = [(wheel.x - worm.x) / away, (wheel.y - worm.y) / away];
      for (const [gear, { tangential, radial, axial }, side, round, fz] of [[worm, forces.worm, 1, -turnsWorm, -turnsWheel], [wheel, forces.wheel, -1, -turnsWheel, turnsWorm]]) {
        const [fx, fy] = [-ey * round * tangential - ex * side * radial, ex * round * tangential - ey * side * radial];
        loads[shaftFor(gear.id).id].push({
          gearId: gear.id, z: (gear.z0 + gear.z1) / 2, r: gear.geometry.r, fx, fy, fz: fz * axial, ux: ex * side, uy: ey * side,
          turn: twists(gear.id) ? (gear.geometry.r * side * (ex * fy - ey * fx)) / 1000 : 0,
        });
      }
      continue;
    }
    const { tangential, radial, axial } = meshForces(spec, torque);
    const internal = driver.internal || follower.internal;
    // Where they touch, seen from the driver: towards the follower, unless the
    // driver is the ring, or the pinion sits inside one, on the far side of it.
    const out = driver.internal || !internal ? 1 : -1;
    // The driver's rim moves this way at that point, and pushes the follower along.
    const tx = -uy * spin * out;
    const ty = ux * spin * out;
    // Teeth force two gears apart. A pinion in a ring is pushed to the middle of it.
    const apart = internal ? -1 : 1;
    const fx = tx * tangential + ux * radial * apart;
    const fy = ty * tangential + uy * radial * apart;
    const along = axial * spin * handOf(model, a);
    if (!node.second || driver.internal) push(follower, fx, fy, -along, internal ? (follower.internal ? -1 : 1) : -1);
    if (!node.second || !driver.internal) push(driver, -fx, -fy, along, out);
  }

  // A rack pushes back at its gear the way a mating gear would, but it has no shaft of its own to push on.
  const forces = rackForces(model, result);
  for (const { id, parent, place } of box.racks ?? []) {
    const gear = gearAt(parent);
    if (!gear || !Number.isFinite(forces[id])) continue;
    const torque = (forces[id] * gear.geometry.r) / 1000;
    const { tangential, radial, axial } = meshForces(gear.geometry, torque);
    const spin = Math.sign(body(parent)?.rpm || 1);
    const { dir, along } = place;
    loads[shaftFor(parent).id].push({
      gearId: parent, z: gear.rows[0], r: gear.geometry.r, ux: dir.x, uy: dir.y, turn: twists(parent) ? -spin * torque : 0,
      fx: -along.x * spin * tangential - dir.x * radial, fy: -along.y * spin * tangential - dir.y * radial, fz: axial * spin * handOf(model, gear.node),
    });
  }

  // The planets push from all round, so in the middle of a set nothing is left of it but the twist.
  for (const gear of box.gears.filter((g) => g.set && shaftFor(g.id))) {
    const turn = torquesOf(model, nodeById(model, gear.set), result)?.[gear.member];
    const { id, design } = shaftFor(gear.id);
    if (Number.isFinite(turn)) loads[id].push({ gearId: gear.id, z: Math.min(design.z1, Math.max(design.z0, (gear.z0 + gear.z1) / 2)), fx: 0, fy: 0, fz: 0, ux: 1, uy: 0, r: gear.r, turn: -turn });
  }
  return loads;
}

/**
 * The same for a shaft designed on its own, where nobody has said what its gears
 * mesh with. Each one is taken to pass on the whole torque, all pushing the same
 * way, which is as bad as it gets.
 */
export function assumedLoads(model, box, shaft) {
  const torque = shaft.torque || 0;
  const gears = shaft.gearIds.map((id) => box.gears.find((g) => g.id === id)).filter((g) => g.geometry && torque).sort((a, b) => a.z0 - b.z0);
  // The torque goes in at the end that sticks out and is carried to the far gear.
  const held = gears.filter((g) => shaft.turning.includes(g.id));
  const last = held.length - 1;
  const turn = (i) => i >= 0 && (shaft.exit === 'none' ? (last > 0 ? { 0: torque, [last]: -torque }[i] : 0) : i === (shaft.exit === 'bottom' ? 0 : last) ? torque : 0) || 0;
  return gears.map((gear) => {
    const { tangential, radial, axial } = meshForces(gear.geometry, torque);
    return {
      gearId: gear.id, z: (gear.z0 + gear.z1) / 2, r: gear.geometry.r, ux: 1, uy: 0,
      fx: -radial, fy: tangential, fz: axial * handOf(model, gear.node), turn: turn(held.indexOf(gear)) || 0,
    };
  });
}

/**
 * How the bearings share it, and where the shaft bends most.
 *
 * With one bearing there is nothing to share: it holds the shaft like a flagpole,
 * so it takes all the bending as well, and that is where the shaft bends most.
 */
export function shaftStatics(shaft, loads) {
  const at = shaft.bearings.map((b) => ({ side: b.side, z: (b.z0 + b.z1) / 2, fx: 0, fy: 0 }));
  if (!at.length) return null;
  const axial = loads.reduce((sum, l) => sum + l.fz, 0);
  if (at.length === 1) {
    for (const l of loads) { at[0].fx -= l.fx; at[0].fy -= l.fy; }
  } else {
    const [a, b] = at;
    const span = b.z - a.z;
    for (const l of loads) {
      const t = (l.z - a.z) / span;
      // A sideways push at the rim also tips the shaft over.
      const tip = (l.r * l.fz) / span;
      b.fx += -l.fx * t + tip * l.ux;
      b.fy += -l.fy * t + tip * l.uy;
      a.fx += -l.fx * (1 - t) - tip * l.ux;
      a.fy += -l.fy * (1 - t) - tip * l.uy;
    }
  }
  const forces = [...at, ...loads];
  const sum = (z) => {
    let mx = 0;
    let my = 0;
    for (const f of forces) if (f.z < z) { mx += f.fx * (z - f.z); my += f.fy * (z - f.z); }
    for (const l of loads) if (l.z < z) { mx += l.r * l.fz * l.ux; my += l.r * l.fz * l.uy; }
    return [mx, my];
  };
  // Past the last push nothing bends. Two bearings see to that by themselves.
  const rest = at.length === 1 ? sum(Math.max(...forces.map((f) => f.z)) + 1) : [0, 0];
  const bendAt = (z) => sum(z).map((m, i) => (z > at[0].z ? m - rest[i] : m));
  const bend = (z) => Math.hypot(...bendAt(z)) / 1000;
  // Just before and just after each push, because that is where the corners are.
  const places = forces.flatMap((f) => [f.z - 1e-6, f.z + 1e-6]);
  const worst = places.map((z) => ({ z, moment: bend(z) })).sort((p, q) => q.moment - p.moment)[0];
  return {
    bearings: at.map((b) => ({ ...b, radial: Math.hypot(b.fx, b.fy) })),
    axial: Math.abs(axial),
    push: axial,
    moment: worst?.moment ?? 0,
    momentZ: worst?.z ?? null,
    momentAt: bend,
    bendAt,
    single: at.length === 1,
  };
}

/** Which side to look at the forces from. */
export const PLANES = { worst: 'Where it bends most', up: 'Up and down', side: 'Sideways' };

/**
 * The shaft as a beam: every push on it seen from one side, and the shear, the
 * bending and the twist that follow. The drawing in any handbook.
 *
 * Pushes come from all round, and a picture has one up and down. `worst` turns
 * the shaft until the plane it bends most in is the picture, with the hardest
 * push pointing down. What goes across the picture is left out, and `across`
 * says how much that is.
 *
 * @returns {?object} null for a shaft with nothing to rest on. Pushes in N,
 *          upwards positive; `along` is the push along the shaft; z in mm.
 */
export function beamOf(shaft, loads, plane = 'worst') {
  const statics = shaftStatics(shaft, loads);
  if (!statics) return null;
  let [ux, uy] = plane === 'side' ? [1, 0] : [0, 1];
  if (plane === 'worst' && statics.moment > 0) {
    const m = statics.bendAt(statics.momentZ);
    const size = Math.hypot(...m);
    [ux, uy] = m.map((v) => v / size);
    const hardest = loads.map((l) => l.fx * ux + l.fy * uy).sort((a, b) => Math.abs(b) - Math.abs(a))[0];
    if (hardest > 0) [ux, uy] = [-ux, -uy];
  }
  const fixed = shaft.bearings.length === 1 ? shaft.bearings[0].side : shaft.design.fixed;
  const pushes = [
    ...statics.bearings.map((b, i) => ({ kind: 'bearing', in: shaft.bearing.kind ?? 'bearing', n: i + 1, side: b.side, held: b.side === fixed, z: b.z, fx: b.fx, fy: b.fy, along: b.side === fixed ? -statics.push || 0 : 0 })),
    ...loads.map((l) => ({ kind: 'gear', id: l.gearId, z: l.z, fx: l.fx, fy: l.fy, along: l.fz || 0 })),
  ].map(({ fx, fy, ...p }) => ({ ...p, f: fx * ux + fy * uy, across: Math.abs(fx * uy - fy * ux) })).sort((a, b) => a.z - b.z);

  // Whatever the gears do not pass to each other goes in or out at an end.
  const turns = loads.map((l) => ({ z: l.z, turn: l.turn || 0 }));
  // A ring sits on the end of its shaft like a cup, so its teeth push past that end.
  const z0 = Math.min(shaft.design.z0, ...loads.map((l) => l.z));
  const z1 = Math.max(shaft.design.z1, ...loads.map((l) => l.z));
  turns.push({ z: ['top', 'both'].includes(shaft.exit) || shaft.shut?.bottom ? z0 : z1, turn: -turns.reduce((s, t) => s + t.turn, 0) });

  const left = (list, key) => (z) => list.reduce((s, p) => (p.z < z ? s + p[key] : s), 0);
  const at = { shear: left(pushes, 'f'), moment: (z) => { const [x, y] = statics.bendAt(z); return (x * ux + y * uy) / 1000; }, twist: left(turns, 'turn') };
  // Straight between the pushes, with a corner or a jump at each of them.
  const corners = [...new Set([...pushes, ...turns].map((p) => p.z))].sort((a, b) => a - b);
  const curve = (fn) => [{ z: z0, v: 0 }, ...corners.flatMap((z) => [z - 1e-6, z + 1e-6].map((s) => ({ z, v: fn(s) }))), { z: z1, v: 0 }]
    .map((p) => ({ ...p, v: Math.abs(p.v) < 1e-9 ? 0 : p.v }));
  const most = (points) => points.reduce((best, p) => (Math.abs(p.v) > Math.abs(best.v) + 1e-9 ? p : best), { z: null, v: 0 });
  const curves = Object.fromEntries(Object.entries(at).map(([key, fn]) => { const points = curve(fn); return [key, { points, most: most(points), at: fn }]; }));
  return { plane, pushes, curves, across: Math.max(0, ...pushes.map((p) => p.across)), z0, z1 };
}

/** Bending and twisting together, MPa, in a solid round shaft. T and M in N·m. */
export const shaftStress = (moment, torque, d) =>
  (32000 * Math.sqrt(moment ** 2 + 0.75 * torque ** 2)) / (Math.PI * d ** 3);

/** A turned steel shaft with a keyway in it, bending both ways on every turn. */
export const SHAFT_LIMIT = FACTORS.bend;

/** The hardest-worked place on a shaft: its stress, and which step it is in. */
export function worstStep(design, statics, torque) {
  const all = design.steps.flatMap((step) => {
    // The round bar inside the splines or the flats, which is on the safe side.
    const d = step.spline ? step.spline.radius * 2 : step.hex ? step.hex.flats : step.flat || step.d;
    const inside = [step.z0, step.z1, statics?.momentZ].filter((z) => z !== null && z !== undefined && z >= step.z0 && z <= step.z1);
    return inside.map((z) => ({ step, z, d, stress: shaftStress(statics?.momentAt(z) ?? 0, torque || 0, d) }));
  });
  return all.sort((a, b) => b.stress - a.stress)[0];
}

/**
 * What a bush of oil-soaked bronze can take: the squeeze in MPa, the rubbing
 * speed in m/s, and the two multiplied, which is what makes it hot. Makers'
 * figures for the usual sort, SAE 841 (2000 psi, 1200 ft/min, PV 50 000).
 */
export const BUSH = Object.freeze({ p: 14, v: 6, pv: 1.75 });

/** How hard a bush works: `use` is the worst of the three, as a fraction, and `by` says which. */
export function bushWork(load, rpm, d, length) {
  const p = load / (d * length);
  const v = (Math.PI * d * Math.abs(rpm || 0)) / 60000;
  const at = { p, v, pv: p * v };
  const by = Object.keys(BUSH).sort((a, b) => at[b] / BUSH[b] - at[a] / BUSH[a])[0];
  return { ...at, by, use: at[by] / BUSH[by] };
}

/** What is wrong with running this shaft in bushes, if anything. */
export function bushProblems(shaft, { rub, statics, loose = [] }) {
  const why = (work) => ({
    p: `is squeezed with ${Number(work.p.toPrecision(3))} MPa and takes ${BUSH.p}`,
    v: `rubs at ${Number(work.v.toPrecision(3))} m/s and takes ${BUSH.v}`,
    pv: 'is pressed too hard for this speed, and would run hot',
  }[work.by]);
  const out = loose.filter((work) => work.use > 1).map((work) => ({
    level: 'warn', text: `The bush in ${work.name}, which turns freely on its shaft, ${why(work)}. Use ${work.by === 'v' ? 'a thinner shaft' : 'a wider gear'}.`,
  }));
  if (!rub) return out;
  if (rub.use > 1) {
    out.push({ level: 'warn', text: `The bush on ${shaft.name} ${why(rub)}. Use ${shaft.still ? 'a wider wheel' : 'ball bearings'}${rub.by === 'v' ? '' : ' or a thicker shaft'}.` });
  }
  if (!shaft.still && statics.axial > 0.05 * Math.max(...statics.bearings.map((b) => b.radial))) {
    out.push({ level: 'warn', text: shaft.cornered
      ? `The cone on ${shaft.name} pushes it along with ${Number(statics.axial.toPrecision(3))} N, and a plain bush does not hold that. Use ball bearings.`
      : `The slanted teeth on ${shaft.name} push it along with ${Number(statics.axial.toPrecision(3))} N, and a plain bush does not hold that. Use ball bearings, or double helical teeth.` });
  }
  return out;
}

/** Everything about one shaft at work: its loads, its bearings' lives, its worst spot. */
export function shaftDuty(shaft, loads) {
  const statics = shaftStatics(shaft, loads);
  const fixed = shaft.bearings.length === 1 ? shaft.bearings[0].side : shaft.design.fixed;
  const bearings = (statics?.bearings ?? []).map((b) => ({
    ...b, fixed: b.side === fixed,
    // Only the one that is held can take a push along the shaft.
    // A bush has no such date. It wears a little at a time, and `rub` says how hard.
    hours: shaft.bearing.C ? bearingHours(shaft.bearing.C, b.radial, b.side === fixed ? statics.axial : 0, shaft.rpm ?? 0) : null,
  }));
  const wheel = shaft.design.parts.find((p) => p.kind === 'bush' && !p.loose);
  // Each gear that turns freely has a bush that carries what pushes on that gear.
  const loose = shaft.design.parts.filter((p) => p.loose && p.kind === 'bush').map((p) => {
    const own = loads.filter((l) => l.gearId === p.for);
    return { id: p.for, name: p.name, ...bushWork(Math.hypot(...['fx', 'fy'].map((k) => own.reduce((sum, l) => sum + l[k], 0))), p.slip, p.d, p.z1 - p.z0) };
  });
  const push = (key) => loads.reduce((sum, l) => sum + l[key], 0);
  // Nothing rubs where a shaft is fixed in the wall.
  const rub = !statics || shaft.bearing.C || ['press', 'bolt', 'motor'].includes(shaft.bearing.kind) ? null
    : wheel ? bushWork(Math.hypot(push('fx'), push('fy')), shaft.rpm, wheel.d, wheel.z1 - wheel.z0)
      : bushWork(Math.max(...bearings.map((b) => b.radial)), shaft.rpm, shaft.bearing.d, shaft.bearing.B);
  return {
    statics, bearings, rub, loose, worst: worstStep(shaft.design, statics, shaft.torque),
    hours: Math.min(Infinity, ...bearings.map((b) => b.hours ?? Infinity)),
  };
}

/**
 * Hours that nine bearings in ten outlast: L10 = (C / P)³ million turns, ISO 281.
 * C is the catalogue rating in newtons, P what it carries.
 */
export function bearingHours(C, radial, axial, rpm) {
  // A deep-groove ball bearing minds a sideways push once it is a fair share.
  const P = Math.max(radial, axial > 0.3 * radial ? 0.56 * radial + 1.8 * axial : 0);
  if (!(P > 0) || !(Math.abs(rpm) > 0)) return Infinity;
  return ((C / P) ** 3 * 1e6) / (60 * Math.abs(rpm));
}
