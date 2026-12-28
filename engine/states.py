"""Quantum states read off the bench.

polarisation: tomography as done in a lab. A virtual analyser is put in front of each chosen
detector, the bench is measured once per setting, and the density matrix follows by linear
inversion. In real mode it therefore includes accidentals, dark counts and imperfect parts;
detector dead time is corrected for.

homodyne: the sideband mode a balanced homodyne detector looks at is Gaussian, so its noise at
three local-oscillator phases fixes the whole state, written out in photon numbers.
"""
import contextlib
import itertools
import math

import numpy as np

import backends

from .feedforward import FeedForward
from .fock import all_click
from .pulsed import PulsedMeasurement
from .util import shift


ANALYSERS = {"H": np.array([1, 0], complex), "V": np.array([0, 1], complex),
             "D": np.array([1, 1], complex) / math.sqrt(2), "R": np.array([1, 1j]) / math.sqrt(2)}
BELL = {"Φ+": [1, 0, 0, 1], "Φ−": [1, 0, 0, -1], "Ψ+": [0, 1, 1, 0], "Ψ−": [0, 1, -1, 0]}
PURE = 0.99  # above this purity a state vector is given too
MAX_CUTOFF = 60


def _measure(scene, settings, **extra):
    from . import measure
    return measure(scene, dict(settings, fast=True, histogram=None, **extra))


def _complex(a):
    return dict(re=np.real(a).round(12).tolist(), im=np.imag(a).round(12).tolist())


def _summary(rho, warnings):
    """What holds for any density matrix: purity, entropy and, if it is pure, the state vector."""
    values, vectors = np.linalg.eigh(rho)
    purity = float((values**2).sum())
    out = dict(density_matrix=_complex(rho), purity=purity, warnings=warnings,
               entropy=float(sum(-v * math.log2(v) for v in values if v > 1e-12)))
    if purity > PURE:
        psi = vectors[:, -1]
        lead = psi[np.argmax(np.abs(psi) > np.abs(psi).max() - 1e-9)]
        out["statevector"] = _complex(psi * abs(lead) / lead)
    return out


def concurrence(rho):
    flip = np.fliplr(np.diag([-1, 1, 1, -1]))  # sigma_y x sigma_y
    roots = np.sort(np.sqrt(np.abs(np.linalg.eigvals(rho @ flip @ rho.conj() @ flip))))[::-1]
    return float(max(0.0, roots[0] - roots[1:].sum()))


def negativity(rho, qubit, n):
    """(trace norm of the partial transpose of one qubit - 1) / 2: above zero means entangled with the rest."""
    T = rho.reshape((2,) * (2 * n))
    T = np.swapaxes(T, qubit, n + qubit).reshape(rho.shape)
    return float(max(0.0, (np.abs(np.linalg.eigvalsh(T)).sum() - 1) / 2))


def entanglement(rho, n):
    """Measures and witnesses for n qubits."""
    out = dict(negativity=[negativity(rho, q, n) for q in range(n)])
    if n == 2:
        out["concurrence"] = concurrence(rho)
        fidelity = {name: float(np.real(np.array(v) @ rho @ np.array(v)) / 2) for name, v in BELL.items()}
        best = max(fidelity, key=fidelity.get)
        out["bell"] = dict(name=best, fidelity=fidelity[best])
    if n >= 3:
        d = 1 << n
        ghz = max((float((rho[b, b] + rho[d - 1 - b, d - 1 - b]).real / 2 + abs(rho[b, d - 1 - b])), b) for b in range(d // 2))
        ones = [1 << i for i in range(n)]
        w = np.exp(1j * np.angle(rho[ones, ones[0]])) / math.sqrt(n)  # the best relative phases
        wf = float(np.real(w.conj() @ rho[np.ix_(ones, ones)] @ w))
        # a fidelity above these bounds cannot come from a state without n-party entanglement
        out.update(ghz=dict(fidelity=ghz[0], state=format(ghz[1], f"0{n}b"), witness=0.5 - ghz[0]),
                   w=dict(fidelity=wf, witness=(n - 1) / n - wf))
    if n == 3:  # <XXX - XYY - YXY - YYX>: local hidden variables reach at most 2, GHZ reaches 4
        out["mermin"] = dict(value=float(8 * rho[0, 7].real), best_phase=float(8 * abs(rho[0, 7])))
    return out


def mle(values, projectors, iterations=3000, tolerance=1e-11):
    """Most likely density matrix for measured counts, by the iterative R rho R method."""
    values = np.asarray(values, float)
    f = values / values.sum()
    d = len(projectors[0])
    w, V = np.linalg.eigh(sum(projectors))
    G = (V / np.sqrt(w)) @ V.conj().T  # the settings need not add up to the identity
    stack = np.array(projectors)
    total = stack.sum(axis=0)
    rho = np.eye(d, dtype=complex) / d
    for _ in range(iterations):
        p = np.einsum("kij,ji->k", stack, rho).real
        p = np.clip(p / np.trace(rho @ total).real, 1e-15, None)
        R = np.einsum("k,kij->ij", f / p, stack)
        new = G @ G @ R @ rho @ R @ G @ G
        new = (new + new.conj().T) / 2
        new /= np.trace(new).real
        done = np.abs(new - rho).max() < tolerance
        rho = new
        if done:
            break
    return rho


def density_matrix(rates, projectors):
    """Linear inversion of rate = Tr(rho P), made positive. Returns (rho with trace 1, total rate)."""
    d = len(projectors[0])
    rho = np.linalg.solve(np.array([P.T.ravel() for P in projectors]), np.array(rates, complex)).reshape(d, d)
    rho = (rho + rho.conj().T) / 2
    total = float(np.trace(rho).real)
    if total <= 1e-9:
        raise ValueError("These detectors register nothing together, so there is no state to reconstruct")
    values, vectors = np.linalg.eigh(rho / total)
    values = values.clip(0)  # rounding and dead time can leave tiny negative eigenvalues
    return (vectors * (values / values.sum())) @ vectors.conj().T, total


def _projectors(choice):
    P = np.ones((1, 1))
    for c in choice:
        P = np.kron(P, np.outer(ANALYSERS[c], ANALYSERS[c].conj()))
    return P


def _one_beam(m, d):
    """A virtual analyser needs a detector that sees one beam, with H and V as its two components."""
    for nodes, B in m.chans[d].maps.values():
        if len(nodes) != 1 or B.shape != (2, 2) or np.abs(B - np.eye(2) * B[0, 0]).max() > 1e-9 * max(abs(B[0, 0]), 1e-300):
            return False
    return True


def _virtual_rates(m, parties):
    """Coincidence rate for every combination of analyser settings, from one solved bench.

    Each party is one qubit: the polarisation at a detector, two paths (two detectors, recombined by an
    ideal splitter and delay line), or two time bins at one detector (an ideal unbalanced interferometer).
    """
    ref = m.bench.by_id[parties[0]["detectors"][0]].p["delay_ns"]
    table, darks = [], []
    for party in parties:
        if party["kind"] == "time" and not party["delay_ns"]:  # the path difference the bench itself has
            sinks = [(g, i) for g in m.graphs if id(g) in m.chans[party["detectors"][0]].maps
                     for i in m.chans[party["detectors"][0]].maps[id(g)][0]]
            gap = max((g.tmax[i] for g, i in sinks), default=0) - min((g.tmin[i] for g, i in sinks), default=0)
            if gap <= 0:
                raise ValueError("Light reaches this detector at one time only, so there are no two time bins")
            party = dict(party, delay_ns=gap * 1e9)
        kind, dets = party["kind"], party["detectors"]
        d = dets[0]
        offset = (ref - m.bench.by_id[d].p["delay_ns"]) * 1e-9
        weight = m.gate(d, offset) if len(parties) > 1 else m.period(d)
        dark = m.dark(d, m.window if len(parties) > 1 else m.T)
        if kind == "time":  # record only the slot around the first bin, where the two paths of the analyser meet
            gap = party["delay_ns"] * 1e-9
            t = m.times(d) - m.tref.get(d, 0.0)
            weight, dark = ((t >= -gap / 2) & (t < gap / 2)).astype(float), m.dark(d, gap)
        Ms = {}
        for name, a in ANALYSERS.items():
            x, y = np.conj(a)
            if kind == "polarisation":
                fields = {g: (x * v[:, 0] + y * v[:, 1])[:, None, :] for g, v in m.Y[d].items()}
            elif kind == "path":
                other = m.Y[dets[1]]
                zero = np.zeros_like(next(iter(m.Y[d].values())))
                fields = {g: x * m.Y[d].get(g, zero) + y * other.get(g, zero) for g in set(m.Y[d]) | set(other)}
            else:
                delay = party["delay_ns"] * 1e-9
                s = int(round(delay / m.dt))
                part = np.exp(1j * m.W * (delay - s * m.dt))[:, None, None]  # the fraction of a time step
                fields = {g: x * v + y * shift(np.fft.ifft(np.fft.fft(v, axis=0) * part, axis=0), -s) for g, v in m.Y[d].items()}
            Ms[name] = m.overlaps(fields, weight, m.bench.by_id[d].p["eff"])
        table.append(Ms)
        darks.append(dark)
    rates, projectors = [], []
    for choice in itertools.product(ANALYSERS, repeat=len(parties)):
        rates.append(all_click(m.state, [table[i][c] for i, c in enumerate(choice)], darks) * m.rate)
        projectors.append(_projectors(choice))
    return rates, projectors


def qubits(scene, settings, parties):
    """Density matrix of one to four qubits read at single-photon detectors."""
    spads = {str(c["id"]) for c in scene.get("components", []) if c.get("type") == "spad"}
    clean = []
    for p in parties:
        kind = p.get("kind", "polarisation")
        dets = [str(d) for d in p.get("detectors", [])]
        if kind not in ("polarisation", "path", "time") or len(dets) != (2 if kind == "path" else 1) or not set(dets) <= spads:
            raise ValueError("Choose a single-photon detector for each qubit (two for a path qubit)")
        delay = float(p.get("delay_ns", 0))
        if kind == "time" and not 0 <= delay < 1e6:
            raise ValueError("The separation of the two time bins must be positive (0 takes it from the bench)")
        clean.append(dict(kind=kind, detectors=dets, delay_ns=delay))
    ids = [d for p in clean for d in p["detectors"]]
    if not 1 <= len(clean) <= 4 or len(set(ids)) != len(ids):
        raise ValueError("Choose one to four qubits on different single-photon detectors")
    n = len(clean)
    # Dead time would scale each setting differently (and hide everything when saturated); a lab corrects for it.
    scene = dict(scene, components=[dict(c, params=dict(c.get("params", {}), dead_ns=0)) if str(c["id"]) in ids else c
                                    for c in scene["components"]])
    polar = all(p["kind"] == "polarisation" for p in clean)
    m = _measure(scene, settings, coincidences=[])
    virtual = isinstance(m, PulsedMeasurement) and not isinstance(m, FeedForward) and all(_one_beam(m, d) for d in ids)
    if virtual:
        rates, projectors = _virtual_rates(m, clean)
        warnings = m.bench.warnings
    elif not polar:
        raise ValueError("Path and time-bin qubits need pulsed light or photon sources, one beam on each detector "
                         "and no detector-switched cells")
    else:  # one run of the bench per analyser setting
        rates, projectors = [], []
        for choice in itertools.product(ANALYSERS, repeat=n):
            analysers = {d: ANALYSERS[c] for d, c in zip(ids, choice)}
            m = _measure(scene, settings, analysers=analysers, coincidences=[ids] if n > 1 else [])
            rates.append(m.coincidences()[0]["rate"] if n > 1 else m.detectors()[ids[0]]["rate"])
            projectors.append(_projectors(choice))
            warnings = m.bench.warnings
    rho, total = density_matrix(rates, projectors)
    labels = dict(polarisation="HV", path="01", time="el")
    out = dict(_summary(rho, warnings), kind="polarisation" if polar else "qubits", rate=total, detectors=ids,
               basis=["".join(b) for b in itertools.product(*[labels[p["kind"]] for p in clean])])
    out.update(entanglement(rho, n))
    return out


def polarisation(scene, settings, detectors):
    """Density matrix of one photon at each of one to four single-photon detectors, in H and V."""
    return qubits(scene, settings, [dict(kind="polarisation", detectors=[d]) for d in detectors])


def gaussian_fock(vxx, vpp, vxp, cutoff):
    """Density matrix in photon numbers 0..cutoff-1 of a zero-mean Gaussian mode; vacuum has vxx = vpp = 1."""
    n = (vxx + vpp - 2) / 4
    m = (vxx - vpp + 2j * vxp) / 4
    det = (n + 1) ** 2 - abs(m) ** 2
    P, Q = 1 - (n + 1) / det, m / det
    r = np.zeros((cutoff, cutoff), complex)
    r[0, 0] = 1
    for k in range(2, cutoff, 2):
        r[0, k] = np.conj(Q) * math.sqrt(k - 1) * r[0, k - 2] / math.sqrt(k)
    for i in range(cutoff - 1):
        for j in range(cutoff):
            v = P * math.sqrt(j) * r[i, j - 1] if j else 0
            if i:
                v += Q * math.sqrt(i) * r[i - 1, j]
            r[i + 1, j] = v / math.sqrt(i + 1)
    return r / math.sqrt(det)


def homodyne(scene, settings, detector, cutoff=20):
    detector = str(detector)
    if not any(str(c["id"]) == detector and c.get("type") == "bhd" for c in scene.get("components", [])):
        raise ValueError("Choose a balanced homodyne detector")
    if not 2 <= int(cutoff) <= MAX_CUTOFF:
        raise ValueError(f"The photon-number cutoff must be between 2 and {MAX_CUTOFF}")
    noise = []
    for phase in (0, math.pi / 4, math.pi / 2):
        m = _measure(scene, settings, lo_phase=phase, coincidences=[])
        db = m.detectors()[detector]["noise_db"]
        if db is None:
            raise ValueError("The homodyne detector has no local oscillator, so it measures nothing")
        noise.append(10 ** (db / 10))
    v0, v45, v90 = noise
    vxx, vpp, vxp = v0, v90, v45 - (v0 + v90) / 2
    rho = gaussian_fock(vxx, vpp, vxp, int(cutoff))
    kept = float(np.trace(rho).real)
    low, high = np.linalg.eigvalsh([[vxx, vxp], [vxp, vpp]])
    photons = rho.diagonal().real
    out = dict(_summary(rho / kept, m.bench.warnings), kind="homodyne", detector=detector, cutoff=int(cutoff), captured=kept,
               covariance=[[vxx, vxp], [vxp, vpp]], mean_photons=(vxx + vpp - 2) / 4, photons=photons.tolist(),
               squeezing_db=10 * math.log10(low), antisqueezing_db=10 * math.log10(high),
               angle_deg=math.degrees(0.5 * math.atan2(2 * vxp, vxx - vpp)) % 180,  # direction of the largest noise
               purity=1 / math.sqrt(max(vxx * vpp - vxp * vxp, 1e-300)))
    out["basis"] = [str(k) for k in range(int(cutoff))]
    return out


@contextlib.contextmanager
def engine_context(settings):
    """The chosen bundle's linear-algebra solver, with floating-point warnings off, as for a simulation."""
    bundle = backends.bundle(settings.get("bundle") or "standard")
    with np.errstate(all="ignore"), backends.using_solver(settings.get("solve") or bundle["solve"]):
        yield


def state(request):
    """request: scene, settings, kind ('polarisation' with detectors, 'qubits' with parties,
    or 'homodyne' with detector and cutoff).
    without_polarisers takes the polarisers out first, so that they do not fix the answer."""
    scene = request["scene"]
    if request.get("without_polarisers"):
        scene = dict(scene, components=[c for c in scene.get("components", []) if c.get("type") != "polarizer"])
    settings = request.get("settings") or {}
    bundle = backends.bundle(settings.get("bundle") or "standard")
    with engine_context(settings):
        if request.get("kind") == "homodyne":
            out = homodyne(scene, settings, request.get("detector"), request.get("cutoff", 20))
        elif request.get("kind") == "qubits":
            out = qubits(scene, settings, request.get("parties") or [])
        else:
            out = polarisation(scene, settings, request.get("detectors") or [])
        if bundle["solve"] == "julia" and out["kind"] == "polarisation":
            out["second_opinion"] = dict(backends.load("julia").state_metrics(
                np.array(out["density_matrix"]["re"]) + 1j * np.array(out["density_matrix"]["im"])), by="QuantumToolbox.jl")
    return out
