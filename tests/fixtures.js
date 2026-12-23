/** Planetary trains for the solver tests. The app has its own tool for these now. */
import { MODEL_VERSION, DEFAULT_RPM, PRESETS } from '../js/train.js';

/** Two stages with round holes and nothing cut in them. The example of the same name sits on hex bar. */
export const plainCompound = () => { const model = PRESETS.compound.build(); return { ...model, nodes: model.nodes.map(({ fix, ...node }) => node) }; };

/** A gripper whose motor turns back at the ends of its racks. The example has gears with missing teeth for that. */
export const turningGripper = () => ({
  ...PRESETS.simple.build(),
  defaults: { m: 1.5, alphaDeg: 20, width: 12, material: 'pla', backlash: 0.1 },
  box: { mode: 'wrap', clearance: 5, wall: 4, base: null },
  inputTorque: 0.1,
  nodes: [
    { id: 'g1', kind: 'gear', name: 'Motor', z: 18, parent: null, link: null, angle: 0 },
    { id: 'g2', kind: 'gear', name: 'Middle gear', z: 36, parent: 'g1', link: 'mesh', angle: 0 },
  ],
  nextId: 5,
  racks: [
    { id: 'r3', name: 'Upper finger', parent: 'g2', angle: 90, travel: 40, solid: true, holes: { d: 3, count: 2, at: 'end' } },
    { id: 'r4', name: 'Lower finger', parent: 'g2', angle: 270, travel: 40, solid: true, holes: { d: 3, count: 2, at: 'start' } },
  ],
});

const set = (node, drives, grounds) => ({
  version: MODEL_VERSION,
  defaults: { m: 2, alphaDeg: 20 },
  nodes: [{ id: 'p1', kind: 'planetary', planets: 3, parent: null, link: null, attach: 'none', angle: 0, ...node }],
  drives, grounds, inputTorque: 5, nextId: 2,
});

export const planetaryTrain = () => set(
  { name: 'Epicyclic', zSun: 24, zPlanet: 18, zRing: 60 }, { 'p1.sun': DEFAULT_RPM }, ['p1.ring'],
);
export const differentialTrain = () => set(
  { name: 'Differential', zSun: 30, zPlanet: 15, zRing: 60 }, { 'p1.carrier': DEFAULT_RPM }, [],
);
