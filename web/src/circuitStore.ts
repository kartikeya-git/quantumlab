import { create } from 'zustand';
import { labAudio } from './audio';
import { ensureWs, nextWsId, onWsMessage, sendWs } from './ws';
import type { BundleInfo, EquationsResult } from './types';

export interface CircuitOp {
  gate: string;
  qubits: number[];
  controls?: number[];
  params?: string[];
  bit?: number;
  if?: { bit?: number; bits?: number[]; value: number };
  matrix?: unknown;
}

export interface CircuitDoc {
  qubits: number;
  ops: CircuitOp[];
  values?: Record<string, string>;
}

export interface CircuitNoise {
  p1?: number;
  p2?: number;
  readout?: number;
  t1_us?: number;
  t2_us?: number;
  gate1_ns?: number;
  gate2_ns?: number;
}

export interface CircuitPrefs {
  bundle: string;
  mode: 'real' | 'ideal';
  verify: boolean;
  shots: number;
  seed: number;
  noise: CircuitNoise;
  observables: string;
}

export interface CircuitInfo {
  bundles: Record<string, BundleInfo>;
  jobs: Record<string, string>;
  installed: string[];
  gates: Record<string, [number, number, number]>;
  noise: string[];
}

export interface CircuitLayerSnap {
  col: number; // -1 = initial |0...0>, 0..maxCol = state after column col
  bloch: Array<[number | null, number | null, number | null]>;
  distribution: Array<{ bits: string; p: number | null; exact?: string }>;
  statevector: Array<{ basis: string; re: number | null; im: number | null; exact?: string }>;
}

export interface CircuitResult {
  engine: string;
  seconds: number;
  qubits: number;
  bits_are?: 'classical' | 'qubits';
  outcomes: number;
  sampled?: boolean;
  warning?: string;
  verify?: { engine: string; max_difference: number; sampled?: boolean; expected_noise: number; error?: string };
  distribution: Array<{ bits: string; p: number | null; exact?: string }>;
  shots?: Record<string, number>;
  amplitudes?: number;
  statevector?: Array<{ basis: string; re: number | null; im: number | null; exact?: string }>;
  bloch?: Array<[number | null, number | null, number | null]>;
  bloch_exact?: Array<[string, string, string]>;
  density_matrix?: { re: number[][]; im: number[][]; exact?: string[][] };
  expectations?: number[];
  expectations_exact?: string[];
}

export type CircuitTab = 'probs' | 'state' | 'density' | 'equations' | 'code';

export const GATE_GROUPS: Record<string, string[]> = {
  'One qubit': ['h', 'x', 'y', 'z', 's', 'sdg', 't', 'tdg', 'sx', 'sxdg', 'id'],
  'Rotations': ['rx', 'ry', 'rz', 'p', 'u'],
  'Two qubits': ['cx', 'cy', 'cz', 'ch', 'cp', 'crx', 'cry', 'crz', 'swap', 'iswap', 'rzz'],
  'Three qubits': ['ccx', 'ccz', 'cswap'],
  'Measure': ['measure', 'reset'],
  'Noise': ['bit_flip', 'phase_flip', 'depolarize', 'amplitude_damp', 'phase_damp'],
};

export const GATE_NAMES: Record<string, string> = {
  id: 'I', x: 'X', y: 'Y', z: 'Z', h: 'H', s: 'S', sdg: 'S†', t: 'T', tdg: 'T†', sx: '√X', sxdg: '√X†',
  rx: 'Rx', ry: 'Ry', rz: 'Rz', p: 'P', u: 'U', u1: 'P', u2: 'U2', u3: 'U',
  swap: 'SWAP', iswap: 'iSWAP', rzz: 'ZZ',
  cx: 'CX', cy: 'CY', cz: 'CZ', ch: 'CH', cp: 'CP', cu1: 'CP', crx: 'CRx', cry: 'CRy', crz: 'CRz', cu3: 'CU',
  ccx: 'CCX', ccz: 'CCZ', cswap: 'CSWAP',
  measure: 'Measure', reset: 'Reset',
  bit_flip: 'Bit flip', phase_flip: 'Phase flip', depolarize: 'Depolarise', amplitude_damp: 'Decay', phase_damp: 'Dephase',
  unitary: 'Custom',
};

export const ON_TARGET: Record<string, string> = {
  cz: 'Z', cy: 'Y', ch: 'H', cp: 'P', cu1: 'P', crx: 'Rx', cry: 'Ry', crz: 'Rz', cu3: 'U', ccz: 'Z',
  measure: 'M', reset: '|0⟩', bit_flip: 'BF', phase_flip: 'PF', depolarize: 'DP', amplitude_damp: 'AD', phase_damp: 'PD', unitary: 'U',
};

export const GATE_DEFAULTS: Record<string, string[]> = {
  rx: ['pi/2'], ry: ['pi/2'], rz: ['pi/2'], p: ['pi/4'], u: ['pi/2', '0', 'pi'],
  cp: ['pi/2'], crx: ['pi/2'], cry: ['pi/2'], crz: ['pi/2'], rzz: ['pi/2'],
  bit_flip: ['0.1'], phase_flip: ['0.1'], depolarize: ['0.1'], amplitude_damp: ['0.1'], phase_damp: ['0.1'],
};

export const GATE_PARAMS: Record<string, string[]> = {
  u: ['θ', 'φ', 'λ'], u3: ['θ', 'φ', 'λ'], cu3: ['θ', 'φ', 'λ'], u2: ['φ', 'λ'],
  bit_flip: ['Probability'], phase_flip: ['Probability'], depolarize: ['Probability'],
  amplitude_damp: ['Strength'], phase_damp: ['Strength'],
};

export const NOISE_FIELDS: Array<[keyof CircuitNoise, string, string]> = [
  ['p1', '1Q gate error', '0'],
  ['p2', '2Q gate error', '0'],
  ['readout', 'Readout error', '0'],
  ['t1_us', 'T₁ (µs)', '0'],
  ['t2_us', 'T₂ (µs)', '0'],
  ['gate1_ns', '1Q duration (ns)', '35'],
  ['gate2_ns', '2Q duration (ns)', '300'],
];

const gate = (name: string, ...qubits: number[]): CircuitOp => ({ gate: name, qubits });
const turn = (name: string, angle: string, q: number): CircuitOp => ({ gate: name, qubits: [q], params: [angle] });
const cturn = (name: string, angle: string, ...qubits: number[]): CircuitOp => ({ gate: name, qubits, params: [angle] });
const meter = (q: number, bit = q): CircuitOp => ({ gate: 'measure', qubits: [q], bit });
const when = (op: CircuitOp, bit: number): CircuitOp => ({ ...op, if: { bit, value: 1 } });
const diffuse: CircuitOp[] = [
  ...[0, 1, 2].map((q) => gate('h', q)),
  ...[0, 1, 2].map((q) => gate('x', q)),
  gate('ccz', 0, 1, 2),
  ...[0, 1, 2].map((q) => gate('x', q)),
  ...[0, 1, 2].map((q) => gate('h', q)),
];

export const CIRCUIT_EXAMPLES: Array<{ id: string; title: string; about: string; doc: CircuitDoc; prefs?: Partial<CircuitPrefs> }> = [
  { id: 'bell', title: 'Bell pair', about: 'Maximally entangled Φ⁺ state (|00⟩ + |11⟩)/√2.', doc: { qubits: 2, ops: [gate('h', 0), gate('cx', 0, 1)] } },
  { id: 'ghz', title: 'GHZ state', about: '3-qubit Greenberger–Horne–Zeilinger entanglement.', doc: { qubits: 3, ops: [gate('h', 0), gate('cx', 0, 1), gate('cx', 1, 2)] } },
  {
    id: 'teleport',
    title: 'Teleportation',
    about: 'Quantum state teleportation with classical feed-forward.',
    doc: {
      qubits: 3,
      ops: [
        turn('ry', '1.1', 0), turn('rz', '0.7', 0),
        gate('h', 1), gate('cx', 1, 2), gate('cx', 0, 1), gate('h', 0),
        meter(0), meter(1), when(gate('x', 2), 1), when(gate('z', 2), 0),
      ],
    },
  },
  {
    id: 'grover',
    title: 'Grover search for 111',
    about: '2-iteration amplitude amplification peaking at |111⟩ (94.5%).',
    doc: { qubits: 3, ops: [...[0, 1, 2].map((q) => gate('h', q)), gate('ccz', 0, 1, 2), ...diffuse, gate('ccz', 0, 1, 2), ...diffuse] },
  },
  {
    id: 'qft',
    title: '3-qubit QFT',
    about: 'Quantum Fourier Transform on |101⟩ showing exact phase interference.',
    doc: {
      qubits: 3,
      ops: [
        gate('x', 0), gate('x', 2),
        gate('h', 0), cturn('cp', 'pi/2', 1, 0), cturn('cp', 'pi/4', 2, 0),
        gate('h', 1), cturn('cp', 'pi/2', 2, 1),
        gate('h', 2), gate('swap', 0, 2),
      ],
    },
  },
  {
    id: 'dj',
    title: 'Deutsch–Jozsa (Balanced)',
    about: 'Single-query balanced oracle using phase kickback.',
    doc: {
      qubits: 3,
      ops: [
        gate('x', 2), gate('h', 0), gate('h', 1), gate('h', 2),
        gate('cx', 0, 2), gate('cx', 1, 2),
        gate('h', 0), gate('h', 1),
      ],
    },
  },
  {
    id: 'vqe',
    title: 'Variational Ry-CZ Ansatz',
    about: 'Parameterized 3-qubit entangling ansatz — drag rotary angle dials live!',
    doc: {
      qubits: 3,
      ops: [
        turn('ry', '0.9', 0), turn('ry', '1.4', 1), turn('ry', '0.5', 2),
        gate('cz', 0, 1), gate('cz', 1, 2),
        turn('rz', '1.1', 0), turn('ry', '0.7', 1), turn('rz', '0.4', 2),
      ],
    },
  },
  {
    id: 'symbolic',
    title: 'Formulas with named angles',
    about: 'Exact SymPy symbolic evaluation with free parameters θ and φ.',
    doc: { qubits: 2, ops: [turn('ry', 'theta', 0), gate('cx', 0, 1), turn('ry', 'phi', 1)] },
    prefs: { bundle: 'exact' },
  },
  {
    id: 'noisy-bell',
    title: 'Bell pair on noisy hardware',
    about: 'Depolarising + readout noise with Real-vs-Ideal ghost comparison.',
    doc: { qubits: 2, ops: [gate('h', 0), gate('cx', 0, 1), meter(0), meter(1)] },
    prefs: { mode: 'real', noise: { p1: 0.004, p2: 0.025, readout: 0.03 } },
  },
  {
    id: 'ghz100',
    title: 'GHZ on 100 qubits',
    about: '100-qubit Clifford entanglement routed to Stim automatically.',
    doc: { qubits: 100, ops: [gate('h', 0), ...Array.from({ length: 99 }, (_, q) => gate('cx', q, q + 1))] },
    prefs: { bundle: 'fast' },
  },
];

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function opShape(op: { gate: string; qubits: number[] }, info: CircuitInfo | null): [number, number, number] {
  if (op.gate === 'measure' || op.gate === 'reset') return [0, 1, 0];
  if (info?.noise.includes(op.gate)) return [0, 1, 1];
  if (op.gate === 'unitary') return [0, op.qubits.length, 0];
  return info?.gates[op.gate] || [0, 1, 0];
}

export function opRoles(op: CircuitOp, info: CircuitInfo | null) {
  const nc = opShape(op, info)[0];
  return { controls: [...(op.controls || []), ...op.qubits.slice(0, nc)], targets: op.qubits.slice(nc) };
}

export function opSpan(op: CircuitOp): [number, number] {
  const q = [...(op.controls || []), ...op.qubits];
  return [Math.min(...q), Math.max(...q)];
}

export function opOverlaps(op: CircuitOp, lo: number, hi: number): boolean {
  if (op.gate === 'barrier') return false;
  const [a, b] = opSpan(op);
  return a <= hi && b >= lo;
}

export function bitsOf(c?: CircuitOp['if']): number[] {
  if (!c) return [];
  return c.bits ? c.bits : c.bit !== undefined ? [c.bit] : [];
}

export function computeLayout(doc: CircuitDoc): number[] {
  const level = Array(doc.qubits).fill(0);
  const written: Record<number, number> = {};
  return doc.ops.map((op) => {
    if (op.gate === 'barrier') return -1;
    const [lo, hi] = opSpan(op);
    let col = 0;
    for (let q = lo; q <= hi; q++) col = Math.max(col, level[q] || 0);
    for (const b of bitsOf(op.if)) col = Math.max(col, written[b] ?? 0);
    for (let q = lo; q <= hi; q++) level[q] = col + 1;
    if (op.gate === 'measure') written[op.bit ?? op.qubits[0]] = col + 1;
    return col;
  });
}

interface CircuitStoreState {
  info: CircuitInfo | null;
  activeExampleId: string;
  doc: CircuitDoc;
  prefs: CircuitPrefs;
  result: CircuitResult | null;
  layers: CircuitLayerSnap[];
  idealDist: Array<{ bits: string; p: number | null }> | null;
  equations: EquationsResult | null;
  eqError: string;
  error: string;
  solving: boolean;
  solveStatus: string;
  selectedIdx: number | null;
  tool: string | null;
  picks: number[];
  pickCol: number;
  activeCol: number | null; // null = final state, -1 = L0 initial, 0..maxCol = scrubbed layer
  tab: CircuitTab;
  galleryOpen: boolean;
  gatesOpen: boolean;
  inspectorOpen: boolean;
  undoStack: CircuitDoc[];
  redoStack: CircuitDoc[];

  init: () => Promise<void>;
  loadExample: (id: string) => void;
  loadDoc: (next: CircuitDoc, morePrefs?: Partial<CircuitPrefs>, exampleId?: string) => void;
  newCircuit: () => void;
  setTool: (gateName: string | null) => void;
  setGalleryOpen: (open: boolean) => void;
  setGatesOpen: (open: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  clickCell: (q: number, col: number) => void;
  dropGateAt: (gateName: string, q: number, col: number) => void;
  selectOp: (idx: number | null) => void;
  setActiveCol: (col: number | null) => void;
  setTab: (t: CircuitTab) => void;
  updateOp: (idx: number, patch: (op: CircuitOp) => void) => void;
  moveOp: (idx: number, earlier: boolean) => void;
  moveOpTo: (idx: number, targetCol: number, qDelta: number) => void;
  deleteSelected: () => void;
  setQubits: (n: number) => void;
  setValues: (vals: Record<string, string>) => void;
  setPref: <K extends keyof CircuitPrefs>(key: K, val: CircuitPrefs[K]) => void;
  setNoiseParam: (key: keyof CircuitNoise, val: number | undefined) => void;
  resample: () => void;
  undo: () => void;
  redo: () => void;
  run: () => Promise<void>;
  fetchLayers: () => Promise<void>;
  fetchEquations: () => Promise<void>;
}

let wsReady = false;
let latestCircuitId = 0;
let latestLayersId = 0;
let eqSeq = 0;

export const useCircuitStore = create<CircuitStoreState>((set, get) => {
  const persist = (doc: CircuitDoc, prefs: CircuitPrefs, activeExampleId?: string) => {
    try {
      localStorage.setItem(
        'quantumlab-circuit',
        JSON.stringify({ doc, prefs, activeExampleId: activeExampleId ?? get().activeExampleId }),
      );
    } catch { /* ignore */ }
  };

  function bindWs() {
    if (wsReady) return;
    wsReady = true;
    ensureWs();
    onWsMessage((msg) => {
      const type = String(msg.type || '');
      const id = Number(msg.id || 0);
      if (type === 'circuit_result' && id >= latestCircuitId) {
        const r = msg.data as CircuitResult;
        const ms = r.seconds < 1 ? `${Math.round(r.seconds * 1000)} ms` : `${r.seconds.toFixed(1)} s`;
        set({ result: r, error: '', solving: false, solveStatus: `${ms} · ${r.engine} · ws` });
      } else if (type === 'circuit_layers_result' && id >= latestLayersId) {
        const d = msg.data as { supported?: boolean; layers?: CircuitLayerSnap[]; ideal_distribution?: Array<{ bits: string; p: number | null }> | null };
        set({ layers: d.supported ? d.layers || [] : [], idealDist: d.ideal_distribution || null });
      } else if (type === 'error' && msg.kind === 'circuit' && id >= latestCircuitId) {
        set({ result: null, error: String(msg.error || 'Error'), solving: false, solveStatus: 'Error' });
      }
    });
  }

  const commitDoc = (fn: (draft: CircuitDoc) => void, nextSelected?: number | null) => {
    const s = get();
    const prev = clone(s.doc);
    const draft = clone(s.doc);
    fn(draft);
    const sel = nextSelected !== undefined ? nextSelected : s.selectedIdx;
    persist(draft, s.prefs);
    set({
      doc: draft,
      undoStack: [...s.undoStack.slice(-100), prev],
      redoStack: [],
      selectedIdx: sel,
    });
    void get().run();
    if (get().tab === 'equations') void get().fetchEquations();
  };

  return {
    info: null,
    activeExampleId: 'bell',
    doc: clone(CIRCUIT_EXAMPLES[0].doc),
    prefs: { bundle: 'standard', mode: 'real', verify: false, shots: 1000, seed: 1, noise: {}, observables: '' },
    result: null,
    layers: [],
    idealDist: null,
    equations: null,
    eqError: '',
    error: '',
    solving: false,
    solveStatus: 'Ready',
    selectedIdx: null,
    tool: null,
    picks: [],
    pickCol: 0,
    activeCol: null,
    tab: 'probs',
    galleryOpen: false,
    gatesOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    inspectorOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    undoStack: [],
    redoStack: [],

    init: async () => {
      bindWs();
      if (get().info) return;
      try {
        const info = (await (await fetch('/api/circuit')).json()) as CircuitInfo;
        let doc = clone(CIRCUIT_EXAMPLES[0].doc);
        let prefs = clone(get().prefs);
        let activeExampleId = 'bell';
        try {
          const saved = JSON.parse(localStorage.getItem('quantumlab-circuit') || 'null');
          if (saved?.doc?.ops) {
            doc = saved.doc;
            prefs = { ...prefs, ...saved.prefs, noise: saved.prefs?.noise || {} };
            activeExampleId = typeof saved.activeExampleId === 'string' ? saved.activeExampleId : '';
          }
        } catch { /* fallback to Bell pair */ }
        set({ info, doc, prefs, activeExampleId });
        await get().run();
      } catch (e) {
        set({ error: `Could not connect to circuit engine: ${(e as Error).message}`, solveStatus: 'Offline' });
      }
    },

    loadExample: (id) => {
      const ex = CIRCUIT_EXAMPLES.find((x) => x.id === id);
      if (!ex) return;
      get().loadDoc(ex.doc, { bundle: 'standard', mode: 'real', noise: {}, observables: '', ...ex.prefs }, ex.id);
      set({ galleryOpen: false });
      labAudio.detent(740);
    },

    loadDoc: (next, morePrefs, exampleId = '') => {
      const s = get();
      const prev = clone(s.doc);
      const doc: CircuitDoc = { values: {}, ...clone(next) };
      const prefs: CircuitPrefs = {
        ...s.prefs,
        ...(morePrefs ? clone(morePrefs) : {}),
        noise: morePrefs?.noise ? clone(morePrefs.noise) : morePrefs ? {} : s.prefs.noise,
        observables: String((morePrefs?.observables ?? s.prefs.observables) || ''),
      };
      persist(doc, prefs, exampleId);
      set({
        activeExampleId: exampleId,
        doc,
        prefs,
        undoStack: [...s.undoStack.slice(-100), prev],
        redoStack: [],
        selectedIdx: null,
        tool: null,
        picks: [],
        activeCol: null,
        equations: null,
      });
      void get().run();
      if (get().tab === 'equations') void get().fetchEquations();
    },

    newCircuit: () => {
      get().loadDoc({ qubits: 3, ops: [] }, { bundle: 'standard', noise: {}, observables: '' }, '');
      labAudio.detent(600);
    },

    setTool: (g) => {
      const s = get();
      if (!g || s.tool === g) { set({ tool: null, picks: [] }); return; }
      const need = opShape({ gate: g, qubits: [0] }, s.info);
      if (need[0] + need[1] > s.doc.qubits) {
        set({ error: `${GATE_NAMES[g] || g} needs at least ${need[0] + need[1]} qubits` });
        return;
      }
      set({ tool: g, picks: [], selectedIdx: null, error: '' });
      labAudio.detent(700);
    },

    setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
    setGatesOpen: (gatesOpen) => set({ gatesOpen }),
    setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),

    dropGateAt: (gateName, q, col) => {
      const s = get();
      const [nc, nt, np] = opShape({ gate: gateName, qubits: [q] }, s.info);
      const totalNeed = nc + nt;
      if (totalNeed > s.doc.qubits) {
        set({ error: `${GATE_NAMES[gateName] || gateName} needs at least ${totalNeed} qubits` });
        return;
      }
      // For multi-qubit / control gates, pin the dropped qubit as Control 1 (or Q1) so the user selects the remaining qubit(s)!
      if (totalNeed > 1) {
        set({ tool: gateName, picks: [q], pickCol: col, selectedIdx: null, error: '' });
        labAudio.detent(720);
        return;
      }
      const op: CircuitOp = { gate: gateName, qubits: [q] };
      if (np && GATE_DEFAULTS[gateName]) op.params = [...GATE_DEFAULTS[gateName]];
      if (gateName === 'measure') op.bit = q;
      let insertedAt = 0;
      commitDoc((draft) => {
        const cLayout = computeLayout(draft);
        const [lo, hi] = opSpan(op);
        let i = draft.ops.findIndex((o, k) => cLayout[k] >= col && opOverlaps(o, lo, hi));
        if (i < 0) i = draft.ops.length;
        draft.ops.splice(i, 0, op);
        insertedAt = i;
      }, insertedAt);
      set({ error: '', tool: null, picks: [] });
      labAudio.detent(860);
    },

    clickCell: (q, col) => {
      const s = get();
      if (s.tool) {
        const pickCol = s.picks.length ? s.pickCol : col;
        const picks = s.picks.includes(q) ? s.picks.filter((p) => p !== q) : [...s.picks, q];
        const [nc, nt, np] = opShape({ gate: s.tool, qubits: [q] }, s.info);
        if (picks.length === nc + nt) {
          const op: CircuitOp = { gate: s.tool, qubits: picks };
          if (np && GATE_DEFAULTS[s.tool]) op.params = [...GATE_DEFAULTS[s.tool]];
          if (s.tool === 'measure') op.bit = picks[0];
          let insertedAt = 0;
          commitDoc((draft) => {
            const cLayout = computeLayout(draft);
            const [lo, hi] = opSpan(op);
            let i = draft.ops.findIndex((o, k) => cLayout[k] >= pickCol && opOverlaps(o, lo, hi));
            if (i < 0) i = draft.ops.length;
            draft.ops.splice(i, 0, op);
            insertedAt = i;
          }, insertedAt);
          set({ picks: [] });
          labAudio.detent(840);
        } else {
          set({ picks, pickCol });
          labAudio.detent(680);
        }
        return;
      }

      const cols = computeLayout(s.doc);
      const hit = s.doc.ops.findIndex((op, i) => cols[i] === col && [...(op.controls || []), ...op.qubits].includes(q));
      if (hit >= 0) {
        set({ selectedIdx: hit, activeCol: cols[hit] });
        labAudio.detent(760);
      } else {
        set({ selectedIdx: null });
      }
    },

    selectOp: (idx) => {
      const s = get();
      const cols = computeLayout(s.doc);
      set({ selectedIdx: idx, activeCol: idx !== null ? cols[idx] ?? null : null });
      if (idx !== null) labAudio.detent(760);
    },

    setActiveCol: (activeCol) => {
      set({ activeCol });
      labAudio.detent(620);
    },

    setTab: (tab) => {
      set({ tab });
      labAudio.detent(600);
      if (tab === 'equations') void get().fetchEquations();
    },

    updateOp: (idx, patch) => {
      commitDoc((draft) => { if (draft.ops[idx]) patch(draft.ops[idx]); });
    },

    moveOp: (idx, earlier) => {
      const s = get();
      const op = s.doc.ops[idx];
      if (!op) return;
      const [lo, hi] = opSpan(op);
      let j = idx + (earlier ? -1 : 1);
      while (s.doc.ops[j] && !opOverlaps(s.doc.ops[j], lo, hi)) j += earlier ? -1 : 1;
      if (!s.doc.ops[j]) return;
      commitDoc((draft) => {
        const [item] = draft.ops.splice(idx, 1);
        draft.ops.splice(j, 0, item);
      }, j);
      labAudio.detent(640);
    },

    moveOpTo: (idx, targetCol, qDelta) => {
      const s = get();
      const orig = s.doc.ops[idx];
      if (!orig || orig.gate === 'barrier') return;
      const [origLo, origHi] = opSpan(orig);
      const clampedDelta = Math.max(-origLo, Math.min(s.doc.qubits - 1 - origHi, qDelta));
      const origCols = computeLayout(s.doc);
      const origCol = origCols[idx] ?? 0;

      let insertedAt = idx;
      let changed = clampedDelta !== 0;
      commitDoc((draft) => {
        const [item] = draft.ops.splice(idx, 1);
        if (clampedDelta !== 0) {
          const oldFirst = item.qubits[0];
          item.qubits = item.qubits.map((q) => q + clampedDelta);
          if (item.controls) item.controls = item.controls.map((q) => q + clampedDelta);
          if (item.gate === 'measure' && (item.bit === undefined || item.bit === oldFirst)) {
            item.bit = item.qubits[0];
          }
        }
        const [lo, hi] = opSpan(item);
        const cLayout = computeLayout(draft);
        let ins = draft.ops.findIndex((o, k) => cLayout[k] >= Math.max(0, targetCol) && opOverlaps(o, lo, hi));
        if (ins < 0) ins = draft.ops.length;
        draft.ops.splice(ins, 0, item);
        insertedAt = ins;
        if (ins !== idx || targetCol !== origCol) changed = true;
      }, insertedAt);

      if (changed) {
        const nextCols = computeLayout(get().doc);
        set({ selectedIdx: insertedAt, activeCol: nextCols[insertedAt] ?? null });
        labAudio.detent(760);
      }
    },

    deleteSelected: () => {
      const idx = get().selectedIdx;
      if (idx === null || !get().doc.ops[idx]) return;
      commitDoc((draft) => { draft.ops.splice(idx, 1); }, null);
      labAudio.detent(440);
    },

    setQubits: (raw) => {
      const n = Math.min(Math.max(Math.round(raw || 1), 1), 2000);
      commitDoc((draft) => {
        draft.qubits = n;
        draft.ops = draft.ops.filter((op) => op.gate === 'barrier' || opSpan(op)[1] < n);
      }, null);
      set({ picks: [] });
    },

    setValues: (vals) => { commitDoc((draft) => { draft.values = vals; }); },

    setPref: (key, val) => {
      const prefs = { ...get().prefs, [key]: val };
      persist(get().doc, prefs);
      set({ prefs });
      labAudio.detent(660);
      void get().run();
    },

    setNoiseParam: (key, val) => {
      const noise = { ...get().prefs.noise };
      if (val === undefined || Number.isNaN(val)) delete noise[key];
      else noise[key] = val;
      const prefs = { ...get().prefs, noise };
      persist(get().doc, prefs);
      set({ prefs });
      void get().run();
    },

    resample: () => {
      const prefs = { ...get().prefs, seed: (get().prefs.seed + 1) % 2147483647 };
      persist(get().doc, prefs);
      set({ prefs });
      labAudio.detent(820);
      void get().run();
    },

    undo: () => {
      const s = get();
      if (!s.undoStack.length) return;
      const prev = s.undoStack[s.undoStack.length - 1];
      persist(prev, s.prefs);
      set({
        doc: prev,
        undoStack: s.undoStack.slice(0, -1),
        redoStack: [...s.redoStack, clone(s.doc)],
        selectedIdx: null,
        picks: [],
      });
      labAudio.detent(540);
      void get().run();
    },

    redo: () => {
      const s = get();
      if (!s.redoStack.length) return;
      const next = s.redoStack[s.redoStack.length - 1];
      persist(next, s.prefs);
      set({
        doc: next,
        redoStack: s.redoStack.slice(0, -1),
        undoStack: [...s.undoStack, clone(s.doc)],
        selectedIdx: null,
        picks: [],
      });
      labAudio.detent(600);
      void get().run();
    },

    run: async () => {
      bindWs();
      const { doc, prefs } = get();
      const observables = prefs.observables.toUpperCase().split(/[\s,]+/).filter(Boolean);
      const settings = { ...prefs, observables };
      const id = nextWsId();
      latestCircuitId = id;
      set({ solving: true, solveStatus: 'Solving…' });

      if (sendWs({ type: 'circuit', id, circuit: doc, settings })) {
        void get().fetchLayers();
        return;
      }

      try {
        const res = await fetch('/api/circuit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ circuit: doc, settings }),
        });
        const data = await res.json();
        if (id < latestCircuitId) return;
        if (!res.ok) throw new Error(data.error || 'Simulation failed');
        const r = data as CircuitResult;
        const ms = r.seconds < 1 ? `${Math.round(r.seconds * 1000)} ms` : `${r.seconds.toFixed(1)} s`;
        set({ result: r, error: '', solving: false, solveStatus: `${ms} · ${r.engine}` });
        void get().fetchLayers();
      } catch (e) {
        if (id < latestCircuitId) return;
        set({ result: null, error: (e as Error).message, solving: false, solveStatus: 'Error' });
      }
    },

    fetchLayers: async () => {
      const { doc, prefs } = get();
      if (doc.qubits > 8 || doc.ops.length > 80 || prefs.bundle === 'exact') {
        set({ layers: [], idealDist: null });
        return;
      }
      const id = nextWsId();
      latestLayersId = id;
      if (sendWs({ type: 'circuit_layers', id, circuit: doc, settings: prefs })) return;
      try {
        const r = await fetch('/api/circuit_layers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ circuit: doc, settings: prefs }),
        });
        const d = await r.json();
        if (id >= latestLayersId) set({ layers: d.supported ? d.layers || [] : [], idealDist: d.ideal_distribution || null });
      } catch { /* non-critical */ }
    },

    fetchEquations: async () => {
      const mySeq = ++eqSeq;
      const { doc } = get();
      set({ eqError: '' });
      try {
        const res = await fetch('/api/equations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ what: 'circuit', circuit: doc }),
        });
        const data = await res.json();
        if (mySeq !== eqSeq) return;
        if (!res.ok) throw new Error(data.error || 'Equations unavailable');
        set({ equations: data as EquationsResult, eqError: '' });
      } catch (e) {
        if (mySeq !== eqSeq) return;
        set({ equations: null, eqError: (e as Error).message });
      }
    },
  };
});
