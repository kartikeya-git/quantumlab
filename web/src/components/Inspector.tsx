import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ReactFlow,
  Background,
  Controls as FlowControls,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Pin,
  RotateCw,
  Trash2,
  Copy,
  PanelRightClose,
  PanelRightOpen,
  Maximize2,
  SlidersHorizontal,
  Sigma,
  Share2,
  Box,
  ChevronDown,
  ChevronUp,
  ArrowLeftRight,
  Minus,
  Plus,
  Zap,
} from 'lucide-react';
import { useStudio } from '../store';
import { fmtPower, fmtRate } from '../models';
import { AnatomyCutaway, cutawayTitleFor } from './AnatomyCutaway';
import { AnatomyPartIcon } from './AnatomyPartIcon';
import type { ParamSpec } from '../types';

declare global {
  interface Window {
    katex?: { render: (tex: string, el: HTMLElement, opts?: Record<string, unknown>) => void };
  }
}

const D2R = Math.PI / 180;

// Safe offline KaTeX formula block
const MathFormula: React.FC<{ tex: string; display?: boolean }> = ({ tex, display = true }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    if (window.katex) {
      try {
        window.katex.render(tex, ref.current, { displayMode: display, throwOnError: false });
        return;
      } catch { /* fallback below */ }
    }
    ref.current.textContent = tex;
  }, [tex, display]);
  return <div ref={ref} className="overflow-x-auto text-[12.5px]" />;
};

// Tactile Vernier Micrometer Drum (Anatomy-inspired direct rotary/linear drag control)
const MicrometerDrum: React.FC<{
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}> = ({ label, value, unit, min, max, step = 1, onChange }) => {
  const dragRef = useRef<{ x: number; start: number } | null>(null);
  const isAngle = unit === '°' || label.toLowerCase().includes('phase') || label.toLowerCase().includes('angle');
  const range = Math.max(max - min, 1);
  const pxPerUnit = isAngle ? 3.1 : 120 / Math.min(range, 100);
  const majorStep = isAngle ? 30 : Math.max(step * 5, Math.pow(10, Math.floor(Math.log10(range / 8))));
  const minorStep = majorStep / 6;

  const ticks = useMemo(() => {
    const out: Array<{ x: number; major: boolean; label?: string }> = [];
    const spanUnits = 175 / pxPerUnit;
    const lo = Math.floor((value - spanUnits) / minorStep) * minorStep;
    const hi = value + spanUnits;
    for (let v = lo; v <= hi; v += minorStep) {
      const x = 170 + (v - value) * pxPerUnit;
      if (x < -10 || x > 350) continue;
      const major = Math.abs(Math.round(v / majorStep) * majorStep - v) < minorStep * 0.25;
      const disp = isAngle ? `${(((Math.round(v) % 360) + 360) % 360)}°` : `${Number(v.toFixed(1))}`;
      out.push({ x, major, label: major ? disp : undefined });
    }
    return out;
  }, [value, pxPerUnit, minorStep, majorStep, isAngle]);

  const applyVal = (raw: number) => {
    const clamped = isAngle ? (((raw % 360) + 360) % 360) : Math.max(min, Math.min(max, raw));
    const snapped = Math.round(clamped / step) * step;
    onChange(Number(snapped.toFixed(4)));
  };

  const quickSnaps = isAngle ? [0, 45, 90, 180, 270] : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between items-center text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)' }}>
        <span className="truncate">{label}</span>
        <code
          className="font-mono text-[12px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap tabular-nums"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {value.toFixed(1)} {unit}
        </code>
      </div>
      <div
        className="drum-track rounded-xl"
        style={{ height: 48 }}
        title="Drag left/right or scroll mouse wheel"
        onPointerDown={(e) => {
          dragRef.current = { x: e.clientX, start: value };
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const delta = (dragRef.current.x - e.clientX) / pxPerUnit;
          applyVal(dragRef.current.start + delta);
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onWheel={(e) => {
          e.preventDefault();
          applyVal(value + Math.sign(e.deltaY) * (isAngle ? 5 : majorStep / 3));
        }}
      >
        <div
          className="absolute left-1/2 top-0 bottom-0 w-[2px] -ml-px z-10"
          style={{ background: 'var(--accent)' }}
        />
        <svg viewBox="0 0 340 46" className="w-full h-full block">
          {ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={t.x.toFixed(1)}
                y1={t.major ? 17 : 27}
                x2={t.x.toFixed(1)}
                y2={46}
                stroke="currentColor"
                opacity={t.major ? 0.88 : 0.36}
                strokeWidth={t.major ? 1.5 : 1}
              />
              {t.label && (
                <text x={t.x.toFixed(1)} y={13} textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.82" fontFamily="Consolas, monospace">
                  {t.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      {quickSnaps && (
        <div className="grid grid-cols-5 gap-1.5">
          {quickSnaps.map((deg) => {
            const active = Math.abs((((value % 360) + 360) % 360) - deg) < 1;
            return (
              <button
                key={deg}
                onClick={() => applyVal(deg)}
                className={`h-7 rounded-full text-[11px] font-mono cursor-pointer transition ${active ? 'pro-primary font-semibold' : 'pro-key'}`}
                style={{ color: active ? '#FFFFFF' : 'var(--ink2)' }}
              >
                {deg}°
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Tactile Homodyne Quadrature Squeezing Dial (live-coupled to backend BHD & phase shifter!)
const HomodyneDial: React.FC = () => {
  const quadTheta = useStudio((s) => s.quadTheta);
  const setQuadTheta = useStudio((s) => s.setQuadTheta);
  const sim = useStudio((s) => s.sim);
  const scene = useStudio((s) => s.scene);
  const updateParam = useStudio((s) => s.updateParam);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const bhdComp = scene.components.find((c) => c.type === 'bhd');
  const [open, setOpen] = useState(Boolean(bhdComp));
  const phaseComp = scene.components.find((c) => c.type === 'phase');
  const liveDb = bhdComp ? sim?.detectors?.[bhdComp.id]?.noise_db : undefined;

  useEffect(() => {
    if (bhdComp) setOpen(true);
  }, [bhdComp]);

  const theta = phaseComp && bhdComp ? Number(phaseComp.params?.phase_deg ?? quadTheta) : quadTheta;
  const r = liveDb !== undefined ? Math.max(0.1, Math.min(1.4, Math.abs(liveDb) / 8.686)) : 0.69;
  const rx = 28 * Math.exp(-r);
  const ry = 28 * Math.exp(r);
  const rad = theta * D2R;
  const variance = liveDb !== undefined ? Math.pow(10, liveDb / 10) : Math.exp(-2 * r) * Math.pow(Math.cos(rad), 2) + Math.exp(2 * r) * Math.pow(Math.sin(rad), 2);
  const db = liveDb !== undefined ? liveDb : 10 * Math.log10(variance);
  const kx = 75 + 62 * Math.cos(rad);
  const ky = 75 + 62 * Math.sin(rad);

  const updateFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const b = svgRef.current.getBoundingClientRect();
    const angle = Math.round((((Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) / D2R) + 360) % 360) * 2) / 2;
    setQuadTheta(angle);
    if (bhdComp && phaseComp) updateParam(phaseComp.id, 'phase_deg', angle, false);
  };

  return (
    <div className="recessed-well rounded-[10px] overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-2 flex justify-between items-center text-[11px] uppercase tracking-wider font-semibold cursor-pointer hover:bg-[var(--surface-hover)] transition"
        style={{ color: 'var(--ink2)' }}
      >
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: db < 0 ? 'var(--ok)' : 'var(--warn)' }} />
          {bhdComp ? 'Live BHD Quadrature' : 'Homodyne Quadrature'}
        </span>
        <span className="flex items-center gap-1.5">
          <code className="font-mono whitespace-nowrap" style={{ color: db < 0 ? 'var(--ok)' : 'var(--warn)' }}>
            {db >= 0 ? '+' : ''}{db.toFixed(1)} dB
          </code>
          {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-2 grid grid-cols-[108px_1fr] gap-3 items-center border-t" style={{ borderColor: 'var(--border)' }}>
          <svg
            ref={svgRef}
            viewBox="0 0 150 150"
            className="w-[108px] h-[108px] cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); updateFromEvent(e); }}
            onPointerMove={(e) => { if (dragging.current) updateFromEvent(e); }}
            onPointerUp={() => { dragging.current = false; }}
          >
            <circle cx="75" cy="75" r="70" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.2" />
            {Array.from({ length: 36 }, (_, i) => {
              const a = i * 10 * D2R;
              const maj = i % 3 === 0;
              const r0 = maj ? 60 : 64;
              return (
                <line
                  key={i}
                  x1={(75 + r0 * Math.cos(a)).toFixed(1)}
                  y1={(75 + r0 * Math.sin(a)).toFixed(1)}
                  x2={(75 + 68 * Math.cos(a)).toFixed(1)}
                  y2={(75 + 68 * Math.sin(a)).toFixed(1)}
                  stroke="currentColor"
                  opacity={maj ? 0.55 : 0.25}
                />
              );
            })}
            <line x1="20" y1="75" x2="130" y2="75" stroke="var(--border)" />
            <line x1="75" y1="20" x2="75" y2="130" stroke="var(--border)" />
            <circle cx="75" cy="75" r="28" fill="none" stroke="var(--ink2)" strokeDasharray="3 3" strokeWidth="1.2" />
            <ellipse
              cx="75"
              cy="75"
              rx={rx.toFixed(1)}
              ry={ry.toFixed(1)}
              transform={`rotate(${theta.toFixed(1)} 75 75)`}
              fill={db < 0 ? 'rgba(48,209,88,0.18)' : 'rgba(255,159,10,0.18)'}
              stroke={db < 0 ? 'var(--ok)' : 'var(--warn)'}
              strokeWidth="1.8"
            />
            <circle cx={kx.toFixed(1)} cy={ky.toFixed(1)} r="4.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" />
          </svg>
          <div className="flex flex-col gap-1 text-[11px] tabular-nums">
            <div className="flex justify-between border-b border-dashed pb-0.5" style={{ borderColor: 'var(--border)' }}>
              <span style={{ color: 'var(--ink2)' }}>LO Phase θ</span>
              <b className="font-mono">{Math.round(theta)}°</b>
            </div>
            <div className="flex justify-between border-b border-dashed pb-0.5" style={{ borderColor: 'var(--border)' }}>
              <span style={{ color: 'var(--ink2)' }}>Source</span>
              <b className="font-mono">{bhdComp ? bhdComp.id : 'Demo'}</b>
            </div>
            <div className="flex justify-between border-b border-dashed pb-0.5" style={{ borderColor: 'var(--border)' }}>
              <span style={{ color: 'var(--ink2)' }}>Var(X_θ)</span>
              <b className="font-mono">{variance.toFixed(2)}</b>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--ink2)' }}>vs Shot Noise</span>
              <b className="font-mono" style={{ color: db < 0 ? 'var(--ok)' : 'var(--warn)' }}>
                {db >= 0 ? '+' : ''}{db.toFixed(1)} dB
              </b>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Interactive @xyflow/react Visual BNC Post-Processing Patch-Bay — wired directly to backend coincidences & g²(τ) histogram!
const PatchBayView: React.FC = () => {
  const sim = useStudio((s) => s.sim);
  const scene = useStudio((s) => s.scene);
  const settings = useStudio((s) => s.settings);
  const updateSettings = useStudio((s) => s.updateSettings);

  const spads = useMemo(() => scene.components.filter((c) => c.type === 'spad' || c.type === 'powermeter'), [scene.components]);
  const [chA, setChA] = useState<string>(() => spads[0]?.id || '');
  const [chB, setChB] = useState<string>(() => spads[1]?.id || spads[0]?.id || '');
  const windowNs = Number(settings.window_ns ?? 2);

  useEffect(() => {
    if (spads.length >= 2 && (!spads.some((s) => s.id === chA) || !spads.some((s) => s.id === chB))) {
      setChA(spads[0].id);
      setChB(spads[1].id);
    }
  }, [spads, chA, chB]);

  const dA = spads.find((s) => s.id === chA);
  const dB = spads.find((s) => s.id === chB);
  const rA = dA ? sim?.detectors?.[dA.id] : undefined;
  const rB = dB ? sim?.detectors?.[dB.id] : undefined;
  const coinc = sim?.coincidences?.find((c) => c.detectors.includes(chA) && c.detectors.includes(chB)) || sim?.coincidences?.[0];
  const hist = sim?.histogram;

  const d1Label = dA ? `${dA.name || dA.id}\n${fmtRate(rA?.rate ?? rA?.photon_flux)}` : 'SPAD A\n—';
  const d2Label = dB ? `${dB.name || dB.id}\n${fmtRate(rB?.rate ?? rB?.photon_flux)}` : 'SPAD B\n—';
  const coincLabel = coinc ? `Coincidences\n${fmtRate(coinc.rate)}` : `Time-Tagger\nτ = ${windowNs.toFixed(1)} ns`;
  const g2Label = coinc?.g2 !== undefined ? `HBT Correlator\ng²(0) = ${coinc.g2.toFixed(3)}` : 'HBT Correlator\nWire 2 SPADs';

  const nodeStyle: React.CSSProperties = {
    background: 'var(--surface)',
    color: 'var(--ink)',
    border: '1px solid var(--border-hi)',
    borderRadius: 8,
    fontSize: 10.5,
    padding: '6px 9px',
    width: 118,
    whiteSpace: 'pre-line',
    fontFamily: 'Consolas, monospace',
  };

  const initialNodes: Node[] = useMemo(() => [
    { id: 'd1', position: { x: 8, y: 16 }, data: { label: d1Label }, style: { ...nodeStyle, borderColor: '#FF453A' } },
    { id: 'd2', position: { x: 8, y: 126 }, data: { label: d2Label }, style: { ...nodeStyle, borderColor: '#0A84FF' } },
    { id: 'coinc', position: { x: 166, y: 36 }, data: { label: coincLabel }, style: { ...nodeStyle, borderColor: '#FF9F0A' } },
    { id: 'out', position: { x: 166, y: 146 }, data: { label: g2Label }, style: { ...nodeStyle, borderColor: '#30D158' } },
  ], [d1Label, d2Label, coincLabel, g2Label]);

  const initialEdges: Edge[] = useMemo(() => [
    { id: 'e1', source: 'd1', target: 'coinc', animated: true, style: { stroke: '#FF453A', strokeWidth: 1.8 } },
    { id: 'e2', source: 'd2', target: 'coinc', animated: true, style: { stroke: '#0A84FF', strokeWidth: 1.8 } },
    { id: 'e3', source: 'coinc', target: 'out', animated: true, style: { stroke: '#30D158', strokeWidth: 1.8 } },
  ], []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === 'd1') return { ...n, data: { label: d1Label } };
        if (n.id === 'd2') return { ...n, data: { label: d2Label } };
        if (n.id === 'coinc') return { ...n, data: { label: coincLabel } };
        if (n.id === 'out') return { ...n, data: { label: g2Label } };
        return n;
      }),
    );
  }, [d1Label, d2Label, coincLabel, g2Label, setNodes]);

  const wireCorrelator = () => {
    if (!chA || !chB || chA === chB) return;
    updateSettings({ coincidences: [[chA, chB]], histogram: [chA, chB] });
  };

  const histVals = hist?.rate || hist?.g2 || hist?.counts || [];
  const histMax = Math.max(1e-9, ...histVals);

  return (
    <div className="flex flex-col gap-3">
      <div className="recessed-well rounded-[10px] overflow-hidden" style={{ height: 240 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} size={1} color="rgba(142,142,152,0.22)" />
          <FlowControls showInteractive={false} />
        </ReactFlow>
      </div>

      {/* Live Correlator Channel Patcher */}
      <div className="recessed-well rounded-[10px] p-3 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={chA}
            onChange={(e) => setChA(e.target.value)}
            className="h-8 rounded-[6px] px-2 border text-[11.5px] outline-none"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            {spads.map((s) => <option key={s.id} value={s.id}>{s.name || s.id}</option>)}
          </select>
          <select
            value={chB}
            onChange={(e) => setChB(e.target.value)}
            className="h-8 rounded-[6px] px-2 border text-[11.5px] outline-none"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            {spads.map((s) => <option key={s.id} value={s.id}>{s.name || s.id}</option>)}
          </select>
        </div>
        <button
          onClick={wireCorrelator}
          disabled={!chA || !chB || chA === chB}
          className="pro-primary h-8 rounded-[7px] text-[11.5px] font-semibold cursor-pointer disabled:opacity-40"
        >
          Patch Start–Stop Coincidence &amp; g²(τ)
        </button>
        <div className="flex justify-between text-[11px] pt-1">
          <span style={{ color: 'var(--ink2)' }}>Coincidence Window τ</span>
          <b className="font-mono tabular-nums">{windowNs.toFixed(1)} ns</b>
        </div>
        <input
          type="range"
          className="lab-range"
          min={0.5}
          max={12}
          step={0.5}
          value={windowNs}
          onChange={(e) => updateSettings({ window_ns: Number(e.target.value) })}
        />
      </div>

      {/* Live Backend g²(τ) / Start-Stop Time-Tagger Histogram */}
      {histVals.length > 2 && (
        <div className="recessed-well rounded-[10px] p-3 flex flex-col gap-1.5">
          <div className="flex justify-between text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)' }}>
            <span>Start–Stop Histogram g²(τ)</span>
            <span className="font-mono" style={{ color: 'var(--ok)' }}>{histVals.length} bins</span>
          </div>
          <svg viewBox="0 0 320 82" className="w-full h-[82px]">
            {histVals.map((v, i) => {
              const bw = 310 / histVals.length;
              const bh = (Math.max(0, v) / histMax) * 68;
              return (
                <rect
                  key={i}
                  x={(5 + i * bw).toFixed(1)}
                  y={(76 - bh).toFixed(1)}
                  width={Math.max(1.2, bw - 0.8).toFixed(1)}
                  height={bh.toFixed(1)}
                  fill="var(--ok)"
                  opacity={0.85}
                />
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};

export const Inspector: React.FC = () => {
  const zen = useStudio((s) => s.zen);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const setInspectorOpen = useStudio((s) => s.setInspectorOpen);
  const inspectorWide = useStudio((s) => s.inspectorWide);
  const setInspectorWide = useStudio((s) => s.setInspectorWide);
  const inspTab = useStudio((s) => s.inspTab);
  const setInspTab = useStudio((s) => s.setInspTab);
  const scene = useStudio((s) => s.scene);
  const catalog = useStudio((s) => s.catalog);
  const selectedId = useStudio((s) => s.selectedId);
  const selectPart = useStudio((s) => s.selectPart);
  const sim = useStudio((s) => s.sim);
  const equations = useStudio((s) => s.equations);
  const stepIdx = useStudio((s) => s.stepIdx);
  const mode = useStudio((s) => s.mode);
  const presetTitle = useStudio((s) => s.presetTitle);
  const presetAbout = useStudio((s) => s.presetAbout);
  const updateParam = useStudio((s) => s.updateParam);
  const rotatePart = useStudio((s) => s.rotatePart);
  const togglePartMode = useStudio((s) => s.togglePartMode);
  const duplicatePart = useStudio((s) => s.duplicatePart);
  const deletePart = useStudio((s) => s.deletePart);
  const openInWorldCutaway = useStudio((s) => s.openInWorldCutaway);
  const setCutawayFullScreen = useStudio((s) => s.setCutawayFullScreen);
  const theme = useStudio((s) => s.theme);

  const comp = scene.components.find((c) => c.id === selectedId) || null;
  const spec = comp && catalog ? catalog.components[comp.type] : null;
  const detectors = Object.entries(sim?.detectors || {});

  // Family accent color for the top identity dot (Copper-to-Cobalt Obsidian Palette)
  const accentColor = useMemo(() => {
    if (!comp) return '#3B73E6';
    if (['laser', 'emitter', 'sld', 'fock', 'entangled'].includes(comp.type)) return '#DE6845';
    if (['spdc', 'shg'].includes(comp.type)) return '#7E6CE6';
    if (['spad', 'powermeter', 'camera', 'spectrometer', 'polarimeter', 'bhd'].includes(comp.type)) return '#30C972';
    return '#4B83F2';
  }, [comp]);

  // Active derivation step from real /api/equations
  const activeEqStep = equations?.steps?.[stepIdx] || equations?.steps?.[0] || null;
  const deckW = inspectorWide ? 490 : 368;

  return (
    <>
      {!inspectorOpen && !zen && (
        <button
          onClick={() => setInspectorOpen(true)}
          className="pro-popover hidden lg:flex fixed right-3 top-[62px] z-20 items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer transition"
          style={{ color: 'var(--ink)' }}
          title="Open Inspector"
        >
          <PanelRightOpen size={14} style={{ color: 'var(--ink2)' }} /> Inspector
        </button>
      )}
      <aside
        className={`pro-dock-right fixed right-0 top-[52px] bottom-0 z-30 lg:z-20 max-w-[92vw] flex flex-col overflow-hidden transition-all duration-150 ${
          zen || !inspectorOpen ? 'translate-x-[520px] opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        }`}
        style={{ width: deckW }}
      >
      {/* Flush Figma / Framer / Apple Pro Inspector Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 h-[48px] border-b flex-none" style={{ borderColor: 'var(--border)' }}>
        <div className="min-w-0 flex flex-col">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full flex-none" style={{ background: accentColor }} />
            <h2 className="text-[13.5px] font-semibold tracking-tight truncate m-0">
              {comp ? (comp.name || spec?.label || comp.type) : presetTitle}
            </h2>
          </div>
          <div className="text-[11px] font-mono truncate pl-4" style={{ color: 'var(--ink2)' }}>
            {comp ? `(${comp.pos[0]}, ${comp.pos[1]}) mm · ${comp.yaw}°` : `${scene.components.length} optics · ${scene.fibers.length} fibres`}
          </div>
        </div>

        <div className="inline-flex items-center gap-0.5 flex-none">
          {comp && (
            <>
              <button
                onClick={() => rotatePart(comp.id, 45)}
                className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
                style={{ color: 'var(--ink2)' }}
                title="Rotate +45° (R)"
              >
                <RotateCw size={14} />
              </button>
              <button
                onClick={() => duplicatePart(comp.id)}
                className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
                style={{ color: 'var(--ink2)' }}
                title="Duplicate (D)"
              >
                <Copy size={14} />
              </button>
              <button
                onClick={() => deletePart(comp.id)}
                className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-rose-500/15 cursor-pointer transition"
                style={{ color: 'var(--beam)' }}
                title="Delete (Del)"
              >
                <Trash2 size={14} />
              </button>
              <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border)' }} />
            </>
          )}
          <button
            onClick={() => setInspectorWide(!inspectorWide)}
            className={`w-7 h-7 rounded-[6px] grid place-items-center cursor-pointer transition ${inspectorWide ? 'seg-active' : 'hover:bg-[var(--surface-hover)]'}`}
            style={{ color: inspectorWide ? 'var(--ink)' : 'var(--ink2)' }}
            title={inspectorWide ? 'Standard Width (368px)' : 'Wide Inspector (490px)'}
          >
            <ArrowLeftRight size={13} />
          </button>
          <button
            onClick={() => setInspectorOpen(false)}
            className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
            style={{ color: 'var(--ink2)' }}
            title="Collapse Inspector"
          >
            <PanelRightClose size={14} />
          </button>
        </div>
      </div>

      {/* Calm Soft-Rounded Segmented Tab Bar */}
      <div className="px-3.5 py-2 border-b flex-none" style={{ borderColor: 'var(--border)' }}>
        <div className="recessed-well grid grid-cols-4 gap-0.5 p-0.5 rounded-full">
          {(
            [
              ['controls', 'Controls', SlidersHorizontal, null],
              ['derivation', 'Math', Sigma, equations?.steps?.length || null],
              ['patchbay', 'Patch', Share2, null],
              ['anatomy', 'Anatomy', Box, null],
            ] as const
          ).map(([id, label, Icon, badge]) => {
            const active = inspTab === id;
            return (
              <button
                key={id}
                onClick={() => setInspTab(id)}
                className="relative isolate flex items-center justify-center gap-1 h-[28px] rounded-full text-[11.5px] cursor-pointer transition-colors"
                style={{ color: active ? 'var(--ink)' : 'var(--ink2)', fontWeight: active ? 500 : 400 }}
              >
                {active && (
                  <motion.span
                    layoutId="bench-insp-tab-pill"
                    aria-hidden="true"
                    className="seg-active absolute inset-0 -z-10 rounded-full"
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                  />
                )}
                <Icon size={12} style={{ color: active ? 'var(--accent)' : 'currentColor' }} />
                <span>{label}</span>
                {typeof badge === 'number' && badge > 0 && (
                  <span className="text-[10px] font-mono opacity-60">{badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body — Clean Hairline-Divided Property Sections with Smooth Tab Motion */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        <AnimatePresence mode="wait">
        {/* TAB 1: CONTROLS & LOGIC-PRO METERS */}
        {inspTab === 'controls' && (
          <motion.div
            key="insp-controls"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col divide-y"
            style={{ borderColor: 'var(--border)' }}
          >
            {/* Section 1: Apple Logic Pro Segmented LED Detector Meters */}
            {detectors.length > 0 && (() => {
              const totalR = detectors.reduce((s, [, d]) => s + (d.rate ?? d.photon_flux ?? 0), 0);
              const SEGS = 18;
              return (
                <div className="px-3.5 py-3 grid grid-cols-2 gap-2.5" style={{ borderColor: 'var(--border)' }}>
                  {detectors.slice(0, 4).map(([id, d], idx) => {
                    const dc = scene.components.find((c) => c.id === id);
                    const val = d.rate !== undefined ? fmtRate(d.rate) : d.power_w !== undefined ? fmtPower(d.power_w) : d.noise_db !== undefined ? `${d.noise_db.toFixed(1)} dB` : fmtRate(d.photon_flux);
                    const pct = totalR > 0 ? Math.round(((d.rate ?? d.photon_flux ?? 0) / totalR) * 100) : 0;
                    const lit = Math.round((pct / 100) * SEGS);
                    const isSel = selectedId === id;
                    return (
                      <button
                        key={id}
                        onClick={() => selectPart(id)}
                        className="recessed-well rounded-xl p-2.5 text-left cursor-pointer tabular-nums flex flex-col gap-1.5 hover:border-[var(--border-hi)] transition"
                        style={{ borderColor: isSel ? 'var(--accent)' : undefined }}
                        title="Click to inspect detector"
                      >
                        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink2)' }}>
                          <span className="truncate max-w-[92px] font-medium">{dc?.name || id}</span>
                          <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{pct}%</span>
                        </div>
                        <div className="text-[15.5px] font-semibold font-mono leading-none tracking-tight" style={{ color: 'var(--ink)' }}>
                          {val}
                        </div>
                        {/* Logic-Pro Segmented Peak Meter + Scale Markings */}
                        <div className="grid gap-[2px] h-[6px] mt-0.5" style={{ gridTemplateColumns: `repeat(${SEGS}, 1fr)` }}>
                          {Array.from({ length: SEGS }, (_, si) => {
                            const on = si < lit;
                            const segCol = si >= 15 ? '#FF453A' : si >= 11 ? '#FF9F0A' : idx % 2 === 0 ? '#30D158' : '#0A84FF';
                            return (
                              <span
                                key={si}
                                className="rounded-[1px] block"
                                style={{ background: on ? segCol : 'rgba(142,142,152,0.16)' }}
                              />
                            );
                          })}
                        </div>
                        <div className="flex justify-between text-[8.5px] font-mono leading-none opacity-55" style={{ color: 'var(--ink2)' }}>
                          <span>0</span>
                          <span>50</span>
                          <span>100%</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* Section 2: Clean Focused Property Controls (Removed redundant 3-button Anatomy preview block!) */}
            {comp && spec ? (
              <div className="px-3.5 py-3 flex flex-col gap-3.5" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>
                    {spec.label}
                  </span>
                  <button
                    onClick={() => togglePartMode(comp.id)}
                    className="pro-key px-2 py-0.5 rounded-[5px] text-[11px] font-mono cursor-pointer"
                    style={{ color: comp.mode ? 'var(--accent)' : 'var(--ink2)' }}
                    title="Cycle per-part Real / Ideal override"
                  >
                    {comp.mode ? `Override: ${comp.mode}` : `Bench (${mode})`}
                  </button>
                </div>

                {Object.entries(spec.params).map(([key, ps]: [string, ParamSpec]) => {
                  const isIdealLocked = (mode === 'ideal' || mode === 'theory' || comp.mode === 'ideal') && ps.ideal !== undefined && ps.ideal !== null;
                  const val = isIdealLocked ? ps.ideal! : (comp.params[key] ?? ps.default);

                  if (typeof ps.default === 'number' && !ps.options && ['phase_deg', 'angle_deg', 'shift_um', 'piezo_nm'].includes(key) && !isIdealLocked) {
                    return (
                      <MicrometerDrum
                        key={key}
                        label={ps.label}
                        value={Number(val)}
                        unit={ps.unit || ''}
                        min={ps.min ?? -360}
                        max={ps.max ?? 360}
                        step={ps.step ?? 1}
                        onChange={(v) => updateParam(comp.id, key, v, false)}
                      />
                    );
                  }

                  if (ps.options) {
                    return (
                      <label key={key} className="grid grid-cols-[110px_1fr] items-center gap-2 text-[12px]">
                        <span className="truncate" style={{ color: 'var(--ink2)' }}>{ps.label}</span>
                        <select
                          disabled={isIdealLocked}
                          value={String(val)}
                          onChange={(e) => updateParam(comp.id, key, e.target.value, true)}
                          className="recessed-well h-8 rounded-[6px] px-2 text-[12px] font-medium outline-none"
                          style={{ color: 'var(--ink)' }}
                        >
                          {ps.options.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </label>
                    );
                  }

                  if (typeof ps.default === 'number') {
                    const lo = ps.min ?? 0;
                    const hi = ps.max ?? 100;
                    const numVal = Number(val);
                    const sliderSafe = hi - lo <= 1e5 && hi - lo > 0;
                    const stepVal = ps.step || (hi - lo) / 100;
                    const pctFill = sliderSafe ? Math.max(0, Math.min(100, ((numVal - lo) / (hi - lo)) * 100)) : 0;
                    return (
                      <div key={key} className="flex flex-col gap-1.5">
                        <div className="flex justify-between items-center text-[12px] tabular-nums">
                          <span style={{ color: 'var(--ink2)' }}>{ps.label}</span>
                          <span className="recessed-well font-mono font-medium text-[11.5px] px-2 py-0.5 rounded-[5px]" style={{ color: 'var(--ink)' }}>
                            {Math.abs(numVal) < 0.01 && numVal !== 0 ? numVal.toExponential(2) : Number(numVal.toFixed(3))} {ps.unit || ''}
                          </span>
                        </div>
                        {sliderSafe && (
                          <div className="flex items-center gap-2">
                            <button
                              disabled={isIdealLocked}
                              onClick={() => updateParam(comp.id, key, Math.max(lo, Number((numVal - stepVal).toFixed(4))), false)}
                              className="pro-key w-6 h-6 rounded-[5px] grid place-items-center cursor-pointer disabled:opacity-35 flex-none"
                              style={{ color: 'var(--ink2)' }}
                              title={`Decrease ${ps.label}`}
                            >
                              <Minus size={11} />
                            </button>
                            <input
                              type="range"
                              disabled={isIdealLocked}
                              className="lab-range flex-1"
                              style={{
                                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pctFill}%, rgba(142,142,152,0.24) ${pctFill}%, rgba(142,142,152,0.24) 100%)`,
                              }}
                              min={lo}
                              max={hi}
                              step={stepVal}
                              value={numVal}
                              onChange={(e) => updateParam(comp.id, key, Number(e.target.value), false)}
                            />
                            <button
                              disabled={isIdealLocked}
                              onClick={() => updateParam(comp.id, key, Math.min(hi, Number((numVal + stepVal).toFixed(4))), false)}
                              className="pro-key w-6 h-6 rounded-[5px] grid place-items-center cursor-pointer disabled:opacity-35 flex-none"
                              style={{ color: 'var(--ink2)' }}
                              title={`Increase ${ps.label}`}
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <label key={key} className="grid grid-cols-[110px_1fr] items-center gap-2 text-[12px]">
                      <span className="truncate" style={{ color: 'var(--ink2)' }}>{ps.label}</span>
                      <input
                        type="text"
                        value={String(val)}
                        onChange={(e) => updateParam(comp.id, key, e.target.value, true)}
                        className="recessed-well h-8 rounded-[6px] px-2 text-[12px]"
                        style={{ color: 'var(--ink)' }}
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="px-3.5 py-3 flex flex-col gap-3" style={{ borderColor: 'var(--border)' }}>
                <p className="text-[12px] leading-relaxed m-0" style={{ color: 'var(--ink2)' }}>
                  {presetAbout || 'Select any optic on the breadboard to edit parameters, drag on the 25 mm grid, or double-click for its Anatomy cutaway.'}
                </p>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)' }}>
                    <span className="flex items-center gap-1.5"><Zap size={12} /> Bench Optics</span>
                    <span className="font-mono">{scene.components.length}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {scene.components.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => selectPart(c.id)}
                        className="pro-key flex items-center gap-2 px-2 py-1.5 rounded-[7px] text-left cursor-pointer"
                        style={{ color: 'var(--ink)' }}
                      >
                        <div className="w-7 h-6 flex-none">
                          <AnatomyPartIcon type={c.type} theme={theme} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium truncate">{c.name || catalog?.components[c.type]?.label || c.type}</div>
                          <div className="text-[10px] font-mono truncate" style={{ color: 'var(--ink2)' }}>{c.yaw}°</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {((sim?.warnings?.length || 0) + (sim?.hazards?.length || 0)) > 0 && (
              <div className="px-3.5 py-2.5 text-[11.5px]" style={{ borderColor: 'var(--border)', color: 'var(--orange)' }}>
                {[...(sim?.warnings || []), ...(sim?.hazards || [])].join(' ')}
              </div>
            )}

            <div className="p-3.5" style={{ borderColor: 'var(--border)' }}>
              <HomodyneDial />
            </div>
          </motion.div>
        )}

        {/* TAB 2: LIVE KATEX DERIVATION (Clean Apple Pro Recessed Sections) */}
        {inspTab === 'derivation' && (
          <motion.div
            key="insp-derivation"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-3.5 flex flex-col gap-3"
          >
            {equations?.conventions && equations.conventions.length > 0 && (
              <div className="recessed-well rounded-[10px] p-3 flex flex-col gap-1">
                <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)' }}>Conventions</div>
                {equations.conventions.map((c, i) => <MathFormula key={i} tex={c} />)}
              </div>
            )}

            {activeEqStep ? (
              <div className="recessed-well rounded-[10px] p-3 flex flex-col gap-2.5">
                <div className="flex justify-between items-center text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)' }}>
                  <span>
                    {activeEqStep.title ||
                      activeEqStep.name ||
                      (activeEqStep.parts || (activeEqStep.part ? [activeEqStep.part] : []))
                        .map((id) => scene.components.find((c) => c.id === id)?.name || id)
                        .join(' & ') ||
                      `Step ${stepIdx + 1}`}
                  </span>
                  <code className="font-mono px-1.5 py-0.5 rounded-[4px]" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>{mode.toUpperCase()}</code>
                </div>
                {activeEqStep.rules && activeEqStep.rules.length > 0 && (
                  <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <div className="text-[9.5px] uppercase tracking-wider mb-1" style={{ color: 'var(--ink2)' }}>Operator Rules</div>
                    {activeEqStep.rules.map((r, i) => <MathFormula key={i} tex={r} />)}
                  </div>
                )}
                {activeEqStep.state && (Array.isArray(activeEqStep.state) ? activeEqStep.state.length > 0 : Boolean(activeEqStep.state)) && (
                  <div className="rounded-[8px] p-2.5 border" style={{ background: 'var(--accent-soft)', borderColor: 'rgba(10,132,255,0.28)' }}>
                    <div className="text-[9.5px] uppercase tracking-wider font-semibold mb-1" style={{ color: 'var(--accent)' }}>State After Step</div>
                    {(Array.isArray(activeEqStep.state) ? activeEqStep.state : [activeEqStep.state]).map((stTex, i) => (
                      <MathFormula key={i} tex={stTex} />
                    ))}
                  </div>
                )}
                {activeEqStep.note && <div className="text-[11px]" style={{ color: 'var(--ink2)' }}>{activeEqStep.note}</div>}
              </div>
            ) : (
              <div className="recessed-well rounded-[10px] p-3 text-[12px]" style={{ color: 'var(--ink2)' }}>
                Switch to <b>Theory</b> mode or step along the Control Bar transport to view live symbolic KaTeX derivations from <code>engine/theory.py</code>.
              </div>
            )}

            {equations?.results && equations.results.length > 0 && (
              <div className="recessed-well rounded-[10px] overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                <div className="px-3 py-2 text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink2)', background: 'var(--surface)' }}>
                  Closed-Form Results
                </div>
                {equations.results.slice(0, 6).map((res, i) => (
                  <div key={i} className="px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex justify-between items-center text-[10.5px] mb-1" style={{ color: 'var(--ink2)' }}>
                      <span>{res.label}</span>
                      {res.number !== undefined && res.number !== null && (
                        <code className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                          = {Math.abs(res.number) < 1e-12 ? '0' : Number(res.number.toPrecision(4))}
                        </code>
                      )}
                    </div>
                    {(res.latex || res.tex) && <MathFormula tex={res.latex || res.tex || ''} />}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {/* TAB 3: VISUAL BNC NODE PATCH-BAY (@xyflow/react) */}
        {inspTab === 'patchbay' && (
          <motion.div
            key="insp-patchbay"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-3.5"
          >
            <PatchBayView />
          </motion.div>
        )}

        {/* TAB 4: MULTI-OPTIC LIVE ANATOMY CUTAWAY + PIN TO TABLE + FULL SCREEN */}
        {inspTab === 'anatomy' && (
          <motion.div
            key="insp-anatomy"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-3.5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
                {cutawayTitleFor(comp)}
              </span>
              <div className="flex items-center gap-1.5 flex-none">
                <button
                  onClick={() => openInWorldCutaway(selectedId || scene.components[0]?.id || null)}
                  className="pro-primary flex items-center gap-1 h-[26px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer"
                >
                  <Pin size={11} /> Bench
                </button>
                <button
                  onClick={() => setCutawayFullScreen(true)}
                  className="pro-key flex items-center gap-1 h-[26px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                  title="Expand Cutaway to Full Screen"
                >
                  <Maximize2 size={11} /> Theater
                </button>
              </div>
            </div>
            <AnatomyCutaway comp={comp} size="dock" />
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </aside>
    </>
  );
};
