import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Code2,
  Grid3X3,
  LayoutGrid,
  Orbit,
  RefreshCw,
  Search,
  Sigma,
} from 'lucide-react';
import DockTray, { type DockItemData } from './dock/DockEngine';
import {
  BenchPrismIcon,
  CircuitsGateIcon,
  LabReportIcon,
  OpticsShelfIcon,
  ReticleChallengeIcon,
  ScopeWaveIcon,
  WavepacketPulseIcon,
} from './dock/QuantumDockIcons';
import { useStudio } from '../store';
import { useCircuitStore, type CircuitTab } from '../circuitStore';
import { evaluateMissions } from '../missions';

/**
 * Clean, calm, always-visible 3-Zone QuantumLab Pro Dock:
 *   Zone A: Soft rounded-full Workspace Switcher (Bench | Circuits) with sliding spring pill
 *   Zone B: Focused spring-magnifying tool tray (no redundant Orbit/Pan or Cutaway clutter!)
 *   Zone C: Calm rounded-full primary action pill (Pulse / Sample)
 */
export const ProDock: React.FC = () => {
  const workspace = useStudio((s) => s.workspace);
  const setWorkspace = useStudio((s) => s.setWorkspace);
  const zen = useStudio((s) => s.zen);
  const partsDrawerOpen = useStudio((s) => s.partsDrawerOpen);
  const setPartsDrawerOpen = useStudio((s) => s.setPartsDrawerOpen);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const inspectorWide = useStudio((s) => s.inspectorWide);
  const sweepOpen = useStudio((s) => s.sweepOpen);
  const setSweepOpen = useStudio((s) => s.setSweepOpen);
  const inWorldCutawayId = useStudio((s) => s.inWorldCutawayId);
  const scene = useStudio((s) => s.scene);
  const sim = useStudio((s) => s.sim);
  const mode = useStudio((s) => s.mode);
  const activePresetId = useStudio((s) => s.activePresetId);
  const missionCollapsed = useStudio((s) => s.missionCollapsed);
  const toggleMissionCollapsed = useStudio((s) => s.toggleMissionCollapsed);
  const triggerWavePulse = useStudio((s) => s.triggerWavePulse);
  const wavePlaying = useStudio((s) => s.wavePlaying);
  const setReportOpen = useStudio((s) => s.setReportOpen);
  const setCmdOpen = useStudio((s) => s.setCmdOpen);

  // Circuits store hooks
  const cTab = useCircuitStore((s) => s.tab);
  const cSetTab = useCircuitStore((s) => s.setTab);
  const cSetGalleryOpen = useCircuitStore((s) => s.setGalleryOpen);
  const cGalleryOpen = useCircuitStore((s) => s.galleryOpen);
  const cResample = useCircuitStore((s) => s.resample);

  const isCircuits = workspace === 'circuits';
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const missions = useMemo(
    () =>
      evaluateMissions({
        presetId: activePresetId,
        scene,
        sim,
        mode,
        inWorldCutawayId,
        sweepOpen,
      }),
    [activePresetId, scene, sim, mode, inWorldCutawayId, sweepOpen],
  );
  const doneCount = missions.filter((m) => m.done).length;

  const isMobile = vw < 1024;
  const leftInset = isMobile ? 0 : isCircuits ? 224 : partsDrawerOpen ? 256 : 0;
  const rightInset = isMobile ? 0 : isCircuits ? 388 : inspectorOpen ? (inspectorWide ? 490 : 368) : 0;
  const centerX = isMobile ? vw / 2 : leftInset + Math.max(0, vw - leftInset - rightInset) / 2;

  const toolItems = useMemo<DockItemData[]>(() => {
    if (!isCircuits) {
      return [
        {
          id: 'bench-lib',
          icon: <OpticsShelfIcon size={16.5} />,
          label: 'Optics Library',
          ariaLabel: 'Optics Library',
          onClick: () => setPartsDrawerOpen(!partsDrawerOpen),
          className: partsDrawerOpen ? 'is-active' : '',
        },
        {
          id: 'bench-scope',
          icon: <ScopeWaveIcon size={16.5} />,
          label: 'Oscilloscope',
          ariaLabel: 'Live Oscilloscope',
          onClick: () => setSweepOpen(!sweepOpen),
          className: sweepOpen ? 'is-active-ok' : '',
        },
        {
          id: 'bench-challenges',
          icon: <ReticleChallengeIcon size={16.5} />,
          label: 'Lab Challenges',
          ariaLabel: 'Guided Lab Challenges',
          badge: `${doneCount}/${missions.length}`,
          onClick: toggleMissionCollapsed,
          className: !missionCollapsed ? (doneCount === missions.length ? 'is-active-ok' : 'is-active') : '',
        },
        {
          id: 'bench-report',
          icon: <LabReportIcon size={16.5} />,
          label: 'Lab Report',
          ariaLabel: 'Export Lab Report',
          onClick: () => setReportOpen(true),
          className: '',
        },
        {
          id: 'bench-cmd',
          icon: <Search size={15.5} />,
          label: 'Search (⌘K)',
          ariaLabel: 'Command Palette',
          onClick: () => setCmdOpen(true),
          className: '',
        },
      ];
    }

    const tabSpecs: Array<[CircuitTab, string, React.FC<{ size?: number }>]> = [
      ['probs', 'Probabilities', BarChart3],
      ['state', 'Bloch Spheres', Orbit],
      ['density', 'Density Matrix', Grid3X3],
      ['equations', 'SymPy Proofs', Sigma],
      ['code', 'OpenQASM 2', Code2],
    ];
    return [
      {
        id: 'c-algos',
        icon: <LayoutGrid size={16} />,
        label: 'Algorithms',
        ariaLabel: 'Algorithms Gallery',
        onClick: () => cSetGalleryOpen(!cGalleryOpen),
        className: cGalleryOpen ? 'is-active' : '',
      },
      ...tabSpecs.map(([id, label, Icon]) => ({
        id: `c-${id}`,
        icon: <Icon size={16} />,
        label,
        ariaLabel: label,
        onClick: () => cSetTab(id),
        className: cTab === id ? 'is-active' : '',
      })),
    ];
  }, [
    isCircuits,
    partsDrawerOpen,
    sweepOpen,
    doneCount,
    missions.length,
    missionCollapsed,
    cGalleryOpen,
    cTab,
    setPartsDrawerOpen,
    setSweepOpen,
    toggleMissionCollapsed,
    setReportOpen,
    setCmdOpen,
    cSetGalleryOpen,
    cSetTab,
  ]);

  if (zen) return null;

  return (
    <nav
      aria-label="QuantumLab Pro Dock"
      style={{ left: centerX }}
      className="fixed bottom-[10px] sm:bottom-[12px] z-50 -translate-x-1/2 transition-[left] duration-150 max-w-[calc(100vw-16px)]"
    >
      <div className="qlab-dock-bar max-w-full overflow-x-auto no-scrollbar">
        {/* ZONE A: Prominent Soft Capsule Workspace Switcher (Bench | Circuits) */}
        <div
          role="tablist"
          aria-label="Studio Workspace"
          className="recessed-well inline-flex items-center h-[34px] rounded-full p-[3px] gap-0.5 flex-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isCircuits}
            onClick={() => setWorkspace('bench')}
            className="relative isolate flex items-center gap-1.5 h-[28px] px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors"
            style={{ color: !isCircuits ? '#FFFFFF' : 'var(--ink2)' }}
          >
            {!isCircuits && (
              <motion.span
                layoutId="dock-workspace-pill"
                aria-hidden="true"
                className="pro-primary absolute inset-0 -z-10 rounded-full"
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
              />
            )}
            <BenchPrismIcon size={15} />
            <span className="hidden sm:inline">Bench</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isCircuits}
            onClick={() => setWorkspace('circuits')}
            className="relative isolate flex items-center gap-1.5 h-[28px] px-2.5 sm:px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors"
            style={{ color: isCircuits ? '#FFFFFF' : 'var(--ink2)' }}
          >
            {isCircuits && (
              <motion.span
                layoutId="dock-workspace-pill"
                aria-hidden="true"
                className="pro-primary pointer-events-none absolute inset-0 -z-10 rounded-full"
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
              />
            )}
            <CircuitsGateIcon size={15} />
            <span className="hidden sm:inline">Circuits</span>
          </button>
        </div>

        <div className="w-px h-[22px] mb-[6px] flex-none" style={{ background: 'var(--border)' }} />

        {/* ZONE B: Focused Spring-Magnifying Instrument Tray */}
        <DockTray
          items={toolItems}
          baseItemSize={vw < 640 ? 32 : 34}
          magnification={vw < 640 ? 38 : 48}
          distance={vw < 640 ? 70 : 110}
          gap={vw < 640 ? 4 : 6}
          layoutKey={`${workspace}-${partsDrawerOpen}-${inspectorOpen}-${inspectorWide}-${vw < 640}`}
          spring={{ mass: 0.08, stiffness: 240, damping: 18 }}
        />

        <div className="w-px h-[22px] mb-[6px] flex-none" style={{ background: 'var(--border)' }} />

        {/* ZONE C: Calm Rounded Primary Action Pill */}
        {!isCircuits ? (
          <button
            type="button"
            onClick={triggerWavePulse}
            className="pro-btn-pulse flex items-center justify-center gap-1.5 h-[34px] px-2.5 sm:px-3.5 rounded-full text-[12px] font-semibold cursor-pointer flex-none active:scale-[0.98]"
            title="Fire Dual-Arm Quantum Wavepacket (P)"
            aria-label={wavePlaying ? 'Pulsing' : 'Pulse'}
          >
            <WavepacketPulseIcon size={15.5} />
            <span className="hidden sm:inline">{wavePlaying ? 'Pulsing' : 'Pulse'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={cResample}
            className="pro-primary flex items-center justify-center gap-1.5 h-[34px] px-2.5 sm:px-3.5 rounded-full text-[12px] font-semibold cursor-pointer flex-none"
            title="Resample Quantum Circuit Shots"
            aria-label="Sample"
          >
            <RefreshCw size={13.5} />
            <span className="hidden sm:inline">Sample</span>
          </button>
        )}
      </div>
    </nav>
  );
};
