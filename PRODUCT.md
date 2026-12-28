# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Researchers, physics students, and curious builders who construct, align, and analyze real quantum-optics breadboard experiments and multi-qubit quantum circuits interactively.

## Product Purpose

QuantumLab Studio is a unified interactive laboratory combining a 3D WebGPU quantum-optics bench (47 parametric optical components, 14 verified physics presets, real-time ray tracing, live detector counts, coincidences/`g²(0)`, Anatomy interactive cutaways, and symbolic KaTeX derivations) with a quantum-circuit studio (draggable gate composer, per-layer state scrubber, Bloch spheres, density-matrix analysis, OpenQASM 2, and SymPy proofs). Success means the user can place optics or gates, tune physical parameters, inspect internal hardware physics, compare Real vs Ideal vs Theory results, complete guided lab challenges, and export publication-grade lab reports without chrome clutter getting in the way.

## Positioning

Unlike toy educational applets or static code-only notebooks, QuantumLab Studio couples real physically calibrated optical hardware models and real quantum simulators (`optics.py`, `engine/theory.py`, `circuits/`) to live interactive 3D/SVG instrumentation, interactive Anatomy hardware cutaways, and simultaneous closed-form symbolic proofs in one desktop-class workspace.

## Operating Context

Used equally in bright daylight desks/labs and dim/dark study environments; both light and dark modes must feel like equally authentic, purposeful physical environments rather than an inverted afterthought. Core workflows include dragging 3D optical parts onto a 25 mm breadboard, scrubbing continuous phase/angle controls, inspecting live detector splits and `g²(0)` coincidences, stepping through symbolic beam-path derivations, switching cleanly to multi-qubit circuits (`Probs`, `Bloch`, `Rho`, `Math`, `QASM`), and exporting lab reports.

## Capabilities and Constraints

- Full-stack Python FastAPI + WebSocket physics backend (`api.py`, `optics.py`, `circuits/`) with React 19 + TypeScript + Three.js `WebGPURenderer` + vendored Anatomy kit (`iso-kit`, `lathe`, `tube`, `gl`) frontend (`web/`).
- Standing physics constraints: never alter physical accuracy or `tests/reference.json.gz`; every device supports Real and Ideal modes; equations appear beside results; never animate a single photon as a classical particle choosing one interferometer arm.
- Preserve all existing capabilities: 3D WebGPU bench + 2D Anatomy Isometric view, 47 draggable 3D Anatomy part icons, 8 WebGL Anatomy cutaways (bench popover + inspector dock + full-screen theater), live sweep oscilloscope, React Flow BNC patch-bay, guided lab challenges across presets, Lab Report export (PDF/Markdown/PNG), and full Circuits Studio.
- Explicit user anti-reference: must completely eliminate the generic dark-mode SaaS dashboard / floating rounded-pill AI-slop look.

## Brand Commitments

- Name: **QuantumLab** (QuantumLab Studio).
- Tone: authentic scientific instrument & studio precision — clear, direct, technically accurate, zero marketing fluff.
- Craft benchmark (user-confirmed): sit alongside **Apple Pro Apps (Logic Pro / Final Cut / macOS Sequoia), Raycast, Linear, Figma, and Framer** — flush docked desktop-studio geometry, true neutral titanium dark & luminous light modes, crisp `1px` structural hairlines, sculpted tactile controls, and zero floating-pill AI-slop chrome.

## Evidence on Hand

- 47 parametric Blender 5.3 optical CAD models (`static/models.bin`) and 14 physics-verified optical presets (`/api/catalog`).
- 8 real Anatomy WebGL cutaways (`static/mockups/anatomy-*.html`) + vendored Anatomy kit (`web/src/anatomy/`).
- Full live Python quantum-optics & circuit simulation server (`api.py` on port `8765`, verified test suite).

## Product Principles

- The optical breadboard and circuit diagram are the undisputed hero; UI chrome docks cleanly and never competes with or obscures the active experiment.
- Both Light (daylight studio) and Dark (darkroom lab) are first-class physical environments with deliberate, committed materiality.
- Data density is a virtue when structured with typographic precision, aligned columns, and crisp visual hierarchy—never nested boxed-card clutter.
- Controls behave like real, trustworthy desktop studio tools with unambiguous affordances, zero decorative neon glows, and instant tactile feedback.
