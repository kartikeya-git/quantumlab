import React, { useMemo } from 'react';
import * as k from '../anatomy/iso-kit.mjs';
import * as G from '../anatomy/lathe.mjs';
import * as T from '../anatomy/tube.mjs';

export type IconKind =
  | 'laser'
  | 'crystal'
  | 'mirror'
  | 'retro'
  | 'splitter'
  | 'isolator'
  | 'waveplate'
  | 'phase'
  | 'lens'
  | 'fiber'
  | 'detector';

export function iconKindOf(type: string): IconKind {
  if (['laser', 'emitter', 'sld', 'fock', 'entangled'].includes(type)) return 'laser';
  if (['spdc', 'shg'].includes(type)) return 'crystal';
  if (type === 'retro') return 'retro';
  if (['mirror', 'coupler', 'grating', 'slm'].includes(type)) return 'mirror';
  if (['bs', 'pbs', 'dichroic'].includes(type)) return 'splitter';
  if (['isolator', 'faraday', 'pockels'].includes(type)) return 'isolator';
  if (type === 'phase') return 'phase';
  if (['hwp', 'qwp', 'polarizer', 'birefringent', 'displacer', 'qplate'].includes(type)) return 'waveplate';
  if (['collimator', 'fbs', 'fpc', 'fatt', 'fcirc'].includes(type)) return 'fiber';
  if (['spad', 'powermeter', 'camera', 'spectrometer', 'polarimeter', 'bhd'].includes(type)) return 'detector';
  return 'lens';
}

interface BuiltIcon {
  base: string;
  backPart: string;
  midPart: string;
  frontPart: string;
  beamOverlay: string;
  explodeBack: [number, number];
  explodeFront: [number, number];
  explodeMid: [number, number];
}

// Cache generated Anatomy SVG geometry per component type so 47+ icons render instantaneously at 60 fps!
const ICON_CACHE = new Map<string, BuiltIcon>();

const W = 96;
const H = 74;

function buildIconGeometry(type: string): BuiltIcon {
  const cached = ICON_CACHE.get(type);
  if (cached) return cached;

  const kind = iconKindOf(type);
  const P = k.fitProjection(
    k.boxCorners({ x: -34, y: -26, w: 68, d: 52, r: 0 }, -6, 44),
    W,
    H,
    { pad: 6, headroom: 2, azimuth: 38, elevation: 29 },
  );
  const S = (paths: unknown, style: Record<string, unknown>) => k.solidSvg(paths, style);
  const L = (d: string, style: Record<string, unknown>) => k.lineSvg(d, style);
  const frameX = (x: number, z = 24) => G.frameOf([x, 0, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const pt = (p: [number, number, number]) => k.iso(p, P) as [number, number];
  const vec = (dx: number, dy: number, dz: number): [number, number] => {
    const a = pt([0, 0, 0]);
    const b = pt([dx, dy, dz]);
    return [Number((b[0] - a[0]).toFixed(1)), Number((b[1] - a[1]).toFixed(1))];
  };

  // Shared miniature optical pedestal base
  const pedBase =
    kind === 'fiber' && type !== 'collimator'
      ? S(k.slabOf({ x: -24, y: -15, w: 48, d: 30, r: 4 }, 0, 5, P, 4), { tone: 'lo' })
      : S(k.cylinder(0, 0, 12, 0, 4, P, 22), { tone: 'lo' }) +
        S(k.cylinder(0, 0, 4.2, 4, 11, P, 16), { tone: 'mid', crease: 'none' });

  let backPart = '';
  let midPart = '';
  let frontPart = '';
  let beamOverlay = '';
  let explodeBack: [number, number] = vec(-8, 0, 0);
  let explodeMid: [number, number] = [0, 0];
  let explodeFront: [number, number] = vec(8, 0, 0);

  if (kind === 'laser') {
    const bodyPlan = { x: -28, y: -12, w: 34, d: 24, r: 3 };
    backPart = S(k.slabOf(bodyPlan, 13, 22, P, 4, 0.5), { tone: 'mid' });
    midPart = S(G.disc(-6, 8, 6, frameX(6, 24), P, { steps: 24 }), { tone: 'hi', lit: true });
    frontPart = S(G.solidOf([[0, 10], [10, 10], [10, 6.5], [16, 6.5]], frameX(10, 24), P, { steps: 26 }), { tone: 'hi' });
    const a = pt([22, 0, 24]);
    const b = pt([44, 0, 24]);
    beamOverlay = `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${type === 'entangled' || type === 'fock' ? '#a78bfa' : '#ff4d5e'}" stroke-width="2.4" stroke-linecap="round"/>`;
    explodeBack = vec(-7, 0, 0);
    explodeFront = vec(9, 0, 0);
  } else if (kind === 'splitter') {
    const triBack = [[-13, -13], [13, -13], [-13, 13]];
    const triFront = [[13, -13], [13, 13], [-13, 13]];
    const film = [[-13, 12], [12, -13], [13.5, -11.5], [-11.5, 13.5]];
    backPart = S(k.extrude(triBack, 14, 24, P, { bevel: 0.5 }), { tone: 'hi', lit: true });
    midPart = S(k.extrude(film, 14.5, 23, P), { tone: 'hi', lit: true, flat: true });
    frontPart = S(k.extrude(triFront, 14, 24, P, { bevel: 0.5 }), { tone: 'mid' });
    const pIn = pt([-34, 0, 26]);
    const p0 = pt([0, 0, 26]);
    const pT = pt([34, 0, 26]);
    const pR = pt([0, -28, 26]);
    const colR = type === 'pbs' ? '#38bdf8' : '#ff4d5e';
    beamOverlay = `<path d="M${pIn[0].toFixed(1)},${pIn[1].toFixed(1)} L${pT[0].toFixed(1)},${pT[1].toFixed(1)}" stroke="#ff4d5e" stroke-width="2" stroke-linecap="round"/><path d="M${p0[0].toFixed(1)},${p0[1].toFixed(1)} L${pR[0].toFixed(1)},${pR[1].toFixed(1)}" stroke="${colR}" stroke-width="2" stroke-linecap="round"/>`;
    explodeBack = vec(-9, -9, 0);
    explodeFront = vec(9, 9, 0);
  } else if (kind === 'crystal') {
    backPart = S(k.slabOf({ x: -20, y: -14, w: 40, d: 28, r: 3 }, 13, 9, P, 4), { tone: 'mid' });
    midPart = S(k.slabOf({ x: -12, y: -6, w: 24, d: 12, r: 1 }, 22, 9, P, 2), { tone: 'hi', lit: true });
    frontPart = S(k.slabOf({ x: -20, y: -14, w: 40, d: 28, r: 3 }, 31, 6, P, 4), { tone: 'hi' });
    const pIn = pt([-34, 0, 26]);
    const p0 = pt([0, 0, 26]);
    const pS = pt([34, 10, 26]);
    const pI = pt([34, -10, 26]);
    beamOverlay = `<line x1="${pIn[0].toFixed(1)}" y1="${pIn[1].toFixed(1)}" x2="${p0[0].toFixed(1)}" y2="${p0[1].toFixed(1)}" stroke="#a78bfa" stroke-width="2.4" stroke-linecap="round"/><line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${pS[0].toFixed(1)}" y2="${pS[1].toFixed(1)}" stroke="#ff4d5e" stroke-width="1.8" stroke-linecap="round"/><line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${pI[0].toFixed(1)}" y2="${pI[1].toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round"/>`;
    explodeBack = vec(0, 0, -4);
    explodeFront = vec(0, 0, 11);
  } else if (kind === 'mirror' || kind === 'retro') {
    backPart = S(k.slabOf({ x: 5, y: -14, w: 7, d: 28, r: 2 }, 12, 28, P, 3), { tone: 'mid' });
    midPart = S(G.disc(-2, 3, 12, frameX(0, 26), P, { steps: 26 }), { tone: 'mid' });
    frontPart =
      kind === 'retro'
        ? S(k.extrude([[-12, 0], [4, -14], [4, 14]], 14, 24, P), { tone: 'hi', lit: true })
        : S(G.disc(-4, 2, 14, frameX(-6, 26), P, { steps: 28 }), { tone: 'hi', lit: true });
    const pA = pt([-32, -16, 26]);
    const pM = pt([-9, 0, 26]);
    const pB = pt([-32, 16, 26]);
    beamOverlay = `<path d="M${pA[0].toFixed(1)},${pA[1].toFixed(1)} L${pM[0].toFixed(1)},${pM[1].toFixed(1)} L${pB[0].toFixed(1)},${pB[1].toFixed(1)}" fill="none" stroke="#ff5c6c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    explodeBack = vec(8, 0, 0);
    explodeFront = vec(-8, 0, 0);
  } else if (kind === 'isolator') {
    backPart = S(G.disc(-18, -10, 12, frameX(0, 25), P, { steps: 26 }), { tone: 'mid' });
    midPart = S(G.disc(-7, 7, 13.5, frameX(0, 25), P, { steps: 28 }), { tone: 'hi', lit: true });
    frontPart = S(G.disc(10, 18, 12, frameX(0, 25), P, { steps: 26 }), { tone: 'hi' });
    const pA = pt([-34, 0, 25]);
    const pB = pt([34, 0, 25]);
    beamOverlay = `<line x1="${pA[0].toFixed(1)}" y1="${pA[1].toFixed(1)}" x2="${pB[0].toFixed(1)}" y2="${pB[1].toFixed(1)}" stroke="#f06a38" stroke-width="2.1" stroke-linecap="round"/>`;
    explodeBack = vec(-10, 0, 0);
    explodeFront = vec(10, 0, 0);
  } else if (kind === 'phase') {
    backPart = S(k.slabOf({ x: -10, y: -14, w: 20, d: 28, r: 2 }, 13, 6, P, 3), { tone: 'mid' });
    midPart = S(k.slabOf({ x: -5, y: -10, w: 10, d: 20, r: 1 }, 19, 17, P, 2), { tone: 'hi', lit: true });
    frontPart =
      S(k.cylinder(0, 0, 4.5, 36, 9, P, 20), { tone: 'hi' }) +
      L(k.knurl(0, 0, 4.5, 37, 45, 14, P), { tone: 'lo' });
    const pA = pt([-32, 0, 27]);
    const pB = pt([32, 0, 27]);
    beamOverlay = `<line x1="${pA[0].toFixed(1)}" y1="${pA[1].toFixed(1)}" x2="${pB[0].toFixed(1)}" y2="${pB[1].toFixed(1)}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>`;
    explodeBack = vec(0, 0, -2);
    explodeFront = vec(0, 0, 9);
  } else if (kind === 'waveplate') {
    backPart = S(G.solidOf([[0, 15], [4, 15], [4, 10], [0, 10]], frameX(-9, 26), P, { steps: 28 }), { tone: 'mid' });
    midPart = S(G.disc(-2.5, 2.5, 11.5, frameX(0, 26), P, { steps: 28 }), { tone: 'hi', lit: true });
    frontPart = S(G.solidOf([[0, 15], [4, 15], [4, 10], [0, 10]], frameX(7, 26), P, { steps: 28 }), { tone: 'hi' });
    const pA = pt([-32, 0, 26]);
    const p0 = pt([0, 0, 26]);
    const pB = pt([32, 0, 26]);
    beamOverlay = `<line x1="${pA[0].toFixed(1)}" y1="${pA[1].toFixed(1)}" x2="${p0[0].toFixed(1)}" y2="${p0[1].toFixed(1)}" stroke="#ff4d5e" stroke-width="2" stroke-linecap="round"/><line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${pB[0].toFixed(1)}" y2="${pB[1].toFixed(1)}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>`;
    explodeBack = vec(-8, 0, 0);
    explodeFront = vec(8, 0, 0);
  } else if (kind === 'fiber') {
    backPart = S(k.slabOf({ x: -16, y: -11, w: 32, d: 22, r: 3 }, 5, 14, P, 4), { tone: 'mid', lit: true });
    const route = G.fillet([[16, 0, 12], [28, 4, 12], [30, 18, 6], [12, 22, 4]], 6, 5, { P, tube: 2.0 });
    frontPart = T.tubePieces(route, 2.0, P, { maxLength: 20 }).map((pc: unknown) => T.tubeSvg(pc, { tone: 'hi' })).join('');
    midPart = S(k.cylinder(0, 0, 5, 19, 5, P, 20), { tone: 'hi' });
    const a = pt([-30, 0, 12]);
    const b = pt([-16, 0, 12]);
    beamOverlay = `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>`;
    explodeMid = vec(0, 0, 7);
    explodeFront = vec(4, 3, 0);
  } else if (kind === 'detector') {
    frontPart = S(G.solidOf([[0, 13], [5, 13], [5, 8], [0, 8]], frameX(-16, 26), P, { steps: 28 }), { tone: 'hi' });
    midPart = S(G.disc(-2, 3, 9.5, frameX(-4, 26), P, { steps: 24 }), { tone: 'hi', lit: true });
    backPart = S(k.slabOf({ x: 3, y: -14, w: 22, d: 28, r: 3 }, 13, 26, P, 4, 0.5), { tone: 'mid' });
    const pIn = pt([-34, 0, 26]);
    const pDie = pt([-4, 0, 26]);
    beamOverlay = `<line x1="${pIn[0].toFixed(1)}" y1="${pIn[1].toFixed(1)}" x2="${pDie[0].toFixed(1)}" y2="${pDie[1].toFixed(1)}" stroke="#ff4d5e" stroke-width="2" stroke-linecap="round"/><circle cx="${pDie[0].toFixed(1)}" cy="${pDie[1].toFixed(1)}" r="5" fill="rgba(61,220,151,0.3)" stroke="#3ddc97" stroke-width="1.5"/>`;
    explodeFront = vec(-9, 0, 0);
    explodeBack = vec(8, 0, 0);
  } else {
    // Lens, iris, slit, filter, plate, block, mode optics
    backPart = S(G.solidOf([[0, 15], [6, 15], [6, 10], [0, 10]], frameX(-10, 26), P, { steps: 28 }), { tone: 'mid' });
    midPart = S(G.solidOf([[-3.5, 9], [-1, 12, 1], [1, 12, 1], [3.5, 9]], frameX(0, 26), P, { steps: 28 }), { tone: 'hi', lit: true });
    frontPart = S(G.solidOf([[0, 14], [4, 14], [4, 10], [0, 10]], frameX(9, 26), P, { steps: 28 }), { tone: 'hi' });
    const pA = pt([-32, 0, 26]);
    const pB = pt([32, 0, 26]);
    beamOverlay = `<line x1="${pA[0].toFixed(1)}" y1="${pA[1].toFixed(1)}" x2="${pB[0].toFixed(1)}" y2="${pB[1].toFixed(1)}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>`;
    explodeBack = vec(-8, 0, 0);
    explodeFront = vec(8, 0, 0);
  }

  const built: BuiltIcon = { base: pedBase, backPart, midPart, frontPart, beamOverlay, explodeBack, explodeMid, explodeFront };
  ICON_CACHE.set(type, built);
  return built;
}

export const AnatomyPartIcon: React.FC<{
  type: string;
  hovered?: boolean;
  theme?: 'dark' | 'light';
  className?: string;
}> = ({ type, hovered = false, theme = 'dark', className = 'w-full h-[54px]' }) => {
  const icon = useMemo(() => buildIconGeometry(type), [type]);

  const tx = (v: [number, number]) => (hovered ? `translate(${v[0]}px, ${v[1]}px)` : 'translate(0px, 0px)');
  const springStyle: React.CSSProperties = {
    transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <div
      className={`iso ${className} overflow-hidden`}
      data-theme={theme}
      style={{
        filter: theme === 'dark' ? (hovered ? 'brightness(1.38) contrast(1.12)' : 'brightness(1.22) contrast(1.06)') : 'none',
        transition: 'filter 240ms ease',
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="iso-svg w-full h-full" style={{ overflow: 'hidden' }}>
        <g dangerouslySetInnerHTML={{ __html: icon.base }} />
        <g style={{ ...springStyle, transform: tx(icon.explodeBack) }} dangerouslySetInnerHTML={{ __html: icon.backPart }} />
        <g style={{ ...springStyle, transform: tx(icon.explodeMid) }} dangerouslySetInnerHTML={{ __html: icon.midPart }} />
        <g style={{ ...springStyle, transform: tx(icon.explodeFront) }} dangerouslySetInnerHTML={{ __html: icon.frontPart }} />
        <g
          style={{
            opacity: hovered ? 1 : 0.42,
            transition: 'opacity 260ms ease',
          }}
          dangerouslySetInnerHTML={{ __html: icon.beamOverlay }}
        />
      </svg>
    </div>
  );
};
