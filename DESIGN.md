# QuantumLab Studio — Design System (`DESIGN.md`)

> **Aesthetic Direction:** Calm, tactile **Apple Pro Apps** paired with a restrained 3-step neutral tonal ladder (inspired by `dytoclickv2`), soft rounded geometry (`rounded-full` pills, `rounded-xl` cards, `rounded-[22px]` Dock), and crisp `framer-motion` spring choreography.
> **Anti-Reference:** Zero boxy square chrome, zero loud multi-color button gradients, zero stacked `blur(26px)` performance drains, zero duplicated toolbar actions.

---

## 1. Calm Dual Physical Environments (Color Tokens)

Defined in [web/src/index.css](web/src/index.css). Both **Calm Obsidian Dark** and **Calm Daylight Studio** use clean 3-step neutral surfaces so physical laser beams, Logic Pro LED peak meters, Anatomy cutaways, and complex-phase quantum plots carry chromatic meaning without visual fatigue.

| Token | Calm Obsidian Dark (`:root`) | Calm Daylight Studio (`[data-theme='light']`) | Role |
| :--- | :--- | :--- | :--- |
| `--bg` | `#000000` | `#F6F7FB` | Deep backdrop behind 3D bench & circuit tracks |
| `--surface` | `#0B0B0D` | `#FFFFFF` | Flush opaque sidebars, toolbars & inspectors (zero GPU blur cost) |
| `--surface-2` | `#161619` | `#EDF0F4` | Soft-rounded `.pro-key` controls, cards, active segments |
| `--surface-hover` | `#202026` | `#E3E7EE` | Tactile hover lift |
| `--surface-recessed` | `#070709` | `#EEF1F6` | Recessed tracks, search pills, LCD well |
| `--border` | `#242429` | `#DFE1EA` | Clean 1px structural hairlines |
| `--border-hi` | `#34343D` | `#C7CBD9` | Focused / hovered borders |
| `--ink` | `#EDEDF3` | `#1C1C28` | Primary text |
| `--ink2` | `#9C9CA7` | `#626478` | Secondary labels & metadata |
| `--ink3` | `#686874` | `#8F92A6` | Subtle placeholders & tertiary captions |
| `--accent` | `#3B82F6` | `#2B6CD9` | Calm sapphire primary — active mode, selection, progress line |
| `--accent-hi` | `#60A5FA` | `#1D56B8` | Highlighted accent ink |
| `--beam` | `#E55353` | `#DC3E42` | Laser beam / Fire Pulse / clip LED |
| `--ok` | `#38B876` | `#2F8A5B` | Nominal LED green, Aim guide, WebGPU live status |
| `--warn` | `#D49A3A` | `#B7791F` | Amber threshold, rotation gates, timeline step |

---

## 2. Shell Geometry, Native Camera & 3-Zone Pro Dock

### Top Control Bar & Signature Recessed LCD (`.pro-toolbar` + `.pro-lcd`)
- **Height:** `52px`, flush opaque surface (`--surface`) with 1px hairline border.
- **Left:** Circular QuantumLab brand badge, Library toggle, **Transport Cluster** (`⏮ ▶/⏸ ⏭` + beam step), Undo/Redo, and Open/Save.
- **Center Recessed LCD (`.pro-lcd`, `rounded-full` / `h-[38px]`):** Clickable Experiment / Circuit selector, live detector counts / `g²(0)` or circuit peak state / entropy, and a `2px` `var(--accent)` progress bar.
- **Right:** `rounded-full` segmented controls (`Iso | Top | Block` + Fit, `Real | Ideal | Theory`), E-Field, Audio, Light/Dark theme switch, Zen, and `WebGPU` status dot.
  - **`Block` Mode:** Replaces the legacy 2D editor with a full 3D modular schematic mode directly inside the WebGPU bench — color-coded architectural blocks (Sources, Mirrors, Crystal Splitters with 45° diagonal plate, Waveplates, Detectors), clean 25mm/100mm blueprint drafting grid, and full drag/snap/place/Aim/Cutaway interactivity.

### Native 3-Button & Touch Navigation ([Bench3D.tsx](web/src/components/Bench3D.tsx))
- **No separate Pan/Orbit toolbar button:** Left-click orbits the 3D table (or drags optics), Middle-click and Right-click pan smoothly across the table (`screenSpacePanning = false`), Scroll zooms, and touch supports 1-finger Orbit + 2-finger Pan/Pinch Zoom.
- **WebGPU-Native Aim Guide:** Uses segmented `CylinderGeometry` + `MeshBasicMaterial` dashes (avoiding `THREE.LineDashedMaterial` WebGPU shader crashes) with smooth exponential camera flight (`camGoalRef`).

### Always-Visible 3-Zone QuantumLab Pro Dock ([ProDock.tsx](web/src/components/ProDock.tsx), [DockEngine.tsx](web/src/components/dock/DockEngine.tsx))
- Permanently visible (never auto-hides), soft-rounded (`rounded-[22px]`), compact and centered inside the active viewport bounds (`bottom-[12px]`) with smooth spring magnification (`42px → 56px`):
  - **Zone A (Workspace Switcher):** Rounded-full `Bench | Circuits` capsule with a spring-sliding `.pro-primary` pill (`layoutId="qlab-dock-workspace"`) so switching studios is unmistakable.
  - **Zone B (Focused Tools):** Only 5 Bench tools (`Optics Library`, `Oscilloscope`, `Lab Challenges`, `Lab Report`, `Search ⌘K`) — no duplicate Orbit/Pan or Cutaway clutter.
  - **Zone C (Primary Action):** Soft-rounded `Pulse` (Bench) / `Sample` (Circuits) pill.

### Uncluttered Cutaway Entry Points
- **Exactly two clear places:** One `Cutaway` pill on the top-center Selected-Optic HUD (toggles the in-world exploded Anatomy cutaway) and the dedicated `Anatomy` tab inside the right Inspector (with an `Expand` button for Full-Screen Anatomy Theater).

---

## 3. Performance & Scientific Visualizations

- **60fps Idle Performance:** `Bench3D.tsx` diffs projected 2D screen coordinates against a `0.75px` threshold (`0` Zustand updates/sec when idle); `ProjectedBenchLayers` (`React.memo`) isolates projected overlay updates from the 47 Optics Library cards; opaque docked panels eliminate heavy backdrop-blur overdraw.
- **Circuits Studio Upgrades ([CircuitsStudio.tsx](web/src/components/CircuitsStudio.tsx), [AnatomyQuantumWidgets.tsx](web/src/components/AnatomyQuantumWidgets.tsx)):**
  - **Expandable Bloch Spheres:** Global `Grid | Large` toggle plus per-qubit expand/collapse icon switching smoothly between compact grid spheres and `220×220px` high-detail Anatomy spheres with `|+⟩` / `|+i⟩` equatorial annotations.
  - **Density Matrix (`Rho`) `Area | Numbers` Toggle:** Switch seamlessly between proportional Hinton area squares and crisp tabular `Re + i·Im` / symbolic matrix entries.
