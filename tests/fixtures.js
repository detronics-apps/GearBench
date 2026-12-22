/** Planetary trains for the solver tests. The app has its own tool for these now. */
import { MODEL_VERSION, DEFAULT_RPM } from '../js/train.js';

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
