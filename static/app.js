import { View, beamColor, readModels } from './view3d.js';
import { chart, si } from './plot.js';
import { h, bundlePicker } from './dom.js';
import { stateTab, checksTab, forgetState } from './states.js';
import { resultsTab, processingTab, labTab } from './more.js';
import { equationsPanel } from './equations.js';

const $ = id => document.getElementById(id);
const COLORS = ['#257de0', '#f47230', '#00b894'];

let cat, view, scene = { version: 2, mode: 'real', components: [], fibers: [] }, about = null;
let prefs = { bundle: 'standard', verify: false, eqs: false, animate: null }; // how to compute: belongs to the program, not to a setup
let settings = { coincidences: [], histogram: null, window_ns: 2, range_ns: 20 };
let sweepSet = { comp: '', param: '', start: 0, stop: 360, steps: 37, watch: [], noise: true, time: 1 };
let bell = { a: '', b: '', pair: '', time: 1 };
let result = null, selected = null, placing = null, fromPort = null, tab = 'Counts', job = null, sweepOut = null, bellOut = null;
const undo = [], redo = [];

const comp = id => scene.components.find(c => c.id === id);
const fiber = id => scene.fibers.find(f => f.id === id);
const spec = t => cat.components[t];
const nameOf = id => { const c = comp(id); if (c) return c.name || spec(c.type).label; const f = fiber(id); return f ? f.name || `${cat.fiber.label} ${scene.fibers.indexOf(f) + 1}` : id; };
const param = (o, k) => o.params[k] ?? (o.type ? spec(o.type) : cat.fiber).params[k].default;
const spads = () => scene.components.filter(c => c.type === 'spad');
const isDetector = c => spec(c.type).group === 'Detectors';
const clone = o => JSON.parse(JSON.stringify(o));
const copyId = base => { let i = 1; while (comp(base + i) || fiber(base + i)) i++; return base + i; };

// ------------------------------------------------------------ simulation
async function simulate(sc, st, signal) {
  const r = await fetch('/api/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene: sc, settings: { ...prefs, ...st } }), signal });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
}

let busy = false, again = false;
async function refresh() { // one request at a time; the newest state always wins
  if (busy) { again = true; return; }
  busy = true;
  const t = performance.now();
  $('panel').classList.add('stale');
  try {
    result = await simulate(scene, settings);
    const v = result.verify, off = v && v.max_relative_difference > 1e-6;
    $('status').textContent = `Solved in ${Math.round(performance.now() - t)} ms with ${result.computed_by.solve}${v ? `. ${v.solve} ${off ? 'DIFFERS by' : 'agrees to'} ${v.max_relative_difference.toExponential(0)}` : ''}`;
    $('status').className = off ? 'bad' : '';
    view.setBeams(result.beams);
    const w = [...result.warnings, ...result.hazards || []]; $('warn').hidden = !w.length; $('warn').textContent = w.join(' ');
  } catch (e) {
    $('status').textContent = e instanceof TypeError ? 'The engine is not answering. Is server.py still running?' : e.message; $('status').className = 'bad';
  }
  busy = false;
  if (!again) $('panel').classList.remove('stale');
  count(); readings(); equations();
  if (tab === 'Timing') drawHist();
  else if (tab === 'Checks') drawChecks();
  else if (tab === 'State' || tab === 'Processing' || tab === 'Lab clock') { /* read on demand */ }
  else if (tab === 'Results') { if (!['number', 'text'].includes(document.activeElement.type)) panel(); } // a ticked box must not freeze the results
  else if (tab !== 'Counts' && !job && !$('panel').contains(document.activeElement)) panel(); // lists of parts and detectors may have changed
  if (again) { again = false; refresh(); }
}

function poisson(m) {
  if (!(m > 0)) return 0;
  if (m > 200) return Math.max(0, Math.round(m + Math.sqrt(m) * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())));
  const L = Math.exp(-m); let k = 0, p = 1;
  do { k++; p *= Math.random(); } while (p > L);
  return k - 1;
}

// ------------------------------------------------------------ editing
let lastKey = null, lastTime = 0;
function edit(key, fn) { // key groups quick repeated edits, such as a slider drag, into one undo step
  const now = Date.now();
  if (!key || key !== lastKey || now - lastTime > 900) { undo.push(JSON.stringify([scene, settings])); if (undo.length > 200) undo.shift(); }
  lastKey = key; lastTime = now; redo.length = 0;
  fn(); changed();
}
function changed() {
  bar();
  const ids = new Set(spads().map(c => c.id));
  settings.coincidences = settings.coincidences.filter(g => g.every(i => ids.has(i)));
  if (settings.histogram && !settings.histogram.every(i => ids.has(i))) settings.histogram = null;
  scene.fibers = scene.fibers.filter(f => comp(f.a[0]) && comp(f.b[0]));
  view.sync(scene, cat.components);
  forgetState(); if (tab === 'State') panel();
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  try { localStorage.setItem('quantumlab', JSON.stringify({ scene, settings, about, sweepSet, bell })); } catch { /* storage full or blocked: only autosave is lost */ }
  refresh();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify([scene, settings])); [scene, settings] = JSON.parse(from.pop()); lastKey = null;
  if (!comp(selected) && !fiber(selected)) selected = null;
  changed(); select(selected); panel();
}
function load(d, keepHistory) {
  if (!Array.isArray(d?.scene?.components) || !Array.isArray(d.scene.fibers ?? [])) throw new Error('This file is not a QuantumLab bench setup');
  for (const c of d.scene.components) if (!cat.components[c.type] || !Array.isArray(c.pos) || c.pos.length !== 3) throw new Error(`This file has a component QuantumLab does not know: ${c.type}`);
  if (d.scene.version > 2) throw new Error('This setup was saved by a newer version of QuantumLab');
  if (!keepHistory) undo.push(JSON.stringify([scene, settings]));
  // a setup that says nothing about real or ideal keeps the current switch
  scene = clone({ version: 2, mode: d.scene.mode || scene.mode, components: d.scene.components, fibers: d.scene.fibers || [] });
  scene.components.forEach(c => { c.params ||= {}; c.yaw ||= 0; c.pitch ||= 0; }); scene.fibers.forEach(f => { f.params ||= {}; });
  settings = { coincidences: [], histogram: null, window_ns: 2, range_ns: 20, ...clone(d.settings || {}) };
  about = d.about || null; sweepOut = bellOut = null;
  sweepSet = { ...sweepSet, comp: '', param: '', watch: [], ...clone(d.sweepSet || d.sweep || {}) };
  bell = { a: '', b: '', pair: '', time: 1, ...(d.bell || {}) };
  view.clear(); changed(); view.home(); select(null); panel();
}

function start(type) {
  cancel();
  const s = spec(type), z = s.group === 'Fibre optics' && type !== 'collimator' ? 20 : 100;
  placing = { type, c: { id: copyId(type), type, name: null, pos: [0, 0, z], yaw: 0, pitch: 0, params: {} } };
  const n = scene.components.filter(c => c.type === type).length;
  placing.c.name = n ? `${s.label} ${n + 1}` : s.label;
  view.placing = true; hint(`Click on the table to place: ${s.label}. R turns it, Esc cancels.`); parts();
  view.renderer.domElement.focus();
}
function place(x, y, done) {
  if (!placing) return;
  const c = placing.c; c.pos[0] = x; c.pos[1] = y;
  if (!done) { view.sync({ components: [...scene.components, c], fibers: scene.fibers }, cat.components, c.id); return; }
  cancel(false); edit(null, () => scene.components.push(c)); select(c.id);
}
function cancel(sync = true) {
  const had = placing || fromPort; placing = fromPort = null; view.placing = false; hint(null); parts();
  if (had && sync) view.sync(scene, cat.components);
}
function port(id, i) {
  const used = scene.fibers.find(f => [f.a, f.b].some(e => e[0] === id && e[1] === i));
  if (used) return select(used.id);
  if (!fromPort) { fromPort = [id, i]; return hint(`Now click another fibre port to connect it to ${nameOf(id)}. Esc cancels.`); }
  if (fromPort[0] === id && fromPort[1] === i) return cancel();
  const f = { id: copyId('fibre'), a: fromPort, b: [id, i], params: {} };
  cancel(false); edit(null, () => scene.fibers.push(f)); select(f.id);
}
function remove() {
  if (!selected) return;
  const id = selected; select(null);
  edit(null, () => { scene.components = scene.components.filter(c => c.id !== id); scene.fibers = scene.fibers.filter(f => f.id !== id && f.a[0] !== id && f.b[0] !== id); });
}
function duplicate() {
  const c = comp(selected); if (!c) return;
  const d = { ...clone(c), id: copyId(c.type), name: `${nameOf(c.id)} copy`, pos: [c.pos[0], c.pos[1] - 50, c.pos[2]] };
  edit(null, () => scene.components.push(d)); select(d.id);
}
const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
function turn(d) {
  if (placing) { placing.c.yaw = wrap(placing.c.yaw + d); view.sync({ components: [...scene.components, placing.c], fibers: scene.fibers }, cat.components, placing.c.id); return; }
  const c = comp(selected); if (c) { edit('turn' + c.id, () => { c.yaw = wrap(c.yaw + d); }); side(); }
}
function hint(t) { $('hint').hidden = !t; $('hint').textContent = t || ''; }

// ------------------------------------------------------------ parts list
let query = '';
function parts() {
  const list = $('parts').querySelector('div') || $('parts').appendChild(h('div'));
  const groups = {};
  for (const [t, s] of Object.entries(cat.components)) if (!query || `${s.label} ${s.group}`.toLowerCase().includes(query)) (groups[s.group] ||= []).push([t, s]);
  list.replaceChildren(...Object.entries(groups).flatMap(([g, items]) => [h('h3', { textContent: g }), ...items.map(([t, s]) => h('button', { textContent: s.label, className: placing?.type === t ? 'on' : '', onclick: () => start(t) }))]),
    Object.keys(groups).length ? '' : h('p', { className: 'muted', textContent: 'No component has that name.' }));
}

// ------------------------------------------------------------ properties
function select(id) { selected = id; view.select(id); side(); if (id && showEqs()) eqs.show(id); }

let eqs;
const showEqs = () => prefs.eqs || scene.mode === 'theory'; // theory mode is about the equations
function equations() {
  const on = showEqs();
  document.body.classList.toggle('eqs', on); $('eqs').hidden = !on;
  $('eqs-on').setAttribute('aria-pressed', String(on)); $('eqs-on').disabled = scene.mode === 'theory';
  if (on) eqs.update(clone(scene), result); else eqs.clear();
}

const modeOf = o => scene.mode === 'theory' ? 'theory' : o.mode || scene.mode;
function fields(o, specs) {
  const out = h('div', { className: 'fields' });
  for (const [k, s] of Object.entries(specs)) {
    const id = `p-${k}`, set = v => edit(`${o.id}.${k}`, () => { o.params[k] = v; });
    const off = modeOf(o) !== 'real' && 'ideal' in s; // your value is kept for when the part is real again
    const why = () => off ? h('p', { className: 'muted wide', textContent: `Ideal mode uses ${s.ideal ?? '∞'}` }) : '';
    out.append(h('label', { htmlFor: id, textContent: s.label, className: s.options ? 'wide' : '' }));
    if (s.options) { out.append(h('select', { id, disabled: off, onchange: e => set(e.target.value) }, s.options.map(q => h('option', { value: q, textContent: q, selected: q === param(o, k) }))), why()); continue; }
    if (s.text) { out.append(h('input', { id, className: 'wide', value: param(o, k), disabled: off, onchange: e => set(e.target.value.trim()) }), why()); continue; }
    const num = h('input', { id, type: 'number', min: s.min, max: s.max, step: 'any', value: param(o, k), disabled: off });
    const slide = (s.max - s.min) / s.step <= 1000 && h('input', { type: 'range', min: s.min, max: s.max, step: s.step, value: param(o, k), disabled: off, 'aria-label': s.label });
    num.addEventListener('input', () => { const v = num.valueAsNumber; if (!isFinite(v)) return; const c = Math.min(Math.max(v, s.min), s.max); if (slide) slide.value = c; set(c); });
    num.addEventListener('change', () => { num.value = param(o, k); });
    num.addEventListener('keydown', e => { if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); const v = Math.min(Math.max((num.valueAsNumber || 0) + (e.key === 'ArrowUp' ? 1 : -1) * s.step * (e.shiftKey ? 10 : 1), s.min), s.max); num.value = Number(v.toPrecision(12)); num.dispatchEvent(new Event('input')); });
    if (slide) slide.addEventListener('input', () => { num.value = slide.value; set(slide.valueAsNumber); });
    out.append(num, h('span', { className: 'unit', textContent: s.unit }), slide || '', why());
  }
  return out;
}

const modeChoice = o => scene.mode === 'theory' ? '' : h('div', { className: 'row' }, h('span', { className: 'muted', textContent: 'This part' }), sel('Real or ideal for this part', [['', `Follows the switch (${scene.mode})`], ['real', 'Always real'], ['ideal', 'Always ideal']], o.mode || '',
  v => { edit(null, () => { if (v) o.mode = v; else delete o.mode; }); side(); }));

function formulaBlock(c) { // the light path to this detector, solved with SymPy
  const sources = scene.components.filter(q => q.type === 'laser' || q.type === 'emitter');
  if (!sources.length) return '';
  let source = sources[0].id;
  const out = h('div'), say = (t, cls = 'muted') => h('p', { textContent: t, className: cls });
  const solve = async () => {
    out.replaceChildren(say('Solving…'));
    try {
      const r = (await simulate(scene, { ...settings, fast: true, histogram: null, verify: false, formula: { source, detector: c.id } })).formula;
      const values = Object.entries(r.symbols).map(([k, v]) => `${k} = ${Number(v.toPrecision(5))}`).join(', ');
      out.replaceChildren(say('Fraction of the source’s light that arrives:'), h('pre', { textContent: r.intensity }), say(`= ${Number(r.value.toPrecision(6))}${values ? ` with ${values}` : ''}`));
    } catch (e) { out.replaceChildren(say(e.message, 'warn')); }
  };
  return h('div', {}, h('div', { className: 'row' }, sources.length > 1 ? sel('Source for the formula', sources.map(q => [q.id, nameOf(q.id)]), source, v => { source = v; out.replaceChildren(); }) : '', h('button', { textContent: 'Show the formula', onclick: solve })), out);
}

function side() {
  const el = $('side'), c = comp(selected), f = fiber(selected);
  if (c) {
    const s = spec(c.type), axis = (label, get, set) => h('label', {}, label, h('input', { type: 'number', step: 'any', value: Number(get().toFixed(4)), oninput: e => { const v = e.target.valueAsNumber; if (isFinite(v)) edit(c.id + label, () => set(v)); } }));
    el.replaceChildren(
      h('div', {}, h('input', { className: 'name', value: nameOf(c.id), 'aria-label': 'Name', maxLength: 60, onchange: e => { edit(null, () => { c.name = e.target.value.trim() || s.label; }); panel(); } }), h('p', { className: 'muted', textContent: s.label })),
      h('div', { id: 'reading' }),
      c.type === 'spad' || c.type === 'powermeter' ? formulaBlock(c) : '',
      modeChoice(c),
      s.typical ? sel('Typical part', [['', 'Set to a typical part…'], ...Object.keys(s.typical).map(k => [k, `${k} (typical values)`])], '', v => { if (v) { edit(null, () => Object.assign(c.params, s.typical[v])); side(); } }) : '',
      fields(c, s.params),
      h('div', { className: 'xyz' }, ...['X mm', 'Y mm', 'Height mm'].map((l, i) => axis(l, () => c.pos[i], v => { c.pos[i] = i === 2 ? Math.max(v, 8) : v; })), axis('Turn °', () => c.yaw, v => { c.yaw = v; }), axis('Tilt °', () => c.pitch, v => { c.pitch = v; })),
      h('div', { className: 'row' }, h('button', { textContent: 'Turn 45°', title: 'R', onclick: () => turn(45) }), h('button', { textContent: 'Duplicate', title: 'D', onclick: duplicate }), h('button', { textContent: 'Delete', title: 'Del', onclick: remove })),
      s.ports ? h('p', { className: 'muted', textContent: 'To connect a fibre, click a brass port in the 3D view, then click the port it should go to.' }) : '');
  } else if (f) {
    el.replaceChildren(h('div', {}, h('h2', { textContent: nameOf(f.id) }), h('p', { className: 'muted', textContent: `${nameOf(f.a[0])} to ${nameOf(f.b[0])}` })), h('div', { id: 'reading' }), modeChoice(f), fields(f, cat.fiber.params), h('div', { className: 'row' }, h('button', { textContent: 'Delete', onclick: remove })));
  } else {
    el.replaceChildren(
      about ? h('div', {}, h('h2', { textContent: about.title }), h('p', { textContent: about.text, style: 'margin-top:6px' })) : h('div', {}, h('h2', { textContent: 'Your own setup' }), h('p', { textContent: 'Pick a component on the left and click a hole on the table. Beams appear as soon as there is a source.', style: 'margin-top:6px' })),
      about?.sweep ? h('div', { className: 'row' }, h('button', { className: 'main', textContent: 'Run the sweep', onclick: () => { tab = 'Sweep'; panel(); runSweep(); } })) : '',
      h('div', { className: 'muted' }, h('p', { textContent: 'Drag a component to move it, or drag empty space to look around. Right-drag pans and the wheel zooms.' }), h('p', { textContent: 'Keys: R turn, W move, E rotate, D duplicate, Del delete, arrows nudge, F fit view, L lights.', style: 'margin-top:8px' })));
  }
  readings();
}

// ------------------------------------------------------------ live readings
let sample = {}, camTimer = null, camMode = 'average', camHits = null;
function count() { // draw one set of detector counts for the chosen counting time
  if (!result) return;
  const T = settings.time ?? 1, live = settings.noise !== false; sample = {};
  const draw = r => live ? poisson(r * T) / T : r;
  for (const [id, d] of Object.entries(result.detectors)) if (d.rate !== undefined) sample[id] = draw(d.rate);
  result.coincidences.forEach(c => { sample[c.ids.join('+')] = draw(c.rate); });
  const label = scene.components.filter(isDetector).map(c => {
    const d = result.detectors[c.id]; if (!d) return null;
    return { id: c.id, bad: d.saturated, lines: [nameOf(c.id), reading(c, d)] };
  }).filter(Boolean);
  view.setLabels(label);
  if (tab === 'Counts') counts();
}
function reading(c, d) {
  if (c.type === 'spad') return si(sample[c.id] ?? d.rate, '/s');
  if (c.type === 'bhd') return d.noise_db === null ? 'no oscillator' : `${d.noise_db.toFixed(2)} dB`;
  if (c.type === 'polarimeter') return d.stokes ? `${Math.round(d.dop * 100)} % polarised` : 'no light';
  return si(d.power_w, 'W');
}

function readings() { // the selected detector's own display, in the side panel
  clearInterval(camTimer);
  const el = $('reading'); if (!el || !result) return;
  const c = comp(selected), d = c && result.detectors[c.id];
  if (!c) { const b = result.fibers?.[selected]; el.replaceChildren(h('p', { textContent: b ? `Carries ${si(b.flux, '')} photons/s at ${b.nm.toFixed(1)} nm` : 'No light in this fibre' })); return; }
  if (!d) { el.replaceChildren(); return; }
  const kids = [];
  if (c.type === 'spad') kids.push(h('div', { className: 'big', textContent: si(d.rate, 'counts/s') }), h('p', { className: 'muted', textContent: `${si(d.photon_flux, 'photons/s')} arriving` }), d.saturated ? h('p', { className: 'warn', textContent: 'Overloaded: the detector is still recovering when the next photon comes. Dim the light or add a filter.' }) : '');
  if (c.type === 'powermeter') kids.push(h('div', { className: 'big', textContent: si(d.power_w, 'W', 4) }), h('p', { className: 'muted', textContent: si(d.photon_flux, 'photons/s') }));
  if (c.type === 'polarimeter' && d.stokes) kids.push(h('div', { className: 'big', textContent: `${(d.dop * 100).toFixed(1)} % polarised` }), h('table', {}, ...[['S₁  H or V', d.stokes[1]], ['S₂  +45° or −45°', d.stokes[2]], ['S₃  circular', d.stokes[3]]].map(([l, v]) => h('tr', {}, h('td', { textContent: l }), h('td', { className: 'n', textContent: v.toFixed(3) })))));
  if (c.type === 'bhd') {
    kids.push(h('div', { className: 'big', textContent: d.noise_db === null ? 'No oscillator light' : `${d.noise_db.toFixed(2)} dB` }), h('p', { className: 'muted', textContent: `Noise relative to the shot-noise level. Diodes see ${d.power_w.map(p => si(p, 'W')).join(' and ')}.` }));
    if (d.spectrum) kids.push(h('div', { className: 'plot', id: 'mini' }));
  }
  if (c.type === 'spectrometer') { kids.push(d.spectrum.length ? h('div', { className: 'plot', id: 'mini' }) : h('p', { textContent: 'No light' }), ...d.spectrum.map(q => h('p', { className: 'muted', textContent: `${(q.kind === 'line' ? q.nm : q.nm[q.s.indexOf(Math.max(...q.s))]).toFixed(3)} nm, ${si(q.flux, 'photons/s')}` }))); }
  if (c.type === 'camera') kids.push(h('canvas', { className: 'cam', id: 'cam', width: d.camera.size, height: d.camera.size }), h('div', { className: 'row' }, ...[['average', 'Average'], ['photons', 'Photon by photon']].map(([m, t]) => h('button', { textContent: t, 'aria-pressed': String(camMode === m), onclick: () => { camMode = m; readings(); } }))), h('p', { className: 'muted', textContent: `${si(d.camera.rate, 'photons/s')} on ${d.camera.width_mm} mm` }));
  el.replaceChildren(...kids.filter(Boolean));
  if (c.type === 'bhd' && d.spectrum) chart($('mini'), [{ name: 'noise', color: COLORS[0], x: d.spectrum.mhz.map(Math.log10), y: d.spectrum.db }], { xLabel: 'log₁₀ frequency (MHz)', yLabel: 'Noise', zero: true, fmt: v => `${Number(v.toFixed(2))} dB` });
  if (c.type === 'spectrometer' && d.spectrum.length) {
    const top = [...d.spectrum].sort((a, b) => b.flux - a.flux).slice(0, 3), span = top.flatMap(q => q.nm), w = Math.max((Math.max(...span) - Math.min(...span)) * 0.02, 0.05);
    chart($('mini'), top.map((q, i) => q.kind === 'line' ? { name: 'laser line', color: COLORS[i], x: [q.nm - w, q.nm - w / 50, q.nm, q.nm + w / 50, q.nm + w], y: [0, 0, 1, 0, 0] } : { name: 'band', color: COLORS[i], x: q.nm, y: q.s, area: true }), { xLabel: 'wavelength (nm)', yLabel: 'Relative intensity', fmt: v => String(Number(v.toFixed(2))) });
  }
  if (c.type === 'camera') camera(d.camera, c.id);
}

function camera(d, id) {
  const cv = $('cam'), g = cv.getContext('2d'), im = g.createImageData(d.size, d.size), b = result.beams.filter(q => q.nm).sort((p, q) => q.flux - p.flux)[0], col = beamColor(b ? b.nm : 633).getRGB({}, 'srgb');
  const paintPx = f => { for (let i = 0; i < d.image.length; i++) { const r = Math.floor(i / d.size), v = f((d.size - 1 - r) * d.size + (d.size - 1 - i % d.size)), hot = Math.max(0, v - 0.75) * 2; im.data.set([255 * Math.min(1, col.r * v + hot), 255 * Math.min(1, col.g * v + hot), 255 * Math.min(1, col.b * v + hot), 255], i * 4); } g.putImageData(im, 0, 0); };
  if (camMode === 'average' || !d.rate) return paintPx(i => Math.sqrt(d.image[i]));
  const cdf = []; let t = 0; for (const v of d.image) cdf.push(t += v);
  camHits = new Uint32Array(d.image.length);
  camTimer = setInterval(() => { // real photon rate, capped so the pattern stays watchable
    const n = Math.min(poisson(d.rate / 12), 1500); let max = 1;
    for (let k = 0; k < n; k++) { const u = Math.random() * t; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (cdf[m] < u) lo = m + 1; else hi = m; } camHits[lo]++; }
    for (const v of camHits) if (v > max) max = v;
    paintPx(i => camHits[i] ? 0.35 + 0.65 * camHits[i] / max : 0);
  }, 83);
}

// ------------------------------------------------------------ instrument panel
const extras = () => ({ scene, settings: { ...prefs, ...settings }, result, nameOf, download, redraw: () => panel(), sweep: () => sweepOut?.x.length ? sweepOut : null,
  setting: (k, v) => { edit('set' + k, () => { settings[k] = v; }); panel(); }, fail: m => { $('status').textContent = m; $('status').className = 'bad'; } });
const TABS = { Counts: counts, Timing: timing, Sweep: sweep, 'Bell test': bellTest, State: () => stateTab($('panel'), { scene, settings: { ...prefs, ...settings }, nameOf }),
  Results: () => resultsTab($('panel'), extras()), Processing: () => processingTab($('panel'), extras()), 'Lab clock': () => labTab($('panel'), extras()), Checks: drawChecks };
function drawChecks() { checksTab($('panel'), result, cat.bundles[prefs.bundle]); }
function panel() {
  $('tabs').replaceChildren(...Object.keys(TABS).map(t => h('button', { textContent: t, role: 'tab', 'aria-selected': String(t === tab), onclick: () => { tab = t; panel(); } })));
  $('panel').replaceChildren(); TABS[tab]();
}
const pairName = g => g.map(nameOf).join(' + ');
const numIn = (label, value, set, extra = {}) => h('input', { type: 'number', step: 'any', value, 'aria-label': label, onchange: e => { if (isFinite(e.target.valueAsNumber)) set(e.target.valueAsNumber); }, ...extra });
const sel = (label, options, value, set) => h('select', { 'aria-label': label, onchange: e => set(e.target.value) }, ...options.map(([v, t]) => h('option', { value: v, textContent: t, selected: v === value })));
const line = (label, ...kids) => h('div', { className: 'pair' }, h('span', { textContent: label }), ...kids);
const setting = (k, v) => { edit('set' + k, () => { settings[k] = v; }); };

let picks = new Set();
function counts() {
  const p = $('panel'); if (p.contains(document.activeElement) && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) { fillCounts(); return; }
  const list = spads();
  picks = new Set([...picks].filter(i => comp(i)));
  const add = h('button', { textContent: 'Count together', disabled: picks.size < 2 || picks.size > 4, onclick: () => { const g = list.map(c => c.id).filter(i => picks.has(i)); picks.clear(); edit(null, () => { settings.coincidences.push(g); settings.histogram ||= g.slice(0, 2); }); p.replaceChildren(); counts(); } });
  p.replaceChildren(
    h('div', { className: 'controls' },
      line('Count for', sel('Counting time', [['0.1', '0.1 s'], ['1', '1 s'], ['10', '10 s'], ['100', '100 s']], String(settings.time ?? 1), v => { settings.time = Number(v); count(); })),
      line('Window', h('div', { className: 'row' }, numIn('Coincidence window', settings.window_ns, v => setting('window_ns', Math.max(v, 1e-6)), { style: 'width:80px' }), 'ns')),
      h('label', {}, h('input', { type: 'checkbox', checked: settings.noise !== false, onchange: e => { settings.noise = e.target.checked; count(); } }), ' Show counting noise'),
      list.length > 1 ? h('h3', { textContent: 'New coincidence counter' }) : h('p', { className: 'muted', textContent: 'Place two or more single-photon detectors to count coincidences.' }),
      list.length > 1 ? h('div', { className: 'checks' }, ...list.map(c => h('label', {}, h('input', { type: 'checkbox', checked: picks.has(c.id), onchange: e => { e.target.checked ? picks.add(c.id) : picks.delete(c.id); add.disabled = picks.size < 2 || picks.size > 4; } }), ` ${nameOf(c.id)}`))) : '',
      list.length > 1 ? add : ''),
    h('div', { className: 'cols' }, h('table', { id: 't1' }), h('table', { id: 't2' })));
  fillCounts();
}
function fillCounts() {
  if (!result || !$('t1')) return;
  const td = (t, n) => h('td', { textContent: t, className: n ? 'n' : '' }), dets = scene.components.filter(c => isDetector(c) && result.detectors[c.id]);
  $('t1').replaceChildren(h('tr', {}, h('th', { textContent: 'Detector' }), h('th', { className: 'n', textContent: 'Reading' })), ...dets.map(c => h('tr', {}, td(nameOf(c.id)), td(reading(c, result.detectors[c.id]), 1))));
  if (!dets.length) $('t1').replaceChildren(h('tr', {}, h('td', { className: 'muted', textContent: 'No detectors on the table yet.' })));
  const T = settings.time ?? 1, f3 = v => v === null || v === undefined ? '–' : v < 0.001 && v > 0 ? v.toExponential(1) : String(Number(v.toPrecision(4)));
  $('t2').replaceChildren(...(result.coincidences.length ? [h('tr', {}, ...[['Coincidences', 0], ['Rate', 1], [`In ${T} s`, 1], ['By chance', 1], ['g²(0)', 1], ['', 0]].map(([t, n]) => h('th', { textContent: t, className: n ? 'n' : '' }))),
    ...result.coincidences.map((c, i) => { const s = sample[c.ids.join('+')]; return h('tr', {}, td(pairName(c.ids)), td(si(s, '/s'), 1), td(si(Math.round(s * T)), 1), td(si(c.accidental, '/s'), 1),
      td(c.ids.length === 3 && c.heralded_g2 != null ? `${f3(c.heralded_g2)} heralded` : f3(c.g2), 1), h('td', {}, h('button', { textContent: 'Remove', 'aria-label': `Remove ${pairName(c.ids)}`, onclick: () => { edit(null, () => { settings.coincidences = settings.coincidences.filter(g => g.join() !== c.ids.join()); }); } }))); })] : []));
}
setInterval(() => { if (result && settings.noise !== false && !document.hidden) count(); }, 1000);

function timing() {
  const list = spads().map(c => [c.id, nameOf(c.id)]), p = $('panel');
  if (list.length < 2) return p.replaceChildren(h('p', { textContent: 'Place two single-photon detectors to see how much later one clicks than the other.' }));
  const cur = settings.histogram || [list[0][0], list[1][0]];
  if (!settings.histogram) { settings.histogram = cur; refresh(); }
  const set = (i, v) => { const n = [...settings.histogram]; if (n[1 - i] === v) n[1 - i] = n[i]; n[i] = v; edit(null, () => { settings.histogram = n; }); panel(); };
  p.replaceChildren(h('div', { className: 'controls' }, line('Start', sel('Start detector', list, cur[0], v => set(0, v))), line('Stop', sel('Stop detector', list, cur[1], v => set(1, v))),
    line('Range', h('div', { className: 'row' }, '±', numIn('Time range', settings.range_ns, v => setting('range_ns', Math.min(Math.max(v, 0.01), 1e5)), { style: 'width:80px' }), 'ns')),
    line('Count for', sel('Counting time', [['1', '1 s'], ['10', '10 s'], ['100', '100 s'], ['1000', '1000 s']], String(settings.htime ?? 10), v => { settings.htime = Number(v); drawHist(); })),
    h('label', {}, h('input', { type: 'checkbox', checked: !settings.raw_delay, onchange: e => setting('raw_delay', !e.target.checked) }), ' Cancel the difference in path length'), h('p', { className: 'muted', id: 'hnote' })),
    h('div', { className: 'charts' }, h('figure', {}, h('figcaption', { textContent: 'Coincidences per time bin' }), h('div', { className: 'plot', id: 'hist' }))));
  drawHist();
}
function drawHist() {
  const q = result?.histogram, el = $('hist'); if (!el || !q) return;
  const T = settings.htime ?? 10, y = q.rate.map(r => settings.noise !== false ? poisson(r * T) : r * T);
  chart(el, [{ name: 'counts', color: COLORS[0], x: q.t_ns, y, area: true }], { xLabel: 'stop minus start (ns)', xUnit: 'ns', yLabel: 'Counts' });
  $('hnote').textContent = settings.raw_delay ? 'The peak sits at the real delay between the two paths.' : `Cancelled a path difference of ${q.centre_ns.toFixed(3)} ns.`;
}

// ------------------------------------------------------------ sweeps
function outputs() {
  const o = [];
  for (const c of scene.components.filter(isDetector)) {
    if (c.type === 'spad') o.push({ id: c.id, name: nameOf(c.id), kind: 'Single counts', unit: '/s', get: r => r.detectors[c.id].rate, counts: true });
    else if (c.type === 'bhd') o.push({ id: c.id, name: nameOf(c.id), kind: 'Noise', unit: 'dB', get: r => r.detectors[c.id].noise_db ?? NaN });
    else if (c.type === 'polarimeter') [1, 2, 3].forEach(i => o.push({ id: `${c.id}.S${i}`, name: `${nameOf(c.id)} S${i}`, kind: 'Stokes parameters', unit: '', get: r => r.detectors[c.id].stokes?.[i] ?? NaN }));
    else o.push({ id: c.id, name: nameOf(c.id), kind: 'Power', unit: 'W', get: r => r.detectors[c.id].power_w });
  }
  for (const g of settings.coincidences) o.push({ id: g.join('+'), name: pairName(g), kind: 'Coincidences', unit: '/s', counts: true, get: r => r.coincidences.find(c => c.ids.join() === g.join())?.rate ?? NaN });
  return o;
}
function sweep() {
  const things = [...scene.components.filter(c => Object.values(spec(c.type).params).some(s => !s.options && !s.text)).map(c => [c.id, nameOf(c.id)]), ...scene.fibers.map(f => [f.id, nameOf(f.id)])], p = $('panel');
  if (!things.length) return p.replaceChildren(h('p', { textContent: 'Place some components first. A sweep then steps one of their settings and records the detectors.' }));
  const s = sweepSet; if (!things.some(([i]) => i === s.comp)) { s.comp = things[0][0]; s.param = ''; }
  const o = comp(s.comp) || fiber(s.comp), ps = Object.entries((o.type ? spec(o.type) : cat.fiber).params).filter(([, q]) => !q.options && !q.text).map(([k, q]) => [k, q.label]);
  if (comp(s.comp)) ps.push(['@yaw', 'Turn'], ['@x', 'X position'], ['@y', 'Y position']);
  if (!ps.some(([k]) => k === s.param)) s.param = ps[0][0];
  const out = outputs(); s.watch = s.watch.filter(w => out.some(q => q.id === w)); if (!s.watch.length && out.length) s.watch = [out.at(-1).id];
  p.replaceChildren(h('div', { className: 'controls' }, line('Component', sel('Component to sweep', things, s.comp, v => { s.comp = v; s.param = ''; panel(); })), line('Setting', sel('Setting to sweep', ps, s.param, v => { s.param = v; panel(); })),
    h('div', { className: 'trio' }, ...[['From', 'start'], ['To', 'stop'], ['Points', 'steps']].map(([l, k]) => h('label', { className: 'muted' }, l, numIn(l, s[k], v => { s[k] = k === 'steps' ? Math.min(Math.max(Math.round(v), 2), 2000) : v; })))),
    h('div', { className: 'checks' }, ...out.map(q => h('label', {}, h('input', { type: 'checkbox', checked: s.watch.includes(q.id), onchange: e => { s.watch = e.target.checked ? [...s.watch, q.id] : s.watch.filter(w => w !== q.id); } }), ` ${q.name}`))),
    h('label', {}, h('input', { type: 'checkbox', checked: !!s.compare, onchange: e => { s.compare = e.target.checked; } }), ' Compare real and ideal'),
    h('div', { className: 'row' }, h('button', { className: 'main', id: 'go', textContent: job ? 'Stop' : 'Run sweep', disabled: !out.length, onclick: () => job ? job.abort() : runSweep() }), h('button', { id: 'csv', textContent: 'Save CSV', disabled: !sweepOut, onclick: saveCsv }))),
    h('div', { className: 'charts', id: 'sweepOut' }, h('p', { className: 'muted', textContent: out.length ? 'The curve appears here as the sweep runs.' : 'Add a detector to have something to record.' })));
  drawSweep();
}
function put(sc, id, key, v) {
  const o = sc.components.find(c => c.id === id) || sc.fibers.find(f => f.id === id);
  if (key === '@yaw') o.yaw = v; else if (key === '@x') o.pos[0] = v; else if (key === '@y') o.pos[1] = v; else o.params[key] = v;
}
async function runSweep() {
  sweep(); if (job) return;
  const s = sweepSet, watch = outputs().filter(q => s.watch.includes(q.id)); if (!watch.length) return;
  const st = { ...clone(settings), fast: true, histogram: null, verify: false }, o = comp(s.comp) || fiber(s.comp), ps = (o.type ? spec(o.type) : cat.fiber).params[s.param];
  const modes = s.compare ? ['real', 'ideal'] : [null];
  const scenes = modes.map(m => { // comparing means the whole bench in one mode, then the other
    const sc = clone(scene);
    if (m) { sc.mode = m; [...sc.components, ...sc.fibers].forEach(q => delete q.mode); }
    return sc;
  });
  const label = s.param[0] === '@' ? { '@yaw': 'Turn (°)', '@x': 'X (mm)', '@y': 'Y (mm)' }[s.param] : `${ps.label}${ps.unit ? ` (${ps.unit})` : ''}`;
  job = new AbortController(); const T = settings.time ?? 1, noisy = settings.noise !== false;
  const mine = sweepOut = { x: [], label: `${nameOf(s.comp)}: ${label}`, series: watch.flatMap(q => modes.map(m => ({ name: m ? `${q.name}, ${m}` : q.name, kind: m ? `${q.kind}, ${q.name}` : q.kind, unit: q.unit, y: [], dots: q.counts && noisy ? [] : null }))) };
  $('go').textContent = 'Stop';
  try {
    for (let i = 0; i < s.steps; i++) {
      const v = s.start + (s.stop - s.start) * i / (s.steps - 1), ys = [];
      for (const sc of scenes) { put(sc, s.comp, s.param, v); ys.push(await simulate(sc, st, job.signal)); }
      mine.x.push(v);
      watch.forEach((q, k) => ys.forEach((r, j) => { const y = q.get(r), curve = mine.series[k * modes.length + j]; curve.y.push(y); curve.dots?.push(poisson(y * T) / T); }));
      if (sweepOut === mine && (i % 4 === 3 || i === s.steps - 1)) drawSweep();
    }
  } catch (e) { if (e.name !== 'AbortError') { $('status').textContent = e.message; $('status').className = 'bad'; } }
  job = null; if (sweepOut === mine) drawSweep(); if ($('go')) $('go').textContent = 'Run sweep';
}
function drawSweep() {
  const el = $('sweepOut'); if (!el || !sweepOut?.x.length) return;
  $('csv').disabled = false;
  const kinds = {}; sweepOut.series.forEach(q => (kinds[q.kind] ||= []).push(q)); // one chart per quantity, never two scales on one axis
  const figs = Object.entries(kinds).map(([k, list]) => {
    const cap = h('figcaption', {}, h('span', { textContent: k })), plot = h('div', { className: 'plot' });
    list.slice(0, 3).forEach((q, i) => { const lo = Math.min(...q.y), hi = Math.max(...q.y); cap.append(h('span', { className: 'muted' }, h('i', { style: `background:${COLORS[i]}` }), k === 'Noise' ? `${q.name}: ${lo.toFixed(2)} to ${hi.toFixed(2)} dB` : lo >= 0 && hi > 0 ? `${q.name}: visibility ${((hi - lo) / (hi + lo) * 100).toFixed(1)} %` : q.name)); });
    if (list.length > 3) cap.append(h('span', { className: 'muted', textContent: 'First three shown, all are in the CSV.' }));
    return { fig: h('figure', {}, cap, plot), plot, list };
  });
  el.replaceChildren(...figs.map(f => f.fig));
  figs.forEach(({ plot, list }) => chart(plot, list.slice(0, 3).map((q, i) => ({ name: q.name, color: COLORS[i], x: sweepOut.x, y: q.y, dots: q.dots })), { xLabel: sweepOut.label, yLabel: list[0].kind, unit: list[0].unit, ...(list[0].unit === 'dB' && { fmt: v => `${Number(v.toFixed(2))} dB` }) }));
}
function download(name, text, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function saveCsv() {
  const q = t => `"${String(t).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`, s = sweepOut.series;
  download('sweep.csv', [[q(sweepOut.label), ...s.flatMap(c => [q(`${c.name} (${c.unit})`), ...(c.dots ? [q(`${c.name} counted (${c.unit})`)] : [])])].join(','), ...sweepOut.x.map((x, i) => [x, ...s.flatMap(c => c.dots ? [c.y[i], c.dots[i]] : [c.y[i]])].join(','))].join('\r\n'), 'text/csv');
}

// ------------------------------------------------------------ Bell test (CHSH)
function bellTest() {
  const an = ['polarizer', 'hwp'].flatMap(t => scene.components.filter(c => c.type === t)).map(c => [c.id, nameOf(c.id)]), pairs = settings.coincidences.filter(g => g.length === 2).map(g => [g.join('+'), pairName(g)]), p = $('panel');
  if (an.length < 2 || !pairs.length) return p.replaceChildren(h('p', { textContent: 'A Bell test needs a polariser or half-wave plate in front of each of two detectors, and a coincidence counter on both.' }));
  if (!an.some(([i]) => i === bell.a)) bell.a = an[0][0];
  if (!an.some(([i]) => i === bell.b) || bell.b === bell.a) bell.b = an.find(([i]) => i !== bell.a)[0];
  if (!pairs.some(([i]) => i === bell.pair)) bell.pair = pairs[0][0];
  const o = bellOut;
  p.replaceChildren(h('div', { className: 'controls' }, line('Analyser A', sel('Analyser A', an, bell.a, v => { bell.a = v; panel(); })), line('Analyser B', sel('Analyser B', an, bell.b, v => { bell.b = v; panel(); })), line('Counter', sel('Coincidence counter', pairs, bell.pair, v => { bell.pair = v; })),
    line('Per setting', sel('Counting time', [['1', '1 s'], ['10', '10 s'], ['100', '100 s']], String(bell.time), v => { bell.time = Number(v); })),
    h('button', { className: 'main', id: 'bgo', textContent: job ? 'Stop' : 'Run Bell test', onclick: () => job ? job.abort() : runBell() }), h('progress', { id: 'bprog', max: 32, value: 0, hidden: !job })),
    h('div', { className: 'cols' }, o ? h('div', {}, h('div', { className: 'big', textContent: `S = ${o.S.toFixed(3)} ± ${o.err.toFixed(3)}` }),
      h('p', { textContent: o.S - 3 * o.err > 2 ? `Above 2 by ${((o.S - 2) / o.err).toFixed(0)} standard deviations. No local hidden-variable model can produce these counts.` : 'Not clearly above 2. A local hidden-variable model could still explain these counts.' }),
      h('p', { className: 'muted', textContent: `Quantum mechanics allows at most 2√2 ≈ 2.828. Exact value for this setup: ${o.exact.toFixed(3)}.`, style: 'margin-top:8px' })) : h('p', { textContent: 'Measures coincidences at 16 pairs of analyser angles and combines them into the CHSH value S. Both rotation senses of B are tried, and the larger S is shown.' }),
      o ? h('table', {}, h('tr', {}, ...['A', 'B', 'Correlation E'].map((t, i) => h('th', { textContent: t, className: 'n' }))), ...o.E.map(e => h('tr', {}, h('td', { className: 'n', textContent: `${e.a}°` }), h('td', { className: 'n', textContent: `${e.b}°` }), h('td', { className: 'n', textContent: `${e.E.toFixed(3)} ± ${e.err.toFixed(3)}` })))) : ''));
}
async function runBell() {
  if (job) return; job = new AbortController(); bellTest();
  const sc = clone(scene), st = { ...clone(settings), fast: true, histogram: null, verify: false }, k = id => comp(id).type === 'hwp' ? 0.5 : 1, ka = k(bell.a), kb = k(bell.b), ids = bell.pair, T = bell.time; let n = 0, best = null;
  const corr = async (a, b) => {
    const c = [], x = [];
    for (const [i, j] of [[0, 0], [90, 90], [0, 90], [90, 0]]) {
      put(sc, bell.a, 'angle_deg', (a + i) * ka); put(sc, bell.b, 'angle_deg', (b + j) * kb);
      const r = await simulate(sc, st, job.signal); x.push(r.coincidences.find(q => q.ids.join('+') === ids).rate); c.push(poisson(x.at(-1) * T)); if ($('bprog')) $('bprog').value = ++n;
    }
    const E = v => { const t = v[0] + v[1] + v[2] + v[3]; return t ? (v[0] + v[1] - v[2] - v[3]) / t : 0; }, N = c.reduce((p, q) => p + q, 0);
    return { a, b, E: E(c), exact: E(x), err: N ? Math.sqrt(Math.max(1 - E(c) ** 2, 1 / N) / N) : 1 };
  };
  try {
    for (const s of [1, -1]) {
      const e = [await corr(0, 22.5 * s), await corr(0, 67.5 * s), await corr(45, 22.5 * s), await corr(45, 67.5 * s)], S = f => Math.abs(f(e[0]) - f(e[1]) + f(e[2]) + f(e[3]));
      const o = { S: S(q => q.E), exact: S(q => q.exact), err: Math.hypot(...e.map(q => q.err)), E: e }; if (!best || o.exact > best.exact) best = o;
    }
    bellOut = best;
  } catch (e) { if (e.name !== 'AbortError') { $('status').textContent = e.message; $('status').className = 'bad'; } }
  job = null; if (tab === 'Bell test') bellTest();
}

// ------------------------------------------------------------ start
function hover(u, e) {
  const el = $('hover'); if (!u || placing) { el.hidden = true; return; }
  let t;
  if (u.beam) { const b = u.beam; t = `${{ laser: 'Laser beam', pairs: 'Photon pairs', photon: 'Single photons', thermal: 'Thermal light' }[b.kind]}, ${b.nm.toFixed(1)} nm\n${si(b.flux, 'photons/s')}, radius ${b.w[0].toFixed(2)} to ${b.w[1].toFixed(2)} mm`; }
  else if (u.port !== undefined) t = `${nameOf(u.id)}\nFibre port ${u.port + 1}`;
  else if (u.id) t = nameOf(u.id);
  else { el.hidden = true; return; }
  el.textContent = t; el.hidden = false;
  const r = $('view').getBoundingClientRect(); el.style.left = `${Math.min(e.clientX - r.left + 14, r.width - el.offsetWidth - 6)}px`; el.style.top = `${Math.min(e.clientY - r.top + 14, r.height - el.offsetHeight - 6)}px`;
}
function gizmo(m) { view.mode(m); $('g-move').setAttribute('aria-pressed', String(m === 'translate')); $('g-turn').setAttribute('aria-pressed', String(m === 'rotate')); }
function lights() { view.lights(!view.bright); $('lights').setAttribute('aria-pressed', String(view.bright)); }
// drawn, then built; unless switched off, or the system asks for less motion
const animated = () => prefs.animate ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
function bar() {
  if (view) { view.animate = animated(); $('animate').setAttribute('aria-pressed', String(view.animate)); }
  for (const m of ['real', 'ideal', 'theory']) $(`m-${m}`).setAttribute('aria-pressed', String(scene.mode === m));
  $('bundle').value = prefs.bundle; $('verify').checked = prefs.verify;
}
function prefer(change) {
  Object.assign(prefs, change);
  if (change.bundle && result) delete result.checks;
  try { localStorage.setItem('quantumlab-prefs', JSON.stringify(prefs)); } catch { /* only the preference is lost */ }
  bar(); if (tab === 'Checks') drawChecks(); refresh();
}

async function main() {
  cat = await (await fetch('/api/catalog')).json();
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('quantumlab-prefs'))); } catch { /* unreadable: keep the defaults */ }
  if (!cat.bundles[prefs.bundle]) prefs.bundle = 'standard';
  bundlePicker($('bundle'), $('uses'), cat);
  $('bundle').onchange = e => prefer({ bundle: e.target.value });
  $('verify').onchange = e => prefer({ verify: e.target.checked });
  eqs = equationsPanel($('eqs'), { nameOf, select, setModes: list => view.setModes(list) });
  $('eqs-on').onclick = () => { prefer({ eqs: !prefs.eqs }); equations(); };
  for (const m of ['real', 'ideal', 'theory']) $(`m-${m}`).onclick = () => { edit(null, () => { scene.mode = m; }); side(); };
  await readModels();
  view = new View($('view'), {
    select: id => { if (fromPort && !id) cancel(); select(id); }, port, place, hover,
    move: (id, q, done) => { const c = comp(id); if (!c) return; edit('move' + id, () => Object.assign(c, q)); if (done || selected === id) side(); if (done) lastKey = null; },
  });
  bar();
  window.lab = { view, get scene() { return scene; }, get result() { return result; } }; // handy in the browser console
  $('parts').append(h('input', { type: 'search', placeholder: 'Find a component', 'aria-label': 'Find a component', oninput: e => { query = e.target.value.trim().toLowerCase(); parts(); } }));
  parts();
  $('preset').append(h('option', { value: '', textContent: 'Choose one' }), ...cat.presets.map(p => h('option', { value: p.id, textContent: p.title })));
  const openPreset = id => { const p = cat.presets.find(q => q.id === id); if (p) { load({ ...p, about: { title: p.title, text: p.about, sweep: !!p.sweep } }); $('preset').value = id; } };
  $('preset').onchange = e => openPreset(e.target.value);
  $('new').onclick = () => { load({ scene: { components: [], fibers: [] } }); $('preset').value = ''; };
  $('save').onclick = () => download('experiment.json', JSON.stringify({ scene, settings, about, sweepSet, bell }, null, 1), 'application/json');
  $('open').onclick = () => $('file').click();
  $('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { load(JSON.parse(await f.text())); $('preset').value = ''; } catch (x) { $('status').textContent = `Could not open ${f.name}: ${x.message}`; $('status').className = 'bad'; } };
  $('undo').onclick = () => step(undo, redo); $('redo').onclick = () => step(redo, undo);
  $('g-move').onclick = () => gizmo('translate'); $('g-turn').onclick = () => gizmo('rotate');
  $('snap').onchange = e => view.setSnap(Number(e.target.value)); view.setSnap(25); gizmo('translate');
  $('frame').onclick = () => view.home(); $('lights').onclick = lights;
  $('animate').onclick = () => prefer({ animate: !animated() });
  addEventListener('resize', () => { if (tab !== 'Counts') TABS[tab](); });
  addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range') return;
    const k = e.key.toLowerCase(), c = comp(selected);
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? step(redo, undo) : step(undo, redo); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') { if (placing || fromPort) cancel(); else select(null); }
    else if (k === 'r') turn(e.shiftKey ? -45 : 45); else if (k === 'delete' || k === 'backspace') remove(); else if (k === 'd') duplicate();
    else if (k === 'w') gizmo('translate'); else if (k === 'e') gizmo('rotate'); else if (k === 'f') view.home(); else if (k === 'l') lights();
    else if (k.startsWith('arrow') && c && e.target.type !== 'range') { e.preventDefault(); const s = view.snap || 1, [x, y] = { arrowleft: [-s, 0], arrowright: [s, 0], arrowup: [0, s], arrowdown: [0, -s] }[k]; edit('nudge' + c.id, () => { c.pos[0] += x; c.pos[1] += y; }); side(); }
  });
  let saved = null; try { saved = JSON.parse(localStorage.getItem('quantumlab')); } catch { /* unreadable autosave: start fresh */ }
  try { if (!saved?.scene?.components?.length) throw 0; load(saved, true); } catch { openPreset('mz'); undo.length = 0; }
  $('undo').disabled = !undo.length; $('redo').disabled = true;
}
main().catch(e => { $('status').textContent = `QuantumLab could not start: ${e.message}`; $('status').className = 'bad'; });
