/**
 * The gear train designer — the main tool.
 *
 * Every gear after the first hangs off one already in the train, by a named
 * relationship. The handle beside a gear swings it *around* its neighbour: the
 * pointer chooses the angle, the tooth counts choose the distance. That is not a
 * simplification, it is the actual constraint — two meshing gears can only be
 * m·(z₁ + z₂)/2 apart — and building it into the interaction means the picture
 * and the arithmetic can never disagree.
 */

import { el, toast } from '../dom.js';
import {
  section, numberField, sliderField, toggleField, selectField, chipField,
  stat, statInput, bannerList, buttonRow, button, rpmStep, table, atLeast,
} from '../widgets.js';
import { buildTrainScene } from '../gear-svg.js';
import { buildTopView } from '../top-view.js';
import { placeViews, viewChips } from '../views.js';
import { buildGrips } from '../grips.js';
import { buildView3d, view3dBlob } from '../view3d.js';
import { assemblyOf, reachOf } from '../../assembly.js';
import { workOut } from '../../bench.js';
import { isRed } from '../../clash.js';
import { showBig } from '../../views.js';
import { partById, partName, stagesOf, addStage, sendOut, canFlip, outputBody } from '../../stages.js';
import { copiesOf, likenessOptions, makeSame, makeDifferent, shaftsAlike, canRepeat, repeatAround, ringOf, roomAround } from '../../copies.js';
import { huntingPanel } from '../wear-map.js';
import { addRackTo, takeRackOff, rackSection, rackStats, rackPanels } from '../rack-panel.js';
import { swingSection, swingStats, swingPanels, swingHeadline, inWay, takeWayOut, canSwing, putWay } from '../swing-panel.js';
import { canMiss, movesOf, moveOn } from '../../halves.js';
import { teethSection } from '../teeth-panel.js';
import { shapeSection, shapeStats, shapePanels, teethHint } from '../shape-panel.js';
import { cornerFields, cornerPanels, coneSizes, laidFlat } from '../corner-panel.js';
import { wormFields, wormPanels, wormSizes, wheelHint } from '../worm-panel.js';
import { motorSection, motorShafts, setMotor, addMotor, ringHoleFields } from '../motor-panel.js';
import { canRack, rackForces, strokeOf } from '../../rack.js';
import { SCREWS, MOST_SCREWS, MOST_FEET, suggestScrew } from '../../mount.js';
import { SEALS, sealOf, inLine } from '../../split.js';
import { boxHalves } from '../../box-halves.js';
import { explainStack } from '../explain.js';
import {
  LINKS, PRESETS, TOOTH_CUTS, GROOVES, DEFAULT_HELIX_DEG,
  nodeById, childrenOf, bodies, geometryOf, gearSpec, planetarySpec, solveTrain, missesTeeth,
  addGear, removeNode, updateNode, setDrive, toggleGround,
  setSoleDrive, setParent, setMember, reparentOptions, setGroup, updateShaft, scaleTrain,
  widthOf, materialIdOf, handOf, isWheel, canSprocket, shiftChain, setChain, setBelt, beltStopper,
  shaftsInReach, shareShaft, hostOf, canTurnFree, isLoose, isShaped, isBevel, canBevel, isWorm, canWorm, turnsCorner, faceOf, mustBeRound, shapeStep,
} from '../../train.js';
import { BELTS, FLANGES, beltFor, beltWidthOf } from '../../pulley.js';
import { CHAINS, DEFAULT_CHAIN, chainPitchDiameter } from '../../sprocket.js';
import { howOften, SHOCK, OILS, OIL_TEMP } from '../../upkeep.js';
import { note } from '../moments.js';
import { keptRow } from './find.js';
import { toCsv } from '../../parts.js';
import { wordFor } from '../../motor.js';
import { printTables } from '../sheet.js';
import { openReport } from '../report.js';
import { chainOf, shiftTo, CHAIN_MARGIN } from '../../chain.js';
import {
  shaftOf, shaftIdOf, boreSpecOf, sideFacts, setCuts, fitTrain, fitScale, BEARING_LABEL,
} from '../../gearbox.js';
import { MATERIALS, materialOf, FACTORS, FACTOR_RANGE, factorsOf } from '../../strength.js';
import { nearestHunting, huntingOf, partnersOf, followMark } from '../../hunting.js';
import { boreOutline, HEX_BARS, HEX_SHAFTS } from '../../bore.js';
import { holesSection } from '../holes-panel.js';
import { MEMBER_LABEL } from '../../planetary.js';
import { linkDistance, angleTowards, snapAngle, coordinateTable, originNode, moveOf, swing, setLock } from '../../layout.js';
import { trainPhases } from '../../phase.js';
import { isLoop, loopFor, slideTo, tightRun, addTensioner } from '../../loop.js';
import { centreDistance, contactRatio, grooveOf } from '../../gearmath.js';
import { nearestModule, isStandardModule, MODULE_I } from '../../modules.js';
import { fmtNum, fmtRatio, fmtDirection, fmtHours, reduceRatio } from '../../format.js';
import { downloadSvg, downloadPng, downloadTrainDxf, downloadSheetDxf, downloadParts, downloadAssembly, downloadBlob } from '../export.js';

export const meta = { id: 'train', label: 'Gear train', short: 'Train', views: true };

export function render(ctx) {
  const { state, stage, sidebar, readout, banners, explainHost, update } = ctx;
  const model = state.train;
  const work = workOut(model);
  const { layout, result, box, strength, chains, belts, upkeep, red } = work;
  const turning = bodies(model);
  // Every angle is a speed times the time, so without this a new speed makes all the gears jump.
  const rpm = result.speeds[model.nodes.find((n) => !n.parent)?.id];
  if (rpm) {
    if (pace && pace !== rpm) ctx.retime(pace / rpm);
    pace = rpm;
  }

  // Nothing selected is a choice too: click the background for a clean picture.
  // The numbers and Add still have to be about something, and then it is the first gear.
  const boxPicked = state.selectedId === BOX;
  const rack = box.racks.find((r) => r.id === state.selectedId) ?? null;
  const first = model.nodes[0]?.id;
  // Of a planetary set one shaft can be picked, as in `p1.sun`. The gear itself is then still the whole set.
  const [askedId] = String(state.selectedId ?? '').split('.');
  const selectedId = boxPicked || rack || state.selectedId === null ? null : nodeById(model, askedId) ? askedId : first;
  const selected = selectedId ? nodeById(model, selectedId) : null;
  const aboutId = selectedId ?? rack?.parent ?? first;
  const pick = (id) => update((draft) => { draft.selectedId = id; });
  const pickBox = () => { pick(BOX); if (!ctx.openSheet) ctx.openSection('box'); };

  // The gear with a painted tooth. Counted here, shown wherever `met` has a line for it.
  const marked = partnersOf(model, state.view.mark).length ? state.view.mark : null;
  const met = [];

  /* -- the drawing ----------------------------------------------------- */

  const extent = state.view.showBox ? { width: box.reach.x1 - box.reach.x0, height: box.reach.y1 - box.reach.y0 } : layout.bounds;
  const shaft = selectedId ? shaftOf(box.shafts, state.selectedId) ?? shaftOf(box.shafts, selectedId) : null;
  const drawGears = (room) => {
    // A drawing going into a file has nothing selected in it and nothing to press.
    const file = room === FILE;
    const hands = !room.small && !file;
    const scene = buildTrainScene(model, layout, result, {
      ...ctx.drawing, selectedId: file ? null : selectedId, rackId: file ? null : rack?.id, box, showBox: state.view.showBox, boxPicked: boxPicked && !file, red: file ? null : red,
      hands: hands && !!selectedId, hold: hands ? drag?.hold : null,
      ...(room.small ? { showLabels: false, showPitch: false, showGrid: false } : {}), ...room,
    });
    if (hands) attachPointer(scene, model, layout, update, selectedId, pickBox);
    return { node: scene.svg, apply: (phases) => scene.apply(phases, result) };
  };
  const drawBox = (room) => buildTopView(model, layout, box, {
    selectedShaft: room === FILE ? null : shaft?.id, selectedRack: room === FILE ? null : rack?.id, boxPicked: boxPicked && room !== FILE, red: room === FILE ? null : red, showGrid: ctx.drawing.showGrid, showLabels: state.view.showLabels, ...room,
    onPick: room.small ? null : pick,
    onBox: pickBox,
  });
  const parts = () => assemblyOf(model, layout, box);
  const views = {
    gears: { label: 'Gears', aspect: extent.width / extent.height, draw: drawGears },
    box: {
      label: 'Gearbox', caption: `From above · ${mm0(box.size.length)} × ${mm0(box.size.width)} mm`,
      aspect: (box.reach.x1 - box.reach.x0) / box.size.width, draw: drawBox,
    },
    solid: {
      label: '3D', caption: 'In 3D', aspect: 1.4,
      draw: (room) => buildView3d(parts().filter((p) => state.view.showBox || !(p.kind === 'box' || p.ofBox)), {
        room, of: 'train', bounds: reachOf(box), red, selected: (p) => (boxPicked ? p.kind === 'box' : !!(selectedId ?? rack) && p.nodeId === (selectedId ?? rack.id)),
        onPick: (p) => {
          if (p?.kind === 'box' || p?.ofBox) { pickBox(); return; }
          pick(p?.nodeId || p?.shaftId || null);
        },
      }),
    },
  };
  const shown = placeViews(ctx, views);

  /* -- the numbers ----------------------------------------------------- */

  const output = outputBody(model, result, selectedId && partById(model, state.selectedId)?.of ? state.selectedId : selectedId);
  const reference = result.bodies.find((b) => b.id === result.referenceId);
  // Behind a gear with missing teeth that is the speed while it moves.
  const goes = output && moveOn(movesOf(model, layout, result.speeds).filter((m) => m.goes && !m.error), output.id);

  readout.append(...[
    statInput('Input', model.drives?.[result.referenceId] ?? reference?.rpm ?? 0, (rpm) => update((draft) => {
      draft.train = setDrive(draft.train, result.referenceId, rpm);
    }), {
      unit: 'rpm', step: rpmStep(model.drives?.[result.referenceId] ?? reference?.rpm ?? 0),
      min: -100000, max: 100000, key: 'input-rpm',
      note: reference ? `${reference.label} — type here to change it` : 'nothing driven yet',
      info: 'The speed the train is driven at. Every other speed follows from it. Negative runs it backwards.',
    }),
    stat('Output', output && Number.isFinite(output.rpm) ? `${fmtNum(output.rpm, 4)}` : '—', {
      note: !output ? '—' : goes ? `${output.label} · rpm while it moves · ${goes.swings ? 'there and back' : 'in steps'}` : `${output.label} · rpm · ${fmtDirection(output.rpm)}`,
    }),
    stat('Overall ratio', output?.ratio ? fmtRatio(output.ratio) : '—', {
      accent: true,
      note: goes ? 'while it moves' : output?.reverses ? 'output turns the other way' : 'output turns the same way',
      info: 'Input speed divided by output speed. Above 1 is a reduction: slower, and stronger by the same factor.',
    }),
    ...rackStats(model, result),
    ...swingStats(model, layout, result),
    ...shapeStats(model, layout, result, selectedId),
    stat('Output torque', output?.torque ? `${fmtNum(Math.abs(output.torque), 4)}` : '—', {
      level: 'advanced',
      note: `N·m from ${fmtNum(model.inputTorque, 3)} N·m in`,
      info: 'Lossless: power in equals power out, so torque rises exactly as speed falls. Real gears lose 1–3% per stage. Valid while this shaft is the only one taking power out.',
    }),
    stat(box.open ? 'Overall' : 'Gearbox', ['length', 'height', 'width'].map((key) => Math.round(box.size[key])).join('×'), {
      note: `mm ${box.open ? 'over everything' : 'outside'} · ${countGears(model)} gear${countGears(model) === 1 ? '' : 's'} on ${box.shafts.length} shaft${box.shafts.length === 1 ? '' : 's'}`,
      info: 'Length along the train, height as seen from the side, and width along the shafts. Outside the walls, not counting the shaft ends that stick out.',
    }),
    strength.maxInputTorque ? stat('Can take', fmtNum(strength.maxInputTorque, 3), {
      level: 'advanced',
      note: `N·m in, before ${nameOf(model, strength.weakest)} is overloaded`,
      info: 'How hard you may turn the input before a tooth is bent more than its material should be. An estimate from tooth bending alone: it is for comparing designs, not for signing one off.',
    }) : null,
    marked ? metCard(model, marked, met) : null,
  ].filter(Boolean));

  /* -- what is wrong with it ------------------------------------------- */

  const problems = [...work.problems];
  if (state.kept) problems.push({ level: 'info', text: `${{ link: 'This came from a link', file: 'This came from a file' }[state.kept.from] ?? 'This is an example from a lesson'}. Your own ${state.kept.from ? 'bench' : 'train'} is kept, and “Start from” puts it back.` });
  banners.append(...bannerList(problems, { emptyText: 'This train will run as drawn.', onShow: (id) => (id === BOX ? pickBox() : pick(id)) }));

  const side = selected ? sideFacts(box, selectedId) : null;
  const putSides = (features) => update((draft) => { draft.train = updateNode(draft.train, selectedId, { features }); });

  /* -- the sidebar ----------------------------------------------------- */

  sidebar.append(
    presetSection(model, update, state.kept),
    trainDefaults(model, update),
    gearListSection(model, box, result, selectedId, rack?.id, red, update),
    chains.length ? chainSection(model, chains.find((c) => c.node === chainOf(model, aboutId)), update) : null,
    belts.length ? beltSection(model, belts, aboutId, update) : null,
    markSection(model, marked, aboutId, result, met, ctx),
    selected ? selectedSection(model, selected, layout, shaft, result, box, update) : null,
    selected ? shapeSection(model, selected, layout, result, update) : null,
    selected ? teethSection(model, selected, layout, result, update) : null,
    swingSection(model, layout, result, update),
    rack ? rackSection(model, rack, result, rackForces(model, result)[rack.id], update) : null,
    side ? holesSection(side, {
      group: 'train', name: nameOf(model, selectedId), geometry: geometryOf(model, selected), width: side.width,
      bore: boreSpecOf(selected, shaftOf(box.shafts, selectedId)), material: materialIdOf(model, selected), materialFor: (other) => materialIdOf(model, other.node),
      onChange: putSides, goTo: (id) => update((draft) => { draft.selectedId = id; }),
    }) : null,
    shaft ? shaftSection(model, shaft, strength, update, selected.kind === 'planetary' ? box.shafts.filter((s) => s.members.some((m) => m.setId === selectedId)) : []) : null,
    addSection(model, aboutId, update),
    boxSection(model, box, update),
    motorSection(model, box, result, update, (s) => exitField(model, s, (fn) => update((draft) => { draft.train = fn(draft.train); }))),
    mountSection(model, box, update),
    strengthSection(model, strength, update),
    geometrySection(model, layout, box, selectedId, update),
    driveSection(model, turning, result, shaft?.gearIds.includes(state.selectedId) ? state.selectedId : selectedId, update),
    upkeepSection(upkeep, update),
    partsSection(work),
    viewSection(state, update, views),
    factorsSection(model, update),
    exportSection({ report: () => openReport(model, { id: state.selectedId, after: () => update(() => {}) }), gears: () => drawGears(FILE).node, box: () => drawBox(FILE).node, parts, solid: shown.main === 'solid' }, model, layout, result, box),
  );

  /* -- the teaching panel ---------------------------------------------- */

  explainHost.append(...explainStack([...swingPanels(model, layout, result), ...shapePanels(model, layout, result, selectedId), ...cornerPanels(model, result, strength, selectedId), ...wormPanels(model, result, box, selectedId), ...rackPanels(model, box, result, rack), ...explainPanels(model, layout, result, output, box, strength, selected ?? nodeById(model, first), update, chains), ...upkeepPanels(upkeep)]));

  const shift = selected ? shiftTo(model, selectedId) : null;
  const stroke = strokeOf(model, result.speeds);
  // The shaft a motor is on, or could be on: the one that is picked, or any if it is the box.
  const forMotor = boxPicked ? motorShafts(box)[0] : shaft?.canMotor ? shaft : null;
  return {
    frame: (seconds) => {
      const phases = trainPhases(model, layout, result.speeds, seconds);
      if (marked) {
        wear = followMark(model, layout, phases, result.speeds, marked, wear);
        for (const line of met) line();
      }
      shown.apply(marked ? { ...phases, wear } : phases);
    },
    clear: () => { if (state.selectedId !== null) pick(null); },
    // What Interactive hangs on the drawing. Every action opens a section that
    // is already in the sidebar or runs a function one of them runs.
    touch: {
      headline: swingHeadline(model, layout, result, reference?.rpm ?? 0) ?? (stroke && !stroke.racks.length ? `${fmtNum(stroke.servo.angle, 4)}° there and back, ${fmtNum(stroke.seconds, 3)} s one way` : stroke ? `${fmtNum(reference?.rpm ?? 0, 3)} rpm → ${mm0(stroke.racks.find((r) => r.id === stroke.limit).travel)} mm in ${fmtNum(stroke.seconds, 3)} s` : output?.ratio ? `${fmtNum(reference?.rpm ?? 0, 3)} → ${fmtNum(output.rpm, 3)} rpm · ${fmtRatio(output.ratio)}` : 'No single answer yet'),
      anchor: shown.main === 'solid' ? shown.big.node : shown.big.node.querySelector(boxPicked ? '[data-box]' : `[data-node="${CSS.escape(selectedId || rack?.id || '')}"], [data-shaft="${CSS.escape(shaft?.id || rack?.id || '')}"]`),
      camera: shown.big.camera,
      actions: boxPicked ? [
        { label: 'Design', sheet: 'box' },
        !box.open && atLeast('advanced') ? { label: 'Screws', sheet: 'mount' } : null,
        forMotor?.motor ? { label: 'Motor', sheet: 'motor' } : null,
        // What it would become, so one tap shows the other shape.
        { label: model.box.mode === 'wrap' ? 'Rectangle' : 'Shrink-wrap', run: () => update((draft) => { draft.train = { ...draft.train, box: { ...draft.train.box, mode: model.box.mode === 'wrap' ? 'rect' : 'wrap' } }; }) },
      ].filter(Boolean) : rack ? [
        { label: rack.name, sheet: 'rack' },
        { label: nameOf(model, rack.parent), run: () => pick(rack.parent) },
      ] : selected ? [
        { label: selected.name || selected.id, sheet: 'selected' },
        missesTeeth(selected) ? { label: 'Missing teeth', sheet: 'teeth' } : null,
        isShaped(selected) ? { label: 'Shape', sheet: 'shape' } : null,
        inWay(model, selectedId) && !missesTeeth(selected) ? { label: 'Back and forth', sheet: 'swing' } : null,
        shift ? { label: 'Chain here', run: () => { note('shift'); update((draft) => { draft.train = shiftChain(draft.train, shift.chain, shift.front, shift.rear); }); } } : null,
        shaft?.motor ? { label: 'Motor', sheet: 'motor' } : { label: 'Shaft', sheet: 'shaft' },
        // Whichever of the two you are looking at is the one to take away and work on.
        shown.main === 'box' && shaft && !shaft.slot ? { label: 'Design', run: () => designShaft(update, shaft.id) }
          : selected.chain ? { label: 'Chain', sheet: 'chain' }
            : selected.belt && atLeast('advanced') && loopFor(model, selectedId) ? { label: 'Belt', sheet: 'belt' }
            : selected.kind === 'gear' && !selected.belt && selected.link !== 'tension' ? { label: 'Design', run: () => designGear(update, selectedId) } : null,
      ].filter(Boolean) : [],
      addTitle: `Add to ${nameOf(model, aboutId)}`,
      adds: (boxPicked && !box.open && !box.corner && atLeast('advanced') ? [
        model.box.split ? { label: 'Give it a lid again', note: 'It comes off at the end of the shafts, and the bolts and pins go.', run: () => setMount(update, { split: null }) }
          : { label: 'Open it between the shafts', note: 'Two halves with bolts all round, so that a finished shaft can be laid in.', run: () => setMount(update, { split: splitFor(box) }) },
        box.split ? null : model.box.screws ? { label: 'Take the screws out', note: 'Then the lid needs clamps or glue.', run: () => setMount(update, { screws: null }) }
          : { label: 'Screws in the lid', note: 'All round, in the wall, with a thicker place where the wall is thin.', run: () => setMount(update, { screws: screwsFor(box) }) },
        model.box.feet ? { label: 'Take the feet off', note: 'The box itself stays as it is.', run: () => setMount(update, { feet: null }) }
          : { label: 'Feet to bolt it down', note: 'A strip on both sides of a flat bottom, with holes in it.', run: () => setMount(update, { feet: feetFor(box) }) },
      ].filter(Boolean) : []).concat(forMotor && atLeast('advanced') && (!boxPicked || !box.open) ? [forMotor.motor
        ? { label: 'Take the motor off', note: 'Then its shaft comes out of the box, for a handle or a coupling.', run: () => setMotor(update, forMotor.id, null) }
        : { label: 'A motor on the wall', note: 'Screwed to the outside, with its own shaft straight into the gear. No bearings needed.', run: () => { addMotor(update, box, forMotor); ctx.openSheet?.('motor'); } }] : []).concat(Object.values(LINKS).filter((link) => canAdd(model, nodeById(model, aboutId), link)).map((link) => ({
        label: link.label, note: link.summary, run: () => addTo(update, aboutId, link.id),
      }))).concat(canRack(model, nodeById(model, aboutId)) ? { label: RACK.label, note: RACK.summary, run: () => addRackTo(update, aboutId) } : []).concat(box.open ? { label: 'A gearbox', note: 'Walls round all of it, with a bearing in them for every shaft.', run: () => update((draft) => { draft.train = { ...draft.train, box: { ...draft.train.box, mode: 'rect' } }; draft.selectedId = BOX; }) } : [])
        .concat(atLeast('advanced') && canRepeat(model, aboutId) && roomAround(model, aboutId) > Math.max(1, ringOf(model, aboutId).length) ? [{
          label: 'One more of the same', note: `Another ${nameOf(model, aboutId)}, with everything on it, evenly spaced round ${nameOf(model, nodeById(model, aboutId).parent)}. Change one and all of them change.`,
          run: () => update((draft) => { draft.train = repeatAround(draft.train, aboutId, Math.max(1, ringOf(draft.train, aboutId).length) + 1); }),
        }] : [])
        .concat(atLeast('advanced') && stagesOf(model, aboutId).length ? [{ label: 'Another stage', note: 'One more set like it, turned by the output of this one. The ratios multiply.', run: () => stageOn(update, aboutId) }] : [])
        .concat(marked ? [{ label: 'Take the mark off', note: 'The painted tooth, and every tooth it has met.', run: () => markTooth(update, null) }]
          : atLeast('advanced') && partnersOf(model, aboutId).length ? [{ label: 'Mark a tooth', note: 'Paints one tooth red, and colours every tooth it meets on the other gear.', run: () => markTooth(update, aboutId) }] : [])
        .concat(side && aboutId === selectedId && atLeast('advanced') ? [{ label: 'Holes and pins', note: 'Holes in its side make it lighter. A pin makes a handle. Pins through it and the gear beside it lock the two together.', run: () => ctx.openSheet?.('holes') }] : [])
        .concat(selected && aboutId === selectedId && atLeast('advanced') && canMiss(model, selected) && !missesTeeth(selected) && !gearSpec(model, selected).betaDeg ? [{ label: 'Take teeth out', note: 'With teeth missing it lets go of the other gear for a while. You choose which ones.', run: () => ctx.openSheet?.('teeth') }] : [])
        .concat(selected && aboutId === selectedId && atLeast('advanced') && selected.kind === 'gear' && !isShaped(selected) && !mustBeRound(model, selectedId) ? [{ label: 'Another shape', note: 'Oval, square or off centre. The next gear then goes faster and slower on every turn.', run: () => ctx.openSheet?.('shape') }] : [])
        .concat(atLeast('advanced') && canSwing(model) ? [{ label: 'Back and forth', note: 'Two gears with missing teeth in front of it, so that it goes there and back while the motor only turns one way.', run: () => { putWay(update, 'pair'); ctx.openSheet?.('swing'); } }] : [])
        .concat(selected && aboutId === selectedId && shaft?.gearIds.length > 1 && canTurnFree(model, selected) && atLeast('advanced') ? [isLoose(model, selected)
          ? { label: 'Fix it to its shaft', note: 'It turns freely now. Fixed, it turns with the shaft and everything else that is fixed to it.', run: () => update((draft) => { draft.train = updateNode(draft.train, selectedId, { loose: undefined }); }) }
          : { label: 'Let it turn freely', note: 'On a brass bush, so the shaft holds it up but does not turn it.', run: () => update((draft) => { draft.train = updateNode(draft.train, selectedId, { loose: true }); }) }] : []),
      remove: boxPicked && !box.open ? {
        label: 'Take the box away', run: () => update((draft) => { draft.train = { ...draft.train, box: { ...draft.train.box, mode: 'none' } }; draft.selectedId = null; }),
      } : rack ? { label: `Remove ${rack.name}`, run: () => takeRackOff(update, rack) } : selected && inWay(model, selectedId) ? { label: 'Take “Back and forth” out', run: () => removeGear(update, selectedId) } : selected?.parent ? {
        label: `Remove ${nameOf(model, selectedId)}${childrenOf(model, selectedId).length ? ' and what hangs on it' : ''}`,
        run: () => removeGear(update, selectedId),
      } : null,
    },
  };
}

/** How fast the first gear turned the last time this was drawn. */
let pace = 0;

/** What the marked tooth has hit so far. It outlives a redraw, so changing something else does not wipe it. */
let wear = null;

/** Paint one tooth of a gear, or none. */
function markTooth(update, id) {
  wear = null;
  update((draft) => {
    draft.view.mark = id;
    // It is painted on the drawing of the gears, so that has to be on screen.
    if (id) Object.assign(draft.view, showBig(draft.view, 'gears', ['gears', 'box', 'solid']));
  });
}

const metBy = (id) => wear?.hits[id]?.filter(Boolean).length ?? 0;

/** How many teeth it has met, as a number card that counts along. */
function metCard(model, id, met) {
  const [other] = partnersOf(model, id);
  const { hunting, partners } = huntingOf(nodeById(model, id).z, other.z);
  const card = stat('Marked tooth met', '', {
    note: `teeth of ${nameOf(model, other.id)}${hunting ? '' : `, and never more than ${partners}`}`,
    info: 'The red tooth touches one tooth of the other gear each time it comes round. That one gets a faint mark, and a stronger one every time it is hit again.',
  });
  const value = card.querySelector('.stat__value');
  met.push(() => { value.textContent = `${metBy(other.id)} of ${other.z}`; });
  return card;
}

/** One painted tooth, and every tooth it meets: why 11 and 41 wear better than 10 and 40. */
function markSection(model, marked, aboutId, result, met, { update, skip }) {
  if (!marked && !atLeast('advanced')) return null;
  const id = marked ?? (partnersOf(model, aboutId).length ? aboutId : model.nodes.find((n) => partnersOf(model, n.id).length)?.id);
  if (!id) return null;
  const { z } = nodeById(model, id);
  const rpm = Math.abs(result.speeds[id] ?? 0);
  const lines = marked ? partnersOf(model, id).map((other) => {
    const { partners, hunting } = huntingOf(z, other.z);
    const count = el('strong');
    met.push(() => { count.textContent = `${metBy(other.id)} of ${other.z} teeth met. `; });
    return el('p', { class: 'muted' }, [`${nameOf(model, other.id)}: `, count, hunting
      ? `It takes ${other.z} turns to meet every one of them, and only then does it start again.`
      : `It never meets more than ${partners}. The same ${partners} take every hit, and wear out first.`]);
  }) : [el('p', { class: 'muted', text: `Paints one tooth of ${nameOf(model, id)} red, as if it had a chip in it. Every tooth it meets on the other gear gets a mark, stronger with every hit.` })];
  return section('Marked tooth', [
    ...lines,
    buttonRow(marked ? [
      rpm ? button('10 turns on', () => skip(600 / rpm), { small: true, primary: true, key: 'mark-skip' }) : null,
      button('Start again', () => markTooth(update, id), { small: true, key: 'mark-again' }),
      button('Take the mark off', () => markTooth(update, null), { small: true, key: 'mark-off' }),
    ].filter(Boolean) : [button('Mark a tooth', () => markTooth(update, id), { small: true, primary: true, key: 'mark-on' })]),
  ], { key: 'mark', group: 'train', info: 'A chipped tooth damages what it touches. Whether that is a few teeth or all of them depends on the two tooth counts alone.' });
}

const RACK = { label: 'Rack', summary: 'A straight bar with teeth. The gear slides it along, so turning becomes going back and forth.' };

/** What `selectedId` holds when it is the gearbox itself. No gear is ever called this. */
const BOX = 'box';

/** A drawing going into a file is the full-size one, whatever is on screen. */
export const FILE = { width: 860, height: 516, small: false, canvas: false };

const mm0 = (value) => fmtNum(Math.round(value * 10) / 10, 5);
const canAdd = (model, node, link) => !!node && (link.id === 'tension' ? !!loopFor(model, node.id)
  // A loose wheel carries nothing, so nothing hangs off it but the next one.
  : node.link === 'tension' ? false : node.kind === 'planetary' ? link.id === 'shaft'
    : !isWheel(node) || link.id === (node.chain ? 'chain' : 'belt') || link.id === 'shaft');

function addTo(update, parentId, link) {
  note('add');
  update((draft) => {
    const parent = nodeById(draft.train, parentId);
    const { model, id } = link === 'tension' ? addTensioner(draft.train, parentId, solveTrain(draft.train).speeds) : addGear(draft.train, parentId, link, {
      z: link === 'internal' ? Math.max(40, (parent?.z || 20) + 24) : link === 'worm' ? 40 : 20,
      angle: nextFreeAngle(draft.train, parentId),
      // A belt is something you buy, so it starts as the one nearest in size to these gears.
      ...(link === 'belt' ? { belt: beltFor(draft.train.defaults.m) } : {}),
    });
    // Its own teeth are ordinary ones. So there is a cone beside it now, and nobody asked for that by name.
    if (link === 'bevel' && !isBevel(model, nodeById(model, parentId))) toast(`${parent.name || parentId} has ordinary teeth, so there is a cone beside it on its shaft now`);
    const [who, wheel] = [parent.name || parentId, parent.link === 'worm'];
    if (link === 'worm' && !isWorm(model, nodeById(model, parentId))) toast(`${who} has ${wheel ? 'the teeth of a wheel' : 'ordinary teeth'}, so there is a worm beside it on its shaft now`);
    else if (link !== 'worm' && nodeById(model, id).parent !== parentId && (wheel || isWorm(model, nodeById(model, parentId)))) toast(`The teeth of ${who} only fit ${wheel ? 'a worm' : 'a worm wheel'}, so there is another gear beside it on its shaft now`);
    draft.train = model;
    draft.selectedId = id;
  });
}

function removeGear(update, id) {
  update((draft) => {
    if (inWay(draft.train, id)) { takeWayOut(draft); return; }
    const parent = nodeById(draft.train, id)?.parent;
    draft.train = removeNode(draft.train, id);
    if (!nodeById(draft.train, draft.gearOf)) draft.gearOf = null;
    if (!partById(draft.train, draft.shaftOf)) draft.shaftOf = null;
    draft.selectedId = parent || draft.train.nodes[0].id;
  });
}

/** Another planetary set, turned by what the last one puts out. */
function stageOn(update, id) {
  note('add');
  update((draft) => {
    const next = addStage(draft.train, id);
    if (!next) { toast('Hold one part of the set first. With nothing held it has no single output to drive the next one.'); return; }
    draft.train = next.model;
    draft.selectedId = next.id;
  });
}

/** Over to the Single gear tab, working on this gear of the train. */
function designGear(update, id) {
  update((draft) => { draft.gearOf = id; draft.selectedId = id; draft.tool = 'gear'; });
}

/** Over to the Shafts tab, working on this shaft of the train. */
function designShaft(update, id) {
  update((draft) => {
    draft.shaftOf = id;
    draft.shaftPart = null;
    draft.tool = 'shaft';
    // Arrive looking at the shaft, not at the box it came from.
    Object.assign(draft.view, showBig(draft.view, 'gears'));
  });
}

/**
 * What the numbers you typed actually produced.
 *
 * Teeth and module are the inputs; the diameters are what get measured, bought
 * and cut, and they are the first thing anyone asks for. Shown here rather than
 * only in the single-gear tool, because the point of this tool is watching one
 * change ripple through everything else.
 */
function dimensionList({ geometry: g, width }) {
  const rows = g.cone ? coneSizes(g) : g.worm ? wormSizes(g) : g.sprocket ? [
    ['Pitch Ø', g.d, 'the circle the pins of the chain sit on'],
    ['Tip Ø', g.da, 'the blank you start from'],
    ['Root Ø', g.df, 'the bottom of the gaps the rollers sit in'],
    ['Thickness', width, 'it has to go between the plates of the chain'],
  ] : g.pulley ? [
    ['Pitch Ø', g.d, 'pitch × teeth ÷ π, where the cord inside the belt runs'],
    ['Over the teeth Ø', g.da, 'smaller than the pitch circle, because the cord lies above the teeth'],
    ...(g.smooth ? [] : [['Bottom Ø', g.df, 'the bottom of the grooves']]),
    ...(g.flange.edge ? [['Flanges Ø', 2 * g.reach, 'high enough to stand a little above the belt']] : []),
    ['Overall width', width, g.rows ? 'every belt with a millimetre of play, and the flanges beside and between them' : 'the belt, a millimetre of play, and the flanges'],
    ['As a module', g.m, 'pitch ÷ π. A gear of this module is as big, but its teeth do not fit the belt'],
  ] : g.shape ? [
    ['Narrowest radius', g.shape.least, 'where it rolls closest to its middle'],
    ['Widest radius', g.shape.most, 'where it rolls furthest from its middle'],
    ['Room it needs Ø', g.da, 'over the tips of the teeth at its widest, all the way round'],
    ['Tooth height', g.wholeDepth, 'addendum plus dedendum'],
  ] : [
    ['Pitch Ø', g.d, g.betaDeg ? 'd = m·z / cos β, where the gears actually roll on each other' : 'd = m·z, where the gears actually roll on each other'],
    ['Tip Ø', g.da, g.internal ? 'the smallest hole' : 'the blank you start from'],
    ['Root Ø', g.df, 'the bottom of the tooth space'],
    ['Base Ø', g.db, 'the circle the involute unwinds from'],
    ['Tooth height', g.wholeDepth, 'addendum plus dedendum'],
  ];
  return el('dl', { class: 'dims' }, rows.flatMap(([label, value, hint, unit = ' mm']) => [
    el('dt', { title: hint, text: label }),
    el('dd', { class: 'value', text: `${fmtNum(value, 5)}${unit}` }),
  ]));
}

/**
 * Where everything is, and how big it is.
 *
 * The origin is the driving gear, because that is the shaft a build starts
 * from: every other centre is given as an offset from it, in millimetres,
 * x right and y up. `a` is the distance to that gear's parent, which for a mesh
 * is the centre distance you would set on a machine.
 *
 * Positions are derived from the tooth counts rather than stored, so the
 * measured distance and the one m·(z₁ + z₂)/2 demands are the same number. The
 * table shows the measured one; a mismatch would mean the drawing had come
 * adrift from the arithmetic, and there is a test that says it cannot.
 */
function geometrySection(model, layout, box, selectedId, update) {
  const origin = originNode(model);
  const rows = coordinateTable(model, layout, origin, box);
  const originName = rows.find((r) => r.id === origin)?.name || '—';

  const body = rows.map((row) => {
    const node = nodeById(model, row.id);
    const diameter = node.kind === 'planetary'
      ? planetarySpec(model, node).zRing * planetarySpec(model, node).m
      : geometryOf(model, node).d;
    return {
      _id: row.id,
      name: row.name,
      z: node.kind === 'planetary' ? `${planetarySpec(model, node).zSun}/${planetarySpec(model, node).zRing}` : String(node.z),
      dia: fmtNum(diameter, 5),
      x: fmtNum(row.x, 5),
      y: fmtNum(row.y, 5),
      ...(box.corner ? { w: fmtNum(row.z, 5) } : {}),
      a: row.link === 'bevel' ? 'cross' : row.centreDistance === null ? '—' : fmtNum(row.centreDistance, 5),
    };
  });

  return section('Positions and sizes', [
    el('p', {
      class: 'field__hint',
      text: `Millimetres from the centre of ${originName}, x right and y up. “Ø” is the pitch diameter — a ring gear shows sun/ring. “a” is the centre distance to the gear it hangs off.${box.corner ? ' Z goes along the first shafts, away from the lid, because round a corner a gear is somewhere else than in the flat drawing.' : ''}`,
    }),
    table([
      { key: 'name', label: 'Gear' },
      { key: 'z', label: 'z', num: true },
      { key: 'dia', label: 'Ø', num: true },
      { key: 'x', label: 'X', num: true },
      { key: 'y', label: 'Y', num: true },
      ...(box.corner ? [{ key: 'w', label: 'Z', num: true }] : []),
      { key: 'a', label: 'a', num: true },
    ], body, {
      selectedIndex: body.findIndex((r) => r._id === selectedId),
      onRowClick: (row) => update((draft) => { draft.selectedId = row._id; }),
    }),
  ], {
    key: 'geometry', group: 'train',
    info: 'Everything a build needs: where each shaft goes relative to the input, and how far apart each meshing pair sits. Click a row to select that gear.',
  });
}

/* ------------------------------------------------- picking and moving -- */

/*
 * Click to select. Only the handle beside a gear moves it.
 *
 * Only the angle is ever written back. The distance is not the user's to
 * choose, so it is not offered — a gear pulled across the panel by its handle
 * goes round its neighbour and stays in mesh the whole way.
 *
 * The move and release handlers live on `window` and read a module-level
 * snapshot rather than closing over one render's variables. Every edit
 * re-renders the tool, which replaces the SVG the drag started on, so anything
 * bound to that element — including pointer capture — would be thrown away on
 * the first movement.
 */

let drag = null;
let live = null;

function attachPointer(scene, model, layout, update, selectedId, pickBox) {
  const { node, move } = buildGrips(scene, model, layout, selectedId, (id) => nameOf(model, id));
  live = { scene, model, layout, update, selectedId, pickBox, move };
  scene.svg.appendChild(node);
  scene.svg.addEventListener('click', onClick);
  node.addEventListener('pointerdown', onGripDown);
  node.addEventListener('keydown', onGripKey);
}

const lockSelected = () => {
  const { selectedId, move, update } = live;
  update((draft) => { draft.train = setLock(draft.train, selectedId, move.why !== 'locked'); });
};

function onClick(event) {
  if (!live) return;
  const grip = event.target.closest('[data-grip]')?.dataset.grip;
  // A gear too small for a finger still answers to one that lands near it.
  const id = grip ? null : event.target.closest('[data-node]')?.dataset.node || nearestGear(event);
  const wall = !grip && !id && event.target.closest('[data-box]');
  if (!grip && !id && !wall) return;                          // nothing there: the stage lets go of everything
  event.stopPropagation();
  if (grip === 'lock') lockSelected();
  else if (wall) live.pickBox();
  else if (id && id !== live.selectedId) live.update((draft) => { draft.selectedId = id; });
}

function nearestGear(event) {
  const ctm = live.scene.svg.getScreenCTM();
  if (!ctm) return null;
  return live.scene.parts
    .map((part) => {
      const at = new DOMPoint(part.cx, part.cy).matrixTransform(ctm);
      return { id: part.nodeId, away: Math.hypot(at.x - event.clientX, at.y - event.clientY) };
    })
    .filter((hit) => hit.away < 24)
    .sort((a, b) => a.away - b.away)[0]?.id ?? null;
}

/** Where the pointer is on the drawing, in millimetres. */
function pointAt(event) {
  const { scene } = live;
  const ctm = scene.svg.getScreenCTM();
  if (!ctm) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
  return { x: scene.unpx(point.x), y: scene.unpy(point.y) };
}

/** The angle from the gear it swings round to a point, or to the gear itself. */
const angleTo = (point = live.layout.positions[live.selectedId]) => angleTowards(live.layout.positions[live.move.pivot], point);

/** Slide a tensioner to a point, in millimetres. */
function slide(point) {
  const { update, selectedId, layout, model } = live;
  const spot = Object.values(layout.loops).map((loop) => loop.tensioners[selectedId]).find(Boolean);
  const next = slideTo(spot, point);
  const { along, push } = nodeById(model, selectedId);
  if (next.along === along && next.push === push) return false;
  update((draft) => { draft.train = updateNode(draft.train, selectedId, next); });
  return true;
}

function turnTo(angle) {
  const { update, move } = live;
  const next = Math.round(angle * 10) / 10;
  if (Math.abs((((next - angleTo()) % 360) + 540) % 360 - 180) < 0.05) return false;
  note('swing');
  update((draft) => { draft.train = swing(draft.train, move, next); });
  return true;
}

function onGripDown(event) {
  if (event.button || !live.move || live.move.why || !event.target.closest('[data-grip="move"]')) return;
  const { scene, layout, move, selectedId } = live;
  const point = pointAt(event);
  if (!point) return;
  // What keeps still on the screen: the gear it swings round, or the start of the chain.
  const still = move.pivot ?? layout.loops[nodeById(live.model, selectedId).parent].front;
  const at = layout.positions[still];
  const here = layout.positions[selectedId];
  drag = {
    // Where on the handle it was taken hold of, so it does not jump.
    off: move.slide ? { x: point.x - here.x, y: point.y - here.y } : angleTo(point) - angleTo(),
    hold: { id: still, x: scene.px(at.x), y: scene.py(at.y), scale: scene.scale, width: scene.width, height: scene.height },
    moved: false,
  };
  event.preventDefault();
}

function onPointerMove(event) {
  if (!drag || !live?.move) return;
  const point = pointAt(event);
  if (!point) return;
  // Free rotation while shift is held; a tidy 5° grid otherwise.
  //
  // Applied straight away rather than deferred to the next animation frame.
  // Pointer moves are already coalesced to one per frame by the browser, and
  // an rAF-based throttle jams permanently the moment a frame does not
  // arrive — which is exactly what happens in a background tab.
  if (live.move.slide ? slide({ x: point.x - drag.off.x, y: point.y - drag.off.y })
    : turnTo(snapAngle(angleTo(point) - drag.off, event.shiftKey ? 0 : 5))) drag.moved = true;
}

function onPointerUp() {
  const { moved } = drag ?? {};
  drag = null;
  if (!moved) return;
  live.update(() => {});                                      // fit it to the panel again
}

function onGripKey(event) {
  const grip = event.target.closest('[data-grip]')?.dataset.grip;
  const step = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[event.key];
  if (grip === 'lock' && (event.key === 'Enter' || event.key === ' ')) lockSelected();
  else if (grip === 'move' && step && live.move.slide) {
    const { x, y } = live.layout.positions[live.selectedId];
    const by = event.shiftKey ? 1 : 5;
    slide({ x: x + by * ({ ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0), y: y + by * ({ ArrowUp: 1, ArrowDown: -1 }[event.key] ?? 0) });
  } else if (grip === 'move' && step) {
    const from = angleTo();
    turnTo(from + step * (event.shiftKey ? 1 : 5));
    // Round a corner there are only four ways to go, so a small step ends where it began.
    if (Math.abs(angleTo() - from) < 1e-6) turnTo(from + step * 90);
  } else return;
  event.preventDefault();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
}

/* ------------------------------------------------------------- sidebar -- */

/**
 * Worked examples to start from.
 *
 * A chip reads as pressed while the bench still *is* that preset, so the app
 * opening on "Simple train" says so rather than leaving every chip looking
 * unchosen. The moment anything is edited the match breaks and no chip is
 * pressed, which is the honest state: it is your design now, not the preset.
 */
function presetSection(model, update, kept) {
  const matches = (preset) => JSON.stringify(preset.build()) === JSON.stringify(model);
  return section('Start from', [
    kept ? keptRow(update) : null,
    el('div', { class: 'chipset' }, Object.entries(PRESETS).map(([id, preset]) => el('button', {
      class: 'chip', type: 'button', title: preset.short ? `${preset.label}. ${preset.hint}` : preset.hint, text: preset.short ?? preset.label,
      'data-field': `preset:${id}`,
      'aria-pressed': String(matches(preset)),
      on: {
        click: () => update((draft) => {
          draft.train = preset.build();
          draft.selectedId = draft.train.nodes[0].id;
          draft.gearOf = null;
          draft.shaftOf = null;
          draft.view.mark = preset.mark ?? null;
          wear = null;
          toast(preset.hint);
        }),
      },
    }))),
  ], { key: 'presets', group: 'train', info: 'Worked examples. Each one is a real arrangement you can then pull apart.' });
}

/** The gap between two teeth: drawn, exported and printed, and never part of a ratio. */
export const playField = (value, onChange) => numberField('Play between teeth', value || 0, onChange, {
  unit: 'mm', min: 0, max: 2, step: 0.05, key: 'backlash',
  hint: 'Zero draws a perfect fit. For printing, try 0.2. For cut metal, about a twentieth of the module.',
  info: 'Every tooth is made a little thinner, so two of them never jam. Without play there is no room for oil, for heat, or for a tooth that came out slightly fat.',
});

/** What is between the halves of a double helical gear, in both places that ask. */
export function grooveFields(geometry, width, onChange) {
  if (geometry.helix !== 'double') return [];
  const cut = grooveOf(geometry, width);
  const shape = cut?.shape ?? 'none';
  return [
    chipField('In the middle', Object.values(GROOVES).map((g) => ({ value: g.id, label: g.label, title: g.hint })), shape, (groove) => onChange({ groove, grooveW: 0 }), {
      info: 'Where the two slants meet there is a sharp corner, and it takes more than its share of the load. A groove round the middle takes the corner away. Gears that mesh get the same one.',
    }),
    el('p', { class: 'field__hint', text: GROOVES[shape].hint }),
    cut && numberField('Gap width', Math.round(cut.width * 100) / 100, (grooveW) => onChange({ grooveW }), {
      min: 0.5, max: Math.floor(width * 6) / 10, step: 0.5, unit: 'mm', key: 'groove-w',
      hint: `The teeth carry over ${fmtNum(width - cut.lost, 3)} of the ${fmtNum(width, 3)} mm. ${cut.shape === 'vee' ? (cut.prints ? 'The slope is gentle enough to print without support.' : `From ${fmtNum(cut.steep, 3)} mm wide it prints without support.`) : 'Printed lying flat it needs support; the V does not.'}`,
    }),
  ];
}

function trainDefaults(model, update) {
  const snapped = nearestModule(model.defaults.m, 'I');
  const standard = isStandardModule(model.defaults.m);
  return section('Train defaults', [
    numberField('Module', model.defaults.m, (value) => update((draft) => {
      draft.train = { ...draft.train, defaults: { ...draft.train.defaults, m: value } };
    }), {
      min: 0.1, max: 50, step: 0.25, unit: 'mm',
      info: 'Tooth size. Pitch diameter is module × teeth, so the module sets how big everything is without changing a single ratio.',
      hint: standard
        ? `${model.defaults.m} is an ISO 54 module.`
        : `Not a standard module. Nearest stocked is ${snapped.value} mm (${fmtNum(snapped.deviationPct, 3)}% away).`,
    }),
    !standard ? buttonRow([
      button(`Snap to ${snapped.value} mm`, () => update((draft) => {
        draft.train = { ...draft.train, defaults: { ...draft.train.defaults, m: snapped.value } };
      }), { small: true }),
    ]) : null,
    selectField('Pressure angle', [
      { value: 14.5, label: '14.5° — old imperial stock' },
      { value: 20, label: '20° — the modern standard' },
      { value: 25, label: '25° — stronger, noisier' },
    ], model.defaults.alphaDeg, (value) => update((draft) => {
      draft.train = { ...draft.train, defaults: { ...draft.train.defaults, alphaDeg: Number(value) } };
    }), {
      info: 'The angle the tooth flanks push at. Steeper means a stronger tooth and fewer teeth before undercut, at the cost of more force trying to shove the shafts apart.',
    }),
    playField(model.defaults.backlash, (backlash) => update((draft) => { draft.train = { ...draft.train, defaults: { ...draft.train.defaults, backlash } }; })),
  ], { key: 'defaults', group: 'train' });
}

/**
 * The gear list, and the fastest way to say what each shaft is doing.
 *
 * Every row carries its own Drive and Hold buttons rather than making you
 * select the gear, scroll to another panel and pick it from a dropdown. A
 * planetary set gets a row per shaft, because a set has three of them and which
 * one you hold is the entire character of the thing.
 */
function gearListSection(model, box, result, selectedId, rackId, red, update) {
  const rows = [];
  // The spot in front of a gear that runs into something is red too, so that it can be found in a long list.
  const spot = (id, picked) => {
    const hit = [id, `shaft ${id}`, `motor ${id}`, `band ${id}`, ...['sun', 'planet', 'ring', 'carrier'].map((m) => `${id}.${m}`)].some((it) => isRed(red, it));
    return el('span', { class: 'node__swatch', title: hit ? 'Runs into something' : null, style: { background: hit ? 'var(--danger)' : `var(--plane-${picked ? 2 : 0})` } });
  };

  for (const node of model.nodes) {
    const isSet = node.kind === 'planetary';
    const spec = isSet ? planetarySpec(model, node) : null;
    const parent = node.parent ? nodeById(model, node.parent) : null;

    rows.push(el('div', {
      class: `node-group${node.id === selectedId ? ' is-selected' : ''}`,
    }, [
      el('button', {
        class: 'node', type: 'button',
        'aria-selected': node.id === selectedId ? 'true' : 'false',
        title: 'Select this gear',
        on: { click: () => update((draft) => { draft.selectedId = node.id; }) },
      }, [
        spot(node.id, node.id === selectedId),
        el('span', { class: 'node__name' }, [
          el('span', { text: node.name || node.id }),
          parent ? el('span', {
            class: 'node__from',
            text: `${LINKS[node.link]?.short || 'on'} ${parent.name || parent.id}`,
          }) : el('span', { class: 'node__from', text: 'root' }),
        ]),
        el('span', { class: 'node__meta' }, [
          el('span', { text: isSet ? `${spec.zSun}/${spec.zPlanet}/${spec.zRing}` : `z${node.z}` }),
          el('span', {
            class: 'node__dia',
            text: isSet
              ? `Ø${fmtNum(spec.zRing * spec.m, 4)}`
              : `Ø${fmtNum(geometryOf(model, node).d, 4)}`,
          }),
        ]),
      ]),

      isSet
        ? el('div', { class: 'node-members' }, ['sun', 'ring', 'carrier'].map((member) =>
          shaftRow(model, result, `${node.id}.${member}`, MEMBER_LABEL[member], update)))
        : shaftRow(model, result, node.id, null, update),
    ]));
    for (const rack of box.racks.filter((r) => r.parent === node.id)) rows.push(el('div', { class: `node-group${rack.id === rackId ? ' is-selected' : ''}` }, [
      el('button', {
        class: 'node', type: 'button', 'aria-selected': rack.id === rackId ? 'true' : 'false', title: 'Select this rack', on: { click: () => update((draft) => { draft.selectedId = rack.id; }) },
      }, [
        spot(rack.id, rack.id === rackId),
        el('span', { class: 'node__name' }, [el('span', { text: rack.name }), el('span', { class: 'node__from', text: `rack on ${node.name || node.id}` })]),
        el('span', { class: 'node__meta' }, [el('span', { text: `z${rack.place.teeth}` }), el('span', { class: 'node__dia', text: `↔${fmtNum(rack.place.travel, 4)}` })]),
      ]),
    ]));
  }

  return section(`Gears (${model.nodes.length})`, [el('div', { class: 'node-list' }, rows)], {
    key: 'gears', group: 'train',
    info: 'Drive makes that shaft the input and moves the drive off whatever had it. Hold bolts it to the casing. A planetary set has three shafts, so it gets three rows.',
  });
}

/** One shaft: its speed, and the two things you can do to it. */
function shaftRow(model, result, bodyId, label, update) {
  const rpm = result.speeds?.[bodyId];
  const driven = model.drives?.[bodyId] !== undefined;
  const held = (model.grounds || []).includes(bodyId);

  return el('div', { class: 'shaft-row' }, [
    label ? el('span', { class: 'shaft-row__name', text: label }) : null,
    el('span', {
      class: 'shaft-row__speed value',
      text: Number.isFinite(rpm) ? `${fmtNum(rpm, 4)} rpm` : '— rpm',
    }),
    button('Drive', () => update((draft) => {
      draft.train = driven
        ? setDrive(draft.train, bodyId, null)
        : setSoleDrive(draft.train, bodyId);
      draft.selectedId = bodyId.split('.')[0];
    }), {
      small: true, pressed: driven, key: `drive:${bodyId}`,
      title: driven ? 'Stop driving this shaft' : 'Drive the train from this shaft',
    }),
    button('Hold', () => update((draft) => {
      draft.train = toggleGround(draft.train, bodyId);
      draft.selectedId = bodyId.split('.')[0];
    }), {
      small: true, pressed: held, key: `hold:${bodyId}`,
      title: held ? 'Release it from the casing' : 'Bolt this shaft to the casing',
    }),
  ]);
}

/** The chain: which wheels it is on, everything it could be shifted to, and its length. */
function chainSection(model, chain, update) {
  const { node, front, rear, ratios } = chain;
  const shift = (x) => { note('shift'); update((draft) => { draft.train = shiftChain(draft.train, node.id, x.front, x.rear); }); };
  const at = ratios.findIndex((x) => x.now);
  return section('Chain', [
    chain.shifts ? buttonRow([
      button('Easier', () => shift(ratios[at - 1]), { small: true, disabled: at <= 0, key: 'chain-down', title: 'Slower at the back, and less effort' }),
      button('Faster', () => shift(ratios[at + 1]), { small: true, disabled: at >= ratios.length - 1, key: 'chain-up', title: 'Faster at the back, and more effort' }),
    ]) : null,
    el('p', { class: 'field__hint', text: `On ${front.name} (${front.z}) and ${rear.name} (${rear.z}): one turn in gives ${fmtNum(front.z / rear.z, 3)} turns out.` }),
    chain.shifts ? table([
      { key: 'pair', label: 'Front / back' }, { key: 'turns', label: 'Turns out', num: true }, { key: 'like', label: '' },
    ], ratios.map((x) => ({ pair: `${x.zFront} / ${x.zRear}`, turns: fmtNum(x.turns, 3), like: x.like ? `≈ ${x.like}` : '' })), {
      onRowClick: (_, i) => shift(ratios[i]), selectedIndex: at,
    }) : el('p', { class: 'muted', text: 'Add another sprocket on either shaft and you can shift the chain between them.' }),
    atLeast('advanced') && selectField('Chain size', Object.values(CHAINS).map((c) => ({ value: c.id, label: c.label })), node.chain, (value) => update((draft) => {
      draft.train = setChain(draft.train, node.id, value);
    }), { key: 'chain-size', hint: `${fmtNum(chain.size.p, 5)} mm from pin to pin. Every sprocket on it changes too.` }),
    atLeast('advanced') && el('dl', { class: 'dims' }, [
      ['Length', `${chain.links} links`],
      chain.tensioners.length ? ['Kept tight by', chain.tensioners.map((id) => nameOf(model, id)).join(', ')] : ['Just tight at', `${fmtNum(chain.taut, 4)} mm apart`],
      ['Shafts are now', `${fmtNum(chain.distance, 4)} mm apart`],
      chain.pull !== null ? ['Pull in the chain', `${fmtNum(chain.pull, 3)} N`] : null,
      chain.margin ? ['Breaks at', `${fmtNum(chain.margin, 2)} times that`] : null,
    ].filter(Boolean).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
    chain.shifts ? el('p', { class: 'field__hint', text: 'Long enough for the two biggest wheels. On the smaller ones a sprung arm, the derailleur, takes up the slack.' }) : null,
  ], { key: 'chain', group: 'train', info: 'Click a row to move the chain there. You can also select a sprocket in the drawing.' });
}

/** The belt the picked wheel has to do with, or the first one. */
function beltSection(model, belts, id, update) {
  const near = loopFor(model, id)?.id;
  const belt = belts.find((b) => b.node.id === near) ?? belts[0];
  const { node } = belt;
  const kind = BELTS[node.belt];
  const stopper = beltStopper(model, node.id);
  const set = (values) => update((draft) => { draft.train = setBelt(draft.train, node.id, values); });
  const wheel = nodeById(model, id)?.belt === node.belt && kind ? nodeById(model, id) : belt.front;
  const turn = wheel.z * belt.pitch;
  return section('Belt', [
    el('p', { class: 'field__hint', text: `From ${belt.front.name} (${belt.front.z}) to ${belt.rear.name} (${belt.rear.z}): one turn in gives ${fmtNum(belt.front.z / belt.rear.z, 3)} turns out.` }),
    stopper ? el('p', { class: 'muted', text: `These are gear teeth, and no belt you can buy fits them. ${nameOf(model, stopper.id)} also runs on a gear, so it cannot be a pulley. Put a gear on the same shaft, set its teeth to “A belt”, and hang the belt on that.` })
      : selectField('Kind of belt', [...Object.values(BELTS).map((b) => ({ value: b.id, label: b.label + (b.id === 'gt2' ? ' (3D printers)' : '') })), { value: '', label: 'Teeth like the gears (not for sale)' }], node.belt ?? '', (value) => set({ belt: value || null }), {
        key: 'belt-kind', info: 'Every pulley on it changes too. GT2 and HTD have round teeth and T and MXL have straight ones, and they do not run on each other’s pulleys, even at the same pitch.',
      }),
    kind ? numberField('Width of the belt', beltWidthOf(node), (beltW) => set({ beltW }), {
      min: 1, max: 200, step: 1, unit: 'mm', key: 'belt-width', hint: `Sold in ${[...kind.widths].sort((a, b) => a - b).join(', ')} mm. The pulleys are cut to suit.`,
    }) : null,
    el('dl', { class: 'dims' }, [
      ['Length', `${belt.teeth} teeth, ${fmtNum(belt.length, 5)} mm`],
      belt.tensioners.length ? ['Kept tight by', belt.tensioners.map((t) => nameOf(model, t)).join(', ')] : ['Just tight at', `${fmtNum(belt.taut, 4)} mm apart`],
      ['Shafts are now', `${fmtNum(belt.distance, 4)} mm apart`],
      kind ? [`One turn of ${wheel.name} moves it`, `${fmtNum(turn, 5)} mm`] : null,
      kind && atLeast('expert') ? ['Motor steps for 1 mm', `${fmtNum(3200 / turn, 5)}`] : null,
      belt.pull ? ['Pull in the belt', `${fmtNum(belt.pull, 3)} N`] : null,
      belt.able ? ['It should work with', `${fmtNum(belt.able, 3)} N at most`] : null,
    ].filter(Boolean).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
    kind && atLeast('expert') ? el('p', { class: 'field__hint', text: 'Steps are for a motor with 200 to a turn, driven in sixteenths. A 3D printer calls this its steps per mm.' }) : null,
  ], { key: 'belt', group: 'train', info: 'A belt has a pitch, the distance from one tooth to the next, and not a module. Divide the pitch by π and you have the module a gear of the same size would need: 2 mm gives 0.637.' });
}

/** Whether the belt is kept on by an edge at each side, and what that edge looks like. */
const flangeField = (node, patch) => [chipField('Flanges', Object.values(FLANGES).map((f) => ({ value: f.id, label: f.label, title: f.hint })), node.flange ?? 'slope', (flange) => patch({ flange }), {
  info: 'The edges at both sides that keep the belt on. Most belts need them on at least one of their two wheels.',
}), el('p', { class: 'field__hint', text: FLANGES[node.flange ?? 'slope'].hint })];

/** A loose wheel on a belt or chain: how big, on which run, and how far it is pushed in. */
function tensionerFields(model, node, layout, result, patch, more) {
  const on = nodeById(model, node.parent);
  const loop = layout.loops[on.id];
  const spot = loop.tensioners[node.id];
  const g = geometryOf(model, node);
  const tight = tightRun(model, on, result.speeds);
  // Named for where it is in the drawing, and that turns with the train.
  const way = Math.atan2(layout.positions[loop.rear].y - layout.positions[loop.front].y, layout.positions[loop.rear].x - layout.positions[loop.front].x);
  const side = (run) => {
    const [x, y] = [-Math.sin(way) * run, Math.cos(way) * run];
    return Math.abs(y) >= Math.abs(x) ? (y > 0 ? 'Upper run' : 'Lower run') : (x > 0 ? 'Right run' : 'Left run');
  };
  return [
    g.smooth ? numberField('Roller diameter', g.d, (d) => patch({ z: Math.max(6, Math.round(d / g.m)) }), {
      min: 6 * g.m, max: 300 * g.m, step: g.m, unit: 'mm', key: 'roller-d', hint: 'Smooth, because it runs on the back of the belt, where there are no teeth.',
    }) : numberField('Teeth', node.z, (z) => patch({ z }), {
      min: 6, max: 300, step: 1, integer: true, info: 'Any size will do: a loose wheel never changes the ratio. A bigger one bends the chain or belt less sharply, so both last longer.',
    }),
    chipField('It is on the', [1, -1].map((run) => ({ value: String(run), label: `${side(run)}${run === -tight ? ', loose' : run === tight ? ', pulled' : ''}` })), String(spot.run), (run) => patch({ run: Number(run) }), {
      info: 'The wheel that drives pulls one run tight, and the other hangs loose. Push on the loose one: that is where the slack is, and it takes far less force.',
    }),
    more && chipField('It pushes from', [{ value: 'out', label: 'Outside' }, { value: 'in', label: 'Inside' }], node.inside ? 'in' : 'out', (from) => patch({ inside: from === 'in' ? true : undefined }), {
      info: 'From outside, the chain or belt wraps further round the other wheels, so more teeth share the load. From inside it wraps less, but a toothed belt then runs on its teeth and is never bent backwards.',
    }),
    ...(more && node.belt ? flangeField(node, patch) : []),
    more && sliderField('How far along', Math.round(spot.along * 100), (value) => patch({ along: value / 100 }), { min: Math.ceil(spot.low * 100), max: Math.floor(spot.high * 100), step: 1, format: (v) => `${v}%` }),
    more && numberField('Pushed in by', Math.round(spot.push * 10) / 10, (push) => patch({ push }), {
      min: Math.round(spot.least * 10) / 10, max: Math.floor(spot.most * 10) / 10, step: loop.pitch / 2, unit: 'mm', key: 'tension-push',
      hint: spot.takesUp ? `It settles at the nearest place where the ${on.link} is tight: ${loop.count} ${on.link === 'chain' ? 'links' : 'teeth'} round.` : 'The last tensioner takes up the slack. This one stays where you put it.',
    }),
    more && el('dl', { class: 'dims' }, [
      [on.link === 'chain' ? 'Chain' : 'Belt', `${loop.count} ${on.link === 'chain' ? 'links' : 'teeth'}`],
      ['Still loose', `${fmtNum(loop.loose, 2)} mm`],
      g.smooth ? ['Wraps round it for', `${Math.round(((spot.bend?.sweep ?? 0) * 180) / Math.PI)}°`] : ['Teeth in it', fmtNum(spot.teeth, 2)],
    ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])),
  ];
}

/** Whether a gear turns with its shaft, and which shaft that is. Asked wherever the gear is. */
export function onShaftFields(model, node, change) {
  const reach = shaftsInReach(model, node.id);
  const loose = isLoose(model, node);
  const beside = model.nodes.some((n) => n !== node && shaftIdOf(model, n.id) === shaftIdOf(model, node.id));
  return [
    reach.length ? selectField('Sits on', [
      { value: '', label: 'A shaft of its own' },
      ...reach.map(({ id, z }) => ({ value: id, label: `The shaft of ${nameOf(model, id)}${z === node.z ? '' : `, with ${z} teeth`}` })),
    ], hostOf(model, node)?.id ?? '', (id) => change((m) => shareShaft(m, node.id, id)), {
      key: 'on-host',
      info: 'A gear can come back to a shaft the train has been on before, like the hour hand of a clock, which sits on the shaft of the minute hand. That only works if both pairs are equally far apart, so its teeth may have to change.',
    }) : null,
    canTurnFree(model, node) ? chipField('On its shaft it is', [
      { value: 'fixed', label: 'Fixed', title: 'It turns with the shaft' },
      { value: 'loose', label: 'Free to turn', title: 'It runs on a brass bush. The shaft only holds it up' },
    ], loose ? 'loose' : 'fixed', (value) => change((m) => updateNode(m, node.id, { loose: value === 'loose' || undefined })), {
      info: 'Being on the same shaft does not have to mean the same speed. A gear that is free to turn only leans on the shaft: another gear turns it, or nothing does. That is how a car changes gear: all of them are in mesh all the time, and only one is fixed to the shaft.',
    }) : null,
    loose ? el('p', { class: 'field__hint', text: 'It runs on a brass bush, so its speed is its own. Fix it, or pin it to the gear beside it, and the two turn as one.' })
      : beside && node.kind === 'gear' && Object.hasOwn(model.drives ?? {}, node.id) ? el('p', { class: 'field__hint', text: 'This gear is fixed to its shaft, because it is the one that is driven.' }) : null,
  ].filter(Boolean);
}

/** Whether a gear is the same as others, and a way in and out of that. Asked wherever a gear is changed. */
export function sameFields(model, id, update, { choose = false } = {}) {
  const others = copiesOf(model, id).filter((n) => n.id !== id);
  const go = (fn) => update((draft) => { draft.train = fn(draft.train); });
  if (others.length) {
    const names = others.map((n) => nameOf(model, n.id));
    return [
      el('p', { class: 'same', text: `One of ${others.length + 1} the same, with ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ` : ''}${names.at(-1)}. What you change here changes ${others.length > 1 ? `all ${others.length + 1}` : 'both'}.` }),
      buttonRow([button('Make this one different', () => go((m) => makeDifferent(m, id)), { small: true, key: 'same-off', title: 'It stays as it is, but no longer changes with the others' })]),
    ];
  }
  const options = choose ? likenessOptions(model, id) : [];
  return options.length ? [selectField('Same as', [
    { value: '', label: 'No other gear' },
    ...options.map((n) => ({ value: n.id, label: `${nameOf(model, n.id)}, ${n.z} teeth` })),
  ], '', (like) => { if (like) go((m) => makeSame(m, id, like)); }, {
    key: 'same-as',
    info: 'Makes this gear the same as another and keeps it so: teeth, width, material, holes, how it is fixed, and its shaft. Change one after that and the other changes too. Only its name and its place stay its own.',
  })] : [];
}

/** How many of this gear there are round the one it meshes with. */
function aroundField(model, id, update) {
  if (!canRepeat(model, id)) return null;
  const most = roomAround(model, id);
  const count = Math.max(1, ringOf(model, id).length);
  if (most < 2 && count < 2) return null;
  return numberField(`How many round ${nameOf(model, nodeById(model, id).parent)}`, count, (many) => update((draft) => { draft.train = repeatAround(draft.train, id, many); }), {
    min: 1, max: Math.max(most, count), step: 1, integer: true, key: 'around',
    hint: count > 1 ? `Evenly spaced, until you move one. There is room for ${most}.` : `There is room for ${most}.`,
    info: 'Every one is a gear with a shaft of its own, and with a copy of everything that hangs on this one. They stay the same: add a second gear to the shaft of one, and all of them get it.',
  });
}

function selectedSection(model, node, layout, shaft, result, box, update) {
  const gear = box.gears.find((g) => g.id === node.id);
  const isSet = node.kind === 'planetary';
  const parent = nodeById(model, node.parent);
  const patch = (values) => update((draft) => { draft.train = updateNode(draft.train, node.id, values); });

  // Simple asks one thing of a gear: how many teeth. How it is attached was
  // settled when it was added, and where it sits is settled by its handle.
  const more = atLeast('advanced');
  const fields = [
    ...sameFields(model, node.id, update, { choose: more }),
    more && el('div', { class: 'field' }, [
      el('div', { class: 'field__label', text: 'Name' }),
      el('input', {
        class: 'input', type: 'text', value: node.name || node.id,
        style: { fontFamily: 'var(--font)' },
        on: { change: (event) => patch({ name: event.target.value.slice(0, 28) || node.id }) },
      }),
    ]),
  ];

  if (isSet) {
    const spec = planetarySpec(model, node);
    fields.push(
      numberField('Sun teeth', spec.zSun, (z) => patch({ zSun: z }), { min: 8, max: 200, step: 1, integer: true }),
      numberField('Planet teeth', spec.zPlanet, (z) => patch({ zPlanet: z }), {
        min: 8, max: 200, step: 1, integer: true,
        hint: `Ring follows: z_ring = z_sun + 2·z_planet = ${spec.zRing}`,
      }),
      numberField('Planets', spec.planets, (n) => patch({ planets: n }), {
        min: 1, max: 8, step: 1, integer: true,
        info: 'How many planets are fitted. They share the load and cancel the side force on the bearings, but they can only be spaced evenly if (z_sun + z_ring) divides by their number.',
      }),
      ...(more ? [
        numberField('Face width', widthOf(model, node), (width) => patch({ width }), {
          min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'node-width',
          hint: node.width ? 'Set for this set alone.' : 'Follows the whole train. Type here to change just this set.',
        }),
        selectField('Material', Object.values(MATERIALS).map((m) => ({ value: m.id, label: m.label })),
          materialIdOf(model, node), (material) => patch({ material }), { key: 'node-material' }),
        ...ringHoleFields(model, node, box, update),
      ] : []),
      atLeast('expert')
        ? numberField('Module override', node.m ?? model.defaults.m, (m) => patch({ m }), { min: 0.1, max: 50, step: 0.25, unit: 'mm' })
        : null,
    );
  } else if (node.link === 'tension') {
    fields.push(...tensionerFields(model, node, layout, result, patch, more), ...(more ? runsInFields(shaft, (values) => update((draft) => { draft.train = updateShaft(draft.train, shaft.id, values); })) : []));
  } else {
    const worm = isWorm(model, node);
    fields.push(...wormFields(model, node, patch));
    fields.push(
      worm ? null : numberField('Teeth', node.z, (z) => patch({ z }), {
        ...(isShaped(node) ? { min: shapeStep(model, node.id).step, step: shapeStep(model, node.id).step, hint: teethHint(model, node) } : { min: 6, step: 1 }), max: 300, integer: true,
        info: node.chain ? 'One link of the chain goes over for every tooth.' : node.belt ? 'One tooth of the belt goes over for every tooth here. Under about fifteen it has to bend sharply, and wears sooner.' : 'Everything follows from this and the module: the diameter, the ratio, and where the next gear has to sit.',
      }),
      more && canSprocket(model, node) && !turnsCorner(node) && !worm && !model.nodes.some((n) => n.link === 'chain' && (n === node || n.parent === node.id)) ? chipField('Teeth for', [
        { value: 'gear', label: 'A gear' }, { value: 'chain', label: 'A chain' }, { value: 'belt', label: 'A belt' },
      ], node.chain ? 'chain' : node.belt ? 'belt' : 'gear', (value) => patch({
        chain: value === 'chain' ? parent?.chain ?? DEFAULT_CHAIN : undefined, belt: value === 'belt' ? parent?.belt ?? beltFor(model.defaults.m) : undefined,
      }), {
        info: 'A chain wheel (a sprocket) has open, rounded gaps for the rollers of the chain, and a pulley has grooves that fit one kind of belt. Neither can mesh with a gear.',
      }) : null,
    );
    fields.push(...cornerFields(model, node, shaft, patch));
    const cone = isBevel(model, node);
    if (more) fields.push(aroundField(model, node.id, update));
    if (gear.rows.length > 1) fields.push(el('p', { class: 'muted', text: `Two belts cannot share the same teeth. ${gear.rows.length} run on this one, so it has ${gear.rows.length} rows of teeth side by side${gear.geometry.flange?.edge ? ', with a flange between them' : ''}, made as one part.${more ? ' For two separate wheels, add one on the same shaft and hang the other belt off that.' : ''}` }));
    if (node.belt && more) fields.push(
      ...flangeField(node, patch),
      selectField('Material', Object.values(MATERIALS).map((m) => ({ value: m.id, label: m.label })),
        materialIdOf(model, node), (material) => patch({ material }), { key: 'node-material' }),
    );
    if (!isWheel(node) && more) fields.push(
      ...(isShaped(node) || cone || worm || node.link === 'worm' ? [] : [chipField('Teeth run', Object.values(TOOTH_CUTS).map((cut) => ({
        value: cut.id, label: cut.label, title: cut.hint,
      })), node.helix || 'spur', (helix) => update((draft) => {
        draft.train = setGroup(draft.train, node.id, { helix });
      }), { info: 'How the teeth lie across the gear, which is why you see it in the top view. Gears that mesh have to match, so this changes them too.' }),
      el('p', { class: 'field__hint', text: TOOTH_CUTS[node.helix || 'spur'].hint }),
      gearSpec(model, node).betaDeg ? sliderField('Slant', node.betaDeg ?? DEFAULT_HELIX_DEG, (betaDeg) => update((draft) => {
        draft.train = setGroup(draft.train, node.id, { betaDeg });
      }), {
        min: 5, max: 45, step: 1, format: (v) => `${v}° ${handOf(model, node) > 0 ? 'right' : 'left'}-hand`,
        info: 'The helix angle. More slant runs quieter and pushes harder along the shaft. The gears also grow by 1/cos β, because the module you set is the cutter’s, measured square across the tooth.',
      }) : null,
      ...grooveFields(geometryOf(model, node), widthOf(model, node), (values) => update((draft) => {
        draft.train = setGroup(draft.train, node.id, values);
      }))]),
      cone || worm ? null : numberField('Face width', widthOf(model, node), (width) => patch({ width }), {
        min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'node-width',
        hint: node.link === 'worm' ? wheelHint(gear.geometry) : node.width ? 'Set for this gear alone.' : 'Follows the whole train. Type here to change just this gear.',
      }),
      selectField('Material', Object.values(MATERIALS).map((m) => ({ value: m.id, label: m.label })),
        materialIdOf(model, node), (material) => patch({ material }), { key: 'node-material' }),
      atLeast('expert') && !isShaped(node) && !cone && !worm && node.link !== 'worm' ? numberField('Profile shift', node.x ?? 0, (x) => patch({ x }), {
        min: -1, max: 1.2, step: 0.05,
        info: 'Cuts the tooth from further out on the rack. A positive shift fattens the root of a small pinion and cures undercut; it also pushes the centres apart.',
      }) : null,
      atLeast('expert') ? numberField('Module override', node.m ?? model.defaults.m, (m) => update((draft) => {
        draft.train = setGroup(draft.train, node.id, { m });
      }), {
        min: 0.1, max: 50, step: 0.25, unit: 'mm',
        hint: 'Two gears can only mesh at the same module, so the ones it meshes with change too.',
      }) : null,
    );
  }

  const move = moveOf(model, node.id);
  if (more && move.why !== 'alone') {
    fields.push(toggleField('Locked in place', move.why === 'locked', (on) => update((draft) => { draft.train = setLock(draft.train, node.id, on); }), {
      info: 'A locked gear stays where it is, and so does everything on its shaft. Lock one, move the next one round it with the handle, lock that, and work your way along.',
    }));
  }
  // How the gears hang together that make it go back and forth is settled: it only works like that.
  if (parent && more && node.link !== 'tension' && !inWay(model, node.id)) {
    const options = reparentOptions(model, node.id);
    if (options.length) {
      fields.push(selectField('Hangs off', options.map((other) => ({
        value: other.id, label: other.name || other.id,
      })), node.parent, (value) => update((draft) => {
        draft.train = setParent(draft.train, node.id, value, node.link);
      }), {
        key: 'parent',
        info: 'Which gear this one takes its drive from. Moving it re-plumbs the train — the ratios follow immediately. A gear cannot hang off itself or off anything hanging off it.',
      }));
    }

    if (!isSet && parent.kind !== 'planetary') {
      fields.push(chipField('Attached by', Object.values(LINKS).filter((link) => link.id !== 'tension' && canAdd(model, parent, link) && (link.id !== 'chain' || parent.chain)
        // One with ordinary teeth on it cannot be a cone as well.
        && (link.id !== 'bevel' || node.link === 'bevel' || isBevel(model, parent) || canBevel({ ...model, nodes: model.nodes.filter((n) => n !== node) }, parent))
        && (link.id !== 'worm' || node.link === 'worm' || isWorm(model, parent) || canWorm({ ...model, nodes: model.nodes.filter((n) => n !== node) }, parent))).map((link) => ({
        value: link.id, label: link.label, title: link.summary,
      })), node.link, (value) => patch({ link: value, ...(value === 'belt' && !parent.belt ? { belt: beltFor(model.defaults.m) } : {}) }), {
        info: 'How this gear takes its drive from the one before it.',
      }));
      fields.push(el('p', { class: 'field__hint', text: LINKS[node.link]?.detail || '' }));
    }
    if (node.link === 'shaft') {
      fields.push(chipField('Sits', [
        { value: 'above', label: 'Below it', title: 'Nearer the bottom of the box in the top view' },
        { value: 'below', label: 'Above it', title: 'Nearer the top of the box in the top view' },
      ], node.side || 'above', (side) => patch({ side }), {
        info: `Which side of its neighbour this ${isSet ? 'set' : 'gear'} goes on the shaft, as seen in the top view.${parent.kind === 'planetary' ? ' A planetary set has its sun’s shaft on one side and its carrier’s on the other, so this turns the set round.' : ''}`,
      }));
    }
    fields.push(...onShaftFields(model, node, (fn) => update((draft) => { draft.train = fn(draft.train); })));
    if (parent.kind === 'planetary') {
      fields.push(selectField('On which shaft', ['sun', 'ring', 'carrier'].map((member) => ({
        value: member, label: `${parent.name || parent.id} ${member}`,
      })), node.parentMember || 'carrier', (value) => update((draft) => { draft.train = setMember(draft.train, node.id, value); }), {
        info: 'A planetary set has three shafts on one axis, so a gear hung off it has to say which one it is bolted to.',
      }));
    }
    if (node.link === 'bevel') fields.push(laidFlat());
    else if (move.edge === node.id && node.link !== 'worm') {
      fields.push(sliderField(`Angle round ${nameOf(model, move.pivot)}`, Number(node.angle) || 0, (angle) => patch({ angle }), {
        min: -180, max: 180, step: 1, format: (v) => `${v}°`,
        info: isLoop(node) ? 'Where this wheel sits around the one it hangs off. How far away it is, you choose just below.' : 'Where this gear sits around its parent. The distance is fixed by the tooth counts — this is the only part of the position that is yours.',
      }));
    }
    if (move.why !== 'alone' && move.edge !== node.id) {
      fields.push(el('p', { class: 'muted', text: move.why === 'locked' ? 'Locked where it is.'
        : move.why === 'between' ? 'There is a locked gear on both sides of it. Unlock one of them to move this one.'
          : `Its handle swings it round ${nameOf(model, move.pivot)}.` }));
    }
    if (isLoop(node)) {
      fields.push(numberField(`Distance to ${nameOf(model, node.parent)}`, linkDistance(model, node), (distance) => patch({ distance }), {
        min: 0, max: 2000, step: 5, unit: 'mm', digits: 5, optional: true, key: 'loop-distance',
        hint: `Between the middles of the two shafts, and yours to choose. ${node.distance > 0 && node.distance < linkDistance(model, node) ? 'Any closer and the wheels would touch.' : node.distance > 0 ? 'Empty it and the app picks one.' : 'The app picked this one.'}`,
      }));
    }
  }

  if (!isSet && more) {
    fields.push(dimensionList(gear));
    if (!isWheel(node) && node.link !== 'tension') fields.push(buttonRow([
      button('Design this gear on its own', () => designGear(update, node.id), {
        small: true, primary: true, key: 'design-gear',
        title: 'Open it in the Single gear tab to set its shaft hole, key or spline. The train keeps every change.',
      }),
    ]));
  }

  if (node.parent) {
    fields.push(buttonRow([
      button(inWay(model, node.id) ? 'Take “Back and forth” out' : 'Remove this gear and anything on it', () => removeGear(update, node.id), { danger: true, small: true }),
    ]));
  }

  return section(`Selected — ${node.name || node.id}`, fields, { key: 'selected', group: 'train' });
}

/**
 * What one shaft is for, how thick it is, and what it runs in.
 *
 * All of it has a sensible answer before anybody asks — the role from where the
 * shaft sits in the train, the thickness from the torque in it — so this is a
 * panel for changing your mind, not for filling in.
 */
function shaftSection(model, shaft, strength, update, ofSet = []) {
  const patch = (values) => update((draft) => { draft.train = updateShaft(draft.train, shaft.id, values); });
  const stuck = shaft.floats || shaft.fast;
  const out = shaft.shut.top ? 'bottom' : 'top';
  const push = Math.abs(strength.thrust[shaft.id] || 0);

  return section(`Shaft — ${shaft.name}`, [
    ofSet.length > 1 ? chipField('Shaft of the', ofSet.map((s) => ({
      value: s.id, label: s.members.map((m) => (ofSet.some((o) => o !== s && o.members.some((x) => x.setId === m.setId)) ? MEMBER_LABEL[m.member] : null)).filter(Boolean)[0] ?? s.name,
    })), shaft.id, (id) => update((draft) => { draft.selectedId = id; }), {
      info: 'The sun, the carrier and the ring turn at different speeds, so each has a shaft of its own. What is held is fixed to the box and needs none.',
    }) : null,
    ...sameShaftLine(model, shaft),
    stuck ? el('p', { class: 'field__hint', text: STUCK[shaft.fast ? 'fast' : 'floats'] }) : null,
    stuck || shaft.still || shaft.axle ? null : chipField('It is the', [
      { value: 'input', label: 'Input', title: 'The motor or handle turns this one' },
      { value: 'idler', label: 'Idler', title: 'Passes the drive on and stays inside the box' },
      { value: 'output', label: 'Output', title: 'Comes out of the box and does the work' },
    ], shaft.role, (role) => update((draft) => {
      if (role === 'input') {
        draft.train = updateShaft(setSoleDrive(draft.train, shaft.id), shaft.id, { exit: undefined });
      } else if (shaft.role === 'input') {
        toast('Make another shaft the input first: something has to drive the train');
      } else {
        draft.train = updateShaft(draft.train, shaft.id, { exit: role === 'idler' ? 'none' : shaft.members.length || shaft.cornered ? out : 'top' });
      }
    }), { info: 'A gearbox can have one input and as many outputs as you like. An idler only carries the drive from one gear to the next, so its shaft never leaves the box.' }),

    stuck || shaft.motor ? null : shaft.axle ? el('p', { class: 'field__hint', text: 'No gear is fixed to it, so it stands still and they turn on it. It needs no bearings.' }) : shaft.still ? el('p', { class: 'field__hint', text: 'It is clamped and stands still. The wheel turns on it.' }) : shaft.role === 'idler' ? el('p', { class: 'field__hint', text: 'It stays inside. Make it an output to bring it through the wall.' })
      : exitField(model, shaft, (fn) => update((draft) => { draft.train = fn(draft.train); })),

    ...(atLeast('advanced') ? shaftSizeFields(shaft, patch) : []),

    atLeast('advanced') ? el('dl', { class: 'dims' }, [
      ['Speed', Number.isFinite(shaft.rpm) ? `${fmtNum(shaft.rpm, 4)} rpm` : '—'],
      ['Torque', shaft.torque === null ? '—' : `${fmtNum(shaft.torque, 4)} N·m`],
      ['Sideways push', push ? `${fmtNum(push, 3)} N` : 'none'],
    ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])) : null,

    atLeast('advanced') && buttonRow([button('Design this shaft', () => designShaft(update, shaft.id), {
      small: true, primary: true, key: 'design-shaft', title: 'Its steps, key slots, collars and bearings, on the Shafts page',
    })]),
  ], {
    key: 'shaft', group: 'train',
    info: 'Gears on the same shaft share all of this. Click a shaft in the view from above to pick another.',
  });
}

/** Said on a shaft whose gear is the same as others: how much of the shaft goes along. */
export function sameShaftLine(model, shaft) {
  const others = copiesOf(model, shaft.id).filter((n) => n.id !== shaft.id && shaftIdOf(model, n.id) !== shaft.id);
  if (!others.length) return [];
  const whole = others.every((n) => shaftsAlike(model, shaft.id, n.id));
  return [el('p', { class: 'same', text: `${nameOf(model, shaft.id)} is one of ${others.length + 1} the same, so ${whole ? 'the shafts of the others change along with this one' : 'the shafts of the others keep the same thickness as this one'}.` })];
}

/** What the wall at one end of a shaft is called. */
export const endOf = (shaft, side) => { const word = shaft.ends?.[side] ?? side; return word[0].toUpperCase() + word.slice(1); };

/** Which side of the box a shaft leaves by. Asked on both pages. */
export function exitField(model, shaft, change, more = []) {
  if (shaft.floats || shaft.fast) return null;
  // A motor sits on one side of the box, and that is where its shaft goes in.
  if (shaft.motor) more = [];
  const [label, info] = shaft.motor ? [`The ${wordFor(shaft.motor)} is at the`, 'Top and bottom as you see them from above. The top is the side the lid is on.'] : ['Comes out at the', 'Top and bottom as you see them from above.'];
  const options = [{ value: 'top', label: endOf(shaft, 'top') }, { value: 'bottom', label: endOf(shaft, 'bottom') }, { value: 'both', label: 'Both' }, ...more];
  if (shaft.cornered) return el('p', { class: 'field__hint', text: `It can only leave at the ${endOf(shaft, shaft.shut.top ? 'bottom' : 'top').toLowerCase()}, because the corner is at its other end.` });
  if (!shaft.members.length) return chipField(label, options.filter((o) => !shaft.motor || o.value !== 'both'), shaft.exit, (exit) => change((m) => updateShaft(m, shaft.id, { exit })), { info });
  if (!canFlip(model, shaft.id)) return el('p', { class: 'field__hint', text: `It can only leave at the ${shaft.shut.top ? 'bottom' : 'top'}, because the planets are on its other side. To turn the set round, change “Sits” of the gear or stage it is joined to.` });
  return chipField(label, options.filter((o) => o.value !== 'both'), shaft.exit, (exit) => change((m) => sendOut(m, shaft.id, exit)), {
    info: 'Top and bottom as you see them from above. In a planetary set the sun’s shaft and the carrier’s leave on opposite sides, because the planets are between them. Move one and the other goes too.',
  });
}

/** What a shaft runs in: balls, brass, or a slot with a nut on each end. Asked wherever the shaft or its wheel is. */
export function runsInFields(shaft, patch) {
  if (shaft.motor) return [el('p', { class: 'field__hint', text: 'This is the shaft of the motor itself, so its size comes with the motor. It runs in the motor’s own bearings and needs none in the box. Take the motor off, under Motor in the gear train, to have a shaft of your own here.' })];
  const b = shaft.bearing;
  const size = b && `${b.d} × ${b.D} × ${b.B} mm`;
  const kind = b ? b.kind ?? 'ball' : 'none';
  const count = shaft.bearings.length === 1 ? 'One' : 'Two';
  const fixedIn = { press: 'Pressed or glued into the wall.', bolt: `An M${b?.d} thread and a nut at each end.` }[kind];
  const steps = !b || b.exact ? '' : ` The shaft steps ${b.d < (shaft.flats ?? shaft.d) ? 'down' : 'up'} to ${b.d} mm at its ends to fit.`;
  return [
    chipField(shaft.axle ? 'Held in the wall by' : 'Runs in', [
      shaft.axle ? { value: 'press', label: 'Pressing it in', title: 'It stands still, so a tight hole is enough' } : null,
      shaft.axle ? { value: 'bolt', label: 'A nut at each end', title: 'It can come out again' } : null,
      { value: 'standard', label: 'Ball bearings', title: 'Turn easily, last long, and hold a push along the shaft' },
      { value: 'bush', label: 'Brass bushes', title: 'A plain ring the shaft slides round in. Cheap, small and quiet' },
      shaft.slots ? { value: 'slot', label: 'Slotted holes', title: 'The shaft is clamped with a nut at each end, and can be moved' } : null,
      { value: 'none', label: 'Plain holes', title: 'The shaft turns straight in the wall' },
    ].filter(Boolean), kind === 'ball' ? 'standard' : kind, (bearing) => patch({ bearing }), {
      info: shaft.axle ? 'All its gears turn freely, so the shaft itself does not have to. It can sit tight in the wall and save two bearings. Choose bearings if you want it to turn along anyway.' : 'Balls for speed, long life and slanted teeth. A bush for slow, light or cheap. It is usually sold as bronze soaked in oil, which looks like brass and lasts longer.',
    }),
    kind === 'ball' ? chipField('How heavy', ['light', 'standard', 'heavy'].map((id) => ({ value: id, label: BEARING_LABEL[id] })), shaft.bearingSeries, (bearing) => patch({ bearing }), {
      info: 'For the same shaft a heavier bearing is fatter and wider, and carries more. These are common sizes, not part numbers: choose the exact one from a catalogue.',
    }) : null,
    kind === 'slot' ? numberField('Length of the slot', shaft.slot.travel, (travel) => patch({ travel }), {
      min: 1, max: 300, step: 1, unit: 'mm', key: 'slot-travel', hint: 'How far the shaft can move, end to end. The box makes room for the wheel at both ends of it.',
    }) : null,
    el('p', { class: 'field__hint', text: {
      ball: `${count} of ${size} (hole × outside × width).${steps}`,
      bush: `${count} of ${size} (hole × outside × length).${steps}`,
      press: `${fixedIn} It stands still, and every gear on it has a brass bush of its own.`,
      bolt: `${fixedIn} It stands still, and every gear on it has a brass bush of its own.`,
      slot: `An M${b?.d} thread and a ${b?.d > 16 ? 'nut' : 'wing nut'} at each end clamp the shaft, so it stands still. The wheel turns on a brass bush inside it.`,
      none: 'The shaft runs straight in the wall. Fine for something turned by hand.',
    }[kind] }),
    shaft.slots && kind !== 'slot' ? el('p', { class: 'field__hint', text: 'These holes are fixed, so it cannot be tightened later. Slotted holes can.' }) : null,
  ];
}

/** How thick a shaft is and what it runs in. The Shafts page asks the same two things. */
export function shaftSizeFields(shaft, patch) {
  if (shaft.motor) return runsInFields(shaft);
  return [
    numberField(shaft.hex === 'bar' ? 'Hex bar, across the flats' : 'Shaft diameter', shaft.d, (d) => patch({ d }), {
      min: { bar: 4, cut: 5 }[shaft.hex] ?? 1, max: 500, step: 1, unit: 'mm', key: 'shaft-d',
      hint: shaft.dAuto
        ? (shaft.alike ? 'As thick as the hardest working of the gears that are the same needs. Type your own if you have a shaft already.' : shaft.axle ? 'Nothing twists it, so this goes by how hard its gears work. Type your own if you have a shaft already.' : shaft.torque === null ? 'A starting size. Type your own if you have a shaft already.' : `Picked for the ${fmtNum(shaft.torque, 3)} N·m in it. Type your own if you have a shaft already.`)
        : shaft.axle ? `${shaft.suggested} mm would be enough.` : `${shaft.suggested} mm would carry the torque.`,
      ...(shaft.hex === 'bar' ? { info: `Sold in ${HEX_BARS.slice(0, 12).join(', ')} mm and thicker. Below 10 mm not everybody has it.` } : {}),
    }),
    shaft.dAuto ? null : buttonRow([button('Size it for me', () => patch({ d: undefined }), { small: true, key: 'shaft-auto' })]),
    shaft.hex && atLeast('advanced') ? chipField('Hexagon', Object.entries(HEX_SHAFTS).map(([value, label]) => ({ value, label })), shaft.hex, (hex) => patch({ hex: hex === 'cut' ? hex : undefined }), {
      info: 'Hex bar is six-sided from end to end, and only its ends are turned round, for the bearings. The other way is a round bar with six flats cut where the gears sit, which is what you want if it has to be round somewhere else.',
    }) : null,
    shaft.hex === 'cut' ? el('p', { class: 'field__hint', text: `Six flats, ${shaft.flats} mm apart. That is the biggest hexagon this bar has room for.` }) : null,

    ...(shaft.floats || shaft.fast ? [] : runsInFields(shaft, patch)),
  ];
}

/** Change the screws or the feet of the box, or how it opens. Feet need a flat bottom, so a round one gets that. */
const setMount = (update, values) => update((draft) => {
  const box = { ...draft.train.box, ...values };
  for (const key of ['screws', 'feet', 'split']) if (!box[key]) delete box[key];
  if (box.feet && box.mode === 'wrap' && box.base === null) box.base = 10;
  draft.train = { ...draft.train, box };
});
const screwsFor = (box) => ({ d: suggestScrew(box.size), count: 0 });
const splitFor = (box) => ({ d: suggestScrew(box.size, 4), seal: 0 });
const feetFor = (box) => ({ d: suggestScrew(box.size, 4), count: 2 });

/** What closes the gearbox, and what holds it down. */
function mountSection(model, box, update) {
  if (box.open) return null;
  if (box.corner) return section('Screws and feet', [
    el('p', { class: 'field__hint', text: 'A box that goes round a corner has shafts coming out of its sides, right where screws and feet would go. The bench does not place those yet, so you have to add them yourself, or clamp or glue the lid.' }),
  ], { key: 'mount', group: 'train', info: 'What keeps the gearbox shut, and what holds it down.' });
  const asked = model.box;
  const { screws, feet } = box.mount ?? {};
  const size = (label, key, start, options) => selectField(label, [{ value: 0, label: 'None' }, ...SCREWS.map(({ d }) => ({ value: d, label: `M${d}` }))], asked[key]?.d ?? 0,
    (value) => setMount(update, { [key]: Number(value) ? { ...start, ...asked[key], d: Number(value) } : null }), { key: `mount-${key}`, ...options });
  const { split } = box;
  // Two halves need the shafts in one line. If turning the gears that way gives no new mistakes, offer it.
  const wrong = (work) => work.problems.filter((p) => p.level === 'error').length;
  const straight = asked.split && !split && box.mount?.split?.off ? inLine(model) : null;
  const fits = straight && (() => { const work = workOut(straight); return work.box.split && wrong(work) <= wrong(workOut(model)); })();
  const facts = [
    ...(split ? [
      ['Bolts, with nuts', `${split.bolts.length} × M${split.d}${split.length ? ` × ${split.length} mm` : ''}`],
      ['Holes for them', `Ø${split.hole} mm`],
      ['Furthest apart', `${mm0(split.gap)} mm`],
      ['Pins, to line them up', `${split.pins.length} × Ø${split.d}${split.pin ? ` × ${split.pin} mm` : ''}`],
      ['Edge on each half', `${mm0(split.thick)} mm thick, ${mm0(split.wide)} mm wide`],
    ] : []),
    ...(screws ? [
      ['Screws for the lid', `${screws.spots.length} × M${screws.d}${screws.length ? ` × ${screws.length} mm` : ''}`],
      ['Holes in the lid', `Ø${screws.hole} mm`],
      ['Holes in the box, for the thread', `Ø${screws.tap} mm, ${mm0(screws.depth)} mm deep`],
      ['Furthest apart', `${mm0(screws.gap)} mm`],
    ] : []),
    ...(feet ? [
      ['Holes in the feet', `${feet.holes.length} × Ø${feet.hole} mm`],
      ['From one foot to the other', `${mm0(feet.holes.at(-1).x - feet.holes[0].x)} mm`],
      feet.count > 1 && ['Along one foot, first to last', `${mm0(feet.holes[feet.count - 1].z - feet.holes[0].z)} mm`],
      ['Thickness of the feet', `${mm0(feet.thick)} mm`],
    ].filter(Boolean) : []),
  ];
  return section('Screws and feet', [
    chipField('It opens', [
      { value: 'lid', label: 'With a lid', title: 'At the end of the shafts. The simplest to make' },
      { value: 'split', label: 'Between the shafts', title: 'Two halves that meet in the middle of all the shafts' },
    ], asked.split ? 'split' : 'lid', (value) => setMount(update, { split: value === 'split' ? splitFor(box) : null }), {
      info: 'A lid comes off at the end of the shafts, so everything goes in from that one side. Two halves meet in the middle of the shafts, so you can put each shaft together on the table, with its gears and bearings, and lay it in. That needs all the shafts in one straight line, seen from the front.',
    }),
    asked.split && !split && el('p', { class: 'field__hint', text: box.mount.split.no }),
    fits && buttonRow([button('Put the shafts in line', () => update((draft) => { draft.train = inLine(draft.train); }), { small: true, primary: true, key: 'mount-in-line', title: 'Turns every gear to straight beside the one that turns it. No ratio changes' })]),
    split && selectField('Bolts round the edge', SCREWS.map(({ d }) => ({ value: d, label: `M${d}` })), asked.split.d, (d) => setMount(update, { split: { ...asked.split, d: Number(d) } }), {
      key: 'mount-split', info: 'One beside every shaft, where its bearing pushes the halves apart, one at every corner, and more in between where they would be too far apart. The two pins are as thick as the bolts.',
    }),
    split && selectField('Between the halves', SEALS.map(({ t, label }) => ({ value: t, label })), sealOf(asked.split.seal).t, (seal) => setMount(update, { split: { ...asked.split, seal: Number(seal) } }), {
      key: 'mount-seal', hint: sealOf(asked.split.seal).hint, info: 'Its thickness is taken off the halves, so the holes for the bearings are round once it is in. Its shape, with all the holes, is under Export.',
    }),
    !split && size('Screws in the lid', 'screws', screwsFor(box), {
      info: 'They go into the wall all round. Where the wall is too thin for them, it gets a thicker place there.',
      hint: asked.screws ? 'In a printed box they cut their own thread. In metal, cut it first with a tap.' : 'Without them you need clamps or glue to keep the lid on.',
    }),
    !split && asked.screws && numberField('How many', asked.screws.count || '', (count) => setMount(update, { screws: { ...asked.screws, count: count || 0 } }), {
      min: 0, max: MOST_SCREWS, step: 1, integer: true, optional: true, key: 'mount-count',
      hint: `Leave it empty for one every ${screws?.most ?? 0} mm or less, and at every corner.`,
    }),
    size('Feet to bolt it down', 'feet', feetFor(box), {
      info: `A strip along both sides of a flat bottom, with holes in it. They belong to the ${split ? 'bottom half' : 'box and not to the lid'}, so you can open it while it is bolted down.`,
      hint: !asked.feet && box.mode === 'wrap' && box.base === null ? 'It gets a flat base with them.' : null,
    }),
    asked.feet && numberField('Bolts on each side', asked.feet.count, (count) => setMount(update, { feet: { ...asked.feet, count } }), { min: 1, max: MOST_FEET, step: 1, integer: true, key: 'mount-feet-count' }),
    facts.length ? el('dl', { class: 'dims' }, facts.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])) : null,
  ].filter(Boolean), { key: 'mount', group: 'train', info: 'What keeps the gearbox shut, and what holds it down.' });
}

/** The enclosure: what shape it is, and the space it has to go in. */
function boxSection(model, box, update) {
  const set = (host, values) => update((draft) => {
    draft.train = { ...draft.train, [host]: { ...draft.train[host], ...values } };
  });
  const fit = (key) => (value) => update((draft) => {
    draft.train = fitTrain({ ...draft.train, fit: { ...draft.train.fit, [key]: value } });
  });
  const more = atLeast('advanced');
  const asked = fitScale(box.size, model.fit);
  const m = model.defaults.m;
  const standard = [...MODULE_I].reverse().find((v) => v <= m + 1e-9);
  const field = (key, label) => numberField(label, model.fit[key] || '', fit(key), {
    min: 0, max: 5000, step: 5, unit: 'mm', key: `fit-${key}`, optional: true,
  });

  // A round bottom has nothing for feet to be on.
  const underneath = (base) => update((draft) => { const { feet, ...rest } = draft.train.box; draft.train = { ...draft.train, box: { ...rest, base, ...(feet && base !== null ? { feet } : {}) } }; });
  return section('Gearbox', [
    chipField('Box shape', [
      { value: 'rect', label: 'Rectangle', title: 'One plain box round everything' },
      { value: 'wrap', label: 'Shrink-wrap', title: 'Follows the round of every gear, with the same gap all round' },
      { value: 'none', label: 'No box', title: 'Just the gears and their shafts, as on a bicycle' },
    ], box.mode, (mode) => set('box', { mode }), {
      info: 'A rectangle is easier to machine. Shrink-wrap follows the gears with one even wall and no sharp corners, so it is lighter and prints well.',
    }),
    box.corner && box.mode === 'wrap' ? el('p', { class: 'field__hint', text: 'Round a corner the box is always a rectangle, so that every shaft has a flat wall square to it.' }) : null,
    more && box.mode === 'wrap' && !box.corner ? chipField('Underneath', [
      { value: 'round', label: 'Round', title: 'Follows the gears all the way round' },
      { value: 'flat', label: 'Flat base', title: 'Straight sides down to a flat bottom it can stand on' },
    ], box.base === null ? 'round' : 'flat', (value) => underneath(value === 'flat' ? 10 : null), {
      info: 'A flat base goes straight down from the widest points, so the box stands level whatever angle the gears are at.',
    }) : null,
    more && box.mode === 'wrap' && box.base !== null && !box.corner ? numberField('How far down', box.base, (base) => set('box', { base }), {
      min: 0, max: 1000, step: 5, unit: 'mm', key: 'box-base',
      hint: 'Below the lowest point of the wall. At 0 it is only flattened off.',
    }) : null,
    more && el('dl', { class: 'dims' }, [
      ['Length', box.size.length], ['Height', box.size.height], ['Width', box.size.width],
    ].flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: `${mm0(value)} mm` })])),

    el('p', { class: 'field__hint', text: 'Does it have to fit somewhere? Fill in the sizes that matter and leave the rest empty. Every gear is resized to suit; no ratio changes.' }),
    field('length', 'Fit in length'), field('height', 'Fit in height'), field('width', 'Fit in width'),
    asked ? el('p', { class: 'field__hint', text: `Tooth size (module) is now ${fmtNum(m, 4)} mm.` }) : null,
    asked ? buttonRow([
      Math.abs(asked - 1) > 0.005 ? button('Scale to fit', () => update((draft) => { draft.train = fitTrain(draft.train); }), {
        small: true, primary: true, key: 'fit-now',
      }) : null,
      more && standard && !isStandardModule(m) ? button(`Use standard module ${standard}`, () => update((draft) => {
        draft.train = scaleTrain(draft.train, standard / draft.train.defaults.m);
      }), { small: true, key: 'fit-standard', title: 'The next size down that cutters are sold in, so it still fits' }) : null,
    ].filter(Boolean)) : null,

    more ? numberField('Gap from gear to wall', box.clearance, (clearance) => set('box', { clearance }), {
      min: 0.5, max: 200, step: 1, unit: 'mm', key: 'box-clearance',
      hint: 'Gears next to each other on a shaft are kept half of this apart.',
    }) : null,
    more ? numberField('Wall thickness', box.wall, (wall) => set('box', { wall }), {
      min: 0.5, max: 200, step: 1, unit: 'mm', key: 'box-wall',
      info: 'The bearings sit in the wall, so it is best at least as thick as they are wide.',
    }) : null,
  ], {
    key: 'box', group: 'train',
    info: 'The box is worked out from the gears, so it follows whatever you do to them.',
  });
}

/** How much the teeth can push: width, material, and which gear gives up first. */
function strengthSection(model, strength, update) {
  const set = (values, clears) => update((draft) => {
    draft.train = { ...draft.train, defaults: { ...draft.train.defaults, ...values } };
    for (const node of draft.train.nodes) delete node[clears];
  });
  const material = model.defaults.material || 'steel';
  const own = (key) => model.nodes.some((n) => n[key]);
  const rows = Object.entries(strength.gears).map(([id, g]) => {
    return { _id: id.endsWith('.planet') ? id.split('.')[0] : id, name: nameOf(model, id), force: fmtNum(g.forces.tangential, 3), able: fmtNum(g.force, 3), use: `${fmtNum(g.use * 100, 3)}%` };
  });

  return section('Width, material and strength', [
    numberField('Gear width', model.defaults.width, (width) => set({ width }, 'width'), {
      min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'train-width',
      hint: own('width') ? 'Some gears have their own width. Changing this sets them all.' : 'Twice as wide carries twice the load. About ten times the module is usual.',
    }),
    selectField('Made of', Object.values(MATERIALS).map((m) => ({ value: m.id, label: m.label })), material,
      (value) => set({ material: value }, 'material'), {
        key: 'train-material', hint: `${materialOf(material).note}${own('material') ? ' Some gears have their own; changing this sets them all.' : ''}`,
      }),
    numberField('Turned with', model.inputTorque, (inputTorque) => update((draft) => {
      draft.train = { ...draft.train, inputTorque };
    }), {
      unit: 'N·m', min: 0, max: 100000, step: 1, key: 'strength-torque',
      info: 'The torque at the input. One newton-metre is about a 100 g weight hung on a one-metre arm.',
    }),
    strength.maxInputTorque ? el('p', {
      class: 'field__hint',
      text: `It can take about ${fmtNum(strength.maxInputTorque, 3)} N·m at the input. ${nameOf(model, strength.weakest)} would give up first.`,
    }) : el('p', { class: 'field__hint', text: 'Drive the train and give it some torque to see what it can take.' }),
    rows.length ? table([
      { key: 'name', label: 'Gear' }, { key: 'force', label: 'Push, N', num: true },
      { key: 'able', label: 'Limit, N', num: true }, { key: 'use', label: 'Used', num: true },
    ], rows, { onRowClick: (row) => update((draft) => { draft.selectedId = row._id; }) }) : null,
  ], {
    key: 'strength', group: 'train',
    info: 'An estimate from tooth bending alone, with a margin already in the material figures. Good for comparing designs. A gearbox people depend on needs a proper calculation.',
  });
}

function addSection(model, selectedId, update) {
  const node = nodeById(model, selectedId);
  return section('Add', [
    el('p', { class: 'muted', text: `Attached to ${node?.name || selectedId}.` }),
    el('div', { class: 'chipset' }, Object.values(LINKS).map((link) => el('button', {
      class: 'chip', type: 'button', title: link.summary, text: link.label, 'data-field': `add:${link.id}`,
      disabled: canAdd(model, node, link) ? null : true,
      on: { click: () => addTo(update, selectedId, link.id) },
    })), el('button', {
      class: 'chip', type: 'button', title: RACK.summary, text: RACK.label, 'data-field': 'add:rack',
      disabled: canRack(model, node) ? null : true, on: { click: () => addRackTo(update, selectedId) },
    })),
    atLeast('advanced') && node?.kind === 'planetary' ? buttonRow([
      button('Another stage', () => stageOn(update, selectedId), { small: true, key: 'add-stage', title: 'One more set like it, turned by the output of this one. The ratios multiply.' }),
    ]) : null,
  ], { key: 'add', group: 'train', info: 'Every gear hangs off one already in the train, so the drawing can never show a mesh that could not exist.' });
}

function driveSection(model, list, result, selectedId, update) {
  const driveable = list.filter((body) => body.driveable);
  const current = driveable.find((body) => body.id === selectedId) || driveable.find((body) => body.nodeId === selectedId) || driveable[0];
  if (!current) return null;

  const rpm = model.drives?.[current.id];
  const held = (model.grounds || []).includes(current.id);

  return section('Drive and hold', [
    el('p', {
      class: 'field__hint',
      text: 'The Drive button in the gear list moves the input to that shaft. This panel adds a second one, which is what a differential needs.',
    }),
    selectField('Shaft', driveable.map((body) => ({ value: body.id, label: body.label })), current.id,
      (value) => update((draft) => { draft.selectedId = value; }), { key: 'drive-shaft' }),

    numberField('Driven at', rpm ?? '', (value) => update((draft) => {
      draft.train = setDrive(draft.train, current.id, value);
    }), {
      unit: 'rpm', step: rpmStep(rpm), min: -100000, max: 100000,
      info: 'Negative means the other way round. Every other speed in the train follows from this one.',
    }),

    buttonRow([
      rpm !== undefined ? button('Stop driving this shaft', () => update((draft) => {
        draft.train = setDrive(draft.train, current.id, null);
      }), { small: true }) : null,
      button(held ? 'Release from the casing' : 'Hold to the casing', () => update((draft) => {
        draft.train = toggleGround(draft.train, current.id);
      }), { small: true, primary: held }),
    ].filter(Boolean)),

    el('p', {
      class: 'field__hint',
      text: result.status === 'underdetermined'
        ? `${result.dof} more shaft${result.dof === 1 ? '' : 's'} must be driven or held before the speeds are decided.`
        : result.status === 'inconsistent'
          ? 'These constraints contradict each other.'
          : 'Every speed in this train is decided.',
    }),

    numberField('Input torque', model.inputTorque, (value) => update((draft) => {
      draft.train = { ...draft.train, inputTorque: value };
    }), { unit: 'N·m', min: 0, max: 100000, step: 1, key: 'input-torque' }),
  ], { key: 'drive', group: 'train' });
}

function viewSection(state, update, views) {
  const set = (key) => (value) => update((draft) => { draft.view[key] = value; });
  return section('View', [
    toggleField('Animate', state.view.animate, set('animate')),
    toggleField('Grid', state.view.showGrid, set('showGrid'), {
      info: 'Graph paper behind the drawing. The size of one square is printed at the bottom left.',
    }),
    toggleField('Gearbox walls', state.view.showBox, set('showBox')),
    toggleField('Labels and speeds', state.view.showLabels, set('showLabels')),
    ...viewChips(state, update, views),
    toggleField('Pitch circles', state.view.showPitch, set('showPitch'), {
      info: 'The circles that actually roll on each other. Two gears mesh when their pitch circles touch — the teeth only stop them slipping.',
    }),
    sliderField('Animation speed', state.view.speed, set('speed'), {
      min: 0.05, max: 4, step: 0.05, format: (v) => `${v.toFixed(2)}×`,
      info: 'Real speed would be a blur, so the animation is slowed. The ratios between the gears are exact whatever this is set to.',
    }),
  ], { key: 'view', group: 'train' });
}

/** How it is used, what that asks of the oil, and what to do when. */
function upkeepSection(upkeep, update) {
  const { service, oil, wear, rows, year } = upkeep;
  const set = (key) => (value) => update((draft) => { draft.train = { ...draft.train, service: { ...service, [key]: value } }; });
  const choices = (from) => Object.entries(from).map(([value, { label, note }]) => ({ value, label, title: note }));
  return section('Oil and upkeep', [
    numberField('Runs', service.hoursPerDay, set('hoursPerDay'), { unit: 'h a day', min: 0.1, max: 24, step: 1, key: 'hours-day' }),
    numberField('On', service.daysPerWeek, set('daysPerWeek'), { unit: 'days a week', min: 0.1, max: 7, step: 1, key: 'days-week' }),
    chipField('The work is', choices(SHOCK), service.shock, set('shock'), { info: 'Knocks shorten a bearing’s life far more than you would think: a quarter more load halves it.' }),
    chipField('Oil', choices(OILS), service.oil, set('oil')),
    numberField('How hot the oil gets', service.temp, set('temp'), { unit: '°C', min: -40, max: 200, step: 5, key: 'oil-temp', info: `Up to ${OIL_TEMP} °C it lasts its full time. Every 10 °C above that halves it.` }),
    atLeast('expert') ? numberField('First oil change after', service.firstChange, set('firstChange'), { unit: 'h', min: 0, max: 100000, step: 100, key: 'oil-first' }) : null,
    atLeast('expert') ? numberField('Then every', service.change, set('change'), { unit: 'h', min: 1, max: 100000, step: 500, key: 'oil-change', info: 'For mineral oil that stays cool. The maker of your oil will have a better number: put it here.' }) : null,
    oil ? el('dl', { class: 'dims' }, [
      oil.viscosity ? ['Thickness', `ISO VG ${oil.viscosity}`] : null,
      oil.fill ? ['Fill to', `${fmtNum(oil.fill.depth, 3)} mm deep`] : null,
      oil.fill ? ['That is about', `${fmtNum(oil.fill.litres, 2)} litres`] : null,
    ].filter(Boolean).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { class: 'value', text: value })])) : null,
    el('ol', { class: 'steps-list' }, rows.map((row) => el('li', {}, [el('strong', { text: `${row.what}. ` }), `${howOften(row)}. `, el('span', { class: 'field__hint', text: row.why })]))),
    ...wear.map((w) => el('p', { class: 'field__hint', text: `${w.small.name} and ${w.big.name}: ${w.text}` })),
    el('p', { class: 'field__hint', text: `Counted over ${fmtNum(year, 3)} running hours a year. Bearing lives are worked out. The oil times are rules of thumb.` }),
  ], { key: 'upkeep', group: 'train', info: 'A plan for looking after this gearbox: when to change the oil, when to look inside, and how long the bearings last.' });
}

/** The bench's own assumptions, open to anybody who has better ones. */
function factorsSection(model, update) {
  const now = factorsOf(model);
  const field = (key, label, options) => numberField(label, now[key], (value) => update((draft) => {
    draft.train = { ...draft.train, factors: { ...factorsOf(draft.train), [key]: value } };
  }), { min: FACTOR_RANGE[key][0], max: FACTOR_RANGE[key][1], key: `factor-${key}`, ...options });
  return section('What the bench assumes', [
    field('margin', 'Safety margin on teeth', { step: 0.1, info: 'At 1 a tooth may be pushed right up to the figure for its material, which already has some room in it. At 2 it may carry half of that.' }),
    field('idler', 'A gear bent both ways may carry', { step: 0.05, unit: '× the rest', info: 'The teeth of an idler are pushed from one side and then from the other, and that tires them sooner.' }),
    field('twist', 'Size shafts for', { step: 5, unit: 'MPa', info: 'How hard the steel of a shaft may be twisted when the bench picks its diameter. Lower gives thicker shafts.' }),
    field('bend', 'A shaft may reach', { step: 5, unit: 'MPa', info: 'Bending and twisting together, on the Shafts page. Low for steel on purpose: there is a key slot in it, and it bends the other way on every half turn.' }),
    model.nodes.some((n) => n.link === 'worm') ? field('friction', 'Friction of a worm', { min: 0, step: 0.01, optional: true, info: 'Between the worm and its wheel. Left empty, it goes by the two materials and by how fast they slide. Dry plastic is around 0.3, oiled steel on bronze from 0.15 down to 0.03.', hint: now.friction ? 'Empty it to go by the materials again.' : 'By the materials and the speed.' }) : null,
    JSON.stringify(now) === JSON.stringify(FACTORS) ? null : buttonRow([button('Back to the usual ones', () => update((draft) => {
      draft.train = { ...draft.train, factors: { ...FACTORS } };
    }), { small: true, key: 'factors-reset' })]),
  ], { key: 'factors', group: 'train', info: 'Numbers that are a judgement rather than a sum. The bench has to pick something; this is where you pick something else.' });
}

const PART_COLUMNS = [
  { key: 'nr', label: 'Nr', num: true }, { key: 'count', label: 'Count', num: true }, { key: 'name', label: 'Part' },
  { key: 'size', label: 'Size' }, { key: 'material', label: 'Material' }, { key: 'how', label: 'Make or buy' },
];

function partsSection({ parts, upkeep }) {
  const rows = parts.map((p) => ({ ...p, how: p.make ? 'Make' : 'Buy' }));
  const plan = upkeep.rows.map((row) => ({ what: row.what, when: howOften(row), why: row.why }));
  return section(`Parts list (${parts.reduce((n, p) => n + p.count, 0)})`, [
    table([{ key: 'count', label: '×', num: true }, { key: 'name', label: 'Part' }, { key: 'size', label: 'Size' }], rows, { wrap: true }),
    buttonRow([
      button('Parts (CSV)', () => downloadBlob(new Blob([toCsv(PART_COLUMNS, rows)], { type: 'text/csv;charset=utf-8' }), 'gearbox-parts.csv'), { small: true, title: 'Opens in any spreadsheet' }),
      button('Print parts and upkeep', () => printTables('Gearbox: parts and upkeep', [
        { title: 'Parts', columns: PART_COLUMNS, rows },
        {
          title: 'Upkeep', columns: [{ key: 'what', label: 'What' }, { key: 'when', label: 'When' }, { key: 'why', label: 'Why' }], rows: plan,
          note: `Counted over ${fmtNum(upkeep.year, 3)} running hours a year. Oil times and part sizes are a starting point: check them with whoever sells you the parts.`,
        },
      ]), { small: true }),
    ]),
  ], { key: 'parts', group: 'train', info: 'Everything there is to make or buy, with how many of each. Parts that are the same share a line.' });
}

export function upkeepPanels({ service, oil, wear, bearings }) {
  const pair = wear.filter((w) => w.stress !== null).sort((a, b) => b.stress - a.stress)[0];
  const first = [...bearings].sort((a, b) => a.hours - b.hours)[0];
  return [
    {
      level: 'advanced',
      title: 'What wears out first',
      plain: [
        'Bearings do. A ball rolling over the same ring millions of times tires the steel until a flake comes off. Twice the load does not halve that life, it cuts it to an eighth.',
        'Oil comes next. It keeps the teeth from touching at all, but it thins, burns and fills with fine metal. Teeth that are big enough for their load come last: they can run for as long as the machine does.',
      ],
      formula: 'L₁₀ = (C / P)³ million turns',
      worked: [
        ...bearings.map((b) => `${b.shaft.name}: ${b.hours === Infinity ? 'no load' : fmtHours(b.hours)}`),
        ...(first && service.shock !== 'smooth' ? ['', `Knocks count as ${SHOCK[service.shock].factor} times the load, so life ÷ ${fmtNum(SHOCK[service.shock].factor ** 3, 3)}`] : []),
        ...(oil ? ['', `Oil: every ${fmtHours(oil.hours)}${oil.byAge ? ', because it gets old before it is used up' : ''}`] : []),
      ].join('\n'),
    },
    pair ? {
      level: 'expert',
      title: 'Why teeth pit',
      plain: [
        'Two teeth touch along a thin line, so the steel there is squeezed far harder than anywhere else in the gear. Pushed in and let go on every turn, it cracks just below the surface and a small crater drops out.',
        'That is a different question from whether a tooth snaps off. Bigger teeth stop them snapping. Bigger or wider wheels, or harder steel, stop them pitting, which is why car gears have a hardened skin over a tough middle.',
      ],
      formula: 'σ_H = Z_E · Z_H · √( F / (b·d₁) · (u ± 1)/u )\n\n  Z_E  how much the materials give\n  Z_H  2.49 for a 20° tooth\n  u    teeth on the big one / teeth on the small one',
      worked: `${pair.small.name} and ${pair.big.name}: ${fmtNum(pair.stress, 3)} MPa${pair.limit ? ` of about ${pair.limit}` : '. This material wears before it pits'}\n\nThe limits are indicative. A real design uses ISO 6336.`,
    } : null,
  ].filter(Boolean);
}

function exportSection(drawn, model, layout, result, box) {
  return section('Export', [
    buttonRow([
      button('To cut (DXF)', () => downloadTrainDxf(model, layout, {
        phases: trainPhases(model, layout, result.speeds, 0),
        bore: 4,
        boreFor: (node) => boreOutline(boreSpecOf(node, shaftOf(box.shafts, node.id)), { steps: 48 }),
        featuresFor: (node) => box.gears.find((g) => g.id === node.id)?.features,
        setFor: (id) => setCuts(model, box, id),
        enclosure: [...box.side.outer, ...box.side.inner],
        split: box.split,
        // Also those for a motor and a ring, on whichever side they are.
        drills: [...box.drills, ...box.fixings, ...box.shafts.filter((s) => s.motor && !s.motor.servo && !box.open).map((s) => ({ x: s.x, y: s.y, r: s.motor.hole / 2 }))],
      }), { small: true, primary: true, title: 'Every gear at its real centre, full size in millimetres' }),
      box.split?.seal ? button('Gasket (DXF)', () => downloadSheetDxf(boxHalves(box).sheet, 'gasket'), { small: true, title: 'What goes between the two halves, flat and full size, with all its holes' }) : null,
      button('Report (PDF)', drawn.report, { small: true, key: 'report', title: 'Every gear and shaft on a page of its own, with the parts list and how to put it together' }),
      button('Picture (PNG)', () => downloadPng(drawn.gears(), 'gear-train'), { small: true }),
      atLeast('advanced') ? button('SVG', () => downloadSvg(drawn.gears(), 'gear-train'), { small: true }) : null,
      atLeast('advanced') ? button('Gearbox SVG', () => downloadSvg(drawn.box(), 'gearbox-from-above'), { small: true }) : null,
    ].filter(Boolean)),
    el('p', {
      class: 'field__hint',
      text: 'The DXF is the real thing: every gear at its true centre distance with its own shaft hole, key or spline, and the walls of the box, in millimetres, one layer per feature.',
    }),
    stlButtons(drawn.parts, 'gear-train', { seen: drawn.solid, phases: trainPhases(model, layout, result.speeds, 0) }),
  ], { key: 'export', group: 'train' });
}

/** 3D files. The same buttons on every tab that has a 3D view. */
export function stlButtons(parts, name, { seen = false, phases = null } = {}) {
  return el('div', {}, [
    buttonRow([
      button('Parts to print (STL)', () => downloadParts(parts(), name), { small: true, title: 'A zip with one file for every different part' }),
      atLeast('advanced') ? button('All together (STL)', () => downloadAssembly(parts(), name, phases), { small: true, title: 'One file with everything in its place' }) : null,
      seen ? button('3D picture', async () => downloadBlob(await view3dBlob(), `${name}-3d.png`), { small: true }) : null,
    ].filter(Boolean)),
    el('p', { class: 'field__hint', text: 'Millimetres. Printed teeth come out a little fat, so give them some play and test one pair before you print the lot.' }),
  ]);
}

/* ------------------------------------------------------------ teaching -- */

export function explainPanels(model, layout, result, output, box, strength, selected, update, chains) {
  const panels = chains.length ? chainPanels(chains.find((c) => c.node === chainOf(model, selected?.id)), result) : [];
  const own = (test) => (selected && test(selected) ? selected : model.nodes.find(test));
  const firstMesh = own((node) => node.link === 'mesh' || node.link === 'internal');
  const parent = firstMesh ? nodeById(model, firstMesh.parent) : null;

  if (firstMesh && parent && parent.kind !== 'planetary') {
    const reduced = reduceRatio(firstMesh.z, parent.z);
    const external = firstMesh.link === 'mesh';
    panels.push({
      level: 'simple',
      title: 'Why a gear pair changes speed',
      plain: [
        'Two meshing gears roll on each other without slipping, so the rim of one travels exactly as far as the rim of the other. The big one therefore turns more slowly, in proportion to how many teeth it has.',
        external
          ? 'They also turn opposite ways, because they are pushing on each other from outside. That is a property of every external mesh, and it is why a train of three gears comes out turning the same way it went in.'
          : 'A pinion inside a ring turns the same way as the ring, because it is pushing from the inside rather than against the outside.',
      ],
      formula: 'n₂ = ∓ n₁ · z₁ / z₂\n\n  n  speed, rpm\n  z  number of teeth\n  −  external mesh (reverses)\n  +  internal mesh or belt (keeps direction)',
      worked: [
        `${parent.name || parent.id}: z₁ = ${parent.z} teeth at ${fmtNum(result.speeds[parent.id] ?? 0, 4)} rpm`,
        `${firstMesh.name || firstMesh.id}: z₂ = ${firstMesh.z} teeth`,
        '',
        `n₂ = ${external ? '−' : '+'} ${fmtNum(result.speeds[parent.id] ?? 0, 4)} × ${parent.z} / ${firstMesh.z}`,
        `   = ${fmtNum(result.speeds[firstMesh.id] ?? 0, 4)} rpm`,
        '',
        `In lowest terms the pair is ${reduced.a} : ${reduced.b}.`,
      ].join('\n'),
    });

    const [low, high] = parent.z <= firstMesh.z ? [parent, firstMesh] : [firstMesh, parent];
    const better = nearestHunting(low.z, high.z);
    // Those that are not round always meet the same teeth: that is what keeps wide against narrow.
    if (!isShaped(firstMesh)) panels.push(huntingPanel(low.z, high.z, {
      actions: [
        button('Mark a tooth and watch', () => markTooth(update, low.id), { small: true, key: 'mark-watch' }),
        huntingOf(low.z, high.z).hunting ? null :
        button(`Change ${high.name || high.id} from ${high.z} to ${better} teeth`, () => update((draft) => {
          draft.train = updateNode(draft.train, high.id, { z: better });
        }), { small: true, key: 'make-hunting' }),
      ].filter(Boolean),
    }));
  }

  panels.push({
    level: 'expert',
    title: 'How the whole train is solved',
    plain: [
      'Speeds are not passed down the train one gear at a time. Every relationship is written as an equation and the whole set is solved at once.',
      'That is what lets the tool say "you have not said enough yet" instead of inventing a number: a planetary set couples three shafts through one mesh, so it has two degrees of freedom, and until two of them are pinned down there genuinely is no single answer.',
    ],
    formula: 'One equation per relationship, one unknown per shaft:\n\n  mesh      z₁·n₁ + z₂·n₂ = 0\n  ring      z₁·n₁ − z₂·n₂ = 0\n  shaft     n₁ − n₂ = 0\n  planetary z_s·n_s + z_r·n_r − (z_s + z_r)·n_c = 0\n  driven    n = the stated speed\n  held      n = 0',
    worked: [
      ...result.rows.map((row) => `  ${row.text}`),
      '',
      `${result.rows.length} equations, ${result.system.ids.length} unknowns, rank ${result.rank} → ${describeStatus(result)}`,
      '',
      ...result.bodies
        .filter((body) => Number.isFinite(body.rpm))
        .map((body) => `  ${body.label.padEnd(22)} ${fmtNum(body.rpm, 5).padStart(10)} rpm`),
    ].join('\n'),
  });

  if (output && Number.isFinite(output.ratio)) {
    // Only a worm takes something off on the way.
    const share = Math.abs((output.torque ?? 0) / (model.inputTorque * output.ratio));
    const kept = share < 1 - 1e-9 ? share : 1;
    panels.push({
      level: 'advanced',
      title: 'Speed, torque and power',
      plain: [
        'Gears do not create power, they trade speed for turning force. Whatever a shaft gives up in speed it gains in torque, in exactly the same proportion.',
        kept < 1 ? 'What the worm loses to rubbing is taken off here, and nothing else is. Every pair of ordinary gears really costs another 1–2%.' : 'These figures assume no losses. A real spur stage gives back about 1–2% per mesh, so a three-stage box arrives at roughly 95% of what went in.',
      ],
      formula: kept < 1 ? 'P = T · ω,  and of P the part η comes out\n\n  ⇒  T_out = T_in · (n_in / n_out) · η\n\n  T  torque, N·m\n  n  speed, rpm' : 'P = T · ω,  and P is the same all the way through\n\n  ⇒  T_out = T_in · (n_in / n_out)\n\n  T  torque, N·m\n  n  speed, rpm',
      worked: [
        `n_in  = ${fmtNum(result.referenceRpm ?? 0, 5)} rpm`,
        `n_out = ${fmtNum(output.rpm, 5)} rpm`,
        `ratio = ${fmtNum(result.referenceRpm ?? 0, 5)} / ${fmtNum(output.rpm, 5)} = ${fmtNum(output.ratio, 5)}`,
        '',
        `T_out = ${fmtNum(model.inputTorque, 4)} × ${fmtNum(output.ratio, 5)}${kept < 1 ? ` × ${fmtNum(kept, 3)}` : ''}`,
        `      = ${fmtNum(output.torque, 5)} N·m`,
        '',
        `Power both ends: ${fmtNum(Math.abs((result.referenceRpm ?? 0) * model.inputTorque * Math.PI / 30), 4)} W in, ${fmtNum(Math.abs(output.rpm * output.torque * Math.PI / 30), 4)} W out.`,
      ].join('\n'),
    });
  }

  panels.push({
    level: 'simple',
    title: 'From gears to a gearbox',
    plain: [
      'Gears that mesh lie in one flat layer. Gears on the same shaft cannot: they sit side by side along it, each in a layer of its own. You only see that from above, which is what the Gearbox view is for.',
      'Every shaft needs holding at both ends, so it runs in a bearing in each wall. The input comes in through one wall and the outputs leave through another; an idler stays inside.',
    ],
    formula: 'width of the box = gear widths, one per layer\n                 + the gaps between layers\n                 + the gap and the wall on each side',
    worked: [
      `${layout.planeCount} layer${layout.planeCount === 1 ? '' : 's'}, ${fmtNum(box.clearance, 3)} mm gap to the wall, ${fmtNum(box.wall, 3)} mm wall`,
      `width = ${mm0(box.size.width)} mm`,
      '',
      ...box.shafts.map((shaft) => `${shaft.name}: ${shaft.role}, ${fmtNum(shaft.d, 4)} mm ${shaft.hex === 'bar' ? 'hex bar' : 'shaft'}${shaft.motor ? `, in the bearings of the ${wordFor(shaft.motor)}` : shaft.bearing ? `, ${shaft.bearing.d} × ${shaft.bearing.D} × ${shaft.bearing.B} bearings` : ''}`),
    ].join('\n'),
  });

  if (strength.weakest) panels.push(toothPanel(model, strength, strength.weakest));

  const slanted = [selected, ...model.nodes].find((node) => node?.kind === 'gear' && node.link !== 'worm' && !isWorm(model, node) && gearSpec(model, node).betaDeg);
  if (slanted) panels.push(helicalPanel(gearSpec(model, slanted), nameOf(model, slanted.id), strength.gears[slanted.id]?.forces));

  const meshed = own((node) => node.link === 'mesh' && !isShaped(node));
  if (meshed) {
    const a = nodeById(model, meshed.parent);
    if (a && a.kind !== 'planetary') {
      const ga = geometryOf(model, a);
      const gb = geometryOf(model, meshed);
      const distance = centreDistance({ m: ga.m, z1: a.z, z2: meshed.z });
      panels.push({
        level: 'advanced',
      title: 'Where the gears have to sit',
        plain: [
          'The centre distance is not a choice. Two gears mesh when their pitch circles touch, so the shafts are exactly the sum of the pitch radii apart — and that follows from the module and the tooth counts alone.',
          'That is why the handle of a gear swings it round its neighbour and never away from it, and why the exported DXF can be cut and bolted together without further arithmetic.',
        ],
        formula: 'a = m · (z₁ + z₂) / 2      external\na = m · (z₂ − z₁) / 2      pinion inside a ring\n\nd  = m · z          pitch diameter\nd_b = d · cos α     base circle, where the involute starts',
        worked: [
          `m = ${fmtNum(ga.m, 4)} mm${ga.betaDeg ? ` (${fmtNum(ga.mn, 4)} / cos ${ga.betaDeg}°)` : ''}, z₁ = ${a.z}, z₂ = ${meshed.z}`,
          '',
          `a = ${fmtNum(ga.m, 4)} × (${a.z} + ${meshed.z}) / 2`,
          `  = ${fmtNum(distance, 5)} mm`,
          '',
          `d₁ = ${fmtNum(ga.d, 5)} mm    d₂ = ${fmtNum(gb.d, 5)} mm`,
          `contact ratio = ${fmtNum(contactRatio(ga, gb), 4)} tooth pairs in mesh on average`,
        ].join('\n'),
      });
    }
  }

  const set = own((node) => node.kind === 'planetary');
  if (set) {
    const spec = planetarySpec(model, set);
    panels.push({
      level: 'advanced',
      title: 'The planetary set',
      plain: [
        'Stand on the carrier and an epicyclic set looks like an ordinary train running from the sun to the ring. That single change of viewpoint is the whole of the theory, and it gives one equation relating all three shafts.',
        'Note what is missing from it: the planets. They set where the ring has to be, and they share the load, but they contribute nothing at all to the ratio.',
      ],
      formula: 'z_sun·n_sun + z_ring·n_ring = (z_sun + z_ring)·n_carrier\n\nz_ring = z_sun + 2·z_planet\n\nEqual spacing needs (z_sun + z_ring) ÷ planets to be a whole number.',
      worked: [
        `z_sun = ${spec.zSun}, z_planet = ${spec.zPlanet}, z_ring = ${spec.zSun} + 2×${spec.zPlanet} = ${spec.zRing}`,
        '',
        `${spec.zSun}·(${fmtNum(result.speeds[`${set.id}.sun`] ?? 0, 4)}) + ${spec.zRing}·(${fmtNum(result.speeds[`${set.id}.ring`] ?? 0, 4)}) = ${spec.zSun + spec.zRing}·(${fmtNum(result.speeds[`${set.id}.carrier`] ?? 0, 4)})`,
        '',
        `Assembly: (${spec.zSun} + ${spec.zRing}) ÷ ${spec.planets} = ${fmtNum((spec.zSun + spec.zRing) / spec.planets, 5)}`,
        `Planet spin: ${fmtNum(result.speeds[`${set.id}.planet`] ?? 0, 4)} rpm about its own axis, while orbiting at ${fmtNum(result.speeds[`${set.id}.carrier`] ?? 0, 4)} rpm.`,
      ].join('\n'),
    });
  }

  return panels;
}

/** What one gear's teeth can take, against what is asked of them. */
export function toothPanel(model, strength, id) {
  const weak = strength.gears[id];
  const node = partById(model, id);
  return {
    level: 'advanced',
    title: 'How much a tooth can push',
    plain: [
      'A tooth is a short beam sticking out of the gear. The other gear pushes near its tip, and the root has to hold it. A wider gear is a wider beam and a bigger module a thicker one, so both carry more.',
      'The smallest gear on the slowest shaft usually gives up first: that shaft has the most torque, and a small gear turns torque into a bigger push.',
      'This is the Lewis equation. It covers bending only. Hardened gears that run for years tend to fail at the surface instead, so treat the answer as a comparison, not a guarantee.',
    ],
    formula: 'F = σ · b · m · Y · K_v        what the tooth can take\nF = 2000 · T / d               what the torque asks of it\n\n  σ    working stress, MPa        b  face width, mm\n  Y    tooth shape, from the tooth count\n  K_v  6.1 / (6.1 + v), an allowance for speed',
    worked: [
      `${nameOf(model, node.id)}: ${materialOf(materialIdOf(model, node)).label}, σ = ${weak.sigma} MPa`,
      `F = ${weak.sigma} × ${fmtNum(node.kind === 'gear' ? faceOf(model, node) : widthOf(model, node), 4)} × ${fmtNum(weak.mn, 4)} × ${fmtNum(weak.Y, 3)} × ${fmtNum(weak.speed, 3)}${weak.both ? ` × ${fmtNum(factorsOf(model).idler, 3)} (${weak.idler ? 'an idler bends both ways' : 'it is pushed one way and then the other'})` : ''}${factorsOf(model).margin === 1 ? '' : ` / ${fmtNum(factorsOf(model).margin, 3)} (your margin)`} = ${fmtNum(weak.force, 4)} N`,
      isWorm(model, node) ? `asked for: ${fmtNum(weak.forces.axial, 4)} N along the worm, ${fmtNum(weak.use * 100, 3)}% of it` : `asked for: 2000 × ${fmtNum(weak.load, 4)} / ${fmtNum(weak.d, 4)}${isShaped(node) ? ` × ${fmtNum(geometryOf(model, node).shape.peak, 3)} (not round)` : ''} = ${fmtNum(weak.forces.tangential, 4)} N, ${fmtNum(weak.use * 100, 3)}% of it`,
      '',
      weak.use > 0 ? `so the input can take ${fmtNum(model.inputTorque, 4)} / ${fmtNum(weak.use, 4)} = ${fmtNum(model.inputTorque / weak.use, 4)} N·m` : 'so nothing is asked of it yet',
    ].join('\n'),
  };
}

export function chainPanels(chain, result) {
  const { front, rear, size, distance, links, ripple } = chain;
  const [n1, n2] = [result.speeds[front.id] ?? 0, result.speeds[rear.id] ?? 0];
  const small = Math.min(front.z, rear.z);
  return [
    {
      level: 'simple',
      title: 'How a chain changes speed',
      plain: [
        'Every link that goes over the front wheel has to go over the back one too. So in the time the front turns once, the chain moves on by as many links as the front has teeth, and the back turns by that many of its own.',
        'Both wheels turn the same way, unlike two gears that touch. And because the chain does not care how far apart they are, you can move it to other wheels on the same two shafts. That is all shifting gears on a bicycle is.',
      ],
      formula: 'n₂ = n₁ · z₁ / z₂',
      worked: `${front.name}: ${front.z} teeth at ${fmtNum(n1, 4)} rpm\n${rear.name}: ${rear.z} teeth\n\nn₂ = ${fmtNum(n1, 4)} × ${front.z} / ${rear.z} = ${fmtNum(n2, 4)} rpm`,
    },
    chain.shifts ? {
      level: 'advanced',
      title: 'Why a six-speed is not really six speeds',
      plain: [
        `${chain.ratios.length} combinations are not ${chain.ratios.length} different speeds. Some pairs come out nearly the same, so a rider only ever uses the ones that are different enough to feel.`,
        'Engineers choose the tooth counts so that the steps are even: each gear the same percentage faster than the one before, not the same number of turns.',
      ],
      formula: 'step = this ratio / the one below it − 1',
      worked: chain.ratios.map((x, i) => `${x.zFront}/${x.zRear}`.padEnd(8) + fmtNum(x.turns, 3).padStart(6) + (i ? `   +${Math.round((x.turns / chain.ratios[i - 1].turns - 1) * 100)}%` : '') + (x.like ? '   nearly the same' : '')).join('\n'),
    } : null,
    {
      level: 'advanced',
      title: 'How long the chain has to be',
      plain: [
        'A chain is made of an inner link, an outer link, an inner link and so on, so it can only be joined up with an even number of them. The distance you want hardly ever fits that exactly.',
        'So you round up to the next even number and move one shaft until the chain is just tight. That is why motors on chain drives sit on slots, and why the back wheel of a single-speed bicycle can slide.',
      ],
      formula: 'L = 2C/p + (z₁ + z₂)/2 + ((z₂ − z₁)/2π)² · p/C',
      worked: `p = ${fmtNum(size.p, 5)} mm, C = ${fmtNum(distance, 4)} mm${chain.shifts ? ', on the two biggest wheels' : ''}\nRounded up to an even number: ${links} links\nJust tight at C = ${fmtNum(chain.taut, 5)} mm`,
    },
    {
      level: 'expert',
      title: 'Why a small sprocket jerks',
      plain: [
        'A chain does not bend round a circle. It lies on the wheel in straight pieces, so to the chain the wheel is a polygon. As each corner comes round the chain is lifted and dropped, and its speed goes up and down with it.',
        'With few teeth the corners are sharp and the chain jerks, hums and wears. This is worked out for the drawing as a steady speed: the ripple is real but it averages out over each tooth.',
      ],
      formula: 'ripple = 1 − cos(180° / z)\npitch Ø = p / sin(180° / z)',
      worked: `z = ${small}: 1 − cos(${fmtNum(180 / small, 4)}°) = ${fmtNum(ripple * 100, 3)}% up and down, ${small} times a turn\nz = 17: ${fmtNum((1 - Math.cos(Math.PI / 17)) * 100, 3)}%\n\nPitch Ø of the smaller one: ${fmtNum(chainPitchDiameter(size.p, small), 5)} mm${chain.margin ? `\nPull ${fmtNum(chain.pull, 3)} N, breaks at ${size.breaking} N: ${fmtNum(chain.margin, 2)} times, and ${CHAIN_MARGIN} is the least you want.` : ''}`,
    },
  ].filter(Boolean);
}

/** Why teeth are slanted. Shared with the Single gear tab. */
export function helicalPanel(spec, name, forces) {
  return {
    level: 'advanced',
    title: 'Why slant the teeth',
    plain: [
      'Straight teeth meet along their whole width at once, so each one lands with a small knock. That is the whine of a car in reverse. Slanted teeth start at one end and slide across, and there is always more than one pair sharing the load, so they run quieter and carry more.',
      'The price is a sideways push: a slanted tooth tries to screw the gear along its shaft, and the bearings have to hold it. A double helical gear has two halves leaning opposite ways, so the two pushes cancel out. It costs more to make.',
    ],
    formula: 'd  = m · z / cos β       the slant makes the gear bigger\nF_a = F_t · tan β        the sideways push (zero for double helical)\n\n  β  slant of the teeth',
    worked: [
      `${name}: ${fmtNum(spec.mn, 4)} × ${spec.z} / cos ${spec.betaDeg}° = ${fmtNum(spec.m * spec.z, 5)} mm`,
      forces ? `push on the teeth ${fmtNum(forces.tangential, 4)} N, along the shaft ${fmtNum(forces.axial, 4)} N` : null,
    ].filter(Boolean).join('\n'),
  };
}

/* -------------------------------------------------------------- helpers -- */

const describeStatus = (result) => ({
  unique: 'one answer',
  underdetermined: `${result.dof} degree${result.dof === 1 ? '' : 's'} of freedom left`,
  inconsistent: 'no answer — the constraints contradict each other',
}[result.status]);

const countGears = (model) =>
  model.nodes.reduce((total, node) => total + (node.kind === 'planetary' ? 2 + (planetaryCount(node)) : 1), 0);

const planetaryCount = (node) => Math.max(1, node.planets ?? 3);

const nameOf = partName;

/** Why there is nothing to choose about a shaft in the middle of a planetary set. */
export const STUCK = {
  floats: 'It has a planetary set at both ends. The planets push on it evenly from all round, and that is what holds it in the middle, so it needs no bearings and never leaves the box.',
  fast: 'It is held: fixed in the wall, so it does not turn and needs no bearings.',
};


/** Somewhere the new gear will not land on top of an existing sibling. */
function nextFreeAngle(model, parentId) {
  const taken = childrenOf(model, parentId).map((child) => Number(child.angle) || 0);
  for (let angle = 0; angle < 360; angle += 30) {
    if (taken.every((used) => Math.abs(((angle - used + 540) % 360) - 180) > 45)) return angle > 180 ? angle - 360 : angle;
  }
  return 0;
}
