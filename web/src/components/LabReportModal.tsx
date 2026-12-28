import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, FileDown, Image as ImageIcon, CheckCircle2, FileText } from 'lucide-react';
import { useStudio } from '../store';
import { fmtPower, fmtRate } from '../models';
import { evaluateMissions } from '../missions';

function captureBenchSnapshot(): string | null {
  try {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      if (url && url.length > 200) return url;
    }
  } catch { /* ignore tainted/unavailable canvas */ }
  return null;
}

export const LabReportModal: React.FC = () => {
  const reportOpen = useStudio((s) => s.reportOpen);
  const setReportOpen = useStudio((s) => s.setReportOpen);
  const presetTitle = useStudio((s) => s.presetTitle);
  const presetAbout = useStudio((s) => s.presetAbout);
  const activePresetId = useStudio((s) => s.activePresetId);
  const scene = useStudio((s) => s.scene);
  const catalog = useStudio((s) => s.catalog);
  const sim = useStudio((s) => s.sim);
  const equations = useStudio((s) => s.equations);
  const mode = useStudio((s) => s.mode);
  const gpuBackend = useStudio((s) => s.gpuBackend);
  const inWorldCutawayId = useStudio((s) => s.inWorldCutawayId);
  const sweepOpen = useStudio((s) => s.sweepOpen);

  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [timestamp, setTimestamp] = useState<string>('');

  useEffect(() => {
    if (!reportOpen) return;
    setTimestamp(new Date().toLocaleString());
    // Capture on next animation frame so WebGPU/WebGL backbuffer is fresh
    const id = requestAnimationFrame(() => setSnapshotUrl(captureBenchSnapshot()));
    return () => cancelAnimationFrame(id);
  }, [reportOpen]);

  const missions = useMemo(
    () => evaluateMissions({ presetId: activePresetId, scene, sim, mode, inWorldCutawayId, sweepOpen }),
    [activePresetId, scene, sim, mode, inWorldCutawayId, sweepOpen],
  );
  const doneCount = missions.filter((m) => m.done).length;

  const detectors = useMemo(() => {
    const entries = Object.entries(sim?.detectors || {});
    const total = entries.reduce((s, [, d]) => s + (d.rate ?? d.photon_flux ?? 0), 0);
    return entries.map(([id, d]) => {
      const c = scene.components.find((x) => x.id === id);
      const val = d.rate !== undefined ? fmtRate(d.rate) : d.power_w !== undefined ? fmtPower(d.power_w) : d.noise_db !== undefined ? `${d.noise_db.toFixed(2)} dB` : fmtRate(d.photon_flux);
      const pct = total > 0 ? Math.round(((d.rate ?? d.photon_flux ?? 0) / total) * 100) : 0;
      return { id, name: c?.name || id, val, pct };
    });
  }, [sim, scene.components]);

  if (!reportOpen) return null;

  const buildMarkdown = () => {
    const lines: string[] = [
      `# QuantumLab Experiment Report — ${presetTitle}`,
      '',
      `- **Generated:** ${timestamp}`,
      `- **Physics Mode:** \`${mode.toUpperCase()}\``,
      `- **Renderer / Engine:** \`${gpuBackend}\` / \`${sim?.computed_by?.solve || 'numpy'}\``,
      `- **Lab Challenges Completed:** ${doneCount} / ${missions.length}`,
      '',
      presetAbout ? `> ${presetAbout}\n` : '',
      '## 1. Live Detector Measurements',
      '',
      '| Detector | Reading | Share |',
      '| --- | ---: | ---: |',
      ...detectors.map((d) => `| ${d.name} | ${d.val} | ${d.pct}% |`),
      '',
    ];
    if (sim?.coincidences?.length) {
      lines.push('### Coincidences & Correlations', '');
      for (const co of sim.coincidences) {
        lines.push(`- **${co.detectors.join(' × ')}:** ${fmtRate(co.rate)}${co.g2 !== undefined ? ` · \`g²(0) = ${co.g2.toFixed(4)}\`` : ''}`);
      }
      lines.push('');
    }
    lines.push('## 2. Optical Bench Inventory', '');
    lines.push('| Component | Type | Position (mm) | Yaw | Parameters |');
    lines.push('| --- | --- | --- | ---: | --- |');
    for (const c of scene.components) {
      const params = Object.entries(c.params || {}).map(([k, v]) => `${k}=${v}`).join(', ') || 'default';
      lines.push(`| ${c.name || c.id} | ${catalog?.components[c.type]?.label || c.type} | (${c.pos[0]}, ${c.pos[1]}) | ${c.yaw}° | ${params} |`);
    }
    lines.push('');
    if (equations?.results?.length) {
      lines.push('## 3. Closed-Form Equations', '');
      for (const r of equations.results.slice(0, 8)) {
        const tex = r.latex || r.tex || '';
        lines.push(`- **${r.label}**${r.number !== undefined && r.number !== null ? ` = \`${Number(r.number.toPrecision(4))}\`` : ''}`);
        if (tex) lines.push(`  $$${tex}$$`);
      }
      lines.push('');
    }
    lines.push('## 4. Guided Lab Challenges', '');
    for (const m of missions) {
      lines.push(`- [${m.done ? 'x' : ' '}] **${m.title}** — ${m.stat}`);
    }
    return lines.join('\n');
  };

  const downloadMarkdown = () => {
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `quantumlab-report-${activePresetId || 'bench'}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const downloadPng = () => {
    if (!snapshotUrl) return;
    const a = document.createElement('a');
    a.href = snapshotUrl;
    a.download = `quantumlab-bench-${activePresetId || 'snapshot'}.png`;
    a.click();
  };

  const printPdfReport = () => {
    const w = window.open('', '_blank', 'width=960,height=780');
    if (!w) return;
    const detRows = detectors.map((d) => `<tr><td>${d.name}</td><td><b>${d.val}</b></td><td>${d.pct}%</td></tr>`).join('');
    const compRows = scene.components
      .map((c) => {
        const params = Object.entries(c.params || {}).map(([k, v]) => `${k}=${v}`).join(', ') || 'default';
        return `<tr><td>${c.name || c.id}</td><td>${catalog?.components[c.type]?.label || c.type}</td><td>(${c.pos[0]}, ${c.pos[1]}) mm</td><td>${c.yaw}°</td><td><code>${params}</code></td></tr>`;
      })
      .join('');
    const eqItems = (equations?.results || [])
      .slice(0, 8)
      .map((r) => `<li><b>${r.label}</b>${r.number !== undefined && r.number !== null ? ` = <code>${Number(r.number.toPrecision(4))}</code>` : ''}${r.latex || r.tex ? `<div style="font-family:monospace;color:#334155;margin-top:2px">${r.latex || r.tex}</div>` : ''}</li>`)
      .join('');
    w.document.write(`<!doctype html><html><head><title>QuantumLab Report — ${presetTitle}</title><style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;color:#0f172a;margin:32px;line-height:1.5}
      h1{font-size:22px;margin:0 0 4px} .meta{color:#475569;font-size:12px;margin-bottom:18px}
      img{max-width:100%;border-radius:10px;border:1px solid #cbd5e1;margin:12px 0 20px}
      h2{font-size:15px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin:20px 0 10px}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px}
      th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e2e8f0} th{background:#f8fafc;color:#475569}
      code{background:#f1f5f9;padding:1px 4px;border-radius:4px;font-size:11px}
    </style></head><body>
      <h1>QuantumLab Experiment Report — ${presetTitle}</h1>
      <div class="meta">Generated ${timestamp} · Mode: ${mode.toUpperCase()} · Engine: ${gpuBackend} / ${sim?.computed_by?.solve || 'numpy'} · Challenges: ${doneCount}/${missions.length}</div>
      ${presetAbout ? `<p style="color:#334155;font-size:13px">${presetAbout}</p>` : ''}
      ${snapshotUrl ? `<img src="${snapshotUrl}" alt="Optical Bench Snapshot"/>` : ''}
      <h2>1. Live Detector Measurements</h2>
      <table><thead><tr><th>Detector</th><th>Reading</th><th>Share</th></tr></thead><tbody>${detRows || '<tr><td colspan="3">No active detectors</td></tr>'}</tbody></table>
      <h2>2. Optical Bench Inventory (${scene.components.length} optics)</h2>
      <table><thead><tr><th>Component</th><th>Type</th><th>Position</th><th>Yaw</th><th>Parameters</th></tr></thead><tbody>${compRows}</tbody></table>
      ${eqItems ? `<h2>3. Closed-Form Equations</h2><ul>${eqItems}</ul>` : ''}
    </body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-5"
      onClick={() => setReportOpen(false)}
    >
      <div
        className="pro-popover w-[840px] max-w-[94vw] max-h-[88vh] rounded-[14px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] grid place-items-center" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <FileText size={16} />
            </div>
            <div className="min-w-0">
              <div className="text-[14.5px] font-semibold tracking-tight truncate">Lab Report — {presetTitle}</div>
              <div className="text-[11px] font-mono" style={{ color: 'var(--ink2)' }}>
                {timestamp} · {mode.toUpperCase()} · {gpuBackend} · {scene.components.length} optics
              </div>
            </div>
          </div>
          <button
            onClick={() => setReportOpen(false)}
            className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer"
            style={{ color: 'var(--ink2)' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Report Body Preview */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {snapshotUrl && (
            <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border)', background: '#070a0e' }}>
              <img src={snapshotUrl} alt="3D Optical Bench Snapshot" className="w-full max-h-[260px] object-cover block" />
            </div>
          )}

          {/* Live Detectors + Lab Challenges */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="recessed-well rounded-xl p-3.5 flex flex-col gap-2">
              <div className="text-[11px] uppercase tracking-wider font-bold" style={{ color: 'var(--accent)' }}>
                Detector Readings
              </div>
              {detectors.length > 0 ? (
                detectors.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-[12.5px] py-1 border-b border-dashed last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <span>{d.name}</span>
                    <span className="font-mono font-bold">
                      {d.val} <span className="text-[11px] opacity-65">({d.pct}%)</span>
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-[12px]" style={{ color: 'var(--ink2)' }}>No active detectors on bench.</div>
              )}
              {sim?.coincidences?.map((co, i) => (
                <div key={i} className="flex items-center justify-between text-[12px] pt-1" style={{ color: 'var(--ok)' }}>
                  <span>Coinc ({co.detectors.join('×')})</span>
                  <span className="font-mono font-bold">
                    {fmtRate(co.rate)}{co.g2 !== undefined ? ` · g²(0)=${co.g2.toFixed(3)}` : ''}
                  </span>
                </div>
              ))}
            </div>

            <div className="recessed-well rounded-xl p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-bold" style={{ color: 'var(--orange)' }}>
                <span>Guided Lab Challenges</span>
                <span className="font-mono">{doneCount} / {missions.length}</span>
              </div>
              {missions.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 text-[12px] py-1 border-b border-dashed last:border-0" style={{ borderColor: 'var(--border)' }}>
                  <span className="flex items-center gap-1.5 truncate">
                    <CheckCircle2 size={13} style={{ color: m.done ? 'var(--ok)' : 'var(--ink2)', opacity: m.done ? 1 : 0.35 }} />
                    <span className="truncate">{m.title}</span>
                  </span>
                  <span className="font-mono text-[11px] flex-none" style={{ color: m.done ? 'var(--ok)' : 'var(--ink2)' }}>
                    {m.done ? 'Done' : `${Math.round(m.pct)}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Component Inventory Table */}
          <div className="recessed-well rounded-xl p-3.5">
            <div className="text-[11px] uppercase tracking-wider font-bold mb-2" style={{ color: 'var(--ink2)' }}>
              Optical Bench Inventory ({scene.components.length} components)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px] border-collapse">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border)', color: 'var(--ink2)' }}>
                    <th className="py-1.5 pr-3">Name</th>
                    <th className="py-1.5 pr-3">Type</th>
                    <th className="py-1.5 pr-3">Position</th>
                    <th className="py-1.5 pr-3">Yaw</th>
                    <th className="py-1.5">Parameters</th>
                  </tr>
                </thead>
                <tbody>
                  {scene.components.map((c) => (
                    <tr key={c.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-1.5 pr-3 font-semibold">{c.name || c.id}</td>
                      <td className="py-1.5 pr-3" style={{ color: 'var(--ink2)' }}>{catalog?.components[c.type]?.label || c.type}</td>
                      <td className="py-1.5 pr-3 font-mono">({c.pos[0]}, {c.pos[1]})</td>
                      <td className="py-1.5 pr-3 font-mono">{c.yaw}°</td>
                      <td className="py-1.5 font-mono text-[10.5px]" style={{ color: 'var(--accent)' }}>
                        {Object.entries(c.params || {}).map(([k, v]) => `${k}=${v}`).join(', ') || 'default'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Export Actions */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t flex-wrap" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
          <span className="text-[11.5px]" style={{ color: 'var(--ink2)' }}>
            Self-contained lab report with live measurements, inventory &amp; equations
          </span>
          <div className="flex items-center gap-2">
            {snapshotUrl && (
              <button
                onClick={downloadPng}
                className="pro-key flex items-center gap-1.5 h-[32px] px-3 rounded-[7px] text-[12px] font-medium cursor-pointer"
              >
                <ImageIcon size={13.5} style={{ color: 'var(--accent)' }} /> Save PNG
              </button>
            )}
            <button
              onClick={downloadMarkdown}
              className="pro-key flex items-center gap-1.5 h-[32px] px-3 rounded-[7px] text-[12px] font-medium cursor-pointer"
            >
              <FileDown size={13.5} style={{ color: 'var(--accent)' }} /> Markdown (.md)
            </button>
            <button
              onClick={printPdfReport}
              className="pro-primary flex items-center gap-1.5 h-[32px] px-3.5 rounded-[7px] text-[12px] font-semibold cursor-pointer"
            >
              <Printer size={13.5} /> Print / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
