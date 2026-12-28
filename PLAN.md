# QuantumLab 2 — implementation plan

Status, 26 December 2026: phases 0, 1, Q, J and 3 to 7 are built (see [README.md](README.md) for what each covers and its limits). The new interface (phase 2) and the desktop app (phase 8) are **on hold**. Library survey and benchmarks: [LIBRARIES.md](LIBRARIES.md).

## 1. Short version

| Question | Recommendation |
|---|---|
| Physics | **Stay in Python**, with our own engine, restructured around modes and states. |
| Backends | **Swappable per job**, grouped into bundles. Other libraries plug in as providers or as checks (§4). |
| Modes | Optics bench, plus **quantum circuits** (§6.9). |
| Real / ideal | One global switch plus a per-component override, built in **first**. |
| Order | Safety net → backends and real/ideal → circuits → pulsed and multi-photon → entangled states → beam modes → detection → realism → Julia. |
| Interface, desktop app | On hold. When resumed: React + react-three-fiber in Tauri 2 (§3, §9). |

## 2. Where we started

### How version 1 worked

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

### Gaps the plan has to close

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

## 3. Technology choices

### Desktop shell

| Option | Verdict |
|---|---|
| **Tauri 2** | **Recommended.** Small installer, uses Windows' built-in WebView2 (already on this PC), native windows and file dialogs |
| Electron | Works with no Rust, but ships its own browser (large, more memory) |
| Native Rust (Bevy, egui) | Full UI rewrite; weaker widgets for dense instrument panels |
| Native C++ (Qt 6) | Good UI toolkit, but slow to iterate and licensing to watch |
| Godot / Unity | Great 3D, poor fit for tables, plots and node editors |

Needs installing: Rust and the Microsoft C++ Build Tools (neither is on this PC; several GB).

### Interface

- **React + TypeScript + Vite**: components and type safety for a UI this large.
- **react-three-fiber + drei + postprocessing**: the 3D table, with soft shadows, ambient occlusion and beam glow.
- **Radix-based components**, **Zustand** for state, a node-graph library for post-processing, a fast canvas plotting library.
- **Not Next.js.** It exists to render web pages on a server. This is one local application with its own Python backend.

### Backend

Python, with NumPy and SciPy as the standard, Numba and SymPy as alternatives, and specialist libraries per job (§4). FastAPI with a WebSocket arrives with the new interface.

## 4. Architecture and backends

```
web page (today's) or Python/JSON calls
        │
   scene or circuit ── real/ideal ── engine ── jobs ── bundle picks a provider for each
                                       │
        geometry · network · modes · states · circuits · detection
```

Scene files get a version number. Version 1 files are converted on open.

### 4.1 Jobs and providers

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

### 4.2 Bundles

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

### 4.3 Where each library runs

Checked by resolving the install for Windows (not yet installed):

| Where | What | Why |
|---|---|---|
| Main environment, **Python 3.12** | Everything not listed below | SPDCalc has Windows builds only up to 3.12 |
| Separate conda environment, run as a worker | Finesse 3 | No Windows builds on PyPI; conda-forge has them |
| Separate worker process | Julia 1.13 through juliacall | Slow to start; kept apart from PyTorch |
| Copied into the project, credited | NeedALight's SPDC routines (Apache-2.0) | Not a published package; asks for NumPy below 2 |
| Left out | Piquasso (one dependency has no ready-made build; Perceval and DeepQuantum can do the checks), Lightworks (forces an old Walrus), Strawberry Fields and MrMustard (archived), NetSquid (not open source) | |

Downloads: about 400 MB from PyPI (180 packages; PyTorch for DeepQuantum is 132 MB). Julia is 295 MB before its packages. The Finesse environment is not sized yet.

### 4.4 What SymPy is for

SymPy gives exact values and formulas. It does **not** allow larger circuits. Measured on this laptop, one layer of gates, seconds:

| Qubits | NumPy | Numba | SymPy, exact amplitudes | `sympy.physics.quantum` |
|---|---|---|---|---|
| 8 | 0.0003 | 0.001 | 0.007 | 7.3 |
| 16 | 0.019 | 0.003 | 1.8 | not run |
| 24 | 6.5 | 0.67 | not run | not run |

So our SymPy provider keeps its own sparse exact amplitudes rather than using `sympy.physics.quantum`.

What it does well: the cavity network solved symbolically returns the Airy formula in r₁, r₂ and φ. For that, component models must be written once against the backend's math functions (`sqrt`, `exp`, `cos`).

Large circuits come from elsewhere: **Stim** (Clifford gates only, thousands of qubits), **quimb** (tensor networks, while entanglement stays low), and sparse states (GHZ on 100 qubits is instant). A full state vector stops near 29 qubits on this laptop and a full density matrix near 14 (calculated from memory size).

## 5. Real mode and ideal mode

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

## 6. Physics engine

### 6.1 One idea that carries the new features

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

### 6.2 Two solvers

- **Continuous-wave**: the current correlation-function method, kept.
- **Pulsed**: the `G(M)` method, one result per laser pulse.

### 6.3 Pulsed lasers

Repetition rate, pulse duration, shape (Gaussian or sech²), chirp, average power, timing jitter, and pulse picker. Synchronised sources share a clock. Dispersion broadens pulses in glass and fibre. Detectors can be gated to the pulses.

### 6.4 SPDC and entangled pairs

- Crystals: BBO, ppKTP, ppLN, BiBO; types 0, I, II.
- Phase matching computed from cut angle, poling period and temperature, including the emission cone.
- Pair brightness estimated from the nonlinear coefficient and beam sizes, with a field to calibrate it.
- **Pulsed**: joint spectrum from pump pulse × phase matching, split into Schmidt modes. At high gain, the coupled equations are integrated through the crystal.
- Views: phase-matching curve, joint spectrum, Schmidt numbers, emission ring.
- Entanglement types: polarisation, time-bin, frequency-bin, path, orbital angular momentum.

### 6.5 Multi-photon and multi-mode entanglement

- Fock sources, and multiple pairs per pulse as they really occur.
- Heralded states, including photon subtraction and addition.
- **NOON states** two ways: an ideal source, and generated physically (Hong–Ou–Mandel for N = 2; coherent light mixed with squeezed light for higher N).
- **GHZ and W** by fusing pairs on polarising splitters, or from an ideal source.
- **Continuous-variable multimode**: squeezed-light networks and cluster states.
- Quantum state tomography and entanglement measures (concurrence, negativity, witnesses).

### 6.6 Beam modes

- Hermite–Gauss and Laguerre–Gauss expansion, separate beam parameters in x and y.
- Misalignment, mismatch and apertures mix modes. The power lost by cutting off high orders is shown.
- New parts: spiral phase plate, spatial light modulator, q-plate, cylindrical lens, mode converter, mode sorter, multimode fibre.
- Cavities solve their own eigenmode.
- Hard-edged diffraction (slits) keeps the current field-integral method.

### 6.7 Limits to expect

| Quantity | Practical range |
|---|---|
| Detectors in one joint pattern | about 20 |
| Photons with ideal Fock-type sources | about 15 |
| Transverse modes | up to order 10 or so |

These are estimates to confirm by benchmark. Beyond them the app says so instead of returning a rough number silently.

### 6.8 State vectors and density matrices

The bench is solved with correlations. Explicit states are built from them on request: pick the modes and a photon-number cutoff, or a qubit encoding (polarisation, path, time-bin), and get a state vector or density matrix, then fidelity, purity, concurrence and Wigner functions. Size grows as (cutoff + 1) to the power of the modes: 8 modes with up to 3 photons each is a 65,536-element vector, and its density matrix would need about 69 GB.

### 6.9 Quantum computing mode

- **Circuits:** the standard gates, custom unitaries, measurement, gates conditioned on results, noise channels.
- **Formats:** JSON, with OpenQASM 2 import and export.
- **Results:** amplitudes, probabilities, sampled shots, state vector, density matrix, expectation values.
- **Engines:** chosen by the bundle.
- **Real / ideal:** real mode adds gate errors, T1 and T2, and readout error with values you set.
- **Without the new interface** it is used from Python or JSON. A simple page in the current interface is optional.

## 7. Realism beyond the parts

- **Lab clock**: run the bench in time; phases drift and counts wander.
- **Stabilisation**: photodiode plus piezo locking an interferometer, as in a real lab.
- **Part presets** with typical datasheet values, clearly labelled as typical.
- **Warnings** real labs care about: saturation, crystal damage intensity, clipping, back-reflection into a laser.

## 8. Detectors and post-processing

### Detectors (each real or ideal)

| Type | Real-mode behaviour |
|---|---|
| Silicon / InGaAs single-photon | Efficiency against wavelength, dark counts, afterpulsing, jitter with tail, dead time, gating |
| Superconducting nanowire | High efficiency, recovery time, latching |
| Photon-number-resolving | Number confusion from loss and noise |
| Camera | Read noise, dark current, gain, pixel size, bit depth |
| Spectrometer | Finite resolution, noise floor |
| Homodyne | Electronic noise, bandwidth, imbalance |

### Processing chain

Detectors emit **time-stamped events** that pass through a time tagger into a node graph you wire yourself:

```
detectors → time tagger → delay → gate → coincidence / veto / herald → histogram, g², counter
                                                   └→ feed-forward → Pockels cell or switch
```

Analysis blocks: visibility fit, Bell (CHSH, Mermin), tomography, quantum key distribution (sifting, error rate, key rate), phase sensitivity, custom Python. Export to CSV and time-tag files.

A custom Python block runs real code. Scripts from an opened file never run without your confirmation.

Pulsed events are sampled from the exact pattern probabilities. Continuous-wave events are exact for singles and pairs, approximate for higher orders.

## 9. Interface and experience (on hold)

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

## 10. Phases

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

## 11. Risks

| Risk | Answer |
|---|---|
| Cost grows fast with modes and photons | Solve only what detectors need, truncate with a reported error, cancel button |
| Rewriting breaks what works | Saved results from phase 0 are compared after every change |
| Frequency-shifting parts (modulators) couple frequencies | Designed into the network layout in phase 3, not bolted on |
| "Exactly like the real world" cannot be proven | Validate against textbook and published results; let you calibrate parameters to your hardware |
| Python bundling makes a large installer | Accepted; measure in phase 8 |
| Many libraries break each other or go unmaintained | Exact pinned versions; each is optional; the standard bundle needs only NumPy and SciPy |
| Providers disagree because of conventions | One conversion and one shared test per provider |

## 12. Not in this plan

Atoms and matter (cavity QED, quantum memories, NV centres), ultrafast nonlinear optics beyond SPDC and frequency doubling, free-space turbulence over long links, macOS and Linux builds, multi-user editing. Any can be added later. Also not planned: turning a circuit into an optical bench automatically.

## 13. Decisions

Settled: physics first; new interface and desktop app on hold; swappable backends; quantum circuit mode; Julia as an option.

Open:
1. **Circuit mode now:** Python and JSON only, or also a simple page in the current interface?
2. **"Expandable table"** is read here as a bigger optical table. Did you mean a data table?
3. **Ideal mode:** keep the auto-overlap (assumed), or should alignment errors still count?
4. **Anything from section 12 you need?**
