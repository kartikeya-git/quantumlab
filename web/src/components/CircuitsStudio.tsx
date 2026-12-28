import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus,
  Minus,
  Trash2,
  FilePlus2,
  FolderOpen,
  Download,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Code2,
  Sigma,
  BarChart3,
  Orbit,
  Grid3X3,
  LayoutGrid,
  X,
  Search,
  ArrowLeftRight,
} from 'lucide-react';
import {
  CIRCUIT_EXAMPLES,
  GATE_GROUPS,
  GATE_NAMES,
  GATE_PARAMS,
  NOISE_FIELDS,
  ON_TARGET,
  bitsOf,
  computeLayout,
  opRoles,
  opShape,
  opSpan,
  useCircuitStore,
  type CircuitOp,
  type CircuitTab,
} from '../circuitStore';
import { useStudio } from '../store';
import { AnatomyBlochSphere, AnatomyQubitNoisePlate } from './AnatomyQuantumWidgets';

const CELL_W = 68;
const ROW_H = 54;
const LEFT_PAD = 56;
const TOP_PAD = 24;

// Offline KaTeX renderer
const MathTex: React.FC<{ tex: string; display?: boolean }> = ({ tex, display = true }) => {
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
  return <div ref={ref} className="overflow-x-auto text-[12px]" />;
};

// Restrained perceptual phase palette (muted scientific saturation — avoids neon rainbow glare)
function phaseColor(rad: number | null): string {
  if (rad === null || !Number.isFinite(rad)) return '#6ea8dc';
  const hue = (((rad * 180) / Math.PI + 210) % 360 + 360) % 360;
  return `hsl(${hue.toFixed(0)}, 58%, 58%)`;
}

// Tactile Circular Rotary Angle Dial for Rx/Ry/Rz/P/U gates (live 60 fps WebSocket scrubbing!)
const RotaryAngleDial: React.FC<{ label: string; valueStr: string; onChange: (val: string) => void }> = ({ label, valueStr, onChange }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const numericRad = useMemo(() => {
    const cleaned = valueStr.trim().toLowerCase().replace(/\s+/g, '');
    if (cleaned === 'pi') return Math.PI;
    if (cleaned === '-pi') return -Math.PI;
    const piMatch = cleaned.match(/^(-?\d*\.?\d*)\*?pi(?:\/(\d+\.?\d*))?$/);
    if (piMatch) {
      const mul = piMatch[1] === '' ? 1 : piMatch[1] === '-' ? -1 : Number(piMatch[1]);
      const div = piMatch[2] ? Number(piMatch[2]) : 1;
      if (Number.isFinite(mul) && Number.isFinite(div) && div !== 0) return (mul * Math.PI) / div;
    }
    const v = Number(cleaned);
    return Number.isFinite(v) ? v : null;
  }, [valueStr]);

  const rad = numericRad ?? 0;
  const kx = 28 + 20 * Math.cos(rad - Math.PI / 2);
  const ky = 28 + 20 * Math.sin(rad - Math.PI / 2);

  const updateFromPtr = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const b = svgRef.current.getBoundingClientRect();
    let a = Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    // Snap cleanly to multiples of pi/8 when close, otherwise smooth radians
    const step = Math.PI / 8;
    const near = Math.round(a / step) * step;
    const finalRad = Math.abs(a - near) < 0.06 ? near : a;
    onChange(finalRad.toFixed(3));
  };

  return (
    <div className="recessed-well flex items-center gap-2.5 rounded-[8px] p-2" title="Drag circularly to sweep rotation angle live">
      <svg
        ref={svgRef}
        viewBox="0 0 56 56"
        className="w-[44px] h-[44px] flex-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); updateFromPtr(e); }}
        onPointerMove={(e) => { if (dragging.current) updateFromPtr(e); }}
        onPointerUp={() => { dragging.current = false; }}
      >
        <circle cx="28" cy="28" r="24" fill="var(--surface-2)" stroke="var(--border-hi)" strokeWidth="1.2" />
        <line x1="28" y1="28" x2={kx.toFixed(1)} y2={ky.toFixed(1)} stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx={kx.toFixed(1)} cy={ky.toFixed(1)} r="3.8" fill="var(--accent)" />
        <circle cx="28" cy="28" r="2.2" fill="var(--ink2)" />
      </svg>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className="text-[10.5px] font-medium" style={{ color: 'var(--ink2)' }}>{label}</span>
        <input
          value={valueStr}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-[26px] rounded-[6px] px-2 border font-mono text-[11.5px] outline-none"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
        />
      </div>
    </div>
  );
};

const fmtNum = (v: number | null | undefined) =>
  v === null || v === undefined ? '–' : Math.abs(v) < 5e-13 ? '0' : String(Number(v.toFixed(5)));

const fmtComplex = (re: number | null, im: number | null) => {
  if (re === null || im === null) return '–';
  if (Math.abs(im) < 5e-13) return fmtNum(re);
  if (Math.abs(re) < 5e-13) return `${fmtNum(im)}i`;
  return `${fmtNum(re)} ${im < 0 ? '−' : '+'} ${fmtNum(Math.abs(im))}i`;
};

function gateAccent(g: string, isNoise: boolean): { bg: string; border: string; fg: string } {
  if (isNoise) return { bg: 'rgba(255,69,58,0.12)', border: '#FF453A', fg: '#FF6961' };
  if (g === 'measure' || g === 'reset') return { bg: 'rgba(48,209,88,0.12)', border: '#30D158', fg: '#5CE07D' };
  if (['rx', 'ry', 'rz', 'p', 'u', 'cp', 'crx', 'cry', 'crz', 'rzz'].includes(g)) {
    return { bg: 'rgba(255,159,10,0.12)', border: '#FF9F0A', fg: '#FFB340' };
  }
  if (['cx', 'cy', 'cz', 'ch', 'swap', 'iswap', 'ccx', 'ccz', 'cswap'].includes(g)) {
    return { bg: 'rgba(191,90,242,0.13)', border: '#BF5AF2', fg: '#D28FF6' };
  }
  return { bg: 'rgba(10,132,255,0.12)', border: '#0A84FF', fg: '#5AC8FA' };
}

// Live Anatomy Bloch-Rotation Preview metadata when hovering any gate in the Circuit Palette!
const GATE_PREVIEW: Record<
  string,
  { from: [number, number, number]; to: [number, number, number]; formula: string; desc: string }
> = {
  h: { from: [0, 0, 1], to: [1, 0, 0], formula: '|0⟩ → (|0⟩ + |1⟩)/√2', desc: 'Hadamard creates equal superposition along +X.' },
  x: { from: [0, 0, 1], to: [0, 0, -1], formula: '|0⟩ → |1⟩', desc: 'Pauli-X (NOT) rotates π rad about X axis.' },
  y: { from: [0, 0, 1], to: [0, 0, -1], formula: '|0⟩ → i|1⟩', desc: 'Pauli-Y rotates π rad about Y axis (flip + phase).' },
  z: { from: [1, 0, 0], to: [-1, 0, 0], formula: '|+⟩ → |−⟩', desc: 'Pauli-Z flips relative phase by π around Z axis.' },
  s: { from: [1, 0, 0], to: [0, 1, 0], formula: '|+⟩ → |+i⟩', desc: 'S phase gate rotates +π/2 around the Z equator.' },
  sdg: { from: [1, 0, 0], to: [0, -1, 0], formula: '|+⟩ → |−i⟩', desc: 'S† inverse phase gate rotates −π/2 around Z.' },
  t: { from: [1, 0, 0], to: [0.707, 0.707, 0], formula: '|+⟩ → (|0⟩ + e^{iπ/4}|1⟩)/√2', desc: 'T gate (π/8) rotates +π/4 around Z; enables universal QC.' },
  tdg: { from: [1, 0, 0], to: [0.707, -0.707, 0], formula: 'Rz(−π/4)', desc: 'T† inverse π/8 gate rotates −π/4 around Z.' },
  sx: { from: [0, 0, 1], to: [0, -1, 0], formula: '√X · |0⟩ → |−i⟩', desc: 'Square-root of NOT rotates +π/2 about X.' },
  rx: { from: [0, 0, 1], to: [0, -1, 0], formula: 'Rx(θ) = exp(−iθX/2)', desc: 'Continuous X-axis Bloch rotation by angle θ.' },
  ry: { from: [0, 0, 1], to: [1, 0, 0], formula: 'Ry(θ) = exp(−iθY/2)', desc: 'Continuous Y-axis Bloch rotation by angle θ.' },
  rz: { from: [1, 0, 0], to: [0, 1, 0], formula: 'Rz(φ) = exp(−iφZ/2)', desc: 'Continuous Z-axis phase rotation around equator.' },
  p: { from: [1, 0, 0], to: [0, 1, 0], formula: '|1⟩ → e^{iφ}|1⟩', desc: 'Phase shift applied to the |1⟩ amplitude.' },
  u: { from: [0, 0, 1], to: [0.707, 0.5, 0.5], formula: 'U(θ, φ, λ)', desc: 'Arbitrary universal single-qubit SU(2) rotation.' },
  cx: { from: [0, 0, 1], to: [0, 0, 0], formula: '|c, t⟩ → |c, t ⊕ c⟩', desc: 'Controlled-NOT entangles control & target (|r| → 0).' },
  cz: { from: [1, 0, 0], to: [0, 0, 0], formula: '|11⟩ → −|11⟩', desc: 'Controlled-Z adds a π phase to |11⟩, entangling qubits.' },
  cy: { from: [0, 0, 1], to: [0, 0, 0], formula: 'C-Y', desc: 'Controlled Pauli-Y entangling gate.' },
  ch: { from: [0, 0, 1], to: [0.5, 0, 0.5], formula: 'C-H', desc: 'Controlled Hadamard superposition gate.' },
  swap: { from: [0, 0, 1], to: [0, 0, -1], formula: '|a, b⟩ → |b, a⟩', desc: 'Exchanges quantum states between two wires.' },
  iswap: { from: [0, 0, 1], to: [0, 1, 0], formula: 'iSWAP', desc: 'Swaps two qubits while imparting an i phase to |01⟩, |10⟩.' },
  ccx: { from: [0, 0, 1], to: [0, 0, -1], formula: 'Toffoli (CCX)', desc: 'Flips target qubit only when both controls are |1⟩.' },
  measure: { from: [1, 0, 0], to: [0, 0, 1], formula: 'Collapse → {0, 1}', desc: 'Projective Z-basis measurement into classical bit.' },
  reset: { from: [0, 0, -1], to: [0, 0, 1], formula: 'ρ → |0⟩⟨0|', desc: 'Resets qubit deterministically back to |0⟩.' },
  bit_flip: { from: [0, 0, 1], to: [0, 0, 0.6], formula: 'ε_X(ρ)', desc: 'Stochastic X error shrinks Bloch vector along Z & Y.' },
  phase_flip: { from: [1, 0, 0], to: [0.6, 0, 0], formula: 'ε_Z(ρ)', desc: 'Dephasing noise shrinks equatorial coherence (X, Y).' },
  depolarize: { from: [0.7, 0, 0.7], to: [0.42, 0, 0.42], formula: 'ρ → (1−p)ρ + pI/2', desc: 'Isotropic depolarizing channel contracts Bloch sphere.' },
  amp_damp: { from: [0, 0, -1], to: [0, 0, -0.35], formula: 'T₁ relaxation', desc: 'Spontaneous energy decay pulling |1⟩ back toward |0⟩.' },
};

export const CircuitsStudio: React.FC = () => {
  const theme = useStudio((s) => s.theme);
  const isLight = theme === 'light';

  const info = useCircuitStore((s) => s.info);
  const activeExampleId = useCircuitStore((s) => s.activeExampleId);
  const doc = useCircuitStore((s) => s.doc);
  const prefs = useCircuitStore((s) => s.prefs);
  const result = useCircuitStore((s) => s.result);
  const layers = useCircuitStore((s) => s.layers);
  const idealDist = useCircuitStore((s) => s.idealDist);
  const equations = useCircuitStore((s) => s.equations);
  const eqError = useCircuitStore((s) => s.eqError);
  const error = useCircuitStore((s) => s.error);
  const selectedIdx = useCircuitStore((s) => s.selectedIdx);
  const tool = useCircuitStore((s) => s.tool);
  const picks = useCircuitStore((s) => s.picks);
  const pickCol = useCircuitStore((s) => s.pickCol);
  const activeCol = useCircuitStore((s) => s.activeCol);
  const tab = useCircuitStore((s) => s.tab);
  const galleryOpen = useCircuitStore((s) => s.galleryOpen);
  const gatesOpen = useCircuitStore((s) => s.gatesOpen);
  const inspectorOpen = useCircuitStore((s) => s.inspectorOpen);
  const setGatesOpen = useCircuitStore((s) => s.setGatesOpen);
  const setInspectorOpen = useCircuitStore((s) => s.setInspectorOpen);

  const init = useCircuitStore((s) => s.init);
  const loadExample = useCircuitStore((s) => s.loadExample);
  const loadDoc = useCircuitStore((s) => s.loadDoc);
  const newCircuit = useCircuitStore((s) => s.newCircuit);
  const setTool = useCircuitStore((s) => s.setTool);
  const setGalleryOpen = useCircuitStore((s) => s.setGalleryOpen);
  const clickCell = useCircuitStore((s) => s.clickCell);
  const dropGateAt = useCircuitStore((s) => s.dropGateAt);
  const selectOp = useCircuitStore((s) => s.selectOp);
  const setActiveCol = useCircuitStore((s) => s.setActiveCol);
  const setTab = useCircuitStore((s) => s.setTab);
  const updateOp = useCircuitStore((s) => s.updateOp);
  const moveOp = useCircuitStore((s) => s.moveOp);
  const moveOpTo = useCircuitStore((s) => s.moveOpTo);
  const deleteSelected = useCircuitStore((s) => s.deleteSelected);
  const setQubits = useCircuitStore((s) => s.setQubits);
  const setValues = useCircuitStore((s) => s.setValues);
  const setPref = useCircuitStore((s) => s.setPref);
  const setNoiseParam = useCircuitStore((s) => s.setNoiseParam);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panStateRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [isPanning, setIsPanning] = useState(false);
  const [dragOp, setDragOp] = useState<{
    idx: number;
    startQ: number;
    startCol: number;
    startX: number;
    startY: number;
    targetCol: number;
    qDelta: number;
    moved: boolean;
  } | null>(null);
  const [dropCell, setDropCell] = useState<{ q: number; col: number; gate: string } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ q: number; col: number } | null>(null);
  const [hoveredGate, setHoveredGate] = useState<string | null>(null);
  const [hoveredRho, setHoveredRho] = useState<[number, number] | null>(null);
  const [blochLarge, setBlochLarge] = useState(false);
  const [expandedBlochQ, setExpandedBlochQ] = useState<number | null>(null);
  const [rhoView, setRhoView] = useState<'area' | 'numbers'>('area');
  const [gateQuery, setGateQuery] = useState('');
  const [wideDeck, setWideDeck] = useState(false);
  const [noiseOpen, setNoiseOpen] = useState(false);
  const [codeText, setCodeText] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [valuesDraft, setValuesDraft] = useState('');

  useEffect(() => { void init(); }, [init]);

  useEffect(() => {
    setValuesDraft(Object.entries(doc.values || {}).map(([k, v]) => `${k} = ${v}`).join('\n'));
  }, [doc.values]);

  const asJson = useMemo(
    () => `{\n  "qubits": ${doc.qubits},\n  "values": ${JSON.stringify(doc.values || {})},\n  "ops": [\n${doc.ops.map((o) => `    ${JSON.stringify(o)}`).join(',\n')}\n  ]\n}`,
    [doc],
  );
  useEffect(() => {
    if (tab === 'code') { setCodeText(asJson); setCodeErr(''); }
  }, [tab, asJson]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) useCircuitStore.getState().redo();
        else useCircuitStore.getState().undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useCircuitStore.getState().redo();
      } else if (e.key === 'Escape') {
        useCircuitStore.getState().setTool(null);
        useCircuitStore.getState().selectOp(null);
        useCircuitStore.getState().setGalleryOpen(false);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        useCircuitStore.getState().deleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dragOpRef = useRef(dragOp);
  dragOpRef.current = dragOp;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // 1. Canvas drag-to-pan
      const pan = panStateRef.current;
      if (pan && boardRef.current) {
        const dx = e.clientX - pan.startX;
        const dy = e.clientY - pan.startY;
        if (Math.hypot(dx, dy) > 3) pan.moved = true;
        if (pan.moved) {
          boardRef.current.scrollLeft = pan.scrollLeft - dx;
          boardRef.current.scrollTop = pan.scrollTop - dy;
        }
        return;
      }
      // 2. Placed gate drag-to-move (column + qubit wire snap)
      const d = dragOpRef.current;
      if (!d || !svgRef.current) return;
      const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (!d.moved && dist < 5) return;
      const r = svgRef.current.getBoundingClientRect();
      const rawCol = Math.max(0, Math.floor((e.clientX - r.left - LEFT_PAD) / CELL_W));
      const rawQ = Math.max(0, Math.min(doc.qubits - 1, Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H)));
      const op = doc.ops[d.idx];
      if (!op) return;
      const [lo, hi] = opSpan(op);
      const qDelta = Math.max(-lo, Math.min(doc.qubits - 1 - hi, rawQ - d.startQ));
      if (!d.moved || d.targetCol !== rawCol || d.qDelta !== qDelta) {
        setDragOp({ ...d, targetCol: rawCol, qDelta, moved: true });
      }
    };

    const onUp = () => {
      if (panStateRef.current) {
        if (panStateRef.current.moved) {
          suppressClickRef.current = true;
          setTimeout(() => { suppressClickRef.current = false; }, 0);
        }
        panStateRef.current = null;
        setIsPanning(false);
      }
      const d = dragOpRef.current;
      if (d) {
        if (d.moved) {
          suppressClickRef.current = true;
          setTimeout(() => { suppressClickRef.current = false; }, 0);
          moveOpTo(d.idx, d.targetCol, d.qDelta);
        } else {
          selectOp(d.idx);
        }
        setDragOp(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [doc.ops, doc.qubits, moveOpTo, selectOp]);

  const cols = useMemo(() => computeLayout(doc), [doc]);
  const maxCol = Math.max(0, ...cols, 0);
  const numCols = Math.max(maxCol + 3, 9);
  const svgW = LEFT_PAD + numCols * CELL_W + 46;
  const svgH = TOP_PAD + doc.qubits * ROW_H + 24;

  const colX = (c: number) => LEFT_PAD + c * CELL_W + CELL_W / 2;
  const rowY = (q: number) => TOP_PAD + q * ROW_H + ROW_H / 2;

  // Resolve the active scrubbed layer snapshot (or final circuit state when activeCol === null!)
  const activeSnap = useMemo(() => {
    if (activeCol === null || layers.length === 0) return null;
    return layers.find((l) => l.col === activeCol) || null;
  }, [activeCol, layers]);

  const prevSnap = useMemo(() => {
    if (layers.length < 2) return null;
    if (activeCol === null) return layers[layers.length - 2] || null;
    const idx = layers.findIndex((l) => l.col === activeCol);
    return idx > 0 ? layers[idx - 1] : null;
  }, [activeCol, layers]);

  const shownDist = activeSnap ? activeSnap.distribution : result?.distribution || [];
  const shownSv = activeSnap ? activeSnap.statevector : result?.statevector || null;
  const shownBloch = activeSnap ? activeSnap.bloch : result?.bloch || null;

  // Map basis string -> phase angle in radians for Quantum Phase-Colored Probability Bars!
  const phaseByBasis = useMemo(() => {
    const m: Record<string, number> = {};
    if (shownSv) {
      for (const a of shownSv) {
        if (a.re !== null && a.im !== null) m[a.basis] = Math.atan2(a.im, a.re);
      }
    }
    return m;
  }, [shownSv]);

  // Ideal baseline probability map for Real-vs-Ideal Ghost Overlay!
  const idealByBasis = useMemo(() => {
    const m: Record<string, number> = {};
    if (idealDist) {
      for (const d of idealDist) {
        if (d.p !== null) m[d.bits] = d.p;
      }
    }
    return m;
  }, [idealDist]);

  // Identify genuinely entangled qubits (purity |r| < 0.96 in pure state) to draw glowing Entanglement Bridges on the canvas!
  const entangledQubits = useMemo(() => {
    if (!shownBloch || (prefs.mode === 'real' && Object.values(prefs.noise).some(Boolean))) return [];
    const out: number[] = [];
    shownBloch.forEach((b, q) => {
      if (b[0] !== null && b[1] !== null && b[2] !== null && Math.hypot(b[0], b[1], b[2]) < 0.95) out.push(q);
    });
    return out;
  }, [shownBloch, prefs.mode, prefs.noise]);

  const selOp = selectedIdx !== null ? doc.ops[selectedIdx] || null : null;
  const measuredBits = useMemo(
    () => [...new Set(doc.ops.filter((o) => o.gate === 'measure').map((o) => o.bit ?? o.qubits[0]))].sort((a, b) => a - b),
    [doc.ops],
  );

  const handleSave = () => {
    const blob = new Blob([JSON.stringify({ circuit: doc, settings: prefs }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'quantumlab-circuit.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const parseSource = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{')) {
      const r = await fetch('/api/qasm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ qasm: trimmed }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      return { circuit: d.circuit as typeof doc, settings: undefined };
    }
    const parsed = JSON.parse(trimmed);
    const r = await fetch('/api/qasm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ circuit: parsed.circuit || parsed, check: true }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    return { circuit: d.circuit as typeof doc, settings: parsed.settings };
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const parsed = await parseSource(await f.text());
      loadDoc(parsed.circuit, parsed.settings);
    } catch (err) { setCodeErr((err as Error).message); }
  };

  const showAsQasm = async () => {
    setCodeErr('');
    try {
      const r = await fetch('/api/qasm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ circuit: doc }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setCodeText(d.qasm);
    } catch (err) { setCodeErr((err as Error).message); }
  };

  const applyCode = async () => {
    setCodeErr('');
    try {
      const parsed = await parseSource(codeText);
      loadDoc(parsed.circuit, parsed.settings);
    } catch (err) { setCodeErr((err as Error).message); }
  };

  const toolNeed = tool ? opShape({ gate: tool, qubits: [0] }, info) : null;
  const toolNc = toolNeed?.[0] || 0;
  const toolNt = toolNeed?.[1] || 1;
  const toolTotal = toolNc + toolNt;
  const nextRoleLabel = !tool
    ? ''
    : picks.length < toolNc
      ? toolNc > 1 ? `Control ${picks.length + 1}` : 'Control'
      : toolNt > 1 ? `Target ${picks.length - toolNc + 1}` : 'Target';
  const hintText = !tool
    ? 'Drag gates to move/reorder · Drag background to pan · Scrub layers above'
    : toolTotal === 1
      ? `${GATE_NAMES[tool] || tool}: click any wire to place · Esc cancels`
      : `${GATE_NAMES[tool] || tool}: pick ${nextRoleLabel} (${picks.length}/${toolTotal})`;

  const renderGateSvg = (op: CircuitOp, idx: number, col: number) => {
    if (op.gate === 'barrier') return null;
    const { controls, targets } = opRoles(op, info);
    const allQ = [...controls, ...targets];
    const lo = Math.min(...allQ);
    const hi = Math.max(...allQ);
    const isNoise = info?.noise.includes(op.gate) ?? false;
    const faded = (prefs.mode === 'ideal' && isNoise) || (activeCol !== null && col > activeCol);
    const isSel = idx === selectedIdx;
    const isStep = activeCol !== null && col === activeCol;
    const acc = gateAccent(op.gate, isNoise);
    const strokeCol = isSel ? '#0A84FF' : isStep ? '#30D158' : acc.border;

    const isDraggingThis = dragOp?.moved && dragOp.idx === idx;
    return (
      <g
        key={idx}
        transform={`translate(${colX(col)}, 0)`}
        opacity={isDraggingThis ? 0.3 : faded ? 0.28 : 1}
        className={`${tool ? 'cursor-crosshair' : isDraggingThis ? 'cursor-grabbing' : 'cursor-grab'} transition-opacity`}
        onPointerDown={(e) => {
          if (e.button !== 0 || tool) return;
          e.stopPropagation();
          if (!svgRef.current) return;
          const r = svgRef.current.getBoundingClientRect();
          const startQ = Math.max(0, Math.min(doc.qubits - 1, Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H)));
          setDragOp({
            idx,
            startQ,
            startCol: col,
            startX: e.clientX,
            startY: e.clientY,
            targetCol: col,
            qDelta: 0,
            moved: false,
          });
        }}
        onClick={(e) => {
          if (tool) return;
          e.stopPropagation();
        }}
      >
        {hi > lo && <line x1={0} x2={0} y1={rowY(lo)} y2={rowY(hi)} stroke={strokeCol} strokeWidth={isSel ? 2.2 : 1.7} />}
        {controls.map((q) => (
          <circle key={`c-${q}`} cx={0} cy={rowY(q)} r={5.2} fill={strokeCol} stroke={isLight ? '#FFFFFF' : '#141417'} strokeWidth="1.5" />
        ))}
        {targets.map((q) => {
          const y = rowY(q);
          if ((op.gate === 'x' && controls.length) || op.gate === 'cx' || op.gate === 'ccx') {
            return (
              <g key={`t-${q}`}>
                <circle cx={0} cy={y} r={13.5} fill={isLight ? '#FFFFFF' : '#1D1D21'} stroke={strokeCol} strokeWidth={isSel ? 2.2 : 1.7} />
                <path d={`M-8.5 ${y}h17M0 ${y - 8.5}v17`} stroke={strokeCol} strokeWidth="1.7" strokeLinecap="round" />
              </g>
            );
          }
          if (op.gate === 'swap' || op.gate === 'cswap') {
            return (
              <g key={`t-${q}`}>
                <rect x={-14} y={y - 14} width={28} height={28} fill="transparent" />
                <path d={`M-7.5 ${y - 7.5}l15 15M7.5 ${y - 7.5}l-15 15`} stroke={strokeCol} strokeWidth="2" strokeLinecap="round" />
              </g>
            );
          }
          const label = ON_TARGET[op.gate] || GATE_NAMES[op.gate] || op.gate;
          const note = op.gate === 'measure' ? `c${op.bit ?? q}` : (op.params || []).join(', ');
          return (
            <g key={`t-${q}`}>
              <rect x={-23} y={y - 16} width={46} height={32} rx={6} fill={isLight ? '#FFFFFF' : '#1D1D21'} stroke={strokeCol} strokeWidth={isSel ? 2.1 : 1.25} />
              <rect x={-23} y={y - 16} width={46} height={32} rx={6} fill={acc.bg} />
              <text x={0} y={y + (note ? -1 : 4.2)} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={isLight ? '#111113' : '#F5F5F7'}>
                {label}
              </text>
              {note && (
                <text x={0} y={y + 11} textAnchor="middle" fontSize="8.8" fontFamily="monospace" fill="var(--ink2)">
                  {String(note).length > 8 ? `${String(note).slice(0, 7)}…` : note}
                </text>
              )}
            </g>
          );
        })}
        {op.if && (
          <text x={0} y={rowY(lo) - 20} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="var(--accent)">
            if c{bitsOf(op.if).join(',c')}={op.if.value}
          </text>
        )}
      </g>
    );
  };

  return (
    <div
      className="fixed inset-0 top-[52px] flex overflow-hidden"
      style={{ background: 'var(--bg)' }}
    >
      <input ref={fileInputRef} type="file" accept=".json,.qasm,.txt" className="hidden" onChange={handleFile} />

      {/* Mobile backdrop when slide-over drawers are open (< 1024px) */}
      {(gatesOpen || inspectorOpen) && (
        <div
          className="fixed inset-0 top-[52px] z-30 bg-black/45 lg:hidden"
          onClick={() => { setGatesOpen(false); setInspectorOpen(false); }}
        />
      )}

      {/* 1. LEFT GATE LIBRARY (Flush 224px on desktop, slide-over drawer on mobile/tablet) */}
      <aside
        className={`pro-dock-left flex-none flex flex-col overflow-hidden transition-transform duration-200 ${
          gatesOpen
            ? 'fixed lg:static left-0 top-[52px] bottom-0 z-40 w-[240px] lg:w-[224px] max-w-[82vw] translate-x-0'
            : 'fixed lg:static left-0 top-[52px] bottom-0 z-40 w-[240px] lg:w-0 max-w-[82vw] -translate-x-full lg:hidden'
        }`}
      >
        <div className="h-[40px] px-3 border-b flex items-center justify-between flex-none" style={{ borderColor: 'var(--border)' }}>
          <span className="text-[12.5px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            Gates
          </span>
          <div className="flex items-center gap-1">
            {tool && (
              <button
                onClick={() => setTool(null)}
                className="pro-btn-tint h-[22px] px-2 rounded-full text-[10.5px] font-medium cursor-pointer"
              >
                Esc
              </button>
            )}
            <button
              onClick={() => setGatesOpen(false)}
              className="lg:hidden w-6 h-6 rounded-full grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer"
              style={{ color: 'var(--ink2)' }}
              aria-label="Close Gates"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="px-2.5 py-2 border-b flex-none" style={{ borderColor: 'var(--border)' }}>
          <div className="relative">
            <Search size={12.5} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--ink3)' }} />
            <input
              value={gateQuery}
              onChange={(e) => setGateQuery(e.target.value)}
              placeholder="Search gates…"
              className="pro-input w-full h-[30px] rounded-full pl-7 pr-3 border text-[12px]"
              style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
            />
          </div>
        </div>
        <div
          onMouseLeave={() => setHoveredGate(null)}
          className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-3.5"
        >
          {Object.entries(GATE_GROUPS).map(([grp, gates]) => {
            const q = gateQuery.trim().toLowerCase();
            const filtered = q
              ? gates.filter((g) => g.toLowerCase().includes(q) || (GATE_NAMES[g] || '').toLowerCase().includes(q) || grp.toLowerCase().includes(q))
              : gates;
            if (!filtered.length) return null;
            return (
              <div key={grp}>
                <div className="text-[10.5px] font-medium mb-1.5 px-0.5" style={{ color: 'var(--ink2)' }}>
                  {grp}
                </div>
                <div className={`grid gap-1.5 ${grp === 'Noise' || grp === 'Measure' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {filtered.map((g) => {
                    const active = tool === g;
                    const isNoise = grp === 'Noise';
                    const acc = gateAccent(g, isNoise);
                    return (
                      <button
                        key={g}
                        draggable
                        onMouseEnter={() => setHoveredGate(g)}
                        onMouseLeave={() => setHoveredGate((prev) => (prev === g ? null : prev))}
                        onDragStart={(e) => {
                          setHoveredGate(null);
                          e.dataTransfer.setData('application/x-quantumlab-gate', g);
                          e.dataTransfer.effectAllowed = 'copy';
                          setDropCell({ q: 0, col: 0, gate: g });
                        }}
                        onDragEnd={() => setDropCell(null)}
                        onClick={() => setTool(g)}
                        className={`relative h-[32px] px-1.5 rounded-xl text-[11.5px] font-medium cursor-grab active:cursor-grabbing truncate ${active ? 'pro-primary font-semibold' : 'pro-key'}`}
                        style={!active ? {
                          borderColor: `color-mix(in oklab, ${acc.border} 28%, var(--border))`,
                          background: `linear-gradient(180deg, color-mix(in oklab, ${acc.border} 10%, var(--surface-2)) 0%, var(--surface-2) 100%)`,
                          color: 'var(--ink)',
                        } : undefined}
                        title={`Click or drag ${GATE_NAMES[g] || g} onto a wire`}
                      >
                        <span
                          className="absolute top-[5px] right-[5px] w-[5px] h-[5px] rounded-full"
                          style={{ background: active ? '#FFFFFF' : acc.border, opacity: active ? 0.92 : 0.9 }}
                        />
                        {GATE_NAMES[g] || g}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* 1.5 Floating Live Anatomy Bloch-Sphere Hover Popover for Gate Palette */}
      {hoveredGate && !dropCell && (
        <div
          className="pro-popover fixed left-[234px] top-[62px] z-40 w-[216px] rounded-[12px] p-3 flex flex-col gap-2 pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
              {GATE_NAMES[hoveredGate] || hoveredGate} Gate
            </span>
            <span className="text-[10px] font-mono" style={{ color: 'var(--ink2)' }}>
              Bloch
            </span>
          </div>
          {(() => {
            const pv = GATE_PREVIEW[hoveredGate] || {
              from: [0, 0, 1] as [number, number, number],
              to: [0.707, 0.707, 0] as [number, number, number],
              formula: `${GATE_NAMES[hoveredGate] || hoveredGate}|ψ⟩`,
              desc: 'Quantum gate transformation on the Bloch sphere.',
            };
            return (
              <>
                <AnatomyBlochSphere qubit={0} vec={pv.to} prevVec={pv.from} theme={theme} />
                <div className="text-[11px] font-mono font-semibold text-center" style={{ color: 'var(--accent)' }}>
                  {pv.formula}
                </div>
                <div className="text-[10.5px] leading-snug text-center" style={{ color: 'var(--ink2)' }}>
                  {pv.desc}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* 2. FLUSH CENTER CIRCUIT CANVAS + CLEAN DEDUPLICATED SUB-TOOLBAR + LAYER SCRUBBER */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="pro-toolbar h-[42px] px-2.5 sm:px-3 flex items-center justify-between gap-2 flex-none overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 flex-none">
            <button
              onClick={() => setGalleryOpen(true)}
              className="pro-key flex items-center gap-1.5 h-[28px] px-3 rounded-full text-[12px] font-medium cursor-pointer"
            >
              <LayoutGrid size={13} style={{ color: 'var(--accent-hi)' }} /> Algorithms
            </button>
            <div className="recessed-well inline-flex items-center h-[28px] rounded-full p-[2px] gap-0.5">
              <span className="text-[10.5px] font-mono pl-2 pr-0.5" style={{ color: 'var(--ink2)' }}>Q</span>
              <button
                onClick={() => setQubits(doc.qubits - 1)}
                disabled={doc.qubits <= 1}
                className="w-[22px] h-[24px] rounded-full grid place-items-center cursor-pointer hover:bg-[var(--surface-hover)] disabled:opacity-35"
                title="Remove Qubit"
              >
                <Minus size={12} />
              </button>
              <span className="w-5 text-center font-mono text-[12px] font-semibold tabular-nums">{doc.qubits}</span>
              <button
                onClick={() => setQubits(doc.qubits + 1)}
                className="w-[22px] h-[24px] rounded-full grid place-items-center cursor-pointer hover:bg-[var(--surface-hover)]"
                title="Add Qubit"
              >
                <Plus size={12} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-none">
            {/* Compact File Cluster (Undo/Redo lives cleanly in the TopBar; Sample lives in the Dock!) */}
            <div className="recessed-well hidden sm:inline-flex items-center h-[28px] rounded-full p-[2px] gap-0.5">
              <button onClick={newCircuit} className="w-[24px] h-[24px] rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer" style={{ color: 'var(--ink2)' }} title="New Circuit"><FilePlus2 size={13.5} /></button>
              <button onClick={() => fileInputRef.current?.click()} className="w-[24px] h-[24px] rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer" style={{ color: 'var(--ink2)' }} title="Open JSON / QASM"><FolderOpen size={13.5} /></button>
              <button onClick={handleSave} className="w-[24px] h-[24px] rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer" style={{ color: 'var(--ink2)' }} title="Save Circuit JSON"><Download size={13.5} /></button>
            </div>

            <div className="recessed-well inline-flex items-center h-[28px] rounded-full px-2.5 gap-1.5">
              <span className="text-[10.5px]" style={{ color: 'var(--ink2)' }}>Shots</span>
              <input
                type="number"
                min={0}
                max={1000000}
                step={100}
                value={prefs.shots}
                onChange={(e) => setPref('shots', Math.min(1000000, Math.max(0, Math.round(Number(e.target.value) || 0))))}
                className="pro-input-bare w-[52px] bg-transparent border-0 font-mono text-[11.5px] font-semibold tabular-nums text-right outline-none"
                style={{ color: 'var(--ink)' }}
                aria-label="Measurement Shots"
              />
            </div>
          </div>
        </div>

        {/* Flush Interactive Drag-and-Drop SVG Circuit Board + Logic Pro Top Timeline Ruler */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          {/* Logic-Pro-Style Top Quantum State Timeline Ruler (right above the qubit tracks!) */}
          <div className="border-b flex flex-col flex-none" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
            <div className="h-[36px] px-3 flex items-center gap-2">
              <span className="text-[11px] font-medium flex-none" style={{ color: 'var(--ink2)' }}>
                Timeline
              </span>
              <button
                onClick={() => setActiveCol(activeCol === null ? maxCol : Math.max(-1, activeCol - 1))}
                className="w-[24px] h-[24px] rounded-[5px] hover:bg-black/5 dark:hover:bg-white/6 grid place-items-center cursor-pointer"
                style={{ color: 'var(--ink2)' }}
              >
                <ChevronLeft size={13} />
              </button>
              <div className="recessed-well flex-1 flex gap-0.5 p-[2px] rounded-[7px] overflow-x-auto no-scrollbar">
                <button
                  onClick={() => setActiveCol(null)}
                  className={`px-2.5 h-[22px] rounded-[5px] text-[11px] cursor-pointer flex-none transition ${activeCol === null ? 'seg-active font-semibold' : 'font-medium'}`}
                  style={{ color: activeCol === null ? 'var(--ink)' : 'var(--ink2)' }}
                >
                  Final
                </button>
                {layers.length > 0 && (
                  <button
                    onClick={() => setActiveCol(-1)}
                    className={`px-2.5 h-[22px] rounded-[5px] text-[11px] font-mono cursor-pointer flex-none transition ${activeCol === -1 ? 'seg-active font-semibold' : ''}`}
                    style={{ color: activeCol === -1 ? 'var(--accent)' : 'var(--ink2)' }}
                  >
                    |0⟩
                  </button>
                )}
                {Array.from({ length: Math.min(maxCol + 1, 24) }, (_, c) => (
                  <button
                    key={c}
                    onClick={() => setActiveCol(c)}
                    className={`px-2.5 h-[22px] rounded-[5px] text-[11px] font-mono cursor-pointer flex-none transition ${activeCol === c ? 'seg-active font-semibold' : ''}`}
                    style={{ color: activeCol === c ? 'var(--accent)' : 'var(--ink2)' }}
                  >
                    L{c + 1}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setActiveCol(activeCol === null ? 0 : activeCol >= maxCol ? null : activeCol + 1)}
                className="w-[24px] h-[24px] rounded-[5px] hover:bg-black/5 dark:hover:bg-white/6 grid place-items-center cursor-pointer"
                style={{ color: 'var(--ink2)' }}
              >
                <ChevronRight size={13} />
              </button>
              {entangledQubits.length >= 2 && (
                <span className="text-[10.5px] font-mono font-medium pl-1.5 border-l flex-none" style={{ borderColor: 'var(--border)', color: '#BF5AF2' }}>
                  Entangled: {entangledQubits.map((q) => `q${q}`).join(', ')}
                </span>
              )}
            </div>
            <div className="h-[2px] w-full" style={{ background: 'var(--border)' }}>
              <div
                className="h-full transition-[width] duration-200"
                style={{
                  width: `${
                    activeCol === null
                      ? 100
                      : activeCol < 0
                        ? 8
                        : Math.max(12, ((activeCol + 1) / Math.max(maxCol + 1, 1)) * 100)
                  }%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>

          <div
            ref={boardRef}
            className={`blueprint-surface flex-1 overflow-auto p-6 pb-[88px] relative ${isPanning ? 'cursor-grabbing select-none' : !tool ? 'cursor-grab' : ''}`}
            onPointerDown={(e) => {
              // Middle-click anywhere OR left-click on empty canvas background starts drag-to-pan
              if (e.button === 1 || (e.button === 0 && !tool && boardRef.current)) {
                if (e.button === 1) e.preventDefault();
                panStateRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  scrollLeft: boardRef.current!.scrollLeft,
                  scrollTop: boardRef.current!.scrollTop,
                  moved: false,
                };
                setIsPanning(true);
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              if (!svgRef.current) return;
              const r = svgRef.current.getBoundingClientRect();
              const col = Math.max(0, Math.floor((e.clientX - r.left - LEFT_PAD) / CELL_W));
              const q = Math.max(0, Math.min(doc.qubits - 1, Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H)));
              setDropCell((prev) => (prev ? { ...prev, q, col } : { q, col, gate: 'h' }));
            }}
            onDragLeave={() => setDropCell(null)}
            onDrop={(e) => {
              e.preventDefault();
              const g = e.dataTransfer.getData('application/x-quantumlab-gate');
              if (g && svgRef.current) {
                const r = svgRef.current.getBoundingClientRect();
                const col = Math.max(0, Math.floor((e.clientX - r.left - LEFT_PAD) / CELL_W));
                const q = Math.max(0, Math.min(doc.qubits - 1, Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H)));
                dropGateAt(g, q, col);
              }
              setDropCell(null);
            }}
          >
            {tool && (
              <div
                className="pro-popover inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full text-[11.5px] font-medium mb-3"
                style={{ color: 'var(--ink)' }}
              >
                <span className="w-2 h-2 rounded-full flex-none" style={{ background: 'var(--accent)' }} />
                <span style={{ color: 'var(--accent-hi)' }}>{hintText}</span>
                {toolTotal > 1 && doc.qubits <= 16 && (
                  <div className="inline-flex items-center gap-1 pl-2 border-l" style={{ borderColor: 'var(--border)' }}>
                    {Array.from({ length: doc.qubits }, (_, q) => {
                      const pIdx = picks.indexOf(q);
                      const picked = pIdx >= 0;
                      const roleTag = picked
                        ? pIdx < toolNc
                          ? (toolNc > 1 ? `C${pIdx + 1}` : 'C')
                          : (toolNt > 1 ? `T${pIdx - toolNc + 1}` : 'T')
                        : '';
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => clickCell(q, picks.length ? pickCol : Math.max(0, maxCol + 1))}
                          className={`h-[24px] px-2 rounded-full font-mono text-[11px] cursor-pointer transition ${picked ? 'pro-primary font-semibold' : 'pro-key'}`}
                          style={{ color: picked ? '#FFFFFF' : 'var(--ink)' }}
                          title={picked ? `Unpin q${q} (${roleTag})` : `Assign q${q} as ${nextRoleLabel}`}
                        >
                          q{q}{roleTag ? ` · ${roleTag}` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setTool(null)}
                  className="pro-key h-[24px] px-2.5 rounded-full text-[11px] cursor-pointer"
                  style={{ color: 'var(--ink2)' }}
                >
                  Cancel
                </button>
              </div>
            )}
            {doc.qubits > 200 || doc.ops.length > 1500 ? (
              <div className="p-6 text-[13px]" style={{ color: 'var(--ink2)' }}>
                {doc.qubits} qubits and {doc.ops.length} operations are too dense to draw interactively. Use the <strong>QASM</strong> tab on the right to inspect or edit the circuit.
              </div>
            ) : (
              <svg
                ref={svgRef}
                width={svgW}
                height={svgH}
                className={`select-none ${tool ? 'cursor-crosshair' : ''}`}
                onMouseMove={(e) => {
                  if (!tool) { if (hoverCell) setHoverCell(null); return; }
                  const r = e.currentTarget.getBoundingClientRect();
                  const col = Math.max(0, Math.floor((e.clientX - r.left - LEFT_PAD) / CELL_W));
                  const q = Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H);
                  if (q >= 0 && q < doc.qubits) {
                    setHoverCell((prev) => (prev && prev.q === q && prev.col === col ? prev : { q, col }));
                  } else if (hoverCell) {
                    setHoverCell(null);
                  }
                }}
                onMouseLeave={() => setHoverCell(null)}
                onClick={(e) => {
                  if (suppressClickRef.current) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const col = Math.floor((e.clientX - r.left - LEFT_PAD) / CELL_W);
                  const q = Math.floor((e.clientY - r.top - TOP_PAD) / ROW_H);
                  if (q >= 0 && q < doc.qubits && col >= 0) clickCell(q, col);
                }}
              >
                {/* Live State Scrub Barrier Curtain */}
                {activeCol !== null && (
                  <g>
                    <rect
                      x={activeCol < 0 ? LEFT_PAD - 2 : LEFT_PAD + activeCol * CELL_W + 4}
                      y={TOP_PAD - 8}
                      width={activeCol < 0 ? 4 : CELL_W - 8}
                      height={doc.qubits * ROW_H + 16}
                      rx={8}
                      fill="rgba(48,209,88,0.10)"
                      stroke="rgba(48,209,88,0.55)"
                      strokeDasharray="4 3"
                    />
                  </g>
                )}

                {/* Drag-and-Drop Snap Ghost */}
                {dropCell && (
                  <rect
                    x={colX(dropCell.col) - 24}
                    y={rowY(dropCell.q) - 17}
                    width={48}
                    height={34}
                    rx={7}
                    fill="rgba(10,132,255,0.18)"
                    stroke="#0A84FF"
                    strokeWidth="1.6"
                    strokeDasharray="4 2"
                  />
                )}

                {/* Live Dragged-Gate Ghost Preview (Column + Qubit Wire Shift!) */}
                {dragOp?.moved && doc.ops[dragOp.idx] && (() => {
                  const orig = doc.ops[dragOp.idx];
                  const { controls, targets } = opRoles(orig, info);
                  const shiftedC = controls.map((q) => q + dragOp.qDelta);
                  const shiftedT = targets.map((q) => q + dragOp.qDelta);
                  const allQ = [...shiftedC, ...shiftedT];
                  const lo = Math.min(...allQ);
                  const hi = Math.max(...allQ);
                  const cx = colX(dragOp.targetCol);
                  return (
                    <g className="pointer-events-none" transform={`translate(${cx}, 0)`}>
                      <rect
                        x={-CELL_W / 2 + 6}
                        y={rowY(lo) - 22}
                        width={CELL_W - 12}
                        height={(hi - lo) * ROW_H + 44}
                        rx={8}
                        fill="rgba(59,130,246,0.10)"
                        stroke="#3B82F6"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                      {hi > lo && (
                        <line x1={0} x2={0} y1={rowY(lo)} y2={rowY(hi)} stroke="#6EA8FE" strokeWidth="2" strokeDasharray="3 2" />
                      )}
                      {shiftedC.map((q) => (
                        <circle key={`dc-${q}`} cx={0} cy={rowY(q)} r={6} fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.4" />
                      ))}
                      {shiftedT.map((q) => (
                        <g key={`dt-${q}`} transform={`translate(0, ${rowY(q)})`}>
                          {orig.gate === 'cx' || orig.gate === 'ccx' ? (
                            <>
                              <circle r={13.5} fill="rgba(59,130,246,0.22)" stroke="#6EA8FE" strokeWidth="1.8" strokeDasharray="3 2" />
                              <path d="M-8 0h16M0 -8v16" stroke="#6EA8FE" strokeWidth="1.8" strokeLinecap="round" />
                            </>
                          ) : orig.gate === 'swap' || orig.gate === 'cswap' ? (
                            <path d="M-7.5 -7.5l15 15M7.5 -7.5l-15 15" stroke="#6EA8FE" strokeWidth="2" strokeLinecap="round" />
                          ) : (
                            <>
                              <rect x={-23} y={-16} width={46} height={32} rx={6} fill="rgba(59,130,246,0.24)" stroke="#6EA8FE" strokeWidth="1.8" strokeDasharray="3 2" />
                              <text x={0} y={4} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#6EA8FE">
                                {ON_TARGET[orig.gate] || GATE_NAMES[orig.gate] || orig.gate}
                              </text>
                            </>
                          )}
                        </g>
                      ))}
                    </g>
                  );
                })()}

                {/* Qubit rails */}
                {Array.from({ length: doc.qubits }, (_, q) => (
                  <g key={`wire-${q}`}>
                    <line
                      x1={LEFT_PAD - 6}
                      x2={svgW - 34}
                      y1={rowY(q)}
                      y2={rowY(q)}
                      stroke={entangledQubits.includes(q) ? 'rgba(191,90,242,0.52)' : isLight ? 'rgba(17,17,19,0.24)' : 'rgba(245,245,247,0.22)'}
                      strokeWidth={entangledQubits.includes(q) ? '2' : '1.4'}
                    />
                    <text x={12} y={rowY(q) + 4} fontSize="11.5" fontFamily="monospace" fontWeight="600" fill={entangledQubits.includes(q) ? '#BF5AF2' : 'var(--ink2)'}>
                      |q{q}⟩
                    </text>
                  </g>
                ))}

                {/* Entanglement Bridge Arc */}
                {entangledQubits.length >= 2 && (
                  <g>
                    {entangledQubits.slice(0, -1).map((q, idx) => {
                      const qNext = entangledQubits[idx + 1];
                      const x = svgW - 28;
                      const y1 = rowY(q);
                      const y2 = rowY(qNext);
                      return (
                        <g key={`ent-${q}-${qNext}`}>
                          <path
                            d={`M${x},${y1} C${x + 22},${y1} ${x + 22},${y2} ${x},${y2}`}
                            fill="none"
                            stroke="#BF5AF2"
                            strokeWidth="1.8"
                            strokeDasharray="3 2"
                            opacity={0.85}
                          />
                          <circle cx={x} cy={y1} r="3.2" fill="#BF5AF2" />
                          <circle cx={x} cy={y2} r="3.2" fill="#BF5AF2" />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Gate Operations */}
                {doc.ops.map((op, i) => renderGateSvg(op, i, cols[i]))}

                {/* Multi-qubit Interactive Placement Preview (Pinned Control/Qubit Badges + Live Rubber-Band Target Ghost!) */}
                {tool && (picks.length > 0 || hoverCell) && (() => {
                  const activeC = picks.length > 0 ? pickCol : hoverCell!.col;
                  const cx = colX(activeC);
                  const hoverQ = hoverCell && !picks.includes(hoverCell.q) ? hoverCell.q : null;
                  const allPreviewQ = hoverQ !== null ? [...picks, hoverQ] : [...picks];
                  const lo = allPreviewQ.length ? Math.min(...allPreviewQ) : null;
                  const hi = allPreviewQ.length ? Math.max(...allPreviewQ) : null;
                  const nextIsCtrl = picks.length < toolNc;
                  return (
                    <g className="pointer-events-none">
                      {/* Active placement column guide */}
                      <rect
                        x={LEFT_PAD + activeC * CELL_W + 6}
                        y={TOP_PAD - 6}
                        width={CELL_W - 12}
                        height={doc.qubits * ROW_H + 12}
                        rx={8}
                        fill="rgba(59,130,246,0.06)"
                        stroke="rgba(59,130,246,0.28)"
                        strokeDasharray="3 3"
                      />
                      {/* Live vertical rubber-band connector linking pinned controls to hovered target */}
                      {lo !== null && hi !== null && hi > lo && (
                        <line
                          x1={cx}
                          x2={cx}
                          y1={rowY(lo)}
                          y2={rowY(hi)}
                          stroke="#3B82F6"
                          strokeWidth="2"
                          strokeDasharray="4 3"
                        />
                      )}
                      {/* Pinned qubit badges */}
                      {picks.map((q, pi) => {
                        const isCtrl = pi < toolNc;
                        const tag = isCtrl ? (toolNc > 1 ? `C${pi + 1}` : 'C') : `Q${pi + 1}`;
                        return (
                          <g key={`pick-${q}`} transform={`translate(${cx}, ${rowY(q)})`}>
                            <circle r={10} fill="rgba(59,130,246,0.24)" stroke="#3B82F6" strokeWidth="1.8" />
                            <circle r={5.2} fill="#3B82F6" />
                            <text x={15} y={3.5} fontSize="9.5" fontFamily="monospace" fontWeight="700" fill="#6EA8FE">
                              {tag}
                            </text>
                          </g>
                        );
                      })}
                      {/* Live hover preview for the next qubit being selected */}
                      {hoverQ !== null && (
                        <g transform={`translate(${cx}, ${rowY(hoverQ)})`} opacity={0.86}>
                          {nextIsCtrl ? (
                            <>
                              <circle r={8.5} fill="rgba(59,130,246,0.18)" stroke="#6EA8FE" strokeWidth="1.6" strokeDasharray="3 2" />
                              <circle r={4.2} fill="#6EA8FE" />
                              <text x={14} y={3.5} fontSize="9.5" fontFamily="monospace" fontWeight="600" fill="#6EA8FE">
                                {toolNc > 1 ? `C${picks.length + 1}?` : 'Ctrl?'}
                              </text>
                            </>
                          ) : tool === 'cx' || tool === 'ccx' ? (
                            <>
                              <circle r={13.5} fill={isLight ? 'rgba(255,255,255,0.85)' : 'rgba(24,26,34,0.85)'} stroke="#6EA8FE" strokeWidth="1.8" strokeDasharray="3 2" />
                              <path d="M-8 0h16M0 -8v16" stroke="#6EA8FE" strokeWidth="1.8" strokeLinecap="round" />
                            </>
                          ) : tool === 'swap' || tool === 'cswap' ? (
                            <path d="M-7.5 -7.5l15 15M7.5 -7.5l-15 15" stroke="#6EA8FE" strokeWidth="2.2" strokeLinecap="round" />
                          ) : (
                            <>
                              <rect x={-22} y={-15} width={44} height={30} rx={6} fill="rgba(59,130,246,0.18)" stroke="#6EA8FE" strokeWidth="1.6" strokeDasharray="3 2" />
                              <text x={0} y={4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#6EA8FE">
                                {ON_TARGET[tool] || GATE_NAMES[tool] || tool}
                              </text>
                            </>
                          )}
                        </g>
                      )}
                    </g>
                  );
                })()}
              </svg>
            )}
          </div>
        </div>
      </main>

      {/* 3. RIGHT CIRCUITS INSPECTOR (Flush 388px/510px on desktop, slide-over drawer on mobile/tablet) */}
      <aside
        className={`pro-dock-right flex-none flex flex-col overflow-hidden transition-transform duration-200 ${
          inspectorOpen
            ? 'fixed lg:static right-0 top-[52px] bottom-0 z-40 w-[340px] max-w-[92vw] lg:max-w-none translate-x-0'
            : 'fixed lg:static right-0 top-[52px] bottom-0 z-40 w-[340px] max-w-[92vw] translate-x-full lg:hidden'
        }`}
        style={typeof window !== 'undefined' && window.innerWidth >= 1024 ? { width: wideDeck ? 510 : 388 } : undefined}
      >
        <div className="px-3.5 py-2.5 border-b max-h-[42%] overflow-y-auto flex-none" style={{ borderColor: 'var(--border)' }}>
          {selOp && selectedIdx !== null ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10.5px] font-medium" style={{ color: 'var(--accent)' }}>
                    Gate #{selectedIdx + 1}
                  </span>
                  <div className="text-[14px] font-semibold tracking-tight">{GATE_NAMES[selOp.gate] || selOp.gate}</div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => moveOp(selectedIdx, true)} className="pro-key h-[26px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer">← Earlier</button>
                  <button onClick={() => moveOp(selectedIdx, false)} className="pro-key h-[26px] px-2 rounded-[6px] text-[11px] font-medium cursor-pointer">Later →</button>
                  <button onClick={deleteSelected} className="pro-key w-[26px] h-[26px] rounded-[6px] grid place-items-center cursor-pointer" style={{ color: 'var(--danger)' }} title="Delete Gate"><Trash2 size={12.5} /></button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {selOp.qubits.map((q, qi) => {
                  const nc = opShape(selOp, info)[0];
                  return (
                    <label key={qi} className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--ink2)' }}>{qi < nc ? 'Control' : 'Target'}</span>
                      <select
                        value={q}
                        onChange={(e) => {
                          const nextQ = Number(e.target.value);
                          updateOp(selectedIdx, (o) => {
                            const other = o.qubits.indexOf(nextQ);
                            if (other >= 0) o.qubits[other] = q;
                            o.qubits[qi] = nextQ;
                          });
                        }}
                        className="h-[28px] rounded-[6px] px-2 border font-mono text-[11.5px] outline-none"
                        style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                      >
                        {Array.from({ length: Math.min(doc.qubits, 200) }, (_, w) => (
                          <option key={w} value={w}>q{w}</option>
                        ))}
                      </select>
                    </label>
                  );
                })}
                {selOp.gate === 'measure' && (
                  <label className="flex flex-col gap-1 text-[11px]">
                    <span style={{ color: 'var(--ink2)' }}>Classical bit</span>
                    <input
                      type="number"
                      min={0}
                      value={selOp.bit ?? selOp.qubits[0]}
                      onChange={(e) => updateOp(selectedIdx, (o) => { o.bit = Math.max(0, Math.round(Number(e.target.value) || 0)); })}
                      className="h-[28px] rounded-[6px] px-2 border font-mono text-[11.5px] outline-none"
                      style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                    />
                  </label>
                )}
                {(measuredBits.length > 0 || selOp.if) && !selOp.if?.bits && (
                  <label className="flex flex-col gap-1 text-[11px] col-span-2">
                    <span style={{ color: 'var(--ink2)' }}>Classical condition</span>
                    <select
                      value={selOp.if ? `${selOp.if.bit} ${selOp.if.value}` : ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        updateOp(selectedIdx, (o) => {
                          if (!v) delete o.if;
                          else {
                            const [bit, value] = v.split(' ').map(Number);
                            o.if = { bit, value };
                          }
                        });
                      }}
                      className="h-[28px] rounded-[6px] px-2 border text-[11.5px] outline-none"
                      style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                    >
                      <option value="">Always run</option>
                      {measuredBits.flatMap((b) => [
                        <option key={`${b}-1`} value={`${b} 1`}>If c{b} == 1</option>,
                        <option key={`${b}-0`} value={`${b} 0`}>If c{b} == 0</option>,
                      ])}
                    </select>
                  </label>
                )}
              </div>

              {(selOp.params || []).map((val, pi) => (
                <RotaryAngleDial
                  key={pi}
                  label={(GATE_PARAMS[selOp.gate] || ['Angle (rad)'])[pi] || `Param ${pi + 1}`}
                  valueStr={val}
                  onChange={(nextVal) => updateOp(selectedIdx, (o) => { if (o.params) o.params[pi] = nextVal; })}
                />
              ))}

              <button onClick={() => selectOp(null)} className="text-[11.5px] font-medium self-start cursor-pointer hover:underline" style={{ color: 'var(--accent)' }}>
                ← Back to circuit settings
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
                  Circuit Inspector
                </span>
                <div className="flex items-center gap-1">
                  {prefs.mode === 'real' && (
                    <button
                      onClick={() => setNoiseOpen(!noiseOpen)}
                      className={`h-[26px] px-2 rounded-[6px] text-[11px] font-mono cursor-pointer transition ${noiseOpen ? 'seg-active font-semibold' : 'pro-key'}`}
                      style={{ color: noiseOpen ? 'var(--ink)' : 'var(--ink2)' }}
                    >
                      Noise {noiseOpen ? '−' : '+'}
                    </button>
                  )}
                  <button
                    onClick={() => setWideDeck(!wideDeck)}
                    className={`w-[26px] h-[26px] rounded-[6px] grid place-items-center cursor-pointer transition ${wideDeck ? 'seg-active' : 'hover:bg-black/5 dark:hover:bg-white/6'}`}
                    style={{ color: wideDeck ? 'var(--ink)' : 'var(--ink2)' }}
                    title={wideDeck ? 'Standard Width (388px)' : 'Expand Wide Inspector (510px)'}
                  >
                    <ArrowLeftRight size={13.5} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[11px]">
                  <span style={{ color: 'var(--ink2)' }}>Observables</span>
                  <input
                    value={prefs.observables}
                    onChange={(e) => setPref('observables', e.target.value)}
                    placeholder={doc.qubits <= 6 ? 'Z'.repeat(doc.qubits) : 'ZZZ...'}
                    className="h-[28px] rounded-[6px] px-2 border font-mono text-[11.5px] outline-none"
                    style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px]">
                  <span style={{ color: 'var(--ink2)' }}>Named angles</span>
                  <textarea
                    rows={1}
                    value={valuesDraft}
                    onChange={(e) => setValuesDraft(e.target.value)}
                    onBlur={() => {
                      const entries = valuesDraft
                        .split('\n')
                        .map((l) => l.split('=').map((x) => x.trim()))
                        .filter((p) => p.length === 2 && p[0] && p[1]);
                      setValues(Object.fromEntries(entries));
                    }}
                    placeholder="theta = pi/3"
                    className="h-[28px] leading-[26px] rounded-[6px] px-2 border font-mono text-[11.5px] resize-none outline-none"
                    style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  />
                </label>
              </div>

              {prefs.mode === 'real' && noiseOpen && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  {NOISE_FIELDS.slice(0, 4).map(([k, label, ph]) => (
                    <label key={k} className="flex flex-col gap-1 text-[11px]">
                      <span className="truncate" style={{ color: 'var(--ink2)' }}>{label}</span>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        placeholder={ph}
                        value={prefs.noise[k] ?? ''}
                        onChange={(e) => setNoiseParam(k, e.target.value === '' ? undefined : Number(e.target.value))}
                        className="h-[28px] rounded-[6px] px-2 border font-mono text-[11.5px] outline-none"
                        style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5 Soft Rounded Spring-Sliding Segmented Analysis Tabs */}
        <div className="px-3.5 py-2 border-b flex-none" style={{ borderColor: 'var(--border)' }}>
          <div className="recessed-well grid grid-cols-5 gap-0.5 p-[2px] rounded-full">
            {([
              ['probs', 'Probs', BarChart3],
              ['state', 'Bloch', Orbit],
              ['density', 'Rho', Grid3X3],
              ['equations', 'Math', Sigma],
              ['code', 'QASM', Code2],
            ] as Array<[CircuitTab, string, React.FC<{ size?: number; style?: React.CSSProperties }>]>).map(([id, label, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className="relative isolate flex items-center justify-center gap-1 h-[28px] rounded-full text-[11px] cursor-pointer transition-colors"
                  style={{ color: active ? 'var(--ink)' : 'var(--ink2)', fontWeight: active ? 600 : 500 }}
                >
                  {active && (
                    <motion.span
                      layoutId="circuits-insp-tab-pill"
                      aria-hidden="true"
                      className="seg-active absolute inset-0 -z-10 rounded-full"
                      transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    />
                  )}
                  <Icon size={12.5} style={{ color: active ? 'var(--accent)' : 'currentColor' }} /> {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Analysis Content Area */}
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3.5">
          {activeCol !== null && activeSnap && (
            <div className="recessed-well rounded-[8px] px-3 py-2 text-[11.5px] flex items-center justify-between">
              <span>State after <strong>{activeCol < 0 ? '|0…0⟩ Init' : `Layer L${activeCol + 1}`}</strong></span>
              <button onClick={() => setActiveCol(null)} className="text-[11px] font-medium underline cursor-pointer" style={{ color: 'var(--accent)' }}>Reset</button>
            </div>
          )}

          {error && (
            <div className="rounded-[8px] p-2.5 border text-[11.5px] flex items-center gap-2" style={{ borderColor: 'var(--danger)', background: 'rgba(255,69,58,0.10)', color: 'var(--danger)' }}>
              <AlertTriangle size={14} className="flex-none" /> <span>{error}</span>
            </div>
          )}

          {/* TAB 1: CLEAN SCIENTIFIC PROBABILITY HISTOGRAM LEDGER (No Nested Cards!) */}
          {tab === 'probs' && result && (() => {
            const maxP = Math.max(
              ...shownDist.map((d) => d.p ?? 0),
              ...(idealDist && activeCol === null ? idealDist.map((d) => d.p ?? 0) : []),
              1e-12,
            );
            const sorted = [...shownDist].sort((a, b) => (b.p ?? 0) - (a.p ?? 0));
            const topState = sorted[0];
            const entropy = -shownDist.reduce((acc, d) => {
              const p = d.p ?? 0;
              return p > 1e-12 ? acc + p * Math.log2(p) : acc;
            }, 0);
            return (
              <>
                {/* Compact 3-Metric Distribution Summary Strip */}
                <div className="recessed-well rounded-lg grid grid-cols-3 divide-x" style={{ borderColor: 'var(--border)' }}>
                  <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>Peak State</div>
                    <div className="text-[13px] font-mono font-semibold mt-0.5 tabular-nums">
                      {topState ? `|${topState.bits}⟩` : '–'}
                    </div>
                  </div>
                  <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>Entropy</div>
                    <div className="text-[13px] font-mono font-semibold mt-0.5 tabular-nums">
                      {entropy.toFixed(2)} <span className="text-[10px] font-normal" style={{ color: 'var(--ink2)' }}>bits</span>
                    </div>
                  </div>
                  <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>Outcomes</div>
                    <div className="text-[13px] font-mono font-semibold mt-0.5 tabular-nums">
                      {shownDist.length} <span className="text-[10px] font-normal" style={{ color: 'var(--ink2)' }}>states</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--ink2)' }}>
                  <span>{result.bits_are === 'classical' ? 'Classical bits (c0 left)' : 'Qubits (q0 left)'}</span>
                  {idealDist && activeCol === null && (
                    <span className="text-[11px] font-mono" style={{ color: 'var(--ink2)' }}>
                      │ tick = ideal baseline
                    </span>
                  )}
                </div>

                {result.warning && (
                  <div className="rounded-lg p-2.5 border text-[11.5px]" style={{ borderColor: 'var(--orange)', color: 'var(--ink)' }}>
                    {result.warning}
                  </div>
                )}

                {result.verify && (
                  <div
                    className="rounded-lg px-3 py-2 border text-[11.5px] flex items-center gap-2"
                    style={{
                      borderColor: result.verify.error ? 'var(--orange)' : 'var(--ok)',
                      background: 'var(--surface-recessed)',
                    }}
                  >
                    {result.verify.error ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} style={{ color: 'var(--ok)' }} />}
                    <span>
                      {result.verify.error
                        ? `Not verified: ${result.verify.engine} (${result.verify.error})`
                        : `Verified with ${result.verify.engine}: max diff ${result.verify.max_difference.toExponential(1)}`}
                    </span>
                  </div>
                )}

                {/* Single Unified Aligned Histogram Ledger */}
                <div className="rounded-lg border overflow-hidden divide-y" style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}>
                  <div
                    className="grid grid-cols-[76px_1fr_76px] items-center gap-2 px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-wider"
                    style={{ background: 'var(--surface)', color: 'var(--ink2)' }}
                  >
                    <span>Basis</span>
                    <span>Probability &amp; Phase</span>
                    <span className="text-right">Prob{activeCol === null && result.shots ? ' / n' : ''}</span>
                  </div>
                  {shownDist.map((d) => {
                    const ph = phaseByBasis[d.bits] ?? null;
                    const barColor = ph !== null ? phaseColor(ph) : '#6ea8dc';
                    const idealP = activeCol === null ? idealByBasis[d.bits] : undefined;
                    const pctW = d.p !== null ? Math.max(1.5, (d.p / maxP) * 100) : 0;
                    return (
                      <div
                        key={d.bits}
                        className="grid grid-cols-[76px_1fr_76px] items-center gap-2 px-3 py-2 hover:bg-white/[0.03] transition-colors font-mono tabular-nums"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-2 h-2 rounded-full flex-none" style={{ background: barColor }} />
                          <strong className="text-[12px] font-semibold truncate" style={{ color: 'var(--ink)' }}>|{d.bits}⟩</strong>
                        </div>

                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="h-[6px] rounded-full overflow-hidden relative" style={{ background: 'rgba(155,147,157,0.16)' }}>
                            <motion.div
                              className="h-full rounded-full"
                              initial={false}
                              animate={{ width: `${pctW}%` }}
                              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                              style={{ background: barColor }}
                            />
                            {idealP !== undefined && (
                              <div
                                className="absolute inset-y-0 w-[2px] pointer-events-none"
                                style={{ left: `${Math.min(99, (idealP / maxP) * 100)}%`, background: 'var(--ink)' }}
                                title={`Ideal probability: ${(idealP * 100).toFixed(2)}%`}
                              />
                            )}
                          </div>
                          {(ph !== null || d.exact) && (
                            <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--ink2)' }}>
                              <span>{ph !== null ? `φ = ${((ph * 180) / Math.PI).toFixed(0)}°` : ''}</span>
                              {d.exact && <span style={{ color: 'var(--orange)' }}>{d.exact}</span>}
                            </div>
                          )}
                        </div>

                        <div className="text-right leading-tight">
                          {d.p !== null && (
                            <div className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                              {(d.p * 100).toFixed(1)}%
                            </div>
                          )}
                          {activeCol === null && result.shots && (
                            <div className="text-[10px]" style={{ color: 'var(--ink2)' }}>
                              {result.shots[d.bits] ?? 0}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {result.expectations && result.expectations.length > 0 && (
                  <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}>
                    <div className="px-3 py-1.5 border-b text-[10.5px] font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--ink2)' }}>
                      Pauli Expectations
                    </div>
                    <div className="divide-y font-mono text-[12px] tabular-nums" style={{ borderColor: 'var(--border)' }}>
                      {result.expectations.map((v, i) => (
                        <div key={i} className="flex justify-between px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                          <span style={{ color: 'var(--ink2)' }}>⟨{prefs.observables.toUpperCase().split(/[\s,]+/).filter(Boolean)[i]}⟩</span>
                          <strong style={{ color: 'var(--ink)' }}>{result.expectations_exact?.[i] ?? fmtNum(v)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {/* TAB 2: EXPANDABLE BLOCH SPHERES + STATEVECTOR LEDGER */}
          {tab === 'state' && result && (
            <>
              {shownBloch && shownBloch.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>
                        Bloch Spheres
                      </span>
                      <span className="text-[10px] font-mono" style={{ color: 'var(--ink3)' }}>
                        Drag to orbit · click expand on any qubit
                      </span>
                    </div>
                    <div className="recessed-well inline-flex rounded-full p-[2px] gap-0.5 flex-none">
                      {(['compact', 'large'] as const).map((sz) => {
                        const active = sz === 'large' ? blochLarge : !blochLarge;
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => { setBlochLarge(sz === 'large'); setExpandedBlochQ(null); }}
                            className={`h-[24px] px-2.5 rounded-full text-[10.5px] cursor-pointer transition ${active ? 'seg-active font-semibold' : 'font-medium'}`}
                            style={{ color: active ? 'var(--ink)' : 'var(--ink2)' }}
                          >
                            {sz === 'compact' ? 'Grid' : 'Large'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {shownBloch.slice(0, 8).map((b, q) => {
                      const isBig = blochLarge || expandedBlochQ === q;
                      return (
                        <AnatomyBlochSphere
                          key={q}
                          qubit={q}
                          vec={b}
                          prevVec={prevSnap?.bloch?.[q]}
                          exact={activeCol === null ? result.bloch_exact?.[q] : undefined}
                          theme={theme}
                          large={isBig}
                          onToggleExpand={() => {
                            if (blochLarge) {
                              setBlochLarge(false);
                              setExpandedBlochQ(null);
                            } else {
                              setExpandedBlochQ((prev) => (prev === q ? null : q));
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <AnatomyQubitNoisePlate noise={prefs.noise} mode={prefs.mode} qubits={doc.qubits} theme={theme} />

              {shownSv ? (
                <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}>
                  <table className="w-full text-[11.5px] font-mono tabular-nums border-collapse">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--ink2)' }}>
                        <th className="text-left px-3 py-2 font-medium">Basis</th>
                        <th className="text-left px-2 py-2 font-medium">Amplitude</th>
                        <th className="text-right px-2 py-2 font-medium">|α|²</th>
                        <th className="text-right px-3 py-2 font-medium">Phase</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {shownSv.map((a) => {
                        const ph = a.re !== null && a.im !== null ? Math.atan2(a.im, a.re) : null;
                        const prob = a.re === null || a.im === null ? null : a.re ** 2 + a.im ** 2;
                        return (
                          <tr key={a.basis} className="hover:bg-white/[0.03] transition-colors" style={{ borderColor: 'var(--border)' }}>
                            <td className="px-3 py-2 font-semibold">|{a.basis}⟩</td>
                            <td className="px-2 py-2" style={{ color: 'var(--ink2)' }}>{a.exact ?? fmtComplex(a.re, a.im)}</td>
                            <td className="px-2 py-2 text-right font-semibold">{prob === null ? '–' : fmtNum(prob)}</td>
                            <td className="px-3 py-2 text-right">
                              {ph === null ? (
                                '–'
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: phaseColor(ph) }} />
                                  <span>{((ph * 180) / Math.PI).toFixed(0)}°</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-[12px] p-3 rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--ink2)' }}>
                  {result.sampled
                    ? 'Large-circuit Clifford/MPS engine outputs samples instead of a dense statevector.'
                    : 'Mixed state (noise or mid-circuit measurement present) — see the Rho tab.'}
                </div>
              )}
            </>
          )}

          {/* TAB 3: SCIENTIFIC HINTON + COMPLEX-PHASE DENSITY MATRIX VISUALIZER (RHO) */}
          {tab === 'density' && result && (
            result.density_matrix ? (() => {
              const m = result.density_matrix!;
              const dim = (m.exact || m.re).length;
              const label = (i: number) => i.toString(2).padStart(result.qubits, '0');
              // Compute Trace and Purity Tr(rho^2) = sum |rho_ij|^2
              let trace = 0;
              let purity = 0;
              let peakIdx: [number, number] = [0, 0];
              let peakMag = -1;
              if (!m.exact) {
                for (let i = 0; i < dim; i++) {
                  trace += m.re[i][i];
                  for (let j = 0; j < dim; j++) {
                    const m2 = m.re[i][j] ** 2 + m.im[i][j] ** 2;
                    purity += m2;
                    if (m2 > peakMag) { peakMag = m2; peakIdx = [i, j]; }
                  }
                }
              }
              const [hi, hj] = hoveredRho && hoveredRho[0] < dim && hoveredRho[1] < dim ? hoveredRho : peakIdx;
              const hRe = m.exact ? null : m.re[hi][hj];
              const hIm = m.exact ? null : m.im[hi][hj];
              const hMag = hRe !== null && hIm !== null ? Math.hypot(hRe, hIm) : null;
              const hPh = hRe !== null && hIm !== null && hMag! > 1e-6 ? (Math.atan2(hIm, hRe) * 180) / Math.PI : null;

              return (
                <div className="flex flex-col gap-3">
                  {/* Purity & Trace Readout Strip */}
                  <div className="recessed-well rounded-lg grid grid-cols-3 divide-x" style={{ borderColor: 'var(--border)' }}>
                    <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                      <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>Purity Tr(ρ²)</div>
                      <div className="text-[13px] font-mono font-semibold mt-0.5 tabular-nums">
                        {m.exact ? 'Exact' : purity.toFixed(3)}
                      </div>
                    </div>
                    <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                      <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>State</div>
                      <div className="text-[13px] font-semibold mt-0.5" style={{ color: !m.exact && purity > 0.99 ? 'var(--ok)' : 'var(--orange)' }}>
                        {m.exact ? 'Symbolic' : purity > 0.99 ? 'Pure' : 'Mixed'}
                      </div>
                    </div>
                    <div className="px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                      <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink2)' }}>Matrix</div>
                      <div className="text-[13px] font-mono font-semibold mt-0.5 tabular-nums">
                        {dim}×{dim} <span className="text-[10px] font-normal" style={{ color: 'var(--ink2)' }}>Tr {m.exact ? '1' : trace.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Live Hovered Cell Inspector Bar + Area/Numbers Toggle */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="recessed-well flex-1 min-w-0 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                      <span className="flex-none" style={{ color: 'var(--ink2)' }}>
                        ρ[|{label(hi)}⟩,|{label(hj)}⟩]
                      </span>
                      <span className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                        {m.exact
                          ? m.exact[hi][hj]
                          : `${fmtComplex(Number(hRe!.toFixed(3)), Number(hIm!.toFixed(3)))}`}
                        {hMag !== null && (
                          <span className="ml-1.5 font-normal" style={{ color: 'var(--ink2)' }}>
                            |{hMag.toFixed(2)}|{hPh !== null ? ` · ${hPh.toFixed(0)}°` : ''}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="recessed-well inline-flex rounded-full p-[2px] gap-0.5 flex-none">
                      {(['area', 'numbers'] as const).map((modeOpt) => {
                        const active = rhoView === modeOpt;
                        return (
                          <button
                            key={modeOpt}
                            type="button"
                            onClick={() => setRhoView(modeOpt)}
                            className={`h-[26px] px-2.5 rounded-full text-[10.5px] cursor-pointer transition ${active ? 'seg-active font-semibold' : 'font-medium'}`}
                            style={{ color: active ? 'var(--ink)' : 'var(--ink2)' }}
                          >
                            {modeOpt === 'area' ? 'Area' : 'Numbers'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Density Matrix Grid (Area Hinton Squares OR Tabular Complex Numbers) */}
                  <div
                    className="rounded-xl border p-2.5 overflow-auto"
                    style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}
                    onMouseLeave={() => setHoveredRho(null)}
                  >
                    <div
                      className="grid gap-1 items-center"
                      style={{
                        gridTemplateColumns:
                          rhoView === 'numbers'
                            ? `42px repeat(${dim}, minmax(${dim <= 4 ? '64px' : '48px'}, 1fr))`
                            : `40px repeat(${dim}, minmax(${dim <= 4 ? '44px' : '24px'}, 1fr))`,
                      }}
                    >
                      <div />
                      {Array.from({ length: dim }, (_, j) => (
                        <div key={`ch-${j}`} className="text-center font-mono text-[10px] pb-1 truncate" style={{ color: hj === j ? 'var(--ink)' : 'var(--ink2)' }}>
                          |{label(j)}⟩
                        </div>
                      ))}

                      {Array.from({ length: dim }, (_, i) => (
                        <React.Fragment key={`row-${i}`}>
                          <div className="font-mono text-[10px] pr-1.5 text-right truncate" style={{ color: hi === i ? 'var(--ink)' : 'var(--ink2)' }}>
                            |{label(i)}⟩
                          </div>
                          {Array.from({ length: dim }, (_, j) => {
                            const mag = m.exact ? (m.exact[i][j] === '0' ? 0 : 0.45) : Math.min(1, Math.hypot(m.re[i][j], m.im[i][j]));
                            const isDiag = i === j;
                            const ph = !m.exact && mag > 1e-4 ? Math.atan2(m.im[i][j], m.re[i][j]) : null;
                            const fill = isDiag ? (isLight ? '#1C1C28' : '#EDEDF3') : phaseColor(ph);
                            const sizePct = mag < 1e-4 ? 0 : Math.max(16, Math.sqrt(mag) * 88);
                            const activeCell = hi === i && hj === j;
                            const reVal = !m.exact ? (Math.abs(m.re[i][j]) < 5e-3 ? 0 : m.re[i][j]) : 0;
                            const imVal = !m.exact ? (Math.abs(m.im[i][j]) < 5e-3 ? 0 : m.im[i][j]) : 0;
                            const hasIm = !m.exact && imVal !== 0;
                            const reStr = m.exact
                              ? m.exact[i][j]
                              : reVal === 0 && !hasIm
                                ? '0'
                                : reVal === 0
                                  ? ''
                                  : reVal.toFixed(2);
                            const imStr = hasIm ? `${imVal > 0 ? '+' : ''}${imVal.toFixed(2)}i` : '';
                            return (
                              <button
                                key={`${i}-${j}`}
                                onMouseEnter={() => setHoveredRho([i, j])}
                                className={`${rhoView === 'numbers' ? 'h-[36px] px-0.5' : 'aspect-square'} rounded-[6px] relative grid place-items-center cursor-crosshair transition-colors`}
                                style={{
                                  background:
                                    rhoView === 'numbers'
                                      ? mag > 1e-3
                                        ? isDiag
                                          ? 'var(--accent-soft)'
                                          : 'color-mix(in oklab, var(--surface-2) 80%, transparent)'
                                        : 'transparent'
                                      : activeCell
                                        ? 'var(--surface-2)'
                                        : 'rgba(156,156,167,0.06)',
                                  boxShadow: activeCell ? 'inset 0 0 0 1.5px var(--accent)' : 'inset 0 0 0 1px var(--border)',
                                }}
                                title={`ρ[|${label(i)}⟩, |${label(j)}⟩]`}
                              >
                                {rhoView === 'area' ? (
                                  sizePct > 0 && (
                                    <span
                                      className="rounded-[3px] block transition-all duration-150"
                                      style={{
                                        width: `${sizePct.toFixed(0)}%`,
                                        height: `${sizePct.toFixed(0)}%`,
                                        background: fill,
                                        opacity: isDiag ? 0.88 : 0.78,
                                      }}
                                    />
                                  )
                                ) : (
                                  <span
                                    className="font-mono text-[10px] tabular-nums leading-[1.15] flex flex-col items-center justify-center max-w-full"
                                    style={{
                                      color: mag < 5e-3 ? 'var(--ink3)' : isDiag ? 'var(--accent)' : 'var(--ink)',
                                      fontWeight: mag >= 0.05 ? 600 : 400,
                                    }}
                                  >
                                    {reStr && <span>{reStr}</span>}
                                    {imStr && (
                                      <span className="text-[9px] font-normal" style={{ color: isDiag ? 'var(--accent-hi)' : 'var(--ink2)' }}>
                                        {imStr}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--ink2)' }}>
                    <span>Diagonal = populations · Off-diagonal = coherences</span>
                    <span>{rhoView === 'area' ? 'Square area ∝ |ρᵢⱼ|' : 'Showing Re + i·Im entries'}</span>
                  </div>
                </div>
              );
            })() : (
              <div className="text-[12px] p-3 rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--ink2)' }}>
                Full density matrix is displayed for up to {result.engine === 'sympy' ? 4 : 5} qubits.
              </div>
            )
          )}

          {/* TAB 4: EXACT SYMPY DERIVATION */}
          {tab === 'equations' && (
            <div className="flex flex-col gap-3">
              <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--ink2)' }}>
                <Sparkles size={12} style={{ color: 'var(--accent)' }} /> Exact SymPy gate matrices &amp; step-by-step states (q₀ on left)
              </div>
              {eqError && (
                <div className="rounded-[8px] p-2.5 border text-[11.5px]" style={{ borderColor: 'var(--danger)', background: 'rgba(255,69,58,0.1)' }}>
                  {eqError}
                </div>
              )}
              {equations?.initial && equations.initial.length > 0 && (
                <div className="recessed-well rounded-[8px] p-2.5">
                  <div className="text-[10.5px] font-semibold mb-1" style={{ color: 'var(--accent)' }}>Initial State</div>
                  {equations.initial.map((tex, i) => <MathTex key={i} tex={tex} />)}
                </div>
              )}
              {equations?.steps?.map((st, i) => (
                <div
                  key={i}
                  className="rounded-[8px] p-2.5 border flex flex-col gap-1.5"
                  style={{
                    borderColor: selectedIdx === i ? 'var(--accent)' : 'var(--border)',
                    background: selectedIdx === i ? 'var(--accent-soft)' : 'var(--surface-recessed)',
                  }}
                >
                  <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink2)' }}>
                    Step {i + 1}{st.part ? ` · ${st.part}` : ''}
                  </div>
                  {st.rules?.map((r, ri) => <MathTex key={`r-${ri}`} tex={r} />)}
                  {Array.isArray(st.state)
                    ? st.state.map((sTex, si) => <MathTex key={`s-${si}`} tex={sTex} />)
                    : st.state && <MathTex tex={st.state} />}
                </div>
              ))}
              {equations?.results && equations.results.length > 0 && (
                <div className="rounded-[8px] p-2.5 border" style={{ borderColor: 'var(--ok)', background: 'rgba(48,209,88,0.08)' }}>
                  <div className="text-[10.5px] font-semibold mb-1" style={{ color: 'var(--ok)' }}>Outcome Probabilities</div>
                  {equations.results.map((r, i) => (
                    <div key={i} className="mb-1">
                      <div className="text-[10.5px]" style={{ color: 'var(--ink2)' }}>{r.label}</div>
                      {(r.latex || r.tex) && <MathTex tex={r.latex || r.tex || ''} />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: TWO-WAY JSON & OPENQASM 2 EDITOR */}
          {tab === 'code' && (
            <div className="flex flex-col gap-2.5 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button onClick={applyCode} className="pro-primary h-[28px] px-3 rounded-[6px] text-[11.5px] font-semibold cursor-pointer">Apply to Circuit</button>
                <button onClick={showAsQasm} className="pro-key h-[28px] px-2.5 rounded-[6px] text-[11.5px] font-medium cursor-pointer">OpenQASM 2</button>
                <button onClick={() => { setCodeText(asJson); setCodeErr(''); }} className="pro-key h-[28px] px-2.5 rounded-[6px] text-[11.5px] font-medium cursor-pointer">JSON</button>
              </div>
              {codeErr && <div className="text-[11px]" style={{ color: 'var(--danger)' }}>{codeErr}</div>}
              <textarea
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                spellCheck={false}
                className="flex-1 min-h-[260px] w-full rounded-[8px] p-3 border font-mono text-[11.5px] leading-relaxed outline-none resize-none"
                style={{ background: 'var(--surface-recessed)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              />
            </div>
          )}
        </div>
      </aside>

      {/* ALGORITHM & TEMPLATE GALLERY MODAL (Animated Spring Dialog) */}
      <AnimatePresence>
        {galleryOpen && (
          <motion.div
            key="circuits-gallery-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-6"
            onClick={() => setGalleryOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 440, damping: 34 }}
              className="pro-popover w-[780px] max-w-[95vw] max-h-[82vh] rounded-[14px] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <div className="text-[14px] font-semibold tracking-tight">Quantum Algorithms &amp; Templates</div>
                  <div className="text-[11.5px]" style={{ color: 'var(--ink2)' }}>10 ready-to-run circuits — click any card to load and scrub live</div>
                </div>
                <button onClick={() => setGalleryOpen(false)} className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer" style={{ color: 'var(--ink2)' }}><X size={16} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CIRCUIT_EXAMPLES.map((ex) => {
                  const active = ex.id === activeExampleId;
                  return (
                    <motion.button
                      key={ex.id}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => loadExample(ex.id)}
                      className="text-left rounded-[10px] p-3 border flex flex-col gap-1 cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--cobalt-hi)' : 'var(--border)',
                        background: active ? 'var(--accent-soft)' : 'var(--surface-2)',
                      }}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-semibold text-[12.5px]" style={{ color: 'var(--ink)' }}>{ex.title}</span>
                        <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-[5px]" style={{ background: 'var(--surface-recessed)', color: 'var(--ink2)' }}>
                          {ex.doc.qubits}Q · {ex.doc.ops.length} ops
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-relaxed m-0" style={{ color: 'var(--ink2)' }}>{ex.about}</p>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export { CIRCUIT_EXAMPLES };
