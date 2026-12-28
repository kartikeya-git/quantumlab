// Shared Blender models.bin loader, PBR material library, optical breadboard textures, and wavelength color physics.
import * as THREE from 'three';

const std = (color: string, metalness: number, roughness: number, more?: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });

export const MATS: Record<string, THREE.Material> = {
  black: new THREE.MeshPhysicalMaterial({ color: '#242930', metalness: 0.78, roughness: 0.36, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
  steel: new THREE.MeshPhysicalMaterial({ color: '#d4dbe2', metalness: 0.96, roughness: 0.19, clearcoat: 0.2, clearcoatRoughness: 0.25 }),
  brass: new THREE.MeshPhysicalMaterial({ color: '#d4ab4e', metalness: 0.96, roughness: 0.22, clearcoat: 0.22, clearcoatRoughness: 0.25 }),
  blue: new THREE.MeshPhysicalMaterial({ color: '#1f5378', metalness: 0.65, roughness: 0.26, clearcoat: 0.35, clearcoatRoughness: 0.22 }),
  mirror: new THREE.MeshPhysicalMaterial({ color: '#f3f8fc', metalness: 1.0, roughness: 0.015, clearcoat: 0.85, clearcoatRoughness: 0.04 }),
  dark: std('#0a0c10', 0.28, 0.72),
  rubber: std('#15181c', 0.04, 0.66),
  nylon: std('#eae6dc', 0.02, 0.45),
  label: std('#dde2e7', 0.14, 0.48),
  ink: std('#0f1115', 0.05, 0.65),
  warn: std('#f5c524', 0.08, 0.42),
  sensor: new THREE.MeshPhysicalMaterial({ color: '#243a5e', metalness: 0.92, roughness: 0.08, iridescence: 0.65, iridescenceIOR: 1.5, clearcoat: 0.8 }),
  led: std('#3a2a10', 0.1, 0.25, { emissive: new THREE.Color('#ffaa38'), emissiveIntensity: 3.4 }),
  lamp: std('#1d3327', 0.1, 0.18, { emissive: new THREE.Color('#3cff94'), emissiveIntensity: 1.4 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#d8f1ff',
    metalness: 0.02,
    roughness: 0.02,
    transmission: 0.88,
    thickness: 24,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.62,
  }),
  coat: new THREE.MeshPhysicalMaterial({
    color: '#8fd8ff',
    metalness: 0.88,
    roughness: 0.06,
    iridescence: 0.85,
    iridescenceIOR: 1.38,
    transparent: true,
    opacity: 0.42,
  }),
};

export interface ModelPartMesh {
  mat: string;
  at: [number, number, number];
  tag?: string;
  axis?: string;
  geometry: THREE.BufferGeometry;
}

export interface LoadedModel {
  lines: Float32Array;
  meshes: ModelPartMesh[];
}

export type ModelBank = Record<string, LoadedModel>;

let cachedBank: Promise<ModelBank> | null = null;

export function loadModelBank(url = '/models.bin'): Promise<ModelBank> {
  if (cachedBank) return cachedBank;
  cachedBank = fetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const buf = await res.arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Record<
      string,
      { lines: [number, number]; meshes: Array<{ mat: string; at: [number, number, number]; tag?: string; axis?: string; pos: [number, number]; nrm: [number, number]; idx: [number, number] }> }
    >;
    const f32 = ([at, len]: [number, number]) => new Float32Array(buf, 4 + n + at, len);
    const u32 = ([at, len]: [number, number]) => new Uint32Array(buf, 4 + n + at, len);
    const bank: ModelBank = {};
    for (const [name, p] of Object.entries(head)) {
      bank[name] = {
        lines: f32(p.lines),
        meshes: p.meshes.map((m) => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(f32(m.pos), 3));
          g.setAttribute('normal', new THREE.BufferAttribute(f32(m.nrm), 3));
          g.setIndex(new THREE.BufferAttribute(u32(m.idx), 1));
          return { mat: m.mat, at: m.at, tag: m.tag, axis: m.axis, geometry: g };
        }),
      };
    }
    return bank;
  });
  return cachedBank;
}

export function beamColor(nm: number): THREE.Color {
  const c = new THREE.Color();
  if (nm < 380) return c.set('#9a6bff');
  if (nm > 1000) return c.set('#d0508a');
  if (nm > 700) return c.set('#ff3b4e');
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = ((440 - nm) / 60) * 0.75; b = 1; g = 0.12; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = (510 - nm) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = (645 - nm) / 65; }
  else r = 1;
  return c.setRGB(r, g, b, THREE.SRGBColorSpace);
}

export function makeCanvasTexture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  paint(ctx);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function createTableTextures(w: number, d: number) {
  const radial = (g: CanvasRenderingContext2D, stops: [number, string][]) => {
    const r = stops[stops.length - 1][0];
    const f = g.createRadialGradient(128, 128, 0, 128, 128, r);
    for (const [at, col] of stops) f.addColorStop(at / r, col);
    g.fillStyle = f;
    g.beginPath();
    g.arc(128, 128, r, 0, Math.PI * 2);
    g.fill();
  };
  const map = makeCanvasTexture(256, 256, (g) => {
    g.fillStyle = '#333940';
    g.fillRect(0, 0, 256, 256);
    // Fine anisotropic brushed-steel grain
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${Math.random() * 0.048})`;
      g.fillRect(Math.random() * 256 - 40, Math.random() * 256, 110, 1);
    }
    // Precision hairline 25mm breadboard scribe groove
    g.strokeStyle = 'rgba(255,255,255,0.035)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 0.5); g.lineTo(256, 0.5);
    g.moveTo(0.5, 0); g.lineTo(0.5, 256);
    g.stroke();
    // Countersunk M6 tapped socket with bright machined chamfer bevel + dark internal threads
    radial(g, [
      [0, '#040507'],
      [18, '#080a0e'],
      [22, '#1d2228'],
      [25, '#9ea8b2'],
      [29, '#626b74'],
      [35, '#3b424a'],
      [39, '#333940'],
    ]);
  });
  const bump = makeCanvasTexture(256, 256, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 256, 256);
    radial(g, [[0, '#000'], [22, '#000'], [27, '#888'], [36, '#fff']]);
  }, false);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(w / 25, d / 25);
    t.offset.set(0.5, 0.5);
  }
  return { map, bump };
}

export function createBlockGridTexture(w: number, d: number, isDark: boolean) {
  const map = makeCanvasTexture(256, 256, (g) => {
    g.fillStyle = isDark ? '#12161E' : '#EDF0F6';
    g.fillRect(0, 0, 256, 256);
    // 25mm minor grid lines (4 subdivisions inside a 100mm tile)
    g.strokeStyle = isDark ? 'rgba(130, 165, 220, 0.09)' : 'rgba(28, 36, 56, 0.08)';
    g.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = i * 64 + 0.5;
      g.beginPath();
      g.moveTo(p, 0); g.lineTo(p, 256);
      g.moveTo(0, p); g.lineTo(256, p);
      g.stroke();
    }
    // 100mm major grid lines
    g.strokeStyle = isDark ? 'rgba(130, 175, 245, 0.22)' : 'rgba(28, 42, 74, 0.18)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0.75, 0); g.lineTo(0.75, 256);
    g.moveTo(0, 0.75); g.lineTo(256, 0.75);
    g.stroke();
    // Subtle precision crosshairs at major intersections
    g.fillStyle = isDark ? 'rgba(120, 180, 255, 0.45)' : 'rgba(43, 108, 217, 0.35)';
    g.fillRect(0, 0, 5, 5);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(w / 100, d / 100);
  map.offset.set(0.5, 0.5);
  return map;
}

export function createAoTexture() {
  return makeCanvasTexture(128, 128, (g) => {
    const rad = g.createRadialGradient(64, 64, 10, 64, 64, 60);
    rad.addColorStop(0, 'rgba(0,0,0,0.68)');
    rad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 128, 128);
  });
}

export function createFlareTexture() {
  return makeCanvasTexture(128, 128, (g) => {
    const rad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rad.addColorStop(0, 'rgba(255,255,255,1)');
    rad.addColorStop(0.16, 'rgba(255,245,245,0.94)');
    rad.addColorStop(0.36, 'rgba(255,190,195,0.52)');
    rad.addColorStop(0.65, 'rgba(255,110,130,0.14)');
    rad.addColorStop(1, 'rgba(255,80,100,0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 128, 128);
    // Subtle optical diffraction cross-glint
    g.globalCompositeOperation = 'lighter';
    const h = g.createLinearGradient(8, 64, 120, 64);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,0.34)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h;
    g.fillRect(8, 62.5, 112, 3);
    const v = g.createLinearGradient(64, 16, 64, 112);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(62.5, 16, 3, 96);
  });
}

export interface ModelSpec {
  under: number;
  x: number;
  legs: number[];
  turn: number;
  flipZ?: boolean;
}

export const MODELLED_SPECS: Record<string, ModelSpec> = {
  // Sources
  laser: { under: 22, x: -61, legs: [-42, 42], turn: -90 },
  emitter: { under: 21, x: -58, legs: [-34, 34], turn: -90 },
  sld: { under: 21, x: -58, legs: [-34, 34], turn: -90 },
  fock: { under: 21, x: -58, legs: [-34, 34], turn: -90 },
  entangled: { under: 21, x: -58, legs: [-34, 34], turn: -90 },
  spdc: { under: 18, x: 0, legs: [0], turn: 0 },
  shg: { under: 18, x: 0, legs: [0], turn: 0 },
  // Mirrors & splitters
  mirror: { under: 29, x: 0, legs: [0], turn: 0, flipZ: true },
  coupler: { under: 20, x: 0, legs: [0], turn: 0 },
  retro: { under: 32, x: 10, legs: [-26, 26], turn: 0 },
  bs: { under: 20, x: 0, legs: [0], turn: 0 },
  pbs: { under: 20, x: 0, legs: [0], turn: 0 },
  dichroic: { under: 20, x: 0, legs: [0], turn: 0 },
  grating: { under: 20, x: 10, legs: [0], turn: 0 },
  // Polarisation
  hwp: { under: 20, x: 0, legs: [0], turn: 0 },
  qwp: { under: 20, x: 0, legs: [0], turn: 0 },
  polarizer: { under: 20, x: 0, legs: [0], turn: 0 },
  pockels: { under: 20, x: 0, legs: [0], turn: 0 },
  faraday: { under: 20, x: 0, legs: [0], turn: 0 },
  isolator: { under: 20, x: 0, legs: [0], turn: 0 },
  birefringent: { under: 20, x: 0, legs: [0], turn: 0 },
  displacer: { under: 17, x: 0, legs: [0], turn: 0 },
  // Lenses & filters
  lens: { under: 20, x: 0, legs: [0], turn: 0 },
  iris: { under: 20, x: 0, legs: [0], turn: 0 },
  slit: { under: 20, x: 0, legs: [0], turn: 0 },
  nd: { under: 20, x: 0, legs: [0], turn: 0 },
  bandpass: { under: 20, x: 0, legs: [0], turn: 0 },
  phase: { under: 18, x: 0, legs: [0], turn: 0 },
  plate: { under: 20, x: 0, legs: [0], turn: 0 },
  block: { under: 17, x: 11, legs: [0], turn: 0 },
  // Beam modes
  spiral: { under: 20, x: 0, legs: [0], turn: 0 },
  slm: { under: 22, x: 2, legs: [0], turn: 0 },
  qplate: { under: 20, x: 0, legs: [0], turn: 0 },
  cylens: { under: 20, x: 0, legs: [0], turn: 0 },
  modeconv: { under: 20, x: 0, legs: [0], turn: 0 },
  modefilter: { under: 20, x: 0, legs: [0], turn: 0 },
  // Fibre optics
  collimator: { under: 10, x: -13, legs: [0], turn: 0 },
  fbs: { under: 8, x: 0, legs: [0], turn: 0 },
  fpc: { under: 13, x: 0, legs: [-30, 30], turn: 0 },
  fatt: { under: 7, x: 0, legs: [0], turn: 0 },
  fcirc: { under: 8, x: 0, legs: [0], turn: 0 },
  // Detectors
  spad: { under: 21, x: 17, legs: [0], turn: 0 },
  powermeter: { under: 21, x: 17, legs: [0], turn: 0 },
  camera: { under: 21, x: 17, legs: [0], turn: 0 },
  spectrometer: { under: 21, x: 17, legs: [0], turn: 0 },
  polarimeter: { under: 21, x: 17, legs: [0], turn: 0 },
  bhd: { under: 21, x: 20, legs: [0], turn: 0 },
};

export function fmtRate(r?: number): string {
  if (r === undefined || !Number.isFinite(r)) return '—';
  if (r >= 1e6) return `${(r / 1e6).toFixed(2)} M/s`;
  if (r >= 1e3) return `${(r / 1e3).toFixed(1)} k/s`;
  return `${Math.round(r)} /s`;
}

export function fmtPower(w?: number): string {
  if (w === undefined || !Number.isFinite(w)) return '—';
  if (w >= 1) return `${w.toFixed(2)} W`;
  if (w >= 1e-3) return `${(w * 1e3).toFixed(2)} mW`;
  if (w >= 1e-6) return `${(w * 1e6).toFixed(2)} µW`;
  if (w >= 1e-9) return `${(w * 1e9).toFixed(2)} nW`;
  return `${(w * 1e12).toFixed(2)} pW`;
}
