/**
 * One gear, dimensioned — the tool you reach for when you have to cut, print or
 * order a specific part, and the place the involute is explained.
 *
 * It works on a loose gear of its own, or on any gear out of the train. Either
 * way it only ever sees one flat set of settings (`gearSettings`), so there is
 * one tool here and not two.
 */

import { el } from '../dom.js';
import {
  section, numberField, selectField, toggleField, chipField,
  sliderField, stat, bannerList, buttonRow, button, table, atLeast,
} from '../widgets.js';
import { buildTopView } from '../top-view.js';
import { placeViews, viewChips } from '../views.js';
import { buildView3d } from '../view3d.js';
import { gearPart } from '../../assembly.js';
import { helicalPanel, playField, grooveFields, sameFields, FILE } from './train.js';
import { TOOTH_CUTS, isWheel, isLoose, isWorm, geometryOf, nodeById, updateNode, solveTrain, handOf, materialIdOf, shapeProblems, shapeStep } from '../../train.js';
import { layoutTrain } from '../../layout.js';
import { gearSettings, applyGearSettings, soloTrain, gearboxOf, trainStrength, sideFacts, shaftOf } from '../../gearbox.js';
import { sideProblems } from '../../holes.js';
import { holesSection, sideChoices, putOn } from '../holes-panel.js';
import { teethFields, teethButtons } from '../teeth-panel.js';
import { shapePanels, teethHint } from '../shape-panel.js';
import { conePanel } from '../corner-panel.js';
import { wormFields, wormPanels, wormSizes, wheelHint } from '../worm-panel.js';
import { canMiss } from '../../halves.js';
import { MATERIALS, materialOf, toothCapacity, meshForces } from '../../strength.js';
import { renderSingleGear } from '../gear-svg.js';
import { explainStack } from '../explain.js';
import { openReport } from '../report.js';
import { involute, DEG, dimensionRows } from '../../gearmath.js';
import { measuredToothThickness, gearOutline, pointedRadius, rimRadius } from '../../involute.js';
import { nearestModule, isStandardModule, nearestDP, dpFromModule, SERIES } from '../../modules.js';
import { BORE_TYPES, boreOutline, resolveBore, boreProblems, keyForBore, splineForBore } from '../../bore.js';
import { fmtNum, fmtMm, fmtDeg, fmtPct } from '../../format.js';
import { downloadSvg, downloadPng, downloadGearDxf, downloadBlankDxf, downloadStl } from '../export.js';

export const meta = { id: 'gear', label: 'Single gear', short: 'Gear', views: true };

export function render(ctx) {
  const { state, stage, sidebar, readout, banners, explainHost, update } = ctx;
  // A sprocket or a pulley is cut to suit its chain or belt, so there is nothing here to design.
  const picked = nodeById(state.train, state.gearOf);
  const node = isWheel(picked) ? null : picked;
  const solved = node ? solveTrain(state.train) : null;
  const g = node
    ? { series: state.gear.series, ...gearSettings(state.train, node.id, solved) }
    : state.gear;
  const patch = (values) => update((draft) => {
    const { series, ...rest } = values;
    if (series) draft.gear.series = series;
    if (node) draft.train = applyGearSettings(draft.train, node.id, rest);
    else Object.assign(draft.gear, rest);
  });

  const loose = !!node && isLoose(state.train, node);
  const asOwn = soloTrain(g);
  // Out of the train, a gear also has the holes that the pins of its neighbour go into.
  const box = node ? gearboxOf(state.train, layoutTrain(state.train), solved) : gearboxOf(asOwn, layoutTrain(asOwn));
  const side = sideFacts(box, node?.id ?? 'solo', { solid: !(g.bore > 0), loose: !node });
  // The gear by itself: the loose pins through it are not part of it.
  const features = (side?.all ?? []).map(({ dowel, ...f }) => f);
  const putSides = (list) => patch({ features: list });
  const solo = node ? soloTrain({ ...g, features }) : asOwn;
  const geometry = geometryOf(solo, solo.nodes[0]);
  const { cone, worm } = geometry;
  // Whatever is given by the one it runs with is not for choosing here.
  const given = cone || worm || geometry.onWorm;
  const load = node ? trainStrength(state.train, solved).gears[node.id] : null;
  const capacity = load || toothCapacity(geometry, { width: g.width, material: g.material });

  const boreSpec = {
    type: g.boreType,
    diameter: g.bore,
    slotWidth: g.boreSlotWidth,
    slotDepth: g.boreSlotDepth,
    count: g.boreCount,
    majorDiameter: g.boreMajor,
    play: g.borePlay,
    cut: g.boreCut,
    pocket: node ? g.borePocket : null,
  };
  const bore = resolveBore(boreSpec);
  const borePoints = g.bore > 0 ? boreOutline(boreSpec, { steps: 40 }) : null;

  /* -- drawing --------------------------------------------------------- */

  const drawGear = (room) => renderSingleGear(geometry, {
    boreProfile: borePoints, features, small: room.small, hand: node ? handOf(state.train, node) : 1, shaft: g.bore,
    showGrid: state.view.showGrid && !room.small,
    width: Math.min(520, room.width, room.height),
    caption: room.canvas || room.small ? '' : `${node ? `${node.name || node.id} · ` : ''}${g.internal ? 'ring gear' : cone ? 'bevel gear' : worm ? 'worm' : geometry.onWorm ? 'worm wheel' : `${TOOTH_CUTS[g.helix].label.toLowerCase()} teeth`} · module ${fmtNum(g.m, 4)} · ${g.z} ${worm ? `thread${g.z > 1 ? 's' : ''}` : 'teeth'}${geometry.cut ? `, ${geometry.cut.left} of them there` : ''} · ${fmtNum(g.alphaDeg, 4)}° pressure angle${g.x ? ` · shift ${fmtNum(g.x, 3)}` : ''}`,
  });

  const flat = layoutTrain(solo);
  const views = {
    gears: { label: worm ? 'From the side' : 'Face on', aspect: 1, draw: (room) => ({ node: drawGear(room) }) },
    box: {
      label: 'From above', caption: `From above · ${Math.round((geometry.cone?.length ?? g.width) * 10) / 10} mm ${geometry.cone ? 'along its shaft' : 'wide'}`, aspect: 2,
      draw: (room) => buildTopView(solo, flat, gearboxOf(solo, flat), {
        bare: true, showGrid: state.view.showGrid, ...room, onPick: room.small ? null : () => ctx.openSheet?.('make'),
      }),
    },
  };
  const part = gearPart(geometry, {
    width: g.width, hand: node ? handOf(state.train, node) : 1, bore: g.internal || !(g.bore > 0) ? null : boreSpec, features, name: node?.name || 'Gear',
  });
  const r = g.internal ? rimRadius(geometry) : geometry.ra;
  const deep = cone ? cone.length : g.width;
  const pins = (on) => features.filter((f) => f.kind === 'pin' && f.side === on).map((f) => f.height);
  views.solid = {
    label: '3D', caption: 'In 3D', aspect: 1.4,
    draw: (room) => buildView3d([part], { room, of: 'gear', bounds: { x0: -r, x1: r, y0: -r, y1: r, z0: -Math.max(0, ...pins('top')), z1: deep + Math.max(0, ...pins('bottom')) }, onPick: () => ctx.openSheet?.('make') }),
  };
  const shown = placeViews(ctx, views);

  /* -- numbers --------------------------------------------------------- */

  readout.append(...(geometry.shape ? [
    stat('Narrowest', fmtNum(geometry.shape.least, 5), { accent: true, note: 'mm from its middle', info: 'Where it rolls on the next gear, at the place closest to its middle. There it is the slowest that the next one goes.' }),
    stat('Widest', fmtNum(geometry.shape.most, 5), { note: 'mm from its middle' }),
    stat('Over the tips', fmtNum(geometry.da, 5), { note: 'mm · the room it needs as it turns' }),
    stat('Tooth thickness', fmtNum(geometry.toothThickness, 5), { level: 'advanced', note: 'mm · along the edge' }),
  ] : worm ? wormSizes(geometry).slice(0, 4).map(([label, value, note, unit = 'mm'], i) => stat(label, fmtNum(value, 5), { accent: !i, level: i > 1 ? 'advanced' : 'simple', note: `${unit} · ${note}` })) : cone ? [
    stat('Pitch diameter', fmtNum(geometry.d, 5), { accent: true, note: 'mm · d = m · z, at the wide end', info: 'The circle that rolls on the other gear, at the wide end of the cone.' }),
    stat('Over the tips', fmtNum(2 * cone.tip, 5), { note: 'mm · the widest it is' }),
    stat('To the crossing', fmtNum(cone.back, 5), { note: 'mm · from its back to where the shafts cross', info: 'Measured along its shaft. It has to sit exactly there, or the teeth do not fit.' }),
    stat('Slope of the cone', fmtNum(cone.deltaDeg, 4), { level: 'advanced', note: `degrees · with ${cone.mate} teeth on the other` }),
  ] : [
    stat('Pitch diameter', fmtNum(geometry.d, 5), {
      accent: true, note: geometry.betaDeg ? 'mm · d = m · z / cos β' : 'mm · d = m · z',
      info: 'The circle that actually rolls. Two gears mesh when their pitch circles touch, so this is the number that decides where the shafts go.',
    }),
    stat('Tip diameter', fmtNum(geometry.da, 5), { note: 'mm · the blank you start from' }),
    stat('Root diameter', fmtNum(geometry.df, 5), { level: 'advanced', note: 'mm · the bottom of the tooth space' }),
    stat('Base diameter', fmtNum(geometry.db, 5), {
      level: 'advanced',
      note: 'mm · d · cos α',
      info: 'The circle the involute unwinds from. There is no tooth flank inside it at all — below the base circle the profile just runs straight.',
    }),
    stat('Tooth thickness', fmtNum(geometry.toothThickness, 5), {
      level: 'advanced',
      note: 'mm · arc, on the pitch circle',
      info: 'Half the circular pitch when there is no profile shift, so a tooth and a space are the same width — which is why any two gears of the same module mesh.',
    })]),
    stat('Can carry', fmtNum(capacity.torque, 3), {
      level: 'advanced',
      note: load ? `N·m · the train asks for ${fmtNum(load.load, 3)}` : 'N·m, before the teeth bend too far',
      info: 'From tooth bending alone, with a margin in the material figure. Good for comparing gears, not for signing one off.',
    }),
  );

  /* -- warnings -------------------------------------------------------- */

  const problems = [];
  if (geometry.undercut && geometry.onWorm) {
    problems.push({ level: 'warn', text: `With this worm a wheel of fewer than ${Math.ceil(geometry.zMin)} teeth is cut away at the bottom of its teeth, which makes them weaker. Give it more.` });
  } else if (geometry.undercut && !worm) {
    problems.push({
      level: 'warn',
      text: `At ${g.z} teeth and ${fmtNum(g.alphaDeg, 3)}° the cutter undercuts the flank: it carves into the root of the tooth on its way past, thinning exactly the part that carries the bending. Below ${Math.ceil(geometry.zMin)} teeth you need a profile shift of at least ${fmtNum(geometry.xMin / geometry.haCoef, 3)}.`,
    });
  }
  if (geometry.pointed) {
    problems.push({
      level: 'warn',
      text: `The flanks meet before they reach the tip circle, so the teeth come to a knife edge at ${fmtMm(pointedRadius(geometry) * 2, 4)} diameter. Reduce the profile shift or take some addendum off.`,
    });
  }
  if (g.internal && g.z < 20) {
    problems.push({
      level: 'warn',
      text: `A ${g.z}-tooth ring leaves almost nothing to run inside it: the pinion would need fewer than ${Math.max(1, g.z - 10)} teeth to clear the ring tooth on the way in. Ring gears are normally 40 teeth and up.`,
    });
  }
  if (!worm && geometry.tipThickness > 0 && geometry.tipThickness < 0.25 * g.m) {
    problems.push({
      level: 'warn',
      text: `Only ${fmtMm(geometry.tipThickness, 3)} of tooth left at the tip. Under about a quarter of a module the tip will not survive hardening or a knock.`,
    });
  }
  if (geometry.shape) {
    problems.push(...shapeProblems(state.train, node).filter((p) => p.level === 'warn'));
  }
  // Only worth saying to someone who knows what a preferred size is. At Simple
  // the series selector is hidden and the default already sits on ISO 54
  // series I, so there is nothing for a newcomer to act on.
  if (atLeast('advanced') && !isStandardModule(g.m)) {
    const snap = nearestModule(g.m, 'I');
    problems.push({
      level: 'info',
      text: `Module ${fmtNum(g.m, 4)} is not an ISO 54 preferred size, so no standard cutter exists for it. The nearest stocked module is ${snap.value} mm, ${fmtPct(-snap.deviationPct, 3)} away.`,
    });
  }
  // A keyway cut through into the tooth roots is the failure people do not
  // see coming, so it is reported beside the geometry warnings, not hidden in
  // the bore panel.
  if (g.bore > 0) problems.push(...boreProblems(boreSpec, geometry));
  if (side) problems.push(...(node ? box.problems.filter((p) => p.side && p.nodeId === node.id) : sideProblems(features, side.room)));

  banners.append(...bannerList(problems, { emptyText: geometry.shape ? 'A sound gear, and it fits the ones it meshes with.' : 'A sound, standard, cuttable gear.' }));

  /* -- sidebar --------------------------------------------------------- */

  const snapped = nearestModule(g.m, g.series);
  const dp = nearestDP(dpFromModule(g.m));

  sidebar.append(
    section('Which gear', [
      selectField('Working on', [
        { value: '', label: 'A gear of its own' },
        ...state.train.nodes.filter((n) => n.kind === 'gear' && !isWheel(n) && n.link !== 'tension').map((n) => ({
          value: n.id, label: `${n.name || n.id} (${n.z} ${isWorm(state.train, n) ? 'thread' : 'teeth'}${isWorm(state.train, n) && n.z > 1 ? 's' : ''}), from the gear train`,
        })),
      ], node?.id || '', (id) => update((draft) => {
        draft.gearOf = id || null;
        if (id) draft.selectedId = id;
      }), {
        key: 'gear-of',
        hint: node
          ? 'Every change here goes straight into the train. Gears that mesh with it take the same module and tooth cut; gears on its shaft get the same hole.'
          : 'Pick a gear from the train to give it its own shaft hole, key or spline.',
      }),
      node ? buttonRow([button('Back to the gear train', () => update((draft) => {
        draft.selectedId = node.id;
        draft.tool = 'train';
      }), { small: true, primary: true, key: 'back-to-train' })]) : null,
    ], { key: 'which', group: 'gear' }),

    section(node ? node.name || node.id : 'The gear', [
      ...(node ? sameFields(state.train, node.id, update) : []),
      numberField('Module', g.m, (m) => patch({ m }), {
        min: 0.1, max: 50, step: 0.25, unit: 'mm',
        info: 'Tooth size, in millimetres of pitch diameter per tooth. Everything scales with it and no ratio changes.',
        hint: atLeast('advanced')
          ? `${dpFromModule(g.m).toFixed(3)} diametral pitch — nearest stocked cutter is ${dp.value} DP.`
          : 'Bigger module, bigger teeth. Two gears only mesh if this matches.',
      }),

      /*
       * Which standard the sizes come from is an Advanced question. At Simple
       * the app just uses ISO 54 series I — the sizes cutters actually exist in
       * — without ever naming it, because a newcomer has no way to choose
       * between series and no reason to care.
       */
      atLeast('advanced') ? selectField('Preferred sizes', Object.values(SERIES).map((series) => ({ value: series.id, label: series.label })),
        g.series, (series) => patch({ series }), {
          info: 'The gear equivalent of the E-series: cutters only exist in certain sizes, so a module between them cannot be bought.',
        }) : null,
      atLeast('advanced')
        ? (snapped.value !== g.m && Number.isFinite(snapped.value) ? buttonRow([
          button(`Snap to ${snapped.value} mm (${fmtPct(-snapped.deviationPct, 3)})`, () => patch({ m: snapped.value }), { small: true }),
        ]) : el('p', { class: 'field__hint', text: `${fmtNum(g.m, 4)} mm is a preferred module${snapped.series ? ` (series ${snapped.series})` : ''}.` }))
        : null,

      /*
       * Diameter and module are two views of one number, d = m·z, and people
       * arrive with either. Typing a diameter sets the module to suit the
       * tooth count; typing a module changes the diameter. Same object, two
       * ways in — the house pattern for bidirectional inputs.
       */
      atLeast('advanced') && !geometry.shape && !given && numberField('Pitch diameter', geometry.d, (d) => patch({ m: (g.m * d) / geometry.d }), {
        min: 1, max: 4000, step: 1, unit: 'mm', key: 'pitch-diameter',
        info: 'The circle that actually rolls. Setting it here works out the module for the tooth count you have — which is how you hit a centre distance you have been given.',
        hint: `Ø${fmtNum(geometry.da, 5)} mm over the tips, Ø${fmtNum(geometry.df, 5)} mm at the roots.`,
      }),

      ...(worm ? wormFields(state.train, node, patch) : []),
      worm ? null : numberField('Teeth', g.z, (z) => patch({ z }), {
        ...(geometry.shape ? { min: shapeStep(state.train, node.id).step, step: shapeStep(state.train, node.id).step } : { min: 6, step: 1 }), max: 400, integer: true,
        hint: geometry.shape ? teethHint(state.train, node) : `Undercut begins below ${fmtNum(geometry.zMin, 4)} teeth at ${fmtNum(g.alphaDeg, 3)}°.`,
      }),
      atLeast('expert') ? chipField('Pressure angle', [
        { value: 14.5, label: '14.5°' }, { value: 20, label: '20°' }, { value: 25, label: '25°' },
      ], g.alphaDeg, (value) => patch({ alphaDeg: Number(value) }), {
        info: 'The angle the flanks push at. 20° is the modern standard; 14.5° is old imperial stock; 25° is stronger but noisier and pushes the shafts apart harder.',
      }) : null,
      atLeast('expert') && !geometry.shape && !given ? numberField('Profile shift', g.x, (x) => patch({ x }), {
        min: -1, max: 1.5, step: 0.05,
        hint: `The shift that just cures undercut here is ${fmtNum(geometry.xMin / geometry.haCoef, 3)}.`,
        info: 'Cutting the tooth from further out on the rack. It fattens the root of a small pinion at the cost of a thinner tip, and it moves the centre distance.',
      }) : null,
      // In a train, being a ring is about what it meshes with, so it is set there.
      node || !atLeast('advanced') ? null : chipField('Made to', [{ value: 'flat', label: 'Lie beside the next one' }, { value: 'corner', label: 'Turn a corner' }], g.mate ? 'corner' : 'flat', (value) => patch(value === 'corner' ? { mate: g.z, internal: false, features: [], gone: [], helix: 'spur', x: 0 } : { mate: 0 }), {
        key: 'gear-corner', info: 'A gear that turns a corner is a cone, and its shaft stands square to that of the next one. It is called a bevel gear.',
      }),
      g.mate && !node ? numberField('Teeth on the other one', g.mate, (mate) => patch({ mate }), { min: 6, max: 400, step: 1, integer: true, key: 'gear-mate', hint: 'The slope of the cone comes from both numbers of teeth.' }) : null,
      node || !atLeast('advanced') || g.mate ? null : toggleField('Internal (ring gear)', g.internal, (internal) => patch({ internal }), {
        info: 'Teeth pointing inward. A pinion running inside a ring turns the same way as the ring, meshes more quietly, and carries more load — which is why every planetary set has one.',
      }),
    ], { key: 'gear', group: 'gear' }),

    section(atLeast('advanced') ? 'Width, material and tooth cut' : 'Width', [
      worm ? null : numberField(cone ? 'Length of the teeth' : 'Gear width', cone?.face ?? g.width, (width) => patch({ width }), {
        min: 0.5, max: 1000, step: 1, unit: 'mm', key: 'gear-width',
        hint: cone ? `Along the slope. At most ${fmtNum(cone.R / 3, 4)} mm is wise here: further in the teeth get too thin to help.` : geometry.onWorm ? wheelHint(geometry) : 'Twice as wide carries twice the load. About ten times the module is usual.',
      }),
      atLeast('advanced') && selectField('Made of', Object.values(MATERIALS).map((m) => ({ value: m.id, label: m.label })), g.material,
        (material) => patch({ material }), { key: 'gear-material', hint: materialOf(g.material).note }),
      atLeast('advanced') && !geometry.shape && !given && chipField('Teeth run', Object.values(TOOTH_CUTS).map((cut) => ({
        value: cut.id, label: cut.label, title: cut.hint,
      })), g.helix, (helix) => patch({ helix })),
      atLeast('advanced') && !geometry.shape && !given && el('p', { class: 'field__hint', text: TOOTH_CUTS[g.helix].hint }),
      geometry.betaDeg && !given && atLeast('advanced') ? sliderField('Slant', g.betaDeg, (betaDeg) => patch({ betaDeg }), {
        min: 5, max: 45, step: 1, format: (v) => `${v}°${node ? ` ${handOf(state.train, node) > 0 ? 'right' : 'left'}-hand` : ''}`,
        info: 'The helix angle. More slant runs quieter and pushes harder along the shaft.',
      }) : null,
      ...(atLeast('advanced') && !geometry.shape && !given ? grooveFields(geometry, g.width, patch) : []),
      atLeast('advanced') ? playField(g.backlash, (backlash) => patch({ backlash })) : null,
    ], { key: 'make', group: 'gear' }),

    g.internal ? null : loose ? section('Bore and fixing', [
      el('p', { class: 'muted', text: `It turns freely on its shaft, so it has a plain round hole of ${fmtNum(g.bore, 3)} mm for a brass bush.` }),
      buttonRow([button('Fix it to its shaft', () => update((draft) => { draft.train = updateNode(draft.train, node.id, { loose: undefined }); }), { small: true, key: 'bore-fix' })]),
    ], { key: 'bore', group: 'gear' }) : boreSection(g, bore, geometry, patch, !!node, node && shaftOf(box.shafts, node.id)?.motor),
    geometry.shape || given ? null : atLeast('advanced') || geometry.cut ? section('Missing teeth', !node || canMiss(state.train, node) ? [
      ...teethFields(geometry, (gone) => patch({ gone })),
      node && geometry.betaDeg ? el('p', { class: 'field__hint', text: 'In a train only straight teeth can be left out: a slanted one never lets go all at once.' }) : null,
      buttonRow(teethButtons(g.z, !!geometry.cut, (gone) => patch({ gone }))),
    ] : [el('p', { class: 'muted', text: 'This one needs all of its teeth: a rack hangs on them.' })], {
      key: 'missing', group: 'gear',
      info: 'With teeth missing a gear lets go of the other one for a part of every turn, which then stands still.',
    }) : null,
    side ? holesSection(side, {
      group: 'gear', name: node?.name || 'this gear', geometry, width: g.width, bore: g.bore > 0 ? boreSpec : null, material: g.material,
      materialFor: (other) => materialIdOf(state.train, other.node), onChange: putSides,
      goTo: (id) => update((draft) => { draft.gearOf = id; draft.selectedId = id; }),
    }) : null,

    section('Every dimension', [dimensionTable(geometry, g.m)], { key: 'dimensions', group: 'gear' }),

    section('View', [
      ...viewChips(state, update, views),
      toggleField('Grid', state.view.showGrid, (value) => update((draft) => { draft.view.showGrid = value; })),
    ], { key: 'view', group: 'gear' }),

    section('Export', [
      buttonRow([
        cone || worm ? button('To turn (DXF)', () => downloadBlankDxf(geometry, { bore: g.bore / 2, width: g.width, hand: node ? handOf(state.train, node) : 1 }), { small: true, title: 'The gear from the side before its teeth are cut, for a lathe' }) : button('To cut (DXF)', () => downloadGearDxf(geometry, {
          name: 'gear', bore: g.bore / 2, boreProfile: borePoints, features,
        }), { small: true, primary: true, title: 'Full size, for a laser, a router or a drawing program' }),
        button('To print (STL)', () => downloadStl(part, `gear-m${g.m}-z${g.z}`), { small: true, title: 'A 3D file for printing, in millimetres' }),
        button('Report (PDF)', () => openReport(node ? state.train : solo, node ? { id: node.id, scopes: ['gear', 'pair', 'all'], name: node.name || node.id, after: () => update(() => {}) } : { scopes: ['gear'], name: 'Gear', after: () => update(() => {}) }), { small: true, key: 'report', title: 'This gear on paper, with every size and the sums behind them' }),
        button('Picture (PNG)', () => downloadPng(drawGear(FILE), `gear-m${g.m}-z${g.z}`), { small: true }),
        atLeast('advanced') ? button('SVG', () => downloadSvg(drawGear(FILE), `gear-m${g.m}-z${g.z}`), { small: true }) : null,
      ].filter(Boolean)),
      el('p', {
        class: 'field__hint',
        text: worm ? 'A worm cannot be cut out of a flat plate. The DXF is the bar to turn on a lathe, with the thread on a layer of its own. To print one, stand it on its end, or cut it in half along its length and glue the halves.' : cone ? 'A cone cannot be cut out of a flat plate. Print it with the STL, wide end down. The DXF is the shape to turn on a lathe, for a workshop that cuts bevel gears.' : 'The DXF is 1:1 in millimetres with real involute flanks and a proper root fillet — profile, bore, pitch circle and centre marks each on their own layer.',
      }),
    ], { key: 'export', group: 'gear' }),
  );

  /* -- teaching -------------------------------------------------------- */

  explainHost.append(...explainStack(geometry.shape ? shapePanels(state.train, layoutTrain(state.train), solved, node.id) : worm || geometry.onWorm ? wormPanels(state.train, solved, box, node.id) : cone ? [conePanel(geometry, node?.name || 'This gear')] : gearPanels(geometry, { name: node?.name || 'This gear', load: load?.load ?? capacity.torque })));

  const fixed = g.boreType !== 'plain' && !g.internal;
  const fix = (boreType) => patch({ boreType, boreSlotWidth: 0, boreSlotDepth: 0, boreCount: 0, boreMajor: 0 });
  return {
    touch: {
      headline: `Ø${fmtNum(geometry.da, 4)} mm · ${g.z} ${worm ? `thread${g.z > 1 ? 's' : ''}` : 'teeth'}`,
      anchor: shown.big.node.querySelector('.gear, .top-shaft'),
      camera: shown.big.camera,
      actions: [
        node ? { label: '‹ Gear train', run: () => update((draft) => { draft.selectedId = node.id; draft.tool = 'train'; }) } : null,
        { label: 'Teeth', sheet: 'gear' },
        g.internal ? null : { label: 'Shaft hole', sheet: 'bore' },
        side && features.length && atLeast('advanced') ? { label: 'Holes and pins', sheet: 'holes' } : null,
      ].filter(Boolean),
      addTitle: g.internal || fixed ? 'Put on this gear' : 'Fix it to its shaft with',
      adds: [
        ...(g.internal || fixed || loose ? [] : Object.values(BORE_TYPES).filter((t) => t.id !== 'plain' && (!node || !shaftOf(box.shafts, node.id)?.motor || (t.id === 'flat' && shaftOf(box.shafts, node.id).motor.flat))).map((t) => ({
          label: t.label, note: t.hint, run: () => fix(t.id),
        }))),
        ...(side && atLeast('advanced') ? sideChoices(side).map((c) => ({ label: c.label, note: c.note, run: () => putOn(side, c, node?.name || 'this gear', putSides) })) : []),
      ],
      remove: fixed ? { label: `Remove the ${BORE_TYPES[g.boreType].label.toLowerCase()}`, run: () => fix('plain') } : null,
    },
  };
}

/** Every explanation of one gear's teeth. The report prints them too. */
export function gearPanels(geometry, { name, load }) {
  const measured = measuredToothThickness(gearOutline(geometry), geometry.r, geometry.z);

  // The working is done on the tooth as seen from the end of the shaft, which
  // for straight teeth is simply the tooth.
  const m = geometry.m;
  const alphaDeg = geometry.alphaDeg;
  return [
    {
      level: 'simple',
      title: 'What the module actually is',
      plain: [
        'A gear is a circle that rolls without slipping. The circle is the pitch circle, and the teeth exist only to stop it slipping — they are not the mechanism, they are the grip.',
        'The module is how much pitch diameter each tooth is given. Fix the module and the tooth size is fixed, so any two gears of that module will mesh; change it and the whole gear scales without a single ratio changing.',
      ],
      formula: 'd  = m · z            pitch diameter\np  = π · m            circular pitch — arc from one tooth to the next\nd_a = d + 2m          tip, one module above the pitch circle\nd_f = d − 2.5m        root, 1.25 modules below (the extra 0.25 is clearance)\nd_b = d · cos α       base circle',
      worked: [
        `m = ${fmtNum(m, 4)} mm, z = ${geometry.z}, α = ${fmtNum(alphaDeg, 4)}°${geometry.betaDeg ? `   (the cutter's ${fmtNum(geometry.mn, 4)} mm and ${fmtNum(geometry.alphaN, 4)}°, seen from the end)` : ''}`,
        '',
        `d   = ${fmtNum(m, 4)} × ${geometry.z} = ${fmtMm(geometry.d, 6)}`,
        `p   = π × ${fmtNum(m, 4)} = ${fmtMm(geometry.circularPitch, 6)}`,
        `d_a = ${fmtMm(geometry.da, 6)}`,
        `d_f = ${fmtMm(geometry.df, 6)}`,
        `d_b = ${fmtMm(geometry.d, 6)} × cos ${fmtDeg(alphaDeg, 4)} = ${fmtMm(geometry.db, 6)}`,
        '',
        `Whole depth ${fmtMm(geometry.wholeDepth, 5)}, tip clearance ${fmtMm(geometry.clearance, 4)}.`,
      ].join('\n'),
    },
    {
      level: 'expert',
      title: 'Why the flank is an involute and not a circle',
      plain: [
        'Tie a string round a circle, pull it taut and unwind it. The path the end traces is an involute, and it is the shape of every modern gear tooth.',
        'It is used because of one property: two involutes touching always push along the same fixed straight line, whatever position the gears are in. The ratio therefore stays exactly constant through the tooth — and it survives a centre distance that is a little bit wrong, which no other profile manages.',
      ],
      formula: 'inv(α) = tan α − α\n\nHalf the tooth, measured from its centreline, at radius ρ:\n\n  φ(ρ) = s/(2r) + inv(α) − inv(α_ρ),   cos α_ρ = r_b/ρ\n\nThe tooth is a wedge: φ shrinks as ρ grows.',
      worked: [
        `inv(${fmtDeg(alphaDeg, 4)}) = tan ${fmtNum(alphaDeg, 4)}° − ${fmtNum(alphaDeg * DEG, 6)} rad = ${fmtNum(involute(alphaDeg * DEG), 6)}`,
        '',
        `On the pitch circle  (ρ = ${fmtMm(geometry.r, 5)}):  tooth ${fmtMm(geometry.toothThickness, 5)} wide`,
        `On the tip circle    (ρ = ${fmtMm(geometry.ra, 5)}):  tooth ${fmtMm(geometry.tipThickness, 5)} wide`,
        `On the base circle   (ρ = ${fmtMm(geometry.rb, 5)}):  the flank runs out — nothing below it`,
        '',
        `The drawing is measured, not assumed: the outline in the file comes out ${fmtMm(measured, 6)} thick on the pitch circle against ${fmtMm(geometry.toothThickness, 6)} from the formula, a difference of ${fmtPct(((measured - geometry.toothThickness) / geometry.toothThickness) * 100, 2)}.`,
      ].join('\n'),
    },
    {
      level: 'expert',
      title: 'Undercut, and what profile shift is for',
      plain: [
        'Gears are cut by a rack that rolls past the blank. On a gear with few teeth the corner of that rack swings inside the base circle and scoops metal out of the root of the flank — undercut. The tooth ends up thin exactly where the bending stress is highest.',
        'The cure is to cut from further out on the rack: a positive profile shift. The tooth gets a fatter root and a thinner tip, and the gears end up sitting slightly further apart than the nominal centre distance.',
      ],
      formula: 'z_min = 2·h_a / sin²α          fewest teeth before undercut\nx_min = h_a − z·sin²α / 2      the shift that just cures it\n\ns = m·(π/2 + 2·x·tan α)        tooth thickness, with shift',
      worked: [
        `z_min = ${fmtNum(2 * geometry.haCoef, 4)} / sin²(${fmtDeg(alphaDeg, 4)}) = ${fmtNum(geometry.zMin, 6)} teeth`,
        `this gear has ${geometry.z} → ${geometry.undercut ? 'undercut' : 'no undercut'}`,
        '',
        `x_min = ${fmtNum(geometry.haCoef, 4)} − ${geometry.z} × sin²(${fmtDeg(alphaDeg, 4)}) / 2 = ${fmtNum(geometry.xMin, 5)}`,
        `x set to ${fmtNum(geometry.x, 4)} → ${geometry.x >= geometry.xMin ? 'clear' : `${fmtNum(geometry.xMin - geometry.x, 4)} short`}`,
        '',
        `s = ${fmtNum(m, 4)} × (π/2 + 2 × ${fmtNum(geometry.x, 4)} × tan ${fmtDeg(alphaDeg, 4)}) = ${fmtMm(geometry.toothThickness, 6)}`,
        `space = ${fmtMm(geometry.spaceWidth, 6)}  (the two always add up to ${fmtMm(geometry.circularPitch, 6)})`,
      ].join('\n'),
    },
    geometry.betaDeg ? helicalPanel(geometry, name, meshForces(geometry, load)) : null,
  ].filter(Boolean);
}

/**
 * How the gear is fixed to its shaft.
 *
 * A gear that cannot transmit torque to the shaft is an ornament, so this is
 * not a detail. Defaults come from DIN 6885 for keys and DIN 5463 for splines,
 * chosen from the bore size — right without being asked, and overridable when
 * the shaft in your hand disagrees with the standard.
 */
function boreSection(g, bore, geometry, patch, onShaft, motor) {
  const key = keyForBore(g.bore);
  const spline = splineForBore(g.bore);
  const hex = g.boreType === 'hex';
  const fields = [
    motor?.servo ? el('p', { class: 'field__hint', text: `${bore.pocket ? `The servo turns it with its arm. That sits in a hollow in the ${bore.pocket.side} side, ${fmtNum(bore.pocket.depth, 3)} mm deep and ${fmtNum(bore.pocket.long, 4)} mm long.` : 'The servo turns it.'} The hole in the middle, Ø${fmtNum(g.bore, 4)} mm, is for the screw of the arm. Change the servo under Motor, in the gear train.` })
      : motor ? el('p', { class: 'field__hint', text: `It sits on the shaft of the motor, Ø${fmtNum(motor.d, 4)} mm, so the hole follows that. Change the motor under Motor, in the gear train.` }) : numberField(!hex ? 'Bore diameter' : g.boreCut ? 'Shaft diameter' : 'Hex bar, across the flats', g.bore, (value) => patch({ bore: value }), {
      min: onShaft ? 1 : 0, max: 400, step: 1, unit: 'mm', key: 'bore-diameter',
      hint: onShaft ? `This is the shaft’s size, so every gear on the same shaft gets it.${g.boreCut ? ` The biggest hexagon that fits on it is ${fmtNum(bore.bar, 3)} mm across the flats.` : ''}` : 'Zero leaves the gear solid.',
    }),
    !motor?.servo && chipField('Fixing', Object.values(BORE_TYPES).filter((type) => !motor || type.id === 'plain' || (type.id === 'flat' && motor.flat)).map((type) => ({
      value: type.id, label: type.label, title: type.hint,
    })), g.boreType, (value) => patch({
      // Clearing the overrides puts the standard back for the new type.
      boreType: value, boreSlotWidth: 0, boreSlotDepth: 0, boreCount: 0, boreMajor: 0,
    })),
    !motor?.servo && el('p', { class: 'field__hint', text: BORE_TYPES[g.boreType]?.hint || '' }),
  ].filter(Boolean);

  // The slot is the standard one for this hole until somebody says otherwise.
  const own = atLeast('advanced');
  if (own && (g.boreType === 'keyway' || g.boreType === 'keyway2')) {
    fields.push(
      numberField('Key width', bore.slotWidth, (value) => patch({ boreSlotWidth: value }), {
        min: 0.5, max: 60, step: 0.5, unit: 'mm', key: 'key-width',
        info: 'The b dimension of a parallel key. DIN 6885 fixes it by shaft size — the standard key for this bore is the default.',
      }),
      numberField('Slot depth', bore.slotDepth, (value) => patch({ boreSlotDepth: value }), {
        min: 0.2, max: 30, step: 0.1, unit: 'mm', key: 'key-depth',
        info: 'The t2 dimension: how far the slot goes into the hub, measured out from the bore. The rest of the key sits in the shaft.',
      }),
      key ? el('p', {
        class: 'field__hint',
        text: `DIN 6885 for a ${fmtNum(g.bore, 4)} mm shaft: ${key.b} × ${key.h} mm key, ${key.t2} mm into the hub.`,
      }) : null,
    );
  }

  if (own && g.boreType === 'spline') {
    fields.push(
      numberField('Splines', bore.count, (value) => patch({ boreCount: value }), {
        min: 3, max: 24, step: 1, integer: true, key: 'spline-count',
      }),
      numberField('Major diameter', bore.majorDiameter, (value) => patch({ boreMajor: value }), {
        min: 1, max: 400, step: 0.5, unit: 'mm', key: 'spline-major',
        info: 'The D dimension: the top of the spline slots. The bore diameter is the minor one, d.',
      }),
      numberField('Spline width', bore.slotWidth, (value) => patch({ boreSlotWidth: value }), {
        min: 0.5, max: 40, step: 0.5, unit: 'mm', key: 'spline-width',
      }),
      spline ? el('p', {
        class: 'field__hint',
        text: `Nearest DIN 5463 medium series: ${spline.count} × ${spline.d} × ${spline.D}, ${spline.B} mm wide.`,
      }) : null,
    );
  }

  const flat = g.boreType === 'flat';
  if (own && flat && !motor) {
    fields.push(numberField('Flat side, to the other side', bore.flat, (value) => patch({ boreSlotDepth: Math.max(0.05, g.bore - value) }), {
      min: g.bore * 0.55, max: g.bore - 0.05, step: 0.1, unit: 'mm', key: 'flat-over',
      hint: 'Of the shaft, measured with a caliper from the flat to the round side opposite.',
    }));
  }

  if (own && (hex || flat)) {
    fields.push(numberField('Play in the hole', g.borePlay, (value) => patch({ borePlay: value }), {
      min: 0, max: 5, step: 0.05, unit: 'mm', key: 'hex-play',
      hint: hex ? `The hole becomes ${fmtNum(bore.flats, 4)} mm across the flats.` : `The hole becomes Ø${fmtNum(2 * bore.radius, 4)} mm, and ${fmtNum(bore.flat + bore.play, 4)} mm at the flat.`,
      info: 'How much wider the hole is than the shaft. A 3D printer lays its lines a little fat, so a hole made to size does not go on. Print a small test piece first. For a machined gear, set it to almost nothing.',
    }));
  }

  if (own && g.bore > 0 && g.boreType !== 'plain') {
    const wall = (geometry.core ?? geometry.rf) - (bore.radius + bore.slotDepth);
    fields.push(el('dl', { class: 'dims' }, [
      el('dt', { text: hex ? 'Corners to the tooth roots' : 'Metal to the tooth roots' }),
      el('dd', { class: 'value', text: `${fmtNum(wall, 4)} mm` }),
    ]));
  }

  return section('Bore and fixing', fields, {
    key: 'bore', group: 'gear',
    info: 'Keys, splines and hexagons are cut into the gear, so they are part of the geometry and go out in the DXF on their own layer.',
  });
}

function dimensionTable(geometry, m) {
  return table(
    [{ key: 'name', label: 'Dimension' }, { key: 'from', label: 'From' }, { key: 'value', label: 'mm', num: true }],
    dimensionRows(geometry, m).map((row) => ({ ...row, value: fmtNum(row.value, 5) })),
  );
}
