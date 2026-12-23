/**
 * One shaft and everything on it.
 *
 * It works on a shaft of its own, or on any shaft out of the gear train, and it
 * never knows the difference: a shaft of its own is kept as a train with one
 * shaft in it, so every rule about gears, bearings and boxes is the same rule.
 * Changes to a shaft out of the train go straight into the train.
 */

import { el } from '../dom.js';
import {
  section, numberField, selectField, toggleField, chipField, stat, bannerList, buttonRow, button, table, atLeast,
} from '../widgets.js';
import { buildTopView } from '../top-view.js';
import { buildShaftView } from '../shaft-view.js';
import { buildForceView } from '../force-view.js';
import { placeViews, viewChips } from '../views.js';
import { note } from '../moments.js';
import { buildView3d } from '../view3d.js';
import { assemblyOf, shaftPart } from '../../assembly.js';
import { FILE, shaftSizeFields, runsInFields, onShaftFields, sameShaftLine, exitField, endOf, STUCK } from './train.js';
import { partById, partName } from '../../stages.js';
import { nodeById, addGear, removeNode, updateShaft, updateNode, childrenOf, widthOf, isWheel } from '../../train.js';
import { trainPhases } from '../../phase.js';
import { workOut } from '../../bench.js';
import { shaftGroups, applyGearSettings, boreSpecOf } from '../../gearbox.js';
import { partLabel, partKey, partNote, PART_NAME, STEP_NAME, stepRows } from '../../shaft.js';
import { wordFor } from '../../motor.js';
import { shaftLoads, assumedLoads, shaftDuty, beamOf, PLANES } from '../../loads.js';
import { bushProblems, BUSH } from '../../loads.js';
import { showBig, pickViews } from '../../views.js';
import { factorsOf, materialOf } from '../../strength.js';
import { BORE_TYPES } from '../../bore.js';
import { explainStack } from '../explain.js';
import { openReport } from '../report.js';
import { fmtNum, fmtHours } from '../../format.js';
import { downloadSvg, downloadPng, downloadShaftDxf, downloadStl } from '../export.js';

export const meta = { id: 'shaft', label: 'Shafts and bearings', short: 'Shaft', views: true };

const mm = (value) => fmtNum(Math.round(value * 10) / 10, 5);

export function render(ctx) {
  const { state, stage, sidebar, readout, banners, explainHost, update } = ctx;
  const own = !partById(state.train, state.shaftOf);
  const model = own ? state.shaft : state.train;
  const change = (fn) => update((draft) => { const key = own ? 'shaft' : 'train'; draft[key] = fn(draft[key]); });

  const { layout, result, box, red } = workOut(model);
  const shaft = box.shafts.find((s) => s.id === (own ? model.nodes[0].id : state.shaftOf)) || box.shafts[0];
  const { design } = shaft;
  const topEnd = shaft.marks ? 'left end' : 'top end';
  const patch = (values) => change((m) => updateShaft(m, shaft.id, values));
  const loads = own ? assumedLoads(model, box, shaft) : shaftLoads(model, box, result)[shaft.id];
  const duty = shaftDuty(shaft, loads);

  const wanted = own ? state.shaftGear : state.selectedId;
  const gearId = shaft.gearIds.includes(wanted) ? wanted : shaft.gearIds[0];
  const gear = partById(model, gearId);
  const pick = (id) => update((draft) => { draft[own ? 'shaftGear' : 'selectedId'] = id; draft.shaftPart = null; });

  // Anything on the shaft can be picked, by its number or by itself. A gear is
  // remembered as the gear it is in the train; the rest belong to this page only.
  const picked = state.shaftPart === NOTHING ? null
    : design.parts.find((p) => !p.id && partKey(p) === state.shaftPart) ?? design.parts.find((p) => p.id === gearId);
  const pickPart = (key) => {
    if (shaft.gearIds.includes(key)) pick(key);
    else update((draft) => { draft.shaftPart = key; });
    ctx.openSection('on');
  };
  const nameOf = (id) => partName(model, id);
  // A planetary set sits at one end of the shaft, or at both.
  const stuck = shaft.floats || shaft.fast;
  const beam = beamOf(shaft, loads, own ? 'worst' : state.view.plane);

  /* -- drawing --------------------------------------------------------- */

  const drawShaft = (room) => buildShaftView(shaft, {
    dowels: box.dowels.filter((p) => p.shaftId === shaft.id && p.length),
    wall: box.wall, showGrid: ctx.drawing.showGrid, picked: picked && room !== FILE ? partKey(picked) : null, ...room,
    onPick: room.small || room === FILE ? null : pickPart,
  });
  const drawBox = (room) => buildTopView(model, layout, box, {
    selectedShaft: picked ? shaft.id : null, red: room === FILE ? null : red, showGrid: ctx.drawing.showGrid, showLabels: state.view.showLabels, ...room,
    onPick: room.small || own ? null : (id) => update((draft) => { draft.shaftOf = id; draft.selectedId = id; draft.shaftPart = null; }),
  });
  const views = {
    gears: { label: 'Shaft', caption: shaft.name, aspect: 2.2, draw: drawShaft },
    box: { label: 'Forces', caption: 'What pushes on it', aspect: 1.9, draw: (room) => buildForceView(shaft, beam, { ...room, nameOf }) },
  };
  // The shaft and what is fastened to it, with its gears seen through.
  const near = Math.max(design.thickest, ...shaft.gearIds.map((id) => box.gears.find((g) => g.id === id).r));
  views.solid = {
    label: '3D', caption: 'In 3D', aspect: 1.4,
    draw: (room) => buildView3d(assemblyOf(model, layout, box)
      // A part of a planetary set goes by the name of what turns: the whole set is on three shafts.
      .map((p) => (p.nodeId ? { ...p, nodeId: p.angleKey ?? p.nodeId } : p))
      .filter((p) => p.shaftId === shaft.id || shaft.gearIds.includes(p.nodeId))
      .map((p) => (p.nodeId ? { ...p, kind: 'ghost' } : p)), {
      room, red, of: `shaft ${shaft.id}`,
      bounds: { x0: shaft.x - near, x1: shaft.x + near, y0: shaft.y - near, y1: shaft.y + near, z0: design.z0, z1: design.z1 },
      selected: (p) => !!picked && (p.part || p.nodeId) === partKey(picked),
      onPick: (p) => { if (!p) clear(); else if (p.part || p.nodeId) pickPart(p.part || p.nodeId); else ctx.openSheet?.('shaft'); },
    }),
  };
  views.place = { label: 'In the box', caption: 'In the box, from above', aspect: box.size.length / box.size.width, draw: drawBox };
  const can = Object.keys(views);
  const forces = () => update((draft) => Object.assign(draft.view, showBig(draft.view, pickViews(draft.view, can).main === 'box' ? 'gears' : 'box', can)));
  const graph = { label: 'Forces and bending', pressed: pickViews(state.view, can).main === 'box', run: forces };
  const shown = placeViews(ctx, views, graph);

  /* -- numbers --------------------------------------------------------- */

  const limit = factorsOf(model).bend;
  const use = duty.worst.stress / limit;
  // Its own bushes, or on a shaft that stands still those of the gears that turn on it.
  const rub = duty.rub ?? (shaft.still ? [...duty.loose].sort((a, b) => b.use - a.use)[0] : null);
  readout.append(
    stat('Length', mm(design.length), { accent: true, note: 'mm, end to end' }),
    shaft.motor ? stat('Thickness', `Ø${mm(shaft.d)}`, { note: `mm, and it comes with the ${wordFor(shaft.motor)}` }) : shaft.hex === 'bar' ? stat('Cut from', mm(shaft.flats), {
      note: 'mm hex bar, across the flats', info: 'Hex bar is measured across the flats, like a spanner. From corner to corner it is 15% more.',
    }) : stat('Cut from', `Ø${mm(Math.ceil(design.thickest))}`, {
      note: 'mm round bar', info: 'The thickest place on the shaft is the end stop, so that decides the bar you start with.',
    }),
    stat('Carries', shaft.torque === null ? '—' : fmtNum(shaft.torque, 3), {
      level: 'advanced',
      note: `N·m at ${Number.isFinite(shaft.rpm) ? fmtNum(Math.abs(shaft.rpm), 4) : '—'} rpm`,
    }),
    stat('Working at', `${Math.round(use * 100)}%`, {
      level: 'advanced',
      note: `of what steel takes, at the ${STEP_NAME[duty.worst.step.kind].toLowerCase()}`,
      info: `Bending and twisting together, against ${fmtNum(limit, 4)} MPa. That is low for steel on purpose: a shaft bends the other way every half turn, and a key slot is where a crack starts.`,
    }),
    rub ? stat('Bushes work at', `${Math.round(rub.use * 100)}%`, {
      level: 'advanced',
      note: 'of what oily bronze takes',
      info: `Whichever is worst: how hard the shaft presses (up to ${BUSH.p} MPa), how fast it rubs (up to ${BUSH.v} m/s), or the two together (${BUSH.pv}), which is what makes it hot. A bush has no date it fails on. It slowly wears oval.`,
    }) : stat('Bearings last', duty.hours === Infinity ? '—' : fmtHours(duty.hours), {
      level: 'advanced',
      note: stuck || shaft.motor ? 'it has none, and needs none' : duty.hours === Infinity ? 'nothing pushes on them' : 'nine out of ten reach this',
      info: 'How long until the first pits in the balls or rings, from the load and the speed alone. Dirt and dry grease end most bearings long before that.',
    }),
  );

  /* -- warnings -------------------------------------------------------- */

  const problems = own ? [...box.problems] : [
    ...design.problems,
    ...box.problems.filter((p) => !design.problems.includes(p) && p.text.includes(shaft.name)),
  ];
  problems.push(...bushProblems(shaft, duty));
  if (use > 1) {
    problems.push({
      level: 'warn',
      text: `The shaft is overloaded: ${fmtNum(duty.worst.stress, 3)} MPa at the ${STEP_NAME[duty.worst.step.kind].toLowerCase()}, where it is ${mm(duty.worst.d)} mm thick. Make it thicker, or move the gears nearer the bearings.`,
    });
  }
  banners.append(...bannerList(problems, { emptyText: 'This shaft goes together, and it is strong enough.' }));

  /* -- sidebar --------------------------------------------------------- */

  const fixOf = (id) => boreSpecOf(partById(model, id), shaft).type;
  const held = shaft.gearIds.filter((id) => design.parts.some((p) => p.id === id && p.held && !p.loose));
  const fixing = held.every((id) => fixOf(id) === fixOf(held[0])) ? fixOf(held[0]) : null;
  // Nobody cuts a key slot in the shaft of a small motor: it has a flat, or it is round.
  const holds = Object.values(BORE_TYPES).filter((t) => !shaft.motor || t.id === 'plain' || (t.id === 'flat' && design.flat));
  const fixAll = (boreType) => change((m) => held.reduce((next, id) => applyGearSettings(next, id, {
    boreType, boreSlotWidth: 0, boreSlotDepth: 0, boreCount: 0, boreMajor: 0,
  }), m));
  const hung = childrenOf(model, gearId).length;
  const removable = gear.link === 'shaft';
  const addOne = () => { note('add'); update((draft) => {
    const key = own ? 'shaft' : 'train';
    const last = partById(model, shaft.gearIds[shaft.gearIds.length - 1]);
    const { model: next, id } = addGear(draft[key], last.of ?? last.id, 'shaft', { z: 20, fix: last.fix, ...(last.of ? { parentMember: last.member } : {}) });
    // Past a planetary set there is only one side left to go on.
    if (shaft.shut.bottom) nodeById(next, id).side = 'below';
    draft[key] = next;
    draft[own ? 'shaftGear' : 'selectedId'] = id;
    draft.shaftPart = null;
  }); };
  const removeOne = () => update((draft) => {
    const key = own ? 'shaft' : 'train';
    draft[key] = removeNode(draft[key], gearId);
    draft[own ? 'shaftGear' : 'selectedId'] = gear.parent;
  });
  const removeLabel = `Remove ${gear.name || gearId}${hung ? ' and what hangs on it' : ''}`;
  // Written once, used where the part is picked and in the list of stops.
  const stopField = () => (shaft.hex === 'bar' ? el('p', { class: 'field__hint', text: 'Hex bar is no thicker anywhere, so it has no end stop of its own. Something loose holds the gears from both sides.' }) : chipField('End stop', [
    { value: 'top', label: endOf(shaft, 'top') }, { value: 'bottom', label: endOf(shaft, 'bottom') }, { value: 'none', label: 'None' },
  ], design.stop, (stop) => patch({ stop }), {
    info: 'A thick ring turned out of the shaft itself. The gears slide on from the other side until they meet it.',
  }));
  const holdField = () => chipField(shaft.hex === 'bar' ? 'Gears held by' : 'Other side held by', [
    { value: 'collar', label: 'Collar', title: 'Slides on and is held by a grub screw. Easy to move.' },
    { value: 'ring', label: 'Snap ring', title: 'Springs into a groove. Thin and cheap.' },
    { value: 'none', label: 'Nothing' },
  ], shaft.settings.hold || design.parts.find((p) => ['collar', 'ring'].includes(p.kind))?.kind || 'none', (hold) => patch({ hold }));
  const fixedField = () => (shaft.bearings.length > 1 && !shaft.still ? chipField('Held bearing', [{ value: 'top', label: endOf(shaft, 'top') }, { value: 'bottom', label: endOf(shaft, 'bottom') }], design.fixed, (fixed) => patch({ fixed }), {
    info: 'The one that may not slide. It takes any push along the shaft; the other is left free, so the shaft can grow as it warms up.',
  }) : null);
  const ownField = { stop: stopField, collar: holdField, ring: holdField, bearing: () => [...runsInFields(shaft, patch), fixedField()], nut: () => runsInFields(shaft, patch), motor: () => runsInFields(shaft, patch) }[picked?.kind];
  const loose = picked?.kind === 'motor' ? { label: `Take the ${wordFor(shaft.motor)} off`, run: () => patch({ motor: undefined }) } : ['stop', 'collar', 'ring'].includes(picked?.kind) ? {
    label: `Take off the ${PART_NAME[picked.kind].toLowerCase()}`,
    run: () => { patch(picked.kind === 'stop' ? { stop: 'none' } : { hold: 'none' }); },
  } : null;
  const push = beam?.pushes.find((p) => picked && (p.kind === 'gear' ? p.id === picked.id : picked.kind === 'bearing' && p.side === picked.side));
  const clear = () => { if (picked) update((draft) => { draft.shaftPart = NOTHING; }); };

  const backToTrain = () => update((draft) => { draft.selectedId = gearId; draft.tool = 'train'; });

  sidebar.append(...[
    section('Which shaft', [
      selectField('Working on', [
        { value: '', label: 'A shaft of its own' },
        ...gearboxShafts(state.train).map((s) => ({ value: s.id, label: `${s.name}, from the gear train` })),
      ], own ? '' : shaft.id, (id) => update((draft) => {
        draft.shaftOf = id || null;
        if (id) draft.selectedId = id;
        draft.shaftPart = null;
      }), {
        key: 'shaft-of',
        hint: own ? 'Pick a shaft from the gear train to design that one.'
          : 'Every change here goes straight into the gear train. Pick the next shaft when this one is done.',
      }),
      own ? null : buttonRow([button('Back to the gear train', backToTrain, { small: true, primary: true, key: 'back-to-train' })]),
    ], { key: 'which', group: 'shaft' }),

    section('What is on it', [
      picked ? el('div', { class: 'part-card' }, [
        el('p', { class: 'part-card__name' }, [el('span', { class: 'part-card__n', text: String(picked.n) }), partLabel(picked)]),
        el('p', { class: 'muted', text: partNote(picked, { fixed: design.fixed, alone: shaft.bearings.length === 1 }) }),
        el('dl', { class: 'dims' }, [
          ['Along the shaft', `${mm(lengthOf(picked))} mm`],
          !shaft.motor ? ['Starts at', `${mm(picked.z0 - design.z0)} mm from the ${topEnd}`] : picked.kind === 'motor' ? null
            : ['Starts at', `${mm(shaft.motor.side === 'top' ? picked.z0 - design.z0 : design.z1 - picked.z1)} mm from the ${wordFor(shaft.motor)}`],
          picked.D ? ['Across', `Ø${mm(picked.D)} mm`] : null,
          push && atLeast('advanced') ? [picked.kind === 'bearing' ? `Pushes back (F${push.n})` : 'Pushes the shaft', `${fmtNum(Math.hypot(push.f, push.across ?? 0), 3)} N`] : null,
        ].filter(Boolean).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
      ]) : el('p', { class: 'muted', text: 'Click a number in the drawing, or a row here, to see what it is.' }),
      ...(atLeast('advanced') && ownField ? [ownField()].flat() : []),
      loose ? buttonRow([button(loose.label, loose.run, { small: true, key: 'on-loose' })]) : null,
      table([{ key: 'n', label: '#', num: true }, { key: 'what', label: shaft.marks ? 'From left to right in the drawing' : 'From the top of the box down' }],
        design.parts.map((part) => ({ n: part.n, what: partLabel(part), key: partKey(part) })), {
          onRowClick: (row) => pickPart(row.key), selectedIndex: design.parts.indexOf(picked),
        }),
      gear.of ? el('p', { class: 'field__hint', text: `${gear.name} is part of a planetary set, so its teeth and width are set with the whole set, in the gear train.` }) : null,
      gear.kind === 'gear' && !gear.of ? numberField(`Teeth on ${gear.name || gearId}`, gear.z, (z) => change((m) => updateNode(m, gearId, { z })), {
        min: 6, max: 400, step: 1, integer: true, key: 'on-teeth',
      }) : null,
      gear.kind === 'gear' && !gear.of && !isWheel(gear) ? numberField(`Width of ${gear.name || gearId}`, widthOf(model, gear), (width) => change((m) => updateNode(m, gearId, { width })), {
        min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'on-width',
      }) : null,
      ...(atLeast('advanced') && !gear.of ? onShaftFields(model, gear, change) : []),
      buttonRow([
        stuck ? null : button('Add a gear', addOne, { small: true, key: 'on-add' }),
        removable ? button(removeLabel, removeOne, { small: true, key: 'on-remove' }) : null,
      ].filter(Boolean)),
    ], { key: 'on', group: 'shaft', info: 'The numbers match the drawing. Click any of them, there or here, to see what it is and what it is for.' }),

    section('The shaft', [
      ...sameShaftLine(model, shaft),
      own ? numberField('Torque', model.inputTorque, (inputTorque) => change((m) => ({ ...m, inputTorque })), {
        min: 0, max: 100000, step: 1, unit: 'N·m', key: 'own-torque', hint: 'How hard it is turned. The size follows from this.',
      }) : null,
      own && atLeast('advanced') ? numberField('Speed', model.drives[shaft.id] ?? 0, (rpm) => change((m) => ({ ...m, drives: { [shaft.id]: rpm } })), {
        min: 0, max: 100000, step: 10, unit: 'rpm', key: 'own-rpm',
      }) : null,
      stuck ? el('p', { class: 'field__hint', text: STUCK[shaft.fast ? 'fast' : 'floats'] }) : null,
      ...shaftSizeFields(shaft, patch),
      shaft.still ? null : exitField(model, shaft, change, [{ value: 'none', label: 'Neither' }]),
      held.length && !shaft.still ? chipField('Gears are held by', holds.map((t) => ({ value: t.id, label: t.label, title: t.hint })),
        fixing, fixAll, { info: 'What makes the gears turn with the shaft. All the gears on one shaft should be fixed the same way, because they slide on over each other’s seats.' }) : null,
      held.length && !shaft.still ? el('p', { class: 'field__hint', text: fixing ? BORE_TYPES[fixing].hint : 'These gears are fixed in different ways.' }) : null,
    ], { key: 'shaft', group: 'shaft' }),

    shaft.motor ? null : section('Stops, collars and ends', [
      shaft.floats ? el('p', { class: 'field__hint', text: 'The gears are pressed on flush with its ends. The planets are right beside them, so there is no room for a ring or a collar.' }) : stopField(),
      design.stop === 'none' ? null : numberField('End stop diameter', design.parts.find((p) => p.kind === 'stop').D, (stopD) => patch({ stopD }), {
        min: 1, max: 600, step: 1, unit: 'mm', key: 'stop-d',
      }),
      shaft.floats ? null : holdField(),
      shaft.hex || shaft.floats ? null : chipField('Ends', [
        { value: 'stepped', label: 'Stepped down' }, { value: 'straight', label: 'Same all along' },
      ], shaft.settings.ends || (shaft.bearingSeries === 'press' ? 'straight' : 'stepped'), (ends) => patch({ ends }), {
        info: 'A step gives each bearing an edge to be pressed up against, and lets it slide on without scraping over the gear seat.',
      }),
      shaft.exit === 'none' ? null : numberField('How far it sticks out', design.steps.find((s) => s.kind === 'end') ? lengthOf(design.steps.find((s) => s.kind === 'end')) : 0, (tail) => patch({ tail }), {
        min: 1, max: 1000, step: 1, unit: 'mm', key: 'tail',
      }),
      shaft.exit === 'none' ? null : toggleField('Key slot in that end', design.cuts.some((c) => c.for === 'end'), (on) => patch({ tailFix: on ? 'keyway' : 'plain' })),
      fixedField(),
    ], { key: 'stops', group: 'shaft' }),

    section('Room along the shaft', [
      numberField('Gap beside the gears', box.clearance, (clearance) => change((m) => ({ ...m, box: { ...m.box, clearance } })), {
        min: 0.5, max: 200, step: 1, unit: 'mm', key: 'room-gap', hint: 'The end stop and the collar have to fit in this.',
      }),
      numberField('Wall', box.wall, (wall) => change((m) => ({ ...m, box: { ...m.box, wall } })), {
        min: 0.5, max: 100, step: 1, unit: 'mm', key: 'room-wall', hint: own ? null : 'These two belong to the whole gearbox.',
      }),
    ], { key: 'room', group: 'shaft' }),

    section('Every step', [
      table([
        { key: 'what', label: shaft.marks ? 'From the left' : 'From the top' }, { key: 'd', label: 'Ø mm', num: true }, { key: 'l', label: 'Long, mm', num: true },
      ], stepRows(design).steps),
      design.cuts.length ? table([
        { key: 'what', label: 'Cut into it' }, { key: 'size', label: 'mm', num: true }, { key: 'at', label: 'Starts at', num: true },
      ], stepRows(design, nameOf).cuts) : null,
    ], { key: 'steps', group: 'shaft', info: `Measured from the ${topEnd} of the shaft.` }),

    section('Loads', [
      buttonRow([button(graph.pressed ? 'Back to the shaft' : 'Show the force diagrams', forces, { small: true, primary: !graph.pressed, key: 'show-forces' })]),
      own ? null : chipField('Seen from', Object.entries(PLANES).map(([value, label]) => ({ value, label })), state.view.plane, (plane) => update((draft) => { draft.view.plane = plane; }), {
        info: 'The gears do not all push the same way, so the drawing can only show one direction at a time. “Where it bends most” turns it so the biggest bend lies flat on the page.',
      }),
      duty.bearings.length ? table([
        { key: 'side', label: shaft.still ? 'End' : 'Bearing' }, { key: 'load', label: 'Pushes with, N', num: true }, { key: 'life', label: 'Lasts', num: true },
      ], duty.bearings.map((b) => ({
        side: `${endOf(shaft, b.side)}${{ slot: ', clamped', bolt: ', bolted', press: ', pressed in', motor: `, the ${wordFor(shaft.motor)}` }[shaft.bearing.kind] ?? (b.fixed ? ', held' : ', free to slide')}`, load: fmtNum(b.radial, 3), life: !b.hours || b.hours === Infinity ? '—' : fmtHours(b.hours),
      }))) : el('p', { class: 'field__hint', text: stuck ? STUCK[shaft.fast ? 'fast' : 'floats'] : 'There are no bearings on it.' }),
      el('dl', { class: 'dims' }, [
        ['Most bending', `${fmtNum(duty.statics?.moment ?? 0, 3)} N·m`],
        ['Worst stress', `${fmtNum(duty.worst.stress, 3)} MPa`],
        ['Push along the shaft', `${fmtNum(duty.statics?.axial ?? 0, 3)} N`],
        ...design.keys.map((k) => [`Key in ${k.for === 'end' ? 'the end' : nameOf(k.for)} takes`, `${fmtNum(k.torque, 3)} N·m`]),
        ...design.grips.map((g) => [`${design.flat ? 'The flat' : 'Hexagon'} in ${g.name} takes`, `${fmtNum(g.torque, 3)} N·m`]),
      ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
      own ? el('p', { class: 'field__hint', text: 'Taken as if every gear on it passed on all of the torque, pushing the same way. Design it in the gear train to have the real directions.' }) : null,
    ], { key: 'loads', group: 'shaft' }),

    section('Putting it together', [
      el('ol', { class: 'steps-list' }, design.order.map((line) => el('li', { text: line }))),
    ], { key: 'order', group: 'shaft' }),

    section('View', [
      ...viewChips(state, update, views),
      toggleField('Grid', state.view.showGrid, (value) => update((draft) => { draft.view.showGrid = value; })),
    ], { key: 'view', group: 'shaft' }),

    section('Export', [
      buttonRow([
        shaft.motor ? null : button('To make (DXF)', () => downloadShaftDxf(design), { small: true, primary: true, title: 'The bare shaft at full size, for any drawing or machining program' }),
        shaft.motor ? null : button('To print (STL)', () => downloadStl(shaftPart(shaft), 'shaft'), { small: true, title: 'A 3D file of the bare shaft, in millimetres' }),
        button('Report (PDF)', () => openReport(model, { id: gearId, own, scopes: own ? ['pair', 'gear'] : ['pair', 'gear', 'all'], name: `Shaft ${shaft.name}`, after: () => update(() => {}) }), { small: true, key: 'report', title: 'This shaft and a gear on it on paper, with every size and the sums behind them' }),
        button('Picture (PNG)', () => downloadPng(drawShaft(FILE).node, 'shaft'), { small: true }),
        atLeast('advanced') ? button('Forces (PNG)', () => downloadPng(buildForceView(shaft, beam, { ...FILE, nameOf }).node, 'shaft-forces'), { small: true }) : null,
        atLeast('advanced') ? button('SVG', () => downloadSvg(drawShaft(FILE).node, 'shaft'), { small: true }) : null,
      ].filter(Boolean)),
      el('p', { class: 'field__hint', text: shaft.motor ? `There is no DXF or STL of it, because this shaft comes with the ${wordFor(shaft.motor)}.` : 'The DXF is the bare shaft at full size: its outline, its key slots as seen from above, and its centre line.' }),
    ], { key: 'export', group: 'shaft' }),
  ].filter(Boolean));

  /* -- teaching -------------------------------------------------------- */

  explainHost.append(...explainStack(shaftPanels({ shaft, design, duty, own, limit, beam, nameOf })));

  const fixed = fixing !== 'plain';
  return {
    frame: (seconds) => shown.apply(trainPhases(model, layout, result.speeds, seconds)),
    clear,
    touch: {
      headline: shaft.motor ? `${partLabel(design.parts.find((p) => p.kind === 'motor'))} · Ø${mm(shaft.d)}, ${mm(design.length)} mm long` : `${mm(design.length)} mm long · ${shaft.hex === 'bar' ? `hex ${mm(shaft.flats)}` : `Ø${mm(Math.ceil(design.thickest))}`} bar`,
      anchor: shown.main === 'box' || !picked ? null : shown.main === 'solid' ? shown.big.node
        : shown.big.node.querySelector(`[data-part="${CSS.escape(partKey(picked))}"]:not(.balloon), [data-shaft="${CSS.escape(shaft.id)}"]`),
      camera: shown.big.camera,
      graph,
      actions: !picked ? [] : [
        own ? null : { label: '‹ Gear train', run: backToTrain },
        { label: picked.id ? nameOf(picked.id) : PART_NAME[picked.kind], sheet: 'on' },
        { label: 'Shaft', sheet: 'shaft' },
      ].filter(Boolean),
      addTitle: 'Put on this shaft',
      adds: [
        { label: 'Another gear', note: 'It goes on next to the last one, with a spacer between.', run: addOne },
        ...(shaft.motor || design.parts.some((p) => ['collar', 'ring', 'screw'].includes(p.kind)) ? [] : [
          { label: 'Snap ring', note: 'Springs into a groove and keeps the gears on.', run: () => patch({ hold: 'ring' }) },
          { label: 'Collar', note: 'Slides on, held by a grub screw.', run: () => patch({ hold: 'collar' }) },
        ]),
        ...(design.stop === 'none' && shaft.hex !== 'bar' && !shaft.motor ? [{ label: 'End stop', note: 'A thick ring the gears come to rest against.', run: () => patch({ stop: undefined }) }] : []),
        ...(fixed || !held.length || shaft.still ? [] : holds.filter((t) => t.id !== 'plain').map((t) => ({ label: t.label, note: t.hint, run: () => fixAll(t.id) }))),
      ],
      remove: !picked || shown.main === 'box' ? null : loose || (!picked.id ? null : removable ? { label: removeLabel, run: removeOne }
        : fixed && fixing ? { label: `Remove the ${BORE_TYPES[fixing].label.toLowerCase()}`, run: () => fixAll('plain') } : null),
    },
  };
}

const lengthOf = (part) => part.z1 - part.z0;
/** What `shaftPart` holds when the background was clicked. */
const NOTHING = 'none';
const gearboxShafts = (model) => [...shaftGroups(model)].map(([id, gears]) => ({ id, name: gears.map((g) => g.name || g.id).join(' + ') }));

/** The three diagrams, worked out the way you would with a pencil. */
function beamPanel(beam, nameOf) {
  const bearings = beam.pushes.filter((p) => p.kind === 'bearing');
  const gears = beam.pushes.filter((p) => p.kind === 'gear');
  const [a, b] = bearings;
  const n = (v) => fmtNum(Math.abs(v) < 1e-6 ? 0 : v, 4);
  const { moment, shear, twist } = beam.curves;
  return {
    level: 'advanced',
    title: 'The shaft as a beam',
    plain: [
      'Turn the shaft on its side and it is a beam on two supports. The gears push on it, the bearings push back, and all of it together has to come to nothing, or the shaft would fly off.',
      'To find one bearing, stand at the other and add up the turning effect of every push. Then walk along the shaft from one end: the shear force jumps at every push, and the bending is the area under the shear so far. So the bending is always biggest where the shear changes sides, and that is where a shaft breaks.',
      'Slanted teeth also push along the shaft, at the edge of the gear. That tips the shaft, which is the sudden step in the bending diagram.',
    ],
    formula: 'ΣF = 0\nΣM = 0\nM(z) = area under the shear, up to z',
    worked: [
      ...gears.map((p) => `${nameOf(p.id).padEnd(16)} ${n(p.f).padStart(8)} N, ${mm(p.z - bearings[0].z)} mm from F1`),
      ...bearings.map((p) => `F${p.n}, ${p.side.padEnd(11)} ${n(p.f).padStart(8)} N`),
      `added up         ${n(beam.pushes.reduce((sum, p) => sum + p.f, 0)).padStart(8)} N`,
      '',
      b && gears.every((p) => Math.abs(p.along) < 1e-6) ? `Standing at F1: F2 = −(${gears.map((p) => `${n(p.f)} × ${mm(p.z - a.z)}`).join(' + ')}) / ${mm(b.z - a.z)} = ${n(b.f)} N\n` : '',
      `Most shear     ${n(Math.abs(shear.most.v))} N`,
      `Most bending   ${n(Math.abs(moment.most.v))} N·m, ${mm(moment.most.z - beam.z0)} mm from the left end`,
      `Most torque    ${n(Math.abs(twist.most.v))} N·m`,
    ].join('\n'),
  };
}

/** Every explanation of one shaft. The report prints them too. */
export function shaftPanels({ shaft, design, duty, own, limit, beam, nameOf }) {
  const { steps } = design;
  const seat = steps.find((s) => ['seat', 'spline', 'hex'].includes(s.kind));
  const chain = steps.map((s) => `${STEP_NAME[s.kind].padEnd(20)} ${s.hex ? ' ' : 'Ø'}${mm(s.hex?.flats ?? s.d).padStart(5)}   ${mm(lengthOf(s)).padStart(6)} mm`);
  const key = design.keys.find((k) => k.for !== 'end') || design.keys[0];
  const { worst, statics } = duty;
  const rub = duty.rub ?? duty.loose[0];
  const { motor } = shaft;
  const reach = Math.max(...design.parts.filter((p) => p.kind === 'gear').map((p) => Math.abs((p.z0 + p.z1) / 2 - (motor?.side === 'bottom' ? design.z1 : design.z0))));
  return [
    motor?.servo ? {
      level: 'simple',
      title: 'How a servo turns a gear',
      plain: [
        'A servo does not go round and round. It turns to the angle it is told, feels where it is, and pushes back when something moves it. That makes it right for things that go there and back, such as a rack or a gripper.',
        'Its shaft is short and has tiny teeth nobody wants to copy. So it comes with a plastic arm that fits on them, and the gear has a hollow in the shape of that arm. The arm lies in it and turns the gear.',
        'The servo has bearings of its own, so this shaft needs none in the box. The gear hangs on them, and that is why the box puts it exactly where the arm is and no further away.',
      ],
      formula: 'how far a gear behind it turns = angle of the servo × teeth here / teeth there',
      worked: `The servo turns   ${mm(motor.servo.angle)}°\nThe arm is   ${mm(motor.servo.arm.reach)} mm from the ears, and ${mm(motor.servo.arm.thick)} mm thick${statics ? `\nSideways push   ${fmtNum(duty.bearings[0]?.radial ?? 0, 3)} N` : ''}`,
    } : motor ? {
      level: 'simple',
      title: 'Why this shaft has no bearings in the box',
      plain: [
        'It is the shaft of the motor itself. The motor has two bearings inside, and they hold everything that is on it. A third one in the box would never line up exactly with those two, and the three would fight each other.',
        'So the gear hangs on the end of a stick. The further from the motor it sits, the harder the same push bends the shaft and wears the bearings. That is why the gear goes as close to the wall as it can.',
        'The motor has to be right in the middle too. That is what the low rim round its shaft is for: it drops into the big hole. The screws only pull the motor against the wall.',
      ],
      formula: 'bending = sideways push × how far out the gear is',
      worked: statics ? `Sideways push   ${fmtNum(duty.bearings[0]?.radial ?? 0, 3)} N\nMiddle of the last gear   ${mm(reach)} mm from the motor\nMost bending   ${fmtNum(statics.moment, 3)} N·m` : `Middle of the last gear   ${mm(reach)} mm from the motor`,
    } : {
      level: 'simple',
      title: 'Why a shaft has steps',
      plain: [
        'Everything on a shaft has to slide on from an end, and then stop in the right place. So a shaft is thickest somewhere in the middle and gets thinner towards both ends. Every step down is an edge that something rests against.',
        `The thickest part here is the end stop. The gears slide on from the other side until they touch it, and something on the far side keeps them there. ${shaft.still ? 'Then the ends go into the wall.' : 'Then a bearing is pressed onto each thin end, up to its own step.'}`,
      ],
      formula: 'bearing seat < gear seat < end stop\n\nlength = all the steps added up',
      worked: [...chain, `${''.padEnd(29)}${mm(design.length).padStart(6)} mm`].join('\n'),
    },
    shaft.axle ? {
      level: 'simple',
      title: 'Why this shaft can stand still',
      plain: [
        'Being on a shaft does not have to mean being turned by it. Every gear here runs on a bush of its own, so nothing turns the shaft, and it turns nothing.',
        'So it needs no bearings. It can be a plain rod, pressed or bolted into the walls. The wheels of most carts and many clocks and toys work like this, because two bearings fewer is cheaper and stronger: a shaft that stands still is bent one way only, and that tires steel far less than being bent all ways round.',
      ],
      formula: 'rubbing speed on a bush = speed of the gear − speed of the shaft',
      worked: duty.loose.map((w) => `${w.name}: ${fmtNum(w.p, 3)} MPa of ${BUSH.p}, ${fmtNum(w.v, 3)} m/s of ${BUSH.v}, together ${fmtNum(w.pv, 3)} of ${BUSH.pv}`).join('\n'),
    } : null,
    shaft.slot ? {
      level: 'simple',
      title: 'Why this shaft stands still',
      plain: [
        'A chain or belt has to be tightened when it goes on, and again when it has stretched. So the holes for this shaft are slots, and a nut on each end clamps it where you want it.',
        'A clamped shaft cannot turn. That is why the wheel turns on the shaft instead, on a brass bush pressed into its middle.',
      ],
      formula: 'slot = how far it can move + thickness of the thread',
      worked: `This one moves ${mm(shaft.slot.travel)} mm, so the slot is ${mm(shaft.slot.travel + shaft.slot.width)} × ${mm(shaft.slot.width)} mm in each wall.`,
    } : null,
    motor ? null : {
      level: 'advanced',
      title: 'Ball bearing or brass bush',
      plain: [
        'Balls roll, so they hardly resist and hardly wear, and they hold a push along the shaft as well. They need a big round hole, a clean box, and they cost more.',
        'A bush is a plain ring that the shaft slides round in, on a film of oil. It is small, quiet, cheap, and does not mind knocks or dirt much. But sliding makes heat, so a bush is for slow or light work, and for things that only move now and then.',
      ],
      formula: 'squeeze p = load / (shaft Ø × length of the bush)\nrubbing speed v = π × Ø × rpm / 60 000\nheat goes with p × v',
      worked: rub ? `Here${rub.name ? `, in ${rub.name}` : ''}: p = ${fmtNum(rub.p, 3)} MPa (up to ${BUSH.p})\nv = ${fmtNum(rub.v, 3)} m/s (up to ${BUSH.v})\np × v = ${fmtNum(rub.pv, 3)} (up to ${BUSH.pv})\n\nIt works at ${Math.round(rub.use * 100)}% of what it can take.`
        : shaft.still ? 'This shaft stands still, so it has neither. The gears on it run on bushes.' : 'This shaft runs in ball bearings, so there is no bush to work out.',
    },
    shaft.still || motor ? null : {
      level: 'simple',
      title: 'Why one bearing is held and the other is left free',
      plain: [
        'A shaft gets longer as it warms up. If both bearings were clamped tight, the shaft would push them apart and they would grind themselves to bits.',
        'So one bearing is held on both sides and decides where the shaft sits. The other may slide a little in its hole. Beginners often clamp both, and the gearbox then runs hot and stiff for no reason anyone can see.',
      ],
      formula: 'growth = 0.012 mm × length in metres × °C hotter than the box',
      worked: `This shaft is ${mm(design.length)} mm long.\n40 °C hotter than the box: 0.012 × ${fmtNum(design.length / 1000, 3)} × 40 = ${fmtNum(0.012 * (design.length / 1000) * 40, 2)} mm longer.\n\nA small bearing has only a few hundredths of a millimetre of play to give.\nHeld: ${design.fixed}.  Free: ${design.fixed === 'top' ? 'bottom' : 'top'}.`,
    },
    beam ? beamPanel(beam, nameOf) : null,
    design.grips.length && design.flat ? {
      level: 'advanced',
      title: 'What the flat side can take',
      plain: [
        'The flat pushes the gear round, but not all of it. It pushes hardest at the edge that goes in first and hardly at all past the middle.',
        'Too much, and nothing breaks. The edge presses the hole round, a little more every time the motor starts, until the shaft turns in it. A printed gear gives long before the shaft does, so the material and the width of the gear decide.',
      ],
      formula: 'T = pressure × width of the gear × width of the flat² / 12',
      worked: `${design.grips.map((g) => `${g.name}: ${mm(g.width)} mm on the shaft, up to ${materialOf(g.material).crush} MPa\nWidth of the flat: ${mm(2 * Math.sqrt((shaft.d / 2) ** 2 - (design.flat - shaft.d / 2) ** 2))} mm\nIt takes ${fmtNum(g.torque, 3)} N·m.`).join('\n\n')}\n\nThe shaft carries ${fmtNum(shaft.torque ?? 0, 3)} N·m.`,
    } : design.grips.length ? {
      level: 'advanced',
      title: 'What a hexagon can take',
      plain: [
        'There is no key. The six corners push the gear round, and each pushes with the piece of flat behind it. It pushes hardest right at the corner and not at all in the middle of a flat.',
        'Too much, and the hole does not break. Its corners crush a little at a time until the shaft turns round in it. A printed gear gives long before a steel shaft does, so the material of the gear decides.',
      ],
      formula: 'T = pressure × width of the gear × flats² / 6',
      worked: `${design.grips.map((g) => `${g.name}: ${mm(g.width)} mm wide, ${mm(shaft.flats)} mm across the flats, up to ${materialOf(g.material).crush} MPa\nIt takes ${fmtNum(g.torque, 3)} N·m.`).join('\n\n')}\n\nThe shaft carries ${fmtNum(shaft.torque ?? 0, 3)} N·m.\n\nThis is for a close fit. With play in the hole only the very corners touch at first.`,
    } : null,
    key ? {
      level: 'advanced',
      title: 'What the key can take',
      plain: [
        'The key is a small block that sits half in the shaft and half in the gear. All the turning goes through the side of it, so the question is whether that side gets crushed.',
        'It is meant to be the weakest part. When something jams, a cheap key is ruined and the gears are not.',
      ],
      formula: 'T = pressure × height in the gear × straight length × shaft Ø / 2',
      worked: `Key ${mm(key.width)} × ${mm(key.height)} × ${mm(key.length)} in a Ø${mm(key.d)} shaft, ${mm(key.depth)} deep.\nHeight standing up in the gear: ${mm(key.height)} − ${mm(key.depth)} = ${mm(key.height - key.depth)} mm\nStraight length, without the round ends: ${mm(key.length)} − ${mm(key.width)} = ${mm(key.length - key.width)} mm\n\nIt takes ${fmtNum(key.torque, 3)} N·m. The shaft carries ${fmtNum(shaft.torque ?? 0, 3)} N·m.`,
    } : null,
    statics ? {
      level: 'expert',
      title: 'How the bearings share the load',
      plain: [
        'The gears push the shaft sideways, and the shaft is a plank on two trestles: the bearing nearer the gear carries more. The shaft bends most where a gear pushes, and a gear out past the end of a bearing bends it far more than one close in.',
        own ? 'A shaft on its own does not know what its gears mesh with. Each gear is taken to pass on all the torque, and all of them to push the same way, which is the worst it could be.'
          : 'The direction of each push comes from where the mating gear sits in the train, so swinging a gear round changes how much each bearing carries.',
      ],
      formula: 'σ = 32·√(M² + ¾·T²) / (π·d³)\n\nL₁₀ = (C / P)³ million turns',
      worked: [
        ...duty.bearings.map((b) => `${b.side.padEnd(7)} ${fmtNum(b.radial, 4)} N${b.hours === null ? '' : `, rated ${fmtNum(shaft.bearing.C, 4)} N → ${b.hours === Infinity ? 'no load' : fmtHours(b.hours)}`}`),
        ...(duty.rub ? [`Bush: ${fmtNum(duty.rub.p, 3)} MPa of ${BUSH.p}, ${fmtNum(duty.rub.v, 3)} m/s of ${BUSH.v}, together ${fmtNum(duty.rub.pv, 3)} of ${BUSH.pv}`] : []),
        '',
        `Worst place: ${STEP_NAME[worst.step.kind].toLowerCase()}, Ø${mm(worst.d)}`,
        `M = ${fmtNum(statics.momentAt(worst.z), 3)} N·m, T = ${fmtNum(shaft.torque ?? 0, 3)} N·m → σ = ${fmtNum(worst.stress, 3)} MPa of ${fmtNum(limit, 4)}`,
      ].join('\n'),
    } : null,
    {
      level: 'expert',
      title: 'What this page assumes',
      plain: [
        'The gears stand where the gearbox put them, so the length of the shaft follows from the gear widths, the gap beside them and the wall. That is why widening a gear anywhere in the train can make this shaft longer.',
        motor?.servo ? 'The sizes of the servo are those of one maker, and its arm is a typical one. How much sideways push its bearings take is in no datasheet, so keep the gear light and do not let it carry anything.' : motor ? 'The sizes of the motor are those of one maker, and only its front is a standard. How much sideways push its bearings take is not checked, because that is different for every motor and is in its datasheet.' : 'The end stop, collar and key are the usual stocked sizes for the diameter. The weight of the parts, the pull of whatever the shaft drives outside the box, and how much the shaft sags are not worked out.',
      ],
      formula: motor?.servo ? 'gap beside the gear = ears to arm − wall' : motor ? 'room for the gears = length of the motor\'s shaft − wall − gap' : 'gear seat = the next bearing size above the ends\nends      = the first bearing size that carries the torque at 30 MPa',
      worked: motor?.servo ? `The case is ${mm(motor.servo.caseLong)} × ${mm(motor.servo.caseWide)} mm and comes ${mm(motor.servo.up)} mm above its ears.` : motor ? `The shaft is ${mm(motor.long)} mm long and Ø${mm(motor.d)}${motor.flat ? `, ${mm(motor.flat)} mm at the flat` : ', round'}.` : `${seat?.hex ? `Hexagon ${mm(seat.hex.flats)} mm across the flats` : `Gear seat Ø${mm(seat?.d ?? shaft.d)}`}, ends Ø${mm(design.seat)}${shaft.dAuto ? '' : ' (you set the diameter yourself)'}.`,
    },
  ].filter(Boolean);
}
