import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Play, X } from 'lucide-react';
import { useStudio } from '../store';

const TRACE_COLORS = ['#ff5263', '#38bdf8', '#3ddc97', '#f59e0b'];

export const SweepOscilloscope: React.FC = () => {
  const sweepOpen = useStudio((s) => s.sweepOpen);
  const setSweepOpen = useStudio((s) => s.setSweepOpen);
  const presetSweep = useStudio((s) => s.presetSweep);
  const sweepData = useStudio((s) => s.sweepData);
  const sweepRunning = useStudio((s) => s.sweepRunning);
  const runSweep = useStudio((s) => s.runSweep);
  const scene = useStudio((s) => s.scene);
  const updateParam = useStudio((s) => s.updateParam);
  const updateFiberParam = useStudio((s) => s.updateFiberParam);
  const zen = useStudio((s) => s.zen);
  const partsDrawerOpen = useStudio((s) => s.partsDrawerOpen);

  const spec = presetSweep;
  const points = sweepData?.points || [];
  const watch = sweepData?.watch || spec?.watch || [];

  // Read live current value of the swept parameter for the real-time oscilloscope cursor!
  const currentX = useMemo(() => {
    if (!spec) return null;
    const c = scene.components.find((x) => x.id === spec.comp);
    if (c && c.params[spec.param] !== undefined) return Number(c.params[spec.param]);
    const f = scene.fibers.find((x) => x.id === spec.comp);
    if (f && f.params[spec.param] !== undefined) return Number(f.params[spec.param]);
    return spec.start;
  }, [scene, spec]);

  const { minX, maxX, minY, maxY, visibility } = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = points.flatMap((p) => watch.map((w) => p.y[w] ?? 0));
    const x0 = spec ? spec.start : xs.length ? Math.min(...xs) : 0;
    const x1 = spec ? spec.stop : xs.length ? Math.max(...xs) : 1;
    const y0 = ys.length ? Math.min(0, ...ys) : 0;
    const y1 = ys.length ? Math.max(...ys, y0 + 1e-9) : 1;
    let vis: number | null = null;
    if (points.length >= 5 && watch.length > 0) {
      const ch0 = points.map((p) => p.y[watch[0]] ?? 0);
      const hi = Math.max(...ch0);
      const lo = Math.min(...ch0);
      if (hi > 0 && lo >= 0) vis = ((hi - lo) / (hi + lo)) * 100;
    }
    return { minX: x0, maxX: x1, minY: y0, maxY: y1, visibility: vis };
  }, [points, watch, spec]);

  const W = 440;
  const H = 136;
  const padL = 36;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const sx = (x: number) => padL + ((x - minX) / Math.max(maxX - minX, 1e-9)) * (W - padL - padR);
  const sy = (y: number) => H - padB - ((y - minY) / Math.max(maxY - minY, 1e-9)) * (H - padT - padB);

  const scrubToClientX = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!spec) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const u = Math.max(0, Math.min(1, (px - padL) / (W - padL - padR)));
    const val = Number((minX + u * (maxX - minX)).toFixed(3));
    if (scene.components.some((c) => c.id === spec.comp)) updateParam(spec.comp, spec.param, val, false);
    else if (scene.fibers.some((f) => f.id === spec.comp)) updateFiberParam(spec.comp, spec.param, val);
  };

  return (
    <AnimatePresence>
      {sweepOpen && !zen && (
        <motion.section
          key="sweep-oscilloscope"
          initial={{ opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
          className="pro-popover fixed bottom-[90px] z-20 w-[448px] max-w-[calc(100vw-460px)] rounded-[12px] overflow-hidden flex flex-col transition-[left] duration-150"
          style={{ left: partsDrawerOpen ? 268 : 16 }}
        >
      <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <Activity size={13} style={{ color: 'var(--ok)' }} />
          <span className="text-[12px] font-semibold truncate">
            Live Oscilloscope {spec ? `· ${spec.comp}.${spec.param}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-none">
          {visibility !== null && (
            <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-[5px]" style={{ background: 'rgba(48,209,88,0.14)', color: 'var(--ok)' }}>
              V = {visibility.toFixed(1)}%
            </span>
          )}
          <button
            onClick={() => runSweep()}
            disabled={!spec || sweepRunning}
            className="pro-primary flex items-center gap-1 h-[24px] px-2.5 rounded-[5px] text-[11px] font-semibold cursor-pointer disabled:opacity-45"
          >
            <Play size={10} /> {sweepRunning ? 'Scanning…' : 'Rescan'}
          </button>
          <button onClick={() => setSweepOpen(false)} className="w-6 h-6 rounded-[5px] grid place-items-center hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer" style={{ color: 'var(--ink2)' }}>
            <X size={13.5} />
          </button>
        </div>
      </div>

      <div className="p-2.5">
        {!spec ? (
          <div className="text-[11.5px] py-6 text-center" style={{ color: 'var(--ink2)' }}>
            Load a sweep-enabled experiment (Mach–Zehnder, HOM dip, Fabry–Pérot, Bell test, Franson, Squeezing) to scan live interference curves.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto cursor-crosshair select-none"
            onClick={scrubToClientX}
            onMouseMove={(e) => { if (e.buttons === 1) scrubToClientX(e); }}
          >
            {/* Scope Graticule */}
            {[0, 0.25, 0.5, 0.75, 1].map((u) => {
              const y = padT + u * (H - padT - padB);
              return <line key={u} x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border)" strokeDasharray="2 3" />;
            })}

            {/* Multi-channel Traces */}
            {watch.map((w, idx) => {
              if (points.length < 2) return null;
              const d = points
                .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y[w] ?? 0).toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={w}
                  d={d}
                  fill="none"
                  stroke={TRACE_COLORS[idx % TRACE_COLORS.length]}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Live Scrub Cursor synced to current optical bench parameter! */}
            {currentX !== null && currentX >= minX && currentX <= maxX && (
              <g>
                <line x1={sx(currentX)} x2={sx(currentX)} y1={padT} y2={H - padB} stroke="#0A84FF" strokeWidth="1.5" strokeDasharray="3 2" />
                <circle cx={sx(currentX)} cy={padT + 4} r="3.5" fill="#0A84FF" />
              </g>
            )}

            {/* Axis Labels */}
            <text x={padL} y={H - 6} fontSize="9.5" fontFamily="monospace" fill="var(--ink2)">{minX}</text>
            <text x={(padL + W - padR) / 2} y={H - 6} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="var(--ink2)">
              Click / drag curve to tune bench ({spec.param})
            </text>
            <text x={W - padR} y={H - 6} textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="var(--ink2)">{maxX}</text>
          </svg>
        )}

        {watch.length > 0 && (
          <div className="flex items-center justify-between px-1 pt-1 text-[10.5px] font-mono" style={{ color: 'var(--ink2)' }}>
            <div className="flex items-center gap-3">
              {watch.map((w, i) => (
                <span key={w} className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ background: TRACE_COLORS[i % TRACE_COLORS.length] }} />
                  {w}
                </span>
              ))}
            </div>
            <span>{sweepData?.ms ? `${Math.round(sweepData.ms)} ms · ${points.length} pts` : ''}</span>
          </div>
        )}
      </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
