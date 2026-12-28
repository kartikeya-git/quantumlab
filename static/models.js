// The Blender-built parts (tools/build_models.py), their materials, the optical table and the line drawing.
import * as THREE from 'three';

const std = (color, metalness, roughness, more) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
export const M = {
  black: std('#2b3035', 0.75, 0.42), steel: std('#c9cfd5', 1, 0.22), brass: std('#c9a04a', 1, 0.28),
  blue: std('#1f4866', 0.55, 0.32), mirror: std('#f1f6fa', 1, 0.02), dark: std('#07090a', 0.2, 0.75),
  rubber: std('#131517', 0, 0.62), nylon: std('#e8e4d8', 0, 0.5), label: std('#d5d9dc', 0.1, 0.55),
  ink: std('#101214', 0, 0.7), warn: std('#f2c417', 0.05, 0.5), sensor: std('#24324a', 0.9, 0.12),
  led: std('#3a2a10', 0.1, 0.3, { emissive: new THREE.Color('#ffa531'), emissiveIntensity: 3 }),
  lamp: std('#1d3327', 0.1, 0.2, { emissive: new THREE.Color('#3cff94'), emissiveIntensity: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#e4f6ff', metalness: 0, roughness: 0.015, transmission: 0.96, thickness: 24, ior: 1.52 }),
  coat: std('#9fdcff', 0.9, 0.08, { transparent: true, opacity: 0.34 }),
};

/** Reads a model file into {name: {meshes, lines}}. Geometry is shared by every copy of a part. */
export async function loadModels(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer(), n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const f32 = ([at, len]) => new Float32Array(buf, 4 + n + at, len), u32 = ([at, len]) => new Uint32Array(buf, 4 + n + at, len);
  return Object.fromEntries(Object.entries(head).map(([name, p]) => [name, {
    lines: f32(p.lines),
    meshes: p.meshes.map(m => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(f32(m.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(f32(m.nrm), 3));
      g.setIndex(new THREE.BufferAttribute(u32(m.idx), 1));
      g.userData.shared = true;
      return { ...m, geometry: g };
    }),
  }]));
}

export function texture(w, h, paint, color = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  paint(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Brushed black anodising with a countersunk hole at every multiple of 25 mm. */
export function tableTop(w, d) {
  const radial = (g, stops) => {
    const r = stops.at(-1)[0], f = g.createRadialGradient(128, 128, 0, 128, 128, r);
    for (const [at, c] of stops) f.addColorStop(at / r, c);
    g.fillStyle = f; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill();
  };
  const face = texture(256, 256, g => {
    g.fillStyle = '#383e44'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${Math.random() * 0.06})`; g.fillRect(Math.random() * 256 - 40, Math.random() * 256, 90, 1); }
    radial(g, [[0, '#050607'], [24, '#050607'], [26, '#8b949c'], [33, '#4a5158'], [35, '#383e44']]);
  });
  const height = texture(256, 256, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    radial(g, [[0, '#000'], [24, '#000'], [35, '#fff']]);
  }, false);
  for (const t of [face, height]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 25, d / 25); t.offset.set(0.5, 0.5); }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: face, bumpMap: height, bumpScale: 3, metalness: 0.65, roughness: 0.46 }));
  top.receiveShadow = true;
  return top;
}

// ---- the line drawing: each segment grows from one end, lowest first
const lineMat = bright => new THREE.ShaderMaterial({
  uniforms: {
    draw: { value: 0 }, alpha: { value: 1 },
    tip: { value: bright ? new THREE.Vector3(0.0, 0.12, 0.35) : new THREE.Vector3(3.2, 3.6, 4.0) }, // over 1 glows
    ink: { value: bright ? new THREE.Vector3(0.01, 0.05, 0.12) : new THREE.Vector3(0.28, 0.55, 0.85) },
  },
  vertexShader: `attribute vec3 from; attribute float delay; uniform float draw; varying float k;
    void main() { k = clamp((draw - delay) / 0.22, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(from, position, k), 1.0); }`,
  fragmentShader: `uniform float alpha; uniform vec3 tip, ink; varying float k;
    void main() { if (k <= 0.0) discard; gl_FragColor = vec4(mix(tip, ink, smoothstep(0.55, 1.0, k)), alpha); }`,
  transparent: true, depthWrite: false,
});

/** segments: flat x,y,z pairs. Heights from lo to hi set the drawing order. */
export function drawing(segments, lo, hi, bright = false) {
  const n = segments.length / 3, from = new Float32Array(n * 3), delay = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const a = i * 3, z = Math.min(segments[a + 2], segments[a + 5]);
    from.set([segments[a], segments[a + 1], segments[a + 2]], a); from.set([segments[a], segments[a + 1], segments[a + 2]], a + 3);
    delay[i] = delay[i + 1] = Math.min(1, Math.max(0, (z - lo) / (hi - lo))) * 0.74 + ((i / 2) % 7) * 0.005;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
  g.setAttribute('from', new THREE.BufferAttribute(from, 3));
  g.setAttribute('delay', new THREE.BufferAttribute(delay, 1));
  const o = new THREE.LineSegments(g, lineMat(bright));
  o.frustumCulled = false;
  o.raycast = () => {}; // a drawing is never picked
  return o;
}
