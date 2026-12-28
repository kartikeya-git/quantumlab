import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import * as k from '../anatomy/iso-kit.mjs';
import * as G from '../anatomy/lathe.mjs';
import * as T from '../anatomy/tube.mjs';
import { glCamera, glLayer } from '../anatomy/gl.mjs';
import type { CircuitNoise } from '../circuitStore';

// 1. Real Anatomy kit (G.sphereOf + k.radialTicks + G.arcOf) Interactive Orbitable Bloch Sphere with Expandable Size!
export const AnatomyBlochSphere: React.FC<{
  qubit: number;
  vec: [number | null, number | null, number | null];
  prevVec?: [number | null, number | null, number | null];
  exact?: [string, string, string];
  theme: 'dark' | 'light';
  large?: boolean;
  onToggleExpand?: () => void;
}> = ({ qubit, vec, prevVec, exact, theme, large = false, onToggleExpand }) => {
  const [az, setAz] = useState(40);
  const drag = useRef<{ x: number; start: number } | null>(null);

  const [bx, by, bz] = vec;
  const numeric = bx !== null && by !== null && bz !== null;
  const x = bx ?? 0;
  const y = by ?? 0;
  const z = bz ?? 0;
  const len = numeric ? Math.hypot(x, y, z) : 0;
  const entangled = numeric && len < 0.95;

  const viewSize = large ? 224 : 128;
  const R = large ? 54 : 30;

  const { P, sphereHtml } = useMemo(() => {
    const B = R + (large ? 14 : 8);
    const proj = k.fitProjection(
      k.boxCorners({ x: -B, y: -B, w: 2 * B, d: 2 * B, r: 0 }, -B, B),
      viewSize,
      viewSize,
      { pad: large ? 12 : 8, headroom: 2, azimuth: az, elevation: 24 },
    );
    const out: string[] = [];
    // Four-tone seamless Anatomy sphere!
    out.push(k.solidSvg(G.sphereOf([0, 0, 0], R, proj, { steps: large ? 64 : 48 }), { tone: 'mid' }));
    // Graduated equatorial ticks + visible meridian arcs
    const ticks = k.radialTicks(0, 0, R, 24, 6, 0, large ? [3.4, 6.8] : [2.2, 4.4], proj);
    out.push(k.lineSvg(ticks.minor, { tone: 'faint' }));
    out.push(k.lineSvg(ticks.major, { tone: 'lo' }));
    const Fz = G.frameOf([0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    out.push(k.lineSvg(G.arcOf(Fz, 0, R, proj, { least: -1 }), { tone: 'lo', dashed: true }));
    const Fx = G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    out.push(k.lineSvg(G.arcOf(Fx, 0, R, proj, { least: 0.02 }), { tone: 'faint' }));
    if (large) {
      const Fy = G.frameOf([0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0]);
      out.push(k.lineSvg(G.arcOf(Fy, 0, R, proj, { least: 0.02 }), { tone: 'faint' }));
      out.push(k.lineSvg(k.segment([-R, 0, 0], [R, 0, 0], proj), { tone: 'faint' }));
      out.push(k.lineSvg(k.segment([0, -R, 0], [0, R, 0], proj), { tone: 'faint' }));
    }
    // Z polar axis
    out.push(k.lineSvg(k.segment([0, 0, -R], [0, 0, R], proj), { tone: 'lo' }));
    return { P: proj, sphereHtml: out.join('') };
  }, [az, R, viewSize, large]);

  const oPt = k.iso([0, 0, 0], P);
  const topPt = k.iso([0, 0, R + (large ? 11 : 7)], P);
  const botPt = k.iso([0, 0, -R - (large ? 12 : 8)], P);
  const plusXPt = large ? k.iso([R + 10, 0, 0], P) : null;
  const plusYPt = large ? k.iso([0, R + 10, 0], P) : null;
  const tipPt = k.iso([x * R, y * R, z * R], P);
  const hasPrev = prevVec && prevVec[0] !== null && prevVec[1] !== null && prevVec[2] !== null && numeric;
  const pPt = hasPrev ? k.iso([prevVec![0]! * R, prevVec![1]! * R, prevVec![2]! * R], P) : tipPt;
  const moved = hasPrev && Math.hypot(tipPt[0] - pPt[0], tipPt[1] - pPt[1]) > 2;
  const midX = (pPt[0] + tipPt[0]) / 2 + ((pPt[0] + tipPt[0]) / 2 - oPt[0]) * 0.25;
  const midY = (pPt[1] + tipPt[1]) / 2 + ((pPt[1] + tipPt[1]) / 2 - oPt[1]) * 0.25;
  const vecColor = entangled ? '#8B7AE6' : theme === 'light' ? '#2B6CD9' : '#3B82F6';

  return (
    <div
      className={`iso rounded-xl p-2.5 border flex flex-col items-center gap-1.5 ${large ? 'col-span-2' : ''}`}
      data-theme={theme}
      style={{
        borderColor: 'var(--border)',
        background: 'var(--surface-recessed)',
      }}
    >
      <div className="w-full flex items-center justify-between text-[11px] px-0.5">
        <strong className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>q{qubit}</strong>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px]" style={{ color: entangled ? '#8B7AE6' : 'var(--ink2)' }}>
            {numeric ? (entangled ? `Ent · |r|=${len.toFixed(2)}` : `|r|=${len.toFixed(2)}`) : 'sym'}
          </span>
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="w-5 h-5 rounded-full grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
              style={{ color: 'var(--ink2)' }}
              title={large ? 'Compact sphere' : 'Enlarge Bloch sphere'}
            >
              {large ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="iso-svg cursor-grab active:cursor-grabbing select-none"
        style={{ width: large ? 220 : 112, height: large ? 220 : 112, overflow: 'hidden' }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, start: az }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) setAz(drag.current.start + (e.clientX - drag.current.x) * 0.9); }}
        onPointerUp={() => { drag.current = null; }}
      >
        <g dangerouslySetInnerHTML={{ __html: sphereHtml }} />
        <text x={topPt[0].toFixed(1)} y={topPt[1].toFixed(1)} textAnchor="middle" fontSize={large ? '10.5' : '8.5'} fontFamily="monospace" fill="var(--anatomy-text)">|0⟩</text>
        <text x={botPt[0].toFixed(1)} y={(botPt[1] + 5).toFixed(1)} textAnchor="middle" fontSize={large ? '10.5' : '8.5'} fontFamily="monospace" fill="var(--anatomy-text)">|1⟩</text>
        {plusXPt && (
          <text x={plusXPt[0].toFixed(1)} y={(plusXPt[1] + 3).toFixed(1)} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="var(--anatomy-text)" opacity="0.72">|+⟩</text>
        )}
        {plusYPt && (
          <text x={plusYPt[0].toFixed(1)} y={(plusYPt[1] + 3).toFixed(1)} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="var(--anatomy-text)" opacity="0.72">|+i⟩</text>
        )}
        {moved && (
          <g>
            <circle cx={pPt[0].toFixed(1)} cy={pPt[1].toFixed(1)} r={large ? '3' : '2.2'} fill="#D49A3A" opacity={0.85} />
            <path
              d={`M${pPt[0].toFixed(1)},${pPt[1].toFixed(1)} Q${midX.toFixed(1)},${midY.toFixed(1)} ${tipPt[0].toFixed(1)},${tipPt[1].toFixed(1)}`}
              fill="none"
              stroke="#D49A3A"
              strokeWidth={large ? '2' : '1.6'}
              strokeDasharray="3 2"
            />
          </g>
        )}
        {numeric && (
          <g>
            <line x1={oPt[0].toFixed(1)} y1={oPt[1].toFixed(1)} x2={tipPt[0].toFixed(1)} y2={tipPt[1].toFixed(1)} stroke={vecColor} strokeWidth={large ? '2.8' : '2.2'} strokeLinecap="round" />
            <circle cx={tipPt[0].toFixed(1)} cy={tipPt[1].toFixed(1)} r={large ? '4.8' : '3.5'} fill={vecColor} stroke="var(--anatomy-paper)" strokeWidth="1.2" />
          </g>
        )}
      </svg>

      <div className="w-full grid grid-cols-3 text-center text-[10.5px] font-mono tabular-nums pt-1.5 border-t" style={{ borderColor: 'var(--border)', color: 'var(--ink2)' }}>
        <span>X {exact ? exact[0] : bx !== null ? bx.toFixed(2) : '–'}</span>
        <span>Y {exact ? exact[1] : by !== null ? by.toFixed(2) : '–'}</span>
        <span>Z {exact ? exact[2] : bz !== null ? bz.toFixed(2) : '–'}</span>
      </div>
    </div>
  );
};

// 2. Real Anatomy kit (iso-kit + tube + WebGL glLayer) Superconducting Qubit Cryostat / Decoherence Monitor!
export const AnatomyQubitNoisePlate: React.FC<{
  noise: CircuitNoise;
  mode: 'real' | 'ideal';
  qubits: number;
  theme: 'dark' | 'light';
}> = ({ noise, mode, qubits, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const W = 380;
  const H = 148;
  const isLight = theme === 'light';

  const { P, chipSvg } = useMemo(() => {
    const plan = { x: -96, y: -44, w: 192, d: 88, r: 8 };
    const proj = k.fitProjection([...k.boxCorners(plan, -10, 26)], W, H, { pad: 12, headroom: 4, azimuth: 38, elevation: 28 });
    const out: string[] = [];
    // Cryogenic gold-plated OFHC copper stage + silicon substrate chip
    out.push(`<path class="iso-halo" d="${k.haloOf(plan, -10, 10, proj)}"/>`);
    out.push(k.solidSvg(k.slabOf(plan, -10, 10, proj, 6, 1.0), { tone: 'mid', inner: k.lineSvg(k.sideSeam(plan, -5, proj, 6), { tone: 'faint' }) }));
    const die = { x: -64, y: -28, w: 128, d: 56, r: 3 };
    out.push(k.solidSvg(k.slabOf(die, 0, 5, proj, 4, 0.5), { tone: 'hi', lit: true }));

    // Transmon capacitor pads (up to 4 visualised)
    const count = Math.min(4, Math.max(2, qubits));
    for (let i = 0; i < count; i++) {
      const x0 = -46 + (i * 92) / Math.max(count - 1, 1);
      const pad = { x: x0 - 9, y: -12, w: 18, d: 24, r: 2 };
      out.push(k.solidSvg(k.slabOf(pad, 5, 3, proj, 3), { tone: 'hi' }));
    }

    // Real kit/tube.mjs cryogenic coaxial microwave control lines
    const coaxPts = [[-96, 0, 12], [-76, 0, 10], [-64, 0, 6]];
    const r1 = G.fillet(coaxPts, 6, 6, { P: proj, tube: 2.0 });
    for (const pc of T.tubePieces(r1, 2.0, proj, { maxLength: 18 })) out.push(T.tubeSvg(pc, { tone: 'hi' }));
    const coaxOut = [[64, 0, 6], [76, 0, 10], [96, 0, 12]];
    const r2 = G.fillet(coaxOut, 6, 6, { P: proj, tube: 2.0 });
    for (const pc of T.tubePieces(r2, 2.0, proj, { maxLength: 18 })) out.push(T.tubeSvg(pc, { tone: 'hi' }));

    return { P: proj, chipSvg: out.join('') };
  }, [qubits]);

  // Live WebGL microwave drive + real T1/T2 decoherence jitter shader!
  const pErr = mode === 'ideal' ? 0 : Math.min(1, ((noise.p1 || 0) * 5 + (noise.p2 || 0) * 4 + (noise.readout || 0) * 2) * 3.5);
  const tDecay = mode === 'ideal' ? 0 : Math.min(1, (noise.t1_us ? 40 / Math.max(noise.t1_us, 1) : 0) + (noise.t2_us ? 40 / Math.max(noise.t2_us, 1) : 0));
  const noiseLevel = Math.min(1, pErr + tDecay);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frag = `
      uniform float uNoise;
      uniform float uLight;
      void main() {
        vec2 vb = gl_FragCoord.xy / uCanvas * uView;
        vb.y = uView.y - vb.y;
        vec3 ro = rayOf(vb);
        vec3 rd = towardViewer();
        float tZ = (10.0 - ro.z) / rd.z;
        vec3 p = ro + tZ * rd;
        if (abs(p.x) > 84.0 || abs(p.y) > 36.0) discard;

        // Microwave resonator wave propagating across the transmon chip, visibly decaying & dephasing with uNoise!
        float xNorm = (p.x + 64.0) / 128.0;
        float decay = exp(-max(xNorm, 0.0) * uNoise * 2.2);
        float jitter = uNoise * 4.5 * (noise2(vec2(p.x * 0.14, uTime * 5.0)) - 0.5);
        float w = 8.0 * decay * sin(p.x * 0.24 - uTime * 6.5 + jitter);
        float d = abs(p.y - w);
        float glow = exp(-d * d / 5.5) * (0.45 + 0.55 * decay);

        vec3 cleanCol = uLight > 0.5 ? vec3(0.08, 0.58, 0.42) : vec3(0.24, 0.86, 0.62);
        vec3 noisyCol = uLight > 0.5 ? vec3(0.84, 0.24, 0.16) : vec3(1.0, 0.40, 0.28);
        vec3 col = mix(cleanCol, noisyCol, clamp(uNoise * 1.4, 0.0, 1.0));

        float a = clamp(glow * 0.9, 0.0, 0.9);
        gl_FragColor = vec4(tonemap(col, 1.3) * a, a);
      }
    `;
    const layer = glLayer({
      canvas,
      fragment: frag,
      view: [W, H],
      camera: glCamera(P),
      uniforms: ['uNoise', 'uLight'],
    });
    if (!layer) return;

    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      layer.draw({ uNoise: noiseLevel, uLight: isLight ? 1 : 0 }, (now - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); layer.clear(); };
  }, [P, noiseLevel, isLight]);

  return (
    <div className="iso rounded-lg overflow-hidden border" data-theme={theme} style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}>
      <div className="flex items-center justify-between px-3 py-2 border-b text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--ink2)' }}>
        <span className="font-semibold" style={{ color: 'var(--ink)' }}>QPU Decoherence Plate</span>
        <span className="font-mono text-[10.5px]" style={{ color: noiseLevel > 0.15 ? 'var(--danger)' : 'var(--ok)' }}>
          {mode === 'ideal' ? 'Coherent (Ideal)' : noiseLevel > 0.01 ? `Decoherence ${(noiseLevel * 100).toFixed(0)}%` : 'Low Noise'}
        </span>
      </div>
      <div className="relative w-full aspect-[380/148]">
        <svg viewBox={`0 0 ${W} ${H}`} className="iso-svg w-full h-full" dangerouslySetInnerHTML={{ __html: chipSvg }} />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      </div>
    </div>
  );
};
