// Prototype of "drawn, then built" (UI_PLAN.md, section 8). Not part of the app. Millimetres, z is up.
// Part models come from tools/build_models.py (Blender).
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { beamColor } from './view3d.js';
import { Glow } from './glow.js';
import { M, loadModels, texture, tableTop, drawing } from './models.js';

const Z = 75;                 // beam height
const SPEED = 220;            // mm of beam per animation second
const C = 299.792458;         // mm per ns
const RED = beamColor(633);

const renderer = new THREE.WebGLRenderer();   // edges are smoothed in the off-screen target instead
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', 'A laser, a beam splitter, a mirror and two detectors are drawn and built on an optical table, then light runs through them.');
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#12171b');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(32, 1, 5, 6000);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-20, 25, 35);
controls.maxPolarAngle = Math.PI * 0.48;

const sun = new THREE.DirectionalLight('#fff0dd', 2);
sun.position.set(-250, -300, 600);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, far: 1500 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
const rim = new THREE.DirectionalLight('#8fb7ff', 0.5);      // a cool edge light from behind
rim.position.set(350, 420, 220);
scene.add(sun, rim);

// ---- table
{
  const slab = new THREE.Mesh(new THREE.BoxGeometry(750, 500, 30), new THREE.MeshStandardMaterial({ color: '#1c2126', metalness: 0.6, roughness: 0.4 }));
  slab.position.z = -15.2;
  scene.add(tableTop(750, 500), slab);
}

// ---- the models (materials come with them)
const parts_ = await loadModels('prototype-parts.bin').catch(e => { document.querySelector('#say').textContent = `Could not load the part models. ${e.message}`; throw e; });

// ---- drawings
const lines = (segments, top) => drawing(segments, 0, top);

function footprint([x0, y0, x1, y1]) {
  const seg = [], c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  c.forEach((p, i) => {
    const q = c[(i + 1) % 4], n = 12;
    for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) seg.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0.4);
  });
  const o = lines(seg, 1);
  const d = o.geometry.attributes.delay;
  for (let i = 0; i < d.count; i++) d.setX(i, Math.floor(i / 2) / (d.count / 2) * 0.78); // traced round, not all at once
  return o;
}

// A soft dark patch where a part meets the table.
const soft = texture(128, 128, g => { g.filter = 'blur(12px)'; g.fillStyle = '#000'; g.fillRect(26, 26, 76, 76); });
function contact([x0, y0, x1, y1]) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 1.55, (y1 - y0) * 1.55), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }));
  o.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.15);
  scene.add(o);
  return o;
}

const AXIS = { z: [0, 0, 1], x: [1, 0, 0], '-x': [-1, 0, 0], y: [0, 1, 0], '-y': [0, -1, 0] };

// ---- a part: its drawing, then its solid rising through a cut plane
function part(name, x, y, yaw, start) {
  const model = parts_[name];
  const group = new THREE.Group();
  group.position.set(x, y, 0);
  group.rotation.z = yaw;
  scene.add(group);
  const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const screws = [], lamps = [], leds = [], solidBox = new THREE.Box3(), all = new THREE.Box3();
  for (const m of model.meshes) {
    const mat = M[m.mat].clone();
    mat.clippingPlanes = [cut]; mat.clipShadows = true;
    mat.side = THREE.DoubleSide; // so the cut face is not hollow
    const o = new THREE.Mesh(m.geometry, mat);
    o.position.set(...m.at);
    o.castShadow = !mat.transparent && m.mat !== 'glass'; o.receiveShadow = true;
    group.add(o);
    if (m.tag === 'screw') screws.push({ o, rest: o.position.clone(), dir: new THREE.Vector3(...AXIS[m.axis]) });
    if (m.tag === 'lamp') lamps.push(mat);
    if (m.mat === 'led') leds.push(mat);
  }
  group.updateMatrixWorld(true);
  for (const o of group.children) {
    all.expandByObject(o);
    if (o.material.color.getHex() !== M.rubber.color.getHex()) solidBox.expandByObject(o); // cables run far off
  }
  const seg = [], v = new THREE.Vector3();
  for (let i = 0; i < model.lines.length; i += 3) seg.push(...v.fromArray(model.lines, i).applyMatrix4(group.matrixWorld).toArray());
  const bounds = [solidBox.min.x - 5, solidBox.min.y - 5, solidBox.max.x + 5, solidBox.max.y + 5];
  const drawing = lines(seg, all.max.z), foot = footprint(bounds), shade = contact(bounds);
  scene.add(drawing, foot);
  return { name, group, cut, drawing, foot, shade, screws, lamps, leds, start, top: all.max.z };
}

const parts = [
  part('laser', -175, -45, 0, 0),
  part('beam splitter', 0, -45, 0, 1.7),
  part('mirror', 0, 105, -Math.PI / 4, 3.4),
  part('detector A', 225, -45, 0, 5.1),
  part('detector B', 225, 105, 0, 5.8),
];

// ---- light: each stretch starts when the front has covered the distance before it
const LIGHT = 8.2;            // second at which the laser fires
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const leg = (a, b, before, power) => {
  const from = new THREE.Vector3(...a, Z), dir = new THREE.Vector3(...b, Z).sub(from), len = dir.length();
  dir.normalize();
  const g = new THREE.Group();
  for (const [r, gain, o] of [[0.8, 7, 1], [2.6, 0.7, 0.3], [6, 0.35, 0.1]]) {   // hot core, soft haze
    const geo = new THREE.CylinderGeometry(r, r, 1, 16, 1, true);
    geo.translate(0, 0.5, 0);
    // the core is solid so that it shows through the glass cube; the haze is added on top
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(gain * (0.5 + 0.5 * power)), ...(o < 1 ? { opacity: o, ...add } : {}) })));
  }
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4, 3), ...add }));
  scene.add(g, head);
  return { g, head, from, dir, len, before };
};
const toSplitter = 175 - 3.5, up = 150, across = 222;
const legs = [
  leg([-171.5, -45], [0, -45], 0, 1),
  leg([0, -45], [222, -45], toSplitter, 0.5),
  leg([0, -45], [0, 105], toSplitter, 0.5),
  leg([0, 105], [222, 105], toSplitter + up, 0.5),
];
const pathA = toSplitter + across, pathB = toSplitter + up + across;
const END = LIGHT + pathB / SPEED + 1.5;
// red light thrown onto the parts the beam strikes
const hits = [[[-4, -55], toSplitter], [[-4, 100], toSplitter + up], [[214, -55], pathA], [[214, 96], pathB]].map(([[x, y], at]) => {
  const light = new THREE.PointLight(RED, 0, 110, 1.4);
  light.position.set(x, y, Z + 4);
  scene.add(light);
  return { light, at };
});

const glow = new Glow(renderer);

// ---- one function of time draws every frame, so the slider can scrub it
const clamp = v => Math.min(1, Math.max(0, v));
const ease = v => v * v * (3 - 2 * v);
const say = document.querySelector('#say'), read = document.querySelector('#read');

function pose(t) {
  const front = (t - LIGHT) * SPEED;
  for (const p of parts) {
    const u = t - p.start;
    p.group.visible = u > 0.95;
    p.foot.material.uniforms.draw.value = clamp(u / 0.6);
    p.foot.material.uniforms.alpha.value = 0.8 * (1 - clamp((u - 2.2) / 0.5));
    p.foot.visible = p.foot.material.uniforms.alpha.value > 0;
    p.drawing.material.uniforms.draw.value = clamp((u - 0.3) / 1.2);
    p.drawing.material.uniforms.alpha.value = 1 - 0.97 * ease(clamp((u - 1.9) / 0.7));
    p.drawing.visible = u > 0.3;
    p.cut.constant = ease(clamp((u - 0.95) / 0.95)) * (p.top + 12);
    p.shade.material.opacity = 0.62 * ease(clamp((u - 0.95) / 0.95));
    for (const { o, rest, dir } of p.screws) {
      const left = 1 - ease(clamp((u - 1.75) / 0.55));
      o.position.copy(rest).addScaledVector(dir, 14 * left); // backs out along the way it faces
      o.quaternion.setFromAxisAngle(dir, left * 9);
      o.visible = u > 1.75;
    }
    for (const m of p.leds) m.emissiveIntensity = front > -120 ? 4 : 0;
  }
  for (const l of legs) {
    const n = Math.min(l.len, Math.max(0, front - l.before));
    l.g.visible = n > 0;
    l.g.scale.y = n || 1;
    l.head.visible = n > 0 && n < l.len;
    l.head.position.copy(l.from).addScaledVector(l.dir, n);
  }
  for (const h of hits) h.light.intensity = front > h.at ? 260 : 0;
  for (const [p, path] of [[parts[3], pathA], [parts[4], pathB]]) {
    const since = front - path;
    for (const m of p.lamps) m.emissiveIntensity = since < 0 ? 0 : 1.1 + 2.5 * Math.exp(-since / 60);
  }
  const building = parts.filter(p => t >= p.start && t < p.start + 2.3).at(-1);
  const text = front > pathB ? 'Both detectors lit. The reflected path is 150 mm longer, so B lit later.'
    : front > pathA ? 'Detector A lit first'
    : front > toSplitter ? 'The splitter sends half each way'
    : front > 0 ? 'The laser fires'
    : building ? `Placing the ${building.name}` : 'Ready';
  if (say.textContent !== text) say.textContent = text;
  read.textContent = front > 0 ? `light time ${(Math.min(front, pathB) / C).toFixed(2)} ns, slowed about 1.4 billion times` : '';
}

// ---- playing
const slider = document.querySelector('#time'), play = document.querySelector('#play');
slider.max = END.toFixed(2);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let t = still ? END : 0, playing = !still, last = null, pending = false;

function draw() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(now => {
    pending = false;
    if (playing && last !== null) t = Math.min(END, t + Math.min(0.1, (now - last) / 1000));
    last = now;
    pose(t);
    slider.value = t;
    glow.render(scene, camera);
    if (playing && t >= END) setPlaying(false);
    if (playing) draw();
  });
}
function setPlaying(on) {
  playing = on; last = null;
  play.textContent = on ? 'Pause' : 'Play';
  draw();
}
play.onclick = () => { if (!playing && t >= END) t = 0; setPlaying(!playing); };
document.querySelector('#replay').onclick = () => { t = 0; setPlaying(true); };
slider.oninput = () => { t = Number(slider.value); setPlaying(false); };
controls.addEventListener('change', draw);
addEventListener('resize', size);
let shape = { w: 0, h: 0 };
// Far enough to hold the whole layout; a tall window looks more along the table so its length recedes.
function frame() {
  const tall = camera.aspect < 1;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max((tall ? 195 : 350) / (tan * camera.aspect), 190 / tan);
  camera.position.set(...(tall ? [-0.74, -0.4, 0.54] : [-0.32, -0.76, 0.56])).normalize().multiplyScalar(dist).add(controls.target);
  controls.update();
}
function size() {
  renderer.setSize(innerWidth, innerHeight);
  glow.setSize();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (innerHeight !== shape.h || innerWidth !== shape.w) frame();
  shape = { w: innerWidth, h: innerHeight };
  draw();
}
size();
const near = new URLSearchParams(location.search).get('view'); // ?view=x,y,z,distance for a close look
if (near) {
  const [x, y, z, d] = near.split(',').map(Number);
  camera.position.sub(controls.target).setLength(d).add(controls.target.set(x, y, z));
  controls.update();
}
setPlaying(playing);
