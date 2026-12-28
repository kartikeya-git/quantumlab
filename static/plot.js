// Small SVG charts: lines with optional measured points, crosshair and tooltip.
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
};

export function si(v, unit = '', digits = 3) {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  if (v === 0) return `0 ${unit}`.trim();
  const p = [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f'], [1e-18, 'a']];
  const [f, n] = p.find(([f]) => Math.abs(v) >= f * 0.9995) || p[p.length - 1];
  return `${Number((v / f).toPrecision(digits))} ${n}${unit}`.trim();
}

function ticks(lo, hi, n) {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

// series: [{name, color, x, y, dots?}]; opts: {xLabel, yLabel, unit, zero, fmt}
export function chart(el, series, opts = {}) {
  el.replaceChildren();
  const W = Math.max(el.clientWidth, 200), H = Math.max(el.clientHeight, 110);
  const m = { l: 58, r: 14, t: 10, b: 34 };
  const xs = series.flatMap(q => q.x), ys = series.flatMap(q => q.dots ? q.y.concat(q.dots) : q.y).filter(isFinite);
  if (!xs.length || !ys.length) return;
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = opts.zero === false ? Math.min(...ys) : Math.min(0, ...ys), y1 = Math.max(...ys);
  if (x0 === x1) { x0 -= 1; x1 += 1; }
  if (y1 - y0 < 1e-300) y1 = y0 + 1;
  const pad = (y1 - y0) * 0.06; y1 += pad; if (opts.zero === false) y0 -= pad;
  const X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
  const fy = opts.fmt || (v => si(v, opts.unit || ''));
  const g = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${opts.yLabel || 'Value'} against ${opts.xLabel || 'x'}` });
  for (const v of ticks(y0, y1, Math.max(2, Math.round((H - 44) / 38)))) {
    g.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'axis' : 'grid' }), s('text', { x: m.l - 7, y: Y(v) + 4, class: 'tick', 'text-anchor': 'end' }, fy(v)));
  }
  for (const v of ticks(x0, x1, Math.round((W - 70) / 90))) g.append(s('text', { x: X(v), y: H - m.b + 15, class: 'tick', 'text-anchor': 'middle' }, String(Number(v.toPrecision(5)))));
  g.append(s('text', { x: (m.l + W - m.r) / 2, y: H - 4, class: 'tick', 'text-anchor': 'middle' }, opts.xLabel || ''));
  for (const q of series) {
    let d = '', pen = false;
    q.y.forEach((v, i) => { if (isFinite(v)) { d += `${pen ? 'L' : 'M'}${X(q.x[i]).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; } else pen = false; });
    if (q.area) g.append(s('path', { d: `${d}L${X(q.x.at(-1)).toFixed(1)} ${Y(Math.max(0, y0))}L${X(q.x[0]).toFixed(1)} ${Y(Math.max(0, y0))}Z`, fill: q.color, opacity: 0.12 }));
    g.append(s('path', { d, fill: 'none', stroke: q.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    if (q.dots) q.dots.forEach((v, i) => isFinite(v) && g.append(s('circle', { cx: X(q.x[i]), cy: Y(v), r: 3, fill: q.color, class: 'dot' })));
  }
  const hair = s('line', { y1: m.t, y2: H - m.b, class: 'hair', visibility: 'hidden' });
  g.append(hair);
  el.append(g);
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true; el.append(tip);
  g.addEventListener('pointermove', e => {
    const px = e.clientX - g.getBoundingClientRect().left, v = x0 + (px - m.l) / (W - m.l - m.r) * (x1 - x0), ref = series[0].x;
    let i = 0; ref.forEach((r, j) => { if (Math.abs(r - v) < Math.abs(ref[i] - v)) i = j; });
    hair.setAttribute('x1', X(ref[i])); hair.setAttribute('x2', X(ref[i])); hair.setAttribute('visibility', 'visible');
    tip.replaceChildren();
    const head = document.createElement('div'); head.textContent = `${Number(ref[i].toPrecision(6))} ${opts.xUnit || ''}`; tip.append(head);
    for (const q of series) {
      const r = document.createElement('div'), k = document.createElement('i'), b = document.createElement('b');
      k.style.background = q.color; b.textContent = fy(q.dots ? q.dots[i] : q.y[i]); r.append(k, b, ` ${q.name}`); tip.append(r);
    }
    tip.hidden = false;
    tip.style.left = `${Math.min(X(ref[i]) + 10, W - tip.offsetWidth - 4)}px`; tip.style.top = `${m.t}px`;
  });
  g.addEventListener('pointerleave', () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); });
}
