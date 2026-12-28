import { h, bundlePicker } from './dom.js';
import { ask, derivation } from './equations.js';

const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const W = 58, H = 44, LEFT = 46, TOP = 10;
const GROUPS = {
  'One qubit': ['h', 'x', 'y', 'z', 's', 'sdg', 't', 'tdg', 'sx', 'sxdg', 'id'],
  'Rotations': ['rx', 'ry', 'rz', 'p', 'u'],
  'Two qubits': ['cx', 'cy', 'cz', 'ch', 'cp', 'crx', 'cry', 'crz', 'swap', 'iswap', 'rzz'],
  'Three qubits': ['ccx', 'ccz', 'cswap'],
  'Measure': ['measure', 'reset'],
  'Noise': ['bit_flip', 'phase_flip', 'depolarize', 'amplitude_damp', 'phase_damp'],
};
const NAMES = { id: 'I', x: 'X', y: 'Y', z: 'Z', h: 'H', s: 'S', sdg: 'S†', t: 'T', tdg: 'T†', sx: '√X', sxdg: '√X†', rx: 'Rx', ry: 'Ry', rz: 'Rz', p: 'P', u: 'U', u1: 'P', u2: 'U2', u3: 'U', swap: 'SWAP', iswap: 'iSWAP', rzz: 'ZZ', cx: 'CX', cy: 'CY', cz: 'CZ', ch: 'CH', cp: 'CP', cu1: 'CP', crx: 'CRx', cry: 'CRy', crz: 'CRz', cu3: 'CU', ccx: 'CCX', ccz: 'CCZ', cswap: 'CSWAP', measure: 'Measure', reset: 'Reset', bit_flip: 'Bit flip', phase_flip: 'Phase flip', depolarize: 'Depolarise', amplitude_damp: 'Decay', phase_damp: 'Dephase', unitary: 'Custom' };
const ON_TARGET = { cz: 'Z', cy: 'Y', ch: 'H', cp: 'P', cu1: 'P', crx: 'Rx', cry: 'Ry', crz: 'Rz', cu3: 'U', ccz: 'Z', measure: 'M', reset: '|0⟩', bit_flip: 'BF', phase_flip: 'PF', depolarize: 'DP', amplitude_damp: 'AD', phase_damp: 'PD', unitary: 'U' };
const DEFAULTS = { rx: ['pi/2'], ry: ['pi/2'], rz: ['pi/2'], p: ['pi/4'], u: ['pi/2', '0', 'pi'], cp: ['pi/2'], crx: ['pi/2'], cry: ['pi/2'], crz: ['pi/2'], rzz: ['pi/2'], bit_flip: ['0.1'], phase_flip: ['0.1'], depolarize: ['0.1'], amplitude_damp: ['0.1'], phase_damp: ['0.1'] };
const PARAMS = { u: ['θ', 'φ', 'λ'], u3: ['θ', 'φ', 'λ'], cu3: ['θ', 'φ', 'λ'], u2: ['φ', 'λ'], bit_flip: ['Probability'], phase_flip: ['Probability'], depolarize: ['Probability'], amplitude_damp: ['Strength'], phase_damp: ['Strength'] };
const NOISE = [['p1', 'One-qubit gate error'], ['p2', 'Two-qubit gate error'], ['readout', 'Readout error'], ['t1_us', 'T1 (µs)'], ['t2_us', 'T2 (µs)'], ['gate1_ns', 'One-qubit gate (ns)'], ['gate2_ns', 'Two-qubit gate (ns)']];

const gate = (name, ...qubits) => ({ gate: name, qubits });
const turn = (name, angle, q) => ({ gate: name, qubits: [q], params: [angle] });
const meter = (q, bit = q) => ({ gate: 'measure', qubits: [q], bit });
const when = (op, bit) => ({ ...op, if: { bit, value: 1 } });
const diffuse = [...[0, 1, 2].map(q => gate('h', q)), ...[0, 1, 2].map(q => gate('x', q)), gate('ccz', 0, 1, 2), ...[0, 1, 2].map(q => gate('x', q)), ...[0, 1, 2].map(q => gate('h', q))];
const EXAMPLES = [
  { title: 'Bell pair', doc: { qubits: 2, ops: [gate('h', 0), gate('cx', 0, 1)] } },
  { title: 'GHZ state', doc: { qubits: 3, ops: [gate('h', 0), gate('cx', 0, 1), gate('cx', 1, 2)] } },
  { title: 'Teleportation', doc: { qubits: 3, ops: [turn('ry', '1.1', 0), turn('rz', '0.7', 0), gate('h', 1), gate('cx', 1, 2), gate('cx', 0, 1), gate('h', 0), meter(0), meter(1), when(gate('x', 2), 1), when(gate('z', 2), 0)] } },
  { title: 'Grover search for 111', doc: { qubits: 3, ops: [...[0, 1, 2].map(q => gate('h', q)), gate('ccz', 0, 1, 2), ...diffuse, gate('ccz', 0, 1, 2), ...diffuse] } },
  { title: 'Formulas with named angles', doc: { qubits: 2, ops: [turn('ry', 'theta', 0), gate('cx', 0, 1), turn('ry', 'phi', 1)] }, prefs: { bundle: 'exact' } },
  { title: 'Bell pair on noisy hardware', doc: { qubits: 2, ops: [gate('h', 0), gate('cx', 0, 1), meter(0), meter(1)] }, prefs: { mode: 'real', noise: { p1: 0.001, p2: 0.01, readout: 0.02 } } },
  { title: 'GHZ on 100 qubits', doc: { qubits: 100, ops: [gate('h', 0), ...Array.from({ length: 99 }, (_, q) => gate('cx', q, q + 1))] }, prefs: { bundle: 'fast' } },
];

let info, doc = clone(EXAMPLES[0].doc), result = null, error = '';
let prefs = { bundle: 'standard', mode: 'real', verify: false, shots: 1000, seed: 1, noise: {}, observables: '' };
let selected = null, tool = null, picks = [], pickCol = 0, cursor = [0, 0], tab = 'Probabilities';
const undo = [], redo = [];

// ------------------------------------------------------------ the circuit
function shape(op) { // [control qubits, target qubits, parameters]
  if (op.gate === 'measure' || op.gate === 'reset') return [0, 1, 0];
  if (info.noise.includes(op.gate)) return [0, 1, 1];
  if (op.gate === 'unitary') return [0, op.qubits.length, 0];
  return info.gates[op.gate];
}
function roles(op) {
  const nc = shape(op)[0];
  return { controls: [...(op.controls || []), ...op.qubits.slice(0, nc)], targets: op.qubits.slice(nc) };
}
const span = op => { const q = [...(op.controls || []), ...op.qubits]; return [Math.min(...q), Math.max(...q)]; };
const overlaps = (op, lo, hi) => op.gate !== 'barrier' && span(op)[0] <= hi && span(op)[1] >= lo;
const bitsOf = c => c ? (c.bits || [c.bit]) : [];

function layout() { // the column of each operation: as early as its wires and classical bits allow
  const level = Array(doc.qubits).fill(0), written = {};
  return doc.ops.map(op => {
    if (op.gate === 'barrier') return -1;
    const [lo, hi] = span(op); let col = 0;
    for (let q = lo; q <= hi; q++) col = Math.max(col, level[q]);
    for (const b of bitsOf(op.if)) col = Math.max(col, written[b] ?? 0);
    for (let q = lo; q <= hi; q++) level[q] = col + 1;
    if (op.gate === 'measure') written[op.bit ?? op.qubits[0]] = col + 1;
    return col;
  });
}

function change(fn) {
  undo.push(JSON.stringify(doc)); if (undo.length > 200) undo.shift();
  redo.length = 0; fn(); show();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(doc)); doc = JSON.parse(from.pop()); selected = null; picks = []; show();
}
function save() { try { localStorage.setItem('quantumlab-circuit', JSON.stringify({ doc, prefs })); } catch { /* only autosave is lost */ } }
function show() { save(); draw(); side(); bar(); run(); }
function load(next, more) {
  change(() => {
    doc = { values: {}, ...clone(next) }; prefs = { ...prefs, noise: {}, observables: '', ...clone(more || {}) }; selected = null; tool = null; picks = []; cursor = [0, 0];
    prefs.observables = String(prefs.observables ?? ''); prefs.noise ||= {}; // settings can come from a file
  });
}

function insert(op, col) {
  const cols = layout(), [lo, hi] = span(op);
  let i = doc.ops.findIndex((o, k) => cols[k] >= col && overlaps(o, lo, hi));
  if (i < 0) i = doc.ops.length;
  doc.ops.splice(i, 0, op); selected = i;
}
function press() { // click or Enter on the cell under the cursor
  const [q, col] = cursor, cols = layout();
  const hit = picks.length ? -1 : doc.ops.findIndex((op, i) => cols[i] === col && [...(op.controls || []), ...op.qubits].includes(q));
  if (hit >= 0) selected = hit;
  else if (tool) {
    if (!picks.length) pickCol = col;
    picks = picks.includes(q) ? picks.filter(p => p !== q) : [...picks, q];
    const [nc, nt, np] = shape({ gate: tool, qubits: [q] });
    if (picks.length === nc + nt) {
      const op = { gate: tool, qubits: picks };
      if (np) op.params = [...DEFAULTS[tool]];
      if (tool === 'measure') op.bit = picks[0];
      picks = [];
      return change(() => insert(op, pickCol));
    }
  } else selected = null;
  draw(); side();
}
function remove() { if (doc.ops[selected]) change(() => { doc.ops.splice(selected, 1); selected = null; }); }

// ------------------------------------------------------------ drawing
function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
const X = col => LEFT + col * W + W / 2, Y = q => TOP + q * H + H / 2;

function mark(op) {
  const g = [], { controls, targets } = roles(op), [lo, hi] = span(op);
  if (hi > lo) g.push(s('line', { x1: 0, x2: 0, y1: Y(lo), y2: Y(hi), class: 'link' }));
  controls.forEach(q => g.push(s('circle', { cx: 0, cy: Y(q), r: 5, class: 'dot' })));
  for (const q of targets) {
    const y = Y(q);
    if ((op.gate === 'x' && controls.length) || op.gate === 'cx' || op.gate === 'ccx') {
      g.push(s('circle', { cx: 0, cy: y, r: 12, class: 'gate' }), s('path', { d: `M-12 ${y}h24M0 ${y - 12}v24`, class: 'link' }));
    } else if (op.gate === 'swap' || op.gate === 'cswap') {
      g.push(s('path', { d: `M-8 ${y - 8}l16 16M8 ${y - 8}l-16 16`, class: 'link swap' }), s('rect', { x: -12, y: y - 12, width: 24, height: 24, class: 'hit' }));
    } else {
      const label = ON_TARGET[op.gate] || NAMES[op.gate], note = op.gate === 'measure' ? `c${op.bit ?? q}` : (op.params || []).join(', ');
      g.push(s('rect', { x: -22, y: y - 16, width: 44, height: 32, rx: 4, class: info.noise.includes(op.gate) ? 'gate noise' : 'gate' }),
        s('text', { x: 0, y: y + (note ? 0 : 5), 'text-anchor': 'middle' }, label));
      if (note) g.push(s('text', { x: 0, y: y + 12, 'text-anchor': 'middle', class: 'small' }, String(note).length > 8 ? `${String(note).slice(0, 7)}…` : String(note)));
    }
  }
  if (op.if) g.push(s('text', { x: 0, y: Y(lo) - 17, 'text-anchor': 'middle', class: 'small' }, `if c${bitsOf(op.if).join(',c')}=${op.if.value}`));
  return g;
}

function draw() {
  const el = $('view'), n = doc.qubits;
  $('hint').textContent = !tool ? 'Pick a gate on the left, then click a wire. Click a gate to edit it.'
    : `${NAMES[tool]}: click ${picks.length < shape({ gate: tool, qubits: [0] })[0] ? 'the control wire' : 'the target wire'}. Esc cancels.`;
  if (n > 200 || doc.ops.length > 1500) return el.replaceChildren(h('p', { className: 'muted pad', textContent: `${n} qubits and ${doc.ops.length} operations are too many to draw. The Code tab shows the circuit as text.` }));
  const cols = layout(), width = LEFT + Math.max(Math.max(-1, ...cols) + 3, 8) * W, height = TOP + n * H + 8;
  const g = s('svg', { class: 'circ', width, height, role: 'img', 'aria-label': `Circuit with ${n} qubits and ${doc.ops.length} operations` });
  for (let q = 0; q < n; q++) g.append(s('line', { x1: LEFT - 8, x2: width, y1: Y(q), y2: Y(q), class: 'wire' }), s('text', { x: 8, y: Y(q) + 5 }, `q${q}`));
  doc.ops.forEach((op, i) => {
    if (op.gate === 'barrier') return;
    const faded = prefs.mode === 'ideal' && info.noise.includes(op.gate);
    g.append(s('g', { transform: `translate(${X(cols[i])},0)`, class: `op${i === selected ? ' sel' : ''}${faded ? ' faded' : ''}` }, ...mark(op)));
  });
  picks.forEach(q => g.append(s('circle', { cx: X(pickCol), cy: Y(q), r: 7, class: 'pick' })));
  g.append(s('rect', { x: X(cursor[1]) - W / 2 + 2, y: Y(cursor[0]) - H / 2 + 2, width: W - 4, height: H - 4, rx: 4, class: 'cursor' }));
  g.addEventListener('click', e => {
    const r = g.getBoundingClientRect(), col = Math.floor((e.clientX - r.left - LEFT) / W), q = Math.floor((e.clientY - r.top - TOP) / H);
    if (q >= 0 && q < n && col >= 0) { cursor = [q, col]; el.focus({ preventScroll: true }); press(); }
  });
  el.replaceChildren(g);
}

// ------------------------------------------------------------ properties
const line = (label, control) => h('label', { className: 'pair' }, h('span', { textContent: label }), control);
const sel = (options, value, set) => h('select', { onchange: e => set(e.target.value) }, ...options.map(([v, t]) => h('option', { value: v, textContent: t, selected: String(v) === String(value) })));
const text = (value, set, extra = {}) => h('input', { value, onchange: e => set(e.target.value.trim()), ...extra });

function side() {
  const el = $('side'), op = doc.ops[selected];
  if (!op || op.gate === 'barrier') return el.replaceChildren(...circuitSettings());
  const nc = shape(op)[0], wires = Array.from({ length: doc.qubits }, (_, q) => [q, `q${q}`]);
  const measured = [...new Set(doc.ops.filter(o => o.gate === 'measure').map(o => o.bit ?? o.qubits[0]))].sort((a, b) => a - b);
  const move = back => { // past the next operation that shares a wire
    const [lo, hi] = span(op);
    let j = selected + (back ? -1 : 1);
    while (doc.ops[j] && !overlaps(doc.ops[j], lo, hi)) j += back ? -1 : 1;
    if (doc.ops[j]) change(() => { doc.ops.splice(selected, 1); doc.ops.splice(j, 0, op); selected = j; });
  };
  el.replaceChildren(h('h2', { textContent: NAMES[op.gate] || op.gate }), h('div', { className: 'controls fill' },
    ...op.qubits.map((q, i) => line(i < nc ? 'Control' : 'Target', sel(wires, q, v => change(() => {
      const other = op.qubits.indexOf(Number(v)); if (other >= 0) op.qubits[other] = q; op.qubits[i] = Number(v);
    })))),
    ...(op.params || []).map((p, i) => line((PARAMS[op.gate] || ['Angle (rad)'])[i], text(p, v => change(() => { op.params[i] = v; })))),
    op.gate === 'measure' ? line('Classical bit', text(op.bit ?? op.qubits[0], v => change(() => { op.bit = Math.max(0, Math.round(Number(v) || 0)); }), { type: 'number', min: 0 })) : '',
    op.if?.bits ? h('p', { className: 'muted', textContent: `Runs if bits ${op.if.bits.join(', ')} read ${op.if.value}.` }) : measured.length || op.if ? line('Run', sel(
      [['', 'Always'], ...measured.flatMap(b => [[`${b} 1`, `If c${b} is 1`], [`${b} 0`, `If c${b} is 0`]])], op.if ? `${op.if.bit} ${op.if.value}` : '',
      v => change(() => { if (!v) delete op.if; else { const [bit, value] = v.split(' ').map(Number); op.if = { bit, value }; } }))) : '',
    op.matrix ? h('p', { className: 'muted', textContent: 'The matrix of a custom gate is edited in the Code tab.' }) : ''),
    h('div', { className: 'row' }, h('button', { textContent: 'Earlier', onclick: () => move(true) }), h('button', { textContent: 'Later', onclick: () => move(false) }), h('button', { textContent: 'Delete', onclick: remove })),
    h('button', { textContent: 'Circuit settings', onclick: () => { selected = null; draw(); side(); } }));
}

function resize(n) {
  doc.qubits = n;
  doc.ops = doc.ops.filter(op => op.gate === 'barrier' || span(op)[1] < n);
  selected = null; picks = []; cursor = [Math.min(cursor[0], n - 1), cursor[1]];
}
function circuitSettings() {
  const values = Object.entries(doc.values || {}).map(([k, v]) => `${k} = ${v}`).join('\n');
  return [
    h('h2', { textContent: 'Circuit' }),
    h('div', { className: 'controls fill' },
      line('Qubits', text(doc.qubits, v => change(() => resize(Math.min(Math.max(Math.round(Number(v) || 1), 1), 2000))), { type: 'number', min: 1, max: 2000 })),
      line('Named values', h('textarea', { rows: 3, value: values, placeholder: 'theta = pi/3', onchange: e => change(() => { doc.values = Object.fromEntries(e.target.value.split('\n').map(l => l.split('=').map(t => t.trim())).filter(p => p.length === 2 && p[0] && p[1])); }) })),
      line('Expectation of', text(prefs.observables, v => { prefs.observables = v; show(); }, { placeholder: doc.qubits <= 8 ? 'Z'.repeat(doc.qubits) : 'one letter per qubit' }))),
    h('h3', { textContent: 'Hardware errors' }),
    prefs.mode === 'ideal' ? h('p', { className: 'muted', textContent: 'Ideal mode: gates are perfect and noise operations are ignored. Switch to Real to set errors.' })
      : h('div', { className: 'controls fill' }, ...NOISE.map(([k, label]) => line(label, text(prefs.noise[k] ?? '', v => { if (v === '') delete prefs.noise[k]; else prefs.noise[k] = Number(v); show(); }, { type: 'number', step: 'any', min: 0, placeholder: k.startsWith('gate') ? (k === 'gate1_ns' ? '35' : '300') : '0' })))),
  ];
}

// ------------------------------------------------------------ running
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
}
let busy = false, again = false;
async function run() { // one request at a time; the newest circuit always wins
  if (busy) { again = true; return; }
  busy = true; $('status').textContent = 'Running…'; $('status').className = '';
  const observables = prefs.observables.toUpperCase().split(/[\s,]+/).filter(Boolean);
  try {
    result = await post('/api/circuit', { circuit: doc, settings: { ...prefs, observables } });
    error = ''; $('status').textContent = `${result.engine} took ${result.seconds < 1 ? `${Math.round(result.seconds * 1000)} ms` : `${result.seconds.toFixed(1)} s`}`;
  } catch (e) {
    result = null; error = e instanceof TypeError ? 'The engine is not answering. Is server.py still running?' : e.message;
    $('status').textContent = 'Not run'; $('status').className = 'bad';
  }
  busy = false;
  if (again) { again = false; return run(); }
  if (tab !== 'Code') panel();
  equations();
}

async function equations() { // each gate's matrix and the state after it
  const on = !!prefs.eqs, el = $('eqs'), circuit = JSON.stringify(doc);
  document.body.classList.toggle('eqs', on); el.hidden = !on; $('eqs-on').setAttribute('aria-pressed', String(on));
  if (!on || el.dataset.circuit === circuit) return;
  el.dataset.circuit = circuit;
  const show = (...kids) => { if (el.dataset.circuit === circuit) el.replaceChildren(h('h2', { textContent: 'Equations' }), ...kids); };
  try {
    const d = await ask({ what: 'circuit', circuit: doc });
    show(...d.notes.map(t => h('p', { className: 'muted', textContent: t })), h('p', { className: 'muted', textContent: 'Ideal gates, whatever the noise settings. q_0 is the leftmost bit.' }), ...derivation(d, id => id, () => {}));
  } catch (e) { show(h('p', { className: 'warn', textContent: e.message })); }
}

// ------------------------------------------------------------ results
const fmt = v => v === null || v === undefined ? '–' : Math.abs(v) < 5e-13 ? '0' : String(Number(v.toFixed(6)));
const complex = (re, im) => Math.abs(im) < 5e-13 ? fmt(re) : Math.abs(re) < 5e-13 ? `${fmt(im)}i` : `${fmt(re)} ${im < 0 ? '−' : '+'} ${fmt(Math.abs(im))}i`;
const table = (head, rows) => h('table', {}, h('tr', {}, ...head.map(([t, n]) => h('th', { textContent: t, className: n ? 'n' : '' }))), ...rows);
const td = (t, cls = '') => h('td', { textContent: t, className: cls });
const note = t => h('p', { className: 'muted', textContent: t });

function checked(v) {
  if (v.error) return h('p', { className: 'warn', textContent: `Not verified: ${v.engine} could not run this (${v.error}).` });
  const bad = v.max_difference > (v.sampled ? 3 * v.expected_noise : 1e-9);
  return h('p', { className: bad ? 'warn' : 'muted', textContent: `Checked with ${v.engine}: largest difference in probability ${v.max_difference.toExponential(1)}${v.sampled ? `, where shot noise alone gives about ${v.expected_noise.toExponential(0)}` : ''}.` });
}
const VIEWS = {
  Probabilities() {
    const r = result, max = Math.max(...r.distribution.map(d => d.p ?? 0), 1e-12), exact = r.distribution.some(d => d.exact), numeric = r.distribution.some(d => d.p !== null), shots = r.shots;
    return [
      note(`${r.bits_are === 'classical' ? 'Classical bits, c0 on the left' : 'Qubits, q0 on the left'}. ${r.outcomes > r.distribution.length ? `Showing the ${r.distribution.length} most likely of ${r.outcomes} outcomes.` : ''}${r.sampled ? ` These are frequencies from ${prefs.shots || 1000} samples, not exact probabilities.` : ''}`),
      r.warning ? h('p', { className: 'warn', textContent: r.warning }) : '',
      r.verify ? checked(r.verify) : '',
      table([['Outcome'], ...(numeric ? [[''], ['Probability', 1]] : []), ...(exact ? [['Exact']] : []), ...(shots ? [['Counts', 1]] : [])], r.distribution.map(d => h('tr', { title: `${d.bits}: ${d.p === null ? d.exact : `${(100 * d.p).toFixed(4)} %`}` },
        td(d.bits, 'bits'), ...(numeric ? [h('td', { className: 'barcell' }, h('div', { className: 'bar', style: `width:${100 * d.p / max}%` })), td(`${(100 * d.p).toFixed(2)} %`, 'n')] : []),
        ...(exact ? [td(d.exact, 'bits')] : []), ...(shots ? [td(String(shots[d.bits] ?? 0), 'n')] : [])))),
      r.expectations ? table([['Observable'], ['Expectation', 1], ...(r.expectations_exact ? [['Exact']] : [])], r.expectations.map((v, i) => h('tr', {}, td(prefs.observables.toUpperCase().split(/[\s,]+/).filter(Boolean)[i], 'bits'), td(fmt(v), 'n'), ...(r.expectations_exact ? [td(r.expectations_exact[i], 'bits')] : [])))) : '',
    ];
  },
  State() {
    const r = result, out = [];
    if (r.statevector) out.push(note(`Amplitudes, q0 on the left.${r.amplitudes > r.statevector.length ? ` Showing ${r.statevector.length} of ${r.amplitudes}.` : ''}`),
      table([['Basis state'], ['Amplitude'], ['Probability', 1], ['Phase', 1]], r.statevector.map(a => h('tr', {}, td(`|${a.basis}⟩`, 'bits'), td(a.exact ?? complex(a.re, a.im), 'bits'),
        td(a.re === null ? '–' : fmt(a.re ** 2 + a.im ** 2), 'n'), td(a.re === null ? '–' : `${(Math.atan2(a.im, a.re) * 180 / Math.PI).toFixed(1)}°`, 'n')))));
    else out.push(note(r.sampled ? 'This large-circuit engine gives samples, not the state.' : 'There is no single state vector here: noise or a measurement leaves a mixture. See the density matrix.'));
    if (r.bloch) out.push(note('Each qubit on its own (Bloch vector). A length below 1 means it is entangled or mixed.'),
      table([['Qubit'], ['X', 1], ['Y', 1], ['Z', 1], ['Length', 1]], r.bloch.map((b, q) => h('tr', {}, td(`q${q}`), ...b.map((v, i) => td(r.bloch_exact ? r.bloch_exact[q][i] : fmt(v), 'n')), td(b.includes(null) ? '–' : fmt(Math.hypot(...b)), 'n')))));
    return out;
  },
  'Density matrix'() {
    const m = result.density_matrix;
    if (!m) return [note(`The full matrix is shown for up to ${result.engine === 'sympy' ? 4 : 5} qubits.`)];
    const d = (m.exact || m.re).length, name = i => i.toString(2).padStart(result.qubits, '0');
    return [note('Darker cells are larger. Rows are kets, columns are bras, q0 on the left.'), h('table', { className: 'rho' },
      h('tr', {}, h('th'), ...Array.from({ length: d }, (_, j) => h('th', { textContent: name(j), className: 'n' }))),
      ...Array.from({ length: d }, (_, i) => h('tr', {}, h('th', { textContent: name(i) }), ...Array.from({ length: d }, (_, j) => m.exact ? td(m.exact[i][j], 'bits')
        : h('td', { textContent: complex(Number(m.re[i][j].toFixed(3)), Number(m.im[i][j].toFixed(3))), style: `background:rgba(37,125,224,${(0.55 * Math.min(1, Math.hypot(m.re[i][j], m.im[i][j]))).toFixed(3)})` })))))];
  },
};

const asJson = () => `{"qubits": ${doc.qubits}, "values": ${JSON.stringify(doc.values || {})},\n "ops": [\n${doc.ops.map(o => `  ${JSON.stringify(o)}`).join(',\n')}\n ]}`;
function codeView() {
  const box = h('textarea', { value: asJson(), spellcheck: false, 'aria-label': 'Circuit as JSON or OpenQASM' }), say = h('p', { className: 'warn' });
  const tried = async fn => { try { say.textContent = ''; await fn(); } catch (e) { say.textContent = e.message; } };
  return [h('div', { className: 'controls' },
    h('button', { className: 'main', textContent: 'Use this text', onclick: () => tried(async () => { load(await read(box.value), prefs); box.value = asJson(); }) }),
    h('button', { textContent: 'Show as OpenQASM', onclick: () => tried(async () => { box.value = (await post('/api/qasm', { circuit: doc })).qasm; }) }),
    h('button', { textContent: 'Show as JSON', onclick: () => tried(async () => { box.value = asJson(); }) }),
    note('OpenQASM 2 and QuantumLab JSON are both accepted.'), say), box];
}
async function read(source) { // the server checks every circuit that comes from text
  if (!source.trim().startsWith('{')) return (await post('/api/qasm', { qasm: source })).circuit;
  const d = JSON.parse(source);
  return (await post('/api/qasm', { circuit: d.circuit || d, check: true })).circuit;
}

function panel() {
  $('tabs').replaceChildren(...[...Object.keys(VIEWS), 'Code'].map(t => h('button', { textContent: t, role: 'tab', 'aria-selected': String(t === tab), onclick: () => { tab = t; panel(); } })));
  const p = $('panel');
  if (tab === 'Code') p.replaceChildren(...codeView());
  else p.replaceChildren(h('div', { className: 'stack' }, ...(result ? VIEWS[tab]() : [h('p', { className: error ? 'warn' : 'muted', textContent: error || 'Running…' })])));
}
function bar() {
  $('bundle').value = prefs.bundle; $('verify').checked = prefs.verify; $('shots').value = prefs.shots;
  for (const m of ['real', 'ideal']) $(`m-${m}`).setAttribute('aria-pressed', String(prefs.mode === m));
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
}

// ------------------------------------------------------------ start
async function main() {
  info = await (await fetch('/api/circuit')).json();
  try {
    const saved = JSON.parse(localStorage.getItem('quantumlab-circuit'));
    if (saved?.doc?.ops) { doc = saved.doc; Object.assign(prefs, saved.prefs); }
  } catch { /* unreadable autosave: start with the example */ }
  const palette = ([name, gates]) => [h('h3', { textContent: name }), h('div', { className: 'palette' }, ...gates.map(g => h('button', { textContent: NAMES[g], 'data-gate': g, 'aria-pressed': 'false', onclick: () => pick(g) })))];
  $('parts').append(...Object.entries(GROUPS).flatMap(palette));
  bundlePicker($('bundle'), $('uses'), info);
  $('eqs-on').onclick = () => { prefs.eqs = !prefs.eqs; save(); equations(); };
  $('bundle').onchange = e => { prefs.bundle = e.target.value; show(); };
  $('example').append(h('option', { value: '', textContent: 'Choose one' }), ...EXAMPLES.map((x, i) => h('option', { value: i, textContent: x.title })));
  $('example').onchange = e => { const x = EXAMPLES[e.target.value]; if (x) load(x.doc, { bundle: 'standard', ...x.prefs }); };
  $('new').onclick = () => { $('example').value = ''; load({ qubits: 3, ops: [] }); };
  $('save').onclick = () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ circuit: doc, settings: prefs }, null, 1)], { type: 'application/json' })), download: 'circuit.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('open').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const t = await f.text(); load(await read(t), t.trim().startsWith('{') ? JSON.parse(t).settings : prefs); $('example').value = ''; }
    catch (x) { $('status').textContent = `Could not open ${f.name}: ${x.message}`; $('status').className = 'bad'; }
  };
  $('undo').onclick = () => step(undo, redo); $('redo').onclick = () => step(redo, undo);
  for (const m of ['real', 'ideal']) $(`m-${m}`).onclick = () => { prefs.mode = m; show(); };
  $('shots').onchange = e => { prefs.shots = Math.min(Math.max(Math.round(Number(e.target.value) || 0), 0), 1e6); show(); };
  $('again').onclick = () => { prefs.seed = (prefs.seed + 1) % 2147483647; show(); };
  $('verify').onchange = e => { prefs.verify = e.target.checked; show(); };
  addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase(), moves = { arrowleft: [0, -1], arrowright: [0, 1], arrowup: [-1, 0], arrowdown: [1, 0] };
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? step(redo, undo) : step(undo, redo); }
    if (k === 'escape') { if (picks.length) picks = []; else if (tool) pick(tool); else selected = null; draw(); side(); }
    else if (k === 'delete' || k === 'backspace') remove();
    else if (e.target === $('view') && moves[k]) { e.preventDefault(); cursor = [Math.min(Math.max(cursor[0] + moves[k][0], 0), doc.qubits - 1), Math.max(cursor[1] + moves[k][1], 0)]; draw(); $('view').querySelector('.cursor')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    else if (e.target === $('view') && (k === 'enter' || k === ' ')) { e.preventDefault(); press(); }
  });
  draw(); side(); bar(); panel(); run();
}
function pick(g) {
  const need = shape({ gate: g, qubits: [0] });
  if (need[0] + need[1] > doc.qubits) { $('status').textContent = `${NAMES[g]} needs ${need[0] + need[1]} qubits`; $('status').className = 'bad'; return; }
  tool = tool === g ? null : g; picks = []; selected = null;
  for (const b of $('parts').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.gate === tool));
  draw(); side();
}
main().catch(e => { $('status').textContent = `The circuit page could not start: ${e.message}`; $('status').className = 'bad'; });
