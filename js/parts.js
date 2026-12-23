/**
 * Everything you have to make or buy, once each, with how many. Pure.
 */

import { nodeById, widthOf, handOf, materialIdOf, chainEnds } from './train.js';
import { boreSpecOf } from './gearbox.js';
import { partById } from './stages.js';
import { resolveBore } from './bore.js';
import { labelOf, stockOf } from './holes.js';
import { materialOf } from './strength.js';
import { partLabel, HOLD_LABEL } from './shaft.js';
import { CHAINS } from './sprocket.js';
import { BELTS, beltWidthOf } from './pulley.js';
import { grooveOf } from './gearmath.js';
import { teethText } from './halves.js';
import { TOOTH_CUTS } from './train.js';
import { screwText, wordFor } from './motor.js';
import { sealOf } from './split.js';

const mm = (value) => String(Number(Number(value).toFixed(1)));
const HOLE = { plain: '', keyway: ', one key', keyway2: ', two keys', spline: ', splined', hex: ' across the flats, hexagonal', flat: ', with a flat side' };

/** What a shaft is made from, in the words you would order it with. */
export const barOf = (shaft) => (shaft.hex === 'bar' ? `hex bar, ${mm(shaft.flats)} mm across the flats` : `${Math.ceil(shaft.design.thickest)} mm bar`);

export function partsList(model, box, { chains = [], oil = null } = {}) {
  const rows = new Map();
  const add = (kind, name, size, material, make, count = 1) => {
    const key = [kind, size, material].join('|');
    const row = rows.get(key);
    if (!row) rows.set(key, { kind, names: [name], size, material, make, count });
    else { row.count += count; if (!row.names.includes(name)) row.names.push(name); }
  };

  for (const gear of box.gears) {
    const { node, geometry } = gear;
    const shaft = box.shafts.find((s) => s.gearIds.includes(node.id));
    const material = materialOf(materialIdOf(model, node)).label;
    if (gear.within) continue;
    const long = gear.tube ? gear.tube.z1 - gear.tube.z0 : gear.width;
    if (gear.member === 'carrier') {
      const { pin, planets, arm } = gear.build;
      const name = nodeById(model, gear.set).name || gear.set;
      const middle = shaft ? boreSpecOf(node, shaft) : { type: 'plain', diameter: gear.hole };
      add('carrier', node.name, `plate Ø${mm(geometry.d)} × ${mm(long)} mm, hole ${mm(middle.type === 'hex' ? resolveBore(middle).flats : middle.diameter)} mm${HOLE[middle.type] ?? ''}, ${planets} holes Ø${mm(pin.d)} at ${mm(arm)} mm from the middle`, material, true);
      add('gear', `${name} planet`, `module ${Number(geometry.m.toFixed(3))}, ${partById(model, `${gear.set}.planet`).z} teeth, ${mm(gear.build.width)} mm wide, hole ${mm(pin.hole)} mm`, material, true, planets);
      add('dowel', `${name} planet pins`, `Ø${mm(pin.d)} × ${mm(pin.length)} mm rod`, 'Steel', true, planets);
      continue;
    }
    const bore = geometry.internal ? null : boreSpecOf(node, shaft);
    const extra = gear.features.map((f) => `, ${labelOf(f)}`).join('');
    const drilled = gear.features.length ? `, ${gear.features.reduce((n, f) => n + f.count, 0)} holes Ø${mm(gear.features[0].d)} through the rim` : '';
    const hole = bore ? `, hole ${mm(bore.type === 'hex' ? resolveBore(bore).flats : bore.diameter)} mm${HOLE[bore.type] ?? ''}${bore.pocket ? ` and a hollow ${mm(bore.pocket.depth)} mm deep for the arm of the servo` : ''}${extra}` : `, teeth inside${drilled}`;
    if (node.chain) {
      add('gear', node.name, `${node.z} teeth for ${CHAINS[node.chain].label} chain${hole}`, 'Steel', false);
      continue;
    }
    const wide = `${geometry.rows ? `${geometry.rows.length} rows side by side, ` : ''}${mm(long)} mm ${gear.tube && long > gear.width ? 'long' : 'wide'}`;
    const edges = { slope: ', 45° flanges', square: ', straight flanges' }[geometry.flange?.shape] ?? '';
    if (geometry.pulley && !geometry.smooth) {
      add('gear', node.name, `pulley, ${node.z} teeth for ${BELTS[node.belt].label} belt, ${wide}${edges}${hole}`, material, true);
      continue;
    }
    if (geometry.smooth) {
      add('gear', node.name, `smooth roller, Ø${mm(geometry.d)} mm, ${wide}${edges}${hole}`, material, true);
      continue;
    }
    const slant = geometry.betaDeg ? `, ${TOOTH_CUTS[geometry.helix].label.toLowerCase()} ${mm(geometry.betaDeg)}°${geometry.helix === 'helical' ? (handOf(model, node) > 0 ? ' right-hand' : ' left-hand') : ''}` : '';
    const gap = grooveOf(geometry, gear.width);
    const groove = gap ? `, ${mm(gap.width)} mm ${gap.shape === 'vee' ? 'V' : 'square'} groove round the middle` : '';
    // Two halves with holes in them are not the same part if the teeth stand differently to those holes.
    const skew = geometry.cut && Math.round((geometry.cut.from * 180) / Math.PI);
    const missing = geometry.cut ? `, only ${geometry.cut.left} of them there${node.gone ? ` (${teethText(geometry.cut.teeth)}, counted anticlockwise)` : ''}${skew && (gear.features.length || (bore && bore.type !== 'plain')) ? ` and turned ${Math.abs(skew)}°` : ''}` : '';
    const shift = geometry.xn ? `, shift ${Number(geometry.xn.toFixed(3))}` : '';
    const angle = geometry.alphaN !== 20 ? `, ${mm(geometry.alphaN)}° pressure angle` : '';
    const { cone } = geometry;
    if (cone) {
      add('gear', node.name, `bevel gear, module ${Number(cone.m.toFixed(3))}, ${node.z} teeth to go with ${cone.mate}, teeth ${mm(cone.face)} mm long, ${mm(cone.length)} mm along its shaft${angle}${hole}`, material, true);
      continue;
    }
    const { worm, onWorm } = geometry;
    if (worm || onWorm) {
      const hand = handOf(model, node) > 0 ? 'right-hand' : 'left-hand';
      add('gear', node.name, worm ? `worm, module ${Number(worm.m.toFixed(3))}, ${node.z} thread${node.z > 1 ? 's' : ''}, ${hand}, Ø${mm(geometry.da)} mm over the thread, ${mm(gear.width)} mm long${angle}${hole}`
        : `worm wheel, module ${Number(onWorm.m.toFixed(3))}, ${node.z} teeth, slanted ${mm(onWorm.gammaDeg)}° ${hand}, for a worm of Ø${mm(onWorm.d)} mm, ${wide}${angle}${hole}`, material, true);
      continue;
    }
    add('gear', node.name, `module ${Number(geometry.mn.toFixed(3))}, ${node.z} teeth${missing}, ${wide}${slant}${groove}${shift}${angle}${hole}`, material, true);
  }

  for (const { name, parent, place, width } of box.racks) {
    const node = nodeById(model, parent);
    const { geometry } = place;
    const slant = geometry.betaDeg ? `, ${TOOTH_CUTS[geometry.helix].label.toLowerCase()} ${mm(geometry.betaDeg)}°` : '';
    add('rack', name, `module ${Number(geometry.mn.toFixed(3))}, ${place.teeth} teeth, ${mm(place.length)} × ${mm(place.height)} × ${mm(width)} mm${slant}${geometry.alphaN !== 20 ? `, ${mm(geometry.alphaN)}° pressure angle` : ''}${place.block ? ', solid ends' : ''}${place.holes ? `, ${place.holes.spots.length} × Ø${place.holes.hole} mm ${place.holes.spots.length > 1 ? 'holes' : 'hole'}` : ''}`, materialOf(materialIdOf(model, node)).label, true);
  }

  for (const shaft of box.shafts) {
    const { design } = shaft;
    if (shaft.motor) {
      const { motor } = shaft;
      add('motor', motor.name, `${motor.servo ? `case ${mm(motor.servo.caseLong)} × ${mm(motor.servo.caseWide)} mm, with the arm that ${{ two: 'has two ends', four: 'has four ends', round: 'is round' }[motor.servo.arm.shape]} and its screws`
        : `shaft Ø${mm(motor.d)} × ${mm(motor.long)} mm${motor.flat ? `, ${mm(motor.flat)} mm at the flat` : ', round'}`}`, '', false);
      if (design.screws && !box.open) add('bolt', `Screws for the ${wordFor(motor)}`, `${screwText(design.screws, box.wall)}, cap head`, 'Steel', false, design.screws.count);
    } else add('shaft', `Shaft ${shaft.name}`, `${mm(design.length)} mm long, from ${barOf(shaft)}`, 'Steel', true);
    for (const part of design.parts) {
      if (['gear', 'stop', 'motor', 'arm'].includes(part.kind)) continue;
      const label = partLabel(part);
      const [name, size] = part.kind === 'nut' ? [part.nut.wing ? 'Wing nut' : 'Nut', `M${mm(part.d)}, with a washer`]
        : part.bush || part.kind === 'bush' ? ['Brass bush', `${mm(part.d)} × ${mm(part.D)} × ${mm(part.z1 - part.z0)} mm`]
        : part.kind === 'bearing' ? ['Ball bearing', `${mm(part.d)} × ${mm(part.D)} × ${mm(part.B)} mm`]
        : part.kind === 'ring' ? [HOLD_LABEL.ring, `for a ${mm(part.d)} mm shaft`]
          : part.kind === 'screw' ? [label, `for a ${mm(design.steps[0].d)} mm end`]
            : [label.split(' ')[0], `${label.split(' ').slice(1).join(' ')} mm`];
      add(part.bush ? 'bush' : part.kind, name, size, part.bush || part.kind === 'bush' ? 'Brass or bronze' : 'Steel', part.kind === 'spacer');
    }
    for (const key of design.keys) add('key', 'Key', `${mm(key.width)} × ${mm(key.height)} × ${mm(key.length)} mm`, 'Steel', false, key.count);
  }

  for (const { screws, node } of box.gears.filter((g) => g.screws && !box.open)) {
    add('bolt', `Screws for ${node.name}${screws.both ? ' and the motor' : ''}`, `M${screws.d}${screws.length ? ` × ${screws.length} mm` : screws.most ? ` of at most ${mm(screws.most)} mm` : ''}, cap head${screws.nut ? ', with a nut' : ''}`, 'Steel', false, screws.count);
  }

  const called = (id) => nodeById(model, id)?.name || id;
  for (const p of box.dowels.filter((d) => d.length)) {
    const { id, label, cut, material } = stockOf(p);
    add('dowel', `${cut ? `Pin from ${id}` : label}, ${called(p.owner)} to ${called(p.other)}`, `Ø${p.d} × ${mm(p.length)} mm`, id === 'filament' ? 'Filament' : materialOf(material).label, !!cut, p.count);
  }
  for (const chain of chains) add('chain', `Chain, ${chain.front.name} to ${chain.rear.name}`, `${chain.size.label}, ${chain.links} links`, 'Steel', false);
  for (const node of model.nodes.filter((n) => n.link === 'belt')) {
    const [a, b] = chainEnds(model, node);
    const { length, pitch, count } = box.loops[node.id];
    if (node.belt) add('belt', `${BELTS[node.belt].label} belt, ${a.name} to ${b.name}`, `${mm(beltWidthOf(node))} mm wide, ${count ?? Math.round(length / pitch)} teeth, ${mm((count ?? Math.round(length / pitch)) * pitch)} mm round`, 'Rubber', false);
    else add('belt', `Toothed belt, ${a.name} to ${b.name}`, `about ${Math.round(length)} mm round, ${count ?? Math.round(length / pitch)} teeth, ${mm(Math.min(widthOf(model, a), widthOf(model, b)))} mm wide`, 'Rubber', false);
  }
  const { split } = box;
  if (!box.open) add('box', split ? 'Box, in two halves' : 'Box and lid', `${['length', 'height', 'width'].map((k) => mm(box.size[k])).join(' × ')} mm outside, walls ${mm(box.wall)} mm`, 'Yours to choose', true);
  const { screws, feet } = box.mount ?? {};
  if (screws) add('bolt', 'Screws for the lid', `M${screws.d}${screws.length ? ` × ${screws.length} mm` : ''}, cap head`, 'Steel', false, screws.spots.length);
  if (split) {
    add('bolt', 'Bolts for the box', `M${split.d}${split.length ? ` × ${split.length} mm` : `, over ${mm(2 * split.high)} mm`}, cap head, with a nut and two washers`, 'Steel', false, split.bolts.length);
    if (split.pin && split.pins.length) add('dowel', 'Pins between the halves of the box', `Ø${split.d} × ${split.pin} mm`, 'Steel', false, split.pins.length);
    if (split.seal) add('gasket', 'Gasket for the box', `${split.seal} mm thick, cut from the DXF${split.seal >= 1 ? ' or printed in something soft' : ''}`, sealOf(split.seal).made, true);
  }
  if (feet) add('bolt', 'Bolts for the feet', `M${feet.d}, with a washer. The feet are ${mm(feet.thick)} mm thick`, 'Steel', false, feet.holes.length);
  if (oil?.fill) add('oil', 'Gear oil', `${oil.viscosity ? `ISO VG ${oil.viscosity}, ` : ''}about ${Number(oil.fill.litres.toPrecision(2))} litres`, '', false);
  else if (oil) add('oil', oil.viscosity ? 'Gear oil' : 'Gear grease', 'enough to wet every tooth', '', false);

  const order = ['gear', 'rack', 'carrier', 'motor', 'shaft', 'bearing', 'bush', 'nut', 'key', 'dowel', 'collar', 'spacer', 'ring', 'screw', 'bolt', 'chain', 'belt', 'box', 'gasket', 'oil'];
  return [...rows.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map(({ names, ...row }, i) => ({ nr: i + 1, name: names.join(', '), ...row }));
}

/** A comma-separated file. Names come from whoever wrote the project, so none may start a formula. */
export function toCsv(columns, rows) {
  const cell = (value) => {
    const text = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  // The mark at the front is what makes a spreadsheet read × and Ø properly.
  return `\ufeff${[columns.map((c) => c.label), ...rows.map((row) => columns.map((c) => row[c.key]))].map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}
