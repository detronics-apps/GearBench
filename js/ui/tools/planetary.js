/**
 * The planetary set designer.
 *
 * A planetary set is the one arrangement most people can describe but not
 * predict, because it has two degrees of freedom instead of one: the answer
 * depends on which member you hold as much as on the tooth counts. So this tool
 * is built around that choice — pick what is held, pick what drives, and every
 * one of the six possibilities is shown at once with the ratio it gives.
 *
 * Under the hood it is an ordinary one-node train, solved by the same solver as
 * the main tool. Nothing here has its own arithmetic.
 */

import { el } from '../dom.js';
import {
  section, numberField, chipField, toggleField, sliderField,
  stat, bannerList, buttonRow, button, table, rpmStep, atLeast,
} from '../widgets.js';
import { buildTrainScene } from '../gear-svg.js';
import { placeViews, viewChips } from '../views.js';
import { buildView3d } from '../view3d.js';
import { assemblyOf, reachOf } from '../../assembly.js';
import { redOf } from '../../clash.js';
import { gearboxOf, setCuts, trainStrength } from '../../gearbox.js';
import { addStage, carrierProblems, partName } from '../../stages.js';
import { MAX_STAGES } from '../../state.js';
import { FILE, stlButtons } from './train.js';
import { explainStack } from '../explain.js';
import { openReport } from '../report.js';
import { MODEL_VERSION, solveTrain, migrateTrain } from '../../train.js';
import { layoutTrain } from '../../layout.js';
import { trainPhases } from '../../phase.js';
import {
  ringTeeth, configurations, assemblyCondition, possiblePlanetCounts,
  neighbourClearance, torqueSplit, MEMBER_LABEL,
} from '../../planetary.js';
import { fmtNum, fmtRatio, fmtDirection } from '../../format.js';
import { downloadSvg, downloadPng, downloadTrainDxf } from '../export.js';

export const meta = { id: 'planetary', label: 'Planetary set', short: 'Planetary', views: true };

const MEMBERS = ['sun', 'ring', 'carrier'];

/** How many sets in a row. With nothing held a set has no single output to drive another one with. */
const stagesIn = (p) => (p.fixed === 'none' || p.fixed === p.input ? 1 : p.stages);

/** The tool's settings as an ordinary train, so the shared solver can run it. */
export function planetaryModel(p) {
  const zRing = ringTeeth(p.zSun, p.zPlanet);
  let model = {
    version: MODEL_VERSION,
    defaults: { m: p.m, alphaDeg: 20 },
    nodes: [{
      id: 'p1', kind: 'planetary', name: stagesIn(p) > 1 ? 'Stage 1' : 'Epicyclic',
      zSun: p.zSun, zPlanet: p.zPlanet, zRing, planets: p.planets,
      parent: null, link: null, attach: 'none', angle: 0,
    }],
    drives: { [`p1.${p.input}`]: p.inputRpm },
    grounds: p.fixed === 'none' || p.fixed === p.input ? [] : [`p1.${p.fixed}`],
    inputTorque: p.inputTorque,
    nextId: 2,
  };
  for (let i = 1; i < stagesIn(p); i += 1) model = addStage(model, 'p1').model;
  return model;
}

export function render(ctx) {
  const { state, stage, sidebar, readout, banners, explainHost, update } = ctx;
  const p = state.planetary;
  const zRing = ringTeeth(p.zSun, p.zPlanet);
  const model = planetaryModel(p);
  const layout = layoutTrain(model);
  const result = solveTrain(model);

  const output = MEMBERS.find((member) => member !== p.input && member !== p.fixed) || 'carrier';
  const stages = model.nodes;
  const last = stages.at(-1).id;
  const at = Math.min(p.shown, stages.length) - 1;
  const outputRpm = result.speeds?.[`${last}.${output}`];
  const ratio = Number.isFinite(outputRpm) && outputRpm !== 0 ? p.inputRpm / outputRpm : null;
  const torques = torqueSplit({ zSun: p.zSun, zRing, member: p.input, torque: p.inputTorque });
  const torqueOut = ratio && Math.abs(p.inputTorque * ratio);
  const strength = trainStrength(model, result);
  const ratioOne = p.inputRpm / result.speeds?.[`p1.${output}`];

  /* -- drawing --------------------------------------------------------- */

  const red = redOf(result.problems);
  const draw = (room) => {
    const drawn = buildTrainScene(model, layout, result, {
      ...ctx.drawing, box, front: stages[at].id, red: room === FILE ? null : red, ...(room.small ? { showLabels: false, showPitch: false, showGrid: false } : {}), ...room,
    });
    return { node: drawn.svg, apply: (phases) => drawn.apply(phases, result) };
  };
  // The set and its shafts. The box and the bearings come with the train it goes into.
  const box = gearboxOf({ ...model, box: { mode: 'none' } }, layout, result);
  const parts = () => assemblyOf(model, layout, box).filter((part) => part.nodeId || !['bearing', 'cage', 'bush'].includes(part.kind));
  const views = {
    gears: { label: 'Gears', aspect: 1, draw },
    solid: {
      label: '3D', caption: 'In 3D', aspect: 1.4,
      draw: (room) => buildView3d(parts(), { room, of: 'planetary', bounds: reachOf(box), red }),
    },
  };
  const shown = placeViews(ctx, views);

  /* -- numbers --------------------------------------------------------- */

  readout.append(...[
    stat('Ratio', ratio ? fmtRatio(ratio) : '—', {
      accent: true,
      note: `${MEMBER_LABEL[p.input]} in → ${MEMBER_LABEL[output]} out${p.fixed === 'none' ? '' : `, ${MEMBER_LABEL[p.fixed].toLowerCase()} held`}${stages.length > 1 ? `, ${stages.length} stages` : ''}`,
      info: 'Input speed divided by output speed. The planets never appear in this number — only the sun and the ring do.',
    }),
    stat('Output speed', Number.isFinite(outputRpm) ? fmtNum(outputRpm, 4) : '—', {
      note: `rpm · ${fmtDirection(outputRpm)}`,
    }),
    stat('Output torque', ratio ? fmtNum(torqueOut, 4) : '—', {
      level: 'advanced',
      note: `N·m · lossless`,
      info: 'The three torques are always in the ratio z_sun : z_ring : −(z_sun + z_ring), and they sum to zero. The carrier always takes the opposite sign, because it carries the reaction of both.',
    }),
    strength.maxInputTorque ? stat('Can take', fmtNum(strength.maxInputTorque, 3), {
      level: 'advanced',
      note: `N·m in, before ${partName(model, strength.weakest)} is overloaded`,
      info: 'How hard you may turn the input before a tooth is bent more than steel should be. The last stage has the most torque in it, so it is nearly always the first to give up.',
    }) : null,
    stat('Planet spin', Number.isFinite(result.speeds?.['p1.planet']) ? fmtNum(result.speeds['p1.planet'], 4) : '—', {
      level: 'advanced',
      note: `rpm about its own axis, orbiting at ${fmtNum(result.speeds?.['p1.carrier'] ?? 0, 4)} rpm`,
    }),
    stat('Tooth counts', `${p.zSun} / ${p.zPlanet} / ${zRing}`, {
      note: `sun / planet / ring${stages.length > 1 ? ', in every stage' : ''}`,
    }),
  ].filter(Boolean));

  /* -- warnings -------------------------------------------------------- */

  const problems = [...result.problems];
  if (p.fixed === p.input) {
    problems.push({ level: 'error', text: `The ${p.input} cannot be driven and held at the same time. Pick a different member to hold.` });
  }
  if (p.fixed === 'none') {
    problems.push({
      level: 'warn',
      text: 'With nothing held this is a differential, not a gearbox: two shafts are free, so one input does not decide the output. It is exactly how a car axle lets the outside wheel run faster round a corner.',
    });
  }
  if (atLeast('advanced')) problems.push(...stages.flatMap((node) => carrierProblems(model, node, box.gears.find((g) => g.set === node.id).build)));
  banners.append(...bannerList(problems, { emptyText: `${stages.length > 1 ? 'These stages can be built and will' : 'This set can be built and will'} give the ratio shown.` }));

  /* -- sidebar --------------------------------------------------------- */

  const patch = (values) => update((draft) => { Object.assign(draft.planetary, values); });
  const gap = neighbourClearance({ m: p.m, zSun: p.zSun, zPlanet: p.zPlanet, count: p.planets });
  const assembly = assemblyCondition(p.zSun, zRing, p.planets);
  const counts = possiblePlanetCounts(p.zSun, zRing);

  sidebar.append(
    section('Teeth', [
      numberField('Sun', p.zSun, (zSun) => patch({ zSun }), {
        min: 8, max: 200, step: 1, integer: true,
        info: 'The central gear. Together with the ring it sets every ratio the set can give.',
      }),
      numberField('Planet', p.zPlanet, (zPlanet) => patch({ zPlanet }), {
        min: 8, max: 200, step: 1, integer: true,
        hint: `Ring is not free: z_ring = ${p.zSun} + 2 × ${p.zPlanet} = ${zRing}`,
        info: 'The planet has to exactly span the gap between the sun and the ring, so choosing it chooses the ring.',
      }),
      numberField('Module', p.m, (m) => patch({ m }), { min: 0.2, max: 20, step: 0.25, unit: 'mm' }),
      numberField('Planets fitted', p.planets, (planets) => patch({ planets }), {
        min: 1, max: 8, step: 1, integer: true,
        hint: counts.length ? `Even spacing is possible with ${counts.join(', ')} planets.` : 'No planet count spaces evenly with these teeth.',
      }),
      el('p', { class: 'field__hint', text: assembly.text }),
      gap.ok
        ? el('p', { class: 'field__hint', text: `${fmtNum(gap.clearance, 3)} mm between neighbouring planet tips.` })
        : null,
    ], { key: 'teeth', group: 'planetary' }),

    section('Which member does what', [
      chipField('Driven', MEMBERS.map((member) => ({ value: member, label: MEMBER_LABEL[member] })),
        p.input, (input) => patch({ input, fixed: p.fixed === input ? 'none' : p.fixed })),
      chipField('Held to the casing', [...MEMBERS, 'none'].map((member) => ({
        value: member, label: member === 'none' ? 'Nothing' : MEMBER_LABEL[member],
      })), p.fixed, (fixed) => patch({ fixed })),
      el('p', {
        class: 'field__hint',
        text: p.fixed === 'none'
          ? 'Two shafts free: a differential.'
          : `${MEMBER_LABEL[output]} is the output.`,
      }),
      numberField('Input speed', p.inputRpm, (inputRpm) => patch({ inputRpm }), { unit: 'rpm', step: rpmStep(p.inputRpm), min: -100000, max: 100000 }),
      atLeast('advanced') && numberField('Input torque', p.inputTorque, (inputTorque) => patch({ inputTorque }), { unit: 'N·m', min: 0, max: 100000, step: 1 }),
    ], { key: 'members', group: 'planetary', info: 'Hold one member, drive another, and the third is the output. Which one you hold changes the ratio completely — that is the whole character of an epicyclic set.' }),

    section('Stages', [
      p.fixed === 'none' || p.fixed === p.input ? el('p', { class: 'field__hint', text: 'Hold one part first. With nothing held the set has no single output, so there is nothing to drive a second stage with.' })
        : numberField('Sets in a row', p.stages, (count) => patch({ stages: count, shown: count }), {
          min: 1, max: MAX_STAGES, step: 1, integer: true, key: 'stages',
          hint: stages.length > 1 ? `The ${output} of each one turns the ${p.input} of the next. ${Array(stages.length).fill(fmtNum(ratioOne, 4)).join(' × ')} = ${fmtRatio(ratio)}.` : `The ${output} of one can turn the ${p.input} of the next, and then the ratios multiply.`,
        }),
      stages.length > 1 ? table([
        { key: 'name', label: 'Stage' }, { key: 'rpm', label: 'Out, rpm', num: true }, { key: 'torque', label: 'Out, N·m', num: true }, { key: 'ratio', label: 'So far', num: true },
      ], stages.map((node, i) => {
        const rpm = result.speeds[`${node.id}.${output}`];
        return { name: node.name, rpm: fmtNum(rpm, 4), torque: fmtNum(Math.abs(p.inputTorque * p.inputRpm / rpm), 4), ratio: fmtRatio(p.inputRpm / rpm) };
      }), { selectedIndex: at, onRowClick: (_, i) => patch({ shown: i + 1 }) }) : null,
      stages.length > 1 ? el('p', { class: 'field__hint', text: `They stand right behind each other, so the drawing shows one: now ${stages[at].name}. Click a row for another, or look at them all in 3D. Open them in the train designer to give each its own teeth and width.` }) : null,
    ], { key: 'stages', group: 'planetary', info: 'The shaft that comes out of one set goes straight into the next. All on one line, so the gearbox gets longer but not thicker. That is what is inside a cordless drill.' }),

    section('Every way of driving this set', [
      configurationTable(p, zRing, patch),
    ], { key: 'configurations', group: 'planetary', info: 'The same three gears give six different ratios depending on what is held and what is driven. Click a row to set it up.' }),

    section('Torque split', [
      table(
        [{ key: 'member', label: 'Member' }, { key: 'share', label: 'Teeth', num: true }, { key: 'torque', label: 'N·m', num: true }],
        MEMBERS.map((member) => ({
          member: MEMBER_LABEL[member],
          share: member === 'carrier' ? `−${p.zSun + zRing}` : String(member === 'sun' ? p.zSun : zRing),
          torque: fmtNum(torques[member], 4),
        })),
      ),
      el('p', { class: 'field__hint', text: `The three sum to zero. The casing takes whatever the held member reacts against.${stages.length > 1 ? ' This is the first stage. Every next one has more, by the ratio of the one before.' : ''}` }),
    ], { key: 'torque', group: 'planetary' }),

    section('View', [
      ...viewChips(state, update, views),
      toggleField('Grid', state.view.showGrid, (value) => update((draft) => { draft.view.showGrid = value; })),
      toggleField('Animate', state.view.animate, (value) => update((draft) => { draft.view.animate = value; })),
      sliderField('Animation speed', state.view.speed, (speed) => update((draft) => { draft.view.speed = speed; }), {
        min: 0.05, max: 4, step: 0.05, format: (v) => `${v.toFixed(2)}×`,
      }),
      toggleField('Pitch circles', state.view.showPitch, (value) => update((draft) => { draft.view.showPitch = value; })),
      toggleField('Labels and speeds', state.view.showLabels, (value) => update((draft) => { draft.view.showLabels = value; })),
    ], { key: 'view', group: 'planetary' }),

    section('Export', [
      buttonRow([
        button('To cut (DXF)', () => downloadTrainDxf(model, layout, {
          phases: trainPhases(model, layout, result.speeds, 0), name: 'planetary', bore: 4, setFor: (id) => setCuts(model, box, id),
        }), { small: true, title: 'Every gear in its place, full size in millimetres' }),
        button('Report (PDF)', () => openReport(model, { name: 'Planetary gearbox', after: () => update(() => {}) }), { small: true, key: 'report', title: 'Every gear and shaft on a page of its own, with the parts list and how to put it together' }),
        button('Picture (PNG)', () => downloadPng(draw(FILE).node, 'planetary'), { small: true }),
        atLeast('advanced') ? button('SVG', () => downloadSvg(draw(FILE).node, 'planetary'), { small: true }) : null,
        button('Open in the train designer', () => update((draft) => {
          draft.train = migrateTrain(planetaryModel(draft.planetary));
          draft.gearOf = null;
          draft.shaftOf = null;
          draft.selectedId = stages[at].id;
          draft.tool = 'train';
        }), { small: true, primary: true }),
      ].filter(Boolean)),
      stlButtons(parts, 'planetary', { seen: shown.main === 'solid', phases: trainPhases(model, layout, result.speeds, 0) }),
    ], { key: 'export', group: 'planetary' }),
  );

  /* -- teaching -------------------------------------------------------- */

  explainHost.append(...explainStack([
    {
      level: 'simple',
      title: 'Why an epicyclic set behaves the way it does',
      plain: [
        'Stand on the carrier and ride round with the planets. From there the carrier is not moving, and what you see is an ordinary gear train running from the sun, through a planet acting as an idler, to the ring. That single change of viewpoint is all the theory there is.',
        'Translate it back to someone standing on the casing and you get one equation relating all three shafts. Notice what is not in it: the planets. They set where the ring has to be and they share the load between them, but they contribute nothing whatever to the ratio.',
      ],
      formula: [
        'Relative to the carrier:',
        '',
        '  (n_sun − n_carrier) / (n_ring − n_carrier) = − z_ring / z_sun',
        '',
        'which rearranges to the form used everywhere below:',
        '',
        '  z_sun·n_sun + z_ring·n_ring = (z_sun + z_ring)·n_carrier',
      ].join('\n'),
      worked: [
        `z_sun = ${p.zSun}, z_ring = ${zRing}`,
        '',
        `${p.zSun} × (${fmtNum(result.speeds?.['p1.sun'] ?? 0, 5)}) + ${zRing} × (${fmtNum(result.speeds?.['p1.ring'] ?? 0, 5)})`,
        `   = ${fmtNum(p.zSun * (result.speeds?.['p1.sun'] ?? 0) + zRing * (result.speeds?.['p1.ring'] ?? 0), 5)}`,
        '',
        `${p.zSun + zRing} × (${fmtNum(result.speeds?.['p1.carrier'] ?? 0, 5)}) = ${fmtNum((p.zSun + zRing) * (result.speeds?.['p1.carrier'] ?? 0), 5)}`,
        '',
        ratio
          ? `Ratio ${MEMBER_LABEL[p.input]} → ${MEMBER_LABEL[output]} = ${fmtNum(p.inputRpm, 5)} / ${fmtNum(outputRpm, 5)} = ${fmtRatio(ratio)}`
          : 'With nothing held there is no single ratio — two shafts are still free.',
      ].join('\n'),
    },
    stages.length > 1 ? {
      level: 'advanced',
      title: 'What a second stage does',
      plain: [
        'The output of one set turns the input of the next, so the next one starts slow and ends slower. The ratios multiply: two small sets do what one enormous set would have to do.',
        'The torque multiplies along with it. So the first stage hardly works and the last one works hardest, although they are the same gears. That is why the last stage of a real gearbox is often wider or made of something stronger.',
      ],
      formula: 'i = i₁ × i₂ × …\nT_out = T_in × i',
      worked: [
        ...stages.map((node) => { const rpm = result.speeds[`${node.id}.${output}`]; return `${node.name}   ${fmtNum(rpm, 4).padStart(9)} rpm   ${fmtNum(Math.abs(p.inputTorque * p.inputRpm / rpm), 4).padStart(9)} N·m`; }),
        '',
        `${Array(stages.length).fill(fmtNum(ratioOne, 4)).join(' × ')} = ${fmtRatio(ratio)}`,
      ].join('\n'),
    } : null,
    {
      level: 'advanced',
      title: 'Why most tooth counts will not assemble',
      plain: [
        'Planets have to be spaced evenly, or the set is out of balance and the carrier bearings take the difference. But a planet can only be dropped in where the sun has a space and the ring has a space at the same time, and those two patterns only line up at particular angles.',
        'Work through the arithmetic and it comes down to one condition, which quietly rules out most of the tooth counts people first try.',
      ],
      formula: '(z_sun + z_ring) ÷ number of planets  must be a whole number\n\nand neighbouring planets must clear each other:\n\n  2·r_carrier·sin(π/n)  >  m·(z_planet + 2)',
      worked: [
        `(${p.zSun} + ${zRing}) ÷ ${p.planets} = ${fmtNum((p.zSun + zRing) / p.planets, 6)}   → ${assembly.ok ? 'a whole number, so it assembles' : 'not a whole number, so it does not'}`,
        '',
        `Planet centres sit ${fmtNum((p.m * (p.zSun + p.zPlanet)) / 2, 5)} mm from the axis.`,
        `Adjacent centres are ${fmtNum(gap.spacing, 5)} mm apart; a planet is ${fmtNum(gap.tipDiameter, 5)} mm across the tips.`,
        `Clearance = ${fmtNum(gap.clearance, 4)} mm   → ${gap.ok ? 'they fit' : 'they collide'}`,
        '',
        counts.length ? `Planet counts that would assemble: ${counts.join(', ')}` : 'No planet count assembles with these teeth.',
      ].join('\n'),
    },
    {
      level: 'advanced',
      title: 'Torque, and why the carrier always takes the most',
      plain: [
        'A lossless gearset cannot store energy, so the three torques must balance. They divide in proportion to the teeth on the sun and the ring, and the carrier gets the sum of both — with the opposite sign, because it is holding the other two apart.',
        'This is why the carrier is always the heavy shaft in a real epicyclic gearbox, and why the ring is usually the one bolted to the casing: it is the member you would otherwise have to build a very stiff shaft for.',
      ],
      formula: 'T_sun : T_ring : T_carrier = z_sun : z_ring : −(z_sun + z_ring)\n\nT_sun + T_ring + T_carrier = 0',
      worked: [
        `${p.zSun} : ${zRing} : −${p.zSun + zRing}`,
        '',
        `Driving the ${p.input} at ${fmtNum(p.inputTorque, 4)} N·m:`,
        `  sun     ${fmtNum(torques.sun, 5).padStart(10)} N·m`,
        `  ring    ${fmtNum(torques.ring, 5).padStart(10)} N·m`,
        `  carrier ${fmtNum(torques.carrier, 5).padStart(10)} N·m`,
        `  sum     ${fmtNum(torques.sun + torques.ring + torques.carrier, 5).padStart(10)} N·m`,
        '',
        `Each of the ${p.planets} planets carries about ${fmtNum(Math.abs(torques.sun) / p.planets, 4)} N·m of the sun's share — which is the real reason for fitting more than one.`,
      ].join('\n'),
    },
  ].filter(Boolean)));

  const more = counts.find((n) => n > p.planets && n <= 8 && neighbourClearance({ m: p.m, zSun: p.zSun, zPlanet: p.zPlanet, count: n }).ok);
  const fewer = [...counts].reverse().find((n) => n < p.planets);
  return {
    frame: (seconds) => shown.apply(trainPhases(model, layout, result.speeds, seconds)),
    touch: {
      headline: ratio ? `${stages.length > 1 ? `${stages.length} stages` : `${MEMBER_LABEL[p.input]} in, ${MEMBER_LABEL[output].toLowerCase()} out`} · ${fmtRatio(ratio)}` : 'Hold one member to get a ratio',
      // The labels stand outside the rim here, so it is those the buttons clear.
      anchor: shown.big.node.querySelector('.overlay'),
      actions: [{ label: 'Teeth', sheet: 'teeth' }, { label: 'What drives, what is held', sheet: 'members' }],
      addTitle: 'Add to this set',
      // Only the numbers of planets that space out evenly and clear each other.
      adds: [...(more ? [{
        label: more - p.planets === 1 ? 'One more planet' : `${more - p.planets} more planets`,
        note: `${more} in all. They share the load; the ratio stays the same.`,
        run: () => patch({ planets: more }),
      }] : []), ...(atLeast('advanced') && ratio && p.stages < MAX_STAGES ? [{
        label: 'Another stage', note: `The ${output} of the last one turns the ${p.input} of the next. The ratios multiply.`,
        run: () => patch({ stages: stages.length + 1, shown: stages.length + 1 }),
      }] : [])],
      remove: stages.length > 1 ? {
        label: `Take ${stages.at(-1).name} away`, run: () => patch({ stages: stages.length - 1, shown: stages.length - 1 }),
      } : fewer ? {
        label: `Go down to ${fewer} planet${fewer === 1 ? '' : 's'}`, run: () => patch({ planets: fewer }),
      } : null,
    },
  };
}

function configurationTable(p, zRing, patch) {
  const rows = configurations(p.zSun, zRing);
  const selected = rows.findIndex((row) => row.fixed === p.fixed && row.input === p.input);

  return table(
    [
      { key: 'held', label: 'Held' },
      { key: 'drive', label: 'In → out' },
      { key: 'ratio', label: 'Ratio', num: true },
      { key: 'direction', label: 'Turns' },
    ],
    rows.map((row) => ({
      held: MEMBER_LABEL[row.fixed],
      drive: `${MEMBER_LABEL[row.input]} → ${MEMBER_LABEL[row.output]}`,
      ratio: fmtRatio(row.reduction),
      direction: row.reverses ? 'opposite' : 'same',
      _row: row,
    })),
    {
      selectedIndex: selected,
      onRowClick: (row) => patch({ fixed: row._row.fixed, input: row._row.input }),
    },
  );
}
