# QuantumLab: plan for the new interface and documentation

Status, 26 December 2026, second version: **plan only, nothing here is built.** It replaces section 9 ("Interface and experience") of [PLAN.md](PLAN.md). The physics it was waiting for (phases 3 to 7 and Theory mode) is now built.

## 1. Short version

| Question | Plan |
|---|---|
| What gets built | One app with three places: **Bench**, **Circuits**, **Docs** |
| The new idea | A **derivation strip**: step through the experiment and watch the state and the light move together |
| Signature look | Parts are drawn in lines, then become solid; the experiment is animated (section 8) |
| Technology | React 19, TypeScript, Vite, react-three-fiber; the Python backend stays |
| Look | Neutral lab surfaces; strong colour is kept for light and for warnings |
| Documentation | Written by us, stored in the project, works offline; live background and links on top |
| Desktop app | Tauri 2, as the last step |
| First thing you get | Two clickable mock-ups; you pick one before any app code |

## 2. What is wrong with today's screen

Seen on a 1600 × 900 window:

| Problem | Fix |
|---|---|
| The top bar wraps into two rows | One row: place, file, mode, search. Bundle and Verify move to Settings |
| With Equations open there are four columns and the table gets about a third | Two side areas at most; equations and settings share one, resizable |
| Formulas scroll sideways in a narrow column | A wide **Derivation** view, and readable states (section 7) |
| Ten instrument tabs wrap, and several are empty for a given bench | Only the instruments this bench can feed, grouped: Measure, Analyse, Lab |
| The part list is one long column of 44 buttons | Search first, grouped icons, recently used on top |
| The description of an experiment fills a whole column | A card on the table that can be closed |
| Mode letters and detector flags overlap the parts | Labels keep clear of each other and fade when zoomed out |

Everything that works today carries over: all parts and fibre, the experiments, Real, Ideal and Theory, every instrument and lab tool, the Equations panel and the circuit page.

## 3. Principles

1. **The bench is the screen.** Panels sit around it, collapse, and can be resized.
2. **Colour belongs to light.** Beams are drawn in their true wavelength colour. The interface itself is neutral, so nothing competes with them.
3. **Every number explains itself.** Each reading, parameter, part and gate has a "?" that opens its documentation at the right place.
4. **Nothing stale looks current.** While a result is recalculating, the old one is dimmed and marked.
5. **Keyboard and mouse both work** for placing, moving, rotating and wiring.

## 4. Look

| Token | Dark room | Lights on |
|---|---|---|
| Table and canvas | `#16181B` anodised black | `#E9EBEE` |
| Panel | `#212428` | `#FFFFFF` |
| Line | `#363B41` | `#C9CED5` |
| Text | `#E7E9EC` | `#15181C` |
| Secondary text | `#9AA1AA` | `#5A626C` |
| Focus and selection | `#7FB2E5` | `#2F5D8C` |

Warnings are amber `#E8A317`, errors red `#E5484D`, always with an icon and words.

- **Type:** IBM Plex Sans for the interface and documentation, with fixed-width digits in readings; IBM Plex Mono for code only; KaTeX for mathematics. All stored in the project.
- **3D:** real mounts, posts, knobs and housings per part; soft shadows; beam glow; engraved hole grid. Detail drops automatically when the frame rate falls.
- **Motion:** only to show what changed or what the light does (section 8). Reduced-motion settings are respected.

## 5. Frame of the app

```
┌ QuantumLab │ Bench  Circuits  Docs │ file name ● │  Real · Ideal · Theory  │ Search Ctrl+K │ Settings ┐
│                                        the current place                                              │
└ solved in 12 ms · 2 warnings ─────────────────────────────────────────────────────────────────────────┘
```

- **Start screen:** experiment gallery with a picture and what each shows; recent files; new bench; new circuit.
- **Ctrl+K:** add a part, open an experiment, run a sweep, open a documentation page.
- **Three working layouts**, one key each: **Build** (large table), **Measure** (large instruments), **Derive** (table and equations side by side).
- **Settings:** theme, grid, quality, bundle, Verify, optional downloads with their sizes.

## 6. Bench

```
┌ parts ──┬──────────────────── optical table ────────────────┬ inspector | equations ┐
│ search  │                                           [3D|Top]│ name               ?  │
│ icons   │        a        ▣━━━ c                            │ Settings              │
│ recent  │   ▭━━━━━━━━━━━━╱                                  │ Imperfections         │
│─────────┤                ╲━━━ d                             │ Readings here         │
│ on table│ [move][rotate][aim][measure]                      │                       │
│         ├ ◀ start · splitter · phase · mirrors · splitter ▶ ┤  state after the      │
│         │            derivation strip                       │  chosen step          │
│         ├ Measure │ Analyse │ Lab ──────────────────────────┤                       │
└─────────┴──────────── resizable, collapsible ───────────────┴───────────────────────┘
```

**Placing and moving**
- Drag from the library; a ghost part previews where the beam will go.
- Drop onto a beam and the part centres and turns itself.
- **Aim:** select a mirror, then click where the light should go.
- Live overlap percentage on beam splitters; one button to match two path lengths.
- Box select, groups, copy, paste, duplicate, lock, align, undo and redo.
- Readouts while dragging: angle, distance, optical path length, delay in ns.
- Exact values can be typed in the inspector. Arrow keys nudge by one grid step.
- Fibres are drawn by clicking one port then another, with length and type on the cable.

**Looking**
- Click any beam: power, polarisation ellipse, beam width along the path, spectrum, coherence.
- Labels, beam names and port names can be switched on and off.
- Saved views; top-down view for layout; "follow this beam" from a source.

**The table**
- Drag its edge or pick a standard size; it grows when a part is pushed past the edge.
- **Parts list:** an expandable table of everything on the bench (name, type, position, key settings), sortable and editable in place.

**Instruments**
- Plots with hover values, zoom, export to PNG and CSV, and a table view.
- **Compare real and ideal:** one button draws both curves of a sweep.
- **Pin a result** to compare it with the next change.
- Sweep any parameter of any part, or two at once as a heat map.

## 7. Derivation view and Theory mode

The part you liked, made the centre of the Derive layout.

- **Derivation strip:** one marker per step. Step with the arrow keys or press play. The table lights the beams the light has reached and the part acting now; the state is shown beside it.
- **Both directions:** click a part to jump to its step, a symbol to see which knob sets it, a mode letter to see its beam. Turn the knob and the formula's value follows.
- **Before and after:** the previous state stays visible above the new one, with the changed terms marked.
- **Readable states** (needs work in `engine/theory.py`): leave empty modes out of kets (|1_c⟩ rather than |1,0,0,0⟩), take common factors outside, give long pieces a name and define it once.
- **Reading mode:** the whole derivation as one page, with the layout picture, to print or save as PDF; copy any formula as LaTeX.
- **Theory look:** the table can switch to a flat diagram of the same bench, drawn like a textbook figure.
- **Compare:** Theory, Ideal and Real values side by side on every detector.

## 8. Animation and realism

The signature look: **parts are drawn, then built.** Thin lines trace a part, then it fills in as a solid, real object.

| Event | What you see |
|---|---|
| Drag from the library | The ghost is a line drawing of the part, with the predicted beam dashed |
| Drop | The footprint traces on the table, edges rise, surfaces fill in, the post and screws seat (about 0.6 s) |
| Move or turn | Mount and knobs move; beams re-aim live |
| Beam arrives | A front runs from the source; each part reacts as it is reached. Delays follow real path lengths, slowed by a stated factor |
| Change a setting | The thing that would turn on the bench turns: waveplate ring, mirror knob, delay stage |
| Open a part | It comes apart into its elements, with drawn lines naming fast axis, coating and ports |
| Detector | Flashes and clicks at a rate taken from the computed counts |
| Derivation step | The beams and part of that step light up |
| Open an experiment | The table draws itself in the order the light meets the parts |
| Delete | The reverse: solid to lines to gone |

**Rules**
- **Animation never says something false.** A single photon is not drawn as a ball picking one arm of an interferometer: the amplitude shows on both arms, and a dot appears only at a detector.
- It never delays input, any new action interrupts it, and one switch turns it off. Reduced-motion settings do the same.
- The view renders only while something moves, as today.

**Realism**
- **Better part models** (the largest single gain): bevels, real mounts, knobs, engravings, cables. Modelled in Blender and loaded as glTF files, replacing today's boxes and cylinders.
- **Rendering:** contact shadows, ambient occlusion, soft glow on beams, anodised and brushed-metal textures, depth of field when one part is in focus.
- **Stills:** an optional path-traced "render" button for figures and reports.
- The live view can look like a good product render, not like a photograph.

**How the lines are made:** from the edges of each 3D model, inside Three.js, so they follow the camera. Anatomy draws flat figures from one fixed viewpoint, so it sets the drawing style and makes the documentation figures, but does not run in this view.

## 9. Circuits

```
┌ gates ────────┬───────────────── circuit ──────────────────┬ gate / noise ──────┐
│ One qubit     │ q0 ──H──●─────────M──                      │ Rz   θ = pi/4    ? │
│ Rotations     │ q1 ─────⊕──Rz─────M──                      │ matrix             │
│ Two and three │                     ▲ step 3 of 5  ◀ ▶     │ noise (real mode)  │
│ Measure       ├ Probabilities │ Amplitudes │ Bloch │ Density matrix │ Code ──────┤
└───────────────┴────────────────────────────────────────────┴────────────────────┘
```

- Drag gates onto wires; drag to move; multi-qubit gates by clicking the wires.
- **Step through:** see the state after each column.
- Bloch sphere per qubit, entanglement between any two, formulas with named angles (Exact bundle).
- **Code tab:** OpenQASM 2 and JSON, editable both ways, with errors pointing at the line.
- Large circuits switch to a compact view; results that do not fit say why and what to change.

## 10. Documentation

### 10.1 What gets a page

| Area | Pages | Covers |
|---|---|---|
| Parts and fibre | about 45 | What it is in a real lab, ports, parameters, the mathematics, real against ideal |
| Experiments | 14 | Aim, layout, step-by-step theory, what to change, expected numbers |
| Circuit gates | about 12 | All 35 gates grouped by family: matrix, Bloch-sphere action, identities |
| Noise channels | 1 | The 5 channels as Kraus operators |
| Circuit examples | 7 | Bell, GHZ, teleportation, Grover and the rest |
| Concepts | about 20 | operator rules and Dirac notation, Jones calculus, Gaussian beams, how the bench is solved, coherence, g², photon statistics, HOM, SPDC, squeezing, homodyne, state vectors, density matrices, entanglement measures, Bell inequalities, real and ideal |
| Instruments and app | about 8 | Each result tab, bundles and providers, files, shortcuts |

About 100 pages.

### 10.2 One page, one shape

1. **In one paragraph:** plain language, no equations.
2. **In the lab:** what the real device or setup looks like and what goes wrong with it.
3. **The mathematics:** derivation from first principles, every symbol defined, sign and phase conventions stated.
4. **What QuantumLab computes:** the exact model used, and **what it leaves out**.
5. **Parameters:** a table generated from the program's own catalogue, so it cannot drift from the code. The operator rule comes from the Theory engine for the same reason.
6. **Try it:** a button that loads a small bench or circuit showing the effect.
7. **Worked numbers:** checked automatically against the engine by the tests.
8. **Further reading:** textbooks and papers.

### 10.3 Where the text comes from

| | Written and stored in the project | Fetched live |
|---|---|---|
| Used for | The whole page above | A "Background" box and links |
| Works offline | Yes | No; the box says so |
| Matches the simulator | Yes, tested | No: other sources use other conventions |

**Recommendation: do not generate the main explanations from the internet.** A beam splitter, a waveplate or a squeezed state is written with different phase conventions in different places. A page pulled live could contradict the numbers beside it, and nobody would notice.

Live parts:
- **Wikipedia summary** for the topic, fetched by the browser, cached, with attribution and its licence (CC BY-SA). Only the article title is sent. Wikimedia limits request rates, so results are cached.
- **Links** to arXiv papers, textbooks and encyclopaedias. Their text is linked, never copied.
- A switch turns all online content off.

### 10.4 Finding it

- "?" on every part, parameter, gate, reading and warning opens the page beside your work.
- Docs as its own place: tree, full-text search, links between pages, pop-out window.
- Pages are Markdown files with TeX mathematics in `docs/`, so you can read and correct them.

### 10.5 Keeping it true

Tests fail when a part, gate, experiment or instrument has no page, when a formula does not render, when a link is broken, or when a worked number no longer matches the engine.

Automatic tests cannot prove that a derivation is right. Each page is reviewed against a textbook source, and pages not yet reviewed by a person are labelled so.

## 11. Technology

| Part | Choice | Why |
|---|---|---|
| Interface | React 19 + TypeScript + Vite | Many panels sharing one state; type checks across a large app |
| 3D | react-three-fiber 9 + drei | Keeps Three.js, which the current view already uses. Version 10 is still pre-release |
| State | Zustand | Small; undo and redo stay simple |
| Controls | Radix | Accessible menus, dialogs and tabs |
| Plots | A canvas plotting library (uPlot) and own drawings for states | Fast with many points |
| Documentation | Markdown + KaTeX | Offline mathematics |
| Server | The current Python server | The new interface needs no new framework yet. Progress and cancel for long runs are added when needed |
| Desktop | Tauri 2 | Small installer; uses the WebView2 already in Windows |

**Why not just restyle today's pages?** They are about 2,000 lines of plain JavaScript, and restyling is far less work. But resizable panels, the derivation strip linked to the table and about 100 documentation pages would mean writing a framework by hand. The 3D and plotting code carries over.

**Not Next.js:** it is for web pages rendered on a server; this is one local app.

The built interface is committed, so running it still needs only Python. Node (already on this PC) is needed only to change it. The libraries above are downloads from the npm registry. The desktop step needs Rust and the Microsoft C++ Build Tools (several GB; Rust is not installed here).

The one addition to the backend: a geometry-only request, so the ghost beam can follow the mouse without solving the quantum problem.

## 12. Build order

Each step ends with something you can run. Today's interface stays available until step 7.

| # | Step | You get | Proof | Size |
|---|---|---|---|---|
| 0 | Mock-ups | Two clickable designs of bench, derivation, circuit and a documentation page; one part that draws itself and turns solid in real 3D, with a running beam | You pick one | S |
| 1 | Frame | New shell, themes, layouts, files, Ctrl+K, the three modes | Every experiment opens and gives today's numbers | M |
| 2 | Derivation | Strip, linked highlighting, readable states, reading mode | Theory tests pass; the Mach–Zehnder can be followed step by step | L |
| 3 | Bench view | 3D table with new part models, animation, placing and moving tools, parts list, table resize | Build the Mach–Zehnder from an empty table by mouse and by keyboard | XL |
| 4 | Instruments | All instruments and lab tools, beam inspector, compare, pin, export, 2D sweep | Numbers equal today's | L |
| 5 | Circuits | New editor, step-through, Bloch and density views, code tab | All examples match; OpenQASM round-trips | L |
| 6 | Documentation | Reader, "?" everywhere, about 100 pages, live background | Coverage, formula, link and number tests pass | XL |
| 7 | Finish | Accessibility and speed pass, old interface removed | Keyboard-only run; 60 frames per second on a full bench | M |
| 8 | Desktop app | Installer | Installs and runs on a clean copy | M |

Documentation text can be written from step 1 on: concepts and experiments first, then parts, then gates.

## 13. Speed and access targets

- Dragging stays at the screen's frame rate; ghost beam within 100 ms.
- Small benches solve fast enough to feel live; long ones show that they are running and can be abandoned.
- Text contrast meets WCAG AA in both themes; every plot has a table view; state is never shown by colour alone.

## 14. Risks

| Risk | Answer |
|---|---|
| The rewrite loses something that works | A checklist of today's features; old interface kept until step 7; numbers compared |
| Documentation has mistakes | Conventions stated, numbers tested, review status shown per page |
| Detailed 3D is slow on a laptop | Quality levels and a plain mode |
| Too large to judge at once | You see each step before the next |

## 15. Not in this plan

New physics, macOS and Linux builds, accounts or cloud sharing, several people editing one bench.

## 16. Decisions for you

1. **New framework (recommended) or restyle today's pages?** Section 11.
2. **Order:** derivation view second, as above (recommended), or the bench view first?
3. **Documentation source:** written and tested locally with live background (recommended), or more taken live from the internet?
4. **Desktop app:** the last step (recommended), or stay in the browser?
