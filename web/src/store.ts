import { create } from 'zustand';
import { labAudio } from './audio';
import { ensureWs, isWsOpen, nextWsId, onWsMessage, onWsStatus, sendWs } from './ws';
import type {
  BeamSegment,
  CameraPreset,
  CatalogData,
  ComponentItem,
  EquationsResult,
  InspTab,
  NavTool,
  PhysMode,
  PresetItem,
  ProjectedPoint,
  SceneData,
  SimResult,
  SweepResult,
  SweepSpec,
  ThemeMode,
  WorkspaceView,
} from './types';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

interface StudioState {
  // Catalog & active experiment
  catalog: CatalogData | null;
  activePresetId: string;
  presetTitle: string;
  presetAbout: string;
  presetSweep: SweepSpec | null;
  scene: SceneData;
  settings: Record<string, unknown>;
  undoStack: SceneData[];
  redoStack: SceneData[];

  // Simulation, Sweeps & Equations
  sim: SimResult | null;
  beams: BeamSegment[];
  equations: EquationsResult | null;
  sweepData: SweepResult | null;
  sweepRunning: boolean;
  sweepOpen: boolean;
  solveStatus: string;
  solving: boolean;
  wsConnected: boolean;
  gpuBackend: string;

  // UI / Studio Modes
  workspace: WorkspaceView;
  theme: ThemeMode;
  navTool: NavTool;
  cameraPreset: CameraPreset;
  inspectorOpen: boolean;
  inspectorWide: boolean;
  mode: PhysMode;
  bundle: string;
  verify: boolean;
  wavesOn: boolean;
  bloomOn: boolean;
  audioOn: boolean;
  zen: boolean;
  snapMm: number;
  tableSize: [number, number];
  inspTab: InspTab;
  stepIdx: number;

  // Selection & Overlays
  aimingFromId: string | null;
  wiringFrom: { id: string; port: number } | null;
  selectedId: string | null;
  hoveredId: string | null;
  inWorldCutawayId: string | null;
  cutawayFullScreen: boolean;
  buildEpoch: number;
  recentPartId: string | null;
  placingPartType: string | null;
  placingYaw: number;
  placementBurst: { id: number; pos: [number, number, number]; color: string } | null;
  cmdOpen: boolean;
  galleryOpen: boolean;
  partsDrawerOpen: boolean;
  reportOpen: boolean;
  radialPos: { x: number; y: number } | null;
  projected: Record<string, ProjectedPoint>;
  cameraResetTick: number;

  // Tactile / Game-like extras
  wavePlaying: boolean;
  quadTheta: number;
  missionIdx: number;
  missionsDone: boolean[];
  missionCollapsed: boolean;

  // Actions
  init: () => Promise<void>;
  setWorkspace: (w: WorkspaceView) => void;
  loadPreset: (id: string) => void;
  loadSceneFile: (sc: SceneData, extraSettings?: Record<string, unknown>) => void;
  setMode: (m: PhysMode) => void;
  setTheme: (t: ThemeMode) => void;
  setNavTool: (t: NavTool) => void;
  setCameraPreset: (p: CameraPreset) => void;
  setInspectorOpen: (open: boolean) => void;
  setInspectorWide: (wide: boolean) => void;
  setBundle: (b: string) => void;
  setWavesOn: (on: boolean) => void;
  setBloomOn: (on: boolean) => void;
  setGpuBackend: (name: string) => void;
  setAudioOn: (on: boolean) => void;
  setZen: (on: boolean) => void;
  setTableSize: (sz: [number, number]) => void;
  setInspTab: (t: InspTab) => void;
  setStepIdx: (i: number) => void;
  selectPart: (id: string | null) => void;
  setHoveredId: (id: string | null) => void;
  openInWorldCutaway: (id: string | null) => void;
  setCutawayFullScreen: (open: boolean) => void;
  setAimingFromId: (id: string | null) => void;
  setPlacingPart: (type: string | null) => void;
  rotatePlacingYaw: (deltaDeg: number) => void;
  aimAtTarget: (targetId: string) => void;
  setWiringFrom: (port: { id: string; port: number } | null) => void;
  connectFiberPort: (targetId: string, targetPort: number) => void;
  deleteFiber: (fiberId: string) => void;
  setCmdOpen: (open: boolean) => void;
  setGalleryOpen: (open: boolean) => void;
  setPartsDrawerOpen: (open: boolean) => void;
  setReportOpen: (open: boolean) => void;
  setRadialPos: (pos: { x: number; y: number } | null) => void;
  setProjected: (pts: Record<string, ProjectedPoint>) => void;
  triggerCameraReset: () => void;
  triggerWavePulse: () => void;
  setWavePlaying: (on: boolean) => void;
  setQuadTheta: (deg: number) => void;
  nextMission: () => void;
  toggleMissionCollapsed: () => void;
  setSweepOpen: (open: boolean) => void;
  runSweep: (override?: SweepSpec) => void;
  updateSettings: (patch: Record<string, unknown>) => void;

  // Editing operations
  updateParam: (compId: string, key: string, value: number | string, pushUndo?: boolean) => void;
  updateFiberParam: (fiberId: string, key: string, value: number | string) => void;
  movePart: (compId: string, pos: [number, number, number], done: boolean) => void;
  rotatePart: (compId: string, deltaDeg: number) => void;
  togglePartMode: (compId: string) => void;
  addComponent: (type: string, pos?: [number, number, number], yaw?: number) => void;
  deletePart: (compId: string) => void;
  duplicatePart: (compId: string) => void;
  undo: () => void;
  redo: () => void;

  // Backend runners (with 1-in-flight + trailing latest-wins coalescing!)
  traceFast: () => void;
  simulateNow: () => void;
  fetchEquations: () => void;
}

// Latest-wins coalescing trackers so 60 fps scrubbing never floods the thread pool
let wsSubscribed = false;
let latestSim = 0;
let latestEq = 0;
let latestSweep = 0;
let simInFlight = false;
let simQueued = false;
let traceInFlight = false;
let traceQueued = false;

export const useStudio = create<StudioState>((set, get) => {
  function subscribeWs() {
    if (wsSubscribed) return;
    wsSubscribed = true;
    onWsStatus((ok) => {
      set({ wsConnected: ok });
      if (ok && get().scene.components.length > 0) get().simulateNow();
    });
    onWsMessage((msg) => {
      const type = String(msg.type || '');
      const id = Number(msg.id || 0);
      const ms = Number(msg.ms || 0);

      if (type === 'trace_result') {
        traceInFlight = false;
        const d = msg.data as { beams?: BeamSegment[] } | undefined;
        if (d?.beams) set({ beams: d.beams, solveStatus: `Trace ${ms} ms · ws` });
        if (traceQueued) {
          traceQueued = false;
          get().traceFast();
        }
      } else if (type === 'simulate_result') {
        simInFlight = false;
        if (id >= latestSim) {
          const d = msg.data as SimResult;
          set({
            sim: d,
            beams: d.beams ?? get().beams,
            solving: false,
            solveStatus: `${Math.round(ms)} ms · ${d.computed_by?.solve || 'numpy'}`,
          });
          checkMissions();
        }
        if (simQueued) {
          simQueued = false;
          get().simulateNow();
        }
      } else if (type === 'equations_result') {
        if (id >= latestEq) set({ equations: msg.data as EquationsResult });
      } else if (type === 'sweep_result') {
        if (id >= latestSweep) {
          const d = msg.data as { comp: string; param: string; watch: string[]; points: Array<{ x: number; y: Record<string, number> }> };
          const done = Boolean(msg.done);
          set({
            sweepData: { ...d, done, ms },
            sweepRunning: !done,
          });
        }
      } else if (type === 'error') {
        if (msg.kind === 'simulate') simInFlight = false;
        if (msg.kind === 'trace') traceInFlight = false;
        if (msg.kind === 'sweep') set({ sweepRunning: false });
        set({ solving: false, solveStatus: String(msg.error || 'Error') });
      }
    });
    ensureWs();
  }

  function checkMissions() {
    const s = get();
    const dets = s.sim?.detectors || {};
    const rates = Object.values(dets)
      .map((d) => d.rate ?? d.photon_flux ?? 0)
      .filter((r) => r >= 0);
    const total = rates.reduce((a, b) => a + b, 0);
    const d1Share = total > 0 && rates.length >= 2 ? rates[0] / total : 0;
    const d2Share = total > 0 && rates.length >= 2 ? rates[1] / total : 0;

    const done = [...s.missionsDone];
    let newlyCompleted = false;
    if (!done[0] && d2Share >= 0.95) { done[0] = true; newlyCompleted = true; }
    if (!done[1] && rates.length >= 2 && Math.abs(d1Share - 0.5) <= 0.04) { done[1] = true; newlyCompleted = true; }
    if (!done[2] && s.inWorldCutawayId !== null) { done[2] = true; newlyCompleted = true; }
    if (newlyCompleted) {
      set({ missionsDone: done });
      labAudio.chime();
    }
  }

  function pushUndoSnapshot() {
    const s = get();
    set({ undoStack: [...s.undoStack.slice(-60), clone(s.scene)], redoStack: [] });
  }

  return {
    catalog: null,
    activePresetId: 'mz',
    presetTitle: 'Mach–Zehnder with very dim light',
    presetAbout: '',
    presetSweep: null,
    scene: { version: 2, mode: 'real', components: [], fibers: [] },
    settings: { coincidences: [], histogram: null, window_ns: 2, range_ns: 20 },
    undoStack: [],
    redoStack: [],

    sim: null,
    beams: [],
    equations: null,
    sweepData: null,
    sweepRunning: false,
    sweepOpen: false,
    solveStatus: 'Connecting…',
    solving: false,
    wsConnected: false,
    gpuBackend: 'WebGPU…',

    workspace:
      typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/circuits') || new URLSearchParams(window.location.search).get('view') === 'circuits')
        ? 'circuits'
        : 'bench',
    theme: 'dark',
    navTool: 'orbit',
    cameraPreset: 'iso',
    inspectorOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    inspectorWide: false,
    mode: 'real',
    bundle: 'standard',
    verify: false,
    wavesOn: true,
    bloomOn: true,
    audioOn: false,
    zen: false,
    snapMm: 25,
    tableSize: [1800, 1200],
    inspTab: 'controls',
    stepIdx: 0,
    aimingFromId: null,
    wiringFrom: null,

    selectedId: null,
    hoveredId: null,
    inWorldCutawayId: null,
    cutawayFullScreen: false,
    buildEpoch: 1,
    recentPartId: null,
    placingPartType: null,
    placingYaw: 0,
    placementBurst: null,
    cmdOpen: false,
    galleryOpen: false,
    partsDrawerOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    reportOpen: false,
    radialPos: null,
    projected: {},
    cameraResetTick: 0,

    wavePlaying: false,
    quadTheta: 0,
    missionIdx: 0,
    missionsDone: [false, false, false],
    missionCollapsed: true,

    init: async () => {
      subscribeWs();
      try {
        const cat = (await (await fetch('/api/catalog')).json()) as CatalogData;
        set({ catalog: cat });
        get().loadPreset('mz');
      } catch {
        set({ solveStatus: 'Backend offline' });
      }
    },

    setWorkspace: (workspace) => {
      set({ workspace, aimingFromId: null, wiringFrom: null, radialPos: null });
      labAudio.detent(workspace === 'circuits' ? 760 : 680);
      try {
        const nextUrl = workspace === 'circuits' ? '/circuits' : '/';
        if (window.location.pathname !== nextUrl) window.history.replaceState(null, '', nextUrl);
      } catch { /* ignore */ }
    },

    loadPreset: (id: string) => {
      const cat = get().catalog;
      if (!cat) return;
      const p: PresetItem | undefined = cat.presets.find((x) => x.id === id) || cat.presets[0];
      if (!p) return;
      const curMode = get().mode;
      const sceneMode: 'real' | 'ideal' = curMode === 'theory' ? 'ideal' : curMode;
      const sc: SceneData = clone({
        version: 2,
        mode: sceneMode,
        components: p.scene.components,
        fibers: p.scene.fibers || [],
      });
      let maxAbsX = 780;
      let maxAbsY = 500;
      for (const c of sc.components) {
        maxAbsX = Math.max(maxAbsX, Math.abs(c.pos[0]) + 160);
        maxAbsY = Math.max(maxAbsY, Math.abs(c.pos[1]) + 160);
      }
      const nextW = Math.max(1800, Math.ceil((maxAbsX * 2) / 200) * 200);
      const nextD = Math.max(1200, Math.ceil((maxAbsY * 2) / 200) * 200);
      const defaultSel = sc.components.find((c) => c.type === 'phase')?.id || sc.components[0]?.id || null;
      set({
        activePresetId: p.id,
        presetTitle: p.title,
        presetAbout: p.about,
        presetSweep: (p.sweep as SweepSpec | undefined) || null,
        sweepData: null,
        sweepRunning: false,
        scene: sc,
        tableSize: [nextW, nextD],
        settings: { coincidences: [], histogram: null, window_ns: 2, range_ns: 20, ...(p.settings || {}) },
        selectedId: defaultSel,
        inWorldCutawayId: null,
        buildEpoch: get().buildEpoch + 1,
        recentPartId: null,
        aimingFromId: null,
        wiringFrom: null,
        missionCollapsed: true,
        stepIdx: 0,
        undoStack: [],
        redoStack: [],
        galleryOpen: false,
        cameraResetTick: get().cameraResetTick + 1,
      });
      labAudio.detent(720);
      get().simulateNow();
      get().fetchEquations();
    },

    loadSceneFile: (sc, extraSettings) => {
      pushUndoSnapshot();
      set({
        activePresetId: 'custom',
        presetTitle: 'Imported Optical Bench',
        presetAbout: 'Custom saved optical setup.',
        presetSweep: null,
        sweepData: null,
        scene: clone({ version: sc.version || 2, mode: sc.mode || 'real', components: sc.components || [], fibers: sc.fibers || [] }),
        settings: { coincidences: [], histogram: null, window_ns: 2, range_ns: 20, ...(extraSettings || {}) },
        selectedId: sc.components?.[0]?.id || null,
        cameraResetTick: get().cameraResetTick + 1,
      });
      get().simulateNow();
      get().fetchEquations();
    },

    setMode: (mode) => {
      const sc = clone(get().scene);
      sc.mode = mode === 'theory' ? 'ideal' : mode;
      set({ mode, scene: sc, ...(mode === 'theory' ? { inspTab: 'derivation' as InspTab, inspectorOpen: true } : {}) });
      labAudio.detent(700);
      get().simulateNow();
      get().fetchEquations();
    },

    setTheme: (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      set({ theme });
      labAudio.detent(640);
    },

    setNavTool: (navTool) => { set({ navTool }); labAudio.detent(650); },
    setCameraPreset: (cameraPreset) => {
      set({ cameraPreset, cameraResetTick: get().cameraResetTick + 1 });
      labAudio.detent(690);
    },
    setInspectorOpen: (inspectorOpen) => { set({ inspectorOpen }); labAudio.detent(580); },
    setInspectorWide: (inspectorWide) => { set({ inspectorWide }); labAudio.detent(620); },
    setBundle: (bundle) => { set({ bundle }); get().simulateNow(); },
    setWavesOn: (wavesOn) => { set({ wavesOn }); labAudio.detent(700); },
    setBloomOn: (bloomOn) => { set({ bloomOn }); labAudio.detent(680); },
    setGpuBackend: (gpuBackend) => set({ gpuBackend }),
    setAudioOn: (audioOn) => { labAudio.enable(audioOn); set({ audioOn }); },
    setZen: (zen) => { set({ zen }); labAudio.detent(520); },
    setTableSize: (tableSize) => { set({ tableSize }); labAudio.detent(620); },
    setInspTab: (inspTab) => {
      set({ inspTab, inspectorOpen: true });
      if (inspTab === 'derivation' && !get().equations) get().fetchEquations();
      labAudio.detent(600);
    },
    setStepIdx: (i) => {
      const s = get();
      const steps = s.equations?.steps || [];
      const len = Math.max(steps.length, s.scene.components.length, 1);
      const nextIdx = ((i % len) + len) % len;
      // Also select the component referenced by that derivation step so Inspector & Anatomy Cutaway switch live!
      const stepPartId =
        steps[nextIdx]?.part ||
        steps[nextIdx]?.parts?.[0] ||
        s.scene.components[nextIdx]?.id ||
        null;
      const validPart = stepPartId && s.scene.components.some((c) => c.id === stepPartId) ? stepPartId : null;
      set({
        stepIdx: nextIdx,
        ...(validPart ? { selectedId: validPart } : {}),
        ...(validPart && s.inWorldCutawayId ? { inWorldCutawayId: validPart } : {}),
      });
      labAudio.detent(620);
    },

    selectPart: (selectedId) => {
      set({ selectedId });
      if (selectedId) labAudio.detent(760);
    },
    setHoveredId: (hoveredId) => set({ hoveredId }),
    openInWorldCutaway: (id) => {
      set({ inWorldCutawayId: id, ...(id ? { selectedId: id } : {}) });
      if (id) {
        labAudio.detent(840);
        checkMissions();
      }
    },
    setCutawayFullScreen: (cutawayFullScreen) => {
      set({ cutawayFullScreen });
      if (cutawayFullScreen) labAudio.detent(880);
    },
    setAimingFromId: (aimingFromId) => {
      set({ aimingFromId, wiringFrom: null, placingPartType: null });
      if (aimingFromId) labAudio.detent(820);
    },
    setPlacingPart: (placingPartType) => {
      set({
        placingPartType,
        placingYaw: 0,
        ...(placingPartType ? { aimingFromId: null, wiringFrom: null } : {}),
      });
      if (placingPartType) labAudio.detent(700);
    },
    rotatePlacingYaw: (deltaDeg) => {
      set((s) => ({
        placingYaw: Math.round((((((s.placingYaw + deltaDeg + 180) % 360) + 360) % 360) - 180) * 10) / 10,
      }));
      labAudio.detent(640);
    },
    aimAtTarget: (targetId) => {
      const s = get();
      const fromId = s.aimingFromId;
      if (!fromId || fromId === targetId) { set({ aimingFromId: null }); return; }
      const sc = clone(s.scene);
      const src = sc.components.find((c) => c.id === fromId);
      const tgt = sc.components.find((c) => c.id === targetId);
      if (!src || !tgt) { set({ aimingFromId: null }); return; }
      pushUndoSnapshot();
      const dx = tgt.pos[0] - src.pos[0];
      const dy = tgt.pos[1] - src.pos[1];
      const outLen = Math.hypot(dx, dy) || 1;
      const uOutX = dx / outLen;
      const uOutY = dy / outLen;

      const reflective = new Set(['mirror', 'coupler', 'dichroic', 'grating', 'slm', 'retro']);
      let yawDeg: number;
      if (reflective.has(src.type)) {
        const hit = s.beams.find(
          (b) => Math.hypot(b.b[0] - src.pos[0], b.b[1] - src.pos[1]) < 36 && Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) > 5,
        );
        let nx = uOutX;
        let ny = uOutY;
        if (hit) {
          const bx = hit.a[0] - hit.b[0];
          const by = hit.a[1] - hit.b[1];
          const bLen = Math.hypot(bx, by) || 1;
          nx = uOutX + bx / bLen;
          ny = uOutY + by / bLen;
          if (Math.hypot(nx, ny) < 1e-4) { nx = uOutX; ny = uOutY; }
        }
        yawDeg = Math.round(((Math.atan2(-ny, -nx) * 180) / Math.PI) * 10) / 10;
      } else {
        yawDeg = Math.round(((Math.atan2(uOutY, uOutX) * 180) / Math.PI) * 10) / 10;
      }
      src.yaw = Math.round((((((yawDeg + 180) % 360) + 360) % 360) - 180) * 10) / 10;
      set({ scene: sc, aimingFromId: null });
      labAudio.chime();
      get().simulateNow();
      get().fetchEquations();
    },
    setWiringFrom: (wiringFrom) => {
      set({ wiringFrom, aimingFromId: null });
      if (wiringFrom) labAudio.detent(860);
    },
    connectFiberPort: (targetId, targetPort) => {
      const s = get();
      const from = s.wiringFrom;
      if (!from) {
        set({ wiringFrom: { id: targetId, port: targetPort }, aimingFromId: null });
        labAudio.detent(860);
        return;
      }
      if (from.id === targetId && from.port === targetPort) { set({ wiringFrom: null }); return; }
      pushUndoSnapshot();
      const sc = clone(s.scene);
      const exists = sc.fibers.find(
        (f) =>
          (f.a[0] === from.id && f.a[1] === from.port && f.b[0] === targetId && f.b[1] === targetPort) ||
          (f.b[0] === from.id && f.b[1] === from.port && f.a[0] === targetId && f.a[1] === targetPort),
      );
      if (!exists) {
        let idx = 1;
        while (sc.fibers.some((f) => f.id === `f${idx}`)) idx++;
        sc.fibers.push({
          id: `f${idx}`,
          a: [from.id, from.port],
          b: [targetId, targetPort],
          name: `Fibre ${idx}`,
          params: { kind: 'Polarisation-maintaining', length_m: 1 },
        });
      }
      set({ scene: sc, wiringFrom: null });
      labAudio.chime();
      get().simulateNow();
      get().fetchEquations();
    },
    deleteFiber: (fiberId) => {
      pushUndoSnapshot();
      const sc = clone(get().scene);
      sc.fibers = sc.fibers.filter((f) => f.id !== fiberId);
      set({ scene: sc });
      labAudio.detent(440);
      get().simulateNow();
      get().fetchEquations();
    },
    setCmdOpen: (cmdOpen) => set({ cmdOpen }),
    setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
    setPartsDrawerOpen: (partsDrawerOpen) => set({ partsDrawerOpen }),
    setReportOpen: (reportOpen) => set({ reportOpen }),
    setRadialPos: (radialPos) => { set({ radialPos }); if (radialPos) labAudio.detent(780); },
    setProjected: (projected) => set({ projected }),
    triggerCameraReset: () => { set({ cameraResetTick: get().cameraResetTick + 1 }); labAudio.detent(690); },
    triggerWavePulse: () => { set({ wavePlaying: true }); labAudio.detent(820); },
    setWavePlaying: (wavePlaying) => set({ wavePlaying }),
    setQuadTheta: (quadTheta) => set({ quadTheta }),
    nextMission: () => { set({ missionIdx: (get().missionIdx + 1) % 3 }); labAudio.detent(700); },
    toggleMissionCollapsed: () => set({ missionCollapsed: !get().missionCollapsed }),

    setSweepOpen: (sweepOpen) => {
      set({ sweepOpen });
      if (sweepOpen && !get().sweepData && !get().sweepRunning) {
        get().runSweep();
      }
    },

    runSweep: (override) => {
      const s = get();
      const spec = override || s.presetSweep;
      if (!spec) return;
      const id = nextWsId();
      latestSweep = id;
      set({ sweepOpen: true, sweepRunning: true });
      const steps = Math.min(spec.steps || 49, 65);
      const sent = sendWs({
        type: 'sweep',
        id,
        scene: s.scene,
        settings: { ...s.settings, bundle: s.bundle, mode: s.mode === 'theory' ? 'ideal' : s.mode },
        comp: spec.comp,
        param: spec.param,
        start: spec.start,
        stop: spec.stop,
        steps,
        watch: spec.watch,
      });
      if (!sent) set({ sweepRunning: false });
    },

    updateSettings: (patch) => {
      set({ settings: { ...get().settings, ...patch } });
      labAudio.detent(680);
      get().simulateNow();
    },

    updateParam: (compId, key, value, pushUndo = false) => {
      if (pushUndo) pushUndoSnapshot();
      const sc = clone(get().scene);
      const comp = sc.components.find((c) => c.id === compId);
      if (!comp) return;
      comp.params = { ...comp.params, [key]: value };
      set({ scene: sc });
      get().simulateNow();
    },

    updateFiberParam: (fiberId, key, value) => {
      const sc = clone(get().scene);
      const fib = sc.fibers.find((f) => f.id === fiberId);
      if (!fib) return;
      fib.params = { ...fib.params, [key]: value };
      set({ scene: sc });
      get().simulateNow();
    },

    movePart: (compId, pos, done) => {
      if (done) pushUndoSnapshot();
      const s = get();
      const sc = clone(s.scene);
      const comp = sc.components.find((c) => c.id === compId);
      if (!comp) return;
      comp.pos = pos;
      let [tw, td] = s.tableSize;
      const needW = Math.ceil(((Math.abs(pos[0]) + 140) * 2) / 200) * 200;
      const needD = Math.ceil(((Math.abs(pos[1]) + 140) * 2) / 200) * 200;
      const nextTable: [number, number] = [Math.min(4000, Math.max(tw, needW)), Math.min(2600, Math.max(td, needD))];
      set({ scene: sc, ...(nextTable[0] !== tw || nextTable[1] !== td ? { tableSize: nextTable } : {}) });
      if (done) {
        labAudio.detent(560);
        get().simulateNow();
        get().fetchEquations();
      } else {
        get().traceFast();
      }
    },

    rotatePart: (compId, deltaDeg) => {
      pushUndoSnapshot();
      const sc = clone(get().scene);
      const comp = sc.components.find((c) => c.id === compId);
      if (!comp) return;
      comp.yaw = ((((comp.yaw + deltaDeg + 180) % 360) + 360) % 360) - 180;
      set({ scene: sc });
      labAudio.detent(640);
      get().simulateNow();
    },

    togglePartMode: (compId) => {
      pushUndoSnapshot();
      const sc = clone(get().scene);
      const comp = sc.components.find((c) => c.id === compId);
      if (!comp) return;
      comp.mode = comp.mode === 'ideal' ? 'real' : comp.mode === 'real' ? null : 'ideal';
      set({ scene: sc });
      labAudio.detent(700);
      get().simulateNow();
    },

    addComponent: (type, pos, yaw = 0) => {
      const cat = get().catalog;
      if (!cat || !cat.components[type]) return;
      pushUndoSnapshot();
      const sc = clone(get().scene);
      let idx = 1;
      while (sc.components.some((c) => c.id === `${type}${idx}`)) idx++;
      const spec = cat.components[type];
      const z = spec.group === 'Fibre optics' && type !== 'collimator' ? 20 : 100;
      const finalPos: [number, number, number] = pos ? [pos[0], pos[1], z] : [0, -100, z];
      const item: ComponentItem = {
        id: `${type}${idx}`,
        type,
        name: `${spec.label} ${idx}`,
        pos: finalPos,
        yaw,
        pitch: 0,
        params: {},
      };
      sc.components.push(item);
      const burstColor =
        spec.group.toLowerCase().includes('source') ? '#ff5d6c'
        : spec.group.toLowerCase().includes('detect') ? '#34c37a'
        : '#4da3ff';
      set({
        scene: sc,
        selectedId: item.id,
        recentPartId: item.id,
        placingPartType: null,
        placementBurst: { id: Date.now() + Math.random(), pos: finalPos, color: burstColor },
        cmdOpen: false,
      });
      labAudio.chime();
      get().simulateNow();
      get().fetchEquations();
    },

    deletePart: (compId) => {
      pushUndoSnapshot();
      const sc = clone(get().scene);
      sc.components = sc.components.filter((c) => c.id !== compId);
      sc.fibers = sc.fibers.filter((f) => f.a[0] !== compId && f.b[0] !== compId);
      set({
        scene: sc,
        selectedId: get().selectedId === compId ? null : get().selectedId,
        inWorldCutawayId: get().inWorldCutawayId === compId ? null : get().inWorldCutawayId,
      });
      labAudio.detent(420);
      get().simulateNow();
      get().fetchEquations();
    },

    duplicatePart: (compId) => {
      const sc = clone(get().scene);
      const orig = sc.components.find((c) => c.id === compId);
      if (!orig) return;
      pushUndoSnapshot();
      let idx = 1;
      while (sc.components.some((c) => c.id === `${orig.type}${idx}`)) idx++;
      const copy: ComponentItem = {
        ...clone(orig),
        id: `${orig.type}${idx}`,
        name: `${orig.name || orig.type} copy`,
        pos: [orig.pos[0], orig.pos[1] - 50, orig.pos[2]],
      };
      sc.components.push(copy);
      set({
        scene: sc,
        selectedId: copy.id,
        recentPartId: copy.id,
        placementBurst: { id: Date.now() + Math.random(), pos: copy.pos, color: '#4da3ff' },
      });
      labAudio.chime();
      get().simulateNow();
    },

    undo: () => {
      const s = get();
      if (!s.undoStack.length) return;
      const prev = s.undoStack[s.undoStack.length - 1];
      set({ undoStack: s.undoStack.slice(0, -1), redoStack: [...s.redoStack, clone(s.scene)], scene: prev });
      labAudio.detent(540);
      get().simulateNow();
    },

    redo: () => {
      const s = get();
      if (!s.redoStack.length) return;
      const next = s.redoStack[s.redoStack.length - 1];
      set({ redoStack: s.redoStack.slice(0, -1), undoStack: [...s.undoStack, clone(s.scene)], scene: next });
      labAudio.detent(600);
      get().simulateNow();
    },

    traceFast: () => {
      if (isWsOpen()) {
        if (traceInFlight) { traceQueued = true; return; }
        traceInFlight = true;
        const { scene, mode } = get();
        sendWs({ type: 'trace', id: nextWsId(), scene, settings: { mode } });
      } else {
        const { scene, mode } = get();
        fetch('/api/trace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scene, settings: { mode } }),
        })
          .then((r) => r.json())
          .then((d) => { if (d.beams) set({ beams: d.beams }); })
          .catch(() => {});
      }
    },

    simulateNow: () => {
      const { scene, settings, bundle, verify, mode } = get();
      const payload = { scene, settings: { ...settings, bundle, verify, mode: mode === 'theory' ? 'ideal' : mode } };
      if (isWsOpen()) {
        if (simInFlight) { simQueued = true; return; }
        simInFlight = true;
        const id = nextWsId();
        latestSim = id;
        set({ solving: true });
        sendWs({ type: 'simulate', id, ...payload });
      } else {
        const id = nextWsId();
        latestSim = id;
        set({ solving: true });
        const t0 = performance.now();
        fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
          .then((r) => r.json())
          .then((d: SimResult) => {
            if (id < latestSim) return;
            set({
              sim: d,
              beams: d.beams ?? get().beams,
              solving: false,
              solveStatus: `${Math.round(performance.now() - t0)} ms · ${d.computed_by?.solve || 'numpy'}`,
            });
            checkMissions();
          })
          .catch(() => set({ solving: false, solveStatus: 'Offline' }));
      }
    },

    fetchEquations: () => {
      const { scene, mode } = get();
      const id = nextWsId();
      latestEq = id;
      const payload = { what: mode === 'theory' ? 'theory' : 'model', scene, settings: { mode } };
      if (!sendWs({ type: 'equations', id, ...payload })) {
        fetch('/api/equations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
          .then((r) => r.json())
          .then((d: EquationsResult) => { if (id >= latestEq) set({ equations: d }); })
          .catch(() => {});
      }
    },
  };
});
