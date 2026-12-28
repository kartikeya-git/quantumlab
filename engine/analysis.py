"""Experiments analysed the way a lab does it: fits, Bell tests, tomography from counts, key distribution."""
import itertools
import math

import numpy as np

from .states import ANALYSERS, _projectors, engine_context, entanglement, mle, _summary

MAX_SECONDS = 1e9


def _linear(angle_deg):
    a = math.radians(angle_deg)
    return np.array([math.cos(a), math.sin(a)], complex)


def _ids(scene, detectors, n):
    spads = {str(c["id"]) for c in scene.get("components", []) if c.get("type") == "spad"}
    ids = [str(d) for d in detectors]
    if len(ids) != n or len(set(ids)) != n or not set(ids) <= spads:
        raise ValueError(f"Choose {n} different single-photon detectors")
    return ids


def _rate(scene, settings, analysers):
    """Coincidence rate (or count rate, for one detector) with a polariser in front of each detector."""
    from . import measure
    ids = list(analysers)
    m = measure(scene, dict(settings, fast=True, histogram=None, analysers=analysers, coincidences=[ids] if len(ids) > 1 else []))
    return (m.coincidences()[0]["rate"] if len(ids) > 1 else m.detectors()[ids[0]]["rate"]), m.bench.warnings


class Counter:
    """Turns rates into counts: Poisson noise for a finite run, exact rates when no run time is given."""

    def __init__(self, seconds, seed):
        self.seconds = None if not seconds else float(seconds)
        if self.seconds is not None and not 0 < self.seconds <= MAX_SECONDS:
            raise ValueError("The run time must be positive")
        self.rng = np.random.default_rng(int(seed))

    def __call__(self, rate):
        return rate if self.seconds is None else float(self.rng.poisson(min(rate * self.seconds, 1e18)))


def visibility(x, y, period=None):
    """Fit y = a (1 + V cos(2 pi x / period + phase)); the period is searched for when not given."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    if len(x) < 4 or len(x) != len(y):
        raise ValueError("A fit needs at least four points")
    span, step = x.max() - x.min(), np.diff(np.unique(x)).min()

    def fit(p):
        A = np.stack([np.ones_like(x), np.cos(2 * math.pi * x / p), np.sin(2 * math.pi * x / p)], axis=1)
        c = np.linalg.lstsq(A, y, rcond=None)[0]
        return float(((A @ c - y) ** 2).sum()), c
    if period is None:
        guesses = 1 / np.linspace(1 / (4 * span), 1 / (2.01 * step), 2000)
        period = min(guesses, key=lambda p: fit(p)[0])
        fine = np.linspace(0.98 * period, 1.02 * period, 401)
        period = min(fine, key=lambda p: fit(p)[0])
    residual, (a, c, s) = fit(period)
    return dict(visibility=float(math.hypot(c, s) / a) if a else 0.0, period=float(period), mean=float(a),
                phase_deg=float(math.degrees(math.atan2(-s, c))), residual=math.sqrt(residual / len(x)))


def chsh(scene, settings, detectors, seconds=None, seed=0, angles=(0, 45, 22.5, 67.5)):
    a, b = _ids(scene, detectors, 2)
    count = Counter(seconds, seed)
    a1, a2, b1, b2 = angles
    table, E, variance, warnings = [], [], 0.0, []
    for alpha, beta in ((a1, b1), (a1, b2), (a2, b1), (a2, b2)):
        n = []
        for da, db in ((0, 0), (90, 90), (0, 90), (90, 0)):
            rate, warnings = _rate(scene, settings, {a: _linear(alpha + da), b: _linear(beta + db)})
            n.append(count(rate))
        total = sum(n)
        if total <= 0:
            raise ValueError("These two detectors register nothing together")
        e = (n[0] + n[1] - n[2] - n[3]) / total
        table.append(dict(angles=[alpha, beta], counts=n, E=e))
        E.append(e)
        if count.seconds:
            variance += (1 - e * e) / total
    S = max((sum(E) - 2 * E[i] for i in range(4)), key=abs)  # the minus sign may sit on any of the four
    return dict(S=float(S), error=math.sqrt(variance), terms=table, violates=abs(S) - math.sqrt(variance) > 2, warnings=warnings)


def mermin(scene, settings, detectors, seconds=None, seed=0):
    ids = _ids(scene, detectors, 3)
    count = Counter(seconds, seed)
    bases = dict(X=(_linear(45), _linear(-45)), Y=(np.array([1, 1j]) / math.sqrt(2), np.array([1, -1j]) / math.sqrt(2)))
    terms, value, variance, warnings = {}, 0.0, 0.0, []
    for name, sign in (("XXX", 1), ("XYY", -1), ("YXY", -1), ("YYX", -1)):
        total = parity = 0.0
        for outcome in itertools.product((0, 1), repeat=3):
            rate, warnings = _rate(scene, settings, {d: bases[b][o] for d, b, o in zip(ids, name, outcome)})
            n = count(rate)
            total += n
            parity += (-1) ** sum(outcome) * n
        if total <= 0:
            raise ValueError("These detectors register nothing together")
        terms[name] = parity / total
        value += sign * terms[name]
        if count.seconds:
            variance += (1 - terms[name] ** 2) / total
    return dict(M=float(value), error=math.sqrt(variance), terms=terms, violates=abs(value) - math.sqrt(variance) > 2, warnings=warnings)


def tomography(scene, settings, detectors, seconds=1.0, seed=0):
    """Density matrix from noisy counts, by maximum likelihood."""
    ids = _ids(scene, detectors, len(detectors))
    if not 1 <= len(ids) <= 4:
        raise ValueError("Choose one to four detectors")
    count = Counter(seconds, seed)
    counts, projectors, warnings = [], [], []
    for choice in itertools.product(ANALYSERS, repeat=len(ids)):
        rate, warnings = _rate(scene, settings, {d: ANALYSERS[c] for d, c in zip(ids, choice)})
        counts.append(count(rate))
        projectors.append(_projectors(choice))
    if sum(counts) <= 0:
        raise ValueError("No counts: run longer or check the alignment")
    rho = mle(counts, projectors)
    out = dict(_summary(rho, warnings), kind="counts", detectors=ids, counts=counts,
               basis=["".join(b) for b in itertools.product("HV", repeat=len(ids))])
    out.update(entanglement(rho, len(ids)))
    return out


def _entropy(q):
    return 0.0 if q <= 0 or q >= 1 else -q * math.log2(q) - (1 - q) * math.log2(1 - q)


def bb84(scene, settings, source, detector, intercept=0.0, seconds=None, seed=0):
    """Alice turns the source's polarisation, Bob analyses in front of one detector; Eve may intercept and resend."""
    d = _ids(scene, [detector], 1)[0]
    comps = {str(c["id"]): c for c in scene.get("components", [])}
    if str(source) not in comps or comps[str(source)].get("type") not in ("fock", "emitter", "laser"):
        raise ValueError("Choose a laser or single-photon source for Alice")
    if not 0 <= float(intercept) <= 1:
        raise ValueError("Eve intercepts a fraction between 0 and 1 of the photons")
    f, count = float(intercept), Counter(seconds, seed)
    states = (0, 90, 45, 135)
    table, warnings = {}, []
    for a in states:
        turned = dict(scene, components=[dict(c, params=dict(c.get("params", {}), pol_deg=a)) if str(c["id"]) == str(source) else c
                                         for c in scene["components"]])
        for b in states:
            table[a, b], warnings = _rate(turned, settings, {d: _linear(b)})

    def seen(a, b):  # Eve measures in a random basis and sends on what she found
        eve = sum(0.5 * abs(_linear(o) @ _linear(a)) ** 2 * table[o, b] for o in states)
        return (1 - f) * table[a, b] + f * eve
    n = {(a, b): count(seen(a, b)) for a in states for b in states}
    right = wrong = 0.0
    for basis in ((0, 90), (45, 135)):
        same = sum(n[a, a] for a in basis)
        other = sum(n[a, basis[1 - i]] for i, a in enumerate(basis))
        # Bob names his outputs after aligning to an undisturbed link: mirrors can exchange the diagonals
        if sum(table[a, a] for a in basis) < sum(table[a, basis[1 - i]] for i, a in enumerate(basis)):
            same, other = other, same
        right, wrong = right + same, wrong + other
    if right + wrong <= 0:
        raise ValueError("Bob's detector registers nothing")
    qber = wrong / (right + wrong)
    sifted = 0.5 * (right + wrong) / 4 / (count.seconds or 1)  # per state sent, and half the bases match
    notes = ["The key rate assumes single photons; a laser also needs decoy states against photon-number splitting."]
    return dict(qber=qber, sifted_rate=sifted, key_rate=sifted * max(0.0, 1 - 2 * _entropy(qber)), intercept=f,
                secure=qber < 0.11, warnings=warnings + notes)


def e91(scene, settings, detectors, seconds=None, seed=0):
    """Entanglement-based key: a Bell test certifies the link, matching bases give the key."""
    a, b = _ids(scene, detectors, 2)
    count = Counter(seconds, seed)
    bell = chsh(scene, settings, [a, b], seconds, seed)
    right = wrong = 0.0
    for basis in ((0, 90), (45, 135)):
        n = {(i, j): count(_rate(scene, settings, {a: _linear(x), b: _linear(y)})[0])
             for i, x in enumerate(basis) for j, y in enumerate(basis)}
        same, other = n[0, 0] + n[1, 1], n[0, 1] + n[1, 0]
        right, wrong = right + max(same, other), wrong + min(same, other)
    if right + wrong <= 0:
        raise ValueError("These two detectors register nothing together")
    qber = wrong / (right + wrong)
    sifted = 0.5 * (right + wrong) / 2 / (count.seconds or 1)
    return dict(qber=qber, sifted_rate=sifted, key_rate=sifted * max(0.0, 1 - 2 * _entropy(qber)), S=bell["S"],
                S_error=bell["error"], secure=abs(bell["S"]) > 2 and qber < 0.11, warnings=bell["warnings"])


def analyse(request):
    """request: kind and that analysis's arguments; scene and settings for those that measure the bench."""
    kind = request.get("kind")
    if kind == "visibility":
        return visibility(request.get("x", []), request.get("y", []), request.get("period"))
    scene, settings = request.get("scene") or {}, request.get("settings") or {}
    common = dict(seconds=request.get("seconds"), seed=request.get("seed", 0))
    dets = request.get("detectors") or []
    with engine_context(settings):
        if kind == "chsh":
            return chsh(scene, settings, dets, **common)
        if kind == "mermin":
            return mermin(scene, settings, dets, **common)
        if kind == "tomography":
            return tomography(scene, settings, dets, **dict(common, seconds=common["seconds"] or 1.0))
        if kind == "bb84":
            return bb84(scene, settings, request.get("source"), (dets or [None])[0], request.get("intercept", 0.0), **common)
        if kind == "e91":
            return e91(scene, settings, dets, **common)
    raise ValueError(f"Unknown analysis {kind!r}")
