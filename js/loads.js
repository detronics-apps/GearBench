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

import { nodeById, geometryOf, handOf, stepsFromInput, chainEnds } from './train.js';
import { meshForces, FACTORS } from './strength.js';

/** How much a belt or chain pulls its shafts together, for each newton it drives with. */
const PULL = { belt: 1.5, chain: 1.1 };

/**
 * Every push on every shaft.
 * @returns {Object<string, Array<{gearId, z, fx, fy, fz, ux, uy, r}>>} by shaft id
 */
export function shaftLoads(model, box, result) {
  const steps = stepsFromInput(model);
  const loads = Object.fromEntries(box.shafts.map((s) => [s.id, []]));
  const gearAt = (id) => box.gears.find((g) => g.id === id);
  const shaftFor = (id) => box.shafts.find((s) => s.gearIds.includes(id));
  const body = (id) => result?.bodies.find((b) => b.id === id);

  for (const node of model.nodes) {
    const parent = node.parent && nodeById(model, node.parent);
    if (!parent || node.link === 'shaft' || node.kind === 'planetary' || parent.kind === 'planetary') continue;
    const [a, b] = (steps[parent.id] ?? 0) <= (steps[node.id] ?? 0) ? chainEnds(model, node) : chainEnds(model, node).reverse();
    const [driver, follower] = [gearAt(a.id), gearAt(b.id)];
    const torque = Math.abs(body(b.id)?.torque ?? NaN);
    if (!Number.isFinite(torque) || !driver || !follower) continue;

    const away = Math.hypot(follower.x - driver.x, follower.y - driver.y) || 1;
    const ux = (follower.x - driver.x) / away;
    const uy = (follower.y - driver.y) / away;
    const push = (gear, fx, fy, fz, side) => loads[shaftFor(gear.id).id].push({
      gearId: gear.id, z: (gear.z0 + gear.z1) / 2, fx, fy, fz, ux: ux * side, uy: uy * side, r: gear.geometry.r,
    });

    if (PULL[node.link]) {
      const pull = (PULL[node.link] * 2000 * torque) / follower.geometry.d;
      push(follower, -ux * pull, -uy * pull, 0, -1);
      push(driver, ux * pull, uy * pull, 0, 1);
      continue;
    }

    const spec = geometryOf(model, b);
    const { tangential, radial, axial } = meshForces(spec, torque);
    const spin = Math.sign(body(a.id)?.rpm || 1);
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
    push(follower, fx, fy, -along, internal ? (follower.internal ? -1 : 1) : -1);
    push(driver, -fx, -fy, along, out);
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
  return shaft.gearIds.map((id) => box.gears.find((g) => g.id === id)).filter((g) => g.geometry && torque).map((gear) => {
    const { tangential, radial, axial } = meshForces(gear.geometry, torque);
    return {
      gearId: gear.id, z: (gear.z0 + gear.z1) / 2, r: gear.geometry.r, ux: 1, uy: 0,
      fx: -radial, fy: tangential, fz: axial * handOf(model, gear.node),
    };
  });
}

/**
 * How the bearings share it, and where the shaft bends most.
 *
 * With one bearing there is nothing to share, and the bending is all taken by
 * that one: the figure is then only a floor.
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
  const bend = (z) => {
    let mx = 0;
    let my = 0;
    for (const f of forces) if (f.z < z) { mx += f.fx * (z - f.z); my += f.fy * (z - f.z); }
    for (const l of loads) if (l.z < z) { mx -= l.r * l.fz * l.ux; my -= l.r * l.fz * l.uy; }
    return Math.hypot(mx, my) / 1000;
  };
  // Just before and just after each push, because that is where the corners are.
  const places = forces.flatMap((f) => [f.z - 1e-6, f.z + 1e-6]);
  const worst = places.map((z) => ({ z, moment: bend(z) })).sort((p, q) => q.moment - p.moment)[0];
  return {
    bearings: at.map((b) => ({ side: b.side, radial: Math.hypot(b.fx, b.fy) })),
    axial: Math.abs(axial),
    moment: worst?.moment ?? 0,
    momentZ: worst?.z ?? null,
    momentAt: bend,
    single: at.length === 1,
  };
}

/** Bending and twisting together, MPa, in a solid round shaft. T and M in N·m. */
export const shaftStress = (moment, torque, d) =>
  (32000 * Math.sqrt(moment ** 2 + 0.75 * torque ** 2)) / (Math.PI * d ** 3);

/** A turned steel shaft with a keyway in it, bending both ways on every turn. */
export const SHAFT_LIMIT = FACTORS.bend;

/** The hardest-worked place on a shaft: its stress, and which step it is in. */
export function worstStep(design, statics, torque) {
  const all = design.steps.flatMap((step) => {
    const d = step.spline ? step.spline.radius * 2 : step.d;
    const inside = [step.z0, step.z1, statics?.momentZ].filter((z) => z !== null && z !== undefined && z >= step.z0 && z <= step.z1);
    return inside.map((z) => ({ step, z, d, stress: shaftStress(statics?.momentAt(z) ?? 0, torque || 0, d) }));
  });
  return all.sort((a, b) => b.stress - a.stress)[0];
}

/** Everything about one shaft at work: its loads, its bearings' lives, its worst spot. */
export function shaftDuty(shaft, loads) {
  const statics = shaftStatics(shaft, loads);
  const fixed = shaft.bearings.length === 1 ? shaft.bearings[0].side : shaft.design.fixed;
  const bearings = (statics?.bearings ?? []).map((b) => ({
    ...b, fixed: b.side === fixed,
    // Only the one that is held can take a push along the shaft.
    hours: bearingHours(shaft.bearing.C, b.radial, b.side === fixed ? statics.axial : 0, shaft.rpm ?? 0),
  }));
  return {
    statics, bearings, worst: worstStep(shaft.design, statics, shaft.torque),
    hours: Math.min(Infinity, ...bearings.map((b) => b.hours)),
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
