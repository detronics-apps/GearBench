import { createTrain } from '../js/train.js';

export { chainDrive } from '../js/lessons.js';

/** Two toothed pulleys and a belt, further apart than the one in a 3D printer. */
export const beltDrive = () => ({
  ...createTrain(),
  nodes: [
    { id: 'g1', kind: 'gear', name: 'Motor', z: 20, parent: null, link: null, angle: 0, belt: 'htd5' },
    { id: 'g2', kind: 'gear', name: 'Wheel', z: 60, parent: 'g1', link: 'belt', angle: 0, distance: 160, belt: 'htd5' },
  ],
  nextId: 3,
});
