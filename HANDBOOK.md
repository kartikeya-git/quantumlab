# QuantumLab handbook

Written 26 December 2026. It holds your instructions, the design choices, and a reference for every part of the program.
Tables of components, gates, experiments, bundles, versions and functions were read from the code on that day.

**Built** means it is in the program now. **Planned** means written down and not built. Nothing is committed to git beyond version 1.

## Contents

1. Your instructions
2. Standing rules
3. Design choices
4. Using the program
5. Architecture
6. Components: every part, its physics and its settings
7. Experiments
8. Circuits: gates, noise, formats
9. Backends and bundles
10. Frontend reference
11. Backend reference
12. Libraries, tools, tests and files
13. Limits and open items
14. Appendices: the project documents, unchanged

---

## 1. Your instructions

Every request, in order, in your own words (spelling unchanged), with what came of it.

### 1.1

> I want to build a software, it should be able to simulate quantum effects on a proper mathematical level. need a proper 3d manipulation (grid based for setting up optical experiments, with all the components, simulated exactly how they are in real world). even optical fibers/cabels, for introducing delays, etc. I need full components. you may use python for mathematical calculations.

**Result:** Version 1 built: a 3D optical bench with Python physics. The turn was interrupted part way.

### 1.2

> what happened?

**Result:** A question about the interruption.

### 1.3

> continue

**Result:** Work carried on.

### 1.4

> for the exactly like real world - keep two options: real world mode and ideal mode. in the ideal mode, all the real world tuning gets removed and it becomes an ideal device. 
>
> add an expandable table. add pulsed lasers, multi-photon support. SPDC crystals for entangled photons. multi mode entanglement. noon states, beam modes and more. add post processing after detectors detect it. for the detectors as well, make it ideal/real toggled. 
>
> improve the overall interface, currently it looks very 90s. you may use latest rendering frameworks, nextjs or something (if needed, not necessary) - we could also make it a desktop app (rust or c or c++ or something else?). make the interface way better and modern. make the UX also better for placing moving components etc. and the simulation too. add more realism in the simulation. 
>
> also for the backend calculation and simulation, you are using python, how are you doing it what framework?
> let's plan everything before you implement a single thing. give me full plan to implement.

**Result:** A plan only: PLAN.md. No code, as you asked.

### 1.5

> for now, let's hold on to the new interface and the desktop app. add all the physics first to the backend. phase 1, 3, 4, 5, 6, 7. for the backend in python, how are you handling the quantum logic? numpy? we can use numba as well for it. tell me first before implementing. there are other libraries also for quantum simulations, what are they? there are some even outside python like in julia. so explore and tell me everything.

**Result:** You held back the new interface and desktop app. The library survey (LIBRARIES.md) and the backend explanation came first.

### 1.6

> let's make the backend in a way that we can swap numpy, numba, and also sympy - this will allow us better calculations also. and we can also build state vectors, density matrix, etc. give options to swap between these frameworks. this can allow us to introduce another mode - quantum computing. where we can build and execute quantum circuits - with sympy we cna build larger circuits also but numpy, numba, etc. also work. 
>
> what can we add if needed - we can add Qutip also, deepquantum and other photonics libraries for precise simulations (you can add more than one if needed). SPDCalc, NeedALight also work. Finesse 3, diffractio, POPPY, pyMMF again good. for networks also we can use. julia we can integrate as a selectable backend.  add one or more combinations, and options to swap these combinations (make backend bundles, combine more than one for precise simulation and computing).

**Result:** Planned: swappable backends, bundles and a quantum-circuit mode.

### 1.7

> Start, add simple pages
> Backends then circuits, with plain part boxes and a circuit page

**Result:** Built: the backends, then circuit mode with a circuit page.

### 1.8

> show what each bundle uses for what. also, why cant we have spdc as single photon sources? 
>
> next implement this:
>
> * SPDCalc, NeedALight, diffractio, POPPY, pyMMF, Finesse and Julia are not installed. They belong to later phases.
> * State vectors and density matrices come from circuits only. Getting them from the optical bench is phase 4.
>
>
> Open and Save, the Timing and Bell test tabs in the browser, and an install on a clean machine. Circuits near 26 qubits need several GB of memory. test as much as we can for now, no need to test for 26 qubits.

**Result:** Built: bundle "what it uses" list, heralded single-photon experiments for your SPDC question, the listed libraries and Julia, states from the bench, clean-install check.

### 1.9

> continue

**Result:** Work carried on.

### 1.10

> looks good. now let's make the refined UI. for that we need proper plan. in the UI we already discussed a lot of things. to it add the quantum circuit simulation and other new things. and also let's add a documentation for every component, circuit, experiment, everything. detailed, with explaining math - if needed we can pull this live from internet. 
>
> show the full plan for the updated UI.

**Result:** A plan only: UI_PLAN.md, with documentation for everything.

### 1.11

> Physics first
> Plan phases 3 to 7 in the backend before any new interface

**Result:** A plan only: PHYSICS_PLAN.md.

### 1.12

> do phase 3 to 7.

**Result:** Built: phases 3 to 7.

### 1.13

> now for this, let's also have a completely theoretical version. where its similar to how we read theory. all devices ideal, all conditions ideal. all states carried properly, as if in the equations - and in all modes should also show the equations side by side, but in this mode specially.

**Result:** A plan for Theory mode and equations: THEORY_PLAN.md.

### 1.14

> Build all stages
> T1 to T4 as written, including the KaTeX download from npm

**Result:** Built: stages T1 to T4, KaTeX stored in the project.

### 1.15

> this is cool, now plan for a UI revamp.

**Result:** UI_PLAN.md rewritten. A plan only.

### 1.16

> https://github.com/wheresryan22/anatomy
>
> install this and tell me how we can use it for making our UI look way better.

**Result:** The anatomy skill installed in your Claude skills folder (outside this project), with advice on using it.

### 1.17

> it can also help for animating the experiment when placing each component. imagine a fully animated, 3d rendered, highly realistic animated experiment, which also uses these lines as animation for drawing, placing and other events, etc.

**Result:** Added to UI_PLAN.md as section 8, "Animation and realism".

### 1.18

> Build the prototype

**Result:** Built: static/prototype.html.

### 1.19

> More realism first
> Better models and glow in the prototype; leave the app unchanged

**Result:** Built: Blender models and glow in the prototype; the app left alone.

### 1.20

> Into the bench
> Bring glow, table, draw-in and these models into the app; others unchanged

**Result:** Built: glow, table, draw-in and models in the app.

### 1.21

> show me the full modified ui now

**Result:** Interrupted before it was finished.

### 1.22

> prepare a file, with all instructions I have given you till now. it should also contain every single documentation of every single element we have used including frontend and backend and the new design choices I told you about

**Result:** This handbook.

## 2. Standing rules

Taken from your instructions; they apply to future work.

| Rule | From |
|---|---|
| For a big change, agree a full plan before any code | 1.4, 1.5, 1.10 |
| Physics and correctness come before looks | 1.5, 1.11 |
| Explain how the backend does something before changing it | 1.5 |
| Every device and detector can be real or ideal | 1.4 |
| Show the equations beside the results, above all in Theory mode | 1.13 |
| Test as much as possible; no need to test 26 qubits | 1.8 |
| "Others unchanged": change only what was named | 1.19, 1.20 |
| The big interface rewrite (UI_PLAN.md) is not approved yet | 1.10, 1.15 |

## 3. Design choices

### 3.1 What you asked for, and where it stands

| Your choice | Status |
|---|---|
| Proper mathematical simulation in Python | Built |
| 3D, grid-based table; drag, turn and place parts as in a real lab | Built |
| Optical fibres and cables, for delays | Built |
| Real-world mode and ideal mode, also per detector and per part | Built |
| Pulsed lasers, multi-photon, SPDC pairs, multi-mode entanglement, NOON states, beam modes | Built |
| Post-processing after the detectors | Built (Processing tab) |
| Swappable NumPy, Numba, SymPy and other libraries, as bundles | Built |
| Quantum computing mode with circuits | Built |
| SPDC used as a single-photon source | Built (heralded experiments) |
| Theory mode: everything ideal, states carried as in the equations | Built |
| Lines that draw, then turn into a solid part, when placing | Built |
| A realistic, animated look: glow, better table, better part models | Built for laser, mirror, beam splitter cube, photon detector, power meter. Other parts keep simple shapes |
| Expandable table | **Not built.** The table is 1800 × 1200 mm |
| A modern interface and better placing and moving | **Planned** (UI_PLAN.md), not approved |
| Documentation inside the program for every part, circuit and experiment, with maths, online where useful | **Planned** (UI_PLAN.md section 10). This handbook is a file, not that in-app help |
| Animation of the whole experiment (light front, turning knobs, parts opening up) | Only in the prototype, in part |
| Desktop app | **On hold** |

### 3.2 The look as built

**Page.** A grid: top bar; parts list (208 px) on the left; 3D table in the middle; properties (304 px) on the right; instrument panel (264 px) below.

**Type.** Bahnschrift, then DIN Alternate, Roboto Condensed, Segoe UI; 14 px. Consolas for bit strings.

**Colours** (`static/style.css`):


| Token | Value | Used for |
|---|---|---|
| --panel | #dfe3dd | Page background |
| --raised | #f6f7f3 | Buttons |
| --line | #b6bdb4 | Borders |
| --ink | #18252b | Text |
| --ink2 | #4d5b61 | Secondary text |
| --blue | #1f5f8b | Selection and focus |
| --blue-dark | #174868 | Title and pressed border |
| --amber | #ffb000 | Warning |
| --bad | #b3261e | Error |
| --s1 | #257de0 | Plot series 1 |
| --s2 | #f47230 | Plot series 2 |
| --s3 | #00b894 | Plot series 3 |

**3D table and parts.**

| Item | Choice |
|---|---|
| Units | Millimetres, z up; beam height 100 mm by default |
| Table | 1800 × 1200 × 60 mm, brushed black anodising, countersunk holes every 25 mm |
| Background | `#0b0f12`, or `#a9b3b6` with Room lights on |
| Light | Warm main light with soft shadows, cool rim light from behind, a soft room environment |
| Glow | Anything brighter than white is blurred at five sizes and added back; dark view only |
| Beams | Colour of the wavelength; brightness on a log scale of photon flux; width follows the Gaussian beam |
| Draw-in | 1.4 s per part: lines 0–0.7 s, solid rises 0.4–1.1 s, screws seat 0.9–1.3 s, lines fade 1.0–1.4 s |
| Loading an experiment | Parts start 0.25 s apart at most, all started within about 2 s |
| While placing | The part is a line drawing until you click |
| Switches | **Animate** (off by default if the system asks for less motion), **Room lights** |
| Left out on purpose | Electrical cables, which would look like optical fibres |

**Rules for animation** (from UI_PLAN.md): it never states something false (a single photon is not drawn picking one arm); it never delays input; one switch turns it off; the view redraws only while something changes.

### 3.3 The planned interface (not approved)

| Question | Plan |
|---|---|
| Shape | One app with Bench, Circuits and Docs |
| Main new idea | A derivation strip: step through the experiment, watching state and light together |
| Look | Neutral lab surfaces; strong colour only for light and warnings; IBM Plex type |
| Technology | React 19, TypeScript, Vite, react-three-fiber; the Python backend stays; Tauri 2 for desktop |
| Documentation | About 100 pages, stored in the project, with live Wikipedia background and links |

Open decisions: (1) new framework or restyle; (2) derivation view or bench view first; (3) documentation written and tested locally, or taken live; (4) desktop app last, or browser only. The full plan is in appendix B.

**The anatomy skill** draws detailed isometric figures from one fixed viewpoint. Its use here: setting the drawing style, and making figures for documentation. It does not run inside the 3D view.

## 4. Using the program

Start it with `start.bat`; it opens http://127.0.0.1:8765. Optional tools:

```powershell
.venv\Scripts\python setup_extras.py julia finesse sequence
```

### 4.1 Optical bench: controls

| Control | What it does |
|---|---|
| Experiment | Opens a ready-made experiment |
| New, Open, Save | Empty table; read or write a JSON setup |
| Undo, Redo | Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z |
| Move (W), Rotate (E) | Which handles the selected part shows |
| Snap | 25, 12.5, 5, 1 mm or off |
| Fit view (F) | Frames everything |
| Room lights (L) | Bright view without glow |
| Animate | Draw-in on or off |
| Real, Ideal, Theory | How parts behave (section 4.3) |
| Equations | Shows the derivation or the engine's matrices |
| Bundle, ?, Verify | Which libraries compute; what each does; compute twice and compare |
| Parts list | Search box and parts by group; click one, then click the table |
| Properties | Name, real/ideal for this part, typical part, all settings, readings, formula |

Keys: **R** turn 45° (Shift+R back), **D** duplicate, **Del** delete, **arrows** nudge one grid step, **Esc** cancel or deselect. Drag empty space to look around, right-drag to pan, wheel to zoom. To connect a fibre, click a brass port, then another.

### 4.2 Instrument tabs

| Tab | Shows |
|---|---|
| Counts | Detector rates and coincidences, with counting time, window and optional counting noise |
| Timing | Start-stop histogram of two photon detectors |
| Sweep | One setting stepped and plotted; can compare real and ideal; saves CSV |
| Bell test | CHSH value from four polariser settings |
| State | State vector and density matrix: polarisation of 1 to 3 detectors by tomography, or a homodyne mode |
| Results | Joint spectrum, photon-number bars, beam modes, cavity modes, cluster nullifiers |
| Processing | A chain over click times (delay, gate, coincidence, herald, veto, histogram, count); analyses; network link |
| Lab clock | Drift and vibration over time, with an optional lock on one mirror |
| Checks | Second opinions from other libraries (Precision bundle) |

### 4.3 Real, Ideal and Theory

- **Real** uses your values, imperfections included.
- **Ideal** removes losses, leakage, linewidth, noise, jitter, dead time, fibre loss and dispersion, and clipping, and forgives misalignment up to 1 mm and 1 mrad. Your values are kept.
- **Theory** (bench only) uses the layout only for what connects to what, and writes the experiment as a textbook would.
- A single part can be set to stay real or stay ideal.
- On the circuit page, Real applies gate errors, T1, T2 and readout error; Ideal ignores noise.

### 4.4 Circuits page

Pick a gate, then click the wires: controls first, then targets. Click a gate to edit it. Keyboard: tab to the circuit, arrows move, Enter or Space places or selects, Del removes, Esc cancels.

| Control | What it does |
|---|---|
| Example, New, Open, Save | Built-in circuits; empty circuit; JSON or OpenQASM files |
| Bundle, ?, Verify | As on the bench |
| Real, Ideal, Equations | As above |
| Shots, Sample again | Number of samples; new random seed |
| Properties | Qubits (1 to 2000), named values, observables as Pauli letters, hardware errors |
| Tabs | Probabilities, State (amplitudes and Bloch vectors), Density matrix (up to 5 qubits), Code |

## 5. Architecture

```
browser page (plain JavaScript, Three.js, KaTeX; no build step)
        |  JSON over http://127.0.0.1:8765
server.py  (Python's own HTTP server; this computer's pages only)
        |-- engine/    optical bench: trace beams, solve the network, states, detectors, theory
        |     optics.py  parts and their physics        coatings.py  mirror coatings
        |-- circuits/  circuit format and runner
        |-- backends/  one module per library; bundles pick them
                        Julia, Finesse and SeQUeNCe run as separate processes
```

**How a bench is computed**

1. Every beam is traced in 3D as a Gaussian beam. Each segment is a node; each surface is a 2×2 polarisation matrix that depends on frequency.
2. The whole network is solved at each frequency, x = A x + sources, so loops and cavities are exact.
3. Down-conversion mixes a(ω) with a†(ω_p − ω). The result is a Gaussian state.
4. Pulsed light uses one clock period as a trial; click probabilities come from determinants, permanents and hafnians over photon-number and Gaussian states.
5. Detector imperfections are applied, and the instruments read the result.

**Conventions.** Files use mm and degrees; the physics uses SI. Fields go as exp(i(kz − ωt)). A part's local +x is the direction light travels through it: sources emit along +x, mirrors and detectors face −x. Polarisation is a Jones vector (H, V) of the ray. In circuits, qubit 0 is the leftmost bit and rotations are exp(−iθσ/2).

**State kept in the browser:** `quantumlab` (the bench), `quantumlab-prefs` (bundle, verify, equations, animate), `quantumlab-circuit`.

**Bench file format**

```json
{"scene": {"version": 2, "mode": "real",
           "components": [{"id": "laser1", "type": "laser", "name": null, "pos": [-350, 0, 100], "yaw": 0, "pitch": 0, "params": {}}],
           "fibers": [{"id": "f1", "a": ["col1", 0], "b": ["det1", 0], "params": {"length_m": 5}}]},
 "settings": {"coincidences": [["d1", "d2"]], "histogram": ["d1", "d2"], "window_ns": 2, "range_ns": 20}}
```


## 6. Components: every part, its physics and its settings

47 parts and the fibre cable. A value in **Ideal** is an imperfection: ideal mode uses that value instead of yours. A blank means the setting is a design choice and counts in both modes.

### Sources

#### Laser (`laser`)

Coherent source with a Gaussian beam of waist w₀, a linewidth and a linear polarisation (cos θ, sin θ). Continuous or pulsed, in TEM00 or a higher Hermite-Gauss or Laguerre-Gauss mode.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Wavelength | `wavelength_nm` | 810 | 250 to 2000 nm |  |
| Frequency detuning | `detuning_mhz` | 0 | -1e+06 to 1e+06 MHz |  |
| Power | `power_mw` | 1 | 0 to 10000 mW |  |
| Linewidth (FWHM) | `linewidth_mhz` | 1 | 0 to 1e+07 MHz | 0.0 |
| Polarisation angle | `pol_deg` | 0 | -180 to 180 ° |  |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |
| Beam mode | `tem` | TEM00 | TEM00, HG10, HG01, HG11, HG20, HG02, LG1, LG-1, LG2, LG-2 |  |
| Emission | `pulses` | continuous | continuous, pulsed |  |
| Pulse rate | `rep_mhz` | 80 | 0.001 to 10000 MHz |  |
| Pulse length (FWHM) | `pulse_ps` | 2 | 0.02 to 10000 ps |  |
| Pulse shape | `shape` | Gaussian | Gaussian, sech² |  |
| Chirp | `chirp` | 0 | -100 to 100 | 0.0 |
| Pulse timing jitter (FWHM) | `jitter_ps` | 0 | 0 to 10000 ps | 0.0 |
| Pulse picker: keep every | `pick` | 1 | 1 to 10000 |  |

Typical parts (not any maker's datasheet):

| Name | Values |
|---|---|
| HeNe | wavelength_nm=633, power_mw=2, linewidth_mhz=1400, waist_mm=0.4 |
| Diode laser | wavelength_nm=780, power_mw=50, linewidth_mhz=1, waist_mm=0.6 |
| Narrow fibre laser | wavelength_nm=1550, power_mw=10, linewidth_mhz=0.001, waist_mm=1.0 |
| Ti:sapphire, pulsed | wavelength_nm=800, power_mw=500, pulses=pulsed, rep_mhz=80, pulse_ps=0.12, waist_mm=1.0 |

#### Single-photon source (`emitter`)

Triggered single-photon source. Each photon has an exponential wavepacket set by the lifetime (decay rate 1/τ); "indistinguishability" sets how well two of them interfere.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Wavelength | `wavelength_nm` | 810 | 250 to 2000 nm |  |
| Emitter lifetime | `lifetime_ns` | 1 | 0.01 to 100 ns |  |
| Trigger rate | `rep_mhz` | 40 | 0.1 to 1000 MHz |  |
| Photons per trigger | `brightness` | 0.3 | 0 to 1 | 1.0 |
| Photon indistinguishability | `indist` | 0.95 | 0 to 1 | 1.0 |
| Polarisation angle | `pol_deg` | 0 | -180 to 180 ° |  |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |

#### Thermal light (SLD) (`sld`)

Broadband thermal light, unpolarised, one spatial mode. Its Gaussian bandwidth sets how long the two arms of an interferometer may differ.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Wavelength | `wavelength_nm` | 810 | 250 to 2000 nm |  |
| Bandwidth (FWHM) | `bandwidth_nm` | 20 | 0.001 to 100 nm |  |
| Power | `power_mw` | 1e-09 | 0 to 100 mW |  |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |

#### Photon-pair crystal (SPDC) (`spdc`)

A pump photon splits into a signal and an idler photon. Joint amplitude f(ωs, ωi) = pump(ωs+ωi) × sinc(Δk L/2). Phase matching can be assumed or computed from the crystal, brightness entered or computed from the nonlinear coefficient. Includes squeezing at high gain.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Crystal | `kind` | ppKTP type II, collinear | ppKTP type II, collinear, ppKTP type 0, collinear, BBO type II, non-collinear, BBO type I pair, non-collinear |  |
| Phase-matched pump wavelength | `pump_nm` | 405 | 200 to 1500 nm |  |
| Crystal length | `length_mm` | 10 | 0.1 to 50 mm |  |
| Pair rate per mW of pump | `brightness` | 200000.0 | 0 to 1e+13 /s |  |
| Signal wavelength (0 = degenerate) | `signal_nm` | 0 | 0 to 2000 nm |  |
| Emission half-angle (BBO) | `half_angle_deg` | 3 | 0.5 to 10 ° |  |
| Pair phase φ (BBO) | `phase_deg` | 0 | -360 to 360 ° |  |
| Walk-off compensated | `compensated` | no | no, yes | yes |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |
| Phase matching | `matching` | assumed | assumed, computed from crystal |  |
| Optic-axis cut angle (BBO, 0 = usual cut) | `cut_deg` | 0 | 0 to 80 ° |  |
| Poling period (0 = matched at 25 °C) | `poling_um` | 0 | 0 to 100 µm |  |
| Crystal temperature | `temp_c` | 25 | -50 to 200 °C |  |
| Brightness | `brightness_from` | as entered | as entered, from nonlinear coefficient |  |
| Effective nonlinearity (0 = material value) | `deff_pm` | 0 | 0 to 100 pm/V |  |
| Brightness calibration factor | `calibration` | 1 | 0 to 1000 |  |

#### Photon-number source (`fock`)

Exactly n photons per pulse (1 to 6) in one mode.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Wavelength | `wavelength_nm` | 810 | 250 to 2000 nm |  |
| Photons per pulse | `photons` | 1 | 1 to 6 |  |
| Pulse length (FWHM) | `pulse_ps` | 2 | 0.02 to 10000 ps |  |
| Pulse rate | `rep_mhz` | 80 | 0.001 to 10000 MHz |  |
| Chance per pulse | `brightness` | 1 | 0 to 1 | 1.0 |
| Polarisation angle | `pol_deg` | 0 | -180 to 180 ° |  |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |

#### Entangled-state source (`entangled`)

Ideal source of NOON (|N,0⟩ + e^{iφ}|0,N⟩)/√2, Bell (|HH⟩ + e^{iφ}|VV⟩)/√2, GHZ (|HHH⟩ + e^{iφ}|VVV⟩)/√2 or W (|HHV⟩ + e^{iφ}|HVH⟩ + e^{2iφ}|VHH⟩)/√3. NOON and Bell use two output beams, GHZ and W three.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| State | `state` | NOON | NOON, Bell, GHZ, W |  |
| Photons (NOON) | `photons` | 2 | 1 to 6 |  |
| State phase | `phase_deg` | 0 | -360 to 360 ° |  |
| Wavelength | `wavelength_nm` | 810 | 250 to 2000 nm |  |
| Pulse length (FWHM) | `pulse_ps` | 2 | 0.02 to 10000 ps |  |
| Pulse rate | `rep_mhz` | 80 | 0.001 to 10000 MHz |  |
| Chance per pulse | `brightness` | 1 | 0 to 1 | 1.0 |
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |

#### Frequency doubler (SHG) (`shg`)

Makes light at twice the frequency: P(2ω) = P tanh²(√(ηP)), η in 1/W. Assumes perfect phase matching.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Conversion efficiency | `eff` | 0.01 | 0 to 100 /W |  |

### Mirrors and splitters

#### Mirror (`mirror`)

Reflects with amplitude √R (s: −1, p: +1). A radius of curvature focuses (f = R_c/2); the piezo moves the face. A coating (dielectric stack, silver, gold, aluminium) is computed by the thin-film transfer-matrix method against wavelength and angle.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Reflectivity | `R` | 0.99 | 0 to 1 | 1.0 |
| Radius of curvature (0 = flat) | `roc_mm` | 0 | -100000 to 100000 mm |  |
| Piezo displacement | `piezo_nm` | 0 | -100000 to 100000 nm |  |
| Coating (replaces reflectivity) | `coating` | as set | as set, dielectric stack, silver, gold, aluminium | as set |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |
| Stack layer pairs | `pairs` | 10 | 1 to 30 |  |

Typical parts (not any maker's datasheet):

| Name | Values |
|---|---|
| Dielectric, 810 nm | coating=dielectric stack, design_nm=810, pairs=10 |
| Protected silver | coating=silver, design_nm=633 |
| Protected gold | coating=gold, design_nm=1550 |
| Protected aluminium | coating=aluminium, design_nm=500 |

#### Cavity mirror (`coupler`)

Partly transmitting mirror for cavities: reflection i√(R(1−loss)), transmission √((1−R)(1−loss)). Can be made transparent below a chosen wavelength.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Reflectivity | `R` | 0.9 | 0 to 1 |  |
| Loss | `loss` | 0.0005 | 0 to 0.5 | 0.0 |
| Radius of curvature (0 = flat) | `roc_mm` | 0 | -100000 to 100000 mm |  |
| Piezo displacement | `piezo_nm` | 0 | -100000 to 100000 nm |  |
| Transparent below (0 = never) | `clear_nm` | 0 | 0 to 2000 nm |  |

#### Delay stage (retroreflector) (`retro`)

Two 45° mirrors that send light back parallel. Moving the stage by x changes the path by 2x.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Reflectivity | `R` | 0.98 | 0 to 1 | 1.0 |
| Stage position | `shift_um` | 0 | -50000 to 50000 µm |  |

#### Beam splitter cube (`bs`)

Cube splitter: reflects i√R, transmits √(1−R), with 25.4 mm of BK7. The coating may depend on wavelength and on s or p polarisation.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Reflectivity | `R` | 0.5 | 0 to 1 |  |
| Loss | `loss` | 0 | 0 to 0.5 | 0.0 |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |
| Reflectivity change per 100 nm | `slope` | 0 | -0.2 to 0.2 | 0.0 |
| Reflectivity s minus p | `sp_split` | 0 | -0.2 to 0.2 | 0.0 |
| s−p phase on reflection | `sp_phase_deg` | 0 | -180 to 180 ° | 0.0 |

Typical parts (not any maker's datasheet):

| Name | Values |
|---|---|
| Cube, 700-900 nm | R=0.5, loss=0.02, design_nm=800, slope=0.03, sp_split=0.05, sp_phase_deg=10 |

#### Polarising beam splitter (`pbs`)

Transmits p (H) light and reflects s (V) light; the extinction ratio and reflected p light set the leakage.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Extinction Tp:Ts | `ext` | 1000 | 1 to 1e+07 :1 | inf |
| Reflected p light | `rp` | 0.005 | 0 to 0.5 | 0.0 |

#### Dichroic mirror (long-pass) (`dichroic`)

Long-pass mirror: T(λ) = leak + (1 − 2 leak)/(1 + e^{−(λ−λc)/3 nm}); the rest is reflected.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Cut-on wavelength | `cut_nm` | 600 | 250 to 2000 nm |  |
| Leakage | `leak` | 0.005 | 0 to 0.5 | 0.0 |

#### Diffraction grating (`grating`)

Sends light into order m: the wave vector along the surface gains m λ × (lines per length). The rest goes to order 0.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Groove density | `lines` | 1200 | 10 to 5000 /mm |  |
| Diffraction order | `order` | -1 | -3 to 3 |  |
| Efficiency into order | `eff` | 0.8 | 0 to 1 | 1.0 |

### Polarisation

#### Half-wave plate (`hwp`)

Retarder of π at the design wavelength, fast axis at the set angle. A zero-order plate scales with frequency; an achromatic one does not.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Axis angle | `angle_deg` | 0 | -180 to 180 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |
| Type | `kind` | Zero-order | Zero-order, Achromatic | Achromatic |

#### Quarter-wave plate (`qwp`)

Retarder of π/2, as above.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Axis angle | `angle_deg` | 0 | -180 to 180 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |
| Type | `kind` | Zero-order | Zero-order, Achromatic | Achromatic |

#### Polariser (`polarizer`)

Jones matrix √T u u† + √(T/extinction) v v†, u along the axis.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Axis angle | `angle_deg` | 0 | -180 to 180 ° |  |
| Transmission | `T` | 0.95 | 0 to 1 | 1.0 |
| Extinction | `ext` | 100000.0 | 1 to 1e+08 :1 | inf |

#### Pockels cell (EOM) (`pockels`)

Electrically driven retarder of π V/Vπ. Can switch on when chosen detectors click (feed-forward).

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Voltage | `voltage_v` | 0 | -10000 to 10000 V |  |
| Half-wave voltage | `vpi_v` | 3000 | 1 to 10000 V |  |
| Axis angle | `angle_deg` | 45 | -180 to 180 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |
| Switched on by detectors (d1+d2, d3) | `trigger` |  | text |  |
| Electronics delay when switched | `response_ns` | 10 | 0 to 10000 ns | 0.0 |

#### Faraday rotator (`faraday`)

Rotates polarisation the same way for both directions (non-reciprocal); the angle scales as (design λ / λ)².

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Rotation | `rot_deg` | 45 | -180 to 180 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |

#### Optical isolator (`isolator`)

Polariser at 0°, Faraday rotator of 45°, polariser at 45°: passes forwards, blocks backwards.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Transmission | `T` | 0.92 | 0 to 1 | 1.0 |
| Isolation | `iso_db` | 35 | 0 to 80 dB | inf |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |

#### Birefringent crystal (`birefringent`)

Two indices: phase difference ω d (n₂ − n₁)/c, from published Sellmeier equations.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Material | `material` | KTP | Quartz, Calcite, KTP, BBO |  |
| Thickness | `thickness_mm` | 5 | 0.001 to 100 mm |  |
| Axis angle | `angle_deg` | 0 | -180 to 180 ° |  |

#### Beam displacer (`displacer`)

Shifts vertically polarised light sideways, leaving horizontal light on its path.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Displacement of V light | `shift_mm` | 4 | 0 to 10 mm |  |

### Lenses and filters

#### Lens (`lens`)

Thin lens: bends each ray by −r/f and transforms the beam as 1/q′ = 1/q − 1/f. An uncoated lens reflects about 4 % per face.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Focal length | `f_mm` | 200 | -5000 to 5000 mm |  |
| Transmission | `T` | 0.99 | 0 to 1 | 1.0 |
| Faces | `faces` | coated | coated, uncoated | coated |

#### Iris (`iris`)

Round opening; passes the fraction of the Gaussian beam inside it.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Opening | `diameter_mm` | 5 | 0.01 to 25 mm |  |

#### Double slit (`slit`)

Two slits of given width and separation, propagated by the paraxial diffraction integral. Which-path marking puts H on one and V on the other.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Slit width | `width_um` | 100 | 5 to 2000 µm |  |
| Slit separation | `sep_um` | 400 | 5 to 5000 µm |  |
| Which-path marking | `marker` | none | none, H and V polarisers |  |

#### Neutral-density filter (`nd`)

Attenuator: amplitude × 10^(−OD/2).

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Optical density | `od` | 1 | 0 to 14 |  |

#### Band-pass filter (`bandpass`)

Flat-topped filter T exp(−ln2 x⁶) with x = 2(λ − centre)/FWHM, never below T × 10^(−OD).

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Centre | `center_nm` | 810 | 250 to 2000 nm |  |
| Bandwidth (FWHM) | `fwhm_nm` | 3 | 0.001 to 200 nm |  |
| Transmission | `T` | 0.95 | 0 to 1 | 1.0 |
| Blocking | `od` | 7 | 0 to 12 OD | inf |

#### Phase shifter (`phase`)

Adds optical path φ/360 × design wavelength.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Phase | `phase_deg` | 0 | -100000 to 100000 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |

#### Glass plate (`plate`)

Glass plate: sideways shift from Snell's law and extra delay. Uncoated faces make a weak cavity, solved exactly.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Material | `material` | BK7 | BK7, Fused silica, CaF2 |  |
| Thickness | `thickness_mm` | 5 | 0.01 to 100 mm |  |
| Faces | `faces` | coated | coated, uncoated | coated |

#### Beam block (`block`)

Absorbs the beam.

No settings.

### Beam modes

#### Spiral phase plate (`spiral`)

Multiplies the beam by e^{iℓφ}, adding orbital angular momentum ℓ.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Topological charge ℓ | `charge` | 1 | -6 to 6 |  |

#### Spatial light modulator (`slm`)

Programmable phase pattern: vortex, grating or lens.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Pattern | `pattern` | vortex | off, vortex, grating, lens |  |
| Vortex charge | `charge` | 1 | -6 to 6 |  |
| Grating period | `period_um` | 2000 | 20 to 1e+06 µm |  |
| Lens focal length | `focal_mm` | 1000 | -1e+06 to 1e+06 mm |  |

#### Q-plate (`qplate`)

Swaps circular polarisation and adds ±2q orbital angular momentum.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Topological charge q | `q` | 0.5 | -3 to 3 |  |
| Retardance | `retardance_deg` | 180 | 0 to 360 ° |  |

#### Cylindrical lens (`cylens`)

Lens that focuses in one transverse direction only.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Focal length | `focal_mm` | 1000 | -1e+06 to 1e+06 mm |  |
| Focusing direction | `axis_deg` | 0 | -180 to 180 ° |  |

#### π/2 mode converter (`modeconv`)

Turns Hermite-Gauss modes into Laguerre-Gauss modes: a phase i^m by the mode index across its axis.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Angle | `angle_deg` | 45 | -180 to 180 ° |  |

#### Mode sorter output (`modefilter`)

Passes only the chosen orbital angular momentum.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Passes orbital angular momentum | `charge` | 1 | -6 to 6 |  |

### Fibre optics

#### Fibre collimator (`collimator`)

Couples a free beam into fibre and back. Coupling is the overlap of the beam with the fibre mode.

Fibre ports: 1.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Beam waist radius | `waist_mm` | 1.0 | 0.02 to 10 mm |  |
| Transmission | `T` | 0.95 | 0 to 1 | 1.0 |

#### Fibre beam splitter (`fbs`)

Fibre splitter: through √(1−R), cross i√R, with loss.

Fibre ports: 4.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Cross-coupling ratio | `R` | 0.5 | 0 to 1 |  |
| Loss | `loss` | 0.02 | 0 to 0.9 | 0.0 |

#### Fibre polarisation controller (`fpc`)

Three paddles acting as λ/4, λ/2, λ/4 plates.

Fibre ports: 2.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| λ/4 paddle | `a1` | 0 | -180 to 180 ° |  |
| λ/2 paddle | `a2` | 0 | -180 to 180 ° |  |
| λ/4 paddle (2) | `a3` | 0 | -180 to 180 ° |  |
| Design wavelength | `design_nm` | 810 | 250 to 2000 nm |  |

#### Fibre attenuator (`fatt`)

Attenuator of 10^(−dB/20) in amplitude.

Fibre ports: 2.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Attenuation | `att_db` | 3 | 0 to 100 dB |  |

#### Fibre circulator (1→2→3) (`fcirc`)

Sends port 1 to 2 and port 2 to 3, with insertion loss and finite isolation.

Fibre ports: 3.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Insertion loss | `loss_db` | 0.8 | 0 to 20 dB | 0.0 |
| Isolation | `iso_db` | 45 | 0 to 80 dB | inf |

### Detectors

#### Single-photon detector (`spad`)

Clicks on single photons: efficiency, dark counts, timing jitter and tail, dead time, afterpulses, gating. Has a fibre port.

Fibre ports: 1.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Quantum efficiency | `eff` | 0.65 | 0 to 1 | 1.0 |
| Dark counts | `dark` | 100 | 0 to 1e+06 /s | 0.0 |
| Timing jitter (FWHM) | `jitter_ps` | 350 | 0 to 10000 ps | 0.0 |
| Dead time | `dead_ns` | 45 | 0 to 10000 ns | 0.0 |
| Electronic delay | `delay_ns` | 0 | -100000 to 100000 ns |  |
| Collection aperture | `diameter_mm` | 10 | 0.01 to 25 mm |  |
| Afterpulse probability | `afterpulse` | 0 | 0 to 0.5 | 0.0 |
| Jitter tail (exponential) | `jitter_tail_ps` | 0 | 0 to 10000 ps | 0.0 |
| Gate width (0 = free running) | `gate_ns` | 0 | 0 to 1e+06 ns | 0.0 |
| Gate rate | `gate_mhz` | 1 | 0.001 to 10000 MHz |  |

Typical parts (not any maker's datasheet):

| Name | Values |
|---|---|
| Silicon photon counter | eff=0.65, dark=100, jitter_ps=350, dead_ns=35, afterpulse=0.005, jitter_tail_ps=200 |
| Superconducting nanowire | eff=0.9, dark=10, jitter_ps=30, dead_ns=20, afterpulse=0, jitter_tail_ps=0 |
| InGaAs, gated | eff=0.2, dark=2000, jitter_ps=200, dead_ns=1000, afterpulse=0.03, gate_ns=5, gate_mhz=10 |

#### Power meter (`powermeter`)

Reads the optical power on its aperture.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Aperture | `diameter_mm` | 10 | 0.1 to 25 mm |  |

#### Camera (`camera`)

Image across the sensor, with exposure, quantum efficiency, shot noise, dark current and read noise.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Sensor width | `sensor_mm` | 8 | 0.1 to 25 mm |  |
| Exposure (0 = noiseless) | `exposure_ms` | 0 | 0 to 1e+06 ms | 0.0 |
| Quantum efficiency | `qe` | 0.9 | 0 to 1 | 1.0 |
| Dark current per pixel | `dark_e` | 1 | 0 to 1e+06 e⁻/s | 0.0 |
| Read noise | `read_e` | 2 | 0 to 10000 e⁻ | 0.0 |

#### Spectrometer (`spectrometer`)

Spectrum at a chosen resolution.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Resolution (0 = perfect) | `resolution_nm` | 0 | 0 to 100 nm | 0.0 |

#### Polarimeter (`polarimeter`)

Stokes parameters of the light.

No settings.

#### Balanced homodyne detector (`bhd`)

Balanced homodyne detector: mixes with a local oscillator on two diodes and reports noise against the shot-noise level.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Quantum efficiency | `eff` | 0.98 | 0 to 1 | 1.0 |
| Analysis frequency | `freq_mhz` | 5 | 0.001 to 10000 MHz |  |
| Shot noise above electronics (0 = no noise) | `clearance_db` | 0 | 0 to 100 dB | 0.0 |

### Fibre cable

Delay from fused-silica dispersion over the length, with loss. Polarisation-maintaining fibre has birefringence 4×10⁻⁴; single-mode and multimode fibre apply a bend matrix (rotation θ₁, retardance δ, rotation θ₂). A multimode fibre mixes modes at random.

| Setting | Key | Default | Allowed | Ideal |
|---|---|---|---|---|
| Fibre | `kind` | Polarisation-maintaining | Polarisation-maintaining, Single-mode, Multimode |  |
| Length | `length_m` | 1 | 0.01 to 100000 m |  |
| Stretcher | `stretch_um` | 0 | -100000 to 100000 µm |  |
| Attenuation | `loss_db_km` | 3 | 0 to 100 dB/km | 0.0 |
| Dispersion | `dispersion` | silica | silica, none | none |
| Bend rotation θ₁ (single-mode) | `bend1` | 20 | -180 to 180 ° | 0.0 |
| Bend retardance δ (single-mode) | `bend2` | 40 | -360 to 360 ° | 0.0 |
| Bend rotation θ₂ (single-mode) | `bend3` | 10 | -180 to 180 ° | 0.0 |

## 7. Experiments

14 ready-made benches (`presets.py`).

| Experiment | id | What it shows | Parts | Fibres |
|---|---|---|---|---|
| Mach–Zehnder with very dim light | mz | A laser dimmed to about four million photons per second. Sweep the phase to move the counts between the two detectors. A dimmed laser is not a single-photon source: for that, see the antibunching and heralded experiments. | 8 | 0 |
| Quantum eraser | eraser | A half-wave plate marks one arm with vertical polarisation, so the fringes vanish. Turn the eraser polariser to 45° and they come back. | 10 | 0 |
| Double slit with very dim light | slit | A very dim laser lights two slits, and the camera registers one click at a time. Set the slit's which-path marking to see the fringes disappear. The source is a dimmed laser, not single photons. | 3 | 0 |
| White-light Michelson | whitelight | Thermal light with 20 nm bandwidth is coherent over only about 15 µm. Fringes appear only while both arms have the same length. | 5 | 0 |
| Fabry–Pérot cavity | cavity | Two 95 % mirrors 100 mm apart. Light passes only at the cavity's resonances, spaced by the free spectral range of 1.5 GHz. | 4 | 0 |
| Time of flight in a fibre | fibre | Both photons of a pair are born together. One goes through 5 m of fibre and clicks about 24 ns later, which the start-stop histogram shows directly. | 7 | 1 |
| Antibunching of a single-photon source | antibunching | A triggered emitter sends one photon at a time into a splitter. Both detectors never click in the same trigger period, so the centre peak is missing. | 4 | 0 |
| Heralded single photon | heralded | One photon of each pair announces the other. Splitter outputs A and B then almost never click together, with a heralded g² far below 1. | 8 | 0 |
| Single-photon interference | heralded_mz | Down-conversion as a single-photon source: each herald click announces one photon in the interferometer. Sweep the phase and the heralded counts move between the detectors, while A and B almost never click together. | 12 | 0 |
| Hong–Ou–Mandel dip | hom | Two identical photons meet on a splitter and always leave together. Sweep the delay stage: coincidences vanish when both arrive at the same time. | 12 | 0 |
| Bell test with a BBO pair | bell | Two crossed crystals emit polarisation-entangled pairs at ±3°. Run the Bell test on both polarisers: S above 2 rules out local hidden variables. | 9 | 0 |
| Sagnac entangled-photon source | sagnac | The pump circles the loop both ways and drives one crystal from both sides. The two pair amplitudes overlap at the splitter and leave it entangled. | 14 | 0 |
| Franson interferometer in fibre | franson | Each photon enters its own unbalanced fibre interferometer, too long for it to interfere with itself. Only the pair interferes: stretch one fibre and watch the centre peak. | 12 | 8 |
| Squeezed light and homodyne detection | squeezing | A doubled laser pumps a crystal inside a cavity. Sweep the local oscillator's phase: the noise drops below the shot-noise level of ordinary light. | 14 | 0 |

## 8. Circuits: gates, noise, formats

### 8.1 Gates (35)

Matrices are defined once in `circuits/spec.py` and used by every backend.

| Gate | Controls | Targets | Parameters | Action |
|---|---|---|---|---|
| id | 0 | 1 | 0 | identity |
| x | 0 | 1 | 0 | bit flip |
| y | 0 | 1 | 0 | Pauli Y |
| z | 0 | 1 | 0 | sign flip of \|1⟩ |
| h | 0 | 1 | 0 | (1/√2)[[1,1],[1,−1]] |
| s | 0 | 1 | 0 | phase i |
| sdg | 0 | 1 | 0 | phase −i |
| t | 0 | 1 | 0 | phase e^{iπ/4} |
| tdg | 0 | 1 | 0 | phase e^{−iπ/4} |
| sx | 0 | 1 | 0 | square root of X |
| sxdg | 0 | 1 | 0 | its inverse |
| rx | 0 | 1 | 1 | exp(−iθX/2) |
| ry | 0 | 1 | 1 | exp(−iθY/2) |
| rz | 0 | 1 | 1 | exp(−iθZ/2) |
| p | 0 | 1 | 1 | phase e^{iλ} |
| u1 | 0 | 1 | 1 | same as p |
| u2 | 0 | 1 | 2 | U(π/2, φ, λ) |
| u3 | 0 | 1 | 3 | general one-qubit U(θ, φ, λ) |
| u | 0 | 1 | 3 | same as u3 |
| swap | 0 | 2 | 0 | exchanges two qubits |
| iswap | 0 | 2 | 0 | exchange with phase i |
| rzz | 0 | 2 | 1 | exp(−iθZZ/2) |
| cx | 1 | 1 | 0 | controlled X |
| cy | 1 | 1 | 0 | controlled Y |
| cz | 1 | 1 | 0 | controlled Z |
| ch | 1 | 1 | 0 | controlled H |
| cp | 1 | 1 | 1 | controlled phase |
| cu1 | 1 | 1 | 1 | same as cp |
| crx | 1 | 1 | 1 | controlled Rx |
| cry | 1 | 1 | 1 | controlled Ry |
| crz | 1 | 1 | 1 | controlled Rz |
| cu3 | 1 | 1 | 3 | controlled U |
| ccx | 2 | 1 | 0 | Toffoli |
| ccz | 2 | 1 | 0 | doubly controlled Z |
| cswap | 1 | 2 | 0 | Fredkin |

Also: **measure** (into a classical bit), **reset**, **barrier** (ignored), gates conditioned on measured bits, and **custom unitaries**, checked to be unitary.

### 8.2 Noise channels

| Channel | Kraus operators, strength p |
|---|---|
| bit_flip | √(1−p) I, √p X |
| phase_flip | √(1−p) I, √p Z |
| depolarize | √(1−p) I, √(p/3) X, √(p/3) Y, √(p/3) Z |
| amplitude_damp | [[1,0],[0,√(1−p)]], [[0,√p],[0,0]] |
| phase_damp | [[1,0],[0,√(1−p)]], [[0,0],[0,√p]] |

Real mode also takes: one- and two-qubit gate error, readout error, T1, T2 and gate times (35 ns and 300 ns unless given). Only the qubits a gate touches decay.

### 8.3 Circuit format

```json
{"qubits": 2, "values": {"theta": "pi/3"},
 "ops": [{"gate": "ry", "qubits": [0], "params": ["theta"]},
         {"gate": "cx", "qubits": [0, 1]},
         {"gate": "measure", "qubits": [0], "bit": 0},
         {"gate": "x", "qubits": [1], "if": {"bit": 0, "value": 1}}]}
```

Parameters are numbers or short expressions using `pi`, `i`, `+ - * /`, small powers, `sqrt`, `sin`, `cos`, `exp` and names. They are parsed, never run as code. Limits: 2000 qubits, 50 000 operations, 2000 classical bits. OpenQASM 2 is read and written (without custom gate definitions).

From Python: `from circuits import run; run.simulate({"circuit": {...}, "settings": {...}})`.

### 8.4 Built-in examples

- Bell pair
- GHZ state
- Teleportation
- Grover search for 111
- Formulas with named angles
- Bell pair on noisy hardware
- GHZ on 100 qubits

## 9. Backends and bundles

### 9.1 Providers

| Provider | Package | Used for |
|---|---|---|
| numpy | numpy | Standard arrays; dense circuits and network solves |
| numba | numba | Compiled, multi-core version of the same |
| sympy | sympy | Exact values and symbols; small systems |
| qutip | qutip | Second opinion for circuits |
| deepquantum | deepquantum | Circuits on PyTorch; available from Python |
| stim | stim | Clifford circuits with Pauli noise, thousands of qubits, by sampling |
| quimb | quimb | Matrix product states: large circuits with little entanglement |
| julia | juliacall | Yao.jl circuits, Julia linear algebra, QuantumToolbox.jl state checks |

Dense providers share one interface: math, matrix, initial, apply, copy, scale, add, array. Stim and quimb run a whole circuit themselves.

### 9.2 Bundles

| Bundle | About | Solve the optical network | Formulas | Circuits | Optics second opinions | States from the bench | Verify |
|---|---|---|---|---|---|---|---|
| Standard | NumPy. Everyday work. | NumPy | SymPy | NumPy | none | NumPy | Numba for the bench, QuTiP for circuits |
| Fast | Numba, with Stim and quimb for large circuits. | Numba | SymPy | Numba, then Stim or quimb when large | none | NumPy | NumPy, or Stim against quimb |
| Precision | NumPy, with other optics libraries checking the bench. | NumPy | SymPy | NumPy | diffractio (slits), POPPY (irises), pyMMF (fibres), SPDCalc and NeedALight (pair crystals), Finesse (cavities) | NumPy | Numba for the bench, QuTiP for circuits |
| Exact | SymPy: formulas and exact values for small systems. | NumPy | SymPy | SymPy | none | NumPy | Numba for the bench, NumPy for circuits |
| Julia | Julia does the linear algebra and, with Yao.jl, the circuits. Slow to start. | Julia LinearAlgebra | SymPy | Yao.jl | none | NumPy, checked by QuantumToolbox.jl | NumPy |

**Verify** computes the same thing with a second library and shows the difference. It checks; it does not add precision.

### 9.3 Precision checks

| Part | Library | Shows |
|---|---|---|
| Slits | diffractio (GPL-3) | Diffraction pattern |
| Irises | POPPY | Light on the detector with diffraction |
| Fibres | pyMMF | Guided modes, effective index, mode field diameter |
| Pair crystals | SPDCalc, NeedALight | Poling period or cut angle, bandwidth, heralded-photon purity |
| Two-mirror cavities | Finesse 3 (GPL-3) | Free spectral range, linewidth, peak transmission, waist |

The GPL-3 licences matter if you ever distribute the program. NeedALight's routines are copied into `third_party/` under Apache-2.0.

## 10. Frontend reference

Plain JavaScript modules in `static/`, with no build step. Names listed without notes have no comment in the code.

### 10.1 Pages

| File | What it is |
|---|---|
| `index.html` | The optical bench: top bar, parts list, 3D view, properties, equations, instrument panel |
| `circuit.html` | The circuit editor |
| `prototype.html` | Stand-alone demonstration of "drawn, then built"; not linked from the app |
| `style.css` | The look of both pages; a narrow layout below 1000 px |

### 10.2 Scripts

#### `static/app.js`

The bench page: scene, settings, undo, placing, fibres, properties, readings, instrument tabs, keys, autosave. Sends one simulation request at a time; the newest state wins.

| Name | Notes |
|---|---|
| `comp(id)` | The component with this id. |
| `fiber(id)` | The fibre with this id. |
| `spec(t)` | The catalogue entry for a component type. |
| `nameOf(id)` | Display name of a component or fibre: its own name, else the type name (fibres are numbered). |
| `param(o, k)` | A setting's value, or the catalogue default. |
| `spads()` | All single-photon detectors on the table. |
| `isDetector(c)` | Whether the component is in the Detectors group. |
| `clone(o)` | Deep copy through JSON. |
| `copyId(base)` | First free id of the form base1, base2, ... |
| `simulate(sc, st, signal)` | Sends a setup to /api/simulate and returns the result; throws the server's error message. |
| `refresh()` | one request at a time; the newest state always wins |
| `poisson(m)` | Random photon count with the given mean (normal approximation above 200). |
| `edit(key, fn)` | key groups quick repeated edits, such as a slider drag, into one undo step |
| `changed()` | Runs after every edit: drops references to removed parts, updates the 3D view and buttons, autosaves and asks for a new simulation. |
| `step(from, to)` | Undo or redo: keeps the current setup on one stack and restores the latest from the other. |
| `load(d, keepHistory)` | Opens a setup after checking that the file is a bench, its parts are known and its version is not newer. |
| `start(type)` | Begins placing a new part, which then follows the pointer (20 mm high for fibre parts, else 100 mm). |
| `place(x, y, done)` | Moves the part being placed; on the click that ends it, adds it and selects it. |
| `cancel(sync = true)` | Stops placing a part or connecting a fibre. |
| `port(id, i)` | A click on a fibre port: selects the fibre already there, or connects two ports in turn. |
| `remove()` | Deletes the selected fibre, or the selected part with its fibres. |
| `duplicate()` | Copies the selected part 50 mm to one side. |
| `wrap(a)` | Keeps an angle within -180 to 180 degrees. |
| `turn(d)` | Rotates the part being placed, or the selected one, by some degrees. |
| `hint(t)` | Shows or hides the instruction line over the 3D view. |
| `parts()` | Draws the parts list, grouped and filtered by the search box. |
| `select(id)` | Selects a part in the view and shows its properties and equations. |
| `showEqs()` | theory mode is about the equations |
| `equations()` | Shows or hides the Equations panel and refreshes it. |
| `modeOf(o)` | The mode that applies to a part: Theory, its own choice, or the bench's. |
| `fields(o, specs)` | Builds the inputs for a part's settings (list, text, or number with slider); settings that Ideal mode overrides are disabled. |
| `modeChoice(o)` | The list that keeps one part real or ideal. |
| `formulaBlock(c)` | the light path to this detector, solved with SymPy |
| `side()` | Fills the right panel: the selected part or fibre, or the description of the experiment. |
| `count()` | draw one set of detector counts for the chosen counting time |
| `reading(c, d)` | The one-line reading of a detector, by type. |
| `readings()` | the selected detector's own display, in the side panel |
| `camera(d, id)` | Draws the camera image, either averaged or building up photon by photon. |
| `extras()` | What the Results, Processing and Lab clock tabs need from this page. |
| `drawChecks()` | Draws the Checks tab. |
| `panel()` | Redraws the tab bar and the open instrument tab. |
| `pairName(g)` | Names of a coincidence group, joined with +. |
| `numIn(label, value, set, extra = {})` | A number input that reports valid values. |
| `sel(label, options, value, set)` | A drop-down list. |
| `line(label, ...kids)` | A labelled row. |
| `setting(k, v)` | Changes one measurement setting, with undo. |
| `counts()` | The Counts tab: counting time, window, noise switch and new coincidence counters. |
| `fillCounts()` | Fills the detector and coincidence tables of the Counts tab. |
| `timing()` | The Timing tab: start and stop detectors and the time range. |
| `drawHist()` | Plots the start-stop histogram, with counting noise if it is on. |
| `outputs()` | Every quantity a sweep can record. |
| `sweep()` | The Sweep tab: what to step, over what range and what to record. |
| `put(sc, id, key, v)` | Sets one swept value (a setting, the turn or a position) in a copy of the scene. |
| `runSweep()` | Simulates point by point, in one mode or in both real and ideal; can be stopped. |
| `drawSweep()` | Plots the sweep, one chart per kind of quantity. |
| `download(name, text, type)` | Saves text as a file. |
| `saveCsv()` | Saves the sweep as CSV; text that a spreadsheet would read as a formula is disarmed. |
| `bellTest()` | The Bell test tab: analysers, counter, counting time and results. |
| `runBell()` | Measures the four correlations at four angles each, for both angle signs, and reports S with its error. |
| `hover(u, e)` | The tooltip over a beam, fibre port or part. |
| `gizmo(m)` | Switches the drag handles between move and rotate. |
| `lights()` | Turns room lights on or off. |
| `animated()` | drawn, then built; unless switched off, or the system asks for less motion |
| `bar()` | Makes the top bar match the current mode, bundle and switches. |
| `prefer(change)` | Saves a preference and simulates again. |
| `main()` | Starts the page: loads the catalogue and models, builds the view, wires controls and keys, restores the autosave. |

#### `static/view3d.js`

The 3D table: camera, lights, part shapes, modelled parts, draw-in animation, beams, fibres, selection, drag handles, labels. Redraws only on change.

| Name | Notes |
|---|---|
| `beamColor(nm)` | Visible wavelengths get their real colour. UV and infrared get a stand-in, since the eye sees neither. |
| `mat(key, make)` | Returns a material from the cache, making it once. |
| `black()` | Black anodised material. |
| `steel()` | Steel material. |
| `brass()` | Brass material. |
| `mirror()` | Mirror material. |
| `paint(color)` | Painted material of one colour. |
| `glass(color = '#bfe3ee', opacity = 0.38)` | Transparent glass material. |
| `mesh(geo, m, x = 0, y = 0, z = 0)` | A mesh at a position, casting and receiving shadows. |
| `box(a, b, c, m, x, y, z)` | A box mesh. |
| `tube(r, len, m, x, y, z, r2 = r)` | axis along x |
| `ring(ro, ri, len, m, x = 0)` | A flat ring with thickness, facing along the beam. |
| `disc(m, len = 3, x = 0, r = 12.7)` | A thin round optic. |
| `mount(m)` | The ring mount around an optic. |
| `dial(angle)` | rotation mount: a graduated ring whose handle shows the set angle |
| `housing(len, w, h, color, x)` | A painted box with a steel strip, used for sources. |
| `plain()` | a part without a model of its own yet |
| `plate(color)` | Makes the shape of a tinted round plate in a mount. |
| `cube(color)` | The shape of a beam-splitter cube with its diagonal coating and base. |
| `arrow(z = 19.5)` | A flat arrow on top of one-way parts. |
| `readModels()` | Loads the part models; if that fails, parts keep their simple shapes. |
| `model(name)` | Builds one modelled part from the loaded meshes. |
| `head(type, p)` | The model for a part; the laser also gets a label with its real wavelength and power. |
| `leg(x, turn, modelled)` | A rod down to the table, and what holds it there. |
| `clamp(v)` | Keeps a value between 0 and 1. |
| `ease(v)` | Smooth start and stop. |
| `edges(group)` | The edges of everything inside `group`, in the group's own coordinates. |
| `class View` | The 3D view of the bench. |
| `View.constructor(el, on)` | on: {select(id), move(id, pose, done), port(id, index), place(x, y), hover(info, event)} |
| `View._table()` | Adds the table top and slab. |
| `View.lights(on)` | Switches between the dark view with glow and the lit room view. |
| `View.home()` | frame everything on the table |
| `View._size()` | Fits the canvas and camera to the panel. |
| `View.draw()` | Asks for one frame, and keeps drawing while something is being built. |
| `View._render()` | Draws the scene, with glow in the dark view; drag handles are drawn crisp on top. |
| `View._draft(it, ghost, delay = 0)` | Starts a part as a line drawing with its solid hidden; a part still being placed stays a drawing. |
| `View._finish(it)` | Ends the draw-in: removes the lines and restores the real materials. |
| `View._step(now)` | Advances each draw-in: lines grow, the solid rises, screws seat, lines fade. |
| `View.clear()` | a different setup: every part is new |
| `View._remove(it)` | Takes a part off the table and frees it. |
| `View.sync(scene, catalog, ghost = null)` | Makes the 3D parts match the scene: adds, rebuilds, moves and removes them, then redraws fibres. |
| `View._fibers(scene, catalog)` | Draws each fibre as a smooth cable between its ports, coiling spare length on the table. |
| `View.setBeams(beams)` | Draws the beams: colour from wavelength, brightness on a log scale of flux, width from the beam radius. |
| `View.select(id)` | Highlights the selected part or fibre and attaches the drag handles. |
| `View.mode(m)` | Sets the drag handles to move or rotate. |
| `View.setSnap(s)` | Sets the grid step. |
| `View._report(done)` | Tells the page the selected part's new position and turn after a drag. |
| `View._cast(e, groups)` | Casts a ray from the pointer and returns what it hits. |
| `View._plane(e, z)` | The point under the pointer at a given height. |
| `View._pick(e, groups = [this.parts, this.cables])` | a port wins over the body of its own component, which can hide it from this viewpoint |
| `View._grid(v)` | Rounds a coordinate to the grid step. |
| `View._pointer()` | Mouse and touch handling: dragging parts, placing, clicking ports and hovering. |
| `View.setLabels(list)` | Puts reading labels above parts. |
| `View.setModes(list)` | Puts name tags at points in space (used by the equations). |
| `View._labels()` | Keeps the labels over their 3D points as the camera moves. |
| `hash(t)` | A small number from a string, so a fibre coil looks the same each time. |
| `portDir(q)` | The direction a cable leaves a port. |
| `dispose(o)` | Frees the graphics memory of a removed object, keeping shared model geometry. |

#### `static/models.js`

Loads the Blender models; materials; table texture; the line-drawing shader.

| Name | Notes |
|---|---|
| `std(color, metalness, roughness, more)` | Shorthand for a standard material. |
| `loadModels(url)` | Reads a model file into meshes and drawing lines per part; geometry is shared between copies. |
| `texture(w, h, paint, color = true)` | A texture painted on a canvas. |
| `tableTop(w, d)` | The table surface: brushed black anodising with a countersunk hole every 25 mm. |
| `lineMat(bright)` | The shader that makes lines grow, with a bright tip. |
| `drawing(segments, lo, hi, bright = false)` | Turns line segments into an animated drawing that starts low and finishes high. |

#### `static/glow.js`

The glow effect: a high-range render target, five blur levels, tone mapping at the end.

| Name | Notes |
|---|---|
| `class Glow` | The glow effect. |
| `Glow.constructor(renderer)` | Makes the high-range target, five blur levels and the two shaders. |
| `Glow.setSize()` | call after renderer.setSize |
| `Glow._pass(target, material)` | Draws one full-screen step. |
| `Glow.render(scene, camera)` | Renders the scene, keeps what is brighter than white, blurs it at five sizes and adds it back with a slight vignette. |

#### `static/circuit.js`

The circuit page.

| Name | Notes |
|---|---|
| `clone(o)` | Deep copy through JSON. |
| `gate(name, ...qubits)` | Short way to write an operation in the examples. |
| `turn(name, angle, q)` | A rotation operation with its angle. |
| `meter(q, bit = q)` | A measurement into a classical bit. |
| `when(op, bit)` | Makes an operation depend on a measured bit. |
| `shape(op)` | [control qubits, target qubits, parameters] |
| `roles(op)` | Splits an operation's qubits into controls and targets. |
| `span(op)` | The top and bottom wire an operation covers. |
| `overlaps(op, lo, hi)` | Whether an operation uses any wire in a range. |
| `bitsOf(c)` | The classical bits in a condition. |
| `layout()` | the column of each operation: as early as its wires and classical bits allow |
| `change(fn)` | Edits the circuit with undo, then redraws and runs it. |
| `step(from, to)` | Undo or redo. |
| `save()` | Autosaves the circuit and settings. |
| `show()` | Saves, redraws everything and runs the circuit. |
| `load(next, more)` | Replaces the circuit and settings with those given. |
| `insert(op, col)` | Puts an operation at a column, before the first later one that shares its wires. |
| `press()` | click or Enter on the cell under the cursor |
| `remove()` | Deletes the selected gate. |
| `s(tag, attrs = {}, ...kids)` | Makes an SVG element. |
| `X(col)` | Horizontal pixel of a column. |
| `mark(op)` | The drawing of one gate: link line, control dots, target symbol and labels. |
| `draw()` | Draws wires, gates, pending clicks and the keyboard cursor. |
| `line(label, control)` | A labelled control. |
| `sel(options, value, set)` | A drop-down list. |
| `text(value, set, extra = {})` | A text input. |
| `side()` | The right panel: the selected gate's wires, angles, bit and condition, or the circuit settings. |
| `resize(n)` | Changes the number of qubits, dropping gates that no longer fit. |
| `circuitSettings()` | Qubit count, named values, observables and hardware errors. |
| `post(url, body)` | Sends JSON and returns the reply; throws the server's error message. |
| `run()` | one request at a time; the newest circuit always wins |
| `equations()` | each gate's matrix and the state after it |
| `fmt(v)` | Formats a number to six decimals. |
| `complex(re, im)` | Writes a complex number. |
| `table(head, rows)` | An HTML table. |
| `td(t, cls = '')` | A table cell. |
| `note(t)` | A line of secondary text. |
| `checked(v)` | The result of Verify: the largest difference from the second library. |
| `asJson()` | The circuit as JSON text, one operation per line. |
| `codeView()` | The Code tab: edit as JSON or OpenQASM 2. |
| `read(source)` | the server checks every circuit that comes from text |
| `panel()` | Redraws the result tabs. |
| `bar()` | Makes the top bar match the settings. |
| `main()` | Starts the page: loads gate information, restores the autosave, wires controls and keys. |
| `pick(g)` | Chooses or drops a gate from the palette. |

#### `static/equations.js`

The Equations panel, typeset with KaTeX.

| Name | Notes |
|---|---|
| `math(tex)` | Typesets one formula with KaTeX. |
| `ask(body, signal)` | Gets equations from /api/equations. |
| `block(title, ...kids)` | A titled section of the panel. |
| `num(v)` | Formats a number to four figures. |
| `derivation(d, title, onPart)` | one derivation: sources, then a block per part (or gate) |
| `equationsPanel(el, ctx)` | ctx: {nameOf, select, setModes} |

#### `static/states.js`

The State and Checks tabs.

| Name | Notes |
|---|---|
| `forgetState()` | a reading belongs to the bench as it was |
| `num(v)` | Formats a number to five figures. |
| `amp(re, im)` | Writes a complex amplitude to three decimals. |
| `note(textContent, cls = 'muted')` | A line of text. |
| `table(head, rows)` | An HTML table. |
| `svg(tag, attrs, ...kids)` | Makes an SVG element. |
| `photonBars(p)` | A bar chart of the probability of each photon number. |
| `ellipse(r)` | the noise in every direction of the (x, p) plane, against the vacuum's circle |
| `results()` | The tables of the State tab: purity, entropy, state vector, density matrix and, for homodyne, photon numbers and noise ellipse. |
| `stateTab(panel, { scene, settings, nameOf })` | The State tab: choose detectors or a homodyne detector and read the state from the bench. |
| `checksTab(panel, result, bundle)` | The Checks tab: the second libraries' values beside the engine's. |

#### `static/more.js`

The Results, Processing and Lab clock tabs.

| Name | Notes |
|---|---|
| `num4(v)` | A number to four figures. |
| `note(t)` | A line of secondary text. |
| `table(head, rows)` | An HTML table. |
| `block(title, ...kids)` | A titled block of results. |
| `select(label, options, value, set)` | A drop-down list. |
| `number(label, value, set, width = 80)` | A labelled number input. |
| `bars(rows)` | Horizontal probability bars. |
| `ticks(items, chosen, set, max)` | Checkboxes with a limit on how many can be chosen. |
| `post(url, body)` | Sends JSON and returns the reply; throws the server's error message. |
| `byType(ctx, type)` | The parts of one type, as id and name pairs. |
| `heat(jsa)` | one hue, light to dark: a magnitude |
| `resultsTab(el, ctx)` | The Results tab: joint spectra, photon numbers per pulse, beam modes, cavity modes and cluster nullifiers. |
| `show(result)` | any analysis result, plainly |
| `processingTab(el, ctx)` | The Processing tab: build a chain over click times, record, analyse (visibility, CHSH, tomography, BB84 and others) and run a two-node network link. |
| `labTab(el, ctx)` | The Lab clock tab: drift and vibration over time, with an optional lock on one mirror. |

#### `static/plot.js`

Small SVG charts with crosshair and tooltip, and number formatting with SI prefixes.

| Name | Notes |
|---|---|
| `s(tag, attrs = {}, text)` | Makes an SVG element. |
| `si(v, unit = '', digits = 3)` | A number with an SI prefix and unit. |
| `ticks(lo, hi, n)` | Round tick values for an axis. |
| `chart(el, series, opts = {})` | series: [{name, color, x, y, dots?}]; opts: {xLabel, yLabel, unit, zero, fmt} |

#### `static/dom.js`

Element helper (text is never read as HTML) and the bundle picker.

| Name | Notes |
|---|---|
| `h(tag, props = {}, ...kids)` | Small DOM helper shared by both pages. Text always goes in as text, never as HTML: names come from files. |
| `bundlePicker(select, button, cat)` | Fills the bundle list on either page and gives the button beside it the table of what each bundle uses. |

#### `static/prototype.js`

The demonstration scene and its timeline.

| Name | Notes |
|---|---|
| `lines(segments, top)` | A line drawing from segments. |
| `footprint([x0, y0, x1, y1])` | The outline of a part's base on the table, traced round. |
| `contact([x0, y0, x1, y1])` | A soft shadow under a part. |
| `part(name, x, y, yaw, start)` | One part of the scene: its solid meshes with a cutting plane, its lines, outline, shadow, screws and lamps. |
| `leg(a, b, before, power)` | One stretch of laser beam that grows as the light front passes. |
| `clamp(v)` | Keeps a value between 0 and 1. |
| `ease(v)` | Smooth start and stop. |
| `pose(t)` | Sets every part, beam, light and caption for a given time, so the animation can be scrubbed. |
| `draw()` | Advances the clock and renders a frame while playing. |
| `setPlaying(on)` | Play or pause. |
| `frame()` | Far enough to hold the whole layout; a tall window looks more along the table so its length recedes. |
| `size()` | Fits the canvas and camera to the window. |

### 10.3 3D models

Built by `tools/build_models.py` in Blender 5.3 and stored in a small format of our own (a JSON header, then number arrays), so no loader library is needed.

| File | Holds |
|---|---|
| `static/models.bin` | laser, mirror, beam splitter (`bs`), photon detector (`spad`), power meter, stand with post holder; used by the app |
| `static/prototype-parts.bin` | Complete parts with stands and cables; used by the prototype |

Each part has meshes grouped by material, the edge lines used for drawing, and screws kept separate so they can turn. Materials: black anodised, steel, brass, blue paint, mirror, dark, rubber, nylon, label, ink, warning yellow, sensor, two lamps, glass and coating.

To rebuild:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools\build_models.py
```

Parts without a model are built from boxes, cylinders and rings in `view3d.js`.

## 11. Backend reference

### 11.1 Server

`python server.py [--port 8765] [--no-browser]`. It listens on 127.0.0.1 only, refuses other hosts and origins, accepts JSON up to 4 MB, and runs one circuit at a time.

| Address | Method | Does |
|---|---|---|
| `/api/catalog` | GET | Parts, fibre, experiments, bundles, what is installed |
| `/api/circuit` | GET | Gates, noise channels, bundles |
| `/api/circuit` | POST | Runs a circuit: circuit or qasm, settings (bundle, engine, mode, noise, shots, seed, verify, observables) |
| `/api/qasm` | POST | OpenQASM to JSON and back; checks a circuit |
| `/api/simulate` | POST | Runs a bench: scene, settings (mode, bundle, solve, verify, formula) |
| `/api/state` | POST | State from the bench: polarisation, qubits or homodyne |
| `/api/events` | POST | Sampled click times and a processing chain |
| `/api/analyse` | POST | visibility, chsh, mermin, tomography, bb84, e91 |
| `/api/network` | POST | Two-node link in SeQUeNCe |
| `/api/lab` | POST | Drift, vibration and lock over time |
| `/api/equations` | POST | Theory derivation, engine matrices, or a circuit |

Errors come back as `{"error": "..."}` with status 400, 403, 404, 413, 415 or 500.

### 11.2 Modules, with their own documentation

Each block is the file's own description, then its functions and classes. A blank note means the code has none.

### Parts and server

#### `optics.py`

```text
Optical components: catalogue, geometry and physical response.

Conventions
  * Scene files use mm and degrees; everything in here is SI.
  * Fields evolve as exp(i(kz - wt)), so a delay tau multiplies by exp(+i w tau).
  * A component's local +x axis is the direction light travels through it. Sources emit
    along +x, detectors and mirrors face -x.
  * Jones vectors are given in the (H, V) basis of the ray, see `basis`.
```

| Name | Notes |
|---|---|
| `_um2(w)` | Vacuum wavelength squared in square micrometres, from angular frequency. |
| `_sellmeier(terms, base, ir)` | n(w) from n^2 = base + sum B l^2/(l^2 - C) - ir l^2, wavelength in um. |
| `_bbo(a, b, c, d)` | Sellmeier formula for one refractive index of BBO. |
| `bbo_e(w, cut)` | Extraordinary index at the usual type-II cut angle. |
| `num(label, default, lo, hi, step, unit, ideal)` | Describes a numeric setting: label, default, range, step, unit and ideal value. |
| `opt(label, default, options, ideal)` | Describes a setting chosen from a list. |
| `text(label, default)` | Describes a free-text setting. |
| `is_ideal(item, mode)` | A part's own mode wins over the bench's. |
| `params_of(spec, given, ideal)` | Fill defaults and hold every value to its allowed range. |
| `unit(v)` | A vector scaled to length one. |
| `cross(a, b)` | Cross product of two 3-vectors. |
| `basis(k)` | Rows are the H and V unit vectors for a ray along k (H x V = k). |
| `class Shape` | Gaussian beam (1/q = 1/R + i lam/(pi w^2)), optionally cut by one slit. |
| `Shape.waist(cls, lam, w0)` | A Gaussian beam at its waist of radius w0. |
| `Shape.w()` | Beam radius here. |
| `Shape.alpha()` | Complex exponent of the Gaussian profile exp(-alpha x^2). |
| `Shape._step(m, q)` | New beam shape after an optic or a stretch of space, tracking the ray matrix behind a slit. |
| `Shape.travel(d)` | The shape after travelling a distance d. |
| `Shape.lens(f)` | The shape after a thin lens of focal length f. |
| `Shape.cut(xc, width, offset)` | Slit centred at xc; `offset` is the beam centre. Returns (shape, power fraction). |
| `Shape.fx(x)` | Field across x: a Gaussian, or the diffraction integral of the slit pattern. |
| `Shape.fy(y)` | Field across y. |
| `overlap(s1, r1, k1, s2, r2, k2)` | Mode overlap <1\|2>; r = centre and k = transverse wavevector, both in-plane 2-vectors. |
| `through(shape, r, a)` | Fraction of the beam's power inside a round aperture of radius a, beam centred at r. |
| `class Surface` | A flat circular face of a part: centre, normal, radius and mount. |
| `class Component` | A part placed on the table: its settings (with ideal values if ideal), pose and surfaces. |
| `Component._geometry()` | The surfaces and box of each part type, in the part's own coordinates. |
| `Component.hit(o, k)` | Nearest intersection as (distance, surface or None for an opaque part). |
| `class Out` | One beam leaving a component. J: 2x2 array or f(w)->(n,2,2); opl: extra optical path, m or f(w). |
| `_scale(f, M)` | f(w) * constant matrix, as a function of frequency. |
| `_reflect(k, n)` | Direction of a ray after a mirror with normal n. |
| `_sp(k, k2, n, rs, rp)` | 3x3 operator reflecting or transmitting k -> k2 at a surface with normal n. |
| `_transverse(axis, k)` | The part of an axis at right angles to the beam, as a unit vector. |
| `_axis(c, deg, k)` | A plate's axis at a set angle, and the direction at right angles to it. |
| `_retarder(c, k, deg, delta)` | delta(w) = slow-axis phase minus fast-axis phase; fast axis at `deg`. |
| `_polarizer(c, k, deg, T, ext)` | Jones matrix of a polariser with transmission and extinction ratio. |
| `_rotation(axis, a)` | 3D rotation matrix about an axis. |
| `_w0(nm)` | Angular frequency of a wavelength in nanometres. |
| `respond(c, s, P, k, shape)` | Beams produced when a beam travelling along k hits surface s of component c at P. |
| `fiber_ports(c, port, port_waist)` | Couplings inside an all-fibre component: list of (output port, 2x2 or f(w)). |
| `fiber_cable(p, forward, w0)` | (J, optical path) of a cable, both functions of frequency. Reverse travel is the transpose. |

#### `coatings.py`

```text
Mirror coatings against wavelength: thin films by the transfer-matrix method (time dependence exp(-i w t)).
```

| Name | Notes |
|---|---|
| `stack(lam, angle, layers, substrate)` | (rs, rp, Ts, Tp) of thin films [(index, thickness in m)] on a substrate, from air. lam: array of wavelengths in m. |
| `mirror(kind, lam, angle, design, pairs)` | (rs, rp) arrays of a coated mirror at wavelengths lam (m) and the angle of incidence. |

#### `presets.py`

```text
Ready-made experiments. Positions in mm, angles in degrees, beam height 100 mm.
```

| Name | Notes |
|---|---|
| `c(id, type, x, y, yaw, name)` | Short way to write a part of an experiment. |
| `cable(id, a, b)` | Short way to write a fibre. |
| `exp(id, title, about, components, fibers, coincidences, histogram, sweep)` | Builds one experiment: title, description, parts, fibres, counters and sweep. |
| `sweep(comp, param, start, stop, steps, watch)` | The suggested sweep of an experiment. |
| `pump(x, y, yaw)` | A 405 nm pump laser. |
| `mach_zehnder(extra)` | The parts of a Mach-Zehnder interferometer. |
| `pair_line(filter_nm)` | Pump, pair crystal and filter. |
| `bbo_arm(tag, sign)` | Polariser, filter and detector on one side of a BBO pair cone. |
| `franson_arm(tag, x, y, yaw)` | The fibre collimator that starts one arm of the Franson experiment. |

#### `server.py`

```text
Local web server for QuantumLab. Run: python server.py [--port 8765] [--no-browser]
```

| Name | Notes |
|---|---|
| `clean(o)` | NumPy numbers to plain ones, and non-finite values to null, which is all JSON can carry. |
| `simulate_bench(q)` | Runs a bench setup. |
| `simulate_circuit(q)` | Runs a circuit, one at a time. |
| `convert(q)` | OpenQASM to the circuit form, or back. |
| `equations(req)` | what: 'theory' (textbook derivation), 'model' (the engine's matrices) or 'circuit'. |
| `class Handler` | Handles requests: the page files and the JSON addresses. |
| `Handler.parse_request()` | Only this computer's own pages may talk to the server, so other websites cannot drive it. |
| `Handler.drain()` | Read a refused body: closing with it unread can reset the connection on Windows, losing the answer. |
| `Handler.end_headers()` | Tells the browser not to cache. |
| `Handler.reply(code, data)` | Sends a JSON answer. |
| `Handler.do_GET()` | Serves the catalogue, the gate list or a file. |
| `Handler.do_POST()` | Checks the address, type and size, runs the request and turns errors into messages. |
| `Handler.log_message()` | Keeps the console quiet. |

#### `setup_extras.py`

```text
Sets up the optional tools, each in its own folder inside this one. Run it once:

    .venv\Scripts\python setup_extras.py julia finesse sequence

julia    Julia itself with Yao.jl and QuantumToolbox.jl, for the Julia bundle. About 2.7 GB on disk.
finesse  micromamba and a conda-forge environment with Finesse 3, for the Precision bundle's cavity check. About 1.9 GB.
sequence SeQUeNCe and its dependencies (about 120 packages), for the two-node network link. About 0.5 GB.
```

| Name | Notes |
|---|---|
| `julia()` | Installs Julia and its packages inside the project. |
| `finesse()` | Downloads micromamba and installs Finesse 3 inside the project. |
| `sequence()` | Installs SeQUeNCe in its own environment. |

### Engine

#### `engine/__init__.py`

```text
Quantum-optics engine.

1. Trace every beam in 3D. Each beam segment becomes a node of a network, and each surface a
   2x2 (polarisation) frequency-dependent matrix between nodes.
2. Solve the whole network at every frequency, x = A x + sources. Loops (cavities) are
   solved exactly, not by counting round trips.
3. Down-conversion mixes a(w) with a+(wp - w). Its output is a multimode Gaussian state, held
   as the normally ordered covariance C(w) = <: x x+ :> with x = (a(w), a+(wp - w)).
4. Detector rates and n-fold coincidences follow from normally ordered cumulants, which add
   up over independent sources. Emitters (Fock states) use photon permutations instead.

Field amplitudes are in sqrt(photons/s).
```

| Name | Notes |
|---|---|
| `measure(scene, settings)` | The solver a bench needs: continuous light, or light in pulses. |
| `cluster(m, ask)` | Covariance of several homodyne detectors and, for a graph between them, the cluster nullifiers. |
| `_run(scene, settings, solver, check)` | Measures a bench with one solver and collects detectors, coincidences, beams, histogram and extras. |
| `_difference(a, b)` | Largest relative disagreement between two runs, over every number an instrument would show. |
| `simulate(scene, settings)` | settings: mode ('real' \| 'ideal'), bundle, solve (overrides the bundle), verify, formula {source, detector}. |

#### `engine/analysis.py`

```text
Experiments analysed the way a lab does it: fits, Bell tests, tomography from counts, key distribution.
```

| Name | Notes |
|---|---|
| `_linear(angle_deg)` | Jones vector of linear polarisation at an angle. |
| `_ids(scene, detectors, n)` | Checks that the chosen detectors are different single-photon detectors on the bench. |
| `_rate(scene, settings, analysers)` | Coincidence rate (or count rate, for one detector) with a polariser in front of each detector. |
| `class Counter` | Turns rates into counts: Poisson noise for a finite run, exact rates when no run time is given. |
| `Counter.__call__(rate)` | The exact rate, or a random count over the counting time. |
| `visibility(x, y, period)` | Fit y = a (1 + V cos(2 pi x / period + phase)); the period is searched for when not given. |
| `chsh(scene, settings, detectors, seconds, seed, angles)` | CHSH Bell test: correlations at four angle pairs, S and its counting error. |
| `mermin(scene, settings, detectors, seconds, seed)` | Mermin test for three photons: the XXX, XYY, YXY and YYX correlations. |
| `tomography(scene, settings, detectors, seconds, seed)` | Density matrix from noisy counts, by maximum likelihood. |
| `_entropy(q)` | Binary entropy in bits. |
| `bb84(scene, settings, source, detector, intercept, seconds, seed)` | Alice turns the source's polarisation, Bob analyses in front of one detector; Eve may intercept and resend. |
| `e91(scene, settings, detectors, seconds, seed)` | Entanglement-based key: a Bell test certifies the link, matching bases give the key. |
| `analyse(request)` | request: kind and that analysis's arguments; scene and settings for those that measure the bench. |

#### `engine/bench.py`

```text
The bench as a network: trace beams in 3D, then solve x = A x + sources at each frequency.
```

| Name | Notes |
|---|---|
| `class Bench` | The parts and fibres of a setup, checked and converted to SI. |
| `Bench.warn(text)` | Adds a warning once. |
| `Bench.hazard(text)` | Adds a real-lab hazard once. |
| `class Node` | A beam segment, fibre mode or detector face in the network. |
| `class Edge` | A link between two nodes: Jones matrix, glass path, air length and phase. |
| `Edge.path(w, glass)` | Phase of the link against frequency. |
| `Edge.matrix(w)` | The link's matrix at each frequency, with its phase. |
| `Edge.delay(w0)` | Group delay: the slope of the phase against frequency. |
| `class Graph` | All beams of one wavelength band. |
| `Graph.node(kind, key, pos, k, shape, flux)` | Find or create. Beams leaving the same surface along the same line are one mode. At an ideal part, beams within 1 mm and 1 mrad count as perfectly overlapped. |
| `Graph.link(src, kind, key, pos, k, shape, J, opl, L, phase)` | Adds a node and the edge to it, unless the light would be too weak to matter. |
| `Graph.trace()` | Follows every beam, brightest first, until none is left. |
| `Graph._watch(n, c, s, P, sh)` | Real-lab hazards where a beam meets a part. |
| `Graph._returned(n, c)` | Warns when light runs back into a real laser. |
| `Graph._free(i)` | Takes a free-space beam to the next part and applies what that part does. |
| `Graph._fiber(i)` | Takes light along a fibre to what is at the other end. |
| `Graph._analyse()` | Earliest and latest arrival time at every node, including the ring-down of loops. |
| `Graph.sinks(comp_id)` | The detector nodes of one part. |
| `Graph.probes(kind)` | The nodes where the beam reaches a crystal of one type. |
| `components(n, arcs)` | Strongly connected components, sources first (Tarjan, iterative). |
| `solve(n, blocks, seeds, nw, want, gain_check)` | x = A x + b with 2-vector unknowns. blocks: [(dst, src, f)], f() -> (nw,2,2); seeds: {node: (nw,2,cols)}. |

#### `engine/channels.py`

```text
What each detector surface sees, projected onto orthonormal detection modes.
```

| Name | Notes |
|---|---|
| `class Channel` | Everything one detector surface pair sees, projected on orthonormal detection modes. |
| `make_channel(comp, name, places, graphs, analyser)` | analyser: a Jones vector (H, V); only that polarisation reaches the detector (used for tomography). |
| `_plane(comp, surf, g, n)` | Position and tilt of a beam on a detector face. |
| `gram(comp, rows)` | Overlap matrix of the arriving beams on the detector, polarisation included. |
| `stacked(x, nodes, nw, cols, off)` | Stacks the field vectors of several nodes. |

#### `engine/checks.py`

```text
Precision bundle: other libraries recompute parts of the optics, and both numbers are reported.

Each check adds rows: what was compared, by whom, the app's number, the library's and their relative
difference. A check that cannot run says why and never stops the simulation.
```

| Name | Notes |
|---|---|
| `row(check, by, app, library, unit, difference, note)` | One line of the Checks tab: the two values and their relative difference. |
| `_fwhm(x, y)` | Full width at half maximum of a curve. |
| `_name(m, comp)` | A part's display name. |
| `slits(m)` | Checks slit diffraction patterns with diffractio. |
| `irises(m)` | Finds irises that clip the beam and checks each with POPPY. |
| `_iris(m, iris, n, s, hole, radius)` | Fraction of the light reaching the detector behind an iris, by Fresnel propagation. |
| `fibre_modes(nm)` | (core radius um, NA, number of modes, effective index, mode field diameter um). |
| `fibres(m)` | Checks the fibre's modes and effective index with pyMMF. |
| `_spdc(p, kind, pm, theta)` | Sets up the matching crystal in SPDCalc. |
| `_schmidt(amplitude)` | Schmidt number of a joint amplitude. |
| `purity(pump_nm, signal_nm, length_mm, kind, points)` | Heralded-photon purity 1/K with a pulsed pump of the best of a few bandwidths, two ways. Type II only. Degenerate type 0 photons move at one speed, so a linear model has no answer for them. |
| `crystals(m)` | Checks cut angle, poling period, bandwidth and purity of pair crystals. |
| `_cavities(m)` | Pairs of mirrors facing each other with nothing in between. |
| `resonances(transmission, fsr)` | (free spectral range, linewidth, peak) of transmission(array of detunings in Hz). |
| `cavity_model(a, b, length, lam, mode)` | The app's own transmission through the two mirrors alone, as a function of detuning. |
| `_ask_finesse(request)` | Asks Finesse, remembering earlier answers. |
| `cavities(m)` | Checks two-mirror cavities against Finesse. |
| `checks(scene, m)` | Runs every check; a failing one becomes a note, not an error. |

#### `engine/effects.py`

```text
Imperfections of the detection chain, applied to what the solvers computed. All are off in ideal mode.
```

| Name | Notes |
|---|---|
| `_duty(p)` | Fraction of the time a gated detector is listening. |
| `_tail(counts, width, tau, later)` | Smear a histogram by an exponential delay of the click (towards later times, or earlier). |
| `hazards(m, out)` | Warns when a real part gets more power than it can take. |
| `apply(m, out, pulsed)` | Adds detector and instrument imperfections: gating, afterpulses, timing tail, electronic noise, resolution and exposure. |
| `_blur(q, fwhm)` | One spectral line or band as an instrument of finite resolution records it. |
| `_expose(camera, p)` | Turn the ideal rate image into one exposure with shot noise, dark current and read noise. |

#### `engine/events.py`

```text
Time-tagged detector events sampled from the computed probabilities, and a chain that processes them.

Pulsed light: how often each set of detectors fires together in a clock period is exact.
Continuous light: single and pairwise rates are exact; three-fold coincidences and above are approximate.
```

| Name | Notes |
|---|---|
| `_spads(scene, detectors)` | The detectors to record. |
| `_smear(rng, p, n)` | Timing errors of n clicks of one detector, in seconds, plus its electronic delay. |
| `_pulsed(m, ids, seconds, rng)` | Draws click times for pulsed light from the probabilities of each click pattern per period. |
| `_steady(measure, scene, settings, ids, seconds, rng)` | Draws click times for continuous light from single and pair rates. |
| `_detector(rng, p, t)` | Dead time and afterpulses on one detector's click stream. |
| `sample(measure, scene, settings, detectors, seconds, seed)` | Sorted click times per detector for one run of the experiment. |
| `near(a, b, window)` | For each time in a: is there one in b within window / 2? |
| `process(streams, seconds, nodes)` | Run a chain of blocks over click streams. Each block reads detectors or earlier blocks. detector, delay, gate, coincidence, veto, herald give streams; count and histogram give numbers. |
| `events(request)` | request: scene, settings, detectors (default all), seconds, seed, chain (list of blocks), tags (bool). |

#### `engine/feedforward.py`

```text
Feed-forward: a Pockels cell that is switched on by detector clicks.

The bench is solved once with each cell on and once with it off, and every probability is
split by what the trigger detectors did. This is exact as long as the trigger detectors
do not look at light that has already passed the cell.
```

| Name | Notes |
|---|---|
| `controlled(scene)` | [(cell, clauses of detector ids)] for every Pockels cell that names a trigger. |
| `_both(a, b)` | Product of two events written as sums of detector sets. |
| `_not(a)` | The opposite event. |
| `_any(clauses)` | The event that at least one of the conditions is met. |
| `class FeedForward` | A pulsed measurement whose Pockels cells switch when chosen detectors click. |
| `FeedForward._timing()` | Warns when light reaches a cell before it can have switched. |
| `FeedForward.probability(items)` | Probability that these detectors fire, summed over the switching cases. |
| `FeedForward.counting()` | Photon counting is not offered with feed-forward. |

#### `engine/fock.py`

```text
Click statistics of any mixture of Gaussian and photon-number light.

Source modes are a_F (photon-number states) and a_G (Gaussian states). A detector sees
M[m, n] = eta * integral y_m*(t) y_n(t) dt, with y_m the wavefunction source mode m produces there.
Everything follows from

    G(M) = < : exp(-a+ M a) : >  =  probability of no photon counted through M.

Gaussian part (mean mu, augmented covariance gamma = <: z z+ :>, z = (a, a*)):
    exp(-1/2 mu+ Mt (1 + gamma Mt)^-1 mu) / sqrt(det(1 + gamma Mt)),    Mt = diag(M, M^T)
Photon-number part: <n| :exp(-a+ M a): |m> is a permanent of 1 - M. When both kinds interfere,
it becomes a loop hafnian (Gaussian integral of the generating function).

M need not be Hermitian: complex multiples give photon-number counting.
```

| Name | Notes |
|---|---|
| `_permanent(A)` | Matrix permanent by Glynn's formula. |
| `_loop_hafnian(A, loops)` | Sum over all ways to split the rows into pairs A[i, j] and singles loops[i]. |
| `permanent(A)` | Permanent with a size limit. |
| `loop_hafnian(A, loops)` | Loop hafnian with a size limit. |
| `class State` | Source light: a mixture of photon-number superpositions, times one Gaussian state. branches: [(probability, [(amplitude, photons per Fock mode), ...]), ...] N[i, j] = <a_j+ a_i>, K[i, j] = <a_i a_j> (both normally ordered, mean removed), mu = <a_i>. |
| `State.mean_matrix()` | <a_i+ a_j> over all modes, Fock first: tr(M.T * this) is the mean count through M. |
| `State.log_gaussian(M)` | ln of the Gaussian factor, and what the photon-number part needs from it. |
| `State.no_click(M)` | G(M). |
| `_logdet1p(X, G)` | ln det(1 + X) on the branch that is 0 at X = 0, accurate also when X is tiny (rare events). |
| `_repeat(n)` | Lists each mode as often as it holds photons. |
| `product(groups)` | Join independent photon-number sources: each is (modes, [(probability, terms)]). |
| `all_click(state, Ms, dark)` | Probability that every one of these detectors clicks. dark: chance of a false click each. |
| `photon_numbers(state, Ms, nmax, radius)` | Joint probability of counting n1, n2, ... photons at number-resolving detectors (each < nmax). |

#### `engine/formula.py`

```text
The light path from one source to one detector as a formula, solved with SymPy.

Coefficients of parts become symbols (r_..., t_...), and so does the optical phase of each beam
segment (phi_from_to). The result is the fraction of the source's power that reaches the detector,
which is also the probability that one of its photons does.
```

| Name | Notes |
|---|---|
| `_real(x)` | A number as an exact symbol if it is a familiar one, else a short decimal. |
| `_complex(z)` | The same for a complex number. |
| `class _Symbols` | The named symbols of a formula and their values. |
| `_Symbols.get(name, value)` | The same name is one symbol while its value agrees; otherwise it is numbered. |
| `_source(bench, c)` | Traces one laser or photon source for a formula. |
| `_relevant(edges, seed, sinks)` | Edges on some path from the source to the detector. |
| `_label(node)` | The part a node belongs to. |
| `_matrices(g, edges)` | Each edge as a SymPy 2x2 matrix times its phase factor, plus the symbols used. |
| `_solve(n, maps, seed, jones)` | Solves the network symbolically, loop by loop. |
| `_wave(expr, zs)` | A real Laurent polynomial in z = exp(i phi) written with cosines and sines. |
| `formula(scene, settings, source_id, detector_id)` | The light intensity on a detector as a formula in the settings. |

#### `engine/lab.py`

```text
A bench over lab time: mirrors and fibres drift and shake, counts wander, and a lock can hold one fringe.
```

| Name | Notes |
|---|---|
| `motion(scene, times, drift_nm_s, vibration_nm, seed)` | {component or fibre id: displacement in nm at each time}: a steady thermal drift plus a few vibration tones. |
| `moved(scene, shifts)` | A copy of the scene with every mirror and fibre displaced by shifts[id] nanometres. |
| `lab(request)` | request: scene, settings, duration_s, points, drift_nm_s, vibration_nm, seed and optionally lock {detector, mirror, gain}. |

#### `engine/matching.py`

```text
Phase matching and pair brightness from the crystal's own numbers.

Collinear crystals are periodically poled: dk = kp - ks - ki - 2 pi / period.
BBO pairs leave at angles fixed by momentum conservation and the optic-axis cut.
Brightness is the single-mode result of coupled-wave theory with equal beam waists
(as in Ling et al. 2008, Bennink 2010): R = integral of (g L sinc(dk L / 2))^2 df.
```

| Name | Notes |
|---|---|
| `indices(c)` | (pump, signal, idler) index functions of a crystal at its temperature (idler and signal in SPDC_KINDS order). |
| `solve(c, wp, ws, wi)` | (dk at the centre wavelengths, external half-angle in radians or None, warning or None). |
| `poling_period(c, wp, ws, wi)` | Poling period that phase-matches a crystal at these frequencies. |
| `brightness(c, wp, ws, wi, sinc_integral)` | Pairs per second per mW of pump into the crystal's beam waist. |

#### `engine/measure.py`

```text
Runs every source through the bench and collects rates, correlations and spectra.
```

| Name | Notes |
|---|---|
| `class Measurement` | The main measurement: traces all sources and works out what every detector reads. |
| `Measurement._groups(raw)` | Keeps the valid coincidence groups and histogram pair. |
| `Measurement._lasers()` | Flux, power, coherence and spectrum at each detector from laser light, plus beating between two lasers. |
| `Measurement._gaussian(f)` | The same for down-converted and thermal light, including pair correlations against delay. |
| `Measurement._t0(f, k)` | Shortest travel time of a source's light to a detector. |
| `Measurement._family_lines(f, ids, deltas)` | Laser light in the same band, as (grid index, {channel: doubled mode vector}) per pump sample. |
| `Measurement._loops(g, cov, sym, dw, lines)` | Joint cumulant of three or more detectors, integrated over all time differences. shortcut: assumes the window is longer than the photons' coherence time, revisit for narrow cavity-filtered pairs. |
| `Measurement._emitters(em)` | The same for triggered single-photon sources. |
| `Measurement._emitter_pair(em, p, psi, tref, kmax)` | Correlation against delay for two detectors, including interference of photons from two sources. |
| `Measurement._emitter_many(em, g, psi, tref)` | Cumulant for three or more detectors firing in one clock cycle, by summing over photon permutations. shortcut: counts a whole clock period as coincident, revisit if the window is shorter than the photon. |

#### `engine/modes.py`

```text
Higher transverse modes: every beam carries Hermite-Gauss coefficients, every part acts on them as a matrix.

Used only when a bench needs it (a mode part, a laser in a higher mode or a multimode fibre).
The beam paths are those of the ordinary trace; each of its segments becomes a (2 x modes) block.
Coherent light and single photons only: the powers are then exactly the detection probabilities.
The treatment is paraxial, and light in modes above the chosen order is lost and reported.
```

| Name | Notes |
|---|---|
| `needed(scene, settings)` | Whether a bench needs the beam-mode engine (mode parts, a higher laser mode or multimode fibre). |
| `class Modes` | HG_nm with n + m <= order, lowest order first. |
| `Modes.axis(x, shape)` | h_n(x) for n = 0..order with the beam's q, as rows. |
| `Modes.at_points(x, y, shape)` | Every mode's value at given points. |
| `Modes.grid(shape, points)` | A sampling grid wide enough for the highest mode. |
| `Modes.mask(shape, t)` | <a\| t(x, y) \|b> for a mask t evaluated on the beam's grid. |
| `Modes.turn(R, shape)` | Coefficients after the transverse coordinates are rotated or mirrored by the 2x2 matrix R. |
| `_step(bench, src, dst)` | (distance, focal length or None) of the free flight from one node to the next, ending on a part. |
| `_arrive(shape, L, f)` | Beam shape after travelling a distance and passing a lens. |
| `cavities(bench, g)` | Every simple closed light path with a mode of its own: [(node indices in order, q at each, description)]. |
| `_source_coefficients(modes, tem)` | Mode amplitudes of a source in TEM00, HG or LG. |
| `class _Source` | A source on a beam-mode bench, with its traced graph. |
| `class ModeMeasurement` | The measurement for benches where the beam's shape across matters. |
| `ModeMeasurement._add(c, flux, tem)` | Traces one source. |
| `ModeMeasurement._reshape(g)` | Give closed paths their own mode, carry that shape downstream and redo the Gouy phases. |
| `ModeMeasurement._rematch(g, src, dst)` | Re-expands light of one beam shape in the modes of another, or None when they already agree. |
| `ModeMeasurement._block(g, e)` | (matrix, mask part or None, matrix up to the part) for one segment of the beam network. |
| `ModeMeasurement._mask(comp, shape, r)` | [(mode matrix, polarisation matrix)] whose sum is the part's action. |
| `ModeMeasurement._multimode(cable)` | Whether a fibre is multimode. |
| `ModeMeasurement._scramble(cable)` | A fibre's fixed, random mixing of its modes: the same every time for the same cable. |
| `ModeMeasurement._couple(g, e, src, dst, K, phase)` | Free space into a fibre: overlaps with the collimator's own modes (only the lowest for single-mode fibre). |
| `ModeMeasurement._solve()` | Solves the network with one amplitude per mode and polarisation, noting light lost above the chosen order. |
| `ModeMeasurement._sinks(comp_id, names)` | The modes arriving at a detector, per source. |
| `ModeMeasurement._field(c, g, found, X, Y)` | (points, 2) field on the detector's face from all beams of one source. |
| `ModeMeasurement._face(c, found, points)` | Sample points over a detector's face. |
| `ModeMeasurement._detect()` | Flux, power, polarisation and mode content at each detector. |
| `ModeMeasurement.detectors()` | The detector readings. |
| `ModeMeasurement.camera(c, px)` | The camera image summed over sources. |
| `ModeMeasurement.summary()` | Mode content at each detector, by Hermite-Gauss index and by orbital angular momentum. |
| `ModeMeasurement.pairs()` | Joint angular momentum of photon pairs born in each pumped crystal (thin crystal, collinear). |
| `ModeMeasurement.coincidences()` | Not computed with beam modes. |
| `ModeMeasurement.histogram()` | Not computed with beam modes. |
| `ModeMeasurement.beams()` | Beams and fibres for the 3D view. |

#### `engine/network.py`

```text
A two-node fibre link simulated by SeQUeNCe, in its own process and environment.
```

| Name | Notes |
|---|---|
| `network(request)` | request: kind ('link' or 'bb84') and the link's numbers. |

#### `engine/pulsed.py`

```text
Pulsed light: a clock, a few source modes per pulse, and their wavefunctions at the detectors.

The network solve says which wavefunction each source mode gives at each detector; engine/fock.py
turns the source state and those overlaps into click probabilities. One clock period is one trial.
```

| Name | Notes |
|---|---|
| `is_pulsed(scene)` | Does this bench need the pulse solver? |
| `_smear(e, w0, half)` | How far from its nominal arrival light in the band w0 +- half can leave one segment. |
| `class Pulse` | Envelope of a laser-like pulse, normalised to one photon. |
| `Pulse.envelope(t)` | Pulse shape in time, Gaussian or sech, with chirp. |
| `Pulse.spectrum(W, dt)` | The normalised pulse spectrum. |
| `class Decay` | A photon from an excited state with decay rate gamma. |
| `Decay.spectrum(W, dt)` | Spectrum of an exponentially decaying photon. |
| `class Mode` | One source mode: where it enters each graph, and with which spectrum and polarisation. |
| `class PulsedMeasurement` | The measurement for pulsed light and photon-number sources; one clock period is one trial. |
| `PulsedMeasurement._sources()` | Traces every pulsed source and sets the clock rate. |
| `PulsedMeasurement._channels()` | Sets up the detector channels. |
| `PulsedMeasurement._grid()` | Chooses the time and frequency grid from pulse lengths, delays and dispersion. |
| `PulsedMeasurement._emission_half(f)` | Half width of the band of pair light that matters: what some detector can receive. |
| `PulsedMeasurement._background()` | Continuous light counts as a steady background: it adds clicks but does not interfere with pulses. |
| `PulsedMeasurement._state()` | Builds the quantum state: photon-number sources, down-converted light and laser light. |
| `PulsedMeasurement._harmonic(l)` | Second harmonic of a pulse: conversion follows the instantaneous power. |
| `PulsedMeasurement._pairs(f)` | Squeezed modes of one crystal family: Schmidt decomposition of the joint amplitude. |
| `PulsedMeasurement._parts(mode)` | The graphs a mode travels through (signal and idler). |
| `PulsedMeasurement._fields()` | Y[detector][group] = (times, detection modes, source modes); also the flux along every beam. |
| `PulsedMeasurement._moments(k, g, nodes, X, Yw, cols)` | Coherency and spectrum of the light at one detector, for the camera, polarimeter and spectrometer. |
| `PulsedMeasurement._base_state()` | The state at the sources, made once. |
| `PulsedMeasurement._build_state(fock, gauss, coherent)` | Combines number states and Gaussian states into one state. |
| `PulsedMeasurement._copies()` | Light of neighbouring pulses that reaches into this period: coherent fields add, others are new modes. |
| `PulsedMeasurement.times(k)` | The time axis at a detector. |
| `PulsedMeasurement.M(k, weight, eta)` | eta * integral w(t) y_m*(t) y_n(t) dt over detector k. |
| `PulsedMeasurement.overlaps(fields, weight, eta)` | eta * integral w y*_m y_n dt for wavefunctions {mode set: (times, components, source modes)}. |
| `PulsedMeasurement.period(k)` | One clock period at a detector, as a mask. |
| `PulsedMeasurement.gate(k, offset)` | Probability that light arriving at t is recorded inside the coincidence window. |
| `PulsedMeasurement.dark(k, duration)` | Chance of a click per window that no source light causes: dark counts and continuous background. |
| `PulsedMeasurement._totals()` | Mean photons and power at each detector. |
| `PulsedMeasurement.click_probability(ids, masks)` | Probability that all these detectors fire. masks: {id: (weight over times, duration)}. |
| `PulsedMeasurement.probability(items)` | Chance that every listed detector fires: items are (id, weight over times, duration). |
| `PulsedMeasurement.detectors()` | The detector readings, with click probability per pulse. |
| `PulsedMeasurement._groups()` | Keeps the valid coincidence groups (up to eight). |
| `PulsedMeasurement._window_masks(ids)` | The coincidence window of each detector. |
| `PulsedMeasurement.coincidences()` | Coincidence rates, accidentals, g2 and heralded g2. |
| `PulsedMeasurement.histogram()` | The start-stop histogram from click probabilities in time slices. |
| `PulsedMeasurement.counting()` | Photon numbers per pulse, for number-resolving detectors. |
| `PulsedMeasurement.homodyne(c)` | Not computed for pulsed light. |
| `PulsedMeasurement.beams()` | Beams and fibres for the 3D view. |
| `PulsedMeasurement.summary()` | Clock rate, crystal facts and photon counting. |

#### `engine/readout.py`

```text
Turns the accumulated detector data into what the instruments show.
```

| Name | Notes |
|---|---|
| `class Readout` | Turns fluxes and correlations into what the instruments show. |
| `Readout._jitter(p)` | Combined timing jitter of two detectors. |
| `Readout._windowed(parts, p)` | Correlated events inside the window, and the delay it is centred on. |
| `Readout._centre(p, part)` | The counter is pre-aligned to the shortest optical path, as one does with cable lengths. |
| `Readout._t0_any(k)` | Arrival time at a detector. |
| `Readout.coincidences()` | Coincidence rates for continuous light, with accidentals and dead time. |
| `Readout._pair(q)` | The stored order of a detector pair. |
| `Readout.histogram()` | The start-stop histogram for continuous light. |
| `Readout._quadrature(c, W)` | What a homodyne detector's difference current is made of, at the offsets W. Returns None without a local oscillator, else (laser, harmonic, LO photon flux, parts) with one (crystal, t, b, weights, locked) per pair source: the current's operator over that source's inputs. The local oscillator's phase (settings) is already applied. |
| `Readout.homodyne(c)` | Noise relative to shot noise at a homodyne detector, against frequency. |
| `Readout.quadratures(ids)` | Joint covariance of x and p (order x1..xn, p1..pn; vacuum = 1) of several homodyne detectors. |
| `Readout.camera(c, px)` | The camera image from the light's coherence. |
| `Readout.polarimeter(c)` | Stokes parameters. |
| `Readout.spectrometer(c)` | The spectrum: lines and bands. |
| `Readout.detectors()` | The reading of every detector. |
| `Readout.beams()` | Beams and fibres for the 3D view. |

#### `engine/sources.py`

```text
Light sources: lasers, pair crystals, thermal light and single-photon emitters.
```

| Name | Notes |
|---|---|
| `class Laser` | One laser and, if it meets a doubler, its phase-locked second harmonic. |
| `Laser._double(a, d)` | Second-harmonic amplitude for plane-wave, phase-matched doubling. |
| `Laser.solve1(delta, want)` | The fundamental field at every node, against detuning. |
| `Laser.fields(delta, harmonic, want)` | {node: (len(delta), 2, 1)} for the laser detuned by each delta. |
| `Laser.line(spread, cap, bench)` | Detunings and weights that sample the Gaussian line finely enough for the delays present. |
| `class Pairs` | Squeezed light from every crystal that one pump field drives at the same signal wavelength. |
| `Pairs._match(c)` | Phase mismatch dk*L/2 against offset W, its half range, and the emission bandwidth integral. |
| `Pairs._add_crystal(probe, c, n, mw)` | Adds one crystal's down-conversion processes: phase matching, brightness, directions and polarisations of the pair. |
| `Pairs.transfer(pump, W, dp, want, check)` | Network response at offsets W for one pump sample. Returns ({block: (nw,2,cols)}, D). |
| `Pairs.spread(ids)` | Largest difference in arrival time between paths to a detector. |
| `class Thermal` | Broadband thermal light in one spatial mode, unpolarised. |
| `Thermal.transfer(pump, W, dp, want, check)` | Fields and input correlations of thermal light against frequency. |
| `class Emitters` | Triggered single-photon sources sharing one clock. |
| `Emitters.prepare(ids)` | Sets the time grid for single photons and solves their fields. |
| `Emitters.wave(e, y, tref)` | Photon wavefunction at a detector, (time, modes); y is its (n, modes) response. |

#### `engine/spectrum.py`

```text
Joint spectra of photon pairs: phase matching, Schmidt modes, and high gain.
```

| Name | Notes |
|---|---|
| `index(n, w)` | Wave number from a refractive index curve. |
| `mismatch(q, pairs, Ws, Wi)` | dk L / 2 of one down-conversion process at signal and idler offsets (broadcast), zero at the centre. |
| `joint_amplitude(q, pairs, pump, Ws, Wi)` | f(Ws, Wi) with \|f\|^2 (dW/2pi)^2 = pairs per pulse. pump(Wp): amplitude in sqrt(mW s) per sqrt(rad/s / 2pi). |
| `schmidt_number(f)` | Number of spectral modes in a joint amplitude. |
| `takagi(F)` | F = U diag(s) U^T for complex symmetric F, s >= 0 descending. Robust for equal values. |
| `high_gain(q, pairs, pump, W)` | Moments of signal and idler after integrating the coupled equations through the crystal. Linear dispersion about the centre (NeedALight's propagator). The pump is scaled so that at weak pumping there are as many pairs as joint_amplitude gives, which is what the crystal's brightness states. Returns (N_signal, N_idler, M) in the frequency-bin basis of W: N[i,j] = <a_j+ a_i>, M[i,j] = <a_i b_j>. |

#### `engine/states.py`

```text
Quantum states read off the bench.

polarisation: tomography as done in a lab. A virtual analyser is put in front of each chosen
detector, the bench is measured once per setting, and the density matrix follows by linear
inversion. In real mode it therefore includes accidentals, dark counts and imperfect parts;
detector dead time is corrected for.

homodyne: the sideband mode a balanced homodyne detector looks at is Gaussian, so its noise at
three local-oscillator phases fixes the whole state, written out in photon numbers.
```

| Name | Notes |
|---|---|
| `_measure(scene, settings)` | A quick measurement of the bench for state reading. |
| `_complex(a)` | Real and imaginary parts as lists. |
| `_summary(rho, warnings)` | What holds for any density matrix: purity, entropy and, if it is pure, the state vector. |
| `concurrence(rho)` | Entanglement of a two-qubit state (Wootters). |
| `negativity(rho, qubit, n)` | (trace norm of the partial transpose of one qubit - 1) / 2: above zero means entangled with the rest. |
| `entanglement(rho, n)` | Measures and witnesses for n qubits. |
| `mle(values, projectors, iterations, tolerance)` | Most likely density matrix for measured counts, by the iterative R rho R method. |
| `density_matrix(rates, projectors)` | Linear inversion of rate = Tr(rho P), made positive. Returns (rho with trace 1, total rate). |
| `_projectors(choice)` | The projector for a choice of analyser settings. |
| `_one_beam(m, d)` | A virtual analyser needs a detector that sees one beam, with H and V as its two components. |
| `_virtual_rates(m, parties)` | Coincidence rate for every combination of analyser settings, from one solved bench. Each party is one qubit: the polarisation at a detector, two paths (two detectors, recombined by an ideal splitter and delay line), or two time bins at one detector (an ideal unbalanced interferometer). |
| `qubits(scene, settings, parties)` | Density matrix of one to four qubits read at single-photon detectors. |
| `polarisation(scene, settings, detectors)` | Density matrix of one photon at each of one to four single-photon detectors, in H and V. |
| `gaussian_fock(vxx, vpp, vxp, cutoff)` | Density matrix in photon numbers 0..cutoff-1 of a zero-mean Gaussian mode; vacuum has vxx = vpp = 1. |
| `homodyne(scene, settings, detector, cutoff)` | Density matrix, photon numbers and squeezing of one mode, from the noise at three oscillator phases. |
| `engine_context(settings)` | The chosen bundle's linear-algebra solver, with floating-point warnings off, as for a simulation. |
| `state(request)` | request: scene, settings, kind ('polarisation' with detectors, 'qubits' with parties, or 'homodyne' with detector and cutoff). without_polarisers takes the polarisers out first, so that they do not fix the answer. |

#### `engine/theory.py`

```text
The bench read as a textbook would: exact states, ideal parts, symbols, one step per part.

Only the connections come from the 3D layout. Every part is a matrix acting on creation
operators; absorbed light goes into an environment mode so that nothing disappears silently.
Photons are labelled with their arrival time, so that two paths of different length overlap
by a factor gamma instead of perfectly.

model() reuses the same stepping with the numeric engine's own matrices, which is what the
Equations panel shows in Real and Ideal modes.
```

| Name | Notes |
|---|---|
| `exact(x)` | A number as an exact symbol if familiar. |
| `cexact(z)` | The same for a complex number. |
| `tex(expr)` | LaTeX of an expression, unless too long to read. |
| `short(expr)` | Four digits, and no rounding dust: for the engine's numeric amplitudes. |
| `tidy(expr, hard)` | Cheap expansion while stepping; hard=True also looks for cosines and cancellations, for results. |
| `class Symbols` | The named symbols of a derivation and their values. |
| `Symbols.__call__(name, value, latex, positive)` | One symbol per name; `name` identifies the quantity, `latex` is how it prints. |
| `Symbols.numbers()` | Values to put in for each symbol. |
| `greek(base, n)` | A symbol name, numbered when there are several. |
| `class Theory` | Writes an experiment as a textbook would: states, operator rules step by step, then results. |
| `Theory.note(text)` | Adds a note once. |
| `Theory.graph(lam)` | The traced network for a wavelength, made once. |
| `Theory.seed(lam, c, name, pos, k, waist)` | Starts a beam from a source port. |
| `Theory.part_at(key, n)` | The component this beam runs into, or None if it leaves the table. |
| `Theory.trace()` | Traces every network and lists the links leaving each node. |
| `Theory.matrix(key, e, c)` | (2x2 SymPy matrix, extra delay in ps, orbital angular momentum map) of one edge. |
| `Theory.coefficients(c)` | The symbols r and t of a splitter. |
| `Theory.stretch(cable)` | Phase factor of a stretched fibre. |
| `Theory.phase(owner, value)` | A phase symbol. |
| `Theory.count(kind, owner)` | Numbers the parts that use one kind of symbol. |
| `Theory.amplitude(c, name)` | A coherent amplitude symbol. |
| `Theory.jones(c, mode)` | [(mode with polarisation, coefficient)] for a source's linear polarisation. |
| `Theory.label(photon, delay, ell)` | The tag that says whether two photons can be told apart: source, delay and angular momentum. |
| `Theory.create(terms)` | Multiply the photon state by a sum of products of creation operators. |
| `Theory.checked(state)` | Drops zero terms and stops if the state is too large to write. |
| `Theory.add_sources()` | Writes the initial state of each source. |
| `Theory.add_entangled(c)` | Writes NOON, Bell, GHZ and W states. |
| `Theory.pump_at(c)` | Amplitude of the pump arriving at a crystal, per beam and polarisation. |
| `Theory.add_pairs(crystals, pumps)` | After the pump's own path is traced: the pair state each crystal pass makes. |
| `Theory.add_squeezers(crystals)` | Writes squeezed vacuum for each pair crystal. |
| `Theory.live()` | Modes that still hold light. |
| `Theory.run()` | The whole derivation. |
| `Theory.seed_harmonics()` | A doubler sends light of half the wavelength on along the same line. |
| `Theory.doubled(c, nodes)` | \|a> at w makes \|k a^2> at 2w (weak conversion, pump not depleted). |
| `Theory.run_pump(crystals)` | Carry the pump to the crystals first; then put the pair states where the crystals are. |
| `Theory.propagate(stop)` | Applies parts in the order light reaches them, handling loops. |
| `Theory.apply(c, nodes)` | One part acts on every beam now arriving at it. |
| `Theory.environment(c, inputs, table)` | Add the modes that take what the part does not pass on: G = 1 - M†M = K†K. |
| `Theory.substitute(table, mode, label)` | Where one photon goes through a part's rules. |
| `Theory.step(c, inputs, table)` | Applies one part to the state and records the rule and the new state. |
| `Theory.loop(moving)` | Beams that feed themselves: solve x = A x + b for every entrance at once, as the textbook's cavity formula does. |
| `Theory.names()` | Letters given to modes. |
| `Theory.mode_name(mode)` | The letter of a mode. |
| `Theory.env_index(mode)` | Number of an absorbed or blocked mode. |
| `Theory.op(mode, label, several_pols, several_times)` | LaTeX name of an operator with polarisation, time and angular momentum. |
| `Theory.flags()` | Whether polarisation and arrival times need to be shown. |
| `Theory.rules_tex(rules)` | The part's transformation rules in LaTeX. |
| `Theory.term(coeff, what)` | One term: coefficient times ket. |
| `Theory.join(terms)` | Adds terms with correct signs. |
| `Theory.state_tex()` | The photon state as kets (or operators, when arrival times differ) and the coherent amplitudes. |
| `Theory.gamma(a, b)` | Overlap of two wavepackets. |
| `Theory.patterns()` | {((place, pol), count) multiset: probability} of the photon state, loss included. |
| `Theory.place(mode)` | The detector a mode ends on. |
| `Theory.detectors()` | The detectors, except homodyne. |
| `Theory.intensity(det)` | Mean photon number of coherent and thermal light at a detector. |
| `Theory.results()` | Photon numbers, click probabilities, coincidences, g2 and pattern probabilities as expressions. |
| `Theory.cross(a, b)` | \|<E_a* E_b>\|^2 of thermal light: the Hanbury Brown and Twiss term. |
| `Theory.camera(cam, add, name)` | The fringe formula on a camera behind two slits. |
| `Theory.stokes(c, add, name)` | Stokes parameters as expressions. |
| `Theory.bell()` | For two photons leaving a source in two beams: the polarisation density matrix, E and CHSH. |
| `Theory.homodyne()` | Quadrature noise at each balanced detector for squeezed or coherent light. |
| `_flip_ell(ell, pol_in, pol_out)` | A reflection reverses the angular momentum. |
| `c_name(scene, c)` | A part's name for labels. |
| `_series(sym, expr_list, name, lo, hi)` | Evaluates expressions while one symbol varies, for the plot. |
| `theory(scene, settings)` | The whole derivation of a bench, as LaTeX. settings: plot {symbol, lo, hi, keys}. |
| `_derive(scene, settings)` | Runs a derivation and packages it for the page. |
| `_labels(t)` | Where each named mode runs, for the 3D view. |
| `model(scene, settings)` | Real and Ideal modes: the matrices the engine uses, part by part, and the amplitudes on the beams. |
| `class _Math` | SymPy as circuits.spec.evaluate and the gate table want it. |
| `_Math.symbol(name)` | A real symbol. |
| `_Math.number(v)` | An exact number, recognising multiples of pi. |
| `circuit(circ)` | Each gate's matrix and the state after it, exactly. circ: a parsed circuits.spec circuit. |

#### `engine/util.py`

```text
Small shared helpers.
```

| Name | Notes |
|---|---|
| `erf(x)` | Abramowitz & Stegun 7.1.26, \|error\| < 1.5e-7 |
| `partitions(s)` | All ways of splitting a set into groups. |
| `shift(v, s)` | Delay a (time, modes) array by s samples, filling with zeros. |

### Circuits

#### `circuits/__init__.py`

```text
Quantum computing mode: circuits on the same swappable providers.
```

#### `circuits/run.py`

```text
Runs a circuit on the provider that the chosen bundle names, and reads out the results.

Dense providers hold the whole state. A noisy circuit is a density matrix, kept as a state on twice
as many bits (kets then bras). Measurements split the state into unnormalised branches, so the
probability of a branch is simply its weight and nothing is ever divided.
```

| Name | Notes |
|---|---|
| `_number(v, lo, hi, what)` | Checks that a setting is a number in range. |
| `_noise(given)` | Real-hardware imperfections, with the zero ones left out. |
| `_needs_density(circuit, noise)` | Whether noise makes a density matrix necessary. |
| `_numeric_params(circuit)` | Gate parameters as real numbers. |
| `_choose(bundle, circuit, noise)` | Picks the simulator for the Fast bundle: dense, Stim or quimb. |
| `_probs(a, n, density)` | Outcome probabilities of a state. |
| `_reduced(a, q, n, density)` | The state of one qubit. |
| `_expectation(B, state, pauli, n, density)` | Expectation value of a Pauli string. |
| `_deferred(circuit)` | Measurements nothing later depends on. Their outcomes are read off the final state. |
| `_evolve(B, engine, circuit, noise, density, deferred)` | [(classical bits, state)] at the end of the circuit. |
| `_sample(table, width, shots, seed)` | Random shots from a probability table. |
| `_numeric_results(B, circuit, noise, density, branches, deferred, shots, seed, observables)` | Distribution, shots, state vector, density matrix, Bloch vectors and expectations. |
| `_exact_results(B, circuit, noise, density, branches, deferred, shots, seed, observables)` | The same with exact values from SymPy. |
| `_run(engine, circuit, noise, shots, seed, observables, settings)` | Runs a circuit on one provider, within its size limits. |
| `_at(table, key)` | Probability of one outcome from a table. |
| `_verify(engine, circuit, noise, first, shots, seed, settings)` | The same circuit on a second provider. |
| `simulate(request)` | request: {"circuit": {...}} or {"qasm": "..."}, and "settings": bundle, engine, mode, noise, shots, seed, verify, observables. |

#### `circuits/spec.py`

```text
A quantum circuit: what it may contain, how it is read from JSON or OpenQASM 2, and its gate matrices.

Qubit 0 is the leftmost bit of a basis label. Rotations follow exp(-i angle sigma / 2).
Parameters may be numbers or short expressions such as "pi/4" or "theta/2". They are read with a
small parser and never executed as code, because circuits arrive from files and over HTTP.
```

| Name | Notes |
|---|---|
| `_phase(m, a)` | Phase gate matrix. |
| `_rx(m, a)` | Rotation about X. |
| `_ry(m, a)` | Rotation about Y. |
| `_rz(m, a)` | Rotation about Z. |
| `_u(m, theta, phi, lam)` | General one-qubit gate. |
| `_h(m)` | Hadamard matrix. |
| `_sx(m, sign)` | Square root of X, or its inverse. |
| `_rzz(m, a)` | ZZ rotation on two qubits. |
| `_flip(pauli)` | Kraus operators of a flip error. |
| `evaluate(value, m, values)` | A number or a short expression in the math namespace m. Unknown names become symbols if m has them. |
| `class Op` | One operation of a circuit. |
| `Op.qubits()` | Controls then targets. |
| `class Circuit` | A checked circuit. |
| `_index(v, limit, what)` | Checks a qubit or bit number. |
| `_unitary(matrix, k, values)` | Checks that a custom gate's matrix is unitary. |
| `class _Numbers` | plain Python math, for checking |
| `class _Probe` | every angle is tried as plain numbers first: exact arithmetic would hang on exp(exp(100)) |
| `build(data)` | Circuit from {"qubits": n, "ops": [...], "values": {...}}, checking everything. |
| `matrix_of(op, m, values)` | The operation's matrix on its target qubits, in the math namespace m. |
| `_split(text)` | Split at commas that are not inside brackets. |
| `from_qasm(text)` | The dictionary form of an OpenQASM 2 program (without custom gate definitions). |
| `to_qasm(circuit)` | OpenQASM 2. Each classical bit gets its own register, so that one-bit conditions can be written. |

### Backends

#### `backends/__init__.py`

```text
Swappable providers for each job, grouped into bundles.

A provider is one module here. Libraries are imported when first used, so a missing one
disables one option and nothing else.

Dense circuit providers (numpy, numba, sympy, qutip, deepquantum) share a small interface used by
circuits/run.py: math, matrix, initial, apply, copy, scale, add, array.
Large-circuit providers (stim, quimb) run a whole circuit themselves.
```

| Name | Notes |
|---|---|
| `_bundle(label, about, solve, circuit, uses, formula, checks)` | Describes a bundle: which provider does each job. |
| `installed()` | The providers present on this computer. |
| `load(name)` | Imports a provider module, with a clear message if it is missing. |
| `bundle(name)` | The bundle by name. |
| `using_solver(name)` | Every network solve inside this block goes to the named provider. |
| `solve(A, B)` | Batched A x = B with A (n, m, m) and B (n, m, k). |

#### `backends/deepquantum_.py`

```text
DeepQuantum provider (PyTorch). The first use takes a while because the library is large.
```

| Name | Notes |
|---|---|
| `initial(nbits)` | The all-zero state. |
| `apply(s, M, targets, controls, nbits)` | Applies a gate, with controls. |
| `copy(s)` | A copy of the state. |
| `scale(s, f)` | The state times a number. |
| `add(a, b)` | Sum of two states. |
| `array(s)` | The state as a NumPy array. |

#### `backends/finesse_worker.py`

```text
Runs inside the Finesse environment: a two-mirror cavity, solved by Finesse 3.
```

| Name | Notes |
|---|---|
| `cavity(first, second, length, wavelength, index)` | first and second are the mirrors: power reflectivity R, fractional loss, radius of curvature in m (0 = flat). |

#### `backends/julia_.py`

```text
Julia provider: states live in a Julia process, this side holds numbered handles to them.

shortcut: full states cross the pipe as text, so circuits stop at 22 qubits; use shared memory if more is needed.
```

| Name | Notes |
|---|---|
| `class State` | A handle to a state held in the Julia process. |
| `State.__del__()` | Marks the state to be freed. |
| `_call(op)` | Sends a request to Julia, with the states to free. |
| `_new(op)` | A request that creates a state. |
| `initial(nbits)` | The all-zero state. |
| `apply(s, M, targets, controls, nbits)` | Applies a gate, with controls. |
| `copy(s)` | A copy of the state. |
| `scale(s, f)` | The state times a number. |
| `add(a, b)` | Sum of two states. |
| `array(s)` | Fetches the state. |
| `solve(A, B)` | Solves linear systems in Julia. |
| `state_metrics(rho)` | Purity, entropy in bits and, for two qubits, concurrence, from QuantumToolbox.jl. |

#### `backends/julia_worker.py`

```text
Runs in its own process: Julia through juliacall, with Yao.jl for gates and QuantumToolbox.jl for states.
```

| Name | Notes |
|---|---|
| `start()` | Loads Julia and returns the function that handles requests. |

#### `backends/numba_.py`

```text
Numba provider: the same jobs as NumPy, with compiled loops spread over the processor's cores.
```

| Name | Notes |
|---|---|
| `_eliminate(a, x)` | Gaussian elimination with row pivoting, in place. False if the matrix is singular. |
| `_solve_serial(A, X)` | Gaussian elimination at each frequency, one after another. |
| `_solve_parallel(A, X)` | The same on several cores. |
| `solve(A, B)` | Solves the systems, using threads only when large enough. |
| `_apply(s, M, masks, ordered, cmask)` | Applies a gate to the state vector in parallel. |
| `apply(s, M, targets, controls, nbits)` | Applies a gate, with controls, to the state in place. |

#### `backends/numpy_.py`

```text
Standard provider: NumPy. A state is a flat array of 2**bits amplitudes; bit 0 is the most significant.
```

| Name | Notes |
|---|---|
| `matrix(M)` | A gate matrix as a complex array. |
| `initial(nbits)` | The all-zero state. |
| `apply(s, M, targets, controls, nbits)` | Apply M to the target bits wherever every control bit is 1. Changes s in place and returns it. |
| `copy(s)` | A copy of the state. |
| `scale(s, f)` | The state times a number. |
| `add(a, b)` | Sum of two states. |
| `array(s)` | The state as an array. |

#### `backends/quimb_.py`

```text
quimb provider: the state as a matrix product state. Large circuits work while entanglement stays low.
```

| Name | Notes |
|---|---|
| `sample(psi, shots, seed, chunk)` | Bits of a matrix product state, one row per shot. quimb draws one shot at a time, about 30 ms each on 100 qubits, so all shots are walked along the chain together here. |
| `run(circuit, matrices, noise, shots, seed, observables, options)` | Runs a circuit as a matrix product state and samples it, reporting any compression. |

#### `backends/qutip_.py`

```text
QuTiP provider: the state is a Qobj ket and every gate a Qobj operator. Mainly a second opinion.
```

| Name | Notes |
|---|---|
| `initial(nbits)` | The all-zero state. |
| `apply(s, M, targets, controls, nbits)` | Applies a gate, with controls, as a QuTiP operator. |
| `copy(s)` | A copy of the state. |
| `scale(s, f)` | The state times a number. |
| `add(a, b)` | Sum of two states. |
| `array(s)` | The state as a NumPy array. |

#### `backends/sequence_worker.py`

```text
Runs inside the SeQUeNCe environment: two network nodes joined by optical fibre.
```

| Name | Notes |
|---|---|
| `_detect(rate_mhz, mean_photons, length_m, attenuation_db_m, efficiency, dark, pulses, seed)` | A source, a lossy fibre and a detector, event by event. Returns (clicks, arrival delay in ns). |
| `link(rate_mhz, mean_photons, distance_km, attenuation_db_km, efficiency, dark, pulses, seed)` | Detection rate and delay of a two-node fibre link. |
| `bb84(rate_mhz, mean_photons, distance_km, attenuation_db_km, efficiency, dark, polarization_fidelity, key_bits, keys, seed)` | SeQUeNCe's BB84 protocol between two key-distribution nodes. |

#### `backends/stim_.py`

```text
Stim provider: Clifford circuits with Pauli noise, up to thousands of qubits, by sampling.
```

| Name | Notes |
|---|---|
| `_turns(angle, unit)` | angle / unit if it is a whole number, else None. |
| `_names(op, params)` | [(stim instruction, qubits)] equal to the gate up to a global phase, or None if it is not Clifford. |
| `translate(circuit, params, noise)` | (stim.Circuit, {classical bit: measurement record index}, readout rate) or raises ValueError. |
| `run(circuit, params, noise, shots, seed, observables, options)` | Samples a Clifford circuit with noise; exact expectation values when noiseless. |

#### `backends/sympy_.py`

```text
SymPy provider: exact amplitudes and symbols. A state is {basis index: non-zero expression}.

Exact arithmetic is far slower than NumPy, so this is for small systems.
```

| Name | Notes |
|---|---|
| `_exact(v)` | Keeps a matrix entry exact. |
| `matrix(M)` | A gate matrix with exact entries. |
| `conjugate(M)` | Complex conjugate of a matrix. |
| `initial(nbits)` | The all-zero state as a dictionary of amplitudes. |
| `apply(s, M, targets, controls, nbits)` | Applies a gate, with controls, to the non-zero amplitudes. |
| `_tidy(s)` | Expands amplitudes and drops zeros. |
| `copy(s)` | A copy of the state. |
| `scale(s, f)` | The state times a number. |
| `add(a, b)` | Sum of two states. |
| `probabilities(s, n, density)` | {basis index: probability} of the qubits in the computational basis. |
| `density_entries(s, n, density)` | {(row, column): value} of the density matrix. |
| `reduced(s, q, n, density)` | The exact state of one qubit. |
| `expectation(s, paulis, n, density)` | <P> for [(qubit, 2x2 exact matrix)]. |
| `show(v)` | Readable form and number, if it has one, of an exact value. |

#### `backends/worker.py`

```text
Julia and Finesse run in their own processes: one JSON request per line in, one JSON reply per line out.
```

| Name | Notes |
|---|---|
| `ready(name)` | True once setup_extras.py has finished for this extra. |
| `julia_environment()` | Keeps Julia, its packages and its project inside this folder. |
| `finesse_environment()` | Environment variables for the Finesse process. |
| `pack(a)` | An array as JSON text for another process. |
| `unpack(d)` | The array back from that text. |
| `class Worker` | A helper process (Julia, Finesse or SeQUeNCe) that answers one request at a time. |
| `Worker.stop()` | Ends the process. |
| `Worker.call()` | Starts it if needed, sends a request and returns the reply. |
| `serve(start)` | The loop inside a helper process. start() loads the library and returns the request handler. Anything else printed there goes to the error stream. |

### Model builder

#### `tools/build_models.py`

```text
Part models for the bench and for static/prototype.html. Run:  blender -b --factory-startup -P tools/build_models.py

Millimetres, z up, light along +x. Writes static/models.bin (the bench: each head centred on the beam, the stand on
the table) and static/prototype-parts.bin (whole parts with their stands and cables).
Format: uint32 header length, JSON header, then float32 / uint32 arrays.
```

| Name | Notes |
|---|---|
| `link(o)` | Adds an object to the Blender scene. |
| `solid(verts, faces)` | A clean mesh from vertices and faces. |
| `lathe(profile, n, closed, knurl)` | Turn (r, z) points about z. A solid starts and ends at r = 0; a ring is closed. knurl = radius from which to flute. |
| `prism(points, depth)` | An outline extruded to a depth. |
| `box(a, b, c)` | A box. |
| `disc(r, h, ch, n, knurl)` | A cylinder with chamfered rims. |
| `ring(ro, ri, h, ch, n)` | A ring with chamfered edges. |
| `cutter(o, loc, axis)` | Places a hidden shape used to cut holes. |
| `put(o, mat, loc, axis, bevel, holes, lines, strokes, tag, turn)` | Places a piece: material, position, bevel, holes, and whether it is drawn in lines. |
| `cyl_strokes(r, h)` | Four lines along a cylinder for the drawing. |
| `rod(r, h, mat, loc, axis, ch)` | A solid cylinder piece. |
| `screw(loc, axis, r, mat)` | Socket-head cap screw on a washer. The head is separate so it can spin home. |
| `mathutils_euler(e)` | A Blender rotation. |
| `knob(loc, axis, r, h, mat)` | Knurled adjuster knob with a hex socket in its end. |
| `thread(r, length, mat, loc, axis, pitch)` | A threaded screw shaft. |
| `tube(points, r, mat, smooth, tag)` | A cable or spring through the points. |
| `spring(y, z, x0, x1, r, turns)` | A coil spring. |
| `text(body, size, loc, mat, turn, spacing)` | Raised lettering. |
| `post_holder(x, y, top, z0)` | Post holder with a thumb screw, and the polished post up to z = top. |
| `stand(top)` | Clamping fork on the table, then the holder and post. |
| `laser_head(rating)` | The laser body: housing, end caps, vents, rating plate, warning label and lamp. |
| `laser()` | The laser on its base and two post holders. |
| `splitter()` | The beam splitter cube on its stand. |
| `splitter_head(at, yaw)` | at: where the clamp column stands; yaw: which way its arm lies. |
| `mirror()` | The mirror mount on its stand. |
| `mirror_head(label)` | The kinematic mirror mount with plates, springs, adjusters and knobs. |
| `detector_head(name, kind)` | The detector body with threaded nose, connector and lamp. |
| `detector(name)` | A detector with its cable and stand. |
| `pack(kind, values)` | Appends numbers to the model file's data. |
| `mesh_of(o, graph)` | The mesh after modifiers. |
| `feature_lines(p)` | The drawing: edges of the shape before its bevel, plus any extra strokes. |
| `triangles(p, origin)` | Triangles with normals of a piece. |
| `export(shift)` | The pieces built so far, with `shift` as the new origin. |
| `save(filename, models)` | Build each (name, maker, origin) and write them to static/filename. |

### Third party

#### `third_party/needalight/__init__.py`

```text
SPDC routines from NeedALight (https://github.com/polyquantique/needalight), Apache-2.0, see LICENSE.
Two files copied unchanged except for one import line in spdc.py.
```

#### `third_party/needalight/spdc.py`

```text
Functions to produce JSA/moments for SPDC with variable domain configs 
```

| Name | Notes |
|---|---|
| `Prop_precal(vs, vi, vp, dz, w, pump, n)` | Generate Heisenberg propagator for given values and pump pulse assuming linear dispersion and precalculates all products of n=4 domain configurations Args -------- vs (float): signal velocity vi (float): idler velocity vp (float): pump velovity dz (float): length of crystal slice w (array): vector of frequency values pump (function): fuctional form of pump pulse (normalized to Np) n (int): number of segments we wish to precalculate Returns -------- prod (array): Heisenberg propagator for all possible orientations of n-segments P (array): Heisenberg propagator g(z)=1 N (array): Heisenberg propagator g(z)=-1 |
| `Total_prop(domain, prod, P, N)` | Heisenberg Propagator for aperiodically polled domain, assuming linear dispersion Args -------- domain (array): vector of +/-1's representing sgn of potential P (array): Heisenberg propagator for segment dz with g(z)=1 N (array): Heisenberg propagator for segment dz with g(z)=-1 Returns -------- T (array): Heisenberg propagator over poled crystal |
| `JSA(K, dk)` | Given a total Heisenberg propagator generates the JSA as well as any relevant moment matrix and value Args -------- T (array): Total Heisenberg propagator dk (float): discretization stepsize Returns -------- J (array): Joint spectral amplitude Ns (float): Number of signal photons Schmidt (float): Schmidt number M (array): M moment matrix Nums (array): Signal number matrix Numi (array): Idler number matrix |
| `SPulsed_lin(vs, vi, vp, pump, domain, dz, l, w, rmv)` | Heisenberg propagator, joint spectral amplitude, 2nd order moments, and other values for pulsed SPDC assuming linear dispersion Args -------- vs (float): signal velocity vi (float): idler velocity vp (float): pump velocity pump (function): fuctional form of pump pulse (normalized to Np) domain (array): vector of +/-1's representing sgn of potential dz (float): poling/size of domain slices l (float): length of nonlinear crystal w (vector): array of frequencies rmv (string): option to choose whether or not we remove free-propagating phases. Returns -------- T (array): Heisenberg propagator (free-phaseless) J (array): Joint spectral amplitude Ns (float): Number of signal photons Schmidt (float): Schmidt number (K) M (array): M moment matrix Nums (array): Signal number matrix Numi (array): Idler number matrix |
| `SXPM_prop(vs, vi, vp, y, spm, xpms, xpmi, beta, density, domain, w)` | Generate Full Heisenberg propagator including SPM and XPM for an unpoled crystal. Args -------- Np (int): Pump photon number vs (float): signal velocity vi (float): idler velocity vp (float): pump velovity y (float): squeezing interaction strength spm (float): pump self-phase modulation strength xpms (float): signal cross-phase modulation strength xpmi (float): idler cross-phase modulation strength beta (function): fuctional form of pump pulse at z0(normalized to Np) density (function): Fourier transform of the energy density w (array): vector of frequency values Returns -------- P (array): Full Heisenberg propagator |
| `SPulsed_arb(ks, ki, kp_w, gamma, w, z_list, domain, Lambda_w)` | Heisenberg propagator, joint spectral amplitude, 2nd order moments, and other values for pulsed SPDC with arbitrary dispersion Args -------- ks (array): signal dispersion relation ki (array): idler dispersion relation kp_w (array): pump dispersion matrix kp(w+w') needed in the exponential w (array): vector of frequencies gamma (float): interaction strength parameter z_list (array): discretized interaction region domain (array): poling configuration Lambda_w (function): Pump envelope in function infrequency space Returns -------- T (array): Heisenberg propagator (free-phaseless) J (array): Joint spectral amplitude Ns (float): Number of signal photons Schmidt (float): Schmidt number (K) M (array): M moment matrix Nums (array): Signal number matrix Numi (array): Idler number matrix |
| `FtS(domain, pump, z_list, k)` | Generates the fourier transform evaluated at (k,t) of the product of the domain configuration and pump pulse as functions of (z,t) via looping over k. Args -------- domain (array): array of +/- 1's characterizing the domain configuration pump (function): functional form of pump pulse as a function of (t,z) normalized to Np z_list (array): list of position values, taken at center point, of crystal positions k (array): array momentum values Returns -------- S (array): matrix for a specific time 't' |
| `Total_propK(domain, pump, z_list, k, t, ws, wi)` | Generates the total Heisenberg propagator Args -------- domain (array): array of +/- 1's characterizing the domain configuration pump (array): array of pump pulse as a function of (t,z) normalized to Np z_list (array): list of position values, taken at center point, where nonlinearity exists k (array): array of momentum values ws (array): dispersion relation for signal photons (function of momenta) wi (array): dispersion relation for idler photon (function of momenta) Returns -------- K (array): total Heisenberg propagator at final time |
| `Scw(ks, ki, gamma, L)` | Generates the Heisenberg propagator, joint spectral amplitude, and 2nd order moments in the continous-wave limit and in matrix form Args -------- ks (array): vector of dispersion relation for signal to any order ki (array): vector of dispersion relation for idler to any order gamma (float): interaction strength L (float): crystal length Returns -------- K (array): Heisenberg Propagator in matrix form J (array): Joint spectral amplitude M (array): M moment matrix Nums (array): Signal number matrix Numi (array): Idler number matrix |
| `Scw_dist(ks, ki, kappaS, kappaI, gamma, z, L)` | Generates 2nd order moments after passing through a distributed loss nonlinear region in the continuous-wave regime. Args -------- ks (array): vector of signal dispersion relation centered at 0 ki (array): vector of idler dispersion relation centered at 0 kappaS (array): vector of absorption/loss parameters for signal kappaI (array): vector of absorption/loss parameters for signal gamma (float): interaction strength parameter z (array): vector of position values, taken from 0 to L L (float): length of the nonlinear region Returns -------- Ns_f (array): signal number vector after the lossy-nonlinear region Ni_f (array): idler number vector after the lossy-nonlinear region M_f (array): signal/idler correlation vector after the lossy-nonlinear region N_b (array): vector of the bare contribution to the number moment M_b (array): vector of the bare contribution to the s/i correlation moment |

#### `third_party/needalight/utils.py`

```text
Utility functions
```

| Name | Notes |
|---|---|
| `blocks(T)` | Given a (2n x 2n) matrix, outputs the four (n x n) blocks Args -------- T (array): Even square matrix Returns -------- Tss (array): Top left (n x n) block Tsi (array): Top right (n x n) block Tiss (array): Bottom left (n x n) block Tiis (array): Bottom right (n x n) block |
| `phases(T, ks, ki, l)` | Removes free propagation phases from Heisenberg Propagator. Assumes nonlinear region from z=-l/2 to z=l/2 Args: T (array): Full Heisenberg Propagator ks (float): signal dispersion ki (float): idler dispersion l (float): total length of crystal Returns: U (array): Heisenberg Propagator w/o free propagation phases |
| `symplectic_prop(T)` | Given a full Heisenberg propagator, generates a symplectic propagator in the xxpp basis Args: T (array): Heisenberg propagator Returns: array: Symplectic propagator in the xxpp basis. |
| `cov_mat(Nums, Numi, M)` | Constructs the covariance matrix in the 'xxpp' basis from the second order moments Args: Nums (array): signal photon number matrix Numi (array): idler photon number matrix M (array): phase-sensitive moment Returns: V (array): Covariance matrix |
| `Update_bs(ks, ki, eta_s, eta_i, Ns, Ni, M)` | Modifies 2nd order moment matrices to account for presence of both additional dispersion and absorption via a beamsplitter interaction Args -------- ks (array): vector of additional dispersion for signal ki (array): vector of additional dispersion for idler eta_s (array): vector of absorption/loss parameter for signal eta_i (array): vector of absorption/loss parameter for idler Ns (array): signal number matrix before dispersive/absorptive region Ni (array): idler number matrix before dispersive/absorptive region M (array): signal/idler correlation matrix before dispersive/absorptive region Returns -------- Ns_f (array): signal number matrix after dispersive/absorptive region Ni_f (array): idler number matrix after dispersive/absorptive region M_f (array): signal/idler correlation matrix after dispersive/absorptive region |
| `Update_spdc(U, Ns, Ni, M)` | Modifies 2nd order moment matrices to account for a pass in a nonlinear region subjected to spdc interaction Args -------- U (array): Heisenberg propagator Ns (array): signal number matrix before the nonlinear region Ni (array): idler number matrix before the nonlinear region M (array): signal/idler correlation matrix before the nonlinear region Returns -------- Ns_f (array,array): signal number matrix after the nonlinear region Ni_f (array,array): idler number matrix after the nonlinear region M_f (array,array): signal/idler correlation matrix after the nonlinear region |

## 12. Libraries, tools, tests and files

### 12.1 Browser libraries (stored in `static/vendor`)

| Library | Version | Licence | Used for |
|---|---|---|---|
| Three.js, with OrbitControls, TransformControls, RoomEnvironment | r188 | MIT | 3D view |
| KaTeX | 0.19.2 | MIT | Equations |

### 12.2 Python libraries asked for (`requirements.in`)

| Library | Locked version | Used for |
|---|---|---|
| numpy | 2.5.5 | Arrays and linear algebra |
| scipy | 1.18.1 | Numerical routines |
| numba | 0.68.1 | Compiled loops |
| sympy | 1.14.0 | Symbols and exact values |
| stim | 1.16.0 | Clifford circuits |
| quimb | 1.16.0 | Tensor networks |
| qutip | 5.4.0 | Second opinion |
| deepquantum | 4.5.0 | Circuits on PyTorch |
| pytest | 9.2.0 | Tests |
| spdcalc-py | 1.0.1 | Pair-source checks |
| diffractio | 2.0.0 | Diffraction checks |
| poppy | 1.2.1 | Diffraction checks |
| pyMMF | 0.6 | Fibre modes |
| juliacall | 0.9.37 | Bridge to Julia |
| thewalrus | 0.22.0 | Referee for photon statistics |

Python 3.12. `requirements.txt` locks 72 packages: astropy 8.0.3, astropy-iers-data 0.2026.12.21.0.35.56, autoray 0.11.0, bayesian-optimization 1.5.1, click 8.5.1, cloudpickle 3.1.3, colorama 0.4.6, contourpy 1.4.0, cotengra 0.8.4, cycler 0.12.1, cytoolz 1.2.0, dask 2026.11.0, deepquantum 4.5.0, diffractio 2.0.0, dill 0.4.1, filelock 4.7.0, fonttools 4.69.1, fsspec 2026.9.0, iniconfig 2.3.1, jinja2 3.1.6, joblib 1.6.0, juliacall 0.9.37, juliapkg 0.1.28, kiwisolver 1.5.1, llvmlite 0.50.0, locket 1.0.0, markupsafe 3.0.4, matplotlib 3.11.2, mpmath 1.3.0, narwhals 2.31.0, networkx 3.7, numba 0.68.1, numexpr 2.14.2, numpy 2.5.5, packaging 26.4, partd 1.4.2, pillow 13.0.0, plotly 7.3.0, pluggy 1.7.0, poppy 1.2.1, psutil 7.2.2, py-pol 1.3.0, pyerfa 2.0.1.5, pygments 2.21.1, pylatexenc 2.11, pymmf 0.6, pyparsing 3.3.4, pytest 9.2.0, python-dateutil 4.0.0, pyyaml 6.0.5, qiskit 2.6.3, quimb 1.16.0, qutip 5.4.0, rustworkx 0.18.1, scikit-learn 1.10.0, scipy 1.18.1, semver 3.2.2, setuptools 84.2.1, spdcalc-py 1.0.1, stevedore 5.10.0, stim 1.16.0, svgwrite 1.4.3, sympy 1.14.0, thewalrus 0.22.0, threadpoolctl 3.8.0, tomli 2.5.0, tomlkit 0.15.3, toolz 1.2.0, torch 2.16.0, tqdm 4.70.2, typing-extensions 4.16.0, tzdata 2026.6.

### 12.3 Optional tools

| Tool | Where | Size | For |
|---|---|---|---|
| Julia with Yao.jl and QuantumToolbox.jl | inside the project folder | about 2.7 GB | Julia bundle |
| Finesse 3.0.3 through micromamba | inside the project folder | about 1.9 GB | Cavity check |
| SeQUeNCe 1.3.1 | inside the project folder | about 0.5 GB | Network link |

### 12.4 Used to build it

Blender 5.3 (part models), Python `uv` (environment), the anatomy skill (installed at `~/.claude/skills/anatomy`, MIT).

### 12.5 Tests

Run `.venv\Scripts\python -m pytest`. The last full run passed 239 tests in about 4.5 minutes; the one added since (the model file) passed on its own. The browser code has no automatic tests beyond the check of the model file.

| File | About | Checks |
|---|---|---|
| `tests/test_bench_backends.py` | The bench engine: swappable solvers, formulas and real / ideal mode. | numba solve equals numpy; fast bundle agrees with standard; formula equals engine; cavity formula is airy; ideal mode removes imperfections; ideal mode forgives small misalignment; ideal fibre keeps delay and loses nothing; bad mode and bundle are refused; every experiment runs in ideal mode |
| `tests/test_circuits.py` | Circuits with known answers, and every provider against NumPy. | bell; teleportation; grover finds the marked item; exact results and symbols; provider matches numpy on random circuits; sympy matches numpy; noise and real ideal; mid circuit readout error and reset; stim and quimb agree with numpy; large circuits go to the right provider; verify switch; openqasm round trip; broken circuits are refused; expressions cannot run code; many shots from a matrix product state; oversized input is refused |
| `tests/test_detection.py` | Detector imperfections, event tags, the processing chain and the analyses. | gating and afterpulsing change rates as expected; homodyne electronic noise and spectrometer resolution; camera exposure has shot and read noise; counted events agree with the computed rates; pulsed events reproduce hong ou mandel; chain blocks; visibility fit; chsh violation from counts; tomography from counts and e91; intercept and resend on bb84 gives a quarter errors; ghz mermin from counts; network link agrees with the bench |
| `tests/test_entangled.py` | Entangled states on real benches: ideal sources, states made with optics, feed-forward. | teleportation is perfect on the outcomes linear optics identifies; feed forward warns when the light is too fast; noon made from two single photons; noon fringes are n times finer; joint covariance of split squeezed light; cluster nullifiers are as quiet as the squeezing; ideal ghz reaches mermin four; w state is recognised; two pairs fused on a polarising splitter make a four photon ghz state; single photon in two paths is a pure path qubit; unbalanced paths make a time bin qubit; maximum likelihood recovers a known state |
| `tests/test_fock.py` | The photon-statistics core against textbook results and The Walrus. | permanent and hafnian against the walrus; thermal and coherent light; two mode squeezed vacuum counts pairs; marginal g2 of k schmidt modes is one plus one over k; squeezed vacuum with loss; random gaussian interferometer against the walrus; photon number states are permanents; hong ou mandel; photons interfering with laser and squeezed light; mean counts |
| `tests/test_julia.py` | The Julia bundle must give the standard bundle's answers. Skipped until setup_extras.py julia has run. | gates of every shape match numpy; noisy circuit with a measurement; bench; state second opinion |
| `tests/test_models.py` | The part models the bench loads (static/models.bin, built by tools/build_models.py). | models file holds every part the bench asks for |
| `tests/test_modes.py` | Higher beam modes, orbital angular momentum and multimode fibre, against analytic overlaps. | modes are orthonormal and the angular momentum is whole; spiral plate puts quarter pi into the first ring; ring beam has a dark centre and its charge; converter turns a diagonal two lobe beam into a ring; sorter and mirrors; q plate turns circular polarisation into a vortex; iris loses the gaussian formula and reports what the modes miss; single and multimode fibre; cavity finds its own mode; higher mode resonance is shifted by the gouy phase; pairs keep the pumps angular momentum; cavity mode agrees with finesse; offset fibre coupling matches the gaussian formula |
| `tests/test_physics.py` | Checks the engine against results known in closed form. Run: python -m pytest tests/test_physics.py | malus; waveplates; isolator is one way; mach zehnder unitary and visible; eraser; misalignment kills fringes; coherence length; fabry perot; pair rates; hom dip; hom of consecutive photons; antibunching; thermal bunching; heralded g2; bell bbo; bell sagnac; franson; fibre delay; squeezing; single pass squeezing is pure; double slit; fibre coupling; bad input |
| `tests/test_precision.py` | The Precision bundle's second opinions must agree with the app, or with each other. | slit pattern matches diffractio; iris diffraction from poppy; fibre and crystal; cavity matches finesse |
| `tests/test_pulsed.py` | The pulse solver on real benches, against results that are known. | pulsed laser counts are poissonian; pulsed pairs carry the brightness; heralded photon is antibunched; hong ou mandel on the bench; noon fringes are twice as fine; takagi factorises with equal values; high gain matches weak pumping and grows faster; pulses in time are a period apart; phase matching from the crystal; brightness from the nonlinear coefficient; pulse broadens in fibre by the textbook formula; schmidt number of a gaussian joint spectrum; interference of two heralded photons equals their purity; unheralded arm of a pair source is bunched by its schmidt number; five fold coincidences and number states; tomography works on a pulsed pair source; phase matching agrees with spdcalc |
| `tests/test_realism.py` | Coatings, ghost reflections, hazard warnings, part presets and the lab clock. | quarter wave stack matches its formula; stack without films is fresnel and conserves energy; metal mirror turns diagonal light elliptical; uncoated plate reflects like a cavity; splitter coating depends on colour; hazards are warned in real mode only; part presets are within the catalogue; the lab clock wanders and a lock holds it |
| `tests/test_reference.py` | Every built-in experiment must give the results saved before the engine was changed. Re-save (only when a change in the physics is intended): python tests/test_reference.py | unchanged |
| `tests/test_server.py` | The server answers its own pages and refuses everyone else. | own pages are served; others are refused; mistakes get a message; refusal reaches a large request |
| `tests/test_states.py` | States read off the bench, checked against states that are known. | laser polarisation is pure and as set; bell source gives phi plus; polarisers fix the state; fock matrix against qutip; squeezed light at the homodyne detector; wrong choices are explained |
| `tests/test_theory.py` | Theory mode against textbook formulas and against the numeric engine with ideal parts. | same shares of light as the ideal engine; mach zehnder fringe; hong ou mandel and bell; cavity is the airy formula; squeezed quadrature; real parts do not change theory and theory runs ideal; model view and refusal to invent one; circuit bell state; server route |

`tests/reference.json.gz` holds saved results of every experiment. After an intended physics change, save them again with `python tests\test_reference.py`.

### 12.6 Files

| Path | What |
|---|---|
| `optics.py`, `coatings.py`, `presets.py`, `server.py` | Parts, coatings, experiments, web server |
| `engine/`, `circuits/`, `backends/` | Physics, circuits, library providers |
| `static/` | The pages, scripts, styles, models and browser libraries |
| `tools/build_models.py` | Blender script for the models |
| `third_party/needalight/` | NeedALight's SPDC routines (Apache-2.0) |
| `tests/`, `pytest.ini` | Tests |
| `requirements.in`, `requirements.txt`, `setup_extras.py`, `start.bat` | Install and start |
| `.claude/launch.json` | Preview-server setting for Claude |
| `README.md`, `PLAN.md`, `PHYSICS_PLAN.md`, `THEORY_PLAN.md`, `UI_PLAN.md`, `LIBRARIES.md`, `HANDBOOK.md` | Documents |

## 13. Limits and open items

The limits of the physics are listed in appendix A under "Limits". Beyond those:

- The interface rewrite, in-app documentation, expandable table and desktop app are not built.
- Only five part types have detailed models.
- How smooth the 3D view is on your screen has not been measured.
- Circuits near 26 qubits have not been tested.
- All work since version 1 is uncommitted.

## 14. Appendices: the project documents, unchanged

Headings are moved down two levels. Older documents describe the state on their own date; where they differ from the sections above, the sections above are right.

## Appendix A: README.md

### QuantumLab

A 3D optical table for quantum-optics experiments, and a quantum-circuit editor. Python does the physics, the browser shows it.

#### Run

Double-click `start.bat` (or run `.\start.bat`). It opens http://127.0.0.1:8765. It needs Python 3.12 or [uv](https://docs.astral.sh/uv/). The first run downloads the libraries into `.venv` (about 1.2 GB on disk; PyTorch is the largest).

Three tools are optional. Each goes into its own folder inside the project:

```powershell
.venv\Scripts\python setup_extras.py julia finesse sequence
```

`julia` (about 2.7 GB) is needed for the Julia bundle, `finesse` (about 1.9 GB) for the Precision bundle's cavity check, `sequence` (about 0.5 GB) for the two-node network link.

#### Optical bench

- Pick a ready-made experiment at the top, or press **New** and click components from the left onto the table.
- To connect a fibre, click a brass port, then the port it goes to.
- Select a part to change its settings. Drag to move it. `R` turns, `W`/`E` switch move/rotate, `D` duplicates, `Del` deletes, `F` fits the view, `L` toggles room lights (the beams glow with them off).
- A new part draws itself in lines and then turns solid. **Animate** switches that off; it starts off if the system asks for less motion.
- **Counts** shows detector rates and coincidences, **Timing** the start-stop histogram, **Sweep** steps one setting and plots the result, **Bell test** measures the CHSH value.
- **State** reads a state vector and density matrix from the bench. For photon polarisation (1 to 3 single-photon detectors) it turns a virtual analyser in front of them and reconstructs the state from the counts, as in a laboratory. For a homodyne detector it steps the oscillator phase and gives the photon-number density matrix.
- **Results** shows the joint spectrum of each pair crystal (pulsed pump), photon-number bars for up to three detectors, beam-mode content and cavity modes (tick **Compute beam modes**), and cluster-state nullifiers for two or more homodyne detectors.
- **Processing** builds a chain over recorded click times (delay, time gate, coincidence, herald, veto, histogram, count), saves the times as CSV, runs analyses (fringe visibility, Bell, Mermin, tomography, BB84, E91) and the network link.
- **Lab clock** lets drift and vibration move mirrors and fibres over time, and can lock one mirror to a fringe.
- Lasers, mirrors, the beam splitter and the single-photon detector have a **Typical part** list. These are typical catalogue values, not any maker's datasheet.
- **Checks** (Precision bundle) shows parts of the bench worked out a second time by another library.
- Select a detector or power meter and press **Show the formula** for the light path from a laser or single-photon source, in symbols.
- **Save** / **Open** store a setup as a JSON file.

#### Circuits

Open **Circuits** at the top. Pick a gate, then click the wires: control first, then target. Click a gate to edit it. With the keyboard, tab to the circuit, move with the arrows and press Enter.

- Gates, custom unitaries (in the **Code** tab), measurement, gates conditioned on a measured bit, reset and noise channels.
- Results: probabilities, sampled counts, state vector, Bloch vectors, density matrix, expectation values.
- **Code** reads and writes JSON and OpenQASM 2 (without custom gate definitions).
- Angles can be expressions such as `pi/4` or names such as `theta`.

From Python: `from circuits import run; run.simulate({"circuit": {...}, "settings": {...}})`.

#### Real and ideal

The **Real / Ideal** switch works on both pages.

- **Bench:** ideal mode removes losses, leakage, linewidth, dark counts, jitter, dead time, fibre loss and dispersion, and clipping, and forgives misalignment up to 1 mm and 1 mrad. Your values are kept. Any single part can be set to stay real or ideal. **Sweep → Compare real and ideal** draws both curves.
- **Circuits:** real mode applies the gate errors, T1, T2 and readout error you enter. Ideal mode drops them and ignores noise operations.

#### Theory mode and equations

**Theory** is the third position of the switch on the bench. The layout only says what connects to what; every part is ideal, and the **Equations** panel writes the experiment as a textbook would: each part's operator rule, the state after it, detection probabilities as formulas, and a plot against any angle, phase or coefficient. Click a step to select its part.

The **Equations** button shows the same panel in Real and Ideal modes, with the engine's own matrices and amplitudes, and the Theory value beside each detector. On the circuit page it shows each gate's matrix and the state after it (up to 6 qubits and 60 operations).

- Books differ by phases. The conventions used are printed at the top of the panel and match the engine.
- Lenses, irises, plates and collimators are the identity; fibres have no birefringence or loss. The panel says so.
- Pairs are written as the one-pair part of the state, given that a pair was made. Squeezed light has a free parameter s.
- Cylindrical lenses, mode converters and non-vortex SLM patterns have no textbook model and are the identity.
- Very long formulas are not written out; their value is still given. The Sagnac source takes about 25 s.
- Pair, thermal and doubled light have no step-by-step state in Real and Ideal modes.

#### Bundles and Verify

The **?** button beside the bundle list shows what each bundle uses for each job.

| Bundle | Optical bench | Circuits |
|---|---|---|
| Standard | NumPy | NumPy, up to 26 qubits (12 with noise) |
| Fast | Numba | Numba; beyond its limit Stim (Clifford gates) or quimb (weak entanglement), up to 2000 qubits |
| Precision | NumPy, plus the checks below | NumPy |
| Exact | NumPy, with SymPy formulas | SymPy, up to 16 qubits (6 with noise), exact values and symbols |
| Julia | Julia's linear solver; QuantumToolbox.jl checks states | Yao.jl, up to 22 qubits (10 with noise). The first run takes about 15 s to start Julia |

**Verify** computes the same thing again with a second library and shows the difference. It checks a result; it does not make it more precise. QuTiP and DeepQuantum are also available from Python with `"engine": "qutip"` or `"deepquantum"`.

The **Precision** checks do not change the bench's numbers. They put another result beside them, and some are expected to differ:

| Part | Library | What it shows |
|---|---|---|
| Slits | diffractio | The diffraction pattern |
| Irises | POPPY | The light on the detector with diffraction. The bench itself only clips the beam, so these differ |
| Fibres | pyMMF | Guided modes, effective index, mode field diameter, for an assumed step-index fibre |
| Pair crystals | SPDCalc, NeedALight | Poling period or cut angle, emission bandwidth, best heralded-photon purity (type II only) |
| Two-mirror cavities | Finesse 3 | Free spectral range, linewidth, peak transmission, waist |

diffractio and Finesse are GPL-3 licensed. That matters if you ever distribute QuantumLab. NeedALight's routines are copied into `third_party/` under Apache-2.0.

#### What the bench simulates

- Every beam is traced in 3D as a Gaussian beam, so misalignment, lenses, apertures and fibre coupling matter.
- The whole optical network is solved at each frequency, so cavities and loops are exact, not counted round trip by round trip.
- **Continuous light:** pair crystals produce Gaussian (squeezed) states, single-photon emitters use photon wavefunctions.
- **Pulsed light:** pulsed lasers, photon-number sources, NOON, Bell, GHZ and W sources. Pair crystals have a joint spectrum (with phase matching computed from the crystal if asked), a Schmidt number and high gain. Pockels cells can switch on earlier detector clicks.
- **Beam modes:** Hermite-Gauss and Laguerre-Gauss laser modes, spiral plate, light modulator, q-plate, cylindrical lens, mode converter and sorter, multimode fibre, cavities with their own mode.
- **Detectors:** efficiency, dark counts, jitter and its tail, dead time, afterpulses, gating, camera noise, spectrometer resolution, homodyne dark-noise clearance. Click times can be recorded and processed.
- **Real-lab effects** (real mode): mirror coatings against wavelength and polarisation, uncoated-face reflections, drift and vibration, and warnings for clipping, damage and light returning into a laser.
- Material dispersion uses published Sellmeier equations. Metal mirror indices are approximate.

#### Limits

This is a model, not your lab or your quantum processor. Do not use it to predict absolute numbers for real hardware without calibrating.

- **Pulsed:** the time grid and the number of Schmidt modes are capped (320 points, 48 modes), so very broad or very correlated spectra lose some detail. Recorded click times place each detector's arrival inside a period independently. At most 3 switching Pockels cells, with no photon-number output.
- **Continuous light:** recorded coincidences of three or more detectors are approximate. Normal runs give every pass round a cavity the incoming beam's shape and warn when that matters.
- **Beam modes:** lasers and single-photon sources only, paraxial, no coincidences. A pair crystal only reports the angular momentum of its pairs at the crystal (thin crystal, equal wavelengths). A multimode fibre mixes the computed modes at random; it is not a solved fibre. Light in modes above the chosen order is dropped and the fraction is shown. Cavity modes are found for simple single loops.
- **Lab effects:** the lab clock takes settled readings one after another, and the lock has no photodiode noise. Coatings apply to plain mirrors, not cavity mirrors. Reflections inside an uncoated plate ignore their sideways shift. The damage check uses an upper bound on the power.
- **Network link:** it takes the numbers you enter; it does not read them from the bench.
- Cluster nullifiers are checked on constructed data, not yet on a bench built to make a cluster state.
- Pair brightness and component losses are numbers you set, unless you ask for brightness from the nonlinear coefficient. Frequency doubling assumes perfect phase matching.
- Coincidences of 2 to 8 detectors for pulsed light, 2 to 4 for continuous light; for 3 or more continuous, the window must be longer than the photon coherence time.
- Formulas work for one source and one detector, with loops of at most 8 beam segments.
- The **State** tab covers the polarisation, path or time bin of up to 4 photons, or one Gaussian homodyne mode.
- In noisy circuits only the qubits a gate touches decay; idle qubits do not. A 26-qubit circuit needs a few gigabytes of memory. That size has not been tested.
- No atoms and no Kerr effect.

[PHYSICS_PLAN.md](PHYSICS_PLAN.md) is the plan these follow; [UI_PLAN.md](UI_PLAN.md) is the new interface, on hold.

#### Check the physics

```powershell
.venv\Scripts\python -m pytest
```

Compares the bench with closed-form results (Malus, Fabry–Pérot, Hong–Ou–Mandel, Bell, Franson, squeezing and others) and with saved results of every experiment, and each circuit library with NumPy. Tests that need Julia, Finesse or SeQUeNCe are skipped until `setup_extras.py` has run. After an intended physics change, save the results again with `.venv\Scripts\python tests\test_reference.py`.

#### Files

| Path | What |
|---|---|
| `optics.py`, `engine/` | Bench components and physics; `engine/theory.py` writes the equations |
| `circuits/` | Circuit format and runner |
| `backends/` | One module per library; Julia, Finesse and SeQUeNCe run as helper processes |
| `coatings.py` | Mirror coatings |
| `setup_extras.py` | Installs Julia, Finesse and SeQUeNCe |
| `third_party/` | NeedALight's SPDC routines |
| `presets.py`, `server.py` | Experiments, local web server |
| `static/` | The two pages (Three.js and KaTeX are included, so they work offline) |
| `tools/build_models.py` | Blender script for the part models (laser, mirror, beam splitter cube, photon detector, power meter); writes `static/models.bin` |
| `requirements.in`, `requirements.txt` | Libraries, and the locked versions |

## Appendix B: UI_PLAN.md

### QuantumLab: plan for the new interface and documentation

Status, 26 December 2026, second version: **plan only, nothing here is built.** It replaces section 9 ("Interface and experience") of [PLAN.md](PLAN.md). The physics it was waiting for (phases 3 to 7 and Theory mode) is now built.

#### 1. Short version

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

#### 2. What is wrong with today's screen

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

#### 3. Principles

1. **The bench is the screen.** Panels sit around it, collapse, and can be resized.
2. **Colour belongs to light.** Beams are drawn in their true wavelength colour. The interface itself is neutral, so nothing competes with them.
3. **Every number explains itself.** Each reading, parameter, part and gate has a "?" that opens its documentation at the right place.
4. **Nothing stale looks current.** While a result is recalculating, the old one is dimmed and marked.
5. **Keyboard and mouse both work** for placing, moving, rotating and wiring.

#### 4. Look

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

#### 5. Frame of the app

```
┌ QuantumLab │ Bench  Circuits  Docs │ file name ● │  Real · Ideal · Theory  │ Search Ctrl+K │ Settings ┐
│                                        the current place                                              │
└ solved in 12 ms · 2 warnings ─────────────────────────────────────────────────────────────────────────┘
```

- **Start screen:** experiment gallery with a picture and what each shows; recent files; new bench; new circuit.
- **Ctrl+K:** add a part, open an experiment, run a sweep, open a documentation page.
- **Three working layouts**, one key each: **Build** (large table), **Measure** (large instruments), **Derive** (table and equations side by side).
- **Settings:** theme, grid, quality, bundle, Verify, optional downloads with their sizes.

#### 6. Bench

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

#### 7. Derivation view and Theory mode

The part you liked, made the centre of the Derive layout.

- **Derivation strip:** one marker per step. Step with the arrow keys or press play. The table lights the beams the light has reached and the part acting now; the state is shown beside it.
- **Both directions:** click a part to jump to its step, a symbol to see which knob sets it, a mode letter to see its beam. Turn the knob and the formula's value follows.
- **Before and after:** the previous state stays visible above the new one, with the changed terms marked.
- **Readable states** (needs work in `engine/theory.py`): leave empty modes out of kets (|1_c⟩ rather than |1,0,0,0⟩), take common factors outside, give long pieces a name and define it once.
- **Reading mode:** the whole derivation as one page, with the layout picture, to print or save as PDF; copy any formula as LaTeX.
- **Theory look:** the table can switch to a flat diagram of the same bench, drawn like a textbook figure.
- **Compare:** Theory, Ideal and Real values side by side on every detector.

#### 8. Animation and realism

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

#### 9. Circuits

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

#### 10. Documentation

##### 10.1 What gets a page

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

##### 10.2 One page, one shape

1. **In one paragraph:** plain language, no equations.
2. **In the lab:** what the real device or setup looks like and what goes wrong with it.
3. **The mathematics:** derivation from first principles, every symbol defined, sign and phase conventions stated.
4. **What QuantumLab computes:** the exact model used, and **what it leaves out**.
5. **Parameters:** a table generated from the program's own catalogue, so it cannot drift from the code. The operator rule comes from the Theory engine for the same reason.
6. **Try it:** a button that loads a small bench or circuit showing the effect.
7. **Worked numbers:** checked automatically against the engine by the tests.
8. **Further reading:** textbooks and papers.

##### 10.3 Where the text comes from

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

##### 10.4 Finding it

- "?" on every part, parameter, gate, reading and warning opens the page beside your work.
- Docs as its own place: tree, full-text search, links between pages, pop-out window.
- Pages are Markdown files with TeX mathematics in `docs/`, so you can read and correct them.

##### 10.5 Keeping it true

Tests fail when a part, gate, experiment or instrument has no page, when a formula does not render, when a link is broken, or when a worked number no longer matches the engine.

Automatic tests cannot prove that a derivation is right. Each page is reviewed against a textbook source, and pages not yet reviewed by a person are labelled so.

#### 11. Technology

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

#### 12. Build order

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

#### 13. Speed and access targets

- Dragging stays at the screen's frame rate; ghost beam within 100 ms.
- Small benches solve fast enough to feel live; long ones show that they are running and can be abandoned.
- Text contrast meets WCAG AA in both themes; every plot has a table view; state is never shown by colour alone.

#### 14. Risks

| Risk | Answer |
|---|---|
| The rewrite loses something that works | A checklist of today's features; old interface kept until step 7; numbers compared |
| Documentation has mistakes | Conventions stated, numbers tested, review status shown per page |
| Detailed 3D is slow on a laptop | Quality levels and a plain mode |
| Too large to judge at once | You see each step before the next |

#### 15. Not in this plan

New physics, macOS and Linux builds, accounts or cloud sharing, several people editing one bench.

#### 16. Decisions for you

1. **New framework (recommended) or restyle today's pages?** Section 11.
2. **Order:** derivation view second, as above (recommended), or the bench view first?
3. **Documentation source:** written and tested locally with live background (recommended), or more taken live from the internet?
4. **Desktop app:** the last step (recommended), or stay in the browser?

## Appendix C: THEORY_PLAN.md

### Theory mode and equations: plan

Status: approved and built (stages T1 to T4). Differences from this plan: no separate state-vector view beyond the kets and, for photon pairs, the density matrix; "put my settings in as numbers" applies to results only. See README.md.

#### What it is

A third position on the switch: **Real / Ideal / Theory**.

Theory mode reads your bench as a textbook would. The layout only says which output goes to which input. There is no beam size, loss, dispersion, noise or detector flaw. States are written in Dirac notation and carried exactly, with symbols, from the source to the detectors.

Example, two photons on a 50:50 splitter:

    |ψ₀⟩ = a† b† |0⟩ = |1,1⟩_ab
    splitter:  a† → (c† + i d†)/√2,   b† → (i c† + d†)/√2
    |ψ₁⟩ = (i/2)(c†² + d†²)|0⟩ = (i/√2)(|2,0⟩ + |0,2⟩)_cd
    P(one click at c and one at d) = 0

#### What you see

An **Equations** panel beside the 3D view.

- Modes are named a, b, c, ... and labelled on the beams in 3D.
- One block per step: the part, its operator equation, the state after it.
- At the end: detection probabilities, mean photon numbers, g² and coincidences as formulas.
- A plot of any result against any symbol (angle, phase, reflectivity, delay).
- Symbols by default; a toggle puts your settings in as numbers.
- State vector and density matrix views, where they are small enough to read.
- Clicking a block highlights the part; clicking a part jumps to its block.

#### Choices made (change any of them)

1. **Phases are symbols** (φ₁, φ₂), with values from the part settings. Drawn distances do not set them.
2. **Photons have wavepackets.** Formulas contain the overlap γ = ⟨f|g⟩. Its value comes from the delay between the arms, with a Gaussian packet. Without this a delay stage does nothing and the Hong–Ou–Mandel dip cannot be swept.
3. **Same sign and phase conventions as the engine**, printed in the panel, so Theory and Ideal give the same numbers. Books differ by phases here.
4. **Every part has a textbook model or says it has none.** Lens and iris are the identity and say so. Nothing is skipped silently.

#### Equations in the other modes

"Side by side" in Real and Ideal means the same panel, showing the model in use:

- Each part's matrix with this run's numbers, including loss, leakage and phase error.
- The amplitude on each beam, for lasers and single-photon sources.
- For pair, pulsed and Gaussian-beam calculations: part equations and final formulas, but no step-by-step state. The panel says so.
- Each detector result with the Theory value next to it, so the difference is visible.

The circuit page gets the same: each gate's matrix and the state after it.

#### Stages

Each stage ends with all tests passing and a short report.

| Stage | Contents | Checked by |
|---|---|---|
| **T1** | `engine/theory.py`, the panel. Fock, single-photon, coherent, NOON, Bell, GHZ and W states. Mirrors, splitters, PBS, wave plates, polarisers, phase, fibre, delay, detectors | Textbook formulas (Mach–Zehnder, Malus, Hong–Ou–Mandel); equal to Ideal mode |
| **T2** | Photon pairs, squeezed and thermal light, homodyne, cavities and loops, CHSH and tomography derivations, feed-forward | Every built-in experiment derives |
| **T3** | Slits, grating and camera, beam modes, frequency doubler, modulators, spectrometer | Analytic formulas |
| **T4** | Equations panel in Real and Ideal modes and on the circuit page | Panel numbers equal solver numbers |

#### Tried already

A throwaway script used the current beam graph and SymPy:

- Mach–Zehnder: both output amplitudes as formulas in r, t and the phases.
- Fabry–Pérot: the Airy form t₁t₂e^{iφ} / (1 + r₁r₂e^{i(φ₁+φ₂)}), loop solved exactly.
- Hong–Ou–Mandel layout: coincidence 0 for identical photons, 0.5 for distinguishable.

So the layout can drive the theory and no second editor is needed.

#### Limits

- Formulas grow fast with photon number and loops. Past a readable size the panel shows numbers and says so.
- Typesetting uses KaTeX, stored in `static/vendor` (about 600 KB, from the npm registry, MIT licence). It is a download.
- The panel goes into today's page. `UI_PLAN.md` stays on hold.

## Appendix D: PHYSICS_PLAN.md

### QuantumLab: plan for the remaining physics (phases 3 to 7)

Status, 26 December 2026: **approved and built**, in the order 3, 4, 6, 5, 7. Where a phase fell short of this plan, the limit is listed in [README.md](README.md); the largest are that beam modes keep one beam parameter for both directions, and pair sources on beam-mode benches only report their angular momentum. It details the phases listed in [PLAN.md](PLAN.md) §10. The new interface ([UI_PLAN.md](UI_PLAN.md)) waits until these are done.

#### 1. Short version

| Phase | You will be able to | The one hard part |
|---|---|---|
| 3 Pulsed and multi-photon | Use pulsed lasers, get pair sources from crystal physics, see joint spectra, count photon numbers | A new solver for pulsed light |
| 4 Entangled states | Build NOON, GHZ, W and cluster states, do tomography and teleportation | Superpositions of photon-number states; feed-forward |
| 5 Beam modes | Use higher beam modes, orbital angular momentum, real cavity modes | Every optic becomes a matrix over many modes |
| 6 Detection and networks | Get time-stamped events, process them, run Bell and key-distribution analyses | Event statistics that match the exact rates |
| 7 Realism | See coatings, drift, vibration, ghost beams and locking | Each effect checked by hand calculation |

**Order:** 3 → 4 → 6 → 5 → 7. Phase 4 needs the solver of phase 3. Phase 6 is moved before 5: it builds directly on 3, and 5 changes the core of the network solve.

#### 2. Where the engine stands

| It does | It cannot |
|---|---|
| Traces beams in 3D and solves the whole network exactly at each frequency, including loops and dispersion | Pulsed pumps |
| Continuous-wave pair and thermal light as Gaussian states | Joint spectra, Schmidt modes |
| Single-photon emitters as wavefunctions in time | Photon-number states above one photon per source |
| Click rates and coincidences up to 4 detectors (3 and more assume a long window) | Photon-number counting, general click patterns |
| One transverse beam shape per beam; 2×2 polarisation matrices | Higher modes, mode mixing |

The existing continuous-wave solver stays as it is. Its saved results for all experiments must not change.

#### 3. The new core: the pulse solver

Phases 3, 4 and 6 all rest on this.

**Idea.** Describe the light of one clock period by a few source modes `a`. The bench (already solved) says which wavefunction each source mode produces at each detector. For detector `d` with efficiency η and gate `T`:

```
M_d[m,n] = η ∫_T  y_dm*(t) · y_dn(t) dt          y_dm = wavefunction of source mode m at detector d
G(M)     = ⟨ : exp(−a† M a) : ⟩
P(no click on every detector in S) = G( Σ_{d∈S} M_d ) · Π_{d∈S} (1 − dark_d)
```

All click patterns and n-fold coincidences follow by inclusion–exclusion. Loss, mode mismatch and partial distinguishability are already inside `M_d`.

| Source state | How G(M) is computed |
|---|---|
| Coherent, thermal, squeezed, SPDC (Gaussian, mean d, moments C = ⟨: x x† :⟩, x = (a, a†)) | `exp(−½ d† M̃ (1 + C M̃)⁻¹ d) / √det(1 + C M̃)`, M̃ = M on the doubled space; exact at any gain |
| Single photons, NOON, GHZ, W (sums of photon-number terms) | Permanents, exact |
| Both interfering in one bench | Loop hafnians |

Independent sources that never meet multiply. Photon-number counting: put `M = Σ_d (1 − z_d) M_d`, evaluate at roots of unity, Fourier transform.

**Fixed checks before anything is built on it:** thermal light gives 1/(1 + ηn̄); coherent light gives exp(−η|α|²); two-mode squeezed vacuum gives P(n) = tanh²ⁿr / cosh²r; a source with K Schmidt modes has marginal g² = 1 + 1/K; random cases agree with The Walrus.

#### 4. Phase 3: pulsed and multi-photon

| Step | What | Proof | Size |
|---|---|---|---|
| 3a | Pulse solver of §3 as `engine/pulsed.py` and `engine/fock.py`; shared clock for pulsed lasers and emitters | The checks of §3 | L |
| 3b | **Pulsed laser:** repetition rate, duration, Gaussian or sech² shape, chirp, average power, timing jitter, pulse picker | Energy per pulse = power / rate; a Gaussian pulse broadens in fibre by the textbook formula | M |
| 3c | **Phase matching** from cut angle, poling period and temperature; emission cone computed | Known angles for BBO at 405 → 810 nm; SPDCalc agrees | L |
| 3d | **Joint spectrum** pump × phase matching, split into Schmidt modes and sent through the bench | Schmidt number equals the closed form for Gaussian shapes; the visibility of two heralded photons equals their purity | L |
| 3e | **High gain:** integrate through the crystal (the NeedALight routines already in the project) | Equals 3d at low gain; photon number grows as sinh²r | M |
| 3f | **Photon-number-resolving detector**, n-fold coincidences beyond 4 detectors | Thermal and coherent distributions | M |

Existing scenes keep their typed emission angle and pair brightness. Computing them from the crystal is a setting you turn on, so no old result changes silently. Brightness from the nonlinear coefficient and beam sizes follows the single-mode collection formulas of Ling et al. (2008) and Bennink (2010), with a calibration factor.

Dispersion needs no new work: the network already applies it at every frequency. Pulsed frequency doubling must change: conversion depends on the peak intensity, not the average.

#### 5. Phase 4: entangled states

| Step | What | Proof | Size |
|---|---|---|---|
| 4a | Fock source with N photons; ideal **NOON, GHZ, W** source | NOON fringes are N times finer than λ | M |
| 4b | The same states **made physically:** Hong–Ou–Mandel (NOON, N = 2), coherent plus squeezed light (higher N), pairs fused on polarising splitters (GHZ, W), with their extra pairs | Ideal GHZ gives a Mermin value of 4 | M |
| 4c | **Feed-forward:** a herald sets a Pockels cell or switch. Solved exactly, one bench solution per outcome. A warning if the electronics would be slower than the optical delay | Ideal teleportation has fidelity 1 on the outcomes linear optics can identify | L |
| 4d | **States from the bench:** polarisation, path and time-bin qubits, up to 4 parties; fidelity, negativity, witnesses, maximum-likelihood tomography | Known states are recovered | M |
| 4e | **Multimode squeezed light:** joint covariance over several homodyne detectors, cluster states | Nullifier variances of a two- and four-mode cluster | M |

#### 6. Phase 6: detection chain and networks

| Step | What | Proof | Size |
|---|---|---|---|
| 6a | **Detector types:** silicon and InGaAs single-photon (afterpulsing, jitter tail, dead time, gating), superconducting nanowire, camera noise, spectrometer resolution, homodyne noise | Each parameter against a hand calculation | M |
| 6b | **Time-tagged events,** sampled from the exact probabilities | Counted rates agree with the solver within statistics | L |
| 6c | **Processing chain:** delay, gate, coincidence, veto, herald, histogram, counter, as a JSON graph | Same numbers as the built-in coincidence counter | M |
| 6d | **Analysis:** visibility fit, CHSH and Mermin, tomography from counts, BB84 and E91 (sifting, error rate, key rate) | An intercept-and-resend attack on BB84 gives 25 % errors | M |
| 6e | **Networks:** SeQUeNCe as an optional download | A two-node link agrees with the bench | M |

Pulsed events are exact. Continuous-wave events are exact for single counts and pairs, and approximate above that; the result says so. A block that runs your own Python code is left out: it would let an opened file run code. Events export to CSV.

#### 7. Phase 5: beam modes

| Step | What | Proof | Size |
|---|---|---|---|
| 5a | Hermite–Gauss basis with separate x and y beam parameters; the network solves blocks of 2 × modes instead of 2 | With one mode, every saved result is unchanged | XL |
| 5b | Misalignment, mismatch and apertures mix modes; the power lost to truncation is shown | Tilt and offset against analytic overlaps | M |
| 5c | **New parts:** spiral phase plate, spatial light modulator, q-plate, cylindrical lens, mode converter, mode sorter, multimode fibre | A spiral plate puts π/4 of a Gaussian beam into the lowest ring mode | L |
| 5d | **Cavities** find their own eigenmode | Mode spacing and coupling agree with Finesse | M |
| 5e | Orbital angular momentum in pair sources | It is conserved | M |

Modes are used only when a bench needs them, because cost grows roughly with the cube of their number. Slits keep the current diffraction integral. The treatment is paraxial: large angles are outside it.

#### 8. Phase 7: realism

| Step | What | Size |
|---|---|---|
| 7a | Mirror and splitter coatings against wavelength, with s/p phase shifts | M |
| 7b | **Lab clock:** thermal drift and vibration move phases in time; counts wander | M |
| 7c | Ghost reflections from uncoated faces | M |
| 7d | **Locking:** photodiode, piezo and controller on an interferometer or cavity | M |
| 7e | Part presets with typical datasheet values, labelled typical; warnings for saturation, damage, clipping, back-reflection | S |

All of these are off in ideal mode.

#### 9. Rules for every phase

- One phase at a time. Each ends with all tests passing and a short report before the next.
- Each new number is tested against a formula or a second library, not against itself.
- Real and ideal mode are defined for every new parameter.
- New features get simple controls and result views in today's pages: a joint-spectrum map, photon-number bars, a list form for the processing chain.
- An approximation or a limit is written in the result, never silent.

#### 10. Downloads

| What | Why | Size |
|---|---|---|
| The Walrus (5 small packages) | Independent check of hafnians and permanents, in tests | Small |
| SeQUeNCe (about 100 packages, including Jupyter parts) | Network provider in phase 6e | Large; optional, like Julia |

Neither changes the version of anything already installed (checked without installing).

#### 11. Limits and risks

| Limit or risk | Answer |
|---|---|
| About 12 to 20 detectors in one pattern; about 15 photons in number states | Estimates, to be measured in 3a; beyond them the app says so |
| Phase 5 changes the core solve | Done after the others, behind the one-mode default |
| Mixed continuous-wave and pulsed sources | Continuous light counts as a steady background in the pulse window; no interference between the two is computed |
| "Exactly like the real world" cannot be proven | Textbook checks, second libraries, and calibration fields for your hardware |

Not planned: atoms and matter, Kerr effects and other ultrafast nonlinear optics, turbulence.

#### 12. Decisions for you

1. **Order** 3 → 4 → 6 → 5 → 7, or strictly by number?
2. **Commit first?** Everything since the first commit is uncommitted. One commit before phase 3 gives a point to return to.
3. **Downloads:** The Walrus at 3a; SeQUeNCe only when phase 6e is reached.

## Appendix E: PLAN.md

### QuantumLab 2 — implementation plan

Status, 26 December 2026: phases 0, 1, Q, J and 3 to 7 are built (see [README.md](README.md) for what each covers and its limits). The new interface (phase 2) and the desktop app (phase 8) are **on hold**. Library survey and benchmarks: [LIBRARIES.md](LIBRARIES.md).

#### 1. Short version

| Question | Recommendation |
|---|---|
| Physics | **Stay in Python**, with our own engine, restructured around modes and states. |
| Backends | **Swappable per job**, grouped into bundles. Other libraries plug in as providers or as checks (§4). |
| Modes | Optics bench, plus **quantum circuits** (§6.9). |
| Real / ideal | One global switch plus a per-component override, built in **first**. |
| Order | Safety net → backends and real/ideal → circuits → pulsed and multi-photon → entangled states → beam modes → detection → realism → Julia. |
| Interface, desktop app | On hold. When resumed: React + react-three-fiber in Tauri 2 (§3, §9). |

#### 2. Where we started

##### How version 1 worked

No physics or quantum framework. It is Python 3.15 and **NumPy**, nothing else.

| Part | What it uses |
|---|---|
| Component physics (`optics.py`) | Hand-written Jones matrices, Sellmeier dispersion, Gaussian-beam ABCD |
| Engine (`engine.py`) | Hand-written: 3D ray trace → network graph → linear solve at each frequency. Pairs as Gaussian states, emitters as photon wavefunctions |
| Server (`server.py`) | Python's built-in `http.server` |
| Interface | Plain JavaScript and Three.js 0.188, no build step |
| Tests | 22 closed-form checks, own small runner |

QuTiP, Strawberry Fields, Perceval and The Walrus are not used.

**Worth keeping:** tracing real 3D geometry and solving the network exactly per frequency. Few tools do both. The plan extends it rather than replacing it.

##### Gaps the plan has to close

| Gap | Effect today |
|---|---|
| Pump lasers are continuous-wave only | No pulsed experiments, no synchronised multi-photon events |
| One transverse beam mode | No higher modes or orbital angular momentum |
| Cavity keeps the first-pass beam shape | Wrong mode spacing and coupling in real cavities |
| Mirrors and splitters have ideal polarisation behaviour | Real coatings rotate polarisation; we do not show it |
| BBO emission angle is typed in, not computed | Changing the crystal does not change the cone |
| Coincidences limited to 4 detectors; 3+ assume a long window | Multi-photon work is restricted |
| No photon-number-resolving detector, no event stream | No post-processing is possible |
| Table is a fixed 1800 × 1200 mm | Cannot grow |
| Local server accepts requests from any web page | Another site could make your PC run simulations (no data exposed) |
| Two experiment names say "single photons" / "photon by photon" but use a dimmed laser | Physically misleading: a dimmed laser is not a single-photon source |

#### 3. Technology choices

##### Desktop shell

| Option | Verdict |
|---|---|
| **Tauri 2** | **Recommended.** Small installer, uses Windows' built-in WebView2 (already on this PC), native windows and file dialogs |
| Electron | Works with no Rust, but ships its own browser (large, more memory) |
| Native Rust (Bevy, egui) | Full UI rewrite; weaker widgets for dense instrument panels |
| Native C++ (Qt 6) | Good UI toolkit, but slow to iterate and licensing to watch |
| Godot / Unity | Great 3D, poor fit for tables, plots and node editors |

Needs installing: Rust and the Microsoft C++ Build Tools (neither is on this PC; several GB).

##### Interface

- **React + TypeScript + Vite**: components and type safety for a UI this large.
- **react-three-fiber + drei + postprocessing**: the 3D table, with soft shadows, ambient occlusion and beam glow.
- **Radix-based components**, **Zustand** for state, a node-graph library for post-processing, a fast canvas plotting library.
- **Not Next.js.** It exists to render web pages on a server. This is one local application with its own Python backend.

##### Backend

Python, with NumPy and SciPy as the standard, Numba and SymPy as alternatives, and specialist libraries per job (§4). FastAPI with a WebSocket arrives with the new interface.

#### 4. Architecture and backends

```
web page (today's) or Python/JSON calls
        │
   scene or circuit ── real/ideal ── engine ── jobs ── bundle picks a provider for each
                                       │
        geometry · network · modes · states · circuits · detection
```

Scene files get a version number. Version 1 files are converted on open.

##### 4.1 Jobs and providers

| Job | Standard | Other providers |
|---|---|---|
| Solve the bench network | NumPy | Numba, SymPy (formula), Julia |
| Determinants, permanents, hafnians | NumPy, Numba | SymPy (exact); The Walrus as check |
| State vectors, density matrices | NumPy | Numba, SymPy, QuTiP, Julia |
| Quantum circuits | NumPy | Numba, SymPy, Stim, quimb, DeepQuantum, QuTiP, Julia |
| Linear-optics check | — | Perceval, DeepQuantum |
| Photon-pair sources | own model | SPDCalc, NeedALight routines |
| Diffraction | own field integral | diffractio, POPPY |
| Beam and cavity modes | own Gaussian model | Finesse 3 |
| Fibre modes | single mode | pyMMF |
| Networks of nodes | — | SeQUeNCe |

##### 4.2 Bundles

| Bundle | Picks | For |
|---|---|---|
| **Standard** (default) | NumPy and SciPy | Everyday work |
| **Fast** | Numba; Stim and quimb for large circuits | Many photons or qubits |
| **Exact** | SymPy | Formulas and exact values; small systems |
| **Precision** | Standard plus SPDCalc, NeedALight, diffractio, POPPY, pyMMF, Finesse | Real crystals, diffraction, fibres, modes |
| **Julia** | Julia packages for states and circuits | Comparison, open systems |
| **Custom** | You choose per job | |

A **Verify** switch works with any bundle: the same quantity is computed by a second provider and the difference is shown. Combining libraries gives the right tool per job and a check. It does not by itself make a number more precise.

Rules:
- Every result records which provider produced each number.
- A provider that cannot do a job says so; the standard one runs and the result says that.
- A provider appears in a bundle only after agreeing with the standard on shared tests (libraries differ in mode order, phase and ħ conventions).
- Libraries load when first used. A missing one disables one option, not the app.
- Shape: one module per provider with plain functions; a bundle is a table of job → provider.

##### 4.3 Where each library runs

Checked by resolving the install for Windows (not yet installed):

| Where | What | Why |
|---|---|---|
| Main environment, **Python 3.12** | Everything not listed below | SPDCalc has Windows builds only up to 3.12 |
| Separate conda environment, run as a worker | Finesse 3 | No Windows builds on PyPI; conda-forge has them |
| Separate worker process | Julia 1.13 through juliacall | Slow to start; kept apart from PyTorch |
| Copied into the project, credited | NeedALight's SPDC routines (Apache-2.0) | Not a published package; asks for NumPy below 2 |
| Left out | Piquasso (one dependency has no ready-made build; Perceval and DeepQuantum can do the checks), Lightworks (forces an old Walrus), Strawberry Fields and MrMustard (archived), NetSquid (not open source) | |

Downloads: about 400 MB from PyPI (180 packages; PyTorch for DeepQuantum is 132 MB). Julia is 295 MB before its packages. The Finesse environment is not sized yet.

##### 4.4 What SymPy is for

SymPy gives exact values and formulas. It does **not** allow larger circuits. Measured on this laptop, one layer of gates, seconds:

| Qubits | NumPy | Numba | SymPy, exact amplitudes | `sympy.physics.quantum` |
|---|---|---|---|---|
| 8 | 0.0003 | 0.001 | 0.007 | 7.3 |
| 16 | 0.019 | 0.003 | 1.8 | not run |
| 24 | 6.5 | 0.67 | not run | not run |

So our SymPy provider keeps its own sparse exact amplitudes rather than using `sympy.physics.quantum`.

What it does well: the cavity network solved symbolically returns the Airy formula in r₁, r₂ and φ. For that, component models must be written once against the backend's math functions (`sqrt`, `exp`, `cos`).

Large circuits come from elsewhere: **Stim** (Clifford gates only, thousands of qubits), **quimb** (tensor networks, while entanglement stays low), and sparse states (GHZ on 100 qubits is instant). A full state vector stops near 29 qubits on this laptop and a full density matrix near 14 (calculated from memory size).

#### 5. Real mode and ideal mode

Every parameter in the catalogue is declared as one of two kinds:

- **Design**: what the part is for (focal length, splitting ratio, waveplate angle, fibre length). Used in both modes.
- **Imperfection**: what real hardware adds (loss, extinction, noise, tolerance). It carries an ideal value.

Ideal mode substitutes the ideal values while solving. Your real values are kept, so switching back restores them.

| Device | Ideal | Real adds |
|---|---|---|
| Mirror | 100 %, no phase error, unlimited size | Coating curve, s/p phase shift, flatness, clipping |
| Beam splitter | Exact ratio | Wavelength and polarisation dependence, absorption, ghost reflection |
| Waveplate | Exact retardance | Tolerance, angle error, wavelength and temperature dependence |
| Polariser, PBS | Infinite extinction | Finite extinction, transmission curve |
| Lens | Perfect thin lens | Chromatic shift, residual reflection, aberration |
| Fibre | Pure delay and single mode | Loss, dispersion, polarisation drift, connector loss, temperature phase |
| Laser | Single frequency, stable | Linewidth, intensity noise, drift, pointing jitter, beam quality |
| Crystal | Perfect phase matching and compensation | Walk-off, temperature, poling errors |
| Detector | 100 %, no dark counts, jitter or dead time | See section 8 |
| Room | Silent | Vibration, temperature drift, stray light |

Also:
- **Per-component override**, for example one real detector on an otherwise ideal bench.
- **Auto-overlap in ideal mode**: beams meeting within 1 mm and 1 mrad count as perfectly overlapped. Geometry otherwise still matters.
- **Compare** button: run a sweep in both modes and draw both curves.

#### 6. Physics engine

##### 6.1 One idea that carries the new features

A photon mode is labelled by *path, polarisation, frequency (or time) and transverse shape*. The bench turns source modes into detector modes: each detector gets a matrix `M_d` saying how much of each source mode it sees.

Each source type then only has to provide one function:

```
G(M) = ⟨ : exp(−a† M a) : ⟩
P(no click on a set of detectors S) = G( Σ M_d for d in S )
```

| Source state | How G(M) is computed |
|---|---|
| Coherent, thermal, squeezed, SPDC (Gaussian) | A determinant, exact at any gain |
| Fock, NOON, GHZ, W | Permanents, exact |
| Mixtures of the two | Loop hafnians |

Click patterns, n-fold coincidences, heralding and photon-number counts all follow from `G`. Loss and partial distinguishability are inside `M_d`, so they need no special cases. Feed-forward is exact too: each herald outcome selects its own matrices for the later detectors.

##### 6.2 Two solvers

- **Continuous-wave**: the current correlation-function method, kept.
- **Pulsed**: the `G(M)` method, one result per laser pulse.

##### 6.3 Pulsed lasers

Repetition rate, pulse duration, shape (Gaussian or sech²), chirp, average power, timing jitter, and pulse picker. Synchronised sources share a clock. Dispersion broadens pulses in glass and fibre. Detectors can be gated to the pulses.

##### 6.4 SPDC and entangled pairs

- Crystals: BBO, ppKTP, ppLN, BiBO; types 0, I, II.
- Phase matching computed from cut angle, poling period and temperature, including the emission cone.
- Pair brightness estimated from the nonlinear coefficient and beam sizes, with a field to calibrate it.
- **Pulsed**: joint spectrum from pump pulse × phase matching, split into Schmidt modes. At high gain, the coupled equations are integrated through the crystal.
- Views: phase-matching curve, joint spectrum, Schmidt numbers, emission ring.
- Entanglement types: polarisation, time-bin, frequency-bin, path, orbital angular momentum.

##### 6.5 Multi-photon and multi-mode entanglement

- Fock sources, and multiple pairs per pulse as they really occur.
- Heralded states, including photon subtraction and addition.
- **NOON states** two ways: an ideal source, and generated physically (Hong–Ou–Mandel for N = 2; coherent light mixed with squeezed light for higher N).
- **GHZ and W** by fusing pairs on polarising splitters, or from an ideal source.
- **Continuous-variable multimode**: squeezed-light networks and cluster states.
- Quantum state tomography and entanglement measures (concurrence, negativity, witnesses).

##### 6.6 Beam modes

- Hermite–Gauss and Laguerre–Gauss expansion, separate beam parameters in x and y.
- Misalignment, mismatch and apertures mix modes. The power lost by cutting off high orders is shown.
- New parts: spiral phase plate, spatial light modulator, q-plate, cylindrical lens, mode converter, mode sorter, multimode fibre.
- Cavities solve their own eigenmode.
- Hard-edged diffraction (slits) keeps the current field-integral method.

##### 6.7 Limits to expect

| Quantity | Practical range |
|---|---|
| Detectors in one joint pattern | about 20 |
| Photons with ideal Fock-type sources | about 15 |
| Transverse modes | up to order 10 or so |

These are estimates to confirm by benchmark. Beyond them the app says so instead of returning a rough number silently.

##### 6.8 State vectors and density matrices

The bench is solved with correlations. Explicit states are built from them on request: pick the modes and a photon-number cutoff, or a qubit encoding (polarisation, path, time-bin), and get a state vector or density matrix, then fidelity, purity, concurrence and Wigner functions. Size grows as (cutoff + 1) to the power of the modes: 8 modes with up to 3 photons each is a 65,536-element vector, and its density matrix would need about 69 GB.

##### 6.9 Quantum computing mode

- **Circuits:** the standard gates, custom unitaries, measurement, gates conditioned on results, noise channels.
- **Formats:** JSON, with OpenQASM 2 import and export.
- **Results:** amplitudes, probabilities, sampled shots, state vector, density matrix, expectation values.
- **Engines:** chosen by the bundle.
- **Real / ideal:** real mode adds gate errors, T1 and T2, and readout error with values you set.
- **Without the new interface** it is used from Python or JSON. A simple page in the current interface is optional.

#### 7. Realism beyond the parts

- **Lab clock**: run the bench in time; phases drift and counts wander.
- **Stabilisation**: photodiode plus piezo locking an interferometer, as in a real lab.
- **Part presets** with typical datasheet values, clearly labelled as typical.
- **Warnings** real labs care about: saturation, crystal damage intensity, clipping, back-reflection into a laser.

#### 8. Detectors and post-processing

##### Detectors (each real or ideal)

| Type | Real-mode behaviour |
|---|---|
| Silicon / InGaAs single-photon | Efficiency against wavelength, dark counts, afterpulsing, jitter with tail, dead time, gating |
| Superconducting nanowire | High efficiency, recovery time, latching |
| Photon-number-resolving | Number confusion from loss and noise |
| Camera | Read noise, dark current, gain, pixel size, bit depth |
| Spectrometer | Finite resolution, noise floor |
| Homodyne | Electronic noise, bandwidth, imbalance |

##### Processing chain

Detectors emit **time-stamped events** that pass through a time tagger into a node graph you wire yourself:

```
detectors → time tagger → delay → gate → coincidence / veto / herald → histogram, g², counter
                                                   └→ feed-forward → Pockels cell or switch
```

Analysis blocks: visibility fit, Bell (CHSH, Mermin), tomography, quantum key distribution (sifting, error rate, key rate), phase sensitivity, custom Python. Export to CSV and time-tag files.

A custom Python block runs real code. Scripts from an opened file never run without your confirmation.

Pulsed events are sampled from the exact pattern probabilities. Continuous-wave events are exact for singles and pairs, approximate for higher orders.

#### 9. Interface and experience (on hold)

Superseded by [UI_PLAN.md](UI_PLAN.md) (26 December 2026), awaiting approval.

```
┌ experiment ─ Build | Run ─ [Ideal ● Real] ─ 3D | Top ─ search (Ctrl+K) ┐
│ parts    │                                                 │ inspector │
│ library  │            optical table (full window)          │ optics    │
│ pictures │                                                 │ imperfec. │
├──────────┴─ counts │ timing │ sweep │ states │ processing ─┴───────────┤
└────────────────────────── resizable, can pop out ───────────────────────┘
```

**Look**: dark lab theme and a light theme, panels that float over the 3D view and collapse, detailed component models with real knobs and mounts, one consistent type and colour system.

Before any UI code, you get **two visual mock-ups** and pick one.

**Placing and moving**
- Drag from the library with a preview that shows where the beam will go.
- Drop onto a beam and the part centres and turns itself.
- **Aim** tool: select a mirror, click where the light should go.
- Live overlap percentage on beam splitters; one button to match path lengths.
- Box select, groups, copy and paste, lock, rulers, angle and path-length readouts.
- Top-down view for precise layout.
- Click any beam to inspect power, polarisation, mode shape, spectrum and photon statistics.

**Expandable table**: drag its edges or choose a standard size; it grows when a part is pushed past the edge. Several tables can be joined by long fibres (for two-party experiments).

Speed target: geometry preview follows the mouse; the full quantum solve follows within a fraction of a second for bench-sized setups, with progress and cancel for heavy ones.

#### 10. Phases

Phases 3 to 7 are detailed in [PHYSICS_PLAN.md](PHYSICS_PLAN.md) and were built on 26 December 2026; the limits are listed in [README.md](README.md).

Size is relative effort: S, M, L, XL. Each phase ends with a working app and passing tests.

| # | Phase | Delivers | Proof it works | Size |
|---|---|---|---|---|
| 0 | Safety net | Git, saved results of all 13 experiments, engine split into modules, Python 3.12, request check on the server, honest experiment names | Old results unchanged | S |
| 1 | Backends and real/ideal | Job interfaces; NumPy, Numba, SymPy providers; bundles; parameter kinds; file format v2 | The three agree to numerical precision; the cavity formula equals Airy; ideal mode matches closed forms | L |
| Q | Quantum circuits | Circuit mode; Stim, quimb, QuTiP, DeepQuantum providers | Bell, GHZ, teleportation and Grover give known answers; engines agree | M |
| 3 | Pulsed and multi-photon | Pulsed lasers, phase-matched SPDC, joint spectra, `G(M)` solver, number-resolving detector; SPDCalc and NeedALight routines | Schmidt number matches closed form; HOM visibility between heralded photons equals their purity; agrees with The Walrus and SPDCalc | XL |
| 4 | Entangled states | Fock, NOON, GHZ, W, cluster, tomography, feed-forward; explicit states from the bench | NOON fringes N times finer; Mermin value 4; ideal teleportation fidelity 1 | L |
| 5 | Beam modes | Mode basis, new parts, cavity eigenmodes, orbital angular momentum; diffractio, POPPY, pyMMF, Finesse | Spiral plate puts π/4 of the power in the lowest ring mode; OAM conserved in SPDC; agrees with Finesse | L |
| 6 | Detection chain and networks | Detector library, time tags, processing graph, analysis; SeQUeNCe | Event statistics match exact rates; intercept-resend gives 25 % error in BB84 | L |
| 7 | Realism | Coatings, drift, vibration, ghosts, locking, part presets | Each effect against a hand calculation | M |
| J | Julia backend | Julia worker with QuantumToolbox.jl and Yao.jl | Agrees with the standard bundle | M |
| 2, 8 | New interface, installer | **On hold** | | |

Q comes early because it needs only phase 1 and is the quickest test that swapping works.

**New experiments along the way:** NOON super-resolution, GHZ, entanglement swapping, teleportation, BB84 and E91, boson sampling, orbital-angular-momentum entanglement, time-bin, delayed-choice eraser, bomb tester, photon subtraction.

#### 11. Risks

| Risk | Answer |
|---|---|
| Cost grows fast with modes and photons | Solve only what detectors need, truncate with a reported error, cancel button |
| Rewriting breaks what works | Saved results from phase 0 are compared after every change |
| Frequency-shifting parts (modulators) couple frequencies | Designed into the network layout in phase 3, not bolted on |
| "Exactly like the real world" cannot be proven | Validate against textbook and published results; let you calibrate parameters to your hardware |
| Python bundling makes a large installer | Accepted; measure in phase 8 |
| Many libraries break each other or go unmaintained | Exact pinned versions; each is optional; the standard bundle needs only NumPy and SciPy |
| Providers disagree because of conventions | One conversion and one shared test per provider |

#### 12. Not in this plan

Atoms and matter (cavity QED, quantum memories, NV centres), ultrafast nonlinear optics beyond SPDC and frequency doubling, free-space turbulence over long links, macOS and Linux builds, multi-user editing. Any can be added later. Also not planned: turning a circuit into an optical bench automatically.

#### 13. Decisions

Settled: physics first; new interface and desktop app on hold; swappable backends; quantum circuit mode; Julia as an option.

Open:
1. **Circuit mode now:** Python and JSON only, or also a simple page in the current interface?
2. **"Expandable table"** is read here as a bigger optical table. Did you mean a data table?
3. **Ideal mode:** keep the auto-overlap (assumed), or should alignment errors still count?
4. **Anything from section 12 you need?**

## Appendix F: LIBRARIES.md

### Quantum simulation libraries, and what QuantumLab should use

Survey of 25 December 2026. Release dates, archive flags and install checks come from PyPI, GitHub and a dry-run install. Descriptions come from project summaries, web search and background knowledge. Only NumPy, SciPy, Numba, The Walrus and QuTiP were installed, and only NumPy, Numba and The Walrus were exercised.

#### Verdict

- **Engine:** our own, in Python. No library found here takes a 3D optical bench and solves it.
- **Libraries:** they plug in per job, as alternatives or as checks, and are grouped into bundles ([PLAN.md](PLAN.md) §4, which also says what installs where).
- **Julia:** an optional backend, late in the plan.
- **SymPy:** exact values and formulas for small systems, not larger circuits (PLAN.md §4.4).

#### Python: photonics and quantum optics

| Library | What it does | Status | Use for us |
|---|---|---|---|
| [QuTiP](https://github.com/qutip/qutip) | States, operators, master equations, Wigner functions | Active, 5.4.0 (Dec 2026) | Referee for state analysis |
| [The Walrus](https://github.com/XanaduAI/thewalrus) | Hafnians, Torontonians, boson-sampling probabilities | **Archived**; last release May 2025; still runs on 3.15 | Referee only |
| [Strawberry Fields](https://github.com/XanaduAI/strawberryfields) | Continuous-variable circuits | **Archived**; last release 2022 | None |
| [MrMustard](https://github.com/XanaduAI/MrMustard) | Differentiable Gaussian optics | **Archived**; needs Python below 3.12 | None |
| [Perceval](https://github.com/Quandela/Perceval) | Linear-optical circuits, single photons, noise | Active; no Python 3.15 | Referee in a separate 3.13 environment |
| [Piquasso](https://github.com/Budapest-Quantum-Computing-Group/piquasso) | Gaussian, Fock and boson-sampling simulators | Active; no Python 3.15 | Referee in a 3.13 environment |
| [DeepQuantum](https://github.com/TuringQ/deepquantum) | Qubit and photonic circuits on PyTorch | Active; installs on 3.15 | Possible referee |
| [Lightworks](https://github.com/aegiq/lightworks) | Photonic circuits | Active; no Python 3.15 | None |
| QOptCraft | Designing linear-optics networks | Active (2.9.0) | None |
| [SOQCS](https://arxiv.org/pdf/2307.06965) | C++/Python; loss, partial distinguishability, detectors | Research code | Reading material |

#### Python and Rust: photon-pair sources

| Library | What it does | Status | Use for us |
|---|---|---|---|
| [SPDCalc](https://spdcalc-py.readthedocs.io/en/latest/quickstart.html) | Phase matching, joint spectrum, Schmidt number (Rust core) | Python package from 2024; no 3.15 | Referee for phase matching |
| [NeedALight](https://github.com/polyquantique/needalight) | Pulsed and high-gain down-conversion | Small research project (2026) | Method reference |
| pyJSA | Joint spectrum in PPLN waveguides | Last release 2023 | None |
| custom-poling | Poling patterns for pure photons | Last release 2023 | Later, maybe |

#### Classical optics (needed for beams, modes and diffraction)

| Library | What it does | Status | Use for us |
|---|---|---|---|
| Finesse 3 | Interferometers with higher-order modes, misalignment, mismatch | Active (Nov 2026); no 3.15 package | Best referee for beam modes |
| PyKat | Older Finesse wrapper | Last release 2022 | None |
| diffractio, LightPipes, POPPY, HCIPy, prysm | Wave diffraction and propagation | Mixed; diffractio and POPPY active | Referee for diffraction |
| [pyMMF](https://github.com/wavefrontshaping/pyMMF), ofiber | Fibre modes | Active | Multimode fibre |
| SAX, Simphony, PhotonTorch | Integrated-circuit scattering | Varies | None, chip-oriented |

#### Open systems, circuits, networks

| Library | What it does | Note |
|---|---|---|
| dynamiqs | GPU master equations (JAX) | For atoms and cavities, not in the plan |
| quimb | Tensor networks | For very large states |
| [Stim](https://github.com/quantumlib/Stim) | Clifford circuits, thousands of qubits | Large-circuit provider |
| Qiskit, Cirq, PennyLane | Qubit circuits | Model abstract qubits, not light |
| bosonic-qiskit, Graphix | Oscillator-qubit and measurement-based computing | Not needed |
| [SeQUeNCe](https://github.com/sequence-toolbox/SeQUeNCe) | Quantum network events | Active; no 3.15 |
| NetSquid | Quantum networks | [Not open source](https://arxiv.org/pdf/2510.00203) |
| QuISP | Quantum internet, C++ | Network scale |
| QuNetSim | Network protocols | Last release 2023 |

#### Outside Python

**Julia** (not installed on this PC):

| Package | What it does |
|---|---|
| [QuantumOptics.jl](https://github.com/qojulia/QuantumOptics.jl) | State vectors and master equations |
| [QuantumToolbox.jl](https://github.com/qutip/QuantumToolbox.jl) | QuTiP-like, with GPU support |
| [QuantumCumulants.jl](https://github.com/qojulia/QuantumCumulants.jl) | Symbolic mean-field and cumulant equations; lasers, many atoms |
| [Gabs.jl](https://apkille.github.io/Gabs.jl/stable) | Gaussian states; small project |
| [BosonSampling.jl](https://github.com/benoitseron/BosonSampling.jl) | Multi-photon interference with partial distinguishability |
| [QuantumSavory.jl](https://github.com/QuantumSavory/QuantumSavory.jl) | Quantum hardware and network simulation |
| Yao.jl, ITensors.jl | Qubit circuits, tensor networks |

Julia is fast and pleasant for this mathematics. Switching would mean rewriting the engine or running two languages with `juliacall`, and none of these covers the bench geometry.

**Others:** Quantum++ (C++, qubits), SOQCS (C++), QuISP (C++), SPDCalc (Rust), Quantum Optics Toolbox and QETLAB (MATLAB). Commercial: [Ansys Lumerical qINTERCONNECT](https://optics.ansys.com/hc/en-us/articles/34520776635539-Getting-started-with-qINTERCONNECT) for photonic chips (licence and export controls). VPIphotonics was not checked.

#### Existing products closest to QuantumLab

None was tried.

| Product | From the description |
|---|---|
| [Quantum Flytrap Virtual Lab](https://arxiv.org/abs/2203.13300v1) | Browser optical table, up to three entangled photons |
| [Virtual Quantum Optics Laboratory](https://www.arxiv.org/abs/2105.07300) (UT Austin) | Browser table; Gaussian states, threshold detectors |
| [Quantum Optics Simulator](https://people.stfx.ca/pmarzlin/QOLab/instructions.html) (St. Francis Xavier) | Teaching tool for single-photon experiments |

#### Benchmarks

This laptop (12 cores, 24 threads), best of three, milliseconds.

| Task | NumPy or plain Python | Numba |
|---|---|---|
| Permanent, 12 photons | 2.9 (Python) | 0.15 |
| Permanent, 16 photons | 85 | 3.3 |
| Permanent, 20 photons | not run | 83 |
| 2048 network solves, size 4 | 1.06 | 0.37 (all threads) |
| 2048 network solves, size 16 | 6.95 | 2.3 |
| 2048 network solves, size 64 | 115 | 80 |
| 1024 determinants, 40 × 40 | 14 (NumPy) | not needed |

Our throwaway Numba permanent ran within about 1.4 times The Walrus. Compiling one function took 0.27 s on first use; caching avoids repeating it.

#### Check of the proposed method

Click probabilities computed with determinants (PLAN.md §6.1) on a lossy six-mode squeezed-light interferometer, two modes per detector, agreed with The Walrus to 6 × 10⁻¹⁶. The permanent form gave Hong–Ou–Mandel coincidence 0 for identical photons and 0.5 for distinguishable ones. This tests the mathematics, not yet the 3D bench feeding it.
