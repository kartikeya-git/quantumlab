# QuantumLab

A 3D optical table for quantum-optics experiments, and a quantum-circuit editor. Python does the physics, the browser shows it.

## Run

Double-click `start.bat` (or run `.\start.bat`). It opens http://127.0.0.1:8765. It needs Python 3.12 or [uv](https://docs.astral.sh/uv/). The first run downloads the libraries into `.venv` (about 1.2 GB on disk; PyTorch is the largest).

Three tools are optional. Each goes into its own folder inside the project:

```powershell
.venv\Scripts\python setup_extras.py julia finesse sequence
```

`julia` (about 2.7 GB) is needed for the Julia bundle, `finesse` (about 1.9 GB) for the Precision bundle's cavity check, `sequence` (about 0.5 GB) for the two-node network link.

## Optical bench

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

## Circuits

Open **Circuits** at the top. Pick a gate, then click the wires: control first, then target. Click a gate to edit it. With the keyboard, tab to the circuit, move with the arrows and press Enter.

- Gates, custom unitaries (in the **Code** tab), measurement, gates conditioned on a measured bit, reset and noise channels.
- Results: probabilities, sampled counts, state vector, Bloch vectors, density matrix, expectation values.
- **Code** reads and writes JSON and OpenQASM 2 (without custom gate definitions).
- Angles can be expressions such as `pi/4` or names such as `theta`.

From Python: `from circuits import run; run.simulate({"circuit": {...}, "settings": {...}})`.

## Real and ideal

The **Real / Ideal** switch works on both pages.

- **Bench:** ideal mode removes losses, leakage, linewidth, dark counts, jitter, dead time, fibre loss and dispersion, and clipping, and forgives misalignment up to 1 mm and 1 mrad. Your values are kept. Any single part can be set to stay real or ideal. **Sweep → Compare real and ideal** draws both curves.
- **Circuits:** real mode applies the gate errors, T1, T2 and readout error you enter. Ideal mode drops them and ignores noise operations.

## Theory mode and equations

**Theory** is the third position of the switch on the bench. The layout only says what connects to what; every part is ideal, and the **Equations** panel writes the experiment as a textbook would: each part's operator rule, the state after it, detection probabilities as formulas, and a plot against any angle, phase or coefficient. Click a step to select its part.

The **Equations** button shows the same panel in Real and Ideal modes, with the engine's own matrices and amplitudes, and the Theory value beside each detector. On the circuit page it shows each gate's matrix and the state after it (up to 6 qubits and 60 operations).

- Books differ by phases. The conventions used are printed at the top of the panel and match the engine.
- Lenses, irises, plates and collimators are the identity; fibres have no birefringence or loss. The panel says so.
- Pairs are written as the one-pair part of the state, given that a pair was made. Squeezed light has a free parameter s.
- Cylindrical lenses, mode converters and non-vortex SLM patterns have no textbook model and are the identity.
- Very long formulas are not written out; their value is still given. The Sagnac source takes about 25 s.
- Pair, thermal and doubled light have no step-by-step state in Real and Ideal modes.

## Bundles and Verify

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

## What the bench simulates

- Every beam is traced in 3D as a Gaussian beam, so misalignment, lenses, apertures and fibre coupling matter.
- The whole optical network is solved at each frequency, so cavities and loops are exact, not counted round trip by round trip.
- **Continuous light:** pair crystals produce Gaussian (squeezed) states, single-photon emitters use photon wavefunctions.
- **Pulsed light:** pulsed lasers, photon-number sources, NOON, Bell, GHZ and W sources. Pair crystals have a joint spectrum (with phase matching computed from the crystal if asked), a Schmidt number and high gain. Pockels cells can switch on earlier detector clicks.
- **Beam modes:** Hermite-Gauss and Laguerre-Gauss laser modes, spiral plate, light modulator, q-plate, cylindrical lens, mode converter and sorter, multimode fibre, cavities with their own mode.
- **Detectors:** efficiency, dark counts, jitter and its tail, dead time, afterpulses, gating, camera noise, spectrometer resolution, homodyne dark-noise clearance. Click times can be recorded and processed.
- **Real-lab effects** (real mode): mirror coatings against wavelength and polarisation, uncoated-face reflections, drift and vibration, and warnings for clipping, damage and light returning into a laser.
- Material dispersion uses published Sellmeier equations. Metal mirror indices are approximate.

## Limits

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

## Check the physics

```powershell
.venv\Scripts\python -m pytest
```

Compares the bench with closed-form results (Malus, Fabry–Pérot, Hong–Ou–Mandel, Bell, Franson, squeezing and others) and with saved results of every experiment, and each circuit library with NumPy. Tests that need Julia, Finesse or SeQUeNCe are skipped until `setup_extras.py` has run. After an intended physics change, save the results again with `.venv\Scripts\python tests\test_reference.py`.

## Files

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
