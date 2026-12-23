import { migrate, defaults } from '../js/state.js';
import { solveTrain, PRESETS, updateNode, updateShaft, addGear } from '../js/train.js';
import { layoutTrain } from '../js/layout.js';
import { beltDrive, chainDrive } from './drives.js';
import { gearboxOf, trainStrength, sideFacts, boreSpecOf, shaftOf, setCuts } from '../js/gearbox.js';
import { addStage, setFix } from '../js/stages.js';
import { upkeepOf } from '../js/upkeep.js';
import { planetaryModel } from '../js/ui/tools/planetary.js';
import { planetaryTrain } from './fixtures.js';
import { suggestHoles, suggestHandle, suggestDowels, gramsOf } from '../js/holes.js';
import { chainReport, beltReport } from '../js/chain.js';
import { shaftLoads, shaftStatics, beamOf } from '../js/loads.js';
import { partsList } from '../js/parts.js';
import { trainEntities } from '../js/dxf.js';
import { assemblyOf, printList } from '../js/assembly.js';
import { addTensioner } from '../js/loop.js';

/** Everything the app works out before it draws. Throws, or never ends, where the app would. */
export function workOut(incoming, { solids = false } = {}) {
  const state = migrate(incoming);
  for (const model of [state.train, state.shaft, planetaryModel(state.planetary)]) {
    const layout = layoutTrain(model);
    const result = solveTrain(model);
    const box = gearboxOf(model, layout, result);
    trainStrength(model, result, layout);
    for (const node of model.nodes) {
      if (node.link !== 'belt' && node.link !== 'chain') continue;
      (node.link === 'chain' ? chainReport : beltReport)(model, node, layout, result);
    }
    const loads = shaftLoads(model, box, result);
    for (const shaft of box.shafts) { shaftStatics(shaft, loads[shaft.id]); beamOf(shaft, loads[shaft.id]); }
    partsList(model, box);
    for (const gear of box.gears) {
      const side = sideFacts(box, gear.id);
      if (!side) continue;
      suggestHoles(side.room, side.all);
      suggestHandle(side.room, side.all, side.free);
      for (const m of side.mates) suggestDowels(side.room, m.room, { into: m.gear.id, gap: m.gap, long: m.long, clear: m.clear, on: side.all, under: m.gear.features });
      gramsOf(gear.geometry, { width: gear.width, bore: boreSpecOf(gear.node, shaftOf(box.shafts, gear.id)), features: gear.features, material: gear.node.material });
    }
    trainEntities(model, layout, { steps: 4, featuresFor: (n) => box.gears.find((g) => g.id === n.id)?.features, setFor: (id) => setCuts(model, box, id) });
    if (model.nodes.some((n) => n.kind === 'planetary')) upkeepOf(model, box, result, []);
    const parts = assemblyOf(model, layout, box);
    if (solids) for (const part of printList(parts)) part.build(true);
  }
  return state;
}

/** The same numbers every time, so a failure can be looked at again. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const NASTY = [0, -1, 0.001, 0.5, 3, 7.7, 1e3, 1e9, -1e9, 1e308, '1e999', '', 'x', '12', null, true, [], [5], {}, { a: 1 }, '__proto__', 'constructor', 'g1', 'g2', 'g3', 'box', 'mesh', 'shaft', 'chain', 'belt', 'tension', 'internal'];
/** A counter shaft that is a hexagon, holes and a handle in one gear, and loose pins through both. */
const busy = (hex) => {
  let model = PRESETS.compound.build();
  for (const id of ['g2', 'g3']) model = updateNode(model, id, { fix: { type: 'hex' } });
  if (hex) model = updateShaft(model, 'g2', { hex });
  model = updateNode(model, 'g2', { features: [{ kind: 'hole', d: 12, r: 34, count: 6, start: 0 }, { kind: 'pin', d: 8, r: 44, count: 1, start: 30, side: 'bottom', height: 20 }] });
  return updateNode(model, 'g3', { features: [{ kind: 'dowel', stock: hex ? 'rod' : 'dowel', d: 3, r: 11.5, count: 3, start: 0, into: 'g2', length: 28, play: 0.1 }] });
};
/** An idler that turns freely on a shaft that is fixed in the wall. */
const axle = (bearing) => updateShaft(updateNode(PRESETS.idler.build(), 'g2', { loose: true }), 'g2', { bearing });
/** Three stages, with a gear on the last one and a key in it. */
const drill = () => setFix(addGear(addStage(addStage(planetaryTrain(), 'p1').model, 'p1').model, 'p3', 'shaft', {}).model, 'p3.carrier', { type: 'keyway' });
const starts = () => [drill(), busy(null), busy('cut'), ...Object.values(PRESETS).map((p) => p.build()), axle('press'), axle('bolt'), chainDrive(), beltDrive(), addTensioner(PRESETS.printer.build(), 'g1', { g1: 10 }).model, addTensioner(chainDrive(), 'g1', { g1: 10 }).model];

/** A real design with a few of its values swapped for something nobody should send. */
export function scrambled(seed) {
  const roll = dice(seed);
  const one = (list) => list[Math.floor(roll() * list.length)];
  const state = JSON.parse(JSON.stringify({ ...defaults(), train: one(starts()) }));
  const spots = [];
  const walk = (at) => { for (const key of Object.keys(at)) { spots.push([at, key]); if (at[key] && typeof at[key] === 'object') walk(at[key]); } };
  walk(roll() < 0.8 ? state.train : state);
  for (let i = 1 + Math.floor(roll() * 6); i > 0; i -= 1) { const [at, key] = one(spots); at[key] = one(NASTY); }
  return state;
}
