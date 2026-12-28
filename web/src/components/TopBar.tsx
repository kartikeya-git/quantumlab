import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  Maximize,
  Maximize2,
  Moon,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Redo2,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudio } from '../store';
import { CIRCUIT_EXAMPLES, useCircuitStore } from '../circuitStore';
import { fmtPower, fmtRate } from '../models';
import type { CameraPreset, PhysMode } from '../types';

const DEFAULT_BUNDLES: Record<string, { label: string; about?: string }> = {
  standard: { label: 'Standard', about: 'Balanced speed & accuracy' },
  fast: { label: 'Fast', about: 'Clifford / Stim high-qubit engine' },
  precision: { label: 'Precision', about: 'High-order verification solver' },
  exact: { label: 'Exact', about: 'Symbolic SymPy evaluation' },
  julia: { label: 'Julia', about: 'High-throughput native backend' },
};

export const TopBar: React.FC = () => {
  const workspace = useStudio((s) => s.workspace);
  const presetTitle = useStudio((s) => s.presetTitle);
  const activePresetId = useStudio((s) => s.activePresetId);
  const scene = useStudio((s) => s.scene);
  const settings = useStudio((s) => s.settings);
  const sim = useStudio((s) => s.sim);
  const equations = useStudio((s) => s.equations);
  const stepIdx = useStudio((s) => s.stepIdx);
  const setStepIdx = useStudio((s) => s.setStepIdx);
  const mode = useStudio((s) => s.mode);
  const setMode = useStudio((s) => s.setMode);
  const cameraPreset = useStudio((s) => s.cameraPreset);
  const setCameraPreset = useStudio((s) => s.setCameraPreset);
  const triggerCameraReset = useStudio((s) => s.triggerCameraReset);
  const theme = useStudio((s) => s.theme);
  const setTheme = useStudio((s) => s.setTheme);
  const wavesOn = useStudio((s) => s.wavesOn);
  const setWavesOn = useStudio((s) => s.setWavesOn);
  const audioOn = useStudio((s) => s.audioOn);
  const setAudioOn = useStudio((s) => s.setAudioOn);
  const zen = useStudio((s) => s.zen);
  const setZen = useStudio((s) => s.setZen);
  const partsDrawerOpen = useStudio((s) => s.partsDrawerOpen);
  const setPartsDrawerOpen = useStudio((s) => s.setPartsDrawerOpen);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const setInspectorOpen = useStudio((s) => s.setInspectorOpen);
  const setGalleryOpen = useStudio((s) => s.setGalleryOpen);
  const selectedId = useStudio((s) => s.selectedId);
  const selectPart = useStudio((s) => s.selectPart);
  const solveStatus = useStudio((s) => s.solveStatus);
  const gpuBackend = useStudio((s) => s.gpuBackend);
  const wsConnected = useStudio((s) => s.wsConnected);
  const undoLen = useStudio((s) => s.undoStack.length);
  const redoLen = useStudio((s) => s.redoStack.length);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const loadSceneFile = useStudio((s) => s.loadSceneFile);

  // Circuits store slice
  const cDoc = useCircuitStore((s) => s.doc);
  const cResult = useCircuitStore((s) => s.result);
  const cStatus = useCircuitStore((s) => s.solveStatus);
  const cExample = useCircuitStore((s) => s.activeExampleId);
  const cLoadExample = useCircuitStore((s) => s.loadExample);
  const cPrefs = useCircuitStore((s) => s.prefs);
  const cSetPref = useCircuitStore((s) => s.setPref);
  const cInfo = useCircuitStore((s) => s.info);
  const cUndoLen = useCircuitStore((s) => s.undoStack.length);
  const cRedoLen = useCircuitStore((s) => s.redoStack.length);
  const cUndo = useCircuitStore((s) => s.undo);
  const cRedo = useCircuitStore((s) => s.redo);
  const cGatesOpen = useCircuitStore((s) => s.gatesOpen);
  const cSetGatesOpen = useCircuitStore((s) => s.setGatesOpen);
  const cInspectorOpen = useCircuitStore((s) => s.inspectorOpen);
  const cSetInspectorOpen = useCircuitStore((s) => s.setInspectorOpen);

  const fileRef = useRef<HTMLInputElement>(null);
  const exMenuRef = useRef<HTMLDivElement>(null);
  const bundleMenuRef = useRef<HTMLDivElement>(null);
  const [stepAutoPlay, setStepAutoPlay] = useState(false);
  const [exMenuOpen, setExMenuOpen] = useState(false);
  const [bundleMenuOpen, setBundleMenuOpen] = useState(false);

  const isCircuits = workspace === 'circuits';
  const hiddenZen = !isCircuits && zen;
  const totalSteps = Math.max(equations?.steps?.length || scene.components.length || 1, 1);

  // Close custom glass popover menus on outside click / Escape
  useEffect(() => {
    if (!exMenuOpen && !bundleMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (exMenuOpen && exMenuRef.current && !exMenuRef.current.contains(target)) setExMenuOpen(false);
      if (bundleMenuOpen && bundleMenuRef.current && !bundleMenuRef.current.contains(target)) setBundleMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExMenuOpen(false);
        setBundleMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exMenuOpen, bundleMenuOpen]);

  // Optical path step auto-play
  useEffect(() => {
    if (!stepAutoPlay || isCircuits) return;
    const id = window.setInterval(() => {
      const st = useStudio.getState();
      st.setStepIdx(st.stepIdx + 1);
    }, 1500);
    return () => window.clearInterval(id);
  }, [stepAutoPlay, isCircuits]);

  const benchTelemetry = useMemo(() => {
    const laser = scene.components.find((c) => ['laser', 'emitter', 'sld', 'fock', 'entangled'].includes(c.type));
    const nm = Number(laser?.params?.wavelength_nm ?? 810);
    const detEntries = Object.entries(sim?.detectors || {});
    const totalRate = detEntries.reduce((s, [, d]) => s + (d.rate ?? d.photon_flux ?? 0), 0);
    const dets = detEntries.slice(0, 2).map(([id, d], i) => {
      const c = scene.components.find((x) => x.id === id);
      const r = d.rate ?? d.photon_flux ?? 0;
      const pct = totalRate > 0 ? Math.round((r / totalRate) * 100) : 0;
      const val =
        d.rate !== undefined
          ? fmtRate(d.rate)
          : d.power_w !== undefined
            ? fmtPower(d.power_w)
            : d.noise_db !== undefined
              ? `${d.noise_db.toFixed(1)} dB`
              : fmtRate(d.photon_flux);
      return { id, name: c?.name || id.toUpperCase(), val, pct, accent: i === 0 ? 'var(--beam)' : 'var(--accent-hi)' };
    });
    const coinc = sim?.coincidences?.[0];
    const warn = sim?.warnings?.[0];
    return { nm, dets, coinc, warn };
  }, [scene.components, sim]);

  const circuitTelemetry = useMemo(() => {
    const dist = cResult?.distribution || [];
    const sorted = [...dist].filter((d) => d.p !== null).sort((a, b) => (b.p || 0) - (a.p || 0));
    const top = sorted[0];
    const entropy = dist.reduce((acc, d) => {
      const p = d.p || 0;
      return p > 1e-12 ? acc - p * Math.log2(p) : acc;
    }, 0);
    return {
      peak: top ? `|${top.bits}⟩ ${((top.p || 0) * 100).toFixed(1)}%` : '—',
      entropy: `${entropy.toFixed(2)}b`,
    };
  }, [cResult]);

  const activeBundleMap = useMemo(() => {
    const src = cInfo?.bundles || DEFAULT_BUNDLES;
    return src as Record<string, { label: string; about?: string }>;
  }, [cInfo]);
  const activeBundleLabel = activeBundleMap[cPrefs.bundle]?.label || 'Standard';
  const activeExampleObj = CIRCUIT_EXAMPLES.find((ex) => ex.id === cExample);
  const activeExampleTitle = activeExampleObj?.title || 'Custom circuit';

  const saveBenchJson = () => {
    const blob = new Blob([JSON.stringify({ scene, settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `quantumlab-${activePresetId || 'bench'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleBenchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      if (parsed?.scene?.components) loadSceneFile(parsed.scene, parsed.settings);
      else if (parsed?.components) loadSceneFile(parsed);
    } catch { /* ignore invalid file */ }
  };

  return (
    <>
      <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleBenchFile} />

      {/* 52px Responsive Top Control Bar */}
      <header
        className={`pro-toolbar fixed top-0 left-0 right-0 h-[52px] px-2.5 sm:px-3 z-40 flex items-center justify-between gap-2 sm:gap-3 whitespace-nowrap transition-transform duration-150 ${
          hiddenZen ? '-translate-y-14 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* LEFT: Studio Emblem · Sidebar Toggle · Transport / File Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-none">
          <div
            className="flex items-center gap-2 pr-1.5 sm:pr-2 border-r"
            style={{ borderColor: 'var(--border)' }}
            title={wsConnected ? 'QuantumLab Studio · Live WebSocket' : 'QuantumLab Studio · HTTP Fallback'}
          >
            <div className="w-[28px] h-[28px] rounded-full grid place-items-center pro-key flex-none">
              <svg viewBox="0 0 24 24" className="w-[14px] h-[14px]" fill="none">
                <polygon points="12,3.8 20.2,18.8 3.8,18.8" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" />
                <line x1="2.5" y1="13" x2="9.2" y2="13" stroke="var(--beam)" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="14.8" y1="12.2" x2="21.5" y2="10" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <span className="font-semibold tracking-tight text-[13px] hidden xl:inline">QuantumLab</span>
          </div>

          {!isCircuits ? (
            <>
              <button
                onClick={() => setPartsDrawerOpen(!partsDrawerOpen)}
                className={`w-[28px] h-[28px] rounded-lg grid place-items-center cursor-pointer transition ${partsDrawerOpen ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'}`}
                style={{ color: partsDrawerOpen ? 'var(--accent-hi)' : 'var(--ink2)' }}
                title="Toggle Optics Library Sidebar"
                aria-label="Toggle Optics Library"
              >
                <PanelLeft size={14.5} />
              </button>

              {/* Optical Step Transport Cluster (compact on mobile) */}
              <div className="recessed-well hidden md:inline-flex items-center h-[30px] rounded-full p-[2px] gap-0.5">
                <button
                  onClick={() => setStepIdx(stepIdx - 1)}
                  className="w-[24px] h-[24px] rounded-full grid place-items-center cursor-pointer hover:bg-[var(--surface-hover)] transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Previous Optical Step (←)"
                >
                  <SkipBack size={12.5} />
                </button>
                <button
                  onClick={() => setStepAutoPlay(!stepAutoPlay)}
                  className={`w-[26px] h-[24px] rounded-full grid place-items-center cursor-pointer transition ${stepAutoPlay ? 'pro-primary' : 'seg-active'}`}
                  style={{ color: stepAutoPlay ? '#FFFFFF' : 'var(--ink)' }}
                  title="Auto-step Optical Beam Path"
                >
                  {stepAutoPlay ? <Pause size={12} /> : <Play size={12} />}
                </button>
                <button
                  onClick={() => setStepIdx(stepIdx + 1)}
                  className="w-[24px] h-[24px] rounded-full grid place-items-center cursor-pointer hover:bg-[var(--surface-hover)] transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Next Optical Step (→)"
                >
                  <SkipForward size={12.5} />
                </button>
                <span className="px-1.5 font-mono text-[10.5px] tabular-nums" style={{ color: 'var(--ink2)' }}>
                  {Math.min(stepIdx + 1, totalSteps)}/{totalSteps}
                </span>
              </div>

              <div className="hidden sm:inline-flex items-center gap-0.5 pl-1 border-l" style={{ borderColor: 'var(--border)' }}>
                <button
                  disabled={!undoLen}
                  onClick={undo}
                  className="w-[26px] h-[26px] rounded-lg grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-30 transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 size={13.5} />
                </button>
                <button
                  disabled={!redoLen}
                  onClick={redo}
                  className="w-[26px] h-[26px] rounded-lg grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-30 transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Redo (Ctrl+Y)"
                >
                  <Redo2 size={13.5} />
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="hidden lg:grid w-[26px] h-[26px] rounded-lg place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Open Bench JSON"
                >
                  <FolderOpen size={13.5} />
                </button>
                <button
                  onClick={saveBenchJson}
                  className="hidden lg:grid w-[26px] h-[26px] rounded-lg place-items-center hover:bg-[var(--surface-hover)] cursor-pointer transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Save Bench JSON"
                >
                  <Download size={13.5} />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                onClick={() => cSetGatesOpen(!cGatesOpen)}
                className={`w-[28px] h-[28px] rounded-lg grid place-items-center cursor-pointer transition ${cGatesOpen ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'}`}
                style={{ color: cGatesOpen ? 'var(--accent-hi)' : 'var(--ink2)' }}
                title="Toggle Gate Library"
                aria-label="Toggle Gate Library"
              >
                <PanelLeft size={14.5} />
              </button>

              <div className="inline-flex items-center gap-0.5 pl-1 border-l" style={{ borderColor: 'var(--border)' }}>
                <button
                  disabled={!cUndoLen}
                  onClick={cUndo}
                  className="w-[28px] h-[28px] rounded-lg grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-30 transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 size={14} />
                </button>
                <button
                  disabled={!cRedoLen}
                  onClick={cRedo}
                  className="w-[28px] h-[28px] rounded-lg grid place-items-center hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-30 transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Redo (Ctrl+Y)"
                >
                  <Redo2 size={14} />
                </button>
              </div>
            </>
          )}
        </div>

        {/* CENTER: Calm Recessed Instrument LCD Display with Modern Popover Menu */}
        <div ref={exMenuRef} className="relative flex-1 min-w-[120px] max-w-[440px]">
          <div className="pro-lcd relative h-[38px] w-full rounded-xl px-2.5 sm:px-3.5 flex flex-col justify-center overflow-hidden">
            {!isCircuits ? (
              <>
                <div className="flex items-center justify-between gap-2 leading-none">
                  <AnimatePresence mode="wait">
                    <motion.button
                      key={presetTitle}
                      initial={{ opacity: 0, y: -3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 3 }}
                      transition={{ duration: 0.16 }}
                      onClick={() => setGalleryOpen(true)}
                      className="flex items-center gap-1 text-[11.5px] font-semibold tracking-tight hover:text-[#6EA8FE] cursor-pointer transition min-w-0"
                      style={{ color: '#F6F3F2' }}
                      title={`Switch Experiment (${presetTitle})`}
                    >
                      <span className="truncate">{presetTitle}</span>
                      <ChevronDown size={11.5} className="flex-none opacity-65" />
                    </motion.button>
                  </AnimatePresence>
                  <span className="hidden sm:inline text-[10px] font-mono tabular-nums flex-none" style={{ color: '#A199A4' }}>
                    {benchTelemetry.nm} nm
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-[3px] text-[10px] sm:text-[10.5px] font-mono tabular-nums leading-none">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 overflow-hidden">
                    {benchTelemetry.dets.length > 0 ? (
                      benchTelemetry.dets.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => selectPart(d.id)}
                          className="flex items-center gap-1 cursor-pointer hover:opacity-100 transition flex-none"
                          style={{ opacity: selectedId === d.id ? 1 : 0.88 }}
                          title={`Select ${d.name}`}
                        >
                          <span className="w-[6px] h-[6px] rounded-full flex-none" style={{ background: d.accent }} />
                          <span style={{ color: '#9DA6B6' }}>{d.name.replace('Detector ', 'D')}</span>
                          <span className="font-semibold" style={{ color: '#F5F7FA' }}>{d.val}</span>
                          <span className="hidden sm:inline" style={{ color: '#7D8798' }}>{d.pct}%</span>
                        </button>
                      ))
                    ) : (
                      <span style={{ color: '#8E98A8' }}>
                        {scene.components.length} optics · {scene.fibers.length} fibres
                      </span>
                    )}
                  </div>

                  {benchTelemetry.coinc ? (
                    <span className="hidden sm:inline flex-none font-semibold" style={{ color: '#30D158' }}>
                      g² {benchTelemetry.coinc.g2 !== undefined ? benchTelemetry.coinc.g2.toFixed(2) : fmtRate(benchTelemetry.coinc.rate)}
                    </span>
                  ) : benchTelemetry.warn ? (
                    <span className="flex-none flex items-center gap-1" style={{ color: '#FF9F0A' }} title={benchTelemetry.warn}>
                      <AlertTriangle size={10} /> Alert
                    </span>
                  ) : null}
                </div>

                {/* Clean 2px LCD Step Progress Indicator */}
                <div className="absolute left-0 right-0 bottom-0 h-[2px]" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div
                    className="h-full transition-[width] duration-200"
                    style={{ width: `${Math.max(8, ((stepIdx + 1) / totalSteps) * 100)}%`, background: 'var(--accent)' }}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 leading-none">
                  <button
                    type="button"
                    onClick={() => setExMenuOpen((v) => !v)}
                    className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-tight hover:text-[#6EA8FE] cursor-pointer transition min-w-0"
                    style={{ color: '#F5F7FA' }}
                    aria-expanded={exMenuOpen}
                    aria-haspopup="listbox"
                    title="Switch Circuit Example"
                  >
                    <span className="truncate">{activeExampleTitle}</span>
                    <ChevronDown
                      size={12}
                      className={`flex-none opacity-70 transition-transform duration-150 ${exMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <span className="hidden sm:inline text-[10px] font-mono tabular-nums flex-none" style={{ color: '#8E98A8' }}>
                    {cDoc.qubits}Q · {cDoc.ops.length} ops
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-[3px] text-[10px] sm:text-[10.5px] font-mono tabular-nums leading-none">
                  <span className="truncate" style={{ color: '#5AC8FA' }}>Peak {circuitTelemetry.peak}</span>
                  <span className="hidden sm:inline" style={{ color: '#9DA6B6' }}>H = {circuitTelemetry.entropy}</span>
                  <span className="hidden md:inline truncate" style={{ color: '#34C37A' }}>{cStatus || 'Ready'}</span>
                </div>
              </>
            )}
          </div>

          {/* Modern Animated Glass Popover Menu for Circuit Examples (replaces raw native <select>!) */}
          <AnimatePresence>
            {isCircuits && exMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                role="listbox"
                className="pro-popover absolute left-0 right-0 top-[44px] z-50 rounded-2xl p-1.5 flex flex-col gap-0.5 max-h-[360px] overflow-y-auto"
              >
                {CIRCUIT_EXAMPLES.map((ex) => {
                  const active = ex.id === cExample;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        cLoadExample(ex.id);
                        setExMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left cursor-pointer transition ${
                        active ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold truncate" style={{ color: active ? 'var(--accent-hi)' : 'var(--ink)' }}>
                          {ex.title}
                        </div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--ink2)' }}>
                          {ex.about}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-none">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full recessed-well" style={{ color: 'var(--ink2)' }}>
                          {ex.doc.qubits}Q
                        </span>
                        {active && <Check size={13} style={{ color: 'var(--accent-hi)' }} />}
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* RIGHT: View / Physics Segmented Controls · Audio · Theme · Inspector Toggle */}
        <div className="flex items-center gap-1 sm:gap-1.5 flex-none">
          {!isCircuits ? (
            <>
              <div className="recessed-well hidden md:inline-flex items-center rounded-full p-[2px] gap-0.5">
                {(
                  [
                    ['iso', 'Iso'],
                    ['top', 'Top'],
                    ['block', 'Block'],
                  ] as Array<[CameraPreset, string]>
                ).map(([id, label]) => {
                  const active = cameraPreset === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setCameraPreset(id)}
                      className="relative isolate h-[26px] px-2.5 rounded-full text-[11.5px] cursor-pointer transition-colors"
                      style={{ color: active ? 'var(--ink)' : 'var(--ink2)', fontWeight: active ? 500 : 400 }}
                      title={id === 'block' ? '3D Schematic Block Mode' : `Camera: ${label} View`}
                    >
                      {active && (
                        <motion.span
                          layoutId="topbar-cam-pill"
                          aria-hidden="true"
                          className="seg-active pointer-events-none absolute inset-0 -z-10 rounded-full"
                          transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        />
                      )}
                      {label}
                    </button>
                  );
                })}
                <button
                  onClick={triggerCameraReset}
                  className="w-[26px] h-[26px] rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer transition"
                  style={{ color: 'var(--ink2)' }}
                  title="Fit Bench in View (F)"
                >
                  <Maximize size={12.5} />
                </button>
              </div>

              <div className="recessed-well hidden sm:inline-flex rounded-full p-[2px] gap-0.5">
                {(['real', 'ideal', 'theory'] as PhysMode[]).map((m) => {
                  const active = mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      className="relative isolate h-[26px] px-2.5 rounded-full text-[11.5px] capitalize cursor-pointer transition-colors"
                      style={{ color: active ? '#FFFFFF' : 'var(--ink2)', fontWeight: active ? 500 : 400 }}
                    >
                      {active && (
                        <motion.span
                          layoutId="topbar-bench-mode-pill"
                          aria-hidden="true"
                          className="pro-primary pointer-events-none absolute inset-0 -z-10 rounded-full"
                          transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        />
                      )}
                      {m}
                    </button>
                  );
                })}
              </div>

              {/* Compact mobile Block/Iso toggle */}
              <button
                onClick={() => setCameraPreset(cameraPreset === 'block' ? 'iso' : 'block')}
                className={`md:hidden h-[28px] px-2.5 rounded-full text-[11px] font-semibold cursor-pointer ${cameraPreset === 'block' ? 'pro-btn-tint' : 'pro-key'}`}
                style={{ color: cameraPreset === 'block' ? 'var(--accent-hi)' : 'var(--ink)' }}
                title="Toggle Block / Iso 3D View"
              >
                {cameraPreset === 'block' ? 'Block' : 'Iso'}
              </button>

              <button
                onClick={() => setWavesOn(!wavesOn)}
                className={`hidden sm:grid w-[28px] h-[28px] rounded-full place-items-center cursor-pointer transition ${wavesOn ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'}`}
                style={{ color: wavesOn ? 'var(--accent-hi)' : 'var(--ink2)' }}
                title="Toggle 3D Electric-Field Phase Waves"
              >
                <Sparkles size={13.5} />
              </button>
            </>
          ) : (
            <>
              {/* Modern Animated Glass Popover Menu for Compute Bundle (replaces native <select>!) */}
              <div ref={bundleMenuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setBundleMenuOpen((v) => !v)}
                  className="pro-key inline-flex items-center gap-1.5 h-[30px] px-3 rounded-full text-[11.5px] font-medium cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                  aria-expanded={bundleMenuOpen}
                  aria-haspopup="listbox"
                  title="Select Compute Bundle"
                >
                  <span>{activeBundleLabel}</span>
                  <ChevronDown size={12} className={`opacity-70 transition-transform duration-150 ${bundleMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {bundleMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.97 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      role="listbox"
                      className="pro-popover absolute right-0 top-[36px] z-50 w-[230px] rounded-2xl p-1.5 flex flex-col gap-0.5"
                    >
                      {Object.entries(activeBundleMap).map(([k, b]) => {
                        const active = cPrefs.bundle === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              cSetPref('bundle', k);
                              setBundleMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left cursor-pointer transition ${
                              active ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold" style={{ color: active ? 'var(--accent-hi)' : 'var(--ink)' }}>
                                {b.label}
                              </div>
                              {b.about && (
                                <div className="text-[10.5px] truncate" style={{ color: 'var(--ink2)' }}>
                                  {b.about}
                                </div>
                              )}
                            </div>
                            {active && <Check size={13} style={{ color: 'var(--accent-hi)' }} />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="recessed-well hidden sm:inline-flex rounded-full p-[2px] gap-0.5">
                {(['real', 'ideal'] as const).map((m) => {
                  const active = cPrefs.mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => cSetPref('mode', m)}
                      className="relative isolate h-[26px] px-3 rounded-full text-[11.5px] capitalize cursor-pointer transition-colors"
                      style={{ color: active ? '#FFFFFF' : 'var(--ink2)', fontWeight: active ? 500 : 400 }}
                    >
                      {active && (
                        <motion.span
                          layoutId="topbar-circuits-mode-pill"
                          aria-hidden="true"
                          className="pro-primary pointer-events-none absolute inset-0 -z-10 rounded-full"
                          transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        />
                      )}
                      {m}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => cSetPref('verify', !cPrefs.verify)}
                className={`hidden md:flex items-center gap-1 h-[30px] px-3 rounded-full text-[11.5px] font-medium cursor-pointer transition ${
                  cPrefs.verify ? 'pro-btn-ok' : 'hover:bg-[var(--surface-hover)]'
                }`}
                style={{ color: cPrefs.verify ? 'var(--ok)' : 'var(--ink2)' }}
                title="Cross-check probabilities against a second independent simulator"
              >
                <ShieldCheck size={13.5} /> Verify
              </button>
            </>
          )}

          <button
            onClick={() => setAudioOn(!audioOn)}
            className={`hidden sm:grid w-[28px] h-[28px] rounded-full place-items-center cursor-pointer transition ${audioOn ? 'pro-btn-ok' : 'hover:bg-[var(--surface-hover)]'}`}
            style={{ color: audioOn ? 'var(--ok)' : 'var(--ink2)' }}
            title={audioOn ? 'Audio Active' : 'Enable SPAD photon clicks & detents'}
          >
            {audioOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="w-[28px] h-[28px] rounded-full hover:bg-[var(--surface-hover)] grid place-items-center cursor-pointer transition"
            style={{ color: 'var(--ink2)' }}
            title={theme === 'dark' ? 'Switch to Light Studio' : 'Switch to Dark Titanium'}
            aria-label={theme === 'dark' ? 'Switch to Light Studio' : 'Switch to Dark Titanium'}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          {!isCircuits ? (
            <>
              <button
                onClick={() => setInspectorOpen(!inspectorOpen)}
                className={`lg:hidden w-[28px] h-[28px] rounded-lg grid place-items-center cursor-pointer transition ${inspectorOpen ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'}`}
                style={{ color: inspectorOpen ? 'var(--accent-hi)' : 'var(--ink2)' }}
                title="Toggle Inspector"
                aria-label="Toggle Inspector"
              >
                <PanelRight size={14.5} />
              </button>
              <button
                onClick={() => setZen(true)}
                className="hidden sm:grid w-[28px] h-[28px] rounded-full hover:bg-[var(--surface-hover)] place-items-center cursor-pointer transition"
                style={{ color: 'var(--ink2)' }}
                title="Full-bleed Zen Mode (Tab)"
              >
                <Maximize2 size={13} />
              </button>

              <div
                className="hidden xl:flex pl-2 ml-0.5 border-l font-mono text-[10.5px] tabular-nums items-center gap-1.5"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                title={`Renderer: ${gpuBackend} · Solver: ${solveStatus}`}
              >
                <span className="w-[6px] h-[6px] rounded-full" style={{ background: gpuBackend === 'WebGPU' ? 'var(--ok)' : 'var(--accent)' }} />
                <span className="font-medium hidden 2xl:inline">{gpuBackend}</span>
              </div>
            </>
          ) : (
            <button
              onClick={() => cSetInspectorOpen(!cInspectorOpen)}
              className={`lg:hidden w-[28px] h-[28px] rounded-lg grid place-items-center cursor-pointer transition ${cInspectorOpen ? 'pro-btn-tint' : 'hover:bg-[var(--surface-hover)]'}`}
              style={{ color: cInspectorOpen ? 'var(--accent-hi)' : 'var(--ink2)' }}
              title="Toggle Circuit Inspector"
              aria-label="Toggle Circuit Inspector"
            >
              <PanelRight size={14.5} />
            </button>
          )}
        </div>
      </header>

      {/* Exit Zen Pill */}
      {hiddenZen && (
        <button
          onClick={() => setZen(false)}
          className="pro-popover fixed top-3 right-3 z-40 px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer"
          style={{ color: 'var(--ink)' }}
        >
          Exit Zen (<kbd className="font-mono">Tab</kbd>)
        </button>
      )}
    </>
  );
};
