/**
 * Everything the bench works out from one train, once. Pure.
 *
 * The gear train page and the report both show these numbers, so they get them
 * from the same place.
 */

import { solveTrain, nodeById, isWheel, isShaped, geometryOf, widthOf, materialIdOf } from './train.js';
import { layoutTrain } from './layout.js';
import { gearboxOf, trainStrength } from './gearbox.js';
import { chainReport, beltReport, chainProblems, beltProblems } from './chain.js';
import { tensionerProblems } from './loop.js';
import { upkeepOf } from './upkeep.js';
import { partsList } from './parts.js';
import { partName } from './stages.js';
import { rackProblems } from './rack.js';
import { halvesProblems } from './halves.js';
import { bandProblems, redOf } from './clash.js';
import { speedsOver } from './phase.js';
import { gramsOf } from './holes.js';
import { fmtNum } from './format.js';
import { warmerBy } from './worm.js';
import { materialOf } from './strength.js';

export function workOut(model) {
  const layout = layoutTrain(model);
  const result = solveTrain(model);
  const box = gearboxOf(model, layout, result);
  const strength = trainStrength(model, result);
  const linked = (link, report) => model.nodes.filter((n) => n.link === link).map((n) => report(model, n, layout, result));
  const chains = linked('chain', chainReport);
  const belts = linked('belt', beltReport);
  const upkeep = upkeepOf(model, box, result, chains);
  const parts = partsList(model, box, { chains, oil: upkeep.oil });
  const clashes = layout.collisions.map((clash) => ({
    level: 'error', hits: [clash.a, clash.b],
    text: `${partName(model, clash.a)} and ${partName(model, clash.b)} overlap by ${fmtNum(clash.overlap, 3)} mm, and they are in the same plane. ${[clash.a, clash.b].some((id) => nodeById(model, id).link === 'tension') ? 'Slide the tensioner along, or make it smaller.' : 'Swing one of them round, or put it on a shaft so it sits beside the other rather than into it.'}`,
  }));
  const problems = [
    ...result.problems, ...clashes, ...box.problems, ...bandProblems(model, box), ...rackProblems(model, layout, box, result), ...halvesProblems(model, layout, result), ...loadProblems(model, strength), ...chainProblems(chains), ...beltProblems(belts),
    ...tensionerProblems(model, layout, result), ...upkeep.problems, ...fitProblems(model, box), ...shakeProblems(model, layout, result), ...heatProblems(model, box, result),
  ];
  return { model, layout, result, box, strength, chains, belts, upkeep, parts, problems, red: redOf(problems) };
}

function loadProblems(model, strength) {
  if (!(strength.use > 1)) return [];
  const over = Object.values(strength.gears).filter((g) => g.use > 1).length;
  return [{
    level: 'warn',
    text: `Turned with ${fmtNum(model.inputTorque, 3)} N·m, ${over === 1 ? 'one gear is' : `${over} gears are`} overloaded. This train can take about ${fmtNum(strength.maxInputTorque, 3)} N·m, and ${partName(model, strength.weakest)} gives up first. Make the gears wider, use a stronger material, or turn it less hard.`,
  }];
}

/**
 * What it takes to speed gears up and slow them down again on every turn, if some are not round.
 * It grows with the square of the speed. At the input it is `J · α · ω / ω_in` of all of them together.
 *
 * ponytail: the gears only, each as a solid disc. Whatever hangs on the output is not in the train.
 */
export function shakeTorque(model, layout, result) {
  const drive = Object.keys(model.drives ?? {}).find((id) => Math.abs(result.speeds[id] ?? 0) > 1e-9);
  const all = drive && model.nodes.some(isShaped) ? speedsOver(model, layout, result.speeds) : null;
  if (!all) return 0;
  const PER = Math.PI / 30;
  const turn = 60 / Math.abs(result.speeds[drive]);
  const sums = all[drive].curve.map(() => 0);
  for (const node of model.nodes.filter((n) => n.kind === 'gear' && all[n.id])) {
    const geometry = geometryOf(model, node);
    const inertia = (gramsOf(geometry, { width: widthOf(model, node), material: materialIdOf(model, node) }) / 1000) * (geometry.r / 1000) ** 2 / 2;
    const { curve } = all[node.id];
    for (let i = 1; i < curve.length - 1; i += 1) sums[i] += inertia * (((curve[i + 1] - curve[i - 1]) * PER * (curve.length - 1)) / (2 * turn)) * curve[i] * PER;
  }
  return Math.max(...sums.map(Math.abs)) / Math.abs(result.speeds[drive] * PER);
}

/** How much warmer than the room the worms make the box, in °C. Null without a worm, or without a box to keep the heat in. */
export function warmthOf(box, result) {
  const lost = Object.values(result.worms ?? {}).reduce((sum, worm) => sum + (worm.lost || 0), 0);
  return lost > 0 && !box.open ? { lost, warmer: warmerBy(lost, box.size) } : null;
}

/** Oil goes off quickly past about 80 °C, and printed plastic gets soft at 60. The room is taken to be 20. */
function heatProblems(model, box, result) {
  const heat = warmthOf(box, result);
  const soft = model.nodes.some((n) => ['pla', 'nylon', 'pom'].includes(materialOf(materialIdOf(model, n)).id));
  if (!heat || heat.warmer <= (soft ? 35 : 60)) return [];
  return [{
    level: 'warn', nodeId: model.nodes.find((n) => n.link === 'worm').id,
    text: `It gets hot. The worm turns ${fmtNum(heat.lost, 2)} W into heat, and that makes a box of this size about ${fmtNum(heat.warmer, 2)} °C warmer than the room.${soft ? ' Plastic gets soft before that.' : ' The oil does not last at that.'} Give the worm more threads, turn it slower, or make the box bigger, with ribs or a fan.`,
  }];
}

function shakeProblems(model, layout, result) {
  const torque = shakeTorque(model, layout, result);
  if (!(torque > 0.25 * model.inputTorque) || !(model.inputTorque > 0)) return [];
  return [{
    level: 'warn', nodeId: model.nodes.find(isShaped).id,
    text: `It will shake. At this speed it takes up to ${fmtNum(torque, 2)} N·m to speed the gears up and slow them down again on every turn, next to the ${fmtNum(model.inputTorque, 3)} N·m that turns them. Turn it slower, or make the gears lighter: half the speed takes a quarter of it.`,
  }];
}

function fitProblems(model, box) {
  const names = { length: 'long', height: 'high', width: 'wide' };
  const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);
  return Object.keys(names).filter((key) => model.fit?.[key] > 0 && box.size[key] > model.fit[key] * 1.0001).map((key) => ({
    level: 'warn',
    text: `The gearbox is ${mm(box.size[key])} mm ${names[key]} and you asked for ${mm(model.fit[key])}. ${model.nodes.some(isWheel)
      ? 'Chains and belts come in fixed sizes, so their wheels do not scale: use a smaller size or fewer teeth, or move the shafts closer.' : `Press “Scale to fit” under Gearbox.${box.shafts.some((s) => s.motor) ? ' The motor stays as big as it is, so if that does nothing, use a smaller one.' : ''}`}`,
  }));
}
