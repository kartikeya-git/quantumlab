// The Equations panel: the textbook derivation in Theory mode, the engine's own matrices otherwise.
import { h } from './dom.js';
import { chart } from './plot.js';

const COLORS = ['#257de0', '#f47230', '#00b894', '#8e5bd9', '#c0392b', '#2d3436'];

export function math(tex) {
  const el = h('div', { className: 'math' });
  window.katex.render(tex, el, { displayMode: true, throwOnError: false });
  return el;
}

export async function ask(body, signal) {
  const r = await fetch('/api/equations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
}

const block = (title, ...kids) => h('section', { className: 'eqstep' }, h('h3', {}, title), ...kids);
const num = v => v === null || v === undefined ? '' : Math.abs(v) < 1e-12 ? '0' : String(Number(v.toPrecision(4)));

// one derivation: sources, then a block per part (or gate)
export function derivation(d, title, onPart) {
  const out = [];
  if (d.sources.length || d.initial.length) out.push(block('Start', ...d.sources.flatMap(s => [h('p', { className: 'muted', textContent: s.text }), math(s.latex)]), ...d.initial.map(math)));
  d.steps.forEach((s, i) => {
    const ids = s.parts || (s.part ? [s.part] : []);
    const head = ids.length ? h('button', { className: 'link', textContent: `${i + 1}. ${ids.map(title).join(' and ')}`, onclick: () => onPart(ids[0]) }) : `${i + 1}.`;
    const b = block(head, ...s.rules.map(math), ...s.state.map(math));
    b.dataset.parts = ids.join(' ');
    out.push(b);
  });
  return out;
}

export function equationsPanel(el, ctx) { // ctx: {nameOf, select, setModes}
  let key = '', control = null, data = null, numbers = false, plot = null;
  const redraw = () => draw(data.scene, data.result);

  function compare(theory, result) {
    const rows = theory.results.filter(r => r.key.startsWith('n:'));
    const engine = rows.map(r => { const d = result?.detectors?.[r.key.slice(2)]; return d ? d.photon_flux ?? d.rate ?? 0 : 0; });
    const total = a => a.reduce((x, y) => x + (y || 0), 0) || 1, th = rows.map(r => r.number), t = total(th), e = total(engine);
    if (!rows.length) return '';
    return block('Share of the detected light', h('table', {}, h('tr', {}, ['Detector', 'Theory', 'This bench'].map(x => h('th', { textContent: x }))),
      rows.map((r, i) => h('tr', {}, h('td', { textContent: ctx.nameOf(r.key.slice(2)) }), h('td', { textContent: th[i] === null ? '' : num(th[i] / t) }), h('td', { textContent: result ? num(engine[i] / e) : '' })))));
  }

  function results(d) {
    if (!d.results.length) return '';
    return block('Results', h('label', {}, h('input', { type: 'checkbox', checked: numbers, onchange: e => { numbers = e.target.checked; redraw(); } }), ' Put my settings in as numbers'),
      ...d.results.flatMap((r, i) => [h('p', { className: 'muted', textContent: r.label }),
        numbers && r.number !== null ? math(`= ${num(r.number)}`) : math(r.latex),
        d.off ? h('p', { className: 'muted', textContent: `With the cell switched off: ${num(d.off[i]?.number)}` }) : '']));
  }

  function plotter(d, scene) {
    const symbols = d.symbols.filter(s => s.name !== '\\lambda' && s.name !== 'L');
    if (!symbols.length || !d.results.length) return '';
    const names = { '\\alpha': 'α', '\\theta': 'θ', '\\varphi': 'φ', '\\delta': 'δ', '\\gamma': 'γ', '\\kappa': 'κ', '\\eta': 'η', '\\mathcal{N}': 'N' };
    const plain = n => Object.entries(names).reduce((s, [a, b]) => s.replace(a, b), n).replace(/[{}\\]/g, '');
    plot ||= { symbol: symbols.find(s => /varphi|theta|^x$/.test(s.name))?.name || symbols[0].name, keys: null };
    if (!symbols.some(s => s.name === plot.symbol)) plot = { symbol: symbols[0].name, keys: null };
    const range = n => /varphi|theta|delta/.test(n) ? [0, 2 * Math.PI] : n === 'x' ? [-0.005, 0.005] : [0, 1];
    const [lo, hi] = plot.range || range(plot.symbol);
    const keys = plot.keys?.filter(k => d.results.some(r => r.key === k)) || d.results.filter(r => /^(n|c|screen|V)/.test(r.key)).slice(0, 3).map(r => r.key);
    const box = h('div', { className: 'plot' });
    const go = () => ask({ what: 'theory', scene, settings: { plot: { symbol: plot.symbol, lo, hi, keys } } }).then(r => {
      if (r.plot) chart(box, r.plot.y.map((y, i) => ({ name: r.plot.labels[i], color: COLORS[i], x: r.plot.x, y })), { xLabel: plain(plot.symbol), zero: true, fmt: num });
    }).catch(e => { box.textContent = e.message; });
    if (keys.length) setTimeout(go);
    const bound = (label, v, i) => h('label', {}, `${label} `, h('input', { type: 'number', step: 'any', value: num(v), onchange: e => { const r = [lo, hi]; r[i] = Number(e.target.value); plot.range = r; redraw(); } }));
    return block('Plot', h('label', {}, 'Against ', h('select', { onchange: e => { plot = { symbol: e.target.value, keys }; redraw(); } },
      symbols.map(s => h('option', { value: s.name, textContent: `${plain(s.name)} (now ${num(s.value)})`, selected: s.name === plot.symbol })))),
      h('div', { className: 'row' }, bound('from', lo, 0), bound('to', hi, 1)),
      h('details', {}, h('summary', { textContent: 'Curves' }), d.results.map(r => h('label', { className: 'curve' },
        h('input', { type: 'checkbox', checked: keys.includes(r.key), onchange: e => { plot.keys = e.target.checked ? [...keys, r.key].slice(-6) : keys.filter(k => k !== r.key); redraw(); } }), ` ${r.label}`))),
      box);
  }

  function draw(scene, result) {
    const { theory, model } = data, top = el.scrollTop;
    const title = id => ctx.nameOf(id);
    const notes = list => list.map(t => h('p', { className: 'muted', textContent: t }));
    if (scene.mode === 'theory') {
      el.replaceChildren(h('h2', { textContent: 'Theory' }), ...notes(theory.notes), ...theory.conventions.map(math),
        ...derivation(theory, title, ctx.select), results(theory),
        theory.bell ? block('Polarisation state and Bell test', ...theory.bell.map(math)) : '',
        theory.homodyne.length ? block('Homodyne detection', ...theory.homodyne.map(math)) : '',
        plotter(theory, scene), compare(theory, result));
    } else {
      el.replaceChildren(h('h2', { textContent: `Equations in ${scene.mode} mode` }), ...notes(model.notes), ...derivation(model, title, ctx.select),
        theory ? compare(theory, result) : '', theory ? results(theory) : '', theory ? h('p', { className: 'muted', textContent: 'The formulas above are the textbook ones; Theory mode derives them step by step.' }) : '');
    }
    el.scrollTop = top;
    ctx.setModes((scene.mode === 'theory' ? theory : model).modes || []);
  }

  return {
    async update(scene, result) {
      const next = JSON.stringify(scene);
      if (next === key && data) { data.result = result; data.scene = scene; return redraw(); }
      control?.abort(); control = new AbortController();
      const signal = control.signal;
      el.classList.add('stale');
      try {
        const ideal = scene.mode !== 'theory';
        const [model, theory] = await Promise.all([ideal ? ask({ what: 'model', scene }, signal) : null,
          ask({ what: 'theory', scene }, signal).catch(e => { if (ideal && e.name !== 'AbortError') return null; throw e; })]);
        key = next; data = { model, theory, scene, result };
        redraw();
      } catch (e) {
        if (e.name === 'AbortError') return;
        data = null; key = ''; ctx.setModes([]);
        el.replaceChildren(h('h2', { textContent: 'Equations' }), h('p', { className: 'warn', textContent: e.message }));
      }
      el.classList.remove('stale');
    },
    show(id) { // the step of a part picked in 3D
      const b = [...el.querySelectorAll('[data-parts]')].find(q => q.dataset.parts.split(' ').includes(id));
      el.querySelectorAll('.eqstep.on').forEach(q => q.classList.remove('on'));
      if (b) { b.classList.add('on'); b.scrollIntoView({ block: 'nearest' }); }
    },
    clear() { ctx.setModes([]); },
  };
}
