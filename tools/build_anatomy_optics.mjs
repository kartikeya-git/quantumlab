// Real Anatomy Kit Cutaway Suite for QuantumLab v3 Studio
// Builds 4 interactive, WebGL-animated, lines.mjs-audited optic cutaways (Dark + Paper themes):
//   1. BS / PBS Dielectric Cube        (anatomy-splitter{,-light}.html)
//   2. Waveplate / PZT Phase Shifter   (anatomy-waveplate{,-light}.html)
//   3. SPAD Avalanche Photodiode       (anatomy-spad{,-light}.html)
//   4. BBO SPDC / SHG Crystal Oven     (anatomy-spdc{,-light}.html)
//
// Run: node tools/build_anatomy_optics.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT_DIR = join(ROOT, "static", "mockups");
mkdirSync(OUT_DIR, { recursive: true });

const ANATOMY = join(process.env.USERPROFILE || "", ".agents", "skills", "anatomy");
const imp = (rel) => import(pathToFileURL(join(ANATOMY, rel)).href);
const k = await imp("kit/iso-kit.mjs");
const G = await imp("kit/lathe.mjs");
const T = await imp("kit/tube.mjs");
const { glCamera } = await imp("kit/gl.mjs");
const { kitScript, glScript } = await imp("scripts/inline-kit.mjs");

const WIDTH = 660;
const HEIGHT = 420;
const Z_BEAM = 50;

const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const FADE = (list, style) => k.fadedSvg(list, style);

const SHARED_CSS = `<style>
.ql-wrap { position: relative; }
.ql-stage { position: relative; width: 100%; aspect-ratio: ${WIDTH} / ${HEIGHT}; cursor: ew-resize; touch-action: pan-y; user-select: none; }
.ql-stage svg, .ql-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.ql-stage canvas { pointer-events: none; }
.ql-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 14px 4px; font-size: 11.5px; color: var(--anatomy-ink-2); }
.ql-bar label { display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.ql-bar input[type=range] { width: 110px; accent-color: var(--anatomy-lit); cursor: pointer; }
.ql-seg { display: inline-flex; border: 1px solid var(--anatomy-edge-lo); border-radius: 999px; overflow: hidden; }
.ql-seg button { background: transparent; border: 0; padding: 3px 9px; font: inherit; color: var(--anatomy-ink-2); cursor: pointer; }
.ql-seg button[aria-pressed="true"] { background: color-mix(in srgb, var(--anatomy-lit) 18%, transparent); color: var(--anatomy-ink); font-weight: 600; }
body.embed { margin: 0 !important; padding: 0 !important; background: var(--anatomy-bg) !important; overflow: hidden !important; }
body.embed .iso-figure { margin: 0 !important; padding: 0 !important; max-width: none !important; }
body.embed .iso-plate { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: transparent !important; padding: 6px 8px !important; }
body.embed .iso-plate-head { display: flex; justify-content: space-between; align-items: baseline; padding: 2px 4px 4px !important; gap: 8px; }
body.embed .iso-plate-head h2, body.embed .iso-plate-title { font-size: 12px !important; margin: 0 !important; }
body.embed .iso-plate-fig, body.embed .iso-plate-hint, body.embed .iso-plate-keys, body.embed .iso-plate-caption, body.embed .iso-plate-corners { display: none !important; }
body.embed .ql-bar { padding: 4px 4px 2px; gap: 6px 10px; font-size: 11px; }
</style>`;

// Common optical breadboard baseplate built with real iso-kit solids, feet, tapped holes & spec tag
function breadboardBase(P, tagName, plate = { x: -124, y: -62, w: 248, d: 124, r: 8 }) {
  const PLATE_H = 11;
  const FOOT_H = 4.5;
  const at = (pt) => k.iso(pt, P);
  const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  const out = [`<path class="iso-halo" d="${k.haloOf(plate, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(plate, 18))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 26), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.2, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 26), { tone: "mid" }));
  }
  const seam = k.sideSeam(plate, -5.5, P, 8);
  out.push(S(k.slabOf(plate, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(plate, 5), 0, P), { tone: "lo" }));

  const corners = k.corners(plate, 11);
  out.push(L(corners.map(([x, y]) => k.ring(x, y, 2.4, 0, P, 18)).join(""), { tone: "lo" }));
  out.push(D(corners.map(([x, y]) => at([x, y, 0])), { size: 0.55, tone: "mid" }));

  const holes = [];
  for (let x = plate.x + 24; x <= plate.x + plate.w - 24; x += 25) {
    for (const y of [plate.y + 16, plate.y + plate.d - 22]) holes.push(at([x, y, 0]));
  }
  out.push(D(holes, { size: 0.65, tone: "lo" }));

  // Engraved metric spec plate
  const tag = { x: plate.x + plate.w - 66, y: plate.y + plate.d - 20, w: 54, d: 14, r: 1.5 };
  out.push(S(k.slabOf(tag, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(tag, 1.4), 0.8, P, 3), { tone: "faint" }));
  out.push(k.faceTextSvg(k.topMatrix([tag.x + 27, tag.y + 5.2], 0.8, P, "x"), tagName, { size: 3.0, tone: "hi", anchor: "middle" }));
  out.push(L(k.lineOnTop([tag.x + 7, tag.y + 9.2], [tag.x + 47, tag.y + 9.2], 0.8, P), { tone: "lo", free: true }));
  out.push(D([at([tag.x + 3.2, tag.y + 7, 0.8]), at([tag.x + tag.w - 3.2, tag.y + 7, 0.8])], { size: 0.45 }));
  return out.join("");
}

function makeProj(plate = { x: -124, y: -62, w: 248, d: 124, r: 8 }, az = 40) {
  return k.fitProjection(
    [...k.boxCorners(plate, -16, 0), [plate.x - 10, plate.y, Z_BEAM + 34], [plate.x + plate.w + 10, plate.y + plate.d, Z_BEAM + 34]],
    WIDTH,
    HEIGHT,
    { pad: 22, headroom: 12, azimuth: az, elevation: 30 },
  );
}

// ============================================================================
// 1. BS / PBS DIELECTRIC CUBE CUTAWAY
// ============================================================================
function buildSplitter(theme) {
  const isLight = theme === "light";
  const plate = { x: -122, y: -64, w: 244, d: 128, r: 8 };
  const P = makeProj(plate, 38);
  const at = (pt) => k.iso(pt, P);

  // Pedestal base under cube
  const ped = [
    S(k.cylinder(0, 0, 18, 0, 6, P, 40, 0.8), { tone: "mid" }),
    S(k.cylinder(0, 0, 7.5, 6, 18, P, 30), { tone: "mid", crease: "none" }),
    S(k.slabOf({ x: -28, y: -28, w: 56, d: 56, r: 4 }, 24, 6, P, 6, 0.8), { tone: "mid" }),
  ].join("");

  // Back triangular BK7 prism (corners: (-22,-22), (22,-22), (-22,22))
  const triBack = [[-22, -22], [22, -22], [-22, 22]];
  const backPrism = S(k.extrude(triBack, 30, 42, P, { bevel: 0.8 }), { tone: "hi", lit: true });

  // 45-deg multi-layer thin-film dielectric diagonal plate (thin oriented slab)
  const filmRing = [[-22.5, 21.5], [21.5, -22.5], [23.2, -20.8], [-20.8, 23.2]];
  const film = S(k.extrude(filmRing, 30.5, 41, P), { tone: "hi", lit: true, flat: true });

  // Front triangular BK7 prism (corners: (22,-22), (22,22), (-22,22))
  const triFront = [[22, -22], [22, 22], [-22, 22]];
  const frontPrism = S(k.extrude(triFront, 30, 42, P, { bevel: 0.8 }), { tone: "mid" });

  // Top anodized clamping hood + knurled brass lock screw
  const capPlan = { x: -26, y: -26, w: 52, d: 52, r: 4 };
  const cap = [
    S(k.slabOf(capPlan, 72, 7, P, 6, 0.9), { tone: "mid", inner: L(k.sideSeam(capPlan, 75.5, P, 6), { tone: "faint" }) }),
    S(k.cylinder(0, 0, 7, 79, 8, P, 28), { tone: "hi" }),
    L(k.knurl(0, 0, 7, 80, 87, 22, P), { tone: "lo" }),
    L(k.sideArc(0, 0, 7, 80, P, 18), { tone: "faint" }),
    D(k.corners(capPlan, 6).map(([x, y]) => at([x, y, 79])), { size: 0.55, tone: "lo" }),
  ].join("");

  const bodySvg = [
    breadboardBase(P, "PBS-810", plate),
    `<g data-part="ped">${ped}</g>`,
    `<g data-part="back">${backPrism}</g>`,
    `<g data-part="film">${film}</g>`,
    `<g data-part="front">${frontPrism}</g>`,
    `<g data-part="cap">${cap}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded dielectric beam splitter cube cutaway", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uR;
uniform float uPbs;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();
  float px = pixelOf();

  // Intersect horizontal beam plane z = 51
  float tPlane = (51.0 - ro.z) / rd.z;
  vec3 p = ro + tPlane * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // 1. Incoming beam from x = -126 to x = 0 along y = 0
  if (p.x >= -126.0 && p.x <= 4.0) {
    float wave = 5.5 * sin(p.x * 0.24 - uTime * 7.0);
    float dCore = abs(p.y);
    float dWave = abs(p.y - wave);
    float glow = exp(-dCore * dCore / (3.2 * 3.2)) * 0.9 + exp(-dWave * dWave / (1.8 * 1.8)) * 0.65;
    vec3 cIn = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.28, 0.34);
    col += cIn * glow;
    alpha = max(alpha, glow);
  }

  // 2. Transmitted beam (p-pol H) from x = 0 to x = +126 along y = 0
  float tAmp = mix(sqrt(max(1.0 - uR, 0.02)), 0.98, uPbs);
  if (p.x >= -2.0 && p.x <= 126.0) {
    float wave = 5.2 * sin(p.x * 0.24 - uTime * 7.0);
    float dCore = abs(p.y);
    float dWave = abs(p.y - wave);
    float glow = (exp(-dCore * dCore / (2.8 * 2.8)) * 0.85 + exp(-dWave * dWave / (1.7 * 1.7)) * 0.6) * tAmp;
    vec3 cT = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.30, 0.36);
    col += cT * glow;
    alpha = max(alpha, glow);
  }

  // 3. Reflected beam (s-pol V) from y = 0 to y = -74 along x = 0
  float rAmp = mix(sqrt(max(uR, 0.02)), 0.98, uPbs);
  if (p.y <= 2.0 && p.y >= -74.0) {
    float wave = 5.2 * sin(-p.y * 0.24 - uTime * 7.0);
    float dCore = abs(p.x);
    float dWave = abs(p.x - wave);
    float glow = (exp(-dCore * dCore / (2.8 * 2.8)) * 0.85 + exp(-dWave * dWave / (1.7 * 1.7)) * 0.65) * rAmp;
    vec3 cR = uPbs > 0.5
      ? (uLightTheme > 0.5 ? vec3(0.11, 0.45, 0.78) : vec3(0.24, 0.75, 1.0))
      : (uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.38, 0.32));
    col += cR * glow;
    alpha = max(alpha, glow);
  }

  // 4. Glowing 45-degree dielectric splitting spot at origin
  float dSpot = length(p.xy);
  float spot = exp(-dSpot * dSpot / (7.0 * 7.0)) * (0.75 + 0.25 * sin(uTime * 5.0));
  col += vec3(1.0, 0.78, 0.45) * spot;
  alpha = max(alpha, spot);

  // Subtle fade when assembled inside opaque glass body
  float mask = mix(0.62, 1.0, smoothstep(0.0, 0.5, uExplode));
  alpha = clamp(alpha * mask, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * alpha, alpha);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = {
  back: stage.querySelector('[data-part="back"]'),
  film: stage.querySelector('[data-part="film"]'),
  front: stage.querySelector('[data-part="front"]'),
  cap: stage.querySelector('[data-part="cap"]'),
};
const uiExp = document.getElementById("ql-exp");
const uiR = document.getElementById("ql-r");
const btnBs = document.getElementById("ql-bs");
const btnPbs = document.getElementById("ql-pbs");

if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({
  canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam,
  uniforms: ["uExplode", "uR", "uPbs", "uLightTheme"],
});

let explode = 0.75, targetExp = 0.75, R = 0.5, isPbs = 0;
let clock = 0, last = 0, frame = 0, visible = true;

function sync() {
  btnBs.setAttribute("aria-pressed", String(!isPbs));
  btnPbs.setAttribute("aria-pressed", String(!!isPbs));
  uiR.disabled = !!isPbs;
}

function paint(t) {
  els.back.setAttribute("transform", translateAlong(P, [-22 * explode, -22 * explode, 0]));
  els.front.setAttribute("transform", translateAlong(P, [22 * explode, 22 * explode, 0]));
  els.cap.setAttribute("transform", translateAlong(P, [0, 0, 26 * explode]));
  if (gl) gl.draw({ uExplode: explode, uR: R, uPbs: isPbs, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const txt = isPbs
    ? "Brewster PBS · p-pol (H) → 100% T · s-pol (V) → 100% R"
    : "50/50 Cube · T = " + ((1 - R) * 100).toFixed(0) + "% · R = " + (R * 100).toFixed(0) + "%";
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };

uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
uiR.addEventListener("input", () => { R = Number(uiR.value) / 100; });
btnBs.addEventListener("click", () => { isPbs = 0; sync(); });
btnPbs.addEventListener("click", () => { isPbs = 1; sync(); });

let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });

window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.R === "number") { R = Math.max(0, Math.min(1, m.R)); uiR.value = String(Math.round(R * 100)); }
  if (typeof m.isPbs === "boolean") { isPbs = m.isPbs ? 1 : 0; sync(); }
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
sync(); paint(0); run();
`;

  const controls = `<div class="ql-bar">
    <label>Explode <input id="ql-exp" type="range" min="0" max="100" value="75"></label>
    <span class="ql-seg"><button id="ql-bs" aria-pressed="true">50/50 BS</button><button id="ql-pbs" aria-pressed="false">Brewster PBS</button></span>
    <label>R <input id="ql-r" type="range" min="5" max="95" value="50"></label>
  </div>`;

  const html = k.pageHtml({
    title: "Beam Splitter Cube — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "PBS-810",
      title: "Dielectric beam splitter cube — exploded cutaway",
      hint: "Drag horizontally to explode prisms · toggle BS / PBS",
      readout: "50/50 Cube · T = 50% · R = 50%",
      keys: [
        { mark: "lit", label: "45° multi-layer dielectric thin-film coating" },
        { mark: "red", label: "Transmitted p-pol (H) wave" },
        { mark: "blue", label: "Reflected s-pol (V) wave (Brewster PBS)" },
      ],
      caption: "Two cemented BK7 right-angle prisms joined along a 45° dielectric multi-layer interface. In PBS mode, Brewster interference transmits p-polarised light and reflects s-polarised light at 90°.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div>${controls}</div>`,
    }),
  });
  const file = isLight ? "anatomy-splitter-light.html" : "anatomy-splitter.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 2. WAVEPLATE / PZT PHASE SHIFTER CUTAWAY (with real G.rodOut micrometer!)
// ============================================================================
function buildWaveplate(theme) {
  const isLight = theme === "light";
  const plate = { x: -124, y: -62, w: 248, d: 124, r: 8 };
  const P = makeProj(plate, 40);
  const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  // Pedestal mount + Vernier Micrometer Barrel on Top with sliding G.rodOut spindle!
  const ped = [
    S(k.cylinder(0, 0, 15, 0, 6, P, 36, 0.7), { tone: "mid" }),
    S(k.cylinder(0, 0, 6.2, 6, 20, P, 28), { tone: "mid", crease: "none" }),
  ].join("");

  // Rear retaining barrel
  const Fback = frameX(-22);
  const rearRing = [
    S(G.solidOf([[0, 26], [8, 26], [8, 19], [0, 19]], Fback, P, { steps: 48 }), { tone: "mid" }),
    FADE(G.ribsOf(Fback, 1, 7, 26, 32, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Center birefringent quartz crystal slab + graduated brass rotary collar
  const Fmid = frameX(0);
  const xtal = [
    S(G.disc(-4, 4, 21, Fmid, P, { steps: 48 }), { tone: "hi", lit: true }),
    D(G.dotsOf(Fmid, -4, 17, 16, P, { all: true }), { size: 0.45, tone: "mid" }),
  ].join("");

  // Front graduated lock collar
  const Ffront = frameX(22);
  const frontRing = [
    S(G.solidOf([[0, 26], [7, 26], [7, 18], [0, 18]], Ffront, P, { steps: 48 }), { tone: "hi" }),
    FADE(G.ribsOf(Ffront, 1, 6, 26, 36, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Sliding vertical vernier micrometer actuator (G.rodOut + holdStill clip!)
  const Fmic = G.frameOf([0, 0, Z_BEAM + 24], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const gland = S(G.solidOf([[0, 8], [10, 8], [10, 6], [14, 6]], Fmic, P, { steps: 32 }), { tone: "mid" });
  const rod = G.rodOut(Fmic, 10, 26, 4.4, P, { stroke: 12, steps: 28 });
  const micHead = [
    S(G.solidOf([[24, 7.5], [38, 7.5]], Fmic, P, { steps: 32 }), { tone: "hi" }),
    FADE(G.ribsOf(Fmic, 26, 36, 7.5, 24, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  const bodySvg = [
    `<defs><clipPath id="mic-clip"><path data-hold d="${rod.clip}"/></clipPath></defs>`,
    breadboardBase(P, "PZT-QWP", plate),
    ped,
    `<g data-part="rear">${rearRing}</g>`,
    `<g data-part="xtal">${xtal}</g>`,
    `<g data-part="front">${frontRing}</g>`,
    gland,
    `<g clip-path="url(#mic-clip)"><g data-part="spindle">${S(rod.paths, { tone: "hi" })}${micHead}</g></g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded waveplate and PZT phase shifter cutaway", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uAngleDeg;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();

  // Intersect vertical beam plane y = 0 for vertical polarization wave + z = 50 for horizontal
  float tY = (0.0 - ro.y) / rd.y;
  vec3 pY = ro + tY * rd;
  float tZ = (50.0 - ro.z) / rd.z;
  vec3 pZ = ro + tZ * rd;

  float rad = radians(uAngleDeg);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // Input H-polarized wave (x < 0 on z = 50)
  if (pZ.x >= -126.0 && pZ.x <= 0.0) {
    float w = 8.0 * sin(pZ.x * 0.22 - uTime * 7.2);
    float dCore = abs(pZ.y);
    float dW = abs(pZ.y - w);
    float g = exp(-dCore * dCore / 8.0) * 0.85 + exp(-dW * dW / 3.2) * 0.7;
    vec3 cIn = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.28, 0.34);
    col += cIn * g;
    alpha = max(alpha, g);
  }

  // Output phase-shifted & rotated E-field (x > 0): H component on z = 50, V component on y = 0!
  if (pZ.x >= 0.0 && pZ.x <= 126.0) {
    float wH = 8.0 * cos(rad) * sin(pZ.x * 0.22 - uTime * 7.2 + rad);
    float dCore = abs(pZ.y);
    float dW = abs(pZ.y - wH);
    float g = exp(-dCore * dCore / 8.0) * 0.82 + exp(-dW * dW / 3.2) * 0.65;
    vec3 cOut = uLightTheme > 0.5 ? vec3(0.11, 0.45, 0.78) : vec3(0.24, 0.75, 1.0);
    col += cOut * g;
    alpha = max(alpha, g);
  }
  if (pY.x >= 0.0 && pY.x <= 126.0) {
    float wV = 8.0 * sin(rad) * sin(pY.x * 0.22 - uTime * 7.2 + rad);
    float dW = abs((pY.z - 50.0) - wV);
    float g = exp(-dW * dW / 3.2) * 0.75 * abs(sin(rad));
    vec3 cV = uLightTheme > 0.5 ? vec3(0.86, 0.38, 0.08) : vec3(0.98, 0.52, 0.24);
    col += cV * g;
    alpha = max(alpha, g);
  }

  alpha = clamp(alpha, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * alpha, alpha);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = {
  rear: stage.querySelector('[data-part="rear"]'),
  front: stage.querySelector('[data-part="front"]'),
  spindle: stage.querySelector('[data-part="spindle"]'),
};
const uiExp = document.getElementById("ql-exp");
const uiAng = document.getElementById("ql-ang");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({
  canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam,
  uniforms: ["uExplode", "uAngleDeg", "uLightTheme"],
});

let explode = 0.7, targetExp = 0.7, angleDeg = 45;
let clock = 0, last = 0, frame = 0, visible = true;

function paint(t) {
  els.rear.setAttribute("transform", translateAlong(P, [-26 * explode, 0, 0]));
  els.front.setAttribute("transform", translateAlong(P, [26 * explode, 0, 0]));
  const lift = ((angleDeg % 360 + 360) % 360) / 360 * 10;
  els.spindle.setAttribute("transform", translateAlong(P, [0, 0, lift]));
  if (gl) gl.draw({ uExplode: explode, uAngleDeg: angleDeg, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const txt = "Axis / Phase = " + angleDeg.toFixed(1) + "° · Micrometer +" + (lift * 10).toFixed(0) + " µm";
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };

uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
uiAng.addEventListener("input", () => { angleDeg = Number(uiAng.value); });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });

window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.angleDeg === "number") { angleDeg = m.angleDeg; uiAng.value = String(Math.round(((angleDeg % 360) + 360) % 360)); }
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const controls = `<div class="ql-bar">
    <label>Explode <input id="ql-exp" type="range" min="0" max="100" value="70"></label>
    <label>Phase / Angle <input id="ql-ang" type="range" min="0" max="360" value="45"></label>
  </div>`;

  const html = k.pageHtml({
    title: "Waveplate & PZT Phase Shifter — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "PZT-QWP",
      title: "Birefringent waveplate & micrometer phase stage",
      hint: "Drag stage to explode · slide Phase/Angle to drive micrometer & E-field",
      readout: "Axis / Phase = 45.0°",
      keys: [
        { mark: "red", label: "Input H-polarised electric field" },
        { mark: "blue", label: "Phase-shifted / rotated output H component" },
        { mark: "lit", label: "Orthogonal V component & micrometer spindle" },
      ],
      caption: "Precision rotary mount with sliding vernier micrometer spindle and uniaxial crystal slab. Rotating the fast axis or shifting the optical path retards the extraordinary wave component live.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div>${controls}</div>`,
    }),
  });
  const file = isLight ? "anatomy-waveplate-light.html" : "anatomy-waveplate.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 3. SPAD SINGLE-PHOTON AVALANCHE DIODE (with real kit/tube BNC cable & WebGL avalanche burst!)
// ============================================================================
function buildSpad(theme) {
  const isLight = theme === "light";
  const plate = { x: -124, y: -62, w: 248, d: 124, r: 8 };
  const P = makeProj(plate, 38);
  const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  // Pedestal post under housing
  const ped = [
    S(k.cylinder(12, 0, 15, 0, 6, P, 36, 0.7), { tone: "mid" }),
    S(k.cylinder(12, 0, 6.2, 6, 20, P, 28), { tone: "mid", crease: "none" }),
  ].join("");

  // Front AR Entrance Window & Lens Collar
  const Fwin = frameX(-46);
  const frontBezel = [
    S(G.solidOf([[0, 22], [10, 22], [10, 15], [0, 15]], Fwin, P, { steps: 48 }), { tone: "hi" }),
    FADE(G.ribsOf(Fwin, 1, 9, 22, 30, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Si/InGaAs Geiger-Mode Depletion Wafer + Gold Submount
  const Fdie = frameX(-10);
  const die = [
    S(G.disc(0, 8, 17, Fdie, P, { steps: 40 }), { tone: "hi", lit: true }),
    D(G.dotsOf(Fdie, 0, 12, 12, P, { all: true }), { size: 0.45, tone: "mid" }),
  ].join("");

  // Rear Active Quenching Body + Peltier TEC Cooling Fins
  const bodyPlan = { x: 14, y: -26, w: 48, d: 52, r: 4 };
  const body = [
    S(k.slabOf(bodyPlan, 24, 52, P, 6, 1.0), { tone: "mid", inner: L(k.sideSeam(bodyPlan, 50, P, 6), { tone: "faint" }) }),
    S(G.solidOf([[0, 7.5], [14, 7.5]], frameX(62), P, { steps: 28 }), { tone: "hi" }),
  ].join("");

  // Real kit/tube.mjs braided BNC coaxial readout cable!
  const rawPts = [[74, 0, Z_BEAM], [96, 0, Z_BEAM], [106, 18, 28], [108, 44, 6], [80, 48, 4]];
  const route = G.fillet(rawPts, 10, 8, { P, tube: 2.6 });
  const pieces = T.tubePieces(route, 2.6, P, {
    maxLength: 24,
    rings: { pitch: 5.5, twist: 0.5, cross: true, fade: [0.1, 0.5] },
  });
  const bncCable = pieces.map((pc) => T.tubeSvg(pc, { tone: "mid" })).join("");

  const bodySvg = [
    breadboardBase(P, "SPAD-GEIGER", plate),
    ped,
    bncCable,
    `<g data-part="body">${body}</g>`,
    `<g data-part="die">${die}</g>`,
    `<g data-part="win">${frontBezel}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded single-photon avalanche diode cutaway", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uRateLog;
uniform float uPulse;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();

  float tZ = (50.0 - ro.z) / rd.z;
  vec3 p = ro + tZ * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // Incoming photon wavepacket travelling from x = -126 to die at x = -10
  if (p.x >= -126.0 && p.x <= -6.0) {
    float pkt = mod(uTime * (1.2 + uRateLog * 1.8), 1.0);
    float pxPos = mix(-124.0, -10.0, pkt);
    float env = exp(-pow((p.x - pxPos) / 14.0, 2.0));
    float d = abs(p.y);
    float beam = exp(-d * d / 5.5) * (0.28 + 0.85 * env);
    vec3 cIn = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.28, 0.34);
    col += cIn * beam;
    alpha = max(alpha, beam);
  }

  // Geiger-Mode Electron-Hole Avalanche Breakdown Flash on the Si depletion wafer!
  float dDie = length(vec2(p.x + 10.0, p.y));
  float ring = exp(-pow(abs(dDie - (4.0 + uPulse * 14.0)) / 2.2, 2.0)) * uPulse;
  float core = exp(-dDie * dDie / 42.0) * (0.25 + 1.15 * uPulse);
  vec3 cAv = uLightTheme > 0.5 ? vec3(0.04, 0.62, 0.42) : vec3(0.24, 0.92, 0.62);
  col += cAv * (ring + core);
  alpha = max(alpha, clamp(ring + core, 0.0, 0.95));

  float a = clamp(alpha, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * a, a);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = {
  win: stage.querySelector('[data-part="win"]'),
  body: stage.querySelector('[data-part="body"]'),
};
const uiExp = document.getElementById("ql-exp");
const btnFire = document.getElementById("ql-fire");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({
  canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam,
  uniforms: ["uExplode", "uRateLog", "uPulse", "uLightTheme"],
});

let explode = 0.72, targetExp = 0.72, rate = 2.3e6, eff = 0.65;
let clock = 0, last = 0, frame = 0, visible = true, pulseAge = 0;

function paint(t) {
  els.win.setAttribute("transform", translateAlong(P, [-26 * explode, 0, 0]));
  els.body.setAttribute("transform", translateAlong(P, [22 * explode, 0, 0]));
  const rLog = Math.min(1, Math.max(0, Math.log10(Math.max(rate, 10)) / 6.5));
  const pVal = burst(pulseAge, 0.04, 0.28);
  if (gl) gl.draw({ uExplode: explode, uRateLog: rLog, uPulse: pVal, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const rStr = rate >= 1e6 ? (rate / 1e6).toFixed(2) + " M/s" : rate >= 1e3 ? (rate / 1e3).toFixed(1) + " k/s" : Math.round(rate) + " /s";
  const txt = "Geiger SPAD · η = " + (eff * 100).toFixed(0) + "% · Live " + rStr;
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt; pulseAge += dt;
  const rLog = Math.min(1, Math.max(0.1, Math.log10(Math.max(rate, 10)) / 6.5));
  if (pulseAge > (1.15 - rLog * 0.85)) pulseAge = 0.001;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };

uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
btnFire.addEventListener("click", () => { pulseAge = 0.001; });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });

window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.rate === "number") rate = Math.max(0, m.rate);
  if (typeof m.eff === "number") eff = m.eff;
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const controls = `<div class="ql-bar">
    <label>Explode <input id="ql-exp" type="range" min="0" max="100" value="72"></label>
    <span class="ql-seg"><button id="ql-fire" aria-pressed="true">⚡ Trigger Avalanche</button></span>
  </div>`;

  const html = k.pageHtml({
    title: "SPAD Avalanche Photodiode — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "SPAD-GEIGER",
      title: "Single-photon avalanche photodiode — exploded cutaway",
      hint: "Drag stage to explode · click Trigger Avalanche",
      readout: "Geiger SPAD · η = 65% · Live 2.30 M/s",
      keys: [
        { mark: "red", label: "Incident single-photon wavepacket" },
        { mark: "green", label: "Geiger-mode electron-hole avalanche flash" },
      ],
      caption: "Silicon SPAD module with AR focusing lens, reverse-biased depletion wafer, Peltier-cooled active quenching electronics, and braided coaxial BNC readout.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div>${controls}</div>`,
    }),
  });
  const file = isLight ? "anatomy-spad-light.html" : "anatomy-spad.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 4. BBO SPDC CRYSTAL OVEN CUTAWAY (with real kit/tube thermocouple & 405->810 nm shader!)
// ============================================================================
function buildSpdc(theme) {
  const isLight = theme === "light";
  const plate = { x: -124, y: -62, w: 248, d: 124, r: 8 };
  const P = makeProj(plate, 36);
  const at = (pt) => k.iso(pt, P);

  const ped = [
    S(k.cylinder(0, 0, 16, 0, 6, P, 36, 0.7), { tone: "mid" }),
    S(k.cylinder(0, 0, 7, 6, 18, P, 28), { tone: "mid", crease: "none" }),
  ].join("");

  // Lower brass temperature-stabilized oven saddle
  const botPlan = { x: -42, y: -28, w: 84, d: 56, r: 5 };
  const ovenBot = S(k.slabOf(botPlan, 24, 18, P, 6, 0.9), { tone: "mid", inner: L(k.sideSeam(botPlan, 33, P, 6), { tone: "faint" }) });

  // Uniaxial BBO crystal bar
  const xtalPlan = { x: -24, y: -11, w: 48, d: 22, r: 1.5 };
  const bbo = S(k.slabOf(xtalPlan, 42, 18, P, 3, 0.6), { tone: "hi", lit: true });

  // Exploded upper oven clamping lid + knurled brass set screws
  const topPlan = { x: -42, y: -28, w: 84, d: 56, r: 5 };
  const ovenTop = [
    S(k.slabOf(topPlan, 60, 12, P, 6, 0.9), { tone: "hi", inner: L(k.sideSeam(topPlan, 66, P, 6), { tone: "faint" }) }),
    D(k.corners(topPlan, 8).map(([x, y]) => at([x, y, 72])), { size: 0.6, tone: "lo" }),
  ].join("");

  // Real kit/tube.mjs braided oven thermocouple cable
  const tcPts = [[0, 28, 32], [0, 44, 30], [28, 48, 12], [68, 46, 4]];
  const tcRoute = G.fillet(tcPts, 9, 8, { P, tube: 2.2 });
  const tcCable = T.tubePieces(tcRoute, 2.2, P, { maxLength: 22, rings: { pitch: 5, twist: 0.4, fade: [0.1, 0.5] } })
    .map((pc) => T.tubeSvg(pc, { tone: "lo" }))
    .join("");

  const bodySvg = [
    breadboardBase(P, "BBO-SPDC", plate),
    ped,
    tcCable,
    `<g data-part="bot">${ovenBot}</g>`,
    `<g data-part="bbo">${bbo}</g>`,
    `<g data-part="top">${ovenTop}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded BBO SPDC nonlinear crystal oven cutaway", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();

  float tZ = (51.0 - ro.z) / rd.z;
  vec3 p = ro + tZ * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // 405 nm UV Pump entering from x = -126 to crystal center x = 0
  if (p.x >= -126.0 && p.x <= 4.0) {
    float w = 4.2 * sin(p.x * 0.34 - uTime * 9.0);
    float dCore = abs(p.y);
    float dW = abs(p.y - w);
    float g = exp(-dCore * dCore / 7.5) * 0.92 + exp(-dW * dW / 2.6) * 0.6;
    vec3 cPump = uLightTheme > 0.5 ? vec3(0.45, 0.16, 0.84) : vec3(0.68, 0.44, 1.0);
    col += cPump * g;
    alpha = max(alpha, g);
  }

  // Entangled 810 nm Signal (+12 deg) and Idler (-12 deg) down-converted cones for x > 0!
  if (p.x >= 0.0 && p.x <= 126.0) {
    float ySig = p.x * 0.22;
    float yIdl = -p.x * 0.22;
    float wS = 4.5 * sin(p.x * 0.17 - uTime * 6.0);
    float dS = abs(p.y - ySig);
    float dI = abs(p.y - yIdl);
    float gS = exp(-dS * dS / 6.5) * 0.85 + exp(-pow(p.y - ySig - wS, 2.0) / 3.0) * 0.45;
    float gI = exp(-dI * dI / 6.5) * 0.85 + exp(-pow(p.y - yIdl + wS, 2.0) / 3.0) * 0.45;
    vec3 cSig = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.30, 0.36);
    vec3 cIdl = uLightTheme > 0.5 ? vec3(0.11, 0.45, 0.78) : vec3(0.24, 0.75, 1.0);
    col += cSig * gS + cIdl * gI;
    alpha = max(alpha, max(gS, gI));
  }

  // Phase-matching nonlinear conversion glow at crystal center
  float d0 = length(p.xy);
  float glow = exp(-d0 * d0 / 48.0) * (0.65 + 0.35 * sin(uTime * 5.0));
  col += vec3(0.85, 0.55, 1.0) * glow;
  alpha = max(alpha, glow);

  float a = clamp(alpha, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * a, a);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = { top: stage.querySelector('[data-part="top"]'), bot: stage.querySelector('[data-part="bot"]') };
const uiExp = document.getElementById("ql-exp");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({
  canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam,
  uniforms: ["uExplode", "uLightTheme"],
});

let explode = 0.8, targetExp = 0.8, lenMm = 10;
let clock = 0, last = 0, frame = 0, visible = true;

function paint(t) {
  els.top.setAttribute("transform", translateAlong(P, [0, 0, 28 * explode]));
  els.bot.setAttribute("transform", translateAlong(P, [0, 0, -10 * explode]));
  if (gl) gl.draw({ uExplode: explode, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const txt = "β-BaB₂O₄ Oven · L = " + lenMm + " mm · 405 nm → 810 nm + 810 nm";
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };

uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });

window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.lenMm === "number") lenMm = m.lenMm;
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const controls = `<div class="ql-bar"><label>Explode Oven <input id="ql-exp" type="range" min="0" max="100" value="80"></label></div>`;

  const html = k.pageHtml({
    title: "BBO SPDC Crystal Oven — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "BBO-SPDC",
      title: "β-BaB₂O₄ SPDC nonlinear crystal oven — exploded cutaway",
      hint: "Drag stage horizontally to lift oven lid",
      readout: "β-BaB₂O₄ Oven · 405 nm → 810 nm + 810 nm",
      keys: [
        { mark: "lit", label: "405 nm pump beam & phase-matched BBO crystal" },
        { mark: "red", label: "810 nm signal photon cone (H)" },
        { mark: "blue", label: "810 nm idler photon cone (V)" },
      ],
      caption: "Temperature-stabilised brass oven housing a uniaxial β-BaB₂O₄ crystal. Spontaneous parametric down-conversion splits a 405 nm pump photon into an entangled 810 nm signal–idler pair obeying ω_p = ω_s + ω_i.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div>${controls}</div>`,
    }),
  });
  const file = isLight ? "anatomy-spdc-light.html" : "anatomy-spdc.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 5. DIODE / RESONATOR LASER HEAD CUTAWAY (finned body, gain crystal, cavity wave!)
// ============================================================================
function buildLaser(theme) {
  const isLight = theme === "light";
  const plate = { x: -134, y: -62, w: 268, d: 124, r: 8 };
  const P = makeProj(plate, 38);
  const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  const ped = [
    S(k.cylinder(-50, 0, 13, 0, 5.5, P, 32, 0.6), { tone: "mid" }),
    S(k.cylinder(-50, 0, 5.5, 5.5, 22, P, 24), { tone: "mid", crease: "none" }),
    S(k.cylinder(30, 0, 13, 0, 5.5, P, 32, 0.6), { tone: "mid" }),
    S(k.cylinder(30, 0, 5.5, 5.5, 22, P, 24), { tone: "mid", crease: "none" }),
  ].join("");

  // Rear anodized finned resonator housing + HR rear mirror
  const rearPlan = { x: -94, y: -24, w: 58, d: 48, r: 4 };
  const rearBody = S(k.slabOf(rearPlan, 26, 48, P, 6, 1.0), { tone: "mid", inner: L(k.sideSeam(rearPlan, 50, P, 6), { tone: "faint" }) });

  // Active Nd:YAG / Diode gain medium rod inside cavity
  const gain = S(G.disc(-18, 18, 10, frameX(0), P, { steps: 36 }), { tone: "hi", lit: true });

  // Output coupler & collimating barrel nose
  const Fnose = frameX(34);
  const nose = [
    S(G.solidOf([[0, 20], [18, 20], [18, 14], [32, 14], [32, 10], [40, 10]], Fnose, P, { steps: 44 }), { tone: "hi" }),
    FADE(G.ribsOf(Fnose, 2, 16, 20, 28, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Power/TEC control umbilical cable (kit/tube.mjs)
  const pwrPts = [[-94, 0, Z_BEAM], [-112, 0, Z_BEAM], [-118, 24, 24], [-102, 46, 6]];
  const pwrCable = T.tubePieces(G.fillet(pwrPts, 9, 8, { P, tube: 2.4 }), 2.4, P, { maxLength: 24, rings: { pitch: 5, twist: 0.4, fade: [0.1, 0.5] } })
    .map((pc) => T.tubeSvg(pc, { tone: "lo" }))
    .join("");

  const bodySvg = [
    breadboardBase(P, "LASER-810", plate),
    ped,
    pwrCable,
    `<g data-part="rear">${rearBody}</g>`,
    `<g data-part="gain">${gain}</g>`,
    `<g data-part="nose">${nose}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded laser resonator head cutaway", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();
  float tZ = (50.0 - ro.z) / rd.z;
  vec3 p = ro + tZ * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // Standing intracavity optical resonance between x = -46 and x = +38
  if (p.x >= -46.0 && p.x <= 38.0) {
    float stand = 6.5 * sin(p.x * 0.36) * cos(uTime * 11.0);
    float dCore = abs(p.y);
    float dS = abs(p.y - stand);
    float g = exp(-dCore * dCore / 12.0) * 0.8 + exp(-dS * dS / 3.0) * 0.85;
    vec3 cCav = uLightTheme > 0.5 ? vec3(0.90, 0.38, 0.08) : vec3(1.0, 0.62, 0.24);
    col += cCav * g;
    alpha = max(alpha, g);
  }

  // Coherent collimated output laser beam leaving nose from x = +38 to +134
  if (p.x >= 34.0 && p.x <= 134.0) {
    float w = 4.6 * sin(p.x * 0.26 - uTime * 8.5);
    float dCore = abs(p.y);
    float dW = abs(p.y - w);
    float g = exp(-dCore * dCore / 6.5) * 0.95 + exp(-dW * dW / 2.5) * 0.6;
    vec3 cOut = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.28, 0.34);
    col += cOut * g;
    alpha = max(alpha, g);
  }

  float a = clamp(alpha, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * a, a);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = { rear: stage.querySelector('[data-part="rear"]'), nose: stage.querySelector('[data-part="nose"]') };
const uiExp = document.getElementById("ql-exp");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({ canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam, uniforms: ["uExplode", "uLightTheme"] });
let explode = 0.72, targetExp = 0.72, lam = 810, powerMw = 1.0;
let clock = 0, last = 0, frame = 0, visible = true;

function paint(t) {
  els.rear.setAttribute("transform", translateAlong(P, [-22 * explode, 0, 0]));
  els.nose.setAttribute("transform", translateAlong(P, [26 * explode, 0, 0]));
  if (gl) gl.draw({ uExplode: explode, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const pStr = powerMw < 0.001 ? powerMw.toExponential(1) + " mW" : powerMw.toFixed(2) + " mW";
  const txt = "Laser Cavity · λ = " + lam + " nm · P = " + pStr;
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });
window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.lam === "number") lam = Math.round(m.lam);
  if (typeof m.powerMw === "number") powerMw = m.powerMw;
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const html = k.pageHtml({
    title: "Laser Resonator Head — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "LASER-810",
      title: "Coherent laser resonator — exploded cutaway",
      hint: "Drag stage to separate cavity housing & collimating nose",
      readout: "Laser Cavity · λ = 810 nm",
      keys: [
        { mark: "lit", label: "Intracavity standing-wave gain medium" },
        { mark: "red", label: "Coherent collimated TEM₀₀ output beam" },
      ],
      caption: "External-cavity laser source showing the rear high-reflector housing, active gain medium with intracavity standing-wave oscillation, and collimating output coupler barrel.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div><div class="ql-bar"><label>Explode Cavity <input id="ql-exp" type="range" min="0" max="100" value="72"></label></div></div>`,
    }),
  });
  const file = isLight ? "anatomy-laser-light.html" : "anatomy-laser.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 6. KINEMATIC DIELECTRIC MIRROR & PIEZO MOUNT CUTAWAY
// ============================================================================
function buildMirror(theme) {
  const isLight = theme === "light";
  const plate = { x: -122, y: -64, w: 244, d: 128, r: 8 };
  const P = makeProj(plate, 42);
  const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  const ped = [
    S(k.cylinder(14, 0, 15, 0, 6, P, 36, 0.7), { tone: "mid" }),
    S(k.cylinder(14, 0, 6.2, 6, 20, P, 28), { tone: "mid", crease: "none" }),
  ].join("");

  // Rear fixed kinematic L-plate + dual fine-pitch knurled pitch/yaw screws
  const backPlan = { x: 24, y: -26, w: 12, d: 52, r: 3 };
  const Fk1 = G.frameOf([36, -15, Z_BEAM + 14], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const Fk2 = G.frameOf([36, 15, Z_BEAM - 14], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const backPlate = [
    S(k.slabOf(backPlan, 22, 56, P, 5, 0.8), { tone: "mid", inner: L(k.sideSeam(backPlan, 50, P, 5), { tone: "faint" }) }),
    S(G.solidOf([[0, 6.5], [14, 6.5]], Fk1, P, { steps: 28 }), { tone: "hi" }),
    FADE(G.ribsOf(Fk1, 2, 13, 6.5, 20, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
    S(G.solidOf([[0, 6.5], [14, 6.5]], Fk2, P, { steps: 28 }), { tone: "hi" }),
    FADE(G.ribsOf(Fk2, 2, 13, 6.5, 20, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Piezo actuator ring stack (PZT nanometer mirror translation!)
  const piezo = S(G.disc(0, 8, 17, frameX(6), P, { steps: 36 }), { tone: "mid" });

  // Front HR dielectric mirror substrate & multi-layer quarter-wave coating face
  const mirrorDisc = [
    S(G.disc(-6, 4, 24, frameX(-16), P, { steps: 48 }), { tone: "hi", lit: true }),
    D(G.dotsOf(frameX(-16), -6, 20, 12, P, { all: true }), { size: 0.45, tone: "mid" }),
  ].join("");

  const bodySvg = [
    breadboardBase(P, "HR-MIRROR", plate),
    ped,
    `<g data-part="back">${backPlate}</g>`,
    `<g data-part="piezo">${piezo}</g>`,
    `<g data-part="mirror">${mirrorDisc}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded kinematic dielectric mirror and piezo stack", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();
  float tZ = (50.0 - ro.z) / rd.z;
  vec3 p = ro + tZ * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float mx = -22.0 - 20.0 * uExplode;

  // Incident beam hitting mirror face from (-120, -56) to (mx, 0)
  vec2 A = vec2(-120.0, -52.0);
  vec2 M = vec2(mx, 0.0);
  vec2 B = vec2(-120.0, 52.0);

  vec2 ab = M - A;
  float lab = length(ab);
  float t1 = clamp(dot(p.xy - A, ab) / (lab * lab), 0.0, 1.0);
  float d1 = length(p.xy - (A + ab * t1));
  float g1 = exp(-d1 * d1 / 7.5) * (0.65 + 0.35 * sin(t1 * lab * 0.24 - uTime * 7.5));

  vec2 mb = B - M;
  float lmb = length(mb);
  float t2 = clamp(dot(p.xy - M, mb) / (lmb * lmb), 0.0, 1.0);
  float d2 = length(p.xy - (M + mb * t2));
  float g2 = exp(-d2 * d2 / 7.5) * (0.65 + 0.35 * sin(t2 * lmb * 0.24 - uTime * 7.5));

  vec3 cIn = uLightTheme > 0.5 ? vec3(0.84, 0.16, 0.14) : vec3(1.0, 0.28, 0.34);
  vec3 cRef = uLightTheme > 0.5 ? vec3(0.90, 0.42, 0.10) : vec3(1.0, 0.55, 0.26);
  col += cIn * g1 + cRef * g2;
  alpha = max(g1, g2);

  // Standing interference flare right on the dielectric coating
  float ds = length(p.xy - M);
  float fl = exp(-ds * ds / 36.0) * 0.9;
  col += vec3(1.0, 0.85, 0.55) * fl;
  alpha = max(alpha, fl);

  float a = clamp(alpha, 0.0, 0.95);
  gl_FragColor = vec4(tonemap(col, 1.35) * a, a);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = { back: stage.querySelector('[data-part="back"]'), mirror: stage.querySelector('[data-part="mirror"]') };
const uiExp = document.getElementById("ql-exp");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({ canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam, uniforms: ["uExplode", "uLightTheme"] });
let explode = 0.72, targetExp = 0.72, piezoNm = 0;
let clock = 0, last = 0, frame = 0, visible = true;

function paint(t) {
  els.back.setAttribute("transform", translateAlong(P, [20 * explode, 0, 0]));
  els.mirror.setAttribute("transform", translateAlong(P, [-20 * explode, 0, 0]));
  if (gl) gl.draw({ uExplode: explode, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const txt = "HR Dielectric Stack · R = 99.9% · Piezo = " + piezoNm.toFixed(0) + " nm";
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });
window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.piezoNm === "number") piezoNm = m.piezoNm;
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const html = k.pageHtml({
    title: "Kinematic Dielectric Mirror — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "HR-MIRROR",
      title: "Kinematic dielectric mirror & piezo actuator",
      hint: "Drag stage to separate mirror substrate, PZT ring & kinematic mount",
      readout: "HR Dielectric Stack · R = 99.9%",
      keys: [
        { mark: "lit", label: "Quarter-wave Bragg dielectric coating & PZT ring" },
        { mark: "red", label: "Incident & reflected optical beams" },
      ],
      caption: "Precision 3-point kinematic mirror mount with fine-pitch pitch/yaw adjusters, nanometer piezoelectric ring translator, and high-reflectivity Bragg coating.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div><div class="ql-bar"><label>Explode Mount <input id="ql-exp" type="range" min="0" max="100" value="72"></label></div></div>`,
    }),
  });
  const file = isLight ? "anatomy-mirror-light.html" : "anatomy-mirror.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

// ============================================================================
// 7. ACHROMATIC DOUBLET LENS / APERTURE / FILTER CUTAWAY (Gaussian waist focus!)
// ============================================================================
function buildLens(theme) {
  const isLight = theme === "light";
  const plate = { x: -124, y: -62, w: 248, d: 124, r: 8 };
  const P = makeProj(plate, 38);
  const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  const ped = [
    S(k.cylinder(0, 0, 15, 0, 6, P, 36, 0.7), { tone: "mid" }),
    S(k.cylinder(0, 0, 6.2, 6, 20, P, 28), { tone: "mid", crease: "none" }),
  ].join("");

  // Threaded SM1 barrel housing
  const Ftube = frameX(-16);
  const barrel = [
    S(G.solidOf([[0, 24], [14, 24], [14, 18], [0, 18]], Ftube, P, { steps: 48 }), { tone: "mid" }),
    FADE(G.ribsOf(Ftube, 1, 13, 24, 34, P, { fade: [0.1, 0.45], seams: true }), { tone: "lo" }),
  ].join("");

  // Smooth biconvex crown-flint doublet glass element (real smooth meridian!)
  const lensGlass = S(G.solidOf([[-6, 16], [-2, 20, 1], [2, 20, 1], [6, 16]], frameX(0), P, { steps: 48 }), { tone: "hi", lit: true });

  // Front retaining spanner ring
  const ring = S(G.solidOf([[0, 22], [6, 22], [6, 17], [0, 17]], frameX(20), P, { steps: 48 }), { tone: "hi" });

  const bodySvg = [
    breadboardBase(P, "ACHR-LENS", plate),
    ped,
    `<g data-part="barrel">${barrel}</g>`,
    `<g data-part="glass">${lensGlass}</g>`,
    `<g data-part="ring">${ring}</g>`,
  ].join("");

  const mainSvg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: "Exploded achromatic doublet lens and SM1 mount", body: bodySvg });

  const FRAG = `
uniform float uExplode;
uniform float uLightTheme;

void main() {
  vec2 vb = gl_FragCoord.xy / uCanvas * uView;
  vb.y = uView.y - vb.y;
  vec3 ro = rayOf(vb);
  vec3 rd = towardViewer();
  float tZ = (50.0 - ro.z) / rd.z;
  vec3 p = ro + tZ * rd;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (p.x >= -124.0 && p.x <= 124.0) {
    // Collimated input for x < 0, focusing cleanly to a Gaussian diffraction waist at x = +86!
    float w = p.x < 0.0 ? 11.0 : mix(11.0, 2.2, smoothstep(0.0, 86.0, p.x)) + max(0.0, p.x - 86.0) * 0.14;
    float d = abs(p.y);
    float env = exp(-d * d / (w * w * 0.55));
    float phase = 0.72 + 0.28 * sin(p.x * 0.28 - uTime * 8.0);
    float intensity = env * phase * (11.0 / max(w, 2.2)) * 0.52;
    vec3 cBeam = uLightTheme > 0.5 ? vec3(0.11, 0.45, 0.78) : vec3(0.24, 0.75, 1.0);
    col += cBeam * intensity;
    alpha = max(alpha, clamp(intensity, 0.0, 0.92));
  }

  float a = clamp(alpha, 0.0, 0.92);
  gl_FragColor = vec4(tonemap(col, 1.35) * a, a);
}
`;

  const DATA = { P, cam: glCamera(P), isLight, width: WIDTH, height: HEIGHT };
  const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const P = DATA.P;
const stage = document.querySelector(".ql-stage");
const canvas = stage.querySelector(".ql-gl");
const readout = document.querySelector("[data-readout]");
const els = { barrel: stage.querySelector('[data-part="barrel"]'), ring: stage.querySelector('[data-part="ring"]') };
const uiExp = document.getElementById("ql-exp");
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const gl = glLayer({ canvas, fragment: ${JSON.stringify(FRAG)}, view: [DATA.width, DATA.height], camera: DATA.cam, uniforms: ["uExplode", "uLightTheme"] });
let explode = 0.72, targetExp = 0.72, focalMm = 100;
let clock = 0, last = 0, frame = 0, visible = true;

function paint(t) {
  els.barrel.setAttribute("transform", translateAlong(P, [-22 * explode, 0, 0]));
  els.ring.setAttribute("transform", translateAlong(P, [22 * explode, 0, 0]));
  if (gl) gl.draw({ uExplode: explode, uLightTheme: DATA.isLight ? 1 : 0 }, t);
  const txt = "AR Achromatic Optic · f = " + focalMm + " mm · Gaussian Focus";
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now; clock += dt;
  explode += (targetExp - explode) * (1 - Math.exp(-dt / 0.18));
  paint(clock);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
uiExp.addEventListener("input", () => { targetExp = Number(uiExp.value) / 100; });
let drag = false, dx0 = 0, s0 = 0;
stage.addEventListener("pointerdown", (e) => { drag = true; dx0 = e.clientX; s0 = targetExp; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointermove", (e) => { if (!drag) return; targetExp = Math.max(0, Math.min(1, s0 + (e.clientX - dx0) / 160)); uiExp.value = String(Math.round(targetExp * 100)); });
stage.addEventListener("pointerup", () => { drag = false; });
window.addEventListener("message", (e) => {
  const m = e.data; if (!m || m.type !== "optic") return;
  if (typeof m.explode === "number") { targetExp = m.explode; uiExp.value = String(Math.round(targetExp * 100)); }
  if (typeof m.focalMm === "number") focalMm = m.focalMm;
});
new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; if (visible) run(); }).observe(stage);
paint(0); run();
`;

  const html = k.pageHtml({
    title: "Achromatic Lens & Spatial Filter — Anatomy Cutaway",
    theme,
    width: 690,
    script: kitScript() + glScript() + LIVE,
    body: SHARED_CSS + k.plateHtml({
      fig: "ACHR-LENS",
      title: "Achromatic doublet lens & SM1 barrel — cutaway",
      hint: "Drag stage to separate threaded barrel, doublet glass & retainer",
      readout: "AR Achromatic Optic · Gaussian Focus",
      keys: [
        { mark: "lit", label: "AR-coated biconvex crown-flint doublet" },
        { mark: "blue", label: "Gaussian beam focusing to diffraction waist" },
      ],
      caption: "Threaded SM1 optical barrel housing a cemented achromatic lens doublet that focuses a collimated Gaussian mode cleanly to its beam waist w₀.",
      body: `<div class="ql-wrap"><div class="ql-stage">${mainSvg}<canvas class="ql-gl"></canvas></div><div class="ql-bar"><label>Explode Tube <input id="ql-exp" type="range" min="0" max="100" value="72"></label></div></div>`,
    }),
  });
  const file = isLight ? "anatomy-lens-light.html" : "anatomy-lens.html";
  writeFileSync(join(OUT_DIR, file), html);
  console.log("wrote", join("static", "mockups", file));
}

for (const theme of ["dark", "light"]) {
  buildSplitter(theme);
  buildWaveplate(theme);
  buildSpad(theme);
  buildSpdc(theme);
  buildLaser(theme);
  buildMirror(theme);
  buildLens(theme);
}
