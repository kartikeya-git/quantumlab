import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Search,
  CheckCircle2,
  Box,
  ChevronLeft,
  RotateCcw,
  RotateCw,
  Copy,
  Trash2,
  Crosshair,
  Grid2x2,
} from 'lucide-react';
import { useStudio } from '../store';
import { fmtPower, fmtRate } from '../models';
import { AnatomyCutaway, cutawayTitleFor } from './AnatomyCutaway';
import { AnatomyPartIcon } from './AnatomyPartIcon';
import { SweepOscilloscope } from './SweepOscilloscope';
import { PresetMiniPlate } from './PresetMiniPlate';
import { LabReportModal } from './LabReportModal';
import { evaluateMissions } from '../missions';
import type { ComponentItem, ComponentSpec, DetectorReading } from '../types';

// Animated Floating Anatomy Hover Card anchored beside hovered 3D optics on the WebGPU table!
const BenchAnatomyHoverCard: React.FC<{
  comp: ComponentItem;
  spec?: ComponentSpec;
  det?: DetectorReading;
  pt: { x: number; y: number };
  theme: 'dark' | 'light';
  leftBound: number;
  rightBound: number;
}> = ({ comp, spec, det, pt, theme, leftBound, rightBound }) => {
  const [exploded, setExploded] = useState(false);

  useEffect(() => {
    setExploded(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setExploded(true));
    });
    return () => cancelAnimationFrame(id);
  }, [comp.id]);

  // Summarize key live parameter or detector count rate
  const liveStat = useMemo(() => {
    if (det) {
      if (det.rate !== undefined) return `Rate · ${fmtRate(det.rate)}`;
      if (det.power_w !== undefined) return `Power · ${fmtPower(det.power_w)}`;
      if (det.noise_db !== undefined) return `Noise · ${det.noise_db.toFixed(1)} dB`;
      if (det.photon_flux !== undefined) return `Flux · ${fmtRate(det.photon_flux)}`;
    }
    const p = comp.params || {};
    if (p.phase_deg !== undefined) return `Phase · ${Number(p.phase_deg).toFixed(1)}°`;
    if (p.angle_deg !== undefined) return `Axis · ${Number(p.angle_deg).toFixed(1)}°`;
    if (p.wavelength_nm !== undefined) return `λ · ${p.wavelength_nm} nm`;
    if (p.R !== undefined) return `Reflectivity · ${Math.round(Number(p.R) * 100)}%`;
    if (p.f_mm !== undefined) return `Focal f · ${p.f_mm} mm`;
    if (p.shift_um !== undefined) return `Delay · ${p.shift_um} μm`;
    return `Pos (${comp.pos[0]}, ${comp.pos[1]}) mm · ${comp.yaw}°`;
  }, [comp, det]);

  const cardW = 258;
  const cardH = 104;
  // Place neatly to the right of the optic unless near the right inspector, then flip left
  const preferRight = pt.x + 42 + cardW < rightBound;
  const x = preferRight
    ? Math.max(leftBound, Math.min(rightBound - cardW, pt.x + 36))
    : Math.max(leftBound, Math.min(rightBound - cardW, pt.x - cardW - 44));
  const y = Math.max(126, Math.min(window.innerHeight - 92 - cardH, pt.y - cardH * 0.4));

  return (
    <div
      className="glass-strong fixed z-30 pointer-events-none rounded-xl p-2 flex items-center gap-2.5 transition-all duration-150"
      style={{
        left: x,
        top: y,
        width: cardW,
        borderColor: 'var(--border-hi)',
      }}
    >
      <div
        className="blueprint-surface w-[94px] h-[74px] flex-none rounded-lg border overflow-hidden"
        style={{ borderColor: 'var(--border)' }}
      >
        <AnatomyPartIcon type={comp.type} hovered={exploded} theme={theme} className="w-full h-full" />
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="text-[10px] font-medium uppercase tracking-wider truncate" style={{ color: 'var(--ink2)' }}>
          {spec?.group || 'Optic'}
        </div>
        <div className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
          {comp.name || spec?.label || comp.type}
        </div>
        <div className="text-[11.5px] font-mono truncate" style={{ color: 'var(--orange)' }}>
          {liveStat}
        </div>
        <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--ink2)' }}>
          Click to tune · Dbl-click cutaway
        </div>
      </div>
    </div>
  );
};

// Isolated 3D-projection layer: subscribes to `projected` & `hoveredId` alone so camera orbits
// and 3D hovers NEVER re-render the 47 Optics Library cards or modals!
const ProjectedBenchLayers: React.FC<{ canvasLeft: number; canvasRight: number }> = React.memo(({ canvasLeft, canvasRight }) => {
  const scene = useStudio((s) => s.scene);
  const catalog = useStudio((s) => s.catalog);
  const sim = useStudio((s) => s.sim);
  const projected = useStudio((s) => s.projected);
  const theme = useStudio((s) => s.theme);
  const zen = useStudio((s) => s.zen);
  const hoveredId = useStudio((s) => s.hoveredId);
  const inWorldCutawayId = useStudio((s) => s.inWorldCutawayId);
  const cutawayFullScreen = useStudio((s) => s.cutawayFullScreen);
  const openInWorldCutaway = useStudio((s) => s.openInWorldCutaway);
  const setCutawayFullScreen = useStudio((s) => s.setCutawayFullScreen);
  const setInspTab = useStudio((s) => s.setInspTab);

  const detectorOleds = useMemo(() => {
    if (!sim?.detectors) return [];
    const entries = Object.entries(sim.detectors);
    const total = entries.reduce((sum, [, d]) => sum + (d.rate ?? d.photon_flux ?? 0), 0);
    return entries
      .map(([id, d], idx) => {
        const comp = scene.components.find((c) => c.id === id);
        const pt = projected[id];
        if (!comp || !pt || pt.behind) return null;
        const rate = d.rate ?? d.photon_flux ?? 0;
        const pct = total > 0 ? Math.round((rate / total) * 100) : 0;
        const label = comp.name || id.toUpperCase();
        const text = d.rate !== undefined ? fmtRate(d.rate) : d.power_w !== undefined ? fmtPower(d.power_w) : d.noise_db !== undefined ? `${d.noise_db.toFixed(1)} dB` : fmtRate(d.photon_flux);
        return { id, label, text, pct, x: pt.x, y: pt.y, accent: idx % 2 === 0 ? '#E55353' : '#60A5FA' };
      })
      .filter(Boolean) as Array<{ id: string; label: string; text: string; pct: number; x: number; y: number; accent: string }>;
  }, [sim, scene.components, projected]);

  const hovComp = hoveredId ? scene.components.find((c) => c.id === hoveredId) || null : null;
  const hovPt = hoveredId ? projected[hoveredId] : null;
  const iwComp = scene.components.find((c) => c.id === inWorldCutawayId) || null;
  const iwPt = inWorldCutawayId ? projected[inWorldCutawayId] : null;

  const iwW = Math.min(540, Math.max(400, Math.round(window.innerWidth * 0.36)));
  const iwH = 472;
  const iwX = iwPt ? Math.max(canvasLeft, Math.min(canvasRight - iwW, iwPt.x - iwW * 0.45)) : canvasLeft + 12;
  const iwY = iwPt ? Math.max(122, Math.min(window.innerHeight - 90 - iwH, iwPt.y - iwH * 0.72)) : 124;

  return (
    <>
      {detectorOleds.map((d) => (
        <div
          key={d.id}
          className="pro-lcd fixed z-10 pointer-events-none rounded-xl px-2.5 py-1.5 min-w-[96px] tabular-nums"
          style={{
            left: Math.min(canvasRight - 48, Math.max(canvasLeft + 52, d.x)),
            top: Math.max(76, d.y),
            transform: 'translate(-50%, -118%)',
          }}
        >
          <div className="flex justify-between gap-2 text-[9.5px] uppercase tracking-wider" style={{ color: '#9C9CA7' }}>
            <span className="truncate max-w-[74px]">{d.label}</span>
            <span>{d.pct}%</span>
          </div>
          <div className="text-[13px] font-semibold font-mono" style={{ color: '#F4F5FA' }}>{d.text}</div>
          <div className="mt-1 h-[3px] rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.12)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, d.pct)}%`, background: d.accent }} />
          </div>
        </div>
      ))}

      {hovComp && hovPt && !hovPt.behind && hovComp.id !== inWorldCutawayId && !cutawayFullScreen && !zen && (
        <BenchAnatomyHoverCard
          comp={hovComp}
          spec={catalog?.components[hovComp.type]}
          det={sim?.detectors?.[hovComp.id]}
          pt={hovPt}
          theme={theme}
          leftBound={canvasLeft}
          rightBound={canvasRight}
        />
      )}

      <AnimatePresence>
        {iwComp && iwPt && !iwPt.behind && !cutawayFullScreen && (
          <motion.div key={`iw-${iwComp.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
            <svg className="fixed inset-0 w-full h-full z-20 pointer-events-none">
              <line x1={iwX + iwW * 0.5} y1={iwY + iwH} x2={iwPt.x} y2={iwPt.y + 24} stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 3" />
              <circle cx={iwPt.x} cy={iwPt.y + 24} r="4.5" fill="var(--accent)" stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="pro-popover fixed z-30 rounded-2xl overflow-hidden flex flex-col"
              style={{ left: iwX, top: iwY, width: iwW }}
            >
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full flex-none" style={{ background: 'var(--accent)' }} />
                  <span className="text-[12px] font-semibold truncate">{cutawayTitleFor(iwComp)}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-none">
                  <button
                    onClick={() => setCutawayFullScreen(true)}
                    className="pro-primary h-[24px] px-2.5 rounded-full text-[10.5px] font-medium cursor-pointer whitespace-nowrap"
                    title="Expand to Full-Screen Anatomy Theater"
                  >
                    Expand
                  </button>
                  <button
                    onClick={() => { openInWorldCutaway(null); setInspTab('anatomy'); }}
                    className="pro-key h-[24px] px-2.5 rounded-full text-[10.5px] font-medium cursor-pointer whitespace-nowrap"
                    style={{ color: 'var(--ink2)' }}
                  >
                    Inspector →
                  </button>
                  <button
                    onClick={() => openInWorldCutaway(null)}
                    className="w-6 h-6 rounded-full grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer"
                    style={{ color: 'var(--ink2)' }}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
              <div className="p-2.5">
                <AnatomyCutaway comp={iwComp} size="bench" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export const Overlays: React.FC = () => {
  const scene = useStudio((s) => s.scene);
  const catalog = useStudio((s) => s.catalog);
  const sim = useStudio((s) => s.sim);
  const theme = useStudio((s) => s.theme);
  const sweepOpen = useStudio((s) => s.sweepOpen);
  const zen = useStudio((s) => s.zen);
  const mode = useStudio((s) => s.mode);
  const selectedId = useStudio((s) => s.selectedId);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const inspectorWide = useStudio((s) => s.inspectorWide);
  const inWorldCutawayId = useStudio((s) => s.inWorldCutawayId);
  const cutawayFullScreen = useStudio((s) => s.cutawayFullScreen);
  const setCutawayFullScreen = useStudio((s) => s.setCutawayFullScreen);
  const radialPos = useStudio((s) => s.radialPos);
  const missionIdx = useStudio((s) => s.missionIdx);
  const missionsDone = useStudio((s) => s.missionsDone);
  const missionCollapsed = useStudio((s) => s.missionCollapsed);
  const cmdOpen = useStudio((s) => s.cmdOpen);
  const galleryOpen = useStudio((s) => s.galleryOpen);
  const partsDrawerOpen = useStudio((s) => s.partsDrawerOpen);
  const activePresetId = useStudio((s) => s.activePresetId);
  const aimingFromId = useStudio((s) => s.aimingFromId);
  const wiringFrom = useStudio((s) => s.wiringFrom);
  const placingPartType = useStudio((s) => s.placingPartType);
  const placingYaw = useStudio((s) => s.placingYaw);
  const tableSize = useStudio((s) => s.tableSize);

  const selectPart = useStudio((s) => s.selectPart);
  const openInWorldCutaway = useStudio((s) => s.openInWorldCutaway);
  const setAimingFromId = useStudio((s) => s.setAimingFromId);
  const setPlacingPart = useStudio((s) => s.setPlacingPart);
  const rotatePlacingYaw = useStudio((s) => s.rotatePlacingYaw);
  const setWiringFrom = useStudio((s) => s.setWiringFrom);
  const setTableSize = useStudio((s) => s.setTableSize);
  const setInspTab = useStudio((s) => s.setInspTab);
  const setRadialPos = useStudio((s) => s.setRadialPos);
  const triggerWavePulse = useStudio((s) => s.triggerWavePulse);
  const rotatePart = useStudio((s) => s.rotatePart);
  const togglePartMode = useStudio((s) => s.togglePartMode);
  const duplicatePart = useStudio((s) => s.duplicatePart);
  const deletePart = useStudio((s) => s.deletePart);
  const setWavesOn = useStudio((s) => s.setWavesOn);
  const wavesOn = useStudio((s) => s.wavesOn);
  const setZen = useStudio((s) => s.setZen);
  const nextMission = useStudio((s) => s.nextMission);
  const toggleMissionCollapsed = useStudio((s) => s.toggleMissionCollapsed);
  const setCmdOpen = useStudio((s) => s.setCmdOpen);
  const setGalleryOpen = useStudio((s) => s.setGalleryOpen);
  const setPartsDrawerOpen = useStudio((s) => s.setPartsDrawerOpen);
  const loadPreset = useStudio((s) => s.loadPreset);
  const addComponent = useStudio((s) => s.addComponent);

  const [cmdQuery, setCmdQuery] = useState('');
  const [partQuery, setPartQuery] = useState('');
  const [partCategory, setPartCategory] = useState<string>('All');
  const [hoveredShelfType, setHoveredShelfType] = useState<string | null>(null);

  const selComp = scene.components.find((c) => c.id === selectedId) || null;
  const iwComp = scene.components.find((c) => c.id === inWorldCutawayId) || null;

  const canvasLeft = !zen ? (partsDrawerOpen ? 256 : 0) : 0;
  const canvasRightInset = !zen ? (inspectorOpen ? (inspectorWide ? 490 : 368) : 0) : 0;
  const canvasRight = window.innerWidth - canvasRightInset;

  const missions = useMemo(
    () => evaluateMissions({ presetId: activePresetId, scene, sim, mode, inWorldCutawayId, sweepOpen }),
    [activePresetId, scene, sim, mode, inWorldCutawayId, sweepOpen],
  );
  const safeMissionIdx = missionIdx % Math.max(missions.length, 1);
  const curMission = missions[safeMissionIdx] || missions[0];

  // Component shelf categories + filtered flat 3D icon cards
  const shelfCategories = useMemo(() => {
    if (!catalog) return ['All'];
    const set = new Set<string>();
    for (const sp of Object.values(catalog.components)) set.add(sp.group);
    return ['All', ...set];
  }, [catalog]);

  const shortCatLabel = (g: string) => {
    const lo = g.toLowerCase();
    if (g === 'All') return 'All';
    if (lo.includes('source')) return 'Sources';
    if (lo.includes('mirror')) return 'Mirrors';
    if (lo.includes('split')) return 'Splitters';
    if (lo.includes('polar')) return 'Polarisation';
    if (lo.includes('phase') || lo.includes('delay')) return 'Phase';
    if (lo.includes('mode') || lo.includes('spatial')) return 'Modes';
    if (lo.includes('lens') || lo.includes('filter')) return 'Lenses';
    if (lo.includes('fibre') || lo.includes('fiber')) return 'Fibre';
    if (lo.includes('detect')) return 'Detectors';
    return g.split(' ')[0];
  };

  const partBlurb = (type: string, group: string, about?: string) => {
    if (about) return about;
    const map: Record<string, string> = {
      laser: 'Coherent monochromatic beam with tunable wavelength, power & linewidth.',
      emitter: 'Single-photon quantum dot emitter with sub-Poissonian antibunching g²(0) → 0.',
      sld: 'Broadband superluminescent diode with short coherence length for low-coherence interferometry.',
      fock: 'Pure n-photon Fock state source for Hong–Ou–Mandel & non-classical interference.',
      entangled: 'Bell-state entangled photon-pair source for CHSH & teleportation benches.',
      spdc: 'Nonlinear crystal converting pump photons into correlated signal & idler pairs.',
      shg: 'Second-harmonic crystal doubling optical frequency (λ → λ/2).',
      mirror: 'High-reflectivity dielectric mirror on precision kinematic mount.',
      bs: 'Non-polarising 50:50 beam splitter cube with symmetric π/2 phase shift.',
      pbs: 'Polarising beam splitter transmitting H and reflecting V polarisation.',
      dichroic: 'Wavelength-selective dichroic beam splitter separating pump & signal bands.',
      retro: 'Precision corner-cube delay stage shifting optical path length by μm.',
      phase: 'Piezo-actuated phase shifter introducing continuous optical phase φ.',
      hwp: 'Half-wave plate rotating linear polarisation by 2θ on the Poincaré sphere.',
      qwp: 'Quarter-wave plate converting linear ↔ circular polarisation states.',
      polarizer: 'High-extinction linear polariser projecting onto axis θ.',
      isolator: 'Faraday optical isolator transmitting forward while blocking back-reflections.',
      faraday: 'Non-reciprocal 45° magneto-optic Faraday rotator in permanent ring magnet.',
      pockels: 'Electro-optic Pockels cell providing fast voltage-controlled phase modulation.',
      lens: 'AR-coated thin spherical lens transforming Gaussian beam waist & divergence.',
      spad: 'Single-photon avalanche photodiode with realistic quantum efficiency & dark counts.',
      powermeter: 'Calibrated optical power meter measuring continuous-wave beam power.',
      bhd: 'Balanced homodyne detector measuring quadrature noise below the shot-noise limit.',
      collimator: 'Free-space ↔ single-mode fibre FC/APC coupler with mode-overlap efficiency.',
    };
    return map[type] || `${group} — drag directly onto the 3D optical breadboard or click to assemble.`;
  };

  const filteredParts = useMemo(() => {
    if (!catalog) return [];
    const q = partQuery.trim().toLowerCase();
    const out: Array<{ type: string; label: string; group: string; about?: string }> = [];
    for (const [type, sp] of Object.entries(catalog.components)) {
      if (partCategory !== 'All' && sp.group !== partCategory) continue;
      if (q && !sp.label.toLowerCase().includes(q) && !type.toLowerCase().includes(q) && !sp.group.toLowerCase().includes(q)) continue;
      out.push({ type, label: sp.label, group: sp.group, about: sp.about });
    }
    return out;
  }, [catalog, partQuery, partCategory]);

  // Ctrl+K filtered actions
  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const list: Array<{ kind: string; title: string; sub: string; run: () => void }> = [];
    for (const p of catalog?.presets || []) {
      if (!q || p.title.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)) {
        list.push({ kind: 'Experiment', title: p.title, sub: `${p.scene.components.length} optics`, run: () => { loadPreset(p.id); setCmdOpen(false); } });
      }
    }
    for (const [type, sp] of Object.entries(catalog?.components || {})) {
      if (!q || sp.label.toLowerCase().includes(q) || type.includes(q)) {
        list.push({ kind: 'Add Part', title: sp.label, sub: sp.group, run: () => addComponent(type) });
      }
    }
    return list.slice(0, 14);
  }, [catalog, cmdQuery, loadPreset, addComponent, setCmdOpen]);

  return (
    <>
      <ProjectedBenchLayers canvasLeft={canvasLeft} canvasRight={canvasRight} />

      {/* 1.5 Active Cutout Placement Mode, Aim Tool, or 3D Fibre Wiring Banner */}
      {(placingPartType || aimingFromId || wiringFrom) && !zen && (
        <div
          className="pro-popover fixed top-[62px] z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium"
          style={{
            left: (canvasLeft + canvasRight) / 2,
            transform: 'translateX(-50%)',
            borderColor: aimingFromId ? 'var(--ok)' : 'var(--accent)',
            color: 'var(--ink)',
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: aimingFromId ? 'var(--ok)' : 'var(--accent)' }}
          />
          {placingPartType ? (
            <>
              <span>
                <strong>Place {catalog?.components[placingPartType]?.label || placingPartType}:</strong>{' '}
                <span style={{ color: 'var(--ink2)' }}>Click bench to place · {placingYaw}°</span>
              </span>
              <button
                onClick={() => rotatePlacingYaw(45)}
                className="pro-btn-tint h-6 px-2.5 rounded-full text-[11px] font-mono cursor-pointer"
                title="Rotate cutout preview +45° (R)"
              >
                R +45°
              </button>
              <button
                onClick={() => setPlacingPart(null)}
                className="pro-key h-6 px-2.5 rounded-full text-[11px] cursor-pointer"
                style={{ color: 'var(--ink2)' }}
              >
                Cancel
              </button>
            </>
          ) : aimingFromId ? (
            <>
              <span>
                <strong>Aim Tool:</strong> Click any target optic on the bench to align{' '}
                <em>{scene.components.find((c) => c.id === aimingFromId)?.name || aimingFromId}</em>
              </span>
              <button
                onClick={() => setAimingFromId(null)}
                className="pro-key px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer"
                style={{ color: 'var(--ink2)' }}
              >
                Cancel (Esc)
              </button>
            </>
          ) : (
            <>
              <span>
                <strong>Fibre Wiring:</strong> Click another brass FC/APC port to patch from{' '}
                <em>{scene.components.find((c) => c.id === wiringFrom?.id)?.name || wiringFrom?.id}</em> (port {wiringFrom?.port})
              </span>
              <button
                onClick={() => setWiringFrom(null)}
                className="pro-key px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer"
                style={{ color: 'var(--ink2)' }}
              >
                Cancel (Esc)
              </button>
            </>
          )}
        </div>
      )}

      {/* 2. Clean Soft Capsule Selected-Optic HUD (Single Cutaway entry, zero duplicate Theater button!) */}
      <AnimatePresence>
        {selComp && !inWorldCutawayId && !aimingFromId && !placingPartType && !zen && (
          <motion.div
            key="selected-optic-hud"
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="pro-popover fixed top-[62px] z-20 max-w-[calc(100vw-16px)] overflow-x-auto no-scrollbar rounded-full px-3 py-1.5 flex items-center gap-1.5 whitespace-nowrap transition-[left] duration-150"
            style={{
              left: window.innerWidth < 1024 ? window.innerWidth / 2 : (canvasLeft + canvasRight) / 2,
              x: '-50%',
            }}
          >
          <div className="flex items-center gap-1.5 pl-1 pr-2 border-r" style={{ borderColor: 'var(--border)' }}>
            <strong className="text-[12px] font-semibold max-w-[100px] truncate">
              {selComp.name || catalog?.components[selComp.type]?.label || selComp.type}
            </strong>
            <span className="text-[11px] font-mono" style={{ color: 'var(--ink2)' }}>
              {selComp.yaw}°
            </span>
          </div>

          <button
            onClick={() => openInWorldCutaway(selComp.id)}
            className="pro-primary flex items-center gap-1 h-7 px-3 rounded-full text-[11.5px] font-medium cursor-pointer"
            title="Inspect live WebGL Anatomy Cutaway"
          >
            <Box size={13} /> Cutaway
          </button>
          <button
            onClick={() => setAimingFromId(selComp.id)}
            className="pro-btn-ok flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-medium cursor-pointer"
            title="Auto-bisect & aim toward another optic (A)"
          >
            <Crosshair size={13} /> Aim
          </button>

          <div className="recessed-well inline-flex items-center h-7 rounded-full overflow-hidden">
            <button
              onClick={() => rotatePart(selComp.id, -15)}
              className="h-full px-2 hover:bg-[var(--surface-hover)] cursor-pointer flex items-center gap-0.5 text-[11px] font-mono"
              style={{ color: 'var(--ink)' }}
              title="Rotate −15°"
            >
              <RotateCcw size={11} />15°
            </button>
            <div className="w-px h-3.5" style={{ background: 'var(--border)' }} />
            <button
              onClick={() => rotatePart(selComp.id, 45)}
              className="h-full px-2 hover:bg-[var(--surface-hover)] cursor-pointer flex items-center gap-0.5 text-[11px] font-mono"
              style={{ color: 'var(--ink)' }}
              title="Rotate +45° (R)"
            >
              <RotateCw size={11} />45°
            </button>
          </div>

          <button
            onClick={() => togglePartMode(selComp.id)}
            className="h-7 px-2.5 rounded-full text-[11px] font-mono hover:bg-[var(--surface-hover)] cursor-pointer transition"
            style={{ color: selComp.mode ? 'var(--accent)' : 'var(--ink2)' }}
            title="Cycle per-part Real / Ideal physics override"
          >
            {selComp.mode ? selComp.mode : mode}
          </button>

          <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border)' }} />

          <button
            onClick={() => duplicatePart(selComp.id)}
            className="w-7 h-7 rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer"
            style={{ color: 'var(--ink2)' }}
            title="Duplicate optic (D)"
          >
            <Copy size={13} />
          </button>
          <button
            onClick={() => deletePart(selComp.id)}
            className="w-7 h-7 rounded-full hover:bg-rose-500/15 grid place-items-center cursor-pointer"
            style={{ color: 'var(--beam)' }}
            title="Delete optic (Del)"
          >
            <Trash2 size={13} />
          </button>
          <button
            onClick={() => selectPart(null)}
            className="w-7 h-7 rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer"
            style={{ color: 'var(--ink2)' }}
            title="Deselect (Esc)"
          >
            <X size={13} />
          </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3.2 Full-Screen Interactive Anatomy Cutaway Theater */}
      <AnimatePresence>
        {cutawayFullScreen && (
          <motion.div
            key="anatomy-theater-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-5"
            onClick={() => setCutawayFullScreen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="pro-popover w-[1120px] max-w-[94vw] max-h-[92vh] rounded-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2 h-2 rounded-full flex-none" style={{ background: 'var(--accent)' }} />
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold tracking-tight truncate">{cutawayTitleFor(selComp || iwComp || scene.components[0])}</div>
                    <div className="text-[11px]" style={{ color: 'var(--ink2)' }}>
                      Full-Screen Anatomy Theater · Switch any bench optic below · Live WebGL physics sync
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-none">
                  <button
                    onClick={() => {
                      const id = selComp?.id || iwComp?.id || scene.components[0]?.id || null;
                      setCutawayFullScreen(false);
                      if (id) openInWorldCutaway(id);
                    }}
                    className="pro-primary h-[28px] px-3.5 rounded-full text-[11.5px] font-medium cursor-pointer"
                  >
                    Pin on Bench
                  </button>
                  <button
                    onClick={() => setCutawayFullScreen(false)}
                    className="w-7 h-7 rounded-[6px] grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer"
                    style={{ color: 'var(--ink2)' }}
                    title="Close (Esc)"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1 px-4 py-2 border-b overflow-x-auto no-scrollbar" style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)' }}>
                {scene.components.map((c) => {
                  const active = (selComp?.id || iwComp?.id) === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => selectPart(c.id)}
                      className={`h-[26px] px-2.5 rounded-[6px] text-[11px] cursor-pointer whitespace-nowrap transition ${active ? 'seg-active font-semibold' : 'hover:bg-[var(--surface-hover)] font-medium'}`}
                      style={{ color: active ? 'var(--ink)' : 'var(--ink2)' }}
                    >
                      {c.name || catalog?.components[c.type]?.label || c.type}
                    </button>
                  );
                })}
              </div>

              <div className="p-4 overflow-y-auto">
                <AnatomyCutaway comp={selComp || iwComp || scene.components[0]} size="full" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3.5 Collapsible Live Sweep Oscilloscope */}
      <SweepOscilloscope />

      {/* 4. Guided Lab Challenges Popover (Animated Spring Entrance above Dock) */}
      <AnimatePresence>
        {!zen && !missionCollapsed && (
          <motion.section
            key="lab-challenges-popover"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
            className="pro-popover fixed bottom-[92px] z-30 w-[336px] rounded-[14px] p-3.5 flex flex-col gap-2 transition-[left] duration-150"
            style={{
              left: (canvasLeft + canvasRight) / 2,
              x: '-50%',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: 'var(--accent)' }} />
                Lab Challenge {safeMissionIdx + 1} / {missions.length}
              </span>
              <button onClick={toggleMissionCollapsed} className="text-[11px] cursor-pointer px-2 py-0.5 rounded-full hover:bg-[var(--surface-hover)]" style={{ color: 'var(--ink2)' }}>
                Hide
              </button>
            </div>
            <div className="text-[13px] font-semibold tracking-tight">{curMission.title}</div>
            <div className="text-[11.5px] leading-snug" style={{ color: 'var(--ink2)' }}>{curMission.desc}</div>
            <div className="h-1.5 rounded-full overflow-hidden mt-0.5" style={{ background: 'rgba(156,156,167,0.18)' }}>
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{ width: `${curMission.pct.toFixed(0)}%`, background: 'var(--accent)' }}
              />
            </div>
            <div className="flex justify-between items-center text-[11px] tabular-nums" style={{ color: 'var(--ink2)' }}>
              {curMission.done || missionsDone[safeMissionIdx] ? (
                <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--ok)' }}>
                  <CheckCircle2 size={13} /> Completed
                </span>
              ) : (
                <span>{curMission.stat}</span>
              )}
              <button onClick={nextMission} className="cursor-pointer font-semibold hover:underline" style={{ color: 'var(--cobalt-hi)' }}>Next →</button>
            </div>
            <div className="pt-2 mt-0.5 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border)' }}>
              {missions.map((m, idx) => (
                <div key={m.id} className="flex items-center justify-between text-[11px]" style={{ color: m.done ? 'var(--ok)' : idx === safeMissionIdx ? 'var(--ink)' : 'var(--ink2)' }}>
                  <span className="flex items-center gap-1.5 truncate">
                    <CheckCircle2 size={11} style={{ opacity: m.done ? 1 : 0.35 }} />
                    <span className="truncate">{m.title}</span>
                  </span>
                  <span className="font-mono text-[10px]">{m.done ? '✓' : `${Math.round(m.pct)}%`}</span>
                </div>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 5. Animated Flush Optics Library Sidebar (256px, left: 0) with Layout-Animated 3D Anatomy Cards */}
      <AnimatePresence>
        {partsDrawerOpen && !zen && (
          <motion.aside
            key="optics-library-drawer"
            initial={{ x: -260, opacity: 0.4 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -260, opacity: 0.4 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className="pro-dock-left fixed left-0 top-[52px] bottom-0 z-30 lg:z-20 w-[256px] max-w-[86vw] flex flex-col overflow-hidden"
          >
          <div className="flex items-center justify-between px-3.5 h-[42px] border-b flex-none" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[12.5px] tracking-tight">Optics Library</span>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--ink2)' }}>
                {filteredParts.length}
              </span>
            </div>
            <button
              onClick={() => setPartsDrawerOpen(false)}
              className="w-6 h-6 rounded-[5px] grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer"
              style={{ color: 'var(--ink2)' }}
              title="Collapse Optics Library"
            >
              <ChevronLeft size={14} />
            </button>
          </div>

          <div className="px-3.5 py-2.5 border-b flex flex-col gap-2 flex-none" style={{ borderColor: 'var(--border)' }}>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                value={partQuery}
                onChange={(e) => setPartQuery(e.target.value)}
                placeholder="Search 47 components…"
                className="recessed-well pro-input w-full h-8 rounded-full pl-8 pr-3 text-[12px]"
                style={{ color: 'var(--ink)' }}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {shelfCategories.map((cat) => {
                const active = partCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setPartCategory(cat)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer whitespace-nowrap transition ${active ? 'seg-active font-medium' : 'hover:bg-[var(--surface-hover)]'}`}
                    style={{ color: active ? 'var(--ink)' : 'var(--ink2)' }}
                  >
                    {shortCatLabel(cat)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Column 3D Anatomy Hardware Cards (Zero-lag lightweight CSS hover + Anatomy spring-explode) */}
          <div
            onMouseLeave={() => setHoveredShelfType(null)}
            className="flex-1 overflow-y-auto p-2.5 grid grid-cols-2 gap-2 content-start"
          >
            {filteredParts.map((it) => {
              const isHov = hoveredShelfType === it.type;
              const isPlacing = placingPartType === it.type;
              return (
                <button
                  key={it.type}
                  draggable
                  onMouseEnter={() => setHoveredShelfType(it.type)}
                  onMouseLeave={() => setHoveredShelfType((prev) => (prev === it.type ? null : prev))}
                  onDragStart={(e) => {
                    setHoveredShelfType(null);
                    setPlacingPart(it.type);
                    e.dataTransfer.setData('application/x-quantumlab-part', it.type);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onDragEnd={() => {
                    setHoveredShelfType(null);
                    if (useStudio.getState().placingPartType === it.type) setPlacingPart(null);
                  }}
                  onClick={() => setPlacingPart(isPlacing ? null : it.type)}
                  className={`${isPlacing ? 'pro-btn-tint' : 'pro-key'} relative rounded-xl p-1.5 flex flex-col items-center gap-0.5 cursor-grab active:cursor-grabbing text-center hover:-translate-y-0.5 transition-transform duration-150`}
                  title={`Click or drag ${it.label} onto the 3D table to preview cutout & place`}
                >
                  <AnatomyPartIcon type={it.type} hovered={isHov || isPlacing} theme={theme} className="w-full h-[54px]" />
                  <span className="text-[11px] font-medium leading-tight line-clamp-2 w-full px-0.5" style={{ color: isPlacing ? 'var(--accent-hi)' : 'var(--ink)' }}>
                    {it.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Live Hover Hint + Breadboard Size Footer */}
          <div className="px-3.5 py-2 border-t text-[11px] leading-snug min-h-[42px] flex items-center justify-between gap-2 flex-none" style={{ borderColor: 'var(--border)', background: 'var(--surface-recessed)', color: 'var(--ink2)' }}>
            {hoveredShelfType && catalog?.components[hoveredShelfType] ? (
              <div className="line-clamp-2">
                <strong style={{ color: 'var(--ink)' }}>{catalog.components[hoveredShelfType].label}:</strong>{' '}
                {partBlurb(hoveredShelfType, catalog.components[hoveredShelfType].group, catalog.components[hoveredShelfType].about)}
              </div>
            ) : (
              <>
                <span className="truncate">Drag or click to assemble</span>
                <button
                  onClick={() => {
                    const sizes: [number, number][] = [[1800, 1200], [2400, 1500], [3200, 1800], [1400, 900]];
                    const idx = sizes.findIndex(([w, d]) => w === tableSize[0] && d === tableSize[1]);
                    setTableSize(sizes[(idx + 1) % sizes.length]);
                  }}
                  className="pro-key flex items-center gap-1 h-[24px] px-2 rounded-[5px] text-[10.5px] font-mono flex-none cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                  title="Cycle Optical Breadboard Dimensions"
                >
                  <Grid2x2 size={11} style={{ color: 'var(--ink2)' }} />
                  {(tableSize[0] / 1000).toFixed(1)}×{(tableSize[1] / 1000).toFixed(1)}m
                </button>
              </>
            )}
          </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* 7. Radial Action Wheel (Right-click or Space) */}
      {radialPos && (
        <div
          className="fixed inset-0 z-40"
          onPointerDown={(e) => { if (e.target === e.currentTarget) setRadialPos(null); }}
        >
          <div
            className="fixed w-[216px] h-[216px] -ml-[108px] -mt-[108px]"
            style={{
              left: Math.min(window.innerWidth - 120, Math.max(120, radialPos.x)),
              top: Math.min(window.innerHeight - 120, Math.max(120, radialPos.y)),
            }}
          >
            <div className="pro-popover absolute inset-[44px] rounded-full grid place-items-center text-center text-[11px] font-medium p-2" style={{ color: 'var(--ink2)' }}>
              Quick<br />Actions
            </div>
            {[
              { label: 'Table Cutaway', x: 0, y: -82, run: () => openInWorldCutaway(selectedId || scene.components[0]?.id || null) },
              { label: 'Rotate +45°', x: 78, y: -38, run: () => selectedId && rotatePart(selectedId, 45) },
              { label: 'E-Field Waves', x: 78, y: 38, run: () => setWavesOn(!wavesOn) },
              { label: 'Fire Pulse', x: 0, y: 82, run: triggerWavePulse },
              { label: 'Patch-Bay', x: -78, y: 38, run: () => setInspTab('patchbay') },
              { label: 'Zen Mode', x: -78, y: -38, run: () => setZen(!zen) },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => { setRadialPos(null); item.run(); }}
                className="pro-popover absolute left-1/2 top-1/2 w-[96px] -ml-[48px] -mt-[15px] py-1.5 px-2 rounded-[10px] text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] transition"
                style={{ transform: `translate(${item.x}px, ${item.y}px)`, color: 'var(--ink)' }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 8. Animated Raycast / Spotlight Command Palette (⌘K) */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            key="cmd-palette-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start justify-center pt-[14vh]"
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 480, damping: 34 }}
              className="pro-popover w-[520px] max-w-[92vw] rounded-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                <Search size={15} style={{ color: 'var(--accent-hi)' }} />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Jump to experiment or add any optical part…"
                  className="pro-input-bare flex-1 bg-transparent border-0 outline-none text-[13.5px]"
                  style={{ color: 'var(--ink)' }}
                />
                <button onClick={() => setCmdOpen(false)} className="w-6 h-6 rounded-full grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer" style={{ color: 'var(--ink2)' }}><X size={14} /></button>
              </div>
              <div className="max-h-[340px] overflow-y-auto p-1.5 flex flex-col gap-0.5">
                {cmdMatches.map((m, i) => (
                  <button
                    key={i}
                    onClick={m.run}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-left cursor-pointer hover:bg-[var(--surface-hover)] transition"
                  >
                    <div>
                      <div className="text-[12.5px] font-medium" style={{ color: 'var(--ink)' }}>{m.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--ink2)' }}>{m.sub}</div>
                    </div>
                    <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full" style={{ background: m.kind === 'Experiment' ? 'var(--accent-soft)' : 'var(--surface-2)', color: m.kind === 'Experiment' ? 'var(--accent-hi)' : 'var(--ink2)' }}>
                      {m.kind}
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 9. Animated Visual 14-Experiment Gallery Modal */}
      <AnimatePresence>
        {galleryOpen && (
          <motion.div
            key="exp-gallery-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/58 backdrop-blur-sm flex items-center justify-center p-6"
            onClick={() => setGalleryOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 440, damping: 34 }}
              className="pro-popover w-[860px] max-w-[95vw] max-h-[84vh] rounded-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <div className="text-[14.5px] font-semibold tracking-tight">Experiment Gallery</div>
                  <div className="text-[11.5px]" style={{ color: 'var(--ink2)' }}>All {catalog?.presets.length || 14} physics-verified optical benches — click any card to load live</div>
                </div>
                <button onClick={() => setGalleryOpen(false)} className="w-7 h-7 rounded-full grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer" style={{ color: 'var(--ink2)' }}><X size={16} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(catalog?.presets || []).map((p) => {
                  const active = p.id === activePresetId;
                  return (
                    <motion.button
                      key={p.id}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => loadPreset(p.id)}
                      className="text-left rounded-xl p-3 border flex flex-col gap-1.5 cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        background: active ? 'var(--accent-soft)' : 'var(--surface-2)',
                      }}
                    >
                      <PresetMiniPlate preset={p} theme={theme} />
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-semibold text-[12.5px]" style={{ color: 'var(--ink)' }}>{p.title}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed line-clamp-3 m-0" style={{ color: 'var(--ink2)' }}>{p.about}</p>
                      <div className="mt-auto pt-1.5 flex justify-between text-[10.5px] font-mono" style={{ color: active ? 'var(--accent-hi)' : 'var(--ink2)' }}>
                        <span>{p.scene.components.length} optics</span>
                        <span>{p.scene.fibers?.length || 0} fibres</span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* 10. Publication-Ready Lab Report Exporter Modal (PDF / Markdown / PNG) */}
      <LabReportModal />
    </>
  );
};
