// Dock tabs for the results that need more than a detector reading: spectra, photon numbers,
// beam modes, processing of click times, analyses, the lab clock and the network link.
import { chart, si } from './plot.js';
import { h } from './dom.js';

const BLUE = '#257de0';
const num4 = v => typeof v === 'number' ? String(Number(v.toPrecision(4))) : String(v);
const note = t => h('p', { className: 'muted', textContent: t });
const table = (head, rows) => h('table', {}, h('tr', {}, head.map(t => h('th', { textContent: t }))), rows.map(r => h('tr', {}, r.map(v => h('td', { textContent: v, className: 'n' })))));
const block = (title, ...kids) => h('div', { className: 'block' }, h('h3', { textContent: title }), ...kids);
const select = (label, options, value, set) => h('select', { 'aria-label': label, onchange: e => set(e.target.value) }, options.map(([v, t]) => h('option', { value: v, textContent: t, selected: String(v) === String(value) })));
const number = (label, value, set, width = 80) => h('label', { className: 'muted' }, label, h('input', { type: 'number', step: 'any', value, style: `width:${width}px`, onchange: e => { if (isFinite(e.target.valueAsNumber)) set(e.target.valueAsNumber); } }));
const bars = rows => h('div', { className: 'bars' }, rows.map(([label, p]) => h('div', {}, h('span', { textContent: label }), h('i', { style: `width:${(Math.max(p, 0) * 100).toFixed(1)}%` }), h('span', { className: 'n', textContent: p < 0.001 ? p.toExponential(1) : p.toFixed(3) }))));
const ticks = (items, chosen, set, max) => h('div', { className: 'checks' }, items.map(([id, name]) => h('label', {}, h('input', { type: 'checkbox', checked: chosen.includes(id), onchange: e => {
  const next = e.target.checked ? [...chosen, id] : chosen.filter(q => q !== id);
  if (next.length > max) { e.target.checked = false; return; }
  set(next);
} }), ` ${name}`)));

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
}

const byType = (ctx, type) => ctx.scene.components.filter(c => c.type === type).map(c => [c.id, ctx.nameOf(c.id)]);

// ------------------------------------------------------------ results
function heat(jsa) { // one hue, light to dark: a magnitude
  const cv = h('canvas', { className: 'heat', width: jsa.n, height: jsa.n, role: 'img', 'aria-label': 'Joint spectrum: signal frequency across, idler frequency up' });
  const g = cv.getContext('2d'), im = g.createImageData(jsa.n, jsa.n);
  for (let y = 0; y < jsa.n; y++) for (let x = 0; x < jsa.n; x++) {
    const v = jsa.values[x * jsa.n + (jsa.n - 1 - y)]; // rows of values are the signal
    im.data.set([255 - v * 236, 255 - v * 190, 255 - v * 105, 255], (y * jsa.n + x) * 4);
  }
  g.putImageData(im, 0, 0);
  return cv;
}

export function resultsTab(el, ctx) {
  const { settings, result, setting } = ctx, spads = byType(ctx, 'spad'), dyne = byType(ctx, 'bhd');
  const counting = (settings.counting || []).filter(i => spads.some(([id]) => id === i));
  const controls = h('div', { className: 'controls' },
    h('label', {}, h('input', { type: 'checkbox', checked: !!settings.beam_modes, onchange: e => setting('beam_modes', e.target.checked) }), ' Compute beam modes'),
    settings.beam_modes ? number('Highest mode order', settings.mode_order ?? 8, v => setting('mode_order', Math.min(Math.max(Math.round(v), 1), 14))) : '',
    spads.length ? h('h3', { textContent: 'Photon numbers per pulse' }) : '',
    spads.length ? ticks(spads, counting, v => setting('counting', v), 3) : '',
    spads.length ? note('Up to three detectors. Needs a pulsed source.') : '',
    dyne.length > 1 ? h('h3', { textContent: 'Cluster state links' }) : '',
    dyne.length > 1 ? h('input', { 'aria-label': 'Links between homodyne detectors', placeholder: `e.g. 1-2, 2-3 (of ${dyne.length})`, value: settings.cluster_links || '', onchange: e => {
      const links = e.target.value, edges = [...links.matchAll(/(\d+)\s*-\s*(\d+)/g)].map(m => [m[1] - 1, m[2] - 1]);
      setting('cluster_links', links); setting('cluster', edges.length ? { detectors: dyne.map(([id]) => id), edges } : null);
    } }) : '');

  const out = h('div', { className: 'results' }), r = result || {};
  for (const c of r.pulsed?.crystals || []) out.append(block(`${ctx.nameOf(c.id)}: joint spectrum`, heat(c.jsa), note('Signal frequency across, idler frequency up. Dark is likely.'),
    table(['Pairs per pulse', 'Schmidt number', 'Signal', 'Gain'], [[num4(c.pairs_per_pulse), num4(c.schmidt_number), `${c.signal_nm.toFixed(1)} nm`, c.high_gain ? 'high' : 'low']])));
  const n = r.pulsed?.counting;
  if (n) n.ids.forEach((id, axis) => {
    const p = new Array(n.size).fill(0);
    n.probability.forEach((v, i) => { p[Math.floor(i / n.size ** (n.ids.length - 1 - axis)) % n.size] += v; });
    out.append(block(`${ctx.nameOf(id)}: photons in one pulse`, bars(p.map((v, k) => [String(k), v])), note(`Mean ${num4(n.mean[axis])} detected per pulse.`)));
  });
  const m = r.modes;
  if (m) {
    for (const [id, d] of Object.entries(m.detectors)) out.append(block(`${ctx.nameOf(id)}: modes`, h('p', { textContent: 'Orbital angular momentum ℓ' }), bars(Object.entries(d.oam).map(([l, p]) => [`ℓ = ${l}`, p])),
      h('p', { textContent: 'Hermite–Gauss' }), bars(Object.entries(d.hg).sort((a, b) => b[1] - a[1]).slice(0, 8))));
    for (const c of m.cavities) out.append(block('Cavity mode', table(['Waist', 'Round-trip Gouy phase', 'Free spectral range', 'Overlap with the input'], [[`${c.waist_mm.toFixed(4)} mm`, `${c.gouy_deg.toFixed(2)}°`, `${c.fsr_mhz.toFixed(1)} MHz`, `${(100 * c.input_overlap).toFixed(1)} %`]])));
    for (const c of m.pairs) out.append(block(`${ctx.nameOf(c.id)}: angular momentum of the pairs`, table(['Signal ℓ', 'Idler ℓ', 'Probability'], [...c.table].sort((a, b) => b.p - a.p).slice(0, 12).map(q => [q.signal, q.idler, q.p.toFixed(4)]))));
    out.append(block('Beam modes', note(`Modes up to order ${m.order}. Largest share of light lost to higher ones at a part: ${(100 * m.truncated).toFixed(1)} %.`)));
  }
  if (r.cluster) out.append(block('Joint quadratures', r.cluster.nullifiers.length ? table(['Node', 'Nullifier variance', 'Against vacuum'], r.cluster.nullifiers.map(q => [ctx.nameOf(q.detector), num4(q.variance), `${q.db.toFixed(2)} dB`])) : note('Enter links to see the cluster nullifiers.')));
  if (!out.childElementCount) out.append(note('Joint spectra and photon numbers appear for pulsed sources, mode content when beam modes are on, and nullifiers for two or more homodyne detectors.'));
  el.replaceChildren(controls, out);
}

// ------------------------------------------------------------ processing and analysis
const OPS = { detector: 'Detector clicks', delay: 'Delay', gate: 'Time gate', coincidence: 'Coincidence', herald: 'Heralded by', veto: 'Veto', histogram: 'Delay histogram', count: 'Count' };
const FIELDS = {
  detector: [['detector', 'detector']], delay: [['input', 'stream'], ['ns', 0]], gate: [['input', 'stream'], ['width_ns', 5], ['period_ns', 12.5], ['start_ns', 0]],
  coincidence: [['input', 'stream'], ['by', 'stream'], ['window_ns', 2]], herald: [['input', 'stream'], ['by', 'stream'], ['window_ns', 2]], veto: [['input', 'stream'], ['by', 'stream'], ['window_ns', 2]],
  histogram: [['start', 'stream'], ['stop', 'stream'], ['range_ns', 20], ['bins', 200]], count: [['input', 'stream']],
};
const NAMES = { detector: 'from', input: 'in', by: 'with', ns: 'ns', width_ns: 'width ns', period_ns: 'every ns', start_ns: 'from ns', window_ns: 'window ns', start: 'start', stop: 'stop', range_ns: '± ns', bins: 'bins' };
const KINDS = { visibility: ['Fringe visibility of the last sweep', 0], chsh: ['Bell test (CHSH)', 2], mermin: ['Mermin test (GHZ)', 3], tomography: ['State tomography from counts', 4], bb84: ['BB84 key exchange', 1], e91: ['E91 key exchange', 2] };
const kept = { events: null, analysis: null, kind: 'chsh', dets: [], seconds: 1, intercept: 0, source: '', net: null, netSet: { kind: 'link', distance_km: 10, attenuation_db_km: 0.2, efficiency: 0.8, dark: 100, mean_photons: 0.1, rate_mhz: 80 }, lab: null, labSet: { duration_s: 10, points: 100, drift_nm_s: 10, vibration_nm: 5, lock_detector: '', lock_mirror: '', gain: 0.7 } };

function show(result) { // any analysis result, plainly
  const rows = [], extra = [];
  for (const [k, v] of Object.entries(result)) {
    if (k === 'warnings' || k === 'kind' || k === 'statevector') continue;
    if (k === 'density_matrix') {
      const name = i => result.basis?.[i] ?? i;
      extra.push(block('Density matrix (real, imaginary)', table(['', ...v.re.map((_, i) => name(i))], v.re.map((row, i) => [name(i), ...row.map((q, j) => `${q.toFixed(3)}, ${v.im[i][j].toFixed(3)}`)]))));
    } else if (v && typeof v === 'object') rows.push([k, JSON.stringify(v, (_, q) => typeof q === 'number' ? Number(q.toPrecision(4)) : q)]);
    else rows.push([k.replaceAll('_', ' '), typeof v === 'boolean' ? (v ? 'yes' : 'no') : num4(v)]);
  }
  return h('div', {}, table(['', ''], rows), ...extra, ...(result.warnings || []).map(note));
}

export function processingTab(el, ctx) {
  const { settings, scene, setting } = ctx, spads = byType(ctx, 'spad'), chain = settings.chain || [], again = ctx.redraw; // redraw reads the settings afresh
  const running = (button, work) => async () => { button.disabled = true; button.textContent = 'Running…'; try { await work(); } catch (e) { ctx.fail(e.message); } again(); };
  const save = next => setting('chain', next);
  const rows = chain.map((b, i) => {
    const earlier = chain.slice(0, i).filter(q => q.op !== 'histogram' && q.op !== 'count').map(q => [q.id, q.id]);
    return h('div', { className: 'step' }, h('b', { textContent: b.id }), h('span', { textContent: OPS[b.op] }),
      FIELDS[b.op].map(([k, kind]) => kind === 'detector' ? h('label', { className: 'muted' }, NAMES[k], select(NAMES[k], spads, b[k], v => save(chain.map((q, j) => j === i ? { ...q, [k]: v } : q))))
        : kind === 'stream' ? h('label', { className: 'muted' }, NAMES[k], select(NAMES[k], earlier, b[k], v => save(chain.map((q, j) => j === i ? { ...q, [k]: v } : q))))
          : number(NAMES[k], b[k], v => save(chain.map((q, j) => j === i ? { ...q, [k]: v } : q)), 70)),
      h('button', { textContent: 'Remove', onclick: () => save(chain.filter((_, j) => j !== i)) }));
  });
  const add = op => {
    if (!op) return;
    let n = 1; while (chain.some(q => q.id === `s${n}`)) n++;
    const streams = chain.filter(q => q.op !== 'histogram' && q.op !== 'count').map(q => q.id);
    let used = 0;
    const b = { id: `s${n}`, op };
    for (const [k, kind] of FIELDS[op]) b[k] = kind === 'detector' ? spads[chain.filter(q => q.op === 'detector').length % spads.length]?.[0] : kind === 'stream' ? streams[Math.min(used++, streams.length - 1)] : kind;
    save([...chain, b]);
  };
  const run = h('button', { className: 'main', textContent: 'Record and process' });
  run.onclick = running(run, async () => { kept.events = await post('/api/events', { scene, settings, chain, seconds: kept.seconds, tags: false }); });
  const tags = h('button', { textContent: 'Save click times' });
  tags.onclick = running(tags, async () => {
    const d = await post('/api/events', { scene, settings, seconds: kept.seconds, tags: true });
    ctx.download('clicks.csv', ['time_ps,detector', ...d.times_ps.map((t, i) => `${t},"${ctx.nameOf(d.detectors[d.channels[i]]).replaceAll('"', '""')}"`)].join('\r\n'), 'text/csv');
  });
  const out = h('div', { className: 'results' });
  const ev = kept.events;
  if (ev) {
    out.append(block('Recorded clicks', table(['Detector', `Clicks in ${num4(ev.duration_s)} s`], Object.entries(ev.counts).map(([k, v]) => [ctx.nameOf(k), v])), ...ev.warnings.map(note)));
    const counted = Object.entries(ev.chain || {}).filter(([, v]) => v.op !== 'histogram');
    if (counted.length) out.append(block('Chain', table(['Step', 'Kind', 'Clicks', 'Rate'], counted.map(([k, v]) => [k, OPS[v.op], v.counts, si(v.rate, '/s')]))));
    for (const [k, v] of Object.entries(ev.chain || {}).filter(([, v]) => v.op === 'histogram')) {
      const plot = h('div', { className: 'plot' });
      out.append(h('figure', {}, h('figcaption', { textContent: `${k}: clicks against delay` }), plot));
      requestAnimationFrame(() => chart(plot, [{ name: 'clicks', color: BLUE, x: v.t_ns, y: v.counts, area: true }], { xLabel: 'delay (ns)', xUnit: 'ns', yLabel: 'Clicks' }));
    }
  }

  // analyses
  const [, most] = KINDS[kept.kind], lasers = byType(ctx, 'laser');
  kept.dets = kept.dets.filter(i => spads.some(([id]) => id === i)).slice(0, most);
  const go = h('button', { className: 'main', textContent: 'Analyse' });
  go.onclick = running(go, async () => {
    const sweep = ctx.sweep();
    if (kept.kind === 'visibility' && !sweep) throw new Error('Run a sweep first: the visibility is read from its curve.');
    kept.analysis = await post('/api/analyse', kept.kind === 'visibility' ? { kind: 'visibility', x: sweep.x, y: sweep.series[0].y }
      : { kind: kept.kind, scene, settings, detectors: kept.dets, seconds: kept.kind === 'tomography' ? kept.seconds : kept.seconds || null, source: kept.source || lasers[0]?.[0], intercept: kept.intercept });
  });
  const analysis = block('Analysis', h('div', { className: 'row' }, select('Analysis', Object.entries(KINDS).map(([k, [t]]) => [k, t]), kept.kind, v => { kept.kind = v; kept.analysis = null; again(); })),
    most ? h('p', { className: 'muted', textContent: kept.kind === 'tomography' ? 'Pick one to four detectors.' : `Pick ${most} detector${most > 1 ? 's' : ''}, in order.` }) : '',
    most ? ticks(spads, kept.dets, v => { kept.dets = v; again(); }, most) : '',
    kept.kind === 'bb84' && lasers.length ? h('div', { className: 'row' }, select('Alice’s laser', lasers, kept.source || lasers[0][0], v => { kept.source = v; }), number('Fraction intercepted', kept.intercept, v => { kept.intercept = v; })) : '',
    h('div', { className: 'row' }, go),
    kept.analysis ? show(kept.analysis) : '');

  // network link
  const s = kept.netSet, link = h('button', { className: 'main', textContent: 'Run the link' });
  link.onclick = running(link, async () => { kept.net = await post('/api/network', s); });
  const network = block('Two-node network (SeQUeNCe)', h('div', { className: 'row' }, select('Network experiment', [['link', 'Detection rate'], ['bb84', 'BB84 protocol']], s.kind, v => { s.kind = v; kept.net = null; again(); }),
    [['distance_km', 'km'], ['attenuation_db_km', 'dB/km'], ['efficiency', 'detector efficiency'], ['dark', 'dark /s'], ['mean_photons', 'photons per pulse'], ['rate_mhz', 'MHz']].map(([k, t]) => number(t, s[k], v => { s[k] = v; })), link),
  kept.net ? show(kept.net) : note('Set up once with: .venv\\Scripts\\python setup_extras.py sequence'));

  el.replaceChildren(h('div', { className: 'controls' },
    h('h3', { textContent: 'Processing chain' }), number('Record for (s)', kept.seconds, v => { kept.seconds = v; }),
    spads.length ? select('Add a step', [['', 'Add a step…'], ...Object.entries(OPS)], '', add) : note('Place a single-photon detector to record clicks.'),
    h('div', { className: 'row' }, run, tags)),
  h('div', { className: 'results' }, rows.length ? h('div', { className: 'steps' }, rows) : note('A chain reads click times: start with “Detector clicks”, then add gates, coincidences, vetoes and counts.'), out, analysis, network));
}

// ------------------------------------------------------------ lab clock
export function labTab(el, ctx) {
  const { scene, settings } = ctx, s = kept.labSet, again = ctx.redraw;
  const detectors = ctx.scene.components.filter(c => c.type === 'spad' || c.type === 'powermeter').map(c => [c.id, ctx.nameOf(c.id)]);
  const mirrors = ctx.scene.components.filter(c => c.type === 'mirror' || c.type === 'coupler').map(c => [c.id, ctx.nameOf(c.id)]);
  const run = h('button', { className: 'main', textContent: 'Run the clock', disabled: !detectors.length });
  run.onclick = async () => {
    run.disabled = true; run.textContent = 'Running…';
    const lock = s.lock_detector && s.lock_mirror ? { detector: s.lock_detector, mirror: s.lock_mirror, gain: s.gain } : null;
    try { kept.lab = await post('/api/lab', { scene, settings, duration_s: s.duration_s, points: s.points, drift_nm_s: s.drift_nm_s, vibration_nm: s.vibration_nm, lock }); } catch (e) { ctx.fail(e.message); }
    again();
  };
  const out = h('div', { className: 'results' }), d = kept.lab;
  if (d) {
    const draw = (title, series, yLabel) => { const plot = h('div', { className: 'plot' }); out.append(h('figure', {}, h('figcaption', { textContent: title }), plot)); requestAnimationFrame(() => chart(plot, series, { xLabel: 'time (s)', xUnit: 's', yLabel })); };
    if (d.lock) {
      draw(`${ctx.nameOf(d.lock.detector)}: locked and free`, [{ name: 'locked', color: BLUE, x: d.t, y: d.lock.locked }, { name: 'free', color: '#f47230', x: d.t, y: d.lock.unlocked }], 'Signal');
      draw(`${ctx.nameOf(d.lock.mirror)}: piezo correction`, [{ name: 'piezo', color: BLUE, x: d.t, y: d.lock.piezo_nm }], 'nm');
      out.append(note(`Root-mean-square distance from the target: ${num4(d.lock.rms_locked)} locked, ${num4(d.lock.rms_unlocked)} free.`));
    }
    for (const [id, y] of Object.entries(d.signals)) if (id !== d.lock?.detector) draw(ctx.nameOf(id), [{ name: ctx.nameOf(id), color: BLUE, x: d.t, y }], 'Signal');
    out.append(...d.notes.map(note));
  } else out.append(note('Lets thermal drift and vibration move the mirrors and fibres over time, and shows how the readings wander. A lock moves one mirror’s piezo to hold the side of a fringe.'));
  el.replaceChildren(h('div', { className: 'controls' },
    h('div', { className: 'trio' }, number('Seconds', s.duration_s, v => { s.duration_s = v; }), number('Points', s.points, v => { s.points = v; })),
    h('div', { className: 'trio' }, number('Drift nm/s', s.drift_nm_s, v => { s.drift_nm_s = v; }), number('Vibration nm', s.vibration_nm, v => { s.vibration_nm = v; })),
    h('h3', { textContent: 'Lock (optional)' }),
    select('Detector to hold', [['', 'No lock'], ...detectors], s.lock_detector, v => { s.lock_detector = v; }),
    select('Mirror to move', [['', 'Choose a mirror'], ...mirrors], s.lock_mirror, v => { s.lock_mirror = v; }),
    number('Gain', s.gain, v => { s.gain = v; }),
    h('div', { className: 'row' }, run)), out);
}
