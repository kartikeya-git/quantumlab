// The bench's "State" and "Checks" tabs.
import { h } from './dom.js';

const set = { kind: 'polarisation', dets: new Set(), bhd: '', cutoff: 20, bare: true };
let out = null, error = '', running = false, asked = 0;

export function forgetState() { // a reading belongs to the bench as it was
  asked++; out = null; error = ''; running = false;
}

const num = v => v === null || v === undefined ? '–' : Math.abs(v) >= 1e5 || (v && Math.abs(v) < 1e-3) ? v.toExponential(3) : String(Number(v.toPrecision(5)));
const amp = (re, im) => {
  const r = Math.abs(re) < 5e-4 ? 0 : re, i = Math.abs(im) < 5e-4 ? 0 : im;
  return !i ? r.toFixed(3) : !r ? `${i.toFixed(3)}i` : `${r.toFixed(3)} ${i < 0 ? '−' : '+'} ${Math.abs(i).toFixed(3)}i`;
};
const note = (textContent, cls = 'muted') => h('p', { textContent, className: cls });
const table = (head, rows) => h('table', {}, head && h('tr', {}, head.map(t => h('th', { textContent: t }))), rows.map(r => h('tr', {}, r.map((t, i) => h('td', { textContent: t, className: i ? 'n' : '' })))));

function svg(tag, attrs, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

function photonBars(p) {
  const shown = p.slice(0, Math.max(6, p.reduce((last, v, i) => v > 5e-4 ? i + 1 : last, 0))), top = Math.max(...shown), w = 14, H = 90;
  return h('figure', { className: 'bars' }, h('figcaption', { textContent: `Probability of n photons (tallest ${(top * 100).toFixed(1)} %)` }),
    svg('svg', { width: shown.length * w, height: H + 16, role: 'img', 'aria-label': shown.map((v, n) => `${n} photons ${(v * 100).toFixed(1)} percent`).join(', ') },
      ...shown.flatMap((v, n) => [svg('rect', { x: n * w + 2, y: H - H * v / top, width: w - 4, height: H * v / top, fill: 'var(--s1)' }, svg('title', {}, `${n} photons: ${(v * 100).toFixed(2)} %`)),
        n % 2 ? '' : svg('text', { x: n * w + w / 2, y: H + 12, 'text-anchor': 'middle', class: 'tick' }, String(n))]),
      svg('line', { x1: 0, x2: shown.length * w, y1: H, y2: H, class: 'axis' })));
}

function ellipse(r) { // the noise in every direction of the (x, p) plane, against the vacuum's circle
  const a = 10 ** (r.antisqueezing_db / 20), b = 10 ** (r.squeezing_db / 20), R = 60 / Math.max(a, 1);
  return h('figure', { className: 'bars' }, h('figcaption', { textContent: 'Quadrature noise (dashed: vacuum)' }),
    svg('svg', { width: 130, height: 130, viewBox: '-65 -65 130 130', role: 'img', 'aria-label': `Noise ellipse, ${r.squeezing_db.toFixed(1)} to ${r.antisqueezing_db.toFixed(1)} dB` },
      svg('line', { x1: -65, x2: 65, y1: 0, y2: 0, class: 'axis' }), svg('line', { y1: -65, y2: 65, x1: 0, x2: 0, class: 'axis' }),
      svg('circle', { r: R, fill: 'none', stroke: 'var(--ink2)', 'stroke-dasharray': '4 3' }),
      svg('ellipse', { rx: a * R, ry: b * R, transform: `rotate(${-r.angle_deg})`, fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2 }),
      svg('text', { x: 56, y: -4, class: 'tick' }, 'x'), svg('text', { x: 4, y: -54, class: 'tick' }, 'p')));
}

function results() {
  if (running) return [note('Measuring…')];
  if (error) return [note(error, 'warn')];
  if (!out) return [note('A virtual analyser is turned in front of the detectors, the bench is measured at each setting, and the density matrix is worked out from the counts, as in a laboratory. For a homodyne detector the oscillator phase is stepped instead.')];
  const r = out, rows = [['Purity', num(r.purity)], ['Entropy (bits)', num(r.entropy)]];
  if (r.concurrence !== undefined) rows.push(['Concurrence', num(r.concurrence)], [`Fidelity with ${r.bell.name}`, num(r.bell.fidelity)]);
  if (r.kind === 'polarisation') rows.push(['Rate', `${num(r.rate)} /s`]);
  else rows.push(['Mean photons', num(r.mean_photons)], ['Least noise', `${r.squeezing_db.toFixed(2)} dB`], ['Most noise', `${r.antisqueezing_db.toFixed(2)} dB`], ['Within the cutoff', `${(r.captured * 100).toFixed(2)} %`]);
  if (r.second_opinion) rows.push([`${r.second_opinion.by}: purity, entropy`, `${num(r.second_opinion.purity)}, ${num(r.second_opinion.entropy)}`]);
  const size = Math.min(r.basis.length, r.kind === 'homodyne' ? 6 : 8), label = b => `|${b}⟩`; // complex entries are wide
  return [
    h('div', {}, table(null, rows), r.warnings.map(w => note(w, 'warn'))),
    r.statevector && h('div', {}, h('h3', { textContent: 'State vector' }), table(null, r.basis.slice(0, 16).map((b, i) => [label(b), amp(r.statevector.re[i], r.statevector.im[i])]))),
    r.kind === 'homodyne' && photonBars(r.photons), r.kind === 'homodyne' && ellipse(r),
    h('div', {}, h('h3', { textContent: r.basis.length > size ? `Density matrix (first ${size} of ${r.basis.length})` : 'Density matrix' }),
      table(['', ...r.basis.slice(0, size).map(label)], r.basis.slice(0, size).map((b, i) => [label(b), ...r.basis.slice(0, size).map((_, j) => amp(r.density_matrix.re[i][j], r.density_matrix.im[i][j]))]))),
  ].filter(Boolean);
}

export function stateTab(panel, { scene, settings, nameOf }) {
  const spads = scene.components.filter(c => c.type === 'spad'), bhds = scene.components.filter(c => c.type === 'bhd');
  set.dets = new Set([...set.dets].filter(i => spads.some(c => c.id === i)));
  if (!set.dets.size) spads.slice(0, 2).forEach(c => set.dets.add(c.id));
  if (!bhds.some(c => c.id === set.bhd)) set.bhd = bhds[0]?.id || '';
  if (!spads.length && bhds.length) set.kind = 'homodyne'; else if (!bhds.length) set.kind = 'polarisation';
  if (!spads.length && !bhds.length) return panel.replaceChildren(note('Place a single-photon or homodyne detector to read a state from the bench.'));
  const again = () => { out = null; error = ''; stateTab(panel, { scene, settings, nameOf }); };
  const select = (label, options, value, pick) => h('select', { 'aria-label': label, onchange: e => { pick(e.target.value); again(); } }, options.map(([v, t]) => h('option', { value: v, textContent: t, selected: v === value })));
  const read = async () => {
    const mine = ++asked;
    running = true; error = ''; out = null; show();
    const request = { scene, settings, kind: set.kind, detectors: [...set.dets], detector: set.bhd, cutoff: set.cutoff, without_polarisers: set.bare && scene.components.some(c => c.type === 'polarizer') };
    try {
      const r = await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }), d = await r.json();
      if (mine !== asked) return;
      if (!r.ok) throw new Error(d.error);
      out = d;
    } catch (e) { if (mine !== asked) return; error = e instanceof TypeError ? 'The engine is not answering. Is server.py still running?' : e.message; }
    running = false; show();
  };
  const show = () => { const el = panel.querySelector('#stateOut'); if (el) el.replaceChildren(...results()); };
  panel.replaceChildren(h('div', { className: 'controls' },
    select('Kind of state', [['polarisation', 'Polarisation of photons'], ['homodyne', 'Photon numbers (homodyne)']].filter(([k]) => k === 'homodyne' ? bhds.length : spads.length), set.kind, v => { set.kind = v; }),
    set.kind === 'polarisation' ? [
      h('div', { className: 'checks' }, spads.map(c => h('label', {}, h('input', { type: 'checkbox', checked: set.dets.has(c.id), onchange: e => { e.target.checked ? set.dets.add(c.id) : set.dets.delete(c.id); again(); } }), ` ${nameOf(c.id)}`))),
      scene.components.some(c => c.type === 'polarizer') && h('label', {}, h('input', { type: 'checkbox', checked: set.bare, onchange: e => { set.bare = e.target.checked; again(); } }), ' Take the polarisers out first'),
    ] : [
      select('Homodyne detector', bhds.map(c => [c.id, nameOf(c.id)]), set.bhd, v => { set.bhd = v; }),
      h('label', { className: 'muted' }, 'Photon-number cutoff ', h('input', { type: 'number', min: 2, max: 60, value: set.cutoff, style: 'width:70px', onchange: e => { const v = e.target.valueAsNumber; if (v >= 2 && v <= 60) { set.cutoff = Math.round(v); again(); } } })),
    ],
    h('button', { className: 'main', textContent: 'Read the state', disabled: running || (set.kind === 'polarisation' && (set.dets.size < 1 || set.dets.size > 4)), onclick: read })),
  h('div', { className: 'cols state', id: 'stateOut' }));
  show();
}

export function checksTab(panel, result, bundle) {
  if (!bundle.checks) return panel.replaceChildren(note('Choose the Precision bundle to have other libraries work out parts of this bench a second time.'));
  const rows = result?.checks;
  if (!rows) return panel.replaceChildren(note('Checking…'));
  if (!rows.length) return panel.replaceChildren(note('Nothing on this bench has a second library to compare with. Slits, irises, fibres, pair crystals and two-mirror cavities do.'));
  const value = (v, unit) => v === null ? '–' : `${num(v)}${unit ? ` ${unit}` : ''}`;
  const apart = d => d === null ? '–' : d < 1e-6 ? 'under 0.0001 %' : `${Number((d * 100).toPrecision(2))} %`;
  panel.replaceChildren(h('table', { className: 'check' }, h('tr', {}, ['What', 'Compared', 'First', 'Second', 'Apart'].map(t => h('th', { textContent: t }))),
    rows.map(r => h('tr', {}, h('td', {}, r.check, r.note && h('small', { textContent: r.note, className: 'muted' })), h('td', { textContent: r.by }),
      h('td', { textContent: value(r.app ?? (r.by.includes(' and ') ? null : r.library), r.unit), className: 'n' }),
      h('td', { textContent: value(r.app === null && !r.by.includes(' and ') ? null : r.library, r.unit), className: 'n' }), h('td', { textContent: apart(r.difference), className: 'n' })))));
}
