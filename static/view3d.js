// The 3D optical table. Scene units are millimetres, z is up.
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { TransformControls } from './vendor/TransformControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { Glow } from './glow.js';
import { si } from './plot.js';
import { M, loadModels, texture, tableTop, drawing } from './models.js';

const TABLE = { w: 1800, d: 1200, h: 60 };
const D2R = Math.PI / 180;

// Visible wavelengths get their real colour. UV and infrared get a stand-in, since the eye sees neither.
export function beamColor(nm) {
  const c = new THREE.Color();
  if (nm < 380) return c.set('#9a6bff');
  if (nm > 1000) return c.set('#d0508a');
  if (nm > 700) return c.set('#ff3b4e');
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = (440 - nm) / 60 * 0.75; b = 1; g = 0.12; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = (510 - nm) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = (645 - nm) / 65; }
  else r = 1;
  return c.setRGB(r, g, b, THREE.SRGBColorSpace);
}

const mats = {};
const mat = (key, make) => mats[key] ??= make();
const black = () => mat('black', () => new THREE.MeshStandardMaterial({ color: '#23272b', metalness: 0.55, roughness: 0.5 }));
const steel = () => mat('steel', () => new THREE.MeshStandardMaterial({ color: '#c3c8cc', metalness: 0.95, roughness: 0.3 }));
const brass = () => mat('brass', () => new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.9, roughness: 0.35 }));
const mirror = () => mat('mirror', () => new THREE.MeshStandardMaterial({ color: '#f4f8fb', metalness: 1, roughness: 0.04 }));
const paint = color => mat('p' + color, () => new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.55 }));
const glass = (color = '#bfe3ee', opacity = 0.38) => mat(`g${color}${opacity}`, () => new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, metalness: 0, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));

const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !m.transparent; o.receiveShadow = true; return o; };
const box = (a, b, c, m, x, y, z) => mesh(new THREE.BoxGeometry(a, b, c), m, x, y, z);
const tube = (r, len, m, x, y, z, r2 = r) => { const o = mesh(new THREE.CylinderGeometry(r2, r, len, 40), m, x, y, z); o.rotation.z = -Math.PI / 2; return o; }; // axis along x
function ring(ro, ri, len, m, x = 0) {
  const sh = new THREE.Shape().absarc(0, 0, ro, 0, 2 * Math.PI);
  sh.holes.push(new THREE.Path().absarc(0, 0, ri, 0, 2 * Math.PI, true));
  const o = mesh(new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 40 }), m, x - len / 2);
  o.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  return o;
}
const disc = (m, len = 3, x = 0, r = 12.7) => tube(r, len, m, x);
const mount = m => [ring(17.7, 12.7, 10, m || black())];

function dial(angle) { // rotation mount: a graduated ring whose handle shows the set angle
  const g = new THREE.Group();
  g.add(ring(20, 17.5, 5, steel()));
  const handle = box(5, 2, 12, brass(), 0, 0, 25), arm = new THREE.Group();
  arm.add(handle);
  arm.rotation.x = (angle || 0) * D2R - Math.PI / 2; // zero lies along +y, the horizontal axis
  g.add(arm);
  for (let i = 0; i < 12; i++) { const t = box(5.4, 0.6, 2, black()); t.position.set(0, 19 * Math.cos(i * Math.PI / 6), 19 * Math.sin(i * Math.PI / 6)); t.rotation.x = i * Math.PI / 6 - Math.PI / 2; g.add(t); }
  return g;
}

function housing(len, w, h, color, x) {
  return [box(len, w, h, paint(color), x), box(len * 0.7, w + 0.6, 4, steel(), x, 0, h / 2 - 6)];
}

const plain = () => housing(40, 40, 40, '#5b6670', 0); // a part without a model of its own yet
const plate = color => () => [disc(glass(color, 0.6), 3), ...mount()];

// Each builder returns meshes in the component's own frame: light travels along +x.
const build = {
  laser: p => [...housing(120, 40, 40, '#2d4a5e', -61), tube(7, 4, steel(), 0), tube(3.5, 5, new THREE.MeshBasicMaterial({ color: beamColor(p.wavelength_nm) }), 0)],
  emitter: () => [...housing(120, 40, 40, '#6d5a2e', -61), tube(16, 30, brass(), -14), tube(5, 5, glass('#ffd98a', 0.7), 1)],
  sld: () => [...housing(120, 40, 40, '#6a6f72', -61), tube(7, 4, steel(), 0), tube(4, 5, glass('#ffffff', 0.8), 0)],
  spdc: p => [box(Math.max(p.length_mm, 2), 7, 7, glass('#8fd9ff', 0.6)), box(Math.max(p.length_mm, 2) + 10, 24, 12, brass(), 0, 0, -10), box(Math.max(p.length_mm, 2) + 10, 24, 5, paint('#b9bfc4'), 0, 0, 7)],
  shg: () => [box(15, 7, 7, glass('#8dffb0', 0.6)), box(25, 24, 12, brass(), 0, 0, -10), box(25, 24, 5, paint('#b9bfc4'), 0, 0, 7)],
  mirror: () => [disc(mirror(), 6, 3), ring(17.7, 12.7, 6, black(), 3), box(8, 38, 38, black(), 12), box(5, 42, 42, black(), 22), tube(3, 14, steel(), 30, 15, 15), tube(3, 14, steel(), 30, -15, -15)],
  coupler: () => [disc(glass('#cfd8e6', 0.6), 6, 3), ring(17.7, 12.7, 8, paint('#4a4f8a'), 3), tube(3, 10, steel(), 11, 15, 0), tube(3, 10, steel(), 11, -15, 0)],
  retro: p => {
    const a = box(3, 34, 26, mirror(), 0, 12.5, 0), b = box(3, 34, 26, mirror(), 0, -12.5, 0), g = new THREE.Group();
    a.rotation.z = Math.PI / 4; b.rotation.z = -Math.PI / 4; a.position.x += 1.2; b.position.x += 1.2;
    g.add(a, b, box(10, 60, 30, black(), 22, 0, 0)); g.position.x = p.shift_um / 1000;
    return [g, box(110, 46, 12, steel(), 10, 0, -26), box(116, 30, 8, black(), 10, 0, -36), tube(6, 18, brass(), 74, 0, -28)];
  },
  bs: () => cube('#cfe6f0'), pbs: () => cube('#e7d3f2'),
  dichroic: () => [disc(glass('#ffb27a', 0.55), 3, 1.5), ...mount()],
  grating: () => [box(6, 26, 26, mat('grating', () => new THREE.MeshPhysicalMaterial({ color: '#d8c7ff', metalness: 0.9, roughness: 0.25, iridescence: 1, iridescenceIOR: 1.8 })), 3), box(8, 34, 34, black(), 10)],
  hwp: p => [disc(glass('#ffd9e8', 0.45)), ...mount(), dial(p.angle_deg)],
  qwp: p => [disc(glass('#dff5c8', 0.45)), ...mount(), dial(p.angle_deg)],
  polarizer: p => [disc(glass('#4d5a63', 0.72)), ...mount(), dial(p.angle_deg)],
  pockels: () => [ring(19, 5, 50, paint('#8c2f2f')), tube(3, 14, brass(), -10, 0, 22), tube(3, 14, brass(), 10, 0, 22)],
  faraday: () => [ring(19, 5, 40, paint('#3f6b57'))],
  isolator: () => [ring(19, 5, 60, paint('#3b3f45')), arrow()],
  birefringent: p => [box(Math.min(Math.max(p.thickness_mm, 2), 30), 14, 14, glass('#fff2b8', 0.55)), ...mount(), dial(p.angle_deg)],
  displacer: () => [box(30, 18, 18, glass('#e3f1ff', 0.5)), box(24, 26, 4, black(), 0, 0, -12)],
  lens: p => { const o = mesh(new THREE.SphereGeometry(12.7, 40, 24), glass('#c9ecff', 0.45)); o.scale.x = p.f_mm > 0 ? 0.28 : 0.12; return [o, ...mount()]; },
  iris: p => [ring(17.7, Math.max(p.diameter_mm / 2, 0.4), 4, black()), box(3, 3, 12, steel(), 0, 0, 23)],
  slit: () => [disc(paint('#17191b'), 1.5), box(2, 0.7, 9, paint('#f4f4f0'), 0, 1.1), box(2, 0.7, 9, paint('#f4f4f0'), 0, -1.1), ...mount()],
  nd: p => [disc(glass('#3d444a', Math.min(0.35 + p.od * 0.12, 0.92))), ...mount()],
  bandpass: p => [disc(glass('#' + beamColor(p.center_nm).lerp(new THREE.Color('#998fa0'), 0.35).getHexString(), 0.65), 4), ...mount(paint('#3b3f45'))],
  phase: () => [box(10, 16, 16, glass('#bff0e4', 0.55)), box(18, 28, 6, black(), 0, 0, -12), box(4, 28, 4, brass(), 0, 0, 11)],
  plate: p => [disc(glass('#d6efe6', 0.45), Math.min(Math.max(p.thickness_mm, 1), 25)), ...mount()],
  block: () => [tube(12.7, 16, black(), 8), ring(14, 10, 6, paint('#17191b'), 1)],
  fock: () => [...housing(120, 40, 40, '#6d5a2e', -61), tube(5, 5, glass('#ffd98a', 0.7), 1)],
  entangled: () => [...housing(120, 40, 40, '#4f3f73', -61), tube(5, 5, glass('#c9a8ff', 0.7), 1, 8), tube(5, 5, glass('#c9a8ff', 0.7), 1, -8)],
  spiral: plate('#ffd28a'), qplate: plate('#a8e6ff'), modefilter: plate('#b7f0b0'), modeconv: () => [disc(glass('#e3d3ff', 0.55), 3, -6), disc(glass('#e3d3ff', 0.55), 3, 6), ...mount()],
  slm: () => [box(8, 34, 26, mat('slm', () => new THREE.MeshPhysicalMaterial({ color: '#2b3b55', metalness: 0.6, roughness: 0.2, transparent: true, opacity: 0.8 }))), box(10, 40, 4, black(), 0, 0, -15)],
  cylens: () => { const o = mesh(new THREE.CylinderGeometry(12.7, 12.7, 25, 40), glass('#c9ecff', 0.45)); o.rotation.x = Math.PI / 2; o.scale.x = 0.2; return [o, ...mount()]; },
  collimator: () => [tube(8, 24, steel(), -13), ring(9, 5.5, 4, black(), -1.5), disc(glass('#c9ecff', 0.5), 1, 0, 5.4)],
  fbs: () => [box(40, 24, 16, paint('#39424a'))], fatt: () => [box(30, 16, 14, paint('#39424a')), tube(4, 6, brass(), 0, 0, 9)],
  fcirc: () => [box(40, 24, 16, paint('#3f6b57')), arrow(9)],
  fpc: p => [box(110, 20, 5, paint('#39424a'), 0, 0, -10), ...[[-32, p.a1], [0, p.a2], [32, p.a3]].map(([x, a]) => { const g = new THREE.Group(); g.add(ring(15, 12, 6, black())); g.position.x = x; g.rotation.x = a * D2R; g.children[0].position.z = 8; return g; })],
  spad: () => [box(50, 40, 40, black(), 25.5), ring(12, 5, 8, steel(), 2), disc(paint('#5b1f2b'), 2, 3, 5), box(20, 40.6, 3, paint('#b98a1f'), 30, 0, 14)],
  powermeter: () => [box(50, 40, 40, paint('#38566b'), 25.5), ring(12, 5, 6, steel(), 1), disc(paint('#0f1011'), 1, 2, 5)],
  camera: p => [box(50, 40, 40, paint('#8c2f2f'), 25.5), ring(16, 13, 6, steel(), 0), box(1, Math.min(p.sensor_mm, 24), Math.min(p.sensor_mm, 24), mat('sensor', () => new THREE.MeshPhysicalMaterial({ color: '#34506a', metalness: 0.7, roughness: 0.15, iridescence: 1 })), 0.2)],
  spectrometer: () => [box(50, 40, 40, paint('#40516a'), 25.5), ring(12, 5, 6, steel(), 1), ...['#5a4fe0', '#1fae6a', '#e0b01f', '#d8433a'].map((c, i) => box(8, 40.6, 5, paint(c), 14 + i * 8, 0, 12))],
  polarimeter: () => [box(50, 40, 40, paint('#5d4a78'), 25.5), ring(12, 5, 6, steel(), 1), dial(30)],
  bhd: () => [box(50, 80, 40, black(), 25.5), ...[25, -25].flatMap(y => { const a = ring(9, 5, 6, steel(), 1), b = disc(paint('#5b1f2b'), 1, 2, 5); a.position.y = b.position.y = y; return [a, b]; }), box(20, 80.6, 3, paint('#b98a1f'), 30, 0, 14)],
};
function cube(color) {
  const d = box(35.6, 0.5, 25.2, glass('#ffffff', 0.5)); d.rotation.z = Math.PI / 4;
  return [box(25.4, 25.4, 25.4, glass(color, 0.32)), d, box(32, 32, 5, black(), 0, 0, -15.5)];
}
function arrow(z = 19.5) {
  const sh = new THREE.Shape([[-14, -2], [4, -2], [4, -6], [14, 0], [4, 6], [4, 2], [-14, 2]].map(p => new THREE.Vector2(...p)));
  return mesh(new THREE.ShapeGeometry(sh), mat('arrow', () => new THREE.MeshBasicMaterial({ color: '#f4f4f0', side: THREE.DoubleSide })), 0, 0, z);
}

// ---- parts built in Blender; the others are shaped in `build` above
// under: height of the head's underside below the beam. legs: where its posts stand along x.
const MODELLED = { laser: { under: 22, x: -61, legs: [-42, 42], turn: -90 }, mirror: { under: 29, x: 0 }, bs: { under: 20, x: 0 }, spad: { under: 21, x: 17 }, powermeter: { under: 21, x: 17 } };
let models = null; // stays null if the file cannot be read, and every part keeps its simple shape
export const readModels = () => loadModels('models.bin').then(m => { models = m; }, e => console.warn('Part models not loaded:', e.message));

function model(name) {
  const g = new THREE.Group();
  for (const m of models[name].meshes) {
    const o = mesh(m.geometry, M[m.mat], ...m.at);
    if (M[m.mat].transparent || m.mat === 'glass') o.castShadow = false;
    if (m.tag === 'screw') o.userData.screw = m.axis;
    g.add(o);
  }
  g.userData.lines = models[name].lines;
  return g;
}

function head(type, p) {
  const g = model(type);
  if (type === 'mirror') { g.rotation.z = Math.PI; return [g]; } // the light meets a mirror travelling along +x
  if (type !== 'laser') return [g];
  const text = [`${+p.wavelength_nm.toFixed(1)} nm`, si(p.power_mw / 1000, 'W')];
  const plate = mesh(new THREE.PlaneGeometry(60, 18), new THREE.MeshStandardMaterial({ roughness: 0.6, map: texture(480, 144, x => {
    x.fillStyle = '#d5d9dc'; x.fillRect(0, 0, 480, 144); x.fillStyle = '#101214'; x.textAlign = 'center';
    x.font = 'bold 56px system-ui, sans-serif'; x.fillText(text[0], 240, 66); x.font = '40px system-ui, sans-serif'; x.fillText(text[1], 240, 122);
  }) }), -61.5, -24.55, 3);
  plate.rotation.x = Math.PI / 2;
  plate.userData.own = true; // its texture goes with it
  const exit = tube(2.4, 1, mat(`exit${p.wavelength_nm}`, () => new THREE.MeshBasicMaterial({ color: beamColor(p.wavelength_nm) })), -1.6);
  return [g, plate, exit];
}

// A rod down to the table, and what holds it there.
function leg(x, turn, modelled) {
  const g = new THREE.Group(), rod = mesh(new THREE.CylinderGeometry(6.35, 6.35, 1, 24), steel());
  rod.rotation.x = Math.PI / 2;
  const foot = modelled ? model('stand') : mesh(new THREE.CylinderGeometry(15, 16, 7, 32), black());
  if (modelled) foot.rotation.z = (turn || 0) * D2R; else foot.rotation.x = Math.PI / 2;
  g.add(rod, foot);
  g.position.x = x;
  return g;
}

const clamp = v => Math.min(1, Math.max(0, v));
const ease = v => v * v * (3 - 2 * v);
const AXIS = { z: [0, 0, 1], x: [1, 0, 0], '-x': [-1, 0, 0], y: [0, 1, 0], '-y': [0, -1, 0] };
const BUILD_S = 1.4; // seconds to draw and build one part

// The edges of everything inside `group`, in the group's own coordinates.
function edges(group) {
  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert(), out = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
  const add = (list, matrix) => { m.multiplyMatrices(back, matrix); for (let i = 0; i < list.length; i += 3) out.push(...v.fromArray(list, i).applyMatrix4(m).toArray()); };
  group.traverse(o => {
    if (o.userData.lines) add(o.userData.lines, o.matrixWorld);
    else if (o.isMesh && o.material.visible && !o.parent.userData.lines) {
      const e = new THREE.EdgesGeometry(o.geometry, 30); add(e.attributes.position.array, o.matrixWorld); e.dispose();
    }
  });
  return out;
}

export class View {
  // on: {select(id), move(id, pose, done), port(id, index), place(x, y), hover(info, event)}
  constructor(el, on) {
    this.el = el; this.on = on; this.items = new Map(); this.snap = 25; this.placing = false;
    this.animate = true; this.building = new Set();
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.localClippingEnabled = true;
    this.glow = new Glow(r);
    el.prepend(r.domElement);
    r.domElement.tabIndex = 0; r.domElement.setAttribute('aria-label', '3D optical table');
    this.scene = new THREE.Scene();
    this.scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(38, 1, 5, 12000); this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { maxPolarAngle: Math.PI * 0.495, minDistance: 60, maxDistance: 5000, zoomToCursor: true });
    this.controls.addEventListener('change', () => this.draw());
    this.sun = new THREE.DirectionalLight('#fff6e8', 2.2); this.sun.position.set(-500, -700, 1500); this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -1000, right: 1000, top: 800, bottom: -800, near: 100, far: 3500 });
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 1; this.sun.shadow.radius = 4;
    this.rim = new THREE.DirectionalLight('#8fb7ff', 0.5); this.rim.position.set(900, 1100, 600); // a cool edge light from behind
    this.scene.add(this.sun, this.rim);
    this._table();
    this.beams = new THREE.Group(); this.cables = new THREE.Group(); this.parts = new THREE.Group();
    this.scene.add(this.parts, this.cables, this.beams);
    this.halo = mesh(new THREE.RingGeometry(27, 30, 48), new THREE.MeshBasicMaterial({ color: '#ffb000', side: THREE.DoubleSide }), 0, 0, 0.6); this.halo.visible = this.halo.castShadow = false;
    this.scene.add(this.halo);
    this.gizmo = new TransformControls(this.camera, r.domElement); this.gizmo.setSize(0.75);
    this.gizmo.addEventListener('dragging-changed', e => { this.controls.enabled = !e.value; if (!e.value) this._report(true); });
    this.gizmo.addEventListener('objectChange', () => this._report(false));
    this.gizmo.addEventListener('change', () => this.draw());
    this.handles = this.gizmo.getHelper(); this.scene.add(this.handles);
    this.ray = new THREE.Raycaster();
    this._pointer();
    new ResizeObserver(() => this._size()).observe(el);
    this.lights(false); this._size(); this.home();
  }

  _table() {
    this.table = tableTop(TABLE.w, TABLE.d);
    this.scene.add(this.table, box(TABLE.w, TABLE.d, TABLE.h, paint('#1c2126'), 0, 0, -TABLE.h / 2 - 0.5));
  }

  lights(on) {
    this.bright = on;
    this.scene.background = new THREE.Color(on ? '#a9b3b6' : '#0b0f12');
    this.scene.environmentIntensity = on ? 0.75 : 0.5; this.sun.intensity = on ? 2.4 : 1.6; this.rim.intensity = on ? 0.2 : 0.5;
    this.table.material.color.setScalar(on ? 2.4 : 1); // the same plate, lit enough to read as silver
    if (this.beamList) this.setBeams(this.beamList);
    this.draw();
  }

  home() { // frame everything on the table
    const b = new THREE.Box3();
    this.items.forEach(i => b.expandByPoint(i.root.position));
    if (b.isEmpty()) b.set(new THREE.Vector3(-300, -200, 0), new THREE.Vector3(300, 200, 100));
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const a = this.camera.aspect || 1.5, d = Math.max((s.x + 220) / a, s.y + 200) / 2 / Math.tan(19 * D2R) * 1.02;
    this.controls.target.set(c.x, c.y, 60);
    this.camera.position.set(c.x - d * 0.16, c.y - d * 0.66, 60 + d * 0.76);
    this.controls.update(); this.draw();
  }

  _size() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.glow.setSize(); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.draw();
  }

  draw() {
    if (this.pending) return; this.pending = true;
    requestAnimationFrame(() => { this.pending = false; const busy = this._step(performance.now()); this._render(); this._labels(); if (busy) this.draw(); });
  }

  _render() {
    const r = this.renderer;
    if (this.bright) return r.render(this.scene, this.camera); // no glow with the room lights on
    const shown = this.handles.visible; this.handles.visible = false;
    this.glow.render(this.scene, this.camera);
    this.handles.visible = shown;
    if (shown) { r.autoClear = false; r.clearDepth(); r.render(this.handles, this.camera); r.autoClear = true; } // handles stay crisp
  }

  // ---- drawn, then built
  _draft(it, ghost, delay = 0) {
    const lo = -it.root.position.z, hi = 34;
    const drawings = [it.tilt, it.post].map(g => { const o = drawing(edges(g), lo, hi, this.bright); g.add(o); return o; });
    const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), solids = [];
    it.root.traverse(o => {
      if (!o.isMesh || !o.material.visible) return;
      const real = o.material, m = real.clone();
      m.clippingPlanes = [cut]; m.clipShadows = true; m.side = THREE.DoubleSide; // so the cut face is not hollow
      o.material = m; o.visible = false;
      solids.push({ o, real, rest: o.position.clone() });
    });
    it.work = { drawings, cut, solids, start: performance.now() + delay * 1000, ghost, top: it.root.position.z + hi + 8 };
    if (ghost) drawings.forEach(o => { o.material.uniforms.draw.value = 1; }); // what is being placed is only its drawing
    else this.building.add(it);
  }

  _finish(it) {
    const w = it.work; if (!w) return;
    for (const o of w.drawings) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); }
    for (const { o, real, rest } of w.solids) { o.material.dispose(); o.material = real; o.visible = true; o.position.copy(rest); if (o.userData.screw) o.quaternion.identity(); }
    it.work = null; this.building.delete(it);
  }

  _step(now) {
    for (const it of this.building) {
      const w = it.work, u = (now - w.start) / 1000;
      if (u >= BUILD_S) { this._finish(it); continue; }
      for (const o of w.drawings) { o.material.uniforms.draw.value = clamp(u / 0.7); o.material.uniforms.alpha.value = u < 0 ? 0 : 1 - ease(clamp((u - 1) / 0.4)); }
      w.cut.constant = ease(clamp((u - 0.4) / 0.7)) * w.top;
      const left = 1 - ease(clamp((u - 0.9) / 0.4));
      for (const { o, rest } of w.solids) {
        o.visible = u > 0.4;
        if (!o.userData.screw) continue;
        const dir = new THREE.Vector3(...AXIS[o.userData.screw]);
        o.position.copy(rest).addScaledVector(dir, 10 * left); o.quaternion.setFromAxisAngle(dir, left * 9); // screws seat last
      }
    }
    return this.building.size > 0;
  }

  clear() { // a different setup: every part is new
    for (const it of this.items.values()) this._remove(it);
    this.items.clear();
  }

  _remove(it) {
    this._finish(it);
    if (this.gizmo.object === it.root) this.gizmo.detach();
    this.parts.remove(it.root); dispose(it.root);
  }

  // ---- components
  sync(scene, catalog, ghost = null) {
    const seen = new Set(), fresh = [];
    for (const c of scene.components) {
      seen.add(c.id);
      const sig = JSON.stringify([c.type, c.params]);
      let it = this.items.get(c.id);
      const isNew = !it, dropped = it?.ghost && c.id !== ghost;
      if (!it || it.sig !== sig || dropped) {
        const root = it ? it.root : new THREE.Group(), tilt = new THREE.Group();
        if (it) { this._finish(it); root.remove(it.tilt, it.post); dispose(it.tilt); dispose(it.post); } else { root.rotation.order = 'ZYX'; this.parts.add(root); }
        const p = { ...Object.fromEntries(Object.entries(catalog[c.type].params).map(([k, v]) => [k, v.default])), ...c.params };
        const made = models && MODELLED[c.type];
        tilt.add(...(made ? head(c.type, p) : (build[c.type] || plain)(p)));
        (catalog[c.type].ports || []).forEach((q, i) => {
          const dir = portDir(q), g = new THREE.Group(), f = tube(3, 9, brass()), hit = mesh(new THREE.SphereGeometry(8), new THREE.MeshBasicMaterial({ visible: false }));
          f.castShadow = false; g.add(f, hit); g.position.set(...q); g.position.addScaledVector(dir, -4); g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
          g.traverse(o => { o.userData.port = i; }); tilt.add(g);
        });
        const post = new THREE.Group();
        const legs = (made?.legs || [0]).map(x => leg(x, made?.turn, !!made));
        post.add(...legs);
        const x = made ? made.x : { laser: -61, fock: -61, entangled: -61, emitter: -61, sld: -61, mirror: 12, retro: 10, collimator: -13, block: 8 }[c.type] ?? (catalog[c.type].group === 'Detectors' ? 25 : 0);
        post.position.x = x; root.add(tilt, post);
        root.traverse(o => { o.userData.id = c.id; });
        it = { root, tilt, post, legs, sig, under: made?.under, ghost: c.id === ghost }; this.items.set(c.id, it);
        if (this.animate && (c.id === ghost || isNew || dropped)) fresh.push(it);
      }
      if (!(this.gizmo.dragging && this.selected === c.id)) {
        it.root.position.set(...c.pos); it.root.rotation.set(0, 0, c.yaw * D2R);
      }
      it.tilt.rotation.y = -c.pitch * D2R;
      const under = it.under ?? { retro: 40, laser: 20, fock: 20, entangled: 20, emitter: 20, sld: 20 }[c.type] ?? (catalog[c.type].group === 'Detectors' ? 20 : catalog[c.type].group === 'Fibre optics' ? 8 : 17);
      const len = Math.max(c.pos[2] - under, 0.01);
      it.post.visible = len > 8;
      for (const { children: [rod, foot] } of it.legs) { // the post group also holds its drawing
        rod.scale.y = len; rod.position.z = -under - len / 2;
        if (foot.isMesh) foot.position.z = -c.pos[2] + 3.5;
        else { foot.position.z = -c.pos[2]; foot.scale.z = Math.min(1, len / 40); } // a low part gets a shorter holder
      }
    }
    for (const [id, it] of this.items) if (!seen.has(id)) { this._remove(it); this.items.delete(id); }
    this.scene.updateMatrixWorld();
    const stagger = Math.min(0.25, 2 / fresh.length); // a whole setup is on the table within a few seconds
    fresh.forEach((it, i) => this._draft(it, it.ghost, it.ghost ? 0 : i * stagger));
    this._fibers(scene, catalog);
    this.select(this.selected);
  }

  _fibers(scene, catalog) {
    this.cables.children.forEach(dispose); this.cables.clear();
    const comp = Object.fromEntries(scene.components.map(c => [c.id, c]));
    for (const f of scene.fibers) {
      const ends = [f.a, f.b].map(([id, i]) => {
        const q = catalog[comp[id].type].ports[i], m = this.items.get(id).tilt;
        const p = m.localToWorld(new THREE.Vector3(...q)), d = portDir(q).transformDirection(m.matrixWorld);
        return { p, d };
      });
      const [a, b] = ends, gap = a.p.distanceTo(b.p), reach = Math.min(70, 25 + gap / 5);
      const pts = [a.p, a.p.clone().addScaledVector(a.d, reach * 0.5), a.p.clone().addScaledVector(a.d, reach)];
      const mid = a.p.clone().add(b.p).multiplyScalar(0.5); mid.z = 7;
      const side = new THREE.Vector3(-(b.p.y - a.p.y), b.p.x - a.p.x, 0).normalize();
      const turns = Math.min(5, Math.max(0, Math.round(((f.params.length_m ?? 1) * 1000 - gap) / 420))); // spare length lies coiled on the table
      if (turns) {
        const R = 32, u = b.p.clone().sub(a.p).setZ(0).normalize();
        mid.addScaledVector(side, R * (hash(f.id) % 2 ? 1 : -1)); const s = hash(f.id) % 2 ? -1 : 1;
        for (let i = 0; i <= turns * 12; i++) { const t = i / 12 * 2 * Math.PI; pts.push(mid.clone().addScaledVector(u, R * Math.sin(t)).addScaledVector(side, s * R * Math.cos(t)).setZ(5 + i * 0.35)); }
      } else if (gap > 160) pts.push(mid);
      pts.push(b.p.clone().addScaledVector(b.d, reach), b.p.clone().addScaledVector(b.d, reach * 0.5), b.p);
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const o = mesh(new THREE.TubeGeometry(curve, pts.length * 8, 1.5, 8), paint((f.params.kind || 'Pol')[0] === 'S' ? '#e9c21b' : '#2f78c4')); // jackets: yellow single-mode, blue PM
      o.userData.id = f.id; o.userData.fiber = true; this.cables.add(o);
    }
  }

  setBeams(beams) {
    this.beams.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); }); this.beams.clear();
    this.beamList = beams;
    for (const b of beams) {
      const a = new THREE.Vector3(...b.a), d = new THREE.Vector3(...b.b).sub(a), L = d.length(); if (L < 0.01) continue;
      const strength = Math.min(1, Math.max(0.1, (Math.log10(b.flux) + 1) / 9)); // 0.1/s to 10^8/s and up, on a log scale
      const c = beamColor(b.nm), clip = w => Math.min(Math.max(w, 0.45), 8), lit = !this.bright;
      const solid = lit && strength > 0.55; // a solid core shows through glass, and brighter than white it glows
      const haze = { transparent: true, depthWrite: false, blending: lit ? THREE.AdditiveBlending : THREE.NormalBlending };
      for (const [k, color, how] of [
        [1, c.clone().multiplyScalar(lit ? 0.8 + 4.5 * strength : 1), solid ? {} : { ...haze, opacity: 0.35 + 0.6 * strength }],
        [2.4, c, { ...haze, opacity: 0.22 * strength }]]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(clip(b.w[1]) * k, clip(b.w[0]) * k, L, 12, 1, true), new THREE.MeshBasicMaterial({ color, toneMapped: false, ...how }));
        t.position.copy(a).addScaledVector(d, 0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
        t.userData.beam = b; this.beams.add(t);
      }
    }
    this.draw();
  }

  // ---- selection and manipulation
  select(id) {
    this.selected = id;
    const it = this.items.get(id);
    this.halo.visible = !!it;
    if (it) { this.halo.position.set(it.root.position.x, it.root.position.y, 0.6); if (this.gizmo.object !== it.root) this.gizmo.attach(it.root); } else this.gizmo.detach();
    this.cables.children.forEach(o => { o.scale.setScalar(1); o.material = o.userData.id === id ? paint('#ffb000') : o.userData.jacket ||= o.material; });
    this.draw();
  }

  mode(m) {
    this.gizmo.setMode(m); this.gizmo.showX = this.gizmo.showY = m === 'translate'; this.gizmo.showZ = true;
    this.gizmo.setRotationSnap(5 * D2R); this.draw();
  }

  setSnap(s) { this.snap = s; this.gizmo.setTranslationSnap(s || null); }

  _report(done) {
    const it = this.items.get(this.selected); if (!it) return;
    const p = it.root.position;
    this.halo.position.set(p.x, p.y, 0.6);
    this.on.move(this.selected, { pos: [p.x, p.y, Math.max(p.z, 8)].map(v => Math.round(v * 1000) / 1000), yaw: Math.round(Math.atan2(Math.sin(it.root.rotation.z), Math.cos(it.root.rotation.z)) / D2R * 1000) / 1000 }, done);
  }

  _cast(e, groups) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
    return groups ? this.ray.intersectObjects(groups, true) : null;
  }
  _plane(e, z) {
    this._cast(e); const v = new THREE.Vector3();
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), v) ? v : null;
  }
  // a port wins over the body of its own component, which can hide it from this viewpoint
  _pick(e, groups = [this.parts, this.cables]) {
    const hits = this._cast(e, groups), first = hits[0];
    return first && (hits.find(q => q.object.userData.port !== undefined && q.object.userData.id === first.object.userData.id) || first);
  }
  _grid(v) { return this.snap ? Math.round(v / this.snap) * this.snap : v; }

  _pointer() {
    const el = this.renderer.domElement; let drag = null, down = null;
    el.addEventListener('pointerdown', e => {
      if (e.button || this.gizmo.axis) return;
      down = [e.clientX, e.clientY];
      if (this.placing) return;
      const hit = this._pick(e); if (!hit || hit.object.userData.fiber || hit.object.userData.port !== undefined) return;
      const id = hit.object.userData.id, it = this.items.get(id), p = this._plane(e, hit.point.z); if (!p) return;
      drag = { id, z: hit.point.z, dx: it.root.position.x - p.x, dy: it.root.position.y - p.y, moved: false };
      this.controls.enabled = false;
    }, true);
    addEventListener('pointermove', e => {
      if (this.placing) { const p = this._plane(e, 100); if (p && e.target === el) this.on.place(this._grid(p.x), this._grid(p.y), false); return; }
      if (drag) {
        if (!drag.moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) return;
        if (!drag.moved) { drag.moved = true; this.on.select(drag.id); }
        const p = this._plane(e, drag.z), it = this.items.get(drag.id); if (!p || !it) return;
        const lim = (v, m) => Math.min(Math.max(v, -m), m);
        const x = lim(this._grid(p.x + drag.dx), TABLE.w / 2), y = lim(this._grid(p.y + drag.dy), TABLE.d / 2);
        if (x !== it.root.position.x || y !== it.root.position.y) { it.root.position.set(x, y, it.root.position.z); this._report(false); }
        return;
      }
      if (e.target !== el || e.buttons) return;
      const h = this._pick(e, [this.parts, this.cables, this.beams])?.object.userData;
      el.style.cursor = h?.port !== undefined ? 'crosshair' : h?.id ? 'grab' : '';
      this.on.hover(h || null, e);
    });
    addEventListener('pointerup', e => {
      const click = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5;
      if (drag) { this.controls.enabled = true; if (drag.moved) this._report(true); }
      const moved = drag?.moved; drag = null;
      if (click && !moved && e.target === el) {
        if (this.placing) { const p = this._plane(e, 100); if (p) this.on.place(this._grid(p.x), this._grid(p.y), true); }
        else { const h = this._pick(e)?.object.userData; if (h?.port !== undefined) this.on.port(h.id, h.port); else this.on.select(h?.id ?? null); }
      }
      down = null;
    });
    el.addEventListener('pointerleave', () => this.on.hover(null));
  }

  // ---- readings floating above the detectors
  setLabels(list) {
    this.labels?.forEach(l => l.el.remove());
    this.labels = list.map(({ id, lines, bad }) => {
      const el = document.createElement('div'); el.className = bad ? 'flag bad' : 'flag';
      lines.forEach((t, i) => { const d = document.createElement(i ? 'b' : 'span'); d.textContent = t; el.append(d); });
      this.el.append(el); return { id, el };
    });
    this._labels();
  }
  // ---- mode names on the beams, for the equations
  setModes(list) {
    this.modeTags?.forEach(q => q.el.remove());
    this.modeTags = list.map(({ name, pos }) => {
      const el = document.createElement('div'); el.className = 'flag'; el.textContent = name;
      this.el.append(el); return { pos, el };
    });
    this._labels();
  }
  _labels() {
    for (const { pos, el } of this.modeTags || []) {
      const v = new THREE.Vector3(...pos).project(this.camera);
      el.hidden = v.z > 1; el.style.transform = `translate(-50%,-50%) translate(${(v.x + 1) / 2 * this.el.clientWidth}px,${(1 - v.y) / 2 * this.el.clientHeight}px)`;
    }
    for (const { id, el } of this.labels || []) {
      const it = this.items.get(id); if (!it) { el.hidden = true; continue; }
      const v = it.post.getWorldPosition(new THREE.Vector3()); v.z += 34; v.project(this.camera);
      el.hidden = v.z > 1; el.style.transform = `translate(-50%,-100%) translate(${(v.x + 1) / 2 * this.el.clientWidth}px,${(1 - v.y) / 2 * this.el.clientHeight}px)`;
    }
  }
}

const hash = t => [...String(t)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
const portDir = q => Math.abs(q[0]) >= Math.abs(q[1]) ? new THREE.Vector3(Math.sign(q[0]), 0, 0) : new THREE.Vector3(0, Math.sign(q[1]), 0);
const dispose = o => o.traverse(m => {
  if (m.userData.own) { m.material.map.dispose(); m.material.dispose(); }
  if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); // model geometry is used again
});
