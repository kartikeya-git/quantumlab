# Quantum simulation libraries, and what QuantumLab should use

Survey of 25 December 2026. Release dates, archive flags and install checks come from PyPI, GitHub and a dry-run install. Descriptions come from project summaries, web search and background knowledge. Only NumPy, SciPy, Numba, The Walrus and QuTiP were installed, and only NumPy, Numba and The Walrus were exercised.

## Verdict

- **Engine:** our own, in Python. No library found here takes a 3D optical bench and solves it.
- **Libraries:** they plug in per job, as alternatives or as checks, and are grouped into bundles ([PLAN.md](PLAN.md) §4, which also says what installs where).
- **Julia:** an optional backend, late in the plan.
- **SymPy:** exact values and formulas for small systems, not larger circuits (PLAN.md §4.4).

## Python: photonics and quantum optics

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

## Python and Rust: photon-pair sources

| Library | What it does | Status | Use for us |
|---|---|---|---|
| [SPDCalc](https://spdcalc-py.readthedocs.io/en/latest/quickstart.html) | Phase matching, joint spectrum, Schmidt number (Rust core) | Python package from 2024; no 3.15 | Referee for phase matching |
| [NeedALight](https://github.com/polyquantique/needalight) | Pulsed and high-gain down-conversion | Small research project (2026) | Method reference |
| pyJSA | Joint spectrum in PPLN waveguides | Last release 2023 | None |
| custom-poling | Poling patterns for pure photons | Last release 2023 | Later, maybe |

## Classical optics (needed for beams, modes and diffraction)

| Library | What it does | Status | Use for us |
|---|---|---|---|
| Finesse 3 | Interferometers with higher-order modes, misalignment, mismatch | Active (Nov 2026); no 3.15 package | Best referee for beam modes |
| PyKat | Older Finesse wrapper | Last release 2022 | None |
| diffractio, LightPipes, POPPY, HCIPy, prysm | Wave diffraction and propagation | Mixed; diffractio and POPPY active | Referee for diffraction |
| [pyMMF](https://github.com/wavefrontshaping/pyMMF), ofiber | Fibre modes | Active | Multimode fibre |
| SAX, Simphony, PhotonTorch | Integrated-circuit scattering | Varies | None, chip-oriented |

## Open systems, circuits, networks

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

## Outside Python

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

## Existing products closest to QuantumLab

None was tried.

| Product | From the description |
|---|---|
| [Quantum Flytrap Virtual Lab](https://arxiv.org/abs/2203.13300v1) | Browser optical table, up to three entangled photons |
| [Virtual Quantum Optics Laboratory](https://www.arxiv.org/abs/2105.07300) (UT Austin) | Browser table; Gaussian states, threshold detectors |
| [Quantum Optics Simulator](https://people.stfx.ca/pmarzlin/QOLab/instructions.html) (St. Francis Xavier) | Teaching tool for single-photon experiments |

## Benchmarks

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

## Check of the proposed method

Click probabilities computed with determinants (PLAN.md §6.1) on a lossy six-mode squeezed-light interferometer, two modes per detector, agreed with The Walrus to 6 × 10⁻¹⁶. The permanent form gave Hong–Ou–Mandel coincidence 0 for identical photons and 0.5 for distinguishable ones. This tests the mathematics, not yet the 3D bench feeding it.
