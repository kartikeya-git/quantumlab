// Interactive Anatomy Proof-of-Concept: Explodable Optical Isolator (ISO-810)
// Built with the Anatomy skill (kit/iso-kit.mjs, kit/lathe.mjs, kit/gl.mjs).
// Run:
//   node tools/build_anatomy_isolator.mjs
//   node tools/build_anatomy_isolator.mjs --light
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
const { glCamera } = await imp("kit/gl.mjs");
const { kitScript, glScript } = await imp("scripts/inline-kit.mjs");

const theme = process.argv.includes("--light") ? "light" : "dark";
const isLight = theme === "light";

const WIDTH = 660;
const HEIGHT = 420;

// ---- Physical world coordinates (1 unit ~ 1 mm scaled, z up, optical axis along +x)
const PLATE = { x: -136, y: -62, w: 272, d: 124, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

const RAIL_X0 = -114;
const RAIL_X1 = 114;
const RAIL_Y = 26;
const RAIL_Z = 10;
const RAIL_R = 2.6;

const Z_BEAM = 50;

// Rest x positions & explode shifts (strictly monotonic at all explode in [0, 1] -> exact painter's order)
const STAGES = {
  inPol:  { rest: -38, shift: -42, half: 9 },
  mag1:   { rest: -19, shift: -20, half: 7 },
  core:   { rest: 0,   shift: 0,   half: 10 },
  mag2:   { rest: 19,  shift: 20,  half: 7 },
  outPol: { rest: 38,  shift: 42,  half: 9 },
};

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-124, -40, Z_BEAM + 28],
    [124, 40, Z_BEAM + 28],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24, headroom: 12, azimuth: 40, elevation: 30 },
);

const at = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const frameX = (x) => G.frameOf([x, 0, Z_BEAM], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

// ---- 1. Optical breadboard base plate with feet, tapped holes, metric ruler & ISO-810 nameplate
function basePlate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7.5, -PLATE_H - FOOT_H, 1.8, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.6, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 28), { tone: "mid" }));
  }
  const seam = k.sideSeam(PLATE, -6, P, 8);
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));

  // Corner M6 socket cap bolts in countersunk rings
  const corners = k.corners(PLATE, 11);
  out.push(L(corners.map(([x, y]) => k.ring(x, y, 2.5, 0, P, 18)).join(""), { tone: "lo" }));
  out.push(D(corners.map(([x, y]) => at([x, y, 0])), { size: 0.55, tone: "mid" }));

  // Optical table 25 mm tapped hole grid along rear and front deck strips
  const holes = [];
  for (let x = -100; x <= 100; x += 25) {
    for (const y of [-46, 40]) holes.push(at([x, y, 0]));
  }
  out.push(D(holes, { size: 0.7, tone: "lo" }));

  // Front metric scale strip (ticks rooted on strip edge)
  const strip = { x: -102, y: PLATE.y + PLATE.d - 15, w: 158, d: 7, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.6, 0.7, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3.5, 0.7]), at([strip.x + strip.w - 2, strip.y + 3.5, 0.7])], { size: 0.45 }));

  // Engraved ISO-810 spec plate on front-right deck
  const tag = { x: 66, y: PLATE.y + PLATE.d - 22, w: 54, d: 15, r: 1.5 };
  out.push(S(k.slabOf(tag, 0, 0.9, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(tag, 1.5), 0.9, P, 3), { tone: "faint" }));
  out.push(k.faceTextSvg(k.topMatrix([tag.x + 27, tag.y + 5.6], 0.9, P, "x"), "ISO-810", { size: 3.1, tone: "hi", anchor: "middle" }));
  // Three micro spec rule lines (text stand-in -> free: true)
  out.push(L(k.lineOnTop([tag.x + 8, tag.y + 9.4], [tag.x + 46, tag.y + 9.4], 0.9, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([tag.x + 8, tag.y + 11.4], [tag.x + 36, tag.y + 11.4], 0.9, P), { tone: "faint", free: true }));
  out.push(D([at([tag.x + 3.4, tag.y + 7.5, 0.9]), at([tag.x + tag.w - 3.4, tag.y + 7.5, 0.9])], { size: 0.45 }));
  return out.join("");
}

// ---- 2. Precision stainless guide rail + end stanchions
function stanchionAt(xCenter, y) {
  const plan = { x: xCenter - 6, y: y - 7, w: 12, d: 14, r: 1.6 };
  const seam = k.sideSeam(plan, 6, P, 3);
  return [
    S(k.slabOf(plan, 0, 15.5, P, 3, 0.6), { tone: "mid", inner: L(seam, { tone: "faint" }) }),
    D([at([xCenter - 3, y - 4, 15.5]), at([xCenter + 3, y + 4, 15.5])], { size: 0.45, tone: "lo" }),
  ].join("");
}

function railRod(y) {
  const F = G.frameOf([0, y, RAIL_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  return S(G.disc(RAIL_X0 + 2, RAIL_X1 - 2, RAIL_R, F, P, { steps: 28, rims: "none" }), { tone: "hi", crease: "none" });
}

// ---- 3. Linear rail carriage + post + optional thumbscrew lock
function carriageBase(x, width, hasThumb = true) {
  const out = [];
  const hw = width / 2;
  // Back rail bushing
  const Fb = G.frameOf([x, -RAIL_Y, RAIL_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  out.push(S(G.disc(-hw - 1.5, hw + 1.5, 5.2, Fb, P, { steps: 28 }), { tone: "mid" }));
  // Bridge plate spanning both rails
  const deck = { x: x - hw, y: -RAIL_Y - 5, w: width, d: RAIL_Y * 2 + 10, r: 2 };
  const seam = k.sideSeam(deck, 14, P, 3);
  out.push(S(k.slabOf(deck, 11.5, 5.5, P, 3, 0.5), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(D([at([x - hw + 3, -18, 17]), at([x + hw - 3, -18, 17]), at([x - hw + 3, 18, 17]), at([x + hw - 3, 18, 17])], { size: 0.42, tone: "lo" }));
  // Front rail bushing
  const Ff = G.frameOf([x, RAIL_Y, RAIL_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  out.push(S(G.disc(-hw - 1.5, hw + 1.5, 5.2, Ff, P, { steps: 28 }), { tone: "mid" }));
  // Knurled locking thumbscrew on front rail bushing
  if (hasThumb) {
    const ty = RAIL_Y + 7;
    out.push(S(k.cylinder(x, ty, 3.2, RAIL_Z + 1.5, 7.5, P, 24), { tone: "hi" }));
    out.push(L(k.knurl(x, ty, 3.2, RAIL_Z + 5.2, RAIL_Z + 9, 20, P), { tone: "lo" }));
    out.push(L(k.sideArc(x, ty, 3.2, RAIL_Z + 5.2, P, 16), { tone: "faint" }));
  }
  return out.join("");
}

// ---- 4. Polariser Stage (Input 0 deg H, or Output 45 deg)
function polariserStage(x, angleDeg, tagText) {
  const out = [];
  out.push(carriageBase(x, 16, true));
  // Vertical pedestal post & collar
  out.push(S(k.cylinder(x, 0, 6.2, 17, 4, P, 28), { tone: "lo" }));
  out.push(S(k.cylinder(x, 0, 4.0, 21, 12, P, 24), { tone: "mid", crease: "none" }));

  // Outer graduated optical mount ring along +x
  const F = frameX(x);
  const body = G.solidOf(
    [[-8.5, 19.5], [-7.5, 21], [-3, 21], [-2.5, 22.5], [2.5, 22.5], [3, 21], [7.5, 21], [8.5, 19.5]],
    F, P, { bevel: 0.7 },
  );
  const knurl = G.ribsOf(F, -2.5, 2.5, 22.5, 56, P, { fade: [0.08, 0.5], seams: true });
  out.push(S(body, { tone: "hi", inner: k.fadedSvg(knurl, { tone: "lo" }) }));

  // Front retaining flange & recessed calcite polariser aperture
  out.push(S(G.ringBand(7.5, 9.2, 11.5, 19.2, F, P, { steps: 56 }), { tone: "mid" }));
  // Bolt circle on front face
  out.push(D(G.dotsOf(F, 9.2, 15.5, 6, P, { all: true }), { size: 0.48, tone: "lo" }));
  // Recessed dark glass aperture disc
  out.push(S(G.disc(6.2, 7.6, 11.4, F, P, { steps: 48 }), { tone: "lo", crease: "none" }));
  out.push(L(G.circleOf(F, 7.6, 11.2, P, 48), { tone: "mid" }));

  // Transmission axis indicator across the aperture (0 deg = horizontal along y, 45 deg = tilted)
  const rad = (angleDeg * Math.PI) / 180;
  const p0 = G.pointOf(F, 7.8, 10.8, rad);
  const p1 = G.pointOf(F, 7.8, 10.8, rad + Math.PI);
  out.push(L(k.segment(p0, p1, P), { tone: "lit" }));
  // Top rotation vernier lug (shows orientation physically)
  const lug = { x: x - 3, y: -3.2, w: 6, d: 6.4, r: 1.2 };
  out.push(S(k.slabOf(lug, Z_BEAM + 20.5, 5.5, P, 3, 0.4), { tone: "hi" }));
  out.push(D([at([x, 0, Z_BEAM + 26])], { size: 0.55, tone: "lit" }));
  // Micro engraved angle tag on top of carriage deck
  out.push(k.faceTextSvg(k.topMatrix([x, 15], 17, P, "x"), tagText, { size: 2.3, tone: "mid", anchor: "middle" }));
  return out.join("");
}

// ---- 5. Neodymium Ring Magnet Pole Piece (Rear & Front rings framing the Faraday crystal)
function magnetRing(x, isFront) {
  const out = [];
  out.push(carriageBase(x, 12, false));
  // Heavy cradle saddle connecting deck to magnet ring
  const saddle = { x: x - 5, y: -15, w: 10, d: 30, r: 2 };
  out.push(S(k.slabOf(saddle, 17, 15, P, 3, 0.5), { tone: "lo" }));
  // Turned NdFeB magnet ring shell along +x
  const F = frameX(x);
  const prof = isFront
    ? [[-6.5, 22], [-5.8, 24], [-1.5, 24], [-1, 22.8], [5.8, 22.8], [6.5, 21.2]]
    : [[-6.5, 21.2], [-5.8, 22.8], [1, 22.8], [1.5, 24], [5.8, 24], [6.5, 22]];
  const ribs = G.ribsOf(F, isFront ? -5.8 : 1.5, isFront ? -1.5 : 5.8, 24, 48, P, { fade: [0.08, 0.5], seams: true });
  out.push(S(G.solidOf(prof, F, P, { bevel: 0.6 }), { tone: "mid", inner: k.fadedSvg(ribs, { tone: "lo" }) }));
  // Recessed bore & magnetic flux ring
  out.push(S(G.ringBand(5.8, 6.8, 12.2, 20.6, F, P, { steps: 52 }), { tone: "hi" }));
  out.push(S(G.disc(4.5, 5.9, 12.0, F, P, { steps: 48 }), { tone: "lo", crease: "none" }));
  out.push(D(G.dotsOf(F, 6.8, 16.8, 8, P, { all: true }), { size: 0.45, tone: "lo" }));
  return out.join("");
}

// ---- 6. Centre TGG Magneto-Optic Faraday Crystal Core (fixed at x = 0)
function faradayCore() {
  const out = [];
  out.push(carriageBase(0, 20, false));
  // Precision thermal cradle block with recessed side seam
  const cradle = { x: -9, y: -18, w: 18, d: 36, r: 2.4 };
  const seam = k.sideSeam(cradle, 24, P, 3);
  out.push(S(k.slabOf(cradle, 17, 17, P, 3, 0.7), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(D([at([-5.5, -13, 34]), at([5.5, -13, 34]), at([-5.5, 13, 34]), at([5.5, 13, 34])], { size: 0.48, tone: "lo" }));

  // Brass/steel thermal sleeve gripping the TGG crystal
  const F = frameX(0);
  out.push(S(G.solidOf([[-9.5, 15.5], [-8.5, 17], [8.5, 17], [9.5, 15.5]], F, P, { bevel: 0.5 }), { tone: "mid" }));
  // Lit TGG magneto-optic crystal rod (the active heart of the isolator)
  out.push(S(G.solidOf([[-11.2, 9.6], [-10.4, 10.6], [10.4, 10.6], [11.2, 9.6]], F, P, { bevel: 0.45 }), { tone: "hi", lit: true }));
  // Crystal end-facet aperture ring
  out.push(L(G.circleOf(F, 11.2, 8.2, P, 40), { tone: "lit" }));
  // Top magnetic flux polarity bar (B ->)
  const cap = { x: -7, y: -5, w: 14, d: 10, r: 1.5 };
  out.push(S(k.slabOf(cap, Z_BEAM + 15.5, 4.2, P, 3, 0.4), { tone: "hi" }));
  out.push(k.faceTextSvg(k.topMatrix([0, 0.8], Z_BEAM + 19.7, P, "x"), "TGG 45°", { size: 2.3, tone: "hi", anchor: "middle" }));
  return out.join("");
}

// ---- SVG fallback laser beam (shown only if WebGL is unavailable)
function fallbackBeam() {
  return `<g class="iso-fallback">
    <path data-fb="in" class="iso-line" data-tone="red" d="${k.segment([-126, 0, Z_BEAM], [-38, 0, Z_BEAM], P)}" style="stroke-width:1.8"/>
    <path data-fb="out" class="iso-line" data-tone="red" d="${k.segment([38, 0, Z_BEAM], [126, 0, Z_BEAM], P)}" style="stroke-width:1.8"/>
  </g>`;
}

// ---- Assemble back SVG (base + back rail) and front SVG (5 stages + front rail)
// Actually: the WebGL beam renders OVER the SVG with exact analytic bore-gap occlusion in world space!
// That guarantees zero beam bleed over opaque housings while glowing crisply in every gap & out the aperture.
const mainSvg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  className: "oi-svg",
  label:
    "Explodable Optical Isolator (ISO-810) mounted on twin optical rails over a breadboard plate. Five precision coaxial assemblies slide apart along the rails: input 0-degree polariser, rear magnet ring, central TGG Faraday crystal core, front magnet ring, and output 45-degree polariser. Forward light rotates 45 degrees and transmits; backward light rotates another 45 degrees to 90 degrees and is blocked at the input polariser.",
  body: [
    basePlate(),
    // Back rail (y = -RAIL_Y): far stanchion, rod (behind back bushings), near stanchion
    stanchionAt(RAIL_X0 - 4, -RAIL_Y),
    railRod(-RAIL_Y),
    // Front rail far stanchion + rod painted BEFORE carriages so cylindrical bushings cleanly wrap the rod
    stanchionAt(RAIL_X0 - 4, RAIL_Y),
    railRod(RAIL_Y),
    `<g data-stage="inPol">${polariserStage(STAGES.inPol.rest, 0, "0° H")}</g>`,
    `<g data-stage="mag1">${magnetRing(STAGES.mag1.rest, false)}</g>`,
    `<g data-stage="core">${faradayCore()}</g>`,
    `<g data-stage="mag2">${magnetRing(STAGES.mag2.rest, true)}</g>`,
    `<g data-stage="outPol">${polariserStage(STAGES.outPol.rest, 45, "45°")}</g>`,
    // Near end stanchions (+x) painted AFTER all carriages
    stanchionAt(RAIL_X1 + 4, -RAIL_Y),
    stanchionAt(RAIL_X1 + 4, RAIL_Y),
    fallbackBeam(),
  ],
});

const DATA = {
  P,
  cam: glCamera(P),
  width: WIDTH,
  height: HEIGHT,
  isLight,
  zBeam: Z_BEAM,
  stages: STAGES,
};

// ---- World-space WebGL shader for the laser beam + polarisation wavefront pulses
const FRAG = `
uniform float uExplode;
uniform float uDir;       // +1.0 forward, -1.0 backward
uniform float uTrans;     // transmitted intensity (0..1)
uniform float uLeak;      // leaked intensity past blocking polariser (0..1)
uniform float uLam;       // wavelength nm (700..920)
uniform float uLightTheme;

vec3 wavelengthColor(float nm) {
  if (nm < 740.0) return vec3(1.0, 0.24, 0.16);
  if (nm < 840.0) return vec3(1.0, 0.16, 0.30);
  return vec3(0.92, 0.22, 0.56);
}

// Returns 1.0 if point P is hidden behind a solid cylindrical optic barrel from camera view V
float barrelBlocked(vec3 P, vec3 V, float xMid, float halfL, float rOut) {
  // Intersect ray P + t*V (t > 0) with cylinder (y^2 + (z - Z_BEAM)^2 <= rOut^2, x in [xMid-halfL, xMid+halfL])
  vec2 ro = vec2(P.y, P.z - ${Z_BEAM.toFixed(1)});
  vec2 rd = vec2(V.y, V.z);
  float a = dot(rd, rd);
  float b = dot(ro, rd);
  float c = dot(ro, ro) - rOut * rOut;
  float disc = b * b - a * c;
  if (disc < 0.0) return 0.0;
  float sq = sqrt(disc);
  float t0 = (-b - sq) / max(a, 1e-5);
  float t1 = (-b + sq) / max(a, 1e-5);
  // Also clip by x slabs [xMid - halfL, xMid + halfL]
  float tx0 = (xMid - halfL - P.x) / V.x;
  float tx1 = (xMid + halfL - P.x) / V.x;
  float tEnter = max(max(t0, min(tx0, tx1)), 0.0);
  float tExit  = min(t1, max(tx0, tx1));
  if (tExit <= tEnter) return 0.0;
  // Soft 1.2-unit anti-aliased edge
  return smoothstep(0.0, 2.2, tExit - tEnter);
}

// Distance from pixel ray to world segment [x0, x1] on optical axis (y=0, z=Z_BEAM)
float beamGlow(vec3 p0, vec3 V, float x0, float x1, float radius, float fadeL, float fadeR, out float xHit, out vec3 segPt) {
  vec3 w0 = p0 - vec3(0.0, 0.0, ${Z_BEAM.toFixed(1)});
  float a = dot(V, V);
  float b = V.x;
  float d = dot(V, w0);
  float e = w0.x;
  float denom = max(a - b * b, 1e-5);
  float s = clamp((a * e - b * d) / denom, x0, x1);
  segPt = vec3(s, 0.0, ${Z_BEAM.toFixed(1)});
  float tc = dot(segPt - p0, V);
  vec3 closest = p0 + tc * V;
  float dist = length(closest - segPt);
  xHit = s;
  float endFade = smoothstep(x0 - 0.5, x0 + fadeL, s) * smoothstep(x1 + 0.5, x1 - fadeR, s);
  float core = exp(-(dist * dist) / (2.0 * radius * radius));
  float halo = exp(-(dist * dist) / (2.0 * (radius * 3.8) * (radius * 3.8))) * 0.34;
  return (core + halo) * endFade;
}

void main() {
  vec2 vb = viewOf(gl_FragCoord.xy);
  vec3 p0 = rayOf(vb);
  vec3 V = towardViewer();

  float e = uExplode;
  float xIn  = ${STAGES.inPol.rest.toFixed(1)}  + ${STAGES.inPol.shift.toFixed(1)} * e;
  float xM1  = ${STAGES.mag1.rest.toFixed(1)}   + ${STAGES.mag1.shift.toFixed(1)}  * e;
  float xC   = 0.0;
  float xM2  = ${STAGES.mag2.rest.toFixed(1)}   + ${STAGES.mag2.shift.toFixed(1)}  * e;
  float xOut = ${STAGES.outPol.rest.toFixed(1)} + ${STAGES.outPol.shift.toFixed(1)} * e;

  float segs[12];
  segs[0] = -142.0;       segs[1] = xIn - 8.5;
  segs[2] = xIn + 7.6;    segs[3] = xM1 - 6.2;
  segs[4] = xM1 + 5.9;    segs[5] = xC - 10.6;
  segs[6] = xC + 10.6;    segs[7] = xM2 - 6.2;
  segs[8] = xM2 + 5.9;    segs[9] = xOut - 8.5;
  segs[10] = xOut + 7.6;  segs[11] = 142.0;

  float power[6];
  if (uDir > 0.0) {
    power[0] = 1.0; power[1] = 0.96; power[2] = 0.95; power[3] = 0.95; power[4] = 0.94; power[5] = uTrans;
  } else {
    power[5] = 1.0; power[4] = 0.96; power[3] = 0.94; power[2] = 0.94; power[1] = 0.92; power[0] = uLeak;
  }

  vec3 col = wavelengthColor(uLam);
  float glowSum = 0.0;
  float pulseSum = 0.0;

  for (int i = 0; i < 6; i++) {
    float a = segs[i * 2];
    float b = segs[i * 2 + 1];
    if (b - a < 1.8) continue;
    float xHit;
    vec3 segPt;
    float fadeL = (i == 0) ? 28.0 : 1.8;
    float fadeR = (i == 5) ? 28.0 : 1.8;
    float g = beamGlow(p0, V, a, b, 1.45, fadeL, fadeR, xHit, segPt);
    // Analytic 3D cylinder occlusion by every barrel nearer the viewer than this segment
    float occ = 0.0;
    if (i < 1) occ = max(occ, barrelBlocked(segPt, V, xIn,  8.8, 22.0));
    if (i < 2) occ = max(occ, barrelBlocked(segPt, V, xM1,  6.5, 23.6));
    if (i < 3) occ = max(occ, barrelBlocked(segPt, V, xC,  10.8, 17.2));
    if (i < 4) occ = max(occ, barrelBlocked(segPt, V, xM2,  6.5, 23.6));
    if (i < 5) occ = max(occ, barrelBlocked(segPt, V, xOut, 8.8, 22.0));
    g *= (1.0 - occ);
    float p = power[i];
    if (p > 0.001 && g > 0.0005) {
      float wave = 0.88 + 0.12 * sin(xHit * 0.24 - uDir * uTime * 7.5);
      glowSum += g * p * wave;
      float crest = pow(max(0.0, sin(xHit * 0.14 - uDir * uTime * 5.2)), 6.0);
      pulseSum += g * p * crest * 0.45;
    }
  }

  // Soft aperture stop-flare when backward beam is extinguished at the input polariser
  float blockFlare = 0.0;
  if (uDir < 0.0) {
    vec3 hitPt = vec3(xIn + 8.0, 0.0, ${Z_BEAM.toFixed(1)});
    float tc = dot(hitPt - p0, V);
    float dHit = length((p0 + tc * V) - hitPt);
    float blocked = clamp(1.0 - uLeak, 0.0, 1.0);
    blockFlare = exp(-(dHit * dHit) / 28.0) * blocked * (0.45 + 0.12 * sin(uTime * 5.0));
  }

  // Canvas-edge soft window so glow always hits 0 before edge
  vec2 edge = smoothstep(vec2(0.0), vec2(26.0), vb) * smoothstep(vec2(0.0), vec2(26.0), uView - vb);
  float mask = edge.x * edge.y;
  glowSum *= mask;
  pulseSum *= mask;
  blockFlare *= mask;

  if (uLightTheme > 0.5) {
    // Light theme: saturated paper ink with pale hot core, premultiplied alpha
    float inkA = clamp(1.0 - exp(-(glowSum * 1.45 + blockFlare * 0.9)), 0.0, 0.94);
    vec3 baseInk = mix(col * 0.78, vec3(1.0, 0.78, 0.72), clamp(glowSum * 0.55 + pulseSum, 0.0, 0.8));
    vec3 flareInk = vec3(0.95, 0.45, 0.12);
    vec3 rgb = mix(baseInk, flareInk, clamp(blockFlare * 0.7, 0.0, 0.6));
    gl_FragColor = vec4(rgb * inkA, inkA);
  } else {
    // Dark theme: additive HDR screen glow with white-hot core
    vec3 hdr = col * (glowSum * 1.65) + vec3(1.0, 0.92, 0.88) * (glowSum * glowSum * 0.95 + pulseSum)
             + vec3(1.0, 0.55, 0.18) * (blockFlare * 1.35);
    vec3 outC = tonemap(hdr, 1.05);
    float a = clamp(max(outC.r, max(outC.g, outC.b)), 0.0, 1.0);
    gl_FragColor = vec4(outC, a);
  }
}
`;

const EXTRA_CSS = `
<style>
  .oi-wrap { position: relative; }
  .oi-stage { position: relative; touch-action: pan-y; cursor: ew-resize; }
  .oi-stage > svg, .oi-stage > canvas { display: block; width: 100%; height: auto; }
  .oi-stage > canvas.oi-gl { position: absolute; inset: 0; height: 100% !important; pointer-events: none; }
  .iso:not([data-theme="light"]) .oi-stage > canvas.oi-gl { mix-blend-mode: screen; }
  .oi-stage[data-gl] .iso-fallback { display: none; }
  .oi-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 10px 14px 4px; font-size: 11.5px; color: var(--anatomy-ink-lo, #9aa1aa); border-top: 1px solid rgba(128,140,152,0.16); }
  .oi-bar label { display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
  .oi-bar input[type=range] { width: 96px; accent-color: #ef4444; cursor: pointer; }
  .oi-seg { display: inline-flex; border: 1px solid rgba(128,140,152,0.28); border-radius: 5px; overflow: hidden; }
  .oi-seg button { background: transparent; color: inherit; border: 0; padding: 3px 9px; font: inherit; cursor: pointer; }
  .oi-seg button[aria-pressed="true"] { background: rgba(239, 68, 68, 0.2); color: #f8fafc; font-weight: 600; }
  [data-theme="light"] .oi-seg button[aria-pressed="true"] { background: rgba(200, 35, 50, 0.14); color: #18181b; }
  /* Compact embedded mode when hosted inside QuantumLab's Inspector */
  body.embed { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  body.embed .iso-page, body.embed main { margin: 0; padding: 0; max-width: none; }
  body.embed .iso-figure { margin: 0; }
  body.embed .iso-plate { margin: 0; padding: 24px 8px 22px; border-radius: 10px; max-width: none; width: 100%; box-shadow: none; }
  body.embed .iso-plate-corners { inset: 7px 10px; }
  body.embed .iso-plate-corner { font-size: 9px; }
  body.embed .iso-plate-corner[data-corner="hint"] { display: none; }
  body.embed .iso-plate-corner[data-corner="title"] { max-width: 72%; overflow: hidden; text-overflow: ellipsis; }
  body.embed .iso-caption, body.embed .iso-keys { display: none; }
  body.embed .oi-bar { padding: 6px 8px 2px; gap: 5px 8px; font-size: 10.5px; }
  body.embed .oi-bar input[type=range] { width: 52px; }
  body.embed .oi-seg button { padding: 2px 6px; }
</style>
`;

const LIVE = `
const DATA = ${JSON.stringify(DATA)};
const FRAG = ${JSON.stringify(FRAG)};
const P = DATA.P;
if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

const stage = document.querySelector(".oi-stage");
const canvas = stage.querySelector("canvas.oi-gl");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const els = Object.fromEntries(Object.keys(DATA.stages).map((k) => [k, stage.querySelector('[data-stage="' + k + '"]')]));
const uiExplode = document.getElementById("oi-explode");
const uiLam = document.getElementById("oi-lam");
const uiLamVal = document.getElementById("oi-lam-val");
const btnFwd = document.getElementById("oi-fwd");
const btnBwd = document.getElementById("oi-bwd");
const btnReal = document.getElementById("oi-real");
const btnIdeal = document.getElementById("oi-ideal");

let targetExplode = 0.0, explode = 0.0;
let dir = 1;           // +1 forward, -1 backward
let lam = 810;         // nm
let ideal = false;
let touring = !still.matches && new URLSearchParams(location.search).get("embed") !== "1";
let clock = 0, last = 0, frame = 0, visible = true, idleTimer = 0;

// Exact optics.py isolator physics: theta(lam) = 45 * (810 / lam)^2
function physics() {
  const T0 = ideal ? 1.0 : 0.92;
  const isoDb = ideal ? Infinity : 35.0;
  const theta = ideal ? 45.0 : 45.0 * (810 / lam) * (810 / lam);
  const rad = (d) => (d * Math.PI) / 180;
  const fwd = T0 * Math.pow(Math.cos(rad(theta - 45)), 2);
  const bwd = T0 * Math.pow(Math.cos(rad(45 + theta)), 2) + (ideal ? 0 : T0 * Math.pow(10, -isoDb / 10));
  const effIso = bwd <= 1e-12 ? Infinity : -10 * Math.log10(bwd);
  return { theta, fwd, bwd, effIso };
}

const gl = glLayer({
  canvas,
  fragment: FRAG,
  view: [DATA.width, DATA.height],
  camera: DATA.cam,
  uniforms: ["uExplode", "uDir", "uTrans", "uLeak", "uLam", "uLightTheme"],
});
if (gl) stage.setAttribute("data-gl", "1");

function syncUi() {
  btnFwd.setAttribute("aria-pressed", String(dir > 0));
  btnBwd.setAttribute("aria-pressed", String(dir < 0));
  btnReal.setAttribute("aria-pressed", String(!ideal));
  btnIdeal.setAttribute("aria-pressed", String(ideal));
  uiLam.disabled = ideal;
  uiLamVal.textContent = (ideal ? 810 : lam) + " nm";
}

function paint(tSec) {
  for (const [key, cfg] of Object.entries(DATA.stages)) {
    els[key].setAttribute("transform", translateAlong(P, [cfg.shift * explode, 0, 0]));
  }
  const ph = physics();
  if (gl) {
    gl.draw({
      uExplode: explode,
      uDir: dir,
      uTrans: ph.fwd,
      uLeak: Math.min(1, ph.bwd * 8.0), // amplify tiny leakage slightly for visibility when detuned
      uLam: ideal ? 810 : lam,
      uLightTheme: DATA.isLight ? 1.0 : 0.0,
    }, tSec);
  }
  const modeStr = ideal ? "Ideal" : "Real";
  const dirStr = dir > 0
    ? "Forward · T = " + (ph.fwd * 100).toFixed(1) + "%"
    : "Backward · " + (isFinite(ph.effIso) ? ph.effIso.toFixed(1) + " dB blocked" : "∞ dB blocked");
  const txt = modeStr + " · θ = " + ph.theta.toFixed(1) + "° · " + dirStr;
  if (readout && readout.textContent !== txt) readout.textContent = txt;
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
  last = now;
  clock += dt;
  const calm = still.matches;
  if (touring) {
    // Calm idle tour: assemble -> explode -> flip backward -> re-assemble
    const cycle = clock % 12;
    targetExplode = cycle < 2.5 ? 0 : cycle < 8.5 ? 1 : 0;
    const nextDir = cycle >= 5.5 && cycle < 9.5 ? -1 : 1;
    if (nextDir !== dir) { dir = nextDir; syncUi(); }
    uiExplode.value = String(Math.round(targetExplode * 100));
  }
  explode = calm ? targetExplode : explode + (targetExplode - explode) * (1 - Math.exp(-dt / 0.24));
  if (Math.abs(targetExplode - explode) < 0.001) explode = targetExplode;
  paint(calm ? 0 : clock);
  frame = visible && (!calm || Math.abs(targetExplode - explode) > 0.001) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const hold = () => { touring = false; clearTimeout(idleTimer); run(); };

uiExplode.addEventListener("input", () => { hold(); targetExplode = Number(uiExplode.value) / 100; });
uiLam.addEventListener("input", () => { hold(); lam = Number(uiLam.value); syncUi(); paint(clock); });
btnFwd.addEventListener("click", () => { hold(); dir = 1; syncUi(); paint(clock); });
btnBwd.addEventListener("click", () => { hold(); dir = -1; syncUi(); paint(clock); });
btnReal.addEventListener("click", () => { hold(); ideal = false; syncUi(); paint(clock); });
btnIdeal.addEventListener("click", () => { hold(); ideal = true; syncUi(); paint(clock); });

// Drag horizontally on the figure to smoothly explode/close
let dragging = false, dragX = 0, dragStart = 0;
stage.addEventListener("pointerdown", (e) => {
  hold(); dragging = true; dragX = e.clientX; dragStart = targetExplode;
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  targetExplode = Math.max(0, Math.min(1, dragStart + (e.clientX - dragX) / 180));
  uiExplode.value = String(Math.round(targetExplode * 100));
});
stage.addEventListener("pointerup", () => { dragging = false; });

// Allow parent QuantumLab mock-up to drive this cutaway live via postMessage
window.addEventListener("message", (e) => {
  const m = e.data;
  if (!m || m.type !== "isolator") return;
  hold();
  if (typeof m.explode === "number") { targetExplode = Math.max(0, Math.min(1, m.explode)); uiExplode.value = String(Math.round(targetExplode * 100)); }
  if (typeof m.dir === "number") dir = m.dir >= 0 ? 1 : -1;
  if (typeof m.lam === "number") { lam = Math.max(700, Math.min(920, m.lam)); uiLam.value = String(lam); }
  if (typeof m.ideal === "boolean") ideal = m.ideal;
  syncUi();
  paint(clock);
});

new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
syncUi();
paint(0);
run();
`;

const controlsHtml = `
<div class="oi-bar">
  <label>Explode <input id="oi-explode" type="range" min="0" max="100" value="0"></label>
  <span class="oi-seg" role="group" aria-label="Beam direction">
    <button id="oi-fwd" aria-pressed="true">Forward →</button>
    <button id="oi-bwd" aria-pressed="false">← Backward</button>
  </span>
  <label>λ <input id="oi-lam" type="range" min="700" max="920" value="810"> <span id="oi-lam-val">810 nm</span></label>
  <span class="oi-seg" role="group" aria-label="Device mode">
    <button id="oi-real" aria-pressed="true">Real</button>
    <button id="oi-ideal" aria-pressed="false">Ideal</button>
  </span>
</div>`;

const body = EXTRA_CSS + k.plateHtml({
  fig: "ISO-810",
  title: "Optical isolator — exploded cutaway",
  hint: "Drag stage or slide Explode · switch direction",
  readout: "Real · θ = 45.0° · Forward · T = 92.0%",
  keys: [
    { mark: "lit", label: "TGG Faraday crystal core & polariser transmission axes (0° → 45°)" },
    { mark: "red", label: "810 nm laser beam — passes forward, extinguished backward" },
  ],
  caption:
    "A Faraday optical isolator on twin rails. Forward H-polarised light rotates +45° in the TGG crystal inside the NdFeB ring magnets and passes the 45° output polariser. Backward reflections rotate another +45° to 90° and are extinguished at the 0° input polariser; detuning λ shifts θ(λ) = 45°(λ₀/λ)² in Real mode.",
  body: `<div class="oi-wrap"><div class="oi-stage" tabindex="0" aria-label="Explodable optical isolator cutaway">${mainSvg}<canvas class="oi-gl"></canvas></div>${controlsHtml}</div>`,
});

const outName = isLight ? "anatomy-isolator-light.html" : "anatomy-isolator.html";
writeFileSync(
  join(OUT_DIR, outName),
  k.pageHtml({ title: "Optical isolator — Anatomy cutaway", theme, body, script: kitScript() + glScript() + LIVE, width: 690 }),
);
console.log("wrote", join("static", "mockups", outName));
