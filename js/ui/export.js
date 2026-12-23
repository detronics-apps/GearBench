/**
 * Getting work out of the browser: SVG, PNG, DXF, a share link, a print sheet
 * and a project file. All of it happens locally — nothing is uploaded, and the
 * share link's payload lives in the URL fragment, which browsers never send.
 */

import { download, toast } from './dom.js';
import { standaloneSvg } from './patterns.js';
import { dxfDocument, dxfFilename, gearEntities, trainEntities, shaftEntities, blankEntities, sheetEntities } from '../dxf.js';
import { gearOutline, rimRadius } from '../involute.js';
import { stlBinary, placed, onBed } from '../solid.js';
import { printList, poseOf } from '../assembly.js';
import { zip } from '../zip.js';
import { note } from './moments.js';
import { shareLink, projectJson, loadProject, save, state } from '../state.js';

/**
 * Serialise a live SVG into a standalone file.
 *
 * `var(--token)` resolves against the document; in a downloaded file there is
 * no document, so every token has to be substituted for its computed value
 * first. That is what `standaloneSvg` does — and it is asserted here rather
 * than assumed, because the failure mode is a silently black drawing.
 * See references/pitfalls.md #7.
 */
export function serialiseSvg(source) {
  const { node, width, height } = standaloneSvg(source);
  const text = new XMLSerializer().serializeToString(node);
  if (text.includes('var(--')) {
    throw new Error('Export still contains unresolved CSS custom properties');
  }
  return { text, width, height };
}

export function downloadSvg(source, name) {
  const { text } = serialiseSvg(source);
  download(new Blob([text], { type: 'image/svg+xml' }), `${safeName(name)}.svg`);
  toast('SVG saved');
}

/** Rasterise the same standalone SVG, so the PNG cannot differ from the SVG. */
export async function downloadPng(source, name, scale = 2) {
  const { text, width, height } = serialiseSvg(source);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;

  const image = new Image();
  image.decoding = 'sync';
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('Could not rasterise the drawing'));
    image.src = url;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  download(blob, `${safeName(name)}.png`);
  toast('PNG saved');
}

/** One gear, at 1:1 in millimetres, with its reference circles on their own layer. */
export function downloadGearDxf(geometry, { name = 'gear', bore = 0, reference = true, boreProfile = null, features = [] } = {}) {
  const outline = gearOutline(geometry, { flankSteps: 24, tipSteps: 6, rootSteps: 10 });
  const entities = gearEntities(geometry, outline, {
    bore, reference, boreProfile, features, rim: geometry.internal ? rimRadius(geometry) : null,
  });
  download(
    new Blob([dxfDocument(entities)], { type: 'application/dxf' }),
    dxfFilename([name, `m${Number((geometry.mn ?? geometry.m).toFixed(3))}`, `z${geometry.z}`]),
  );
  toast('DXF saved');
  note('export');
}

/** A bevel gear or a worm from the side, before its teeth are cut. */
export function downloadBlankDxf(geometry, made) {
  download(new Blob([dxfDocument(blankEntities(geometry, made))], { type: 'application/dxf' }), dxfFilename([geometry.worm ? 'worm-blank' : 'bevel-blank', `m${Number(geometry.m.toFixed(3))}`, `z${geometry.z}`]));
  toast('DXF saved');
  note('export');
}

/** One bare shaft at 1:1, with its key slots. */
export function downloadShaftDxf(design, name = 'shaft') {
  download(new Blob([dxfDocument(shaftEntities(design))], { type: 'application/dxf' }), dxfFilename([name, `${Number(design.length.toFixed(1))}mm`]));
  toast('DXF saved');
  note('export');
}

export function downloadBlob(blob, name) {
  download(blob, name);
  toast('Saved');
}

const stlBlob = (bytes) => { note('export'); return new Blob([bytes], { type: 'model/stl' }); };

/** As it goes on the print bed. Most parts stand on it as they are, or upside down. */
const lying = (part) => onBed(part.bed?.() ?? part.build(true), part.flip);

/** Something thin to cut out, full size. */
export function downloadSheetDxf(shapes, name) {
  download(new Blob([dxfDocument(sheetEntities(shapes))], { type: 'application/dxf' }), dxfFilename([name]));
  toast('DXF saved');
  note('export');
}

/** One part, standing on the bed. */
export function downloadStl(part, name) {
  downloadBlob(stlBlob(stlBinary(lying(part), part.name)), `${safeName(name)}.stl`);
}

/** Every different part once, in one zip. How many of each is in its file name. */
export function downloadParts(parts, name) {
  const files = printList(parts).map((part, i) => ({
    name: `${String(i + 1).padStart(2, '0')}-${safeName(part.name).toLowerCase()}${part.count > 1 ? `-x${part.count}` : ''}.stl`,
    bytes: stlBinary(lying(part), part.name),
  }));
  if (!files.length) { toast('Nothing to export yet'); return; }
  note('export');
  downloadBlob(new Blob([zip(files)], { type: 'application/zip' }), `${safeName(name)}-parts.zip`);
}

/** Everything in its place. Handy for a CAD program; not something to print. */
export function downloadAssembly(parts, name, phases = null) {
  const pieces = parts.map((part) => placed(part.build(true), poseOf(part, phases)));
  downloadBlob(stlBlob(stlBinary(pieces.flat(), name)), `${safeName(name)}.stl`);
}

/** The whole train, at real centres — a drawing you could cut and bolt together. */
export function downloadTrainDxf(model, layout, { name = 'gear-train', ...options } = {}) {
  const entities = trainEntities(model, layout, { steps: 24, ...options });
  if (!entities.length) {
    toast('Nothing to export yet');
    return;
  }
  download(new Blob([dxfDocument(entities)], { type: 'application/dxf' }), dxfFilename([name]));
  toast('DXF saved');
  note('export');
}

/** Copy the share link, falling back to a prompt where the clipboard is blocked. */
export async function copyLink() {
  const link = shareLink();
  note('share');
  try {
    await navigator.clipboard.writeText(link);
    toast('Link copied — it reopens this exact bench');
  } catch {
    window.prompt('Copy this link:', link);
  }
}

export function saveProject(name = 'gear-bench') {
  download(new Blob([projectJson()], { type: 'application/json' }), `${safeName(name)}.json`);
  toast('Project saved');
}

/** Open a project file from disk. Nothing is uploaded; the file is read locally. */
export function openProject(onDone) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      loadProject(await file.text(), onDone);
      save();
      toast(state.kept ? `Opened ${file.name}. Your own bench is kept: Start from puts it back.` : `Opened ${file.name}`);
    } catch (error) {
      toast(error.message);
    }
  });
  input.click();
}

export const printSheet = () => window.print();

const safeName = (name) => String(name).trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'gear-bench';
