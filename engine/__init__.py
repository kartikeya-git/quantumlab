"""Quantum-optics engine.

1. Trace every beam in 3D. Each beam segment becomes a node of a network, and each surface a
   2x2 (polarisation) frequency-dependent matrix between nodes.
2. Solve the whole network at every frequency, x = A x + sources. Loops (cavities) are
   solved exactly, not by counting round trips.
3. Down-conversion mixes a(w) with a+(wp - w). Its output is a multimode Gaussian state, held
   as the normally ordered covariance C(w) = <: x x+ :> with x = (a(w), a+(wp - w)).
4. Detector rates and n-fold coincidences follow from normally ordered cumulants, which add
   up over independent sources. Emitters (Fock states) use photon permutations instead.

Field amplitudes are in sqrt(photons/s).
"""
import numpy as np

import backends

from . import effects

from .bench import Bench, Graph, solve
from .feedforward import FeedForward, controlled
from .measure import Measurement
from .modes import ModeMeasurement, needed as needs_modes
from .pulsed import PulsedMeasurement, is_pulsed


def measure(scene, settings):
    """The solver a bench needs: continuous light, or light in pulses."""
    if needs_modes(scene, settings):
        return ModeMeasurement(scene, settings)
    cells = controlled(scene)
    if not is_pulsed(scene):
        m = Measurement(scene, settings)
        if cells:
            m.bench.warn("A detector can only switch a Pockels cell with pulsed light or photon sources. The cell is left on.")
        return m
    return FeedForward(scene, settings, cells) if cells else PulsedMeasurement(scene, settings)


def cluster(m, ask):
    """Covariance of several homodyne detectors and, for a graph between them, the cluster nullifiers."""
    ids = [str(i) for i in ask.get("detectors", [])]
    if not 2 <= len(ids) <= 8 or len(set(ids)) != len(ids) or any((i, "A") not in m.chans for i in ids):
        raise ValueError("Choose two to eight different homodyne detectors")
    n = len(ids)
    V = m.quadratures(ids)
    out = dict(detectors=ids, covariance=V.round(6).tolist(), nullifiers=[])
    edges = [(int(a), int(b)) for a, b in ask.get("edges", []) if 0 <= int(a) < n and 0 <= int(b) < n and int(a) != int(b)]
    if edges:
        for i in range(n):  # nullifier of node i: p_i minus the x of its neighbours
            near = {b for a, b in edges if a == i} | {a for a, b in edges if b == i}
            v = np.zeros(2 * n)
            v[n + i] = 1
            v[list(near)] = -1
            got = float(v @ V @ v)
            out["nullifiers"].append(dict(detector=ids[i], variance=got, db=10 * np.log10(max(got / float(v @ v), 1e-12))))
    return out


def _run(scene, settings, solver, check=False):
    with np.errstate(all="ignore"), backends.using_solver(solver):
        m = measure(scene, settings)
        out = dict(detectors=m.detectors(), coincidences=m.coincidences(), warnings=m.bench.warnings, hazards=m.bench.hazards)
        if not m.fast:
            out["beams"], out["fibers"] = m.beams()
            out["histogram"] = m.histogram()
            if isinstance(m, PulsedMeasurement):
                out["pulsed"] = m.summary()
            elif isinstance(m, ModeMeasurement):
                out["modes"] = m.summary()
            elif settings.get("cluster"):
                out["cluster"] = cluster(m, settings["cluster"])
            if check and isinstance(m, Measurement):
                from .checks import checks  # the Precision bundle's libraries are only loaded when asked for
                out["checks"] = checks(scene, m)
        effects.apply(m, out, isinstance(m, PulsedMeasurement))
    return out


def _difference(a, b):
    """Largest relative disagreement between two runs, over every number an instrument would show."""
    worst = 0.0
    pairs = [(a["detectors"][k].get(key), b["detectors"][k].get(key), 1.0 if key == "noise_db" else 1e-12)
             for k in a["detectors"] for key in ("photon_flux", "power_w", "rate", "noise_db")]
    pairs += [(x["rate"], y["rate"], 1e-12) for x, y in zip(a["coincidences"], b["coincidences"])]
    for x, y, floor in pairs:
        for u, v in zip(np.ravel(x if x is not None else []), np.ravel(y if y is not None else [])):
            worst = max(worst, abs(u - v) / max(abs(u), abs(v), floor))
    return float(worst)


def trace_fast(scene, settings=None):
    """Geometry-only 3D beam trace (< 5 ms) for 60 fps live dragging without running the quantum solve."""
    import optics as O
    from .util import FREE_END, TWOPI

    settings = settings or {}
    mode = settings.get("mode") or scene.get("mode") or "real"
    if mode == "theory":
        mode = "ideal"
    bench = Bench(scene, mode)
    out, fib = [], {}

    for c in bench.comps:
        if c.type not in ("laser", "emitter", "sld", "fock", "entangled"):
            continue
        lam = c.p["wavelength_nm"] * 1e-9
        g = Graph(bench, lam)
        sh = O.Shape.waist(lam, c.p["waist_mm"] * 1e-3)
        if c.type == "laser":
            flux = max(1.0, (c.p["power_mw"] * 1e-3) / (O.HBAR * TWOPI * O.C / lam))
            g.node("free", (c.id, "out"), c.pos, c.x, sh, flux)
        elif c.type == "sld":
            flux = max(1.0, (c.p["power_mw"] * 1e-3) / (O.HBAR * TWOPI * O.C / lam))
            g.node("free", (c.id, "out"), c.pos, c.x, sh, flux)
        elif c.type == "emitter":
            flux = max(1.0, c.p["rep_mhz"] * 1e6 * max(c.p["brightness"], 1e-3))
            g.node("free", (c.id, "out"), c.pos, c.x, sh, flux)
        elif c.type == "fock":
            flux = max(1.0, c.p["rep_mhz"] * 1e6 * c.p["photons"] * max(c.p["brightness"], 1e-3))
            g.node("free", (c.id, "out"), c.pos, c.x, sh, flux)
        elif c.type == "entangled":
            flux = max(1.0, c.p["rep_mhz"] * 1e6 * max(c.p["brightness"], 1e-3))
            ports = 3 if c.p["state"] in ("GHZ", "W") else 2
            offs = (-0.008, 0.008) if ports == 2 else (-0.012, 0.0, 0.012)
            for idx, dy in enumerate(offs):
                g.node("free", (c.id, f"out{idx}"), c.pos + dy * c.y, c.x, sh, flux)
        g.trace()
        kind = "laser" if c.type == "laser" else "thermal" if c.type == "sld" else "photon"
        for n in g.nodes:
            if n.flux < 0.1:
                continue
            if n.kind == "free":
                L = FREE_END if n.end is None else n.end
                e = n.pos + L * n.k
                out.append(dict(kind=kind, nm=g.lam * 1e9, flux=n.flux, a=(n.pos * 1e3).tolist(), b=(e * 1e3).tolist(),
                                w=[n.shape.w * 1e3, n.shape.travel(L).w * 1e3], open=n.end is None))
            elif n.kind == "fiber":
                f = fib.setdefault(bench.cables[n.key[0]][0], dict(flux=0.0, nm=0.0))
                if n.flux > f["flux"]:
                    f["nm"] = g.lam * 1e9
                f["flux"] += n.flux
    return dict(beams=out, fibers=fib, warnings=bench.warnings, hazards=bench.hazards)


def simulate(scene, settings=None):
    """settings: mode ('real' | 'ideal'), bundle, solve (overrides the bundle), verify, formula {source, detector}."""
    settings = settings or {}
    bundle = backends.bundle(settings.get("bundle") or "standard")
    solver = settings.get("solve") or bundle["solve"]
    out = _run(scene, settings, solver, bundle.get("checks", False))
    out["computed_by"] = dict(solve=solver)
    if settings.get("verify"):
        other = "numba" if solver == "numpy" else "numpy"
        out["verify"] = dict(solve=other, max_relative_difference=_difference(out, _run(scene, dict(settings, fast=True), other)))
    ask = settings.get("formula")
    if ask:
        from .formula import formula  # SymPy is only loaded when a formula is wanted
        out["formula"] = formula(scene, settings, str(ask["source"]), str(ask["detector"]))
        out["computed_by"]["formula"] = "sympy"
    return out
