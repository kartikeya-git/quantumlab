import React, { useMemo } from 'react';
import * as k from '../anatomy/iso-kit.mjs';
import type { PresetItem } from '../types';

// Miniature real Anatomy iso-kit four-tone blueprint preview for every card in the 14-Experiment Gallery!
export const PresetMiniPlate: React.FC<{ preset: PresetItem; theme: 'dark' | 'light' }> = ({ preset, theme }) => {
  const svgInner = useMemo(() => {
    const comps = preset.scene.components || [];
    if (comps.length === 0) return '';
    const xs = comps.map((c) => c.pos[0]);
    const ys = comps.map((c) => c.pos[1]);
    const minX = Math.min(...xs) - 70;
    const maxX = Math.max(...xs) + 70;
    const minY = Math.min(...ys) - 70;
    const maxY = Math.max(...ys) + 70;
    const plan = { x: minX, y: minY, w: Math.max(maxX - minX, 260), d: Math.max(maxY - minY, 180), r: 16 };
    const P = k.fitProjection(
      [...k.boxCorners(plan, -20, 0), [minX, minY, 70], [maxX, maxY, 70]],
      240,
      106,
      { pad: 8, headroom: 4, azimuth: 38, elevation: 30 },
    );

    const out: string[] = [];
    out.push(k.solidSvg(k.slabOf(plan, -18, 18, P, 4), { tone: 'lo' }));

    // Subtle schematic guide connecting components in preset order
    if (comps.length >= 2) {
      const byId = Object.fromEntries(comps.map((c) => [c.id, c]));
      for (const f of preset.scene.fibers || []) {
        const a = byId[f.a[0]];
        const b = byId[f.b[0]];
        if (!a || !b) continue;
        const pA = k.iso([a.pos[0], a.pos[1], 16], P);
        const pB = k.iso([b.pos[0], b.pos[1], 16], P);
        out.push(`<path d="M${pA[0].toFixed(1)},${pA[1].toFixed(1)} Q${((pA[0] + pB[0]) / 2).toFixed(1)},${((pA[1] + pB[1]) / 2 + 8).toFixed(1)} ${pB[0].toFixed(1)},${pB[1].toFixed(1)}" fill="none" stroke="var(--anatomy-blue)" stroke-width="1.3" opacity="0.8"/>`);
      }
      const laser = comps.find((c) => ['laser', 'sld', 'emitter', 'fock', 'entangled'].includes(c.type));
      if (laser) {
        const p0 = k.iso([laser.pos[0], laser.pos[1], 34], P);
        const rad = (laser.yaw * Math.PI) / 180;
        const p1 = k.iso([laser.pos[0] + Math.cos(rad) * 180, laser.pos[1] + Math.sin(rad) * 180, 34], P);
        out.push(`<line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}" stroke="var(--anatomy-red)" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>`);
      }
    }

    const sorted = [...comps].sort((a, b) => k.depthOf([a.pos[0], a.pos[1], 0], P) - k.depthOf([b.pos[0], b.pos[1], 0], P));
    for (const c of sorted) {
      const isSource = ['laser', 'emitter', 'sld', 'fock', 'entangled'].includes(c.type);
      const isCube = c.type === 'bs' || c.type === 'pbs' || c.type === 'spdc';
      const w = isSource ? 58 : 28;
      const d = 28;
      const h = isSource ? 38 : 42;
      const box = { x: c.pos[0] - w / 2, y: c.pos[1] - d / 2, w, d, r: 3 };
      out.push(k.solidSvg(k.slabOf(box, 0, h, P, 3), { tone: isCube ? 'hi' : 'mid', lit: isCube || isSource }));
    }
    return out.join('');
  }, [preset]);

  return (
    <div className="iso rounded-lg overflow-hidden border mb-1" data-theme={theme} style={{ borderColor: 'var(--border)', background: 'var(--anatomy-card)' }}>
      <svg viewBox="0 0 240 106" className="iso-svg w-full h-[86px]" dangerouslySetInnerHTML={{ __html: svgInner }} />
    </div>
  );
};
