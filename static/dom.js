// Small DOM helper shared by both pages. Text always goes in as text, never as HTML: names come from files.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(q => q !== null && q !== undefined && q !== false));
  return e;
}

const NEEDS = { julia: 'julia' }; // bundle: what setup_extras.py has to have installed for it

// Fills the bundle list on either page and gives the button beside it the table of what each bundle uses.
export function bundlePicker(select, button, cat) {
  const missing = key => NEEDS[key] && !cat.installed.includes(NEEDS[key]);
  select.append(...Object.entries(cat.bundles).map(([k, b]) => h('option', { value: k, textContent: missing(k) ? `${b.label} (not set up)` : b.label, title: b.about, disabled: missing(k) })));
  const all = Object.values(cat.bundles);
  const dialog = h('dialog', { className: 'uses', 'aria-label': 'What each bundle uses' }, h('h2', { textContent: 'What each bundle uses' }),
    h('table', {}, h('tr', {}, h('th', { textContent: 'For' }), all.map(b => h('th', { textContent: b.label }))),
      Object.entries(cat.jobs).map(([job, title]) => h('tr', {}, h('td', { textContent: title }), all.map(b => h('td', { textContent: b.uses[job] }))))),
    h('p', { className: 'muted', textContent: 'The physics of sources, parts and detectors is QuantumLab’s own NumPy code in every bundle. Julia needs: setup_extras.py julia. The cavity check needs: setup_extras.py finesse.' }),
    h('form', { method: 'dialog' }, h('button', { textContent: 'Close' })));
  document.body.append(dialog);
  button.onclick = () => dialog.showModal();
}
