/**
 * Everything the bench works out from one train, once. Pure.
 *
 * The gear train page and the report both show these numbers, so they get them
 * from the same place.
 */

import { solveTrain, nodeById, isWheel } from './train.js';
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
import { fmtNum } from './format.js';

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
    ...tensionerProblems(model, layout, result), ...upkeep.problems, ...fitProblems(model, box),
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

function fitProblems(model, box) {
  const names = { length: 'long', height: 'high', width: 'wide' };
  const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);
  return Object.keys(names).filter((key) => model.fit?.[key] > 0 && box.size[key] > model.fit[key] * 1.0001).map((key) => ({
    level: 'warn',
    text: `The gearbox is ${mm(box.size[key])} mm ${names[key]} and you asked for ${mm(model.fit[key])}. ${model.nodes.some(isWheel)
      ? 'Chains and belts come in fixed sizes, so their wheels do not scale: use a smaller size or fewer teeth, or move the shafts closer.' : `Press “Scale to fit” under Gearbox.${box.shafts.some((s) => s.motor) ? ' The motor stays as big as it is, so if that does nothing, use a smaller one.' : ''}`}`,
  }));
}
