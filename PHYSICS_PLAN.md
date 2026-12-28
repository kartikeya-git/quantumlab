# QuantumLab: plan for the remaining physics (phases 3 to 7)

Status, 26 December 2026: **approved and built**, in the order 3, 4, 6, 5, 7. Where a phase fell short of this plan, the limit is listed in [README.md](README.md); the largest are that beam modes keep one beam parameter for both directions, and pair sources on beam-mode benches only report their angular momentum. It details the phases listed in [PLAN.md](PLAN.md) §10. The new interface ([UI_PLAN.md](UI_PLAN.md)) waits until these are done.

## 1. Short version

| Phase | You will be able to | The one hard part |
|---|---|---|
| 3 Pulsed and multi-photon | Use pulsed lasers, get pair sources from crystal physics, see joint spectra, count photon numbers | A new solver for pulsed light |
| 4 Entangled states | Build NOON, GHZ, W and cluster states, do tomography and teleportation | Superpositions of photon-number states; feed-forward |
| 5 Beam modes | Use higher beam modes, orbital angular momentum, real cavity modes | Every optic becomes a matrix over many modes |
| 6 Detection and networks | Get time-stamped events, process them, run Bell and key-distribution analyses | Event statistics that match the exact rates |
| 7 Realism | See coatings, drift, vibration, ghost beams and locking | Each effect checked by hand calculation |

**Order:** 3 → 4 → 6 → 5 → 7. Phase 4 needs the solver of phase 3. Phase 6 is moved before 5: it builds directly on 3, and 5 changes the core of the network solve.

## 2. Where the engine stands

| It does | It cannot |
|---|---|
| Traces beams in 3D and solves the whole network exactly at each frequency, including loops and dispersion | Pulsed pumps |
| Continuous-wave pair and thermal light as Gaussian states | Joint spectra, Schmidt modes |
| Single-photon emitters as wavefunctions in time | Photon-number states above one photon per source |
| Click rates and coincidences up to 4 detectors (3 and more assume a long window) | Photon-number counting, general click patterns |
| One transverse beam shape per beam; 2×2 polarisation matrices | Higher modes, mode mixing |

The existing continuous-wave solver stays as it is. Its saved results for all experiments must not change.

## 3. The new core: the pulse solver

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

## 4. Phase 3: pulsed and multi-photon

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

## 5. Phase 4: entangled states

| Step | What | Proof | Size |
|---|---|---|---|
| 4a | Fock source with N photons; ideal **NOON, GHZ, W** source | NOON fringes are N times finer than λ | M |
| 4b | The same states **made physically:** Hong–Ou–Mandel (NOON, N = 2), coherent plus squeezed light (higher N), pairs fused on polarising splitters (GHZ, W), with their extra pairs | Ideal GHZ gives a Mermin value of 4 | M |
| 4c | **Feed-forward:** a herald sets a Pockels cell or switch. Solved exactly, one bench solution per outcome. A warning if the electronics would be slower than the optical delay | Ideal teleportation has fidelity 1 on the outcomes linear optics can identify | L |
| 4d | **States from the bench:** polarisation, path and time-bin qubits, up to 4 parties; fidelity, negativity, witnesses, maximum-likelihood tomography | Known states are recovered | M |
| 4e | **Multimode squeezed light:** joint covariance over several homodyne detectors, cluster states | Nullifier variances of a two- and four-mode cluster | M |

## 6. Phase 6: detection chain and networks

| Step | What | Proof | Size |
|---|---|---|---|
| 6a | **Detector types:** silicon and InGaAs single-photon (afterpulsing, jitter tail, dead time, gating), superconducting nanowire, camera noise, spectrometer resolution, homodyne noise | Each parameter against a hand calculation | M |
| 6b | **Time-tagged events,** sampled from the exact probabilities | Counted rates agree with the solver within statistics | L |
| 6c | **Processing chain:** delay, gate, coincidence, veto, herald, histogram, counter, as a JSON graph | Same numbers as the built-in coincidence counter | M |
| 6d | **Analysis:** visibility fit, CHSH and Mermin, tomography from counts, BB84 and E91 (sifting, error rate, key rate) | An intercept-and-resend attack on BB84 gives 25 % errors | M |
| 6e | **Networks:** SeQUeNCe as an optional download | A two-node link agrees with the bench | M |

Pulsed events are exact. Continuous-wave events are exact for single counts and pairs, and approximate above that; the result says so. A block that runs your own Python code is left out: it would let an opened file run code. Events export to CSV.

## 7. Phase 5: beam modes

| Step | What | Proof | Size |
|---|---|---|---|
| 5a | Hermite–Gauss basis with separate x and y beam parameters; the network solves blocks of 2 × modes instead of 2 | With one mode, every saved result is unchanged | XL |
| 5b | Misalignment, mismatch and apertures mix modes; the power lost to truncation is shown | Tilt and offset against analytic overlaps | M |
| 5c | **New parts:** spiral phase plate, spatial light modulator, q-plate, cylindrical lens, mode converter, mode sorter, multimode fibre | A spiral plate puts π/4 of a Gaussian beam into the lowest ring mode | L |
| 5d | **Cavities** find their own eigenmode | Mode spacing and coupling agree with Finesse | M |
| 5e | Orbital angular momentum in pair sources | It is conserved | M |

Modes are used only when a bench needs them, because cost grows roughly with the cube of their number. Slits keep the current diffraction integral. The treatment is paraxial: large angles are outside it.

## 8. Phase 7: realism

| Step | What | Size |
|---|---|---|
| 7a | Mirror and splitter coatings against wavelength, with s/p phase shifts | M |
| 7b | **Lab clock:** thermal drift and vibration move phases in time; counts wander | M |
| 7c | Ghost reflections from uncoated faces | M |
| 7d | **Locking:** photodiode, piezo and controller on an interferometer or cavity | M |
| 7e | Part presets with typical datasheet values, labelled typical; warnings for saturation, damage, clipping, back-reflection | S |

All of these are off in ideal mode.

## 9. Rules for every phase

- One phase at a time. Each ends with all tests passing and a short report before the next.
- Each new number is tested against a formula or a second library, not against itself.
- Real and ideal mode are defined for every new parameter.
- New features get simple controls and result views in today's pages: a joint-spectrum map, photon-number bars, a list form for the processing chain.
- An approximation or a limit is written in the result, never silent.

## 10. Downloads

| What | Why | Size |
|---|---|---|
| The Walrus (5 small packages) | Independent check of hafnians and permanents, in tests | Small |
| SeQUeNCe (about 100 packages, including Jupyter parts) | Network provider in phase 6e | Large; optional, like Julia |

Neither changes the version of anything already installed (checked without installing).

## 11. Limits and risks

| Limit or risk | Answer |
|---|---|
| About 12 to 20 detectors in one pattern; about 15 photons in number states | Estimates, to be measured in 3a; beyond them the app says so |
| Phase 5 changes the core solve | Done after the others, behind the one-mode default |
| Mixed continuous-wave and pulsed sources | Continuous light counts as a steady background in the pulse window; no interference between the two is computed |
| "Exactly like the real world" cannot be proven | Textbook checks, second libraries, and calibration fields for your hardware |

Not planned: atoms and matter, Kerr effects and other ultrafast nonlinear optics, turbulence.

## 12. Decisions for you

1. **Order** 3 → 4 → 6 → 5 → 7, or strictly by number?
2. **Commit first?** Everything since the first commit is uncommitted. One commit before phase 3 gives a point to return to.
3. **Downloads:** The Walrus at 3a; SeQUeNCe only when phase 6e is reached.
