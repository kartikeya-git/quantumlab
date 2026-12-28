# Theory mode and equations: plan

Status: approved and built (stages T1 to T4). Differences from this plan: no separate state-vector view beyond the kets and, for photon pairs, the density matrix; "put my settings in as numbers" applies to results only. See README.md.

## What it is

A third position on the switch: **Real / Ideal / Theory**.

Theory mode reads your bench as a textbook would. The layout only says which output goes to which input. There is no beam size, loss, dispersion, noise or detector flaw. States are written in Dirac notation and carried exactly, with symbols, from the source to the detectors.

Example, two photons on a 50:50 splitter:

    |ψ₀⟩ = a† b† |0⟩ = |1,1⟩_ab
    splitter:  a† → (c† + i d†)/√2,   b† → (i c† + d†)/√2
    |ψ₁⟩ = (i/2)(c†² + d†²)|0⟩ = (i/√2)(|2,0⟩ + |0,2⟩)_cd
    P(one click at c and one at d) = 0

## What you see

An **Equations** panel beside the 3D view.

- Modes are named a, b, c, ... and labelled on the beams in 3D.
- One block per step: the part, its operator equation, the state after it.
- At the end: detection probabilities, mean photon numbers, g² and coincidences as formulas.
- A plot of any result against any symbol (angle, phase, reflectivity, delay).
- Symbols by default; a toggle puts your settings in as numbers.
- State vector and density matrix views, where they are small enough to read.
- Clicking a block highlights the part; clicking a part jumps to its block.

## Choices made (change any of them)

1. **Phases are symbols** (φ₁, φ₂), with values from the part settings. Drawn distances do not set them.
2. **Photons have wavepackets.** Formulas contain the overlap γ = ⟨f|g⟩. Its value comes from the delay between the arms, with a Gaussian packet. Without this a delay stage does nothing and the Hong–Ou–Mandel dip cannot be swept.
3. **Same sign and phase conventions as the engine**, printed in the panel, so Theory and Ideal give the same numbers. Books differ by phases here.
4. **Every part has a textbook model or says it has none.** Lens and iris are the identity and say so. Nothing is skipped silently.

## Equations in the other modes

"Side by side" in Real and Ideal means the same panel, showing the model in use:

- Each part's matrix with this run's numbers, including loss, leakage and phase error.
- The amplitude on each beam, for lasers and single-photon sources.
- For pair, pulsed and Gaussian-beam calculations: part equations and final formulas, but no step-by-step state. The panel says so.
- Each detector result with the Theory value next to it, so the difference is visible.

The circuit page gets the same: each gate's matrix and the state after it.

## Stages

Each stage ends with all tests passing and a short report.

| Stage | Contents | Checked by |
|---|---|---|
| **T1** | `engine/theory.py`, the panel. Fock, single-photon, coherent, NOON, Bell, GHZ and W states. Mirrors, splitters, PBS, wave plates, polarisers, phase, fibre, delay, detectors | Textbook formulas (Mach–Zehnder, Malus, Hong–Ou–Mandel); equal to Ideal mode |
| **T2** | Photon pairs, squeezed and thermal light, homodyne, cavities and loops, CHSH and tomography derivations, feed-forward | Every built-in experiment derives |
| **T3** | Slits, grating and camera, beam modes, frequency doubler, modulators, spectrometer | Analytic formulas |
| **T4** | Equations panel in Real and Ideal modes and on the circuit page | Panel numbers equal solver numbers |

## Tried already

A throwaway script used the current beam graph and SymPy:

- Mach–Zehnder: both output amplitudes as formulas in r, t and the phases.
- Fabry–Pérot: the Airy form t₁t₂e^{iφ} / (1 + r₁r₂e^{i(φ₁+φ₂)}), loop solved exactly.
- Hong–Ou–Mandel layout: coincidence 0 for identical photons, 0.5 for distinguishable.

So the layout can drive the theory and no second editor is needed.

## Limits

- Formulas grow fast with photon number and loops. Past a readable size the panel shows numbers and says so.
- Typesetting uses KaTeX, stored in `static/vendor` (about 600 KB, from the npm registry, MIT licence). It is a download.
- The panel goes into today's page. `UI_PLAN.md` stays on hold.
