/**
 * The 3D view. Drag to turn it, scroll or pinch to zoom, two fingers or the
 * right button to slide it along.
 *
 * Plain WebGL and no library: the scene is a few dozen solids in flat colours,
 * lit by one lamp that travels with your eye. There is a single canvas for the
 * whole app, because a browser only gives out so many.
 */

import { el } from './dom.js';
import { normalOf } from '../solid.js';
import { poseOf } from '../assembly.js';
import { FLAT } from '../corner.js';
import { partIsRed } from '../clash.js';
import { note } from './moments.js';

const VERT = `attribute vec3 p; attribute vec3 n; uniform mat4 mvp; uniform mat4 view; uniform mat4 fold; uniform vec4 pose; uniform vec2 spin; varying vec3 vn; varying vec3 vp;
void main() {
  vec3 q = (fold * vec4(vec3(p.x*spin.x - p.y*spin.y, p.x*spin.y + p.y*spin.x, p.z) + pose.xyz, 1.0)).xyz;
  vec3 m = mat3(fold) * vec3(n.x*spin.x - n.y*spin.y, n.x*spin.y + n.y*spin.x, n.z);
  vn = mat3(view) * m; vp = (view * vec4(q, 1.0)).xyz; gl_Position = mvp * vec4(q, 1.0);
}`;
const FRAG = `precision mediump float; uniform vec4 colour; uniform float flat_; varying vec3 vn; varying vec3 vp;
void main() {
  if (flat_ > 0.5) { gl_FragColor = colour; return; }
  vec3 n = normalize(vn); if (!gl_FrontFacing) n = -n;
  float key = max(dot(n, normalize(vec3(-0.3, 0.4, 0.85))), 0.0);
  float shine = pow(max(dot(reflect(-normalize(vec3(-0.3, 0.4, 0.85)), n), normalize(-vp)), 0.0), 24.0);
  gl_FragColor = vec4(colour.rgb * (0.5 + 0.56 * key) + 0.10 * shine, colour.a);
}`;

let gl = null;
let canvas = null;
let program = null;
const at = {};
const meshes = new Map();
/** Where you are looking from. Kept while you edit, so a change never swings the view round. */
let eye = null;
let scene = null;

function start() {
  canvas = el('canvas', { class: 'solid', 'aria-label': 'The design in 3D. Drag to turn it, scroll or pinch to zoom.', role: 'img' });
  gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return false;
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = null; return false; }
  for (const name of ['p', 'n']) at[name] = gl.getAttribLocation(program, name);
  for (const name of ['mvp', 'view', 'fold', 'pose', 'spin', 'colour', 'flat_']) at[name] = gl.getUniformLocation(program, name);
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); meshes.clear(); gl = null; canvas = null; });
  listen();
  return true;
}

/** Interleaved corners and normals on the graphics card, made once for each shape. */
function meshOf(part) {
  const have = meshes.get(part.key);
  if (have) return have;
  const t = part.build();
  const data = new Float32Array(t.length * 2);
  for (let i = 0; i < t.length; i += 9) {
    const n = normalOf(t, i);
    for (let c = 0; c < 3; c += 1) data.set([t[i + c * 3], t[i + c * 3 + 1], t[i + c * 3 + 2], ...n], (i / 3 + c) * 6);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const mesh = { buffer, count: t.length / 3 };
  meshes.set(part.key, mesh);
  return mesh;
}

const COLOURS = {
  gear: '--solid-gear', shaft: '--solid-shaft', bearing: '--solid-bearing', cage: '--solid-dark', bush: '--solid-bush', collar: '--solid-dark',
  key: '--accent', dowel: '--accent', ghost: '--solid-gear', chain: '--solid-dark', belt: '--solid-dark', box: '--solid-box', motor: '--solid-dark',
};
/** Seen through, and never in the way of picking what is behind. */
const CLEAR = { box: 0.14, ghost: 0.35 };
function rgb(token, from = document.documentElement) {
  const hex = getComputedStyle(from).getPropertyValue(token).trim();
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * @param {Array} parts from js/assembly.js
 * @param {{room, of:string, bounds, selected?, red?, onPick?}} options
 *   `of` names what is being looked at: a new name starts from the usual corner.
 */
export function buildView3d(parts, { room, of, bounds, selected = null, red = null, onPick = null }) {
  if (!gl && !start()) {
    return { node: el('p', { class: 'muted', text: 'This browser cannot draw in 3D. Everything else works, and the STL files are the same.' }) };
  }
  const size = Math.hypot(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, bounds.z1 - bounds.z0) / 2 || 10;
  const middle = [(bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2, (bounds.z0 + bounds.z1) / 2];
  if (!eye || eye.of !== of) eye = { of, yaw: -0.55, pitch: 0.42, zoom: 1, dx: 0, dy: 0 };

  const wanted = new Set(parts.map((p) => p.key));
  for (const [key, mesh] of meshes) if (!wanted.has(key)) { gl.deleteBuffer(mesh.buffer); meshes.delete(key); }
  const colours = Object.fromEntries(Object.entries(COLOURS).map(([kind, token]) => [kind, rgb(token, room.on)]));
  scene = { parts, size, middle, colours, chosen: rgb('--accent'), danger: rgb('--danger'), selected, red, onPick, room, phases: null };

  const ratio = Math.min(2, window.devicePixelRatio || 1);
  // Full screen it has the whole screen, not the part a flat drawing keeps to.
  const { width: w, height: h } = !room.small && room.full ? room.full : { width: Math.round(room.width), height: Math.round(room.height) };
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  canvas.style.aspectRatio = `${w} / ${h}`;
  canvas.style.maxWidth = `${w}px`;
  canvas.style.flexBasis = '';
  canvas.classList.toggle('is-small', room.small);
  paint();
  return {
    node: canvas,
    apply: (phases) => { scene.phases = phases; paint(); },
    camera: {
      zoom: (by) => { eye.zoom = Math.max(0.3, Math.min(12, eye.zoom * by)); paint(); },
      home: () => { eye = null; eye = { of, yaw: -0.55, pitch: 0.42, zoom: 1, dx: 0, dy: 0 }; paint(); },
    },
  };
}

/** A still picture for paper, seen from where you left it. It borrows the canvas, so draw the page again afterwards. */
export function picture3d(parts, { of, bounds }) {
  const paper = document.querySelector('.paper');
  const { node } = buildView3d(parts, { room: { width: 720, height: 460, small: false, on: paper ?? undefined }, of, bounds });
  return node === canvas ? { url: canvas.toDataURL('image/png'), width: 720, height: 460 } : null;
}

/** The whole picture as a PNG, on a clear background. */
export const view3dBlob = () => new Promise((resolve) => {
  const { selected, red } = scene;
  scene.selected = scene.red = null;                                    // nothing is lit up in a file
  paint();
  canvas.toBlob(resolve, 'image/png');
  Object.assign(scene, { selected, red });
  paint();
});

function matrices() {
  const { size, middle, room } = scene;
  const [cy, sy, cp, sp] = [Math.cos(eye.yaw), Math.sin(eye.yaw), Math.cos(eye.pitch), Math.sin(eye.pitch)];
  // Turn about the upright, then tip towards you. Small is what the corner window sees: no sliding about.
  const r = [[cy, 0, sy], [sp * sy, cp, -sp * cy], [-cp * sy, sp, cp * cy]];
  const far = size * 4.2;
  const [dx, dy, zoom] = room.small ? [0, 0, 1] : [eye.dx, eye.dy, eye.zoom];
  const t = r.map((row) => -(row[0] * middle[0] + row[1] * middle[1] + row[2] * middle[2]));
  t[0] += dx; t[1] += dy; t[2] -= far;
  const view = [r[0][0], r[1][0], r[2][0], 0, r[0][1], r[1][1], r[2][1], 0, r[0][2], r[1][2], r[2][2], 0, t[0], t[1], t[2], 1];
  const aspect = canvas.width / canvas.height;
  // Fit the ball the design sits in, whichever way round the window is.
  const f = (zoom * far * 0.97) / size * Math.min(1, aspect) * 1.2;
  const [near, end] = [size * 0.5, size * 12];
  const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (end + near) / (near - end), -1, 0, 0, (2 * end * near) / (near - end), 0];
  const mvp = Array.from({ length: 16 }, (_, i) => { const [c, row] = [i >> 2, i & 3]; let s = 0; for (let k = 0; k < 4; k += 1) s += proj[k * 4 + row] * view[c * 4 + k]; return s; });
  return { view, mvp, scale: (far / f) * 2 };
}

function paint(ids = false) {
  if (!gl || !scene || gl.isContextLost()) return;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(program);
  const { view, mvp } = matrices();
  gl.uniformMatrix4fv(at.mvp, false, mvp);
  gl.uniformMatrix4fv(at.view, false, view);
  gl.uniform1f(at.flat_, ids ? 1 : 0);
  gl.enableVertexAttribArray(at.p);
  gl.enableVertexAttribArray(at.n);

  const draw = (part, i) => {
    const mesh = meshOf(part);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.vertexAttribPointer(at.p, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(at.n, 3, gl.FLOAT, false, 24, 12);
    const pose = poseOf(part, scene.phases);
    gl.uniform4f(at.pose, pose.x, pose.y, pose.z, 0);
    const { X, Y, Z, O } = pose.frame ?? FLAT;
    gl.uniformMatrix4fv(at.fold, false, [...X, 0, ...Y, 0, ...Z, 0, ...O, 1]);
    gl.uniform2f(at.spin, Math.cos(pose.angle), Math.sin(pose.angle));
    const chosen = scene.selected && scene.selected(part);
    const plain = chosen ? scene.chosen : scene.colours[part.kind];
    // Half red, so that a gear that is picked can still be told from the one it runs into.
    const c = ids ? [((i + 1) & 255) / 255, ((i + 1) >> 8) / 255, 0] : partIsRed(scene.red, part) ? plain.map((v, k) => v * 0.45 + scene.danger[k] * 0.55) : plain;
    gl.uniform4f(at.colour, ...c, ids ? 1 : CLEAR[part.kind] ?? 1);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  };
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  scene.parts.forEach((part, i) => { if (!CLEAR[part.kind]) draw(part, i); });
  // Only once nothing solid is under the finger do the see-through ones count.
  if (ids === 'clear') scene.parts.forEach((part, i) => { if (CLEAR[part.kind]) draw(part, i); });
  if (ids) return;
  // The see-through ones last, or there would be nothing to look at.
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  scene.parts.forEach((part, i) => { if (CLEAR[part.kind]) draw(part, i); });
  gl.depthMask(true);
}

/** What is under the pointer: paint every part in its own number and read one dot back. */
function partAt(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width);
  const y = Math.floor((1 - (event.clientY - rect.top) / rect.height) * canvas.height);
  const dot = new Uint8Array(4);
  for (const ids of [true, 'clear']) {
    if (dot[3]) break;
    paint(ids);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  }
  paint();
  return dot[3] ? scene.parts[dot[0] + dot[1] * 256 - 1] : null;
}

function listen() {
  const down = new Map();
  let moved = 0;
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const big = () => scene && !scene.room.small;
  const slide = (dx, dy) => {
    const { scale } = matrices();
    const rect = canvas.getBoundingClientRect();
    eye.dx += (dx * scale) / rect.height;
    eye.dy -= (dy * scale) / rect.height;
  };
  canvas.addEventListener('contextmenu', (event) => { if (big()) event.preventDefault(); });
  canvas.addEventListener('pointerdown', (event) => {
    if (!big()) return;
    event.stopPropagation();
    canvas.setPointerCapture(event.pointerId);
    down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved = 0;
  });
  canvas.addEventListener('pointermove', (event) => {
    const was = down.get(event.pointerId);
    if (!was || !big()) return;
    const [dx, dy] = [event.clientX - was.x, event.clientY - was.y];
    moved += Math.hypot(dx, dy);
    const before = down.size === 2 ? spread() : 0;
    down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (down.size === 2) {
      eye.zoom = Math.max(0.3, Math.min(12, (eye.zoom * spread()) / (before || 1)));
      slide(dx / 2, dy / 2);
    } else if (event.buttons & 2 || event.shiftKey || canvas.closest('[data-pan]')) slide(dx, dy);
    else {
      eye.yaw += dx * 0.008;
      eye.pitch = Math.max(-1.55, Math.min(1.55, eye.pitch + dy * 0.008));
    }
    paint();
  });
  const up = (event) => {
    if (moved > 30) note('orbit');
    if (!down.delete(event.pointerId) || moved > 6 || event.type === 'pointercancel' || !scene.onPick) return;
    scene.onPick(partAt(event));
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (event) => {
    if (!big()) return;
    event.preventDefault();
    event.stopPropagation();
    eye.zoom = Math.max(0.3, Math.min(12, eye.zoom * Math.exp(-event.deltaY * 0.0012)));
    paint();
  }, { passive: false });
}
