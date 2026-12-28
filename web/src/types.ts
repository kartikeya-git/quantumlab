export type WorkspaceView = 'bench' | 'circuits';
export type ThemeMode = 'dark' | 'light';
export type PhysMode = 'real' | 'ideal' | 'theory';
export type InspTab = 'controls' | 'derivation' | 'patchbay' | 'anatomy';
export type NavTool = 'orbit' | 'pan';
export type CameraPreset = 'iso' | 'top' | 'block';

export interface SweepSpec {
  comp: string;
  param: string;
  start: number;
  stop: number;
  steps: number;
  watch: string[];
}

export interface SweepResult {
  comp: string;
  param: string;
  watch: string[];
  points: Array<{ x: number; y: Record<string, number> }>;
  done: boolean;
  ms?: number;
}

export interface ParamSpec {
  label: string;
  kind?: 'number' | 'option' | 'text';
  default: number | string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: string[];
  ideal?: number | string | null;
}

export interface ComponentSpec {
  label: string;
  group: string;
  about?: string;
  params: Record<string, ParamSpec>;
  ports?: [number, number, number][];
  typical?: Record<string, Record<string, number | string>>;
}

export interface ComponentItem {
  id: string;
  type: string;
  name?: string | null;
  pos: [number, number, number];
  yaw: number;
  pitch?: number;
  mode?: 'real' | 'ideal' | null;
  params: Record<string, number | string>;
}

export interface FiberItem {
  id: string;
  a: [string, number];
  b: [string, number];
  name?: string | null;
  mode?: 'real' | 'ideal' | null;
  params: Record<string, number | string>;
}

export interface SceneData {
  version: number;
  mode: 'real' | 'ideal';
  components: ComponentItem[];
  fibers: FiberItem[];
}

export interface PresetItem {
  id: string;
  title: string;
  about: string;
  scene: SceneData;
  settings?: Record<string, unknown>;
  sweep?: SweepSpec | null;
}

export interface BundleInfo {
  label: string;
  about: string;
  uses: Record<string, string>;
}

export interface CatalogData {
  components: Record<string, ComponentSpec>;
  fiber: ComponentSpec;
  presets: PresetItem[];
  bundles: Record<string, BundleInfo>;
  jobs: Record<string, string>;
  installed: string[];
}

export interface BeamSegment {
  kind: string;
  nm: number;
  flux: number;
  a: [number, number, number];
  b: [number, number, number];
  w: [number, number];
  open?: boolean;
}

export interface DetectorReading {
  rate?: number;
  photon_flux?: number;
  power_w?: number;
  saturated?: boolean;
  stokes?: number[] | null;
  dop?: number;
  noise_db?: number;
}

export interface SimResult {
  detectors: Record<string, DetectorReading>;
  coincidences?: Array<{ detectors: string[]; rate: number; g2?: number; accidental?: number }>;
  histogram?: { detectors?: string[]; bins_ns?: number[]; counts?: number[]; rate?: number[]; g2?: number[] } | null;
  beams: BeamSegment[];
  fibers?: Record<string, { flux: number; nm: number }>;
  warnings?: string[];
  hazards?: string[];
  computed_by?: { solve: string };
}

export interface EqStep {
  part?: string;
  parts?: string[];
  name?: string;
  title?: string;
  rules?: string[];
  state?: string | string[];
  note?: string;
}

export interface EquationsResult {
  conventions?: string[];
  sources?: Array<{ text: string; latex: string }>;
  initial?: string[];
  steps?: EqStep[];
  results?: Array<{ key?: string; label: string; latex?: string; tex?: string; number?: number | null }>;
  notes?: string[];
  modes?: Array<{ name: string; pos: [number, number, number] }>;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  behind: boolean;
}
