"""Pulsed light: a clock, a few source modes per pulse, and their wavefunctions at the detectors.

The network solve says which wavefunction each source mode gives at each detector; engine/fock.py
turns the source state and those overlaps into click probabilities. One clock period is one trial.
"""
import itertools
import math

import numpy as np

import optics as O
from optics import C, HBAR, Shape, basis

from .bench import Bench, Graph, solve
from .channels import make_channel
from .fock import State, all_click, photon_numbers, product
from .readout import Readout
from .sources import Laser, Pairs
from .spectrum import high_gain, joint_amplitude, mismatch, schmidt_number, takagi
from .util import TWOPI, erf, shift

FWHM = 2.3548200450309493
MAX_TIMES = 1 << 17
MAX_JSA = 320
MAX_SCHMIDT = 48
SOURCE_TYPES = ("fock", "entangled")


def is_pulsed(scene):
    """Does this bench need the pulse solver?"""
    for c in scene.get("components", []):
        p = c.get("params", {})
        if c.get("type") in SOURCE_TYPES and float(p.get("brightness", 1)) > 0:
            return True
        if c.get("type") == "laser" and p.get("pulses") == "pulsed" and float(p.get("power_mw", 1)) > 0:
            return True
    return False


def _smear(e, w0, half):
    """How far from its nominal arrival light in the band w0 +- half can leave one segment."""
    out = max(abs(e.delay(w0 + s * half) - e.delay(w0)) for s in (-1, 1))
    if callable(e.J):  # birefringent delays sit in the polarisation matrix, not in the path length
        h = 1e-6 * w0
        a, b = e.J(np.array([w0]))[0], e.J(np.array([w0 + h]))[0]
        big = np.abs(a) > 1e-3
        out += float(np.abs(np.angle(b[big] * a[big].conj())).max(initial=0)) / h
    return out


class Pulse:
    """Envelope of a laser-like pulse, normalised to one photon."""

    def __init__(self, fwhm_s, shape="Gaussian", chirp=0.0):
        self.tau, self.shape, self.chirp = fwhm_s, shape, chirp
        self.band = (8 if shape == "Gaussian" else 14) / fwhm_s * math.sqrt(1 + chirp**2)  # spectral half width
        self.tail = 4 * fwhm_s if shape == "Gaussian" else 8 * fwhm_s

    def envelope(self, t):
        x = t / self.tau
        e = np.exp(-2 * math.log(2) * x**2) if self.shape == "Gaussian" else 1 / np.cosh(np.clip(1.7627471740 * x, -300, 300))
        return e * np.exp(-2j * math.log(2) * self.chirp * x**2)

    def spectrum(self, W, dt):
        n = len(W)
        t = np.fft.fftfreq(n, 1 / n) * dt
        e = self.envelope(t)
        e = e / math.sqrt(float((np.abs(e) ** 2).sum()) * dt)
        return np.fft.ifft(e) * n * dt  # u(W) = integral e(t) exp(iWt) dt


class Decay:
    """A photon from an excited state with decay rate gamma."""

    def __init__(self, gamma):
        self.gamma, self.band, self.tail = gamma, 40 * gamma, 12 / gamma
        self.tau = 1 / gamma

    def spectrum(self, W, dt):
        u = math.sqrt(self.gamma) / (self.gamma / 2 - 1j * W)
        return u / math.sqrt(float((np.abs(u) ** 2).sum()) / (len(W) * dt))


class Mode:
    """One source mode: where it enters each graph, and with which spectrum and polarisation."""

    def __init__(self, graph, seeds, label=None):
        self.graph, self.seeds, self.label = graph, seeds, label  # seeds: {node: (len(W), 2) spectrum}


class PulsedMeasurement(Readout):
    def __init__(self, scene, settings):
        self.scene, self.settings = scene, settings
        self.bench = b = Bench(scene, settings.get("mode") or scene.get("mode") or "real")
        self.fast = bool(settings.get("fast"))
        self._seen = {}  # overlap matrices already integrated
        self.window = float(settings.get("window_ns", 2)) * 1e-9
        if not (0 < self.window < 1):
            raise ValueError("The coincidence window must be positive")
        self._sources()
        self._channels()
        self._grid()
        self._background()
        self._state()
        self._fields()

    # ---- what emits
    def _sources(self):
        b = self.bench
        self.pulsed_lasers = [c for c in b.comps if c.type == "laser" and c.p["pulses"] == "pulsed" and c.p["power_mw"] > 0]
        self.photon_sources = [c for c in b.comps if c.type in SOURCE_TYPES and c.p["brightness"] > 0]
        self.emitting = [c for c in b.comps if c.type == "emitter" and c.p["brightness"] > 0]
        rates = [c.p["rep_mhz"] * 1e6 / c.p.get("pick", 1) for c in self.pulsed_lasers]
        rates += [c.p["rep_mhz"] * 1e6 for c in self.photon_sources + self.emitting]
        if not rates:
            raise ValueError("Nothing emits pulses")
        self.rate, self.T = rates[0], 1 / rates[0]
        if any(abs(r / self.rate - 1) > 1e-9 for r in rates):
            b.warn(f"Pulsed sources run at different rates. All of them are taken at {self.rate / 1e6:g} MHz.")

        self.lasers, self.gauss, self.emitters = [], [], []
        self.pulses = []  # (Laser, Pulse, photons per pulse)
        for c in self.pulsed_lasers:
            l = Laser(b, c)
            pulse = Pulse(c.p["pulse_ps"] * 1e-12, c.p["shape"], c.p["chirp"])
            photons = l.flux / (c.p["rep_mhz"] * 1e6)  # average power over the full repetition rate: the picker removes pulses
            self.lasers.append(l)
            self.pulses.append((l, pulse, photons))
        for l, pulse, _ in self.pulses:
            for h, g in l.graphs.items():
                by = {}
                for i, c in g.probes("spdc"):
                    if abs(g.lam * 1e9 - c.p["pump_nm"]) < 1:
                        s = c.p["signal_nm"] * 1e-9
                        if s and s <= g.lam * 1.02:
                            b.warn("A pair crystal's signal wavelength must be longer than its pump wavelength.")
                            continue
                        by.setdefault(s, []).append((i, c))
                for passes in by.values():
                    f = Pairs(b, l, h, passes)
                    if f.procs:
                        f.pulse = pulse
                        self.gauss.append(f)

        self.outputs = []  # (component, graph, seed node, Jones basis rows) for photon-number sources
        for c in self.photon_sources + self.emitting:
            lam = c.p["wavelength_nm"] * 1e-9
            ports = [c.x]
            if c.type == "entangled":
                ports = [c.x, c.y] if c.p["state"] in ("NOON", "Bell") else [c.x, c.y, -c.y]
            g = Graph(b, lam)
            seeds = [g.node("free", (c.id, "out", str(i)), c.pos, k, Shape.waist(lam, c.p["waist_mm"] * 1e-3),
                            c.p["brightness"] * self.rate) for i, k in enumerate(ports)]
            g.trace()
            self.outputs.append((c, g, seeds))

        self.graphs = [g for l in self.lasers for g in l.graphs.values()]
        for f in self.gauss:
            self.graphs += [f.top] if f.top is f.bot else [f.top, f.bot]
        self.graphs += [g for _, g, _ in self.outputs]

    def _channels(self):
        b, self.chans = self.bench, {}
        for c in b.comps:
            if c.type in O.DETECTORS and c.type != "bhd":
                self.chans[c.id] = make_channel(c, "", {(c.id, "face"), (c.id, "port")}, self.graphs, self.settings.get("analysers", {}).get(c.id))
        if any(c.type == "bhd" for c in b.comps):
            b.warn("Homodyne detection of pulsed light is not computed.")

    # ---- the time and frequency grid
    def _grid(self):
        shapes = [p for _, p, _ in self.pulses]
        shapes += [Decay(1e9 / c.p["lifetime_ns"]) if c.type == "emitter" else Pulse(c.p["pulse_ps"] * 1e-12) for c, _, _ in self.outputs]
        self.tau = max((p.tau for p in shapes), default=1e-12)
        band = max(p.band for p in shapes)
        tail = max(p.tail for p in shapes)
        spread, self.tref = 0.0, {}
        for k, ch in self.chans.items():
            sinks = [(g, i) for g in self.graphs if id(g) in ch.maps for i in ch.maps[id(g)][0]]
            if sinks:
                self.tref[k] = min(g.tmin[i] for g, i in sinks)
                spread = max(spread, max(g.tmax[i] for g, i in sinks) - self.tref[k])
        # pair light can be much broader than the pump that makes it
        for f in self.gauss:
            band = max(band, self._emission_half(f) * 1.1, f.pulse.band)
        # dispersion spreads each pulse beyond its own length: group delay at the edge of its band
        half = 0.5 * max(p.band for p in shapes + [f.pulse for f in self.gauss])
        half = max([half] + [f.detected_half for f in self.gauss])
        disp = max((sum(_smear(e, g.w0, half) for e in g.edges) for g in self.graphs), default=0.0)
        self.pre = tail + disp
        length = 2 * self.pre + 1.2 * spread + 2 * tail
        dt = math.pi / band
        n = 1 << math.ceil(math.log2(max(length / dt, 256)))
        if n > MAX_TIMES:
            self.bench.warn("Delays are very long compared with the pulses, so fine time structure is under-resolved. A band-pass filter or a longer pulse helps.")
            n = MAX_TIMES
            dt = max(dt, length / n)
        self.n, self.dt, self.spread, self.tail, self.disp = n, dt, spread, tail, disp
        self.W = TWOPI * np.fft.fftfreq(n, dt)
        self.overlap = 0
        if spread + tail + disp > self.T / 2:
            self.overlap = math.ceil((spread + tail + disp) / self.T)
            if self.overlap > 4:
                self.bench.warn("Light stays in the setup for many pulse periods. Only the four neighbouring pulses on each side are included.")
                self.overlap = 4

    def _emission_half(self, f):
        """Half width of the band of pair light that matters: what some detector can receive."""
        half = f.half
        Wp = f.pulse.band
        probe = np.linspace(-half, half, 513)
        seen = np.zeros(len(probe))
        for g in {id(f.top): f.top, id(f.bot): f.bot}.values():
            nodes = sorted({q["top"] for q in f.procs} if g is f.top else {q["bot"] for q in f.procs})
            sinks = [i for ch in self.chans.values() if id(g) in ch.maps for i in ch.maps[id(g)][0]]
            if not sinks:
                continue
            seeds = {node: np.zeros((1, 2, 2 * len(nodes)), complex) for node in nodes}
            for j, node in enumerate(nodes):
                seeds[node][0, :, 2 * j:2 * j + 2] = np.eye(2)
            w = g.w0 + probe
            x = solve(len(g.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g.edges], seeds, len(probe), sinks)
            for i in sinks:
                if i in x:
                    seen = np.maximum(seen, (np.abs(np.broadcast_to(x[i], (len(probe), 2, 2 * len(nodes)))) ** 2).sum(axis=(1, 2)))
        if seen.max() > 0:
            half = min(half, np.abs(probe[seen > 1e-4 * seen.max()]).max() + min(Wp, half))
        f.detected_half = half
        return half

    # ---- light from continuous sources that share the bench
    def _background(self):
        """Continuous light counts as a steady background: it adds clicks but does not interfere with pulses."""
        self.background = {}
        quiet = {c.id for c in self.pulsed_lasers + self.photon_sources + self.emitting}
        steady = [c for c in self.bench.comps if c.id not in quiet and
                  ((c.type in ("laser", "sld") and c.p["power_mw"] > 0))]
        if not steady:
            return
        from .measure import Measurement
        off = {"laser": "power_mw", "emitter": "brightness", "fock": "brightness", "entangled": "brightness"}
        comps = [dict(c, params=dict(c.get("params", {}), **{off[c["type"]]: 0})) if str(c["id"]) in quiet else c
                 for c in self.scene["components"]]
        m = Measurement(dict(self.scene, components=comps), dict(self.settings, fast=True, histogram=None, coincidences=[]))
        self.background = {k: m.flux[k] for k in self.chans if m.flux.get(k)}
        if self.background:
            self.bench.warn("Continuous sources are counted as a steady background; their interference with pulses is not computed.")

    # ---- the source state
    def _state(self):
        self.modes, fock, gauss = [], [], []  # fock: (mode count, branches, modes); gauss: (N, K, modes)
        W, dt = self.W, self.dt
        for c, g, seeds in self.outputs:
            shape = Decay(1e9 / c.p["lifetime_ns"]) if c.type == "emitter" else Pulse(c.p["pulse_ps"] * 1e-12)
            u = shape.spectrum(W, dt)
            pol = {}
            for node in seeds:
                pol[node] = (basis(g.nodes[node].k)[0], basis(g.nodes[node].k)[1])
            vec = lambda jones: u[:, None] * np.asarray(jones, complex)[None, :]
            B = c.p["brightness"]
            if c.type == "emitter":
                a = math.radians(c.p["pol_deg"])
                jones = [math.cos(a), math.sin(a)]
                modes = [Mode(g, {seeds[0]: vec(jones)}), Mode(g, {seeds[0]: vec(jones)}, label=c.id)]
                same = math.sqrt(c.p["indist"])
                branches = [(1 - B, [(1, (0, 0))]), (B * same, [(1, (1, 0))]), (B * (1 - same), [(1, (0, 1))])]
            elif c.type == "fock":
                a = math.radians(c.p["pol_deg"])
                modes = [Mode(g, {seeds[0]: vec([math.cos(a), math.sin(a)])})]
                branches = [(1 - B, [(1, (0,))]), (B, [(1, (int(c.p["photons"]),))])]
            else:
                kind, phase = c.p["state"], np.exp(1j * math.radians(c.p["phase_deg"]))
                H, V = [1, 0], [0, 1]
                if kind == "NOON":
                    n = int(c.p["photons"])
                    modes = [Mode(g, {s: vec(H)}) for s in seeds]
                    terms = [(math.sqrt(0.5), (n, 0)), (phase * math.sqrt(0.5), (0, n))]
                else:
                    modes = [Mode(g, {s: vec(j)}) for s in seeds for j in (H, V)]
                    pattern = lambda letters: tuple(x for l in letters for x in ((1, 0) if l == "H" else (0, 1)))
                    if kind == "W":
                        terms = [(1 / math.sqrt(3), pattern("HHV")), (phase / math.sqrt(3), pattern("HVH")), (phase**2 / math.sqrt(3), pattern("VHH"))]
                    else:
                        n = len(seeds)
                        terms = [(math.sqrt(0.5), pattern("H" * n)), (phase * math.sqrt(0.5), pattern("V" * n))]
                empty = (0,) * len(modes)
                branches = [(1 - B, [(1, empty)]), (B, terms)]
            fock.append((len(modes), [(p, t) for p, t in branches if p > 0], modes))

        # coherent light: one classical field per laser and harmonic
        coherent = []
        self.pump_field, self.depleted = {}, {}
        for l, pulse, photons in self.pulses:
            g = l.graphs[1]
            a = math.radians(l.c.p["pol_deg"])
            source = math.sqrt(photons) * pulse.spectrum(W, dt)[:, None] * np.array([math.cos(a), math.sin(a)])[None, :]
            coherent.append(Mode(g, {l.seed: source}))
            need = [i for i, _ in l.shg] + [i for f in self.gauss if f.laser is l and f.harmonic == 1 for i in f.pump_probes]
            if need:
                w = g.w0 + W
                x = solve(len(g.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g.edges], {l.seed: source[:, :, None]}, self.n, need)
                for i in need:
                    self.pump_field[id(g), i] = np.broadcast_to(x[i], (self.n, 2, 1))[:, :, 0] if i in x else np.zeros((self.n, 2), complex)
            if 2 in l.graphs:
                coherent.append(self._harmonic(l))
        for f in self.gauss:
            gauss.append(self._pairs(f))

        nf = sum(m for m, _, _ in fock)
        self.fock_groups = [(m, br) for m, br, _ in fock]
        self.modes = [m for _, _, ms in fock for m in ms]
        self.gauss_blocks = []
        for N, K, modes in gauss:
            self.gauss_blocks.append((N, K, len(modes)))
            self.modes += modes
        self.coherent = coherent
        self.modes += coherent
        self.nf = nf

    def _harmonic(self, l):
        """Second harmonic of a pulse: conversion follows the instantaneous power."""
        g1, g2 = l.graphs[1], l.graphs[2]
        t_shift = np.exp(-1j * self.W * (-self.pre))
        seeds = {}
        for node, i, d in l.seeds2:
            y = np.fft.fft(self.pump_field[id(g1), i] * t_shift[:, None], axis=0) / (self.n * self.dt)  # photons/s
            flux = (np.abs(y) ** 2).sum(axis=1)
            main = y[:, int(np.argmax((np.abs(y) ** 2).sum(axis=0)))]
            turn = np.where(np.abs(main) > 0, main / np.maximum(np.abs(main), 1e-300), 0)
            drive = np.sqrt(d.p["eff"] * flux * HBAR * g1.w0)
            y2 = y * turn[:, None] * (np.tanh(drive) / math.sqrt(2))[:, None]
            spec = np.fft.ifft(y2, axis=0) * self.n * self.dt / t_shift[:, None]
            seeds[node] = seeds.get(node, 0) + spec
        need = [i for f in self.gauss if f.laser is l and f.harmonic == 2 for i in f.pump_probes]
        if need:
            w = g2.w0 + self.W
            x = solve(len(g2.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g2.edges],
                      {k: v[:, :, None] for k, v in seeds.items()}, self.n, need)
            for i in need:
                self.pump_field[id(g2), i] = np.broadcast_to(x[i], (self.n, 2, 1))[:, :, 0] if i in x else np.zeros((self.n, 2), complex)
        return Mode(g2, seeds)

    def _pairs(self, f):
        """Squeezed modes of one crystal family: Schmidt decomposition of the joint amplitude."""
        b = self.bench
        order = np.argsort(self.W)
        W = self.W[order]
        # The pump's travel time is a fast-turning phase exp(i W tau): take it out before interpolating,
        # and give it back to the photons at the end (W_pump = W_signal + W_idler).
        gp = f.laser.graphs[f.harmonic]
        delays = [gp.tmin[q["probe"]] for q in f.procs]
        tau = min(delays)
        pumps = []
        for q in f.procs:
            field = self.pump_field[id(gp), q["probe"]][order] @ q["pump"] * np.exp(-1j * W * tau) * math.sqrt(HBAR * f.wp * 1e3)
            pumps.append(lambda x, field=field: np.interp(x, W, field.real, 0, 0) + 1j * np.interp(x, W, field.imag, 0, 0))
        power = max(range(len(f.procs)), key=lambda j: float((np.abs(pumps[j](W)) ** 2).sum()))
        spec = np.abs(pumps[power](W)) ** 2
        if spec.max() <= 0:
            return np.zeros((0, 0)), np.zeros((0, 0)), []
        Bp = max(np.abs(W[spec > 1e-4 * spec.max()]).max(), 2 * (W[1] - W[0]))
        half = f.detected_half
        probe = np.linspace(0, half, 2000)
        beyond = np.abs(mismatch(f.procs[power], f, probe, -probe)) > math.pi
        lobe = probe[np.argmax(beyond)] if beyond.any() else half
        # The same goes for the travel time through the crystal: half of it is common to both photons.
        q = f.procs[power]
        slow = lambda n, w: float(n(w * 1.0001) * w * 1.0001 - n(w * 0.9999) * w * 0.9999) / (2e-4 * w * C)
        ks, ki, kp = slow(q["ns"], f.ws), slow(q["ni"], f.wi), slow(q["np"], f.wp)
        crystal = (kp - (ks + ki) / 2 if q["comp"] else kp) * q["L"] / 2
        walk = abs(ks - ki) * q["L"] / 4
        dW = min(Bp / 3, lobe / 6, math.pi / max(2 * (max(delays) - tau + walk), 1e-30))
        need = int(math.ceil(2 * half / dW)) + 1
        nj = min(max(need, 32), MAX_JSA)
        if need > MAX_JSA:
            b.warn("The pump pulses are long compared with the photons' coherence time, so the joint spectrum has very many modes and is computed coarsely. Narrow filters or shorter pulses make it exact.")
        Wj = np.linspace(-half, half, nj)
        step = (Wj[1] - Wj[0]) / TWOPI  # dW / 2 pi

        same = f.top is f.bot
        ports = {}  # (graph is the idler's, node) -> index
        for q in f.procs:
            ports.setdefault((False, q["top"]), len(ports))
            ports.setdefault((not same, q["bot"]), len(ports))
        size = 2 * len(ports) * nj
        F = np.zeros((size, size), complex)
        untime = np.exp(-1j * (Wj[:, None] + Wj[None, :]) * crystal)
        amps = [joint_amplitude(q, f, pump, Wj, Wj) * step * untime for q, pump in zip(f.procs, pumps)]
        for q, amp in zip(f.procs, amps):
            top, bot = ports[False, q["top"]], ports[not same, q["bot"]]
            for i, j in itertools.product((0, 1), (0, 1)):
                weight = q["a"][i] * q["b"][j]
                if abs(weight) > 1e-12:
                    at, to = (2 * top + i) * nj, (2 * bot + j) * nj
                    F[at:at + nj, to:to + nj] += weight * amp
                    if not same:
                        F[to:to + nj, at:at + nj] += weight * amp.T
        F = (F + F.T) / 2
        pairs_per_pulse = float((np.abs(F) ** 2).sum()) / 2
        info = dict(id=f.procs[0]["c"].id, pairs_per_pulse=pairs_per_pulse, schmidt_number=schmidt_number(amps[power]),
                    high_gain=False, signal_nm=2e9 * math.pi * C / f.ws, span_nm=2e9 * math.pi * C * half / f.ws**2)
        k = np.linspace(0, nj - 1, min(nj, 64)).astype(int)
        jsa = np.abs(amps[power][np.ix_(k, k)])
        info["jsa"] = dict(n=len(k), values=(jsa / max(jsa.max(), 1e-300)).round(4).ravel().tolist())
        f.info = info

        N = K = None
        collinear = "non-collinear" not in q["c"].p["kind"] and len({p["probe"] for p in f.procs}) == 1 and not q["dk0"]
        if collinear and pairs_per_pulse > 0.02:
            q = f.procs[0]
            got = high_gain(q, f, pumps[0], Wj)
            if got:
                Ns, Ni, M = got
                turn = np.exp(-1j * Wj * crystal)
                Ns, Ni = (turn[:, None] * v * turn.conj()[None, :] for v in (Ns, Ni))
                M = turn[:, None] * M * turn[None, :]
                top, bot = ports[False, q["top"]], ports[not same, q["bot"]]
                a_at = np.concatenate([(2 * top + i) * nj + np.arange(nj) for i in (0, 1)])
                b_at = np.concatenate([(2 * bot + i) * nj + np.arange(nj) for i in (0, 1)])
                Pa = np.kron(q["a"][:, None], np.eye(nj))  # frequency bins of the signal mode into (polarisation, bin)
                Pb = np.kron(q["b"][:, None], np.eye(nj))
                N, K = np.zeros((size, size), complex), np.zeros((size, size), complex)
                if top == bot and np.allclose(q["a"], q["b"]):  # one mode: signal and idler are the same photons
                    N[np.ix_(a_at, a_at)] = Pa @ Ns @ Pa.conj().T
                    K[np.ix_(a_at, a_at)] = Pa @ ((M + M.T) / 2) @ Pa.T
                else:
                    N[np.ix_(a_at, a_at)] += Pa @ Ns @ Pa.conj().T
                    N[np.ix_(b_at, b_at)] += Pb @ Ni @ Pb.conj().T
                    K[np.ix_(a_at, b_at)] += Pa @ M @ Pb.T
                    K[np.ix_(b_at, a_at)] += Pb @ M.T @ Pa.T
                info["high_gain"] = True

        used = np.nonzero(np.abs(F).sum(axis=1) > 1e-14 * np.abs(F).max())[0]
        if not len(used):
            return np.zeros((0, 0)), np.zeros((0, 0)), []
        if N is None:
            r, U = takagi(F[np.ix_(used, used)])
            keep = min(int((r > 1e-2 * r[0]).sum()), MAX_SCHMIDT)
            lost = 1 - float((r[:keep] ** 2).sum() / (r**2).sum())
            r, U = r[:keep], U[:, :keep]
            N, K = np.diag(np.sinh(r) ** 2), np.diag(np.sinh(r) * np.cosh(r))
        else:
            values, U = np.linalg.eigh(N[np.ix_(used, used)])
            values, U = values[::-1], U[:, ::-1]
            keep = min(int((values > 1e-6 * values[0]).sum()), MAX_SCHMIDT)
            lost = 1 - float(values[:keep].sum() / values.sum())
            U = U[:, :keep]
            K = U.conj().T @ K[np.ix_(used, used)] @ U.conj()
            N = U.conj().T @ N[np.ix_(used, used)] @ U
        if lost > 0.02:
            b.warn(f"The pair source has more spectral modes than are kept: {100 * lost:.0f} % of its photons are left out. Filters or longer crystals narrow it.")
        info["mean_photons"] = float(np.trace(N).real)

        modes = []
        # shifted sincs keep the modes normalised and orthogonal; straight-line interpolation would not
        spread_out = np.sinc((self.W[:, None] - Wj[None, :]) / (Wj[1] - Wj[0]))
        full = np.zeros((size, U.shape[1]), complex)
        full[used] = U / math.sqrt(step)
        for m in range(U.shape[1]):
            seeds = {}
            for (idler, node), at in ports.items():
                part = full[2 * at * nj:(2 * at + 2) * nj, m].reshape(2, nj)
                if np.abs(part).max() > 0:
                    spec_ = spread_out @ part.T
                    seeds[idler, node] = spec_ * np.exp(1j * self.W * (tau + crystal))[:, None]
            modes.append(Mode(f.top, {node: v for (idler, node), v in seeds.items() if not idler}))
            modes[-1].idler = (f.bot, {node: v for (idler, node), v in seeds.items() if idler})
        return N, K, modes

    # ---- wavefunctions at the detectors
    def _parts(self, mode):
        yield mode.graph, mode.seeds
        other = getattr(mode, "idler", None)
        if other and other[1]:
            yield other

    def _fields(self):
        """Y[detector][group] = (times, detection modes, source modes); also the flux along every beam."""
        n, count = self.n, len(self.modes)
        self.Y = {k: {} for k in self.chans}
        state_weight = self._base_state().mean_matrix().diagonal().real
        self.flux = {k: 0.0 for k in self.chans}
        self.watts = {k: 0.0 for k in self.chans}
        self.gammas = {k: [] for k in self.chans}
        self.spectra = {k: [] for k in self.chans}
        node_flux = {}
        graphs = list({id(g): g for g in self.graphs}.values())
        for g in graphs:
            here = [(m, seeds) for m, mode in enumerate(self.modes) for graph, seeds in self._parts(mode) if graph is g and seeds]
            if not here:
                continue
            w = g.w0 + self.W
            blocks = [(e.dst, e.src, e.matrix(w)) for e in g.edges]
            blocks = [(d, s, lambda M=M: M) for d, s, M in blocks]
            sinks = sorted({i for ch in self.chans.values() if id(g) in ch.maps for i in ch.maps[id(g)][0]})
            want = sinks if self.fast else None
            x = {}
            for start in range(0, len(here), 8):
                chunk = here[start:start + 8]
                seeds = {}
                for col, (_, s) in enumerate(chunk):
                    for node, spec in s.items():
                        seeds.setdefault(node, np.zeros((n, 2, len(chunk)), complex))[:, :, col] += spec
                part = solve(len(g.nodes), blocks, seeds, n, want)
                for i, v in part.items():
                    v = np.broadcast_to(v, (n, 2, len(chunk)))
                    if not self.fast:
                        photons = (np.abs(v) ** 2).sum(axis=(0, 1)) / (n * self.dt)
                        node_flux[id(g), i] = node_flux.get((id(g), i), 0) + float(photons @ state_weight[[m for m, _ in chunk]]) * self.rate
                    if i in sinks:
                        x.setdefault(i, []).append(v.copy())
            cols = [m for m, _ in here]
            for k, ch in self.chans.items():
                if id(g) not in ch.maps:
                    continue
                nodes, B = ch.maps[id(g)]
                X = np.concatenate([np.concatenate(x[i], axis=2) if i in x else np.zeros((n, 2, len(cols)), complex) for i in nodes], axis=1)
                Yw = np.einsum("rs,wsc->wrc", B, X, optimize=True)
                start = self.tref.get(k, 0.0) - self.pre
                y = np.fft.fft(Yw * np.exp(-1j * self.W * start)[:, None, None], axis=0) / (n * self.dt)
                wref = self.Y[k].setdefault("wref", g.w0)
                if abs(g.w0 - wref) > 0:
                    y *= np.exp(-1j * (g.w0 - wref) * (start + np.arange(n) * self.dt))[:, None, None]
                store = self.Y[k].setdefault(ch.group[id(g)], np.zeros((n, B.shape[0], count), complex))
                store[:, :, cols] += y
                self._moments(k, g, nodes, X, Yw, cols)
        for g in graphs:
            for i, node in enumerate(g.nodes):
                node.flux = node_flux.get((id(g), i), 0.0) if not self.fast else node.flux
        for k in self.chans:
            self.Y[k].pop("wref", None)
        self._copies()
        self.state = self._build_state()
        self._totals()

    def _moments(self, k, g, nodes, X, Yw, cols):
        """Coherency and spectrum of the light at one detector, for the camera, polarimeter and spectrometer."""
        C_ = self._base_state().mean_matrix()[np.ix_(cols, cols)]  # <a_i+ a_j>
        same = np.zeros_like(C_)
        label = [self.modes[m].label for m in cols]
        for i in range(len(cols)):
            for j in range(len(cols)):
                same[i, j] = C_[i, j] if label[i] == label[j] else 0
        Gamma = np.einsum("wai,ij,wbj->ab", X.conj(), same, X, optimize=True) / (self.n * self.dt) * self.rate
        self.gammas[k].append((g, nodes, Gamma))
        s = np.einsum("wri,ij,wrj->w", Yw.conj(), same, Yw, optimize=True).real
        order = np.argsort(self.W)
        flux = float(s.sum()) / (self.n * self.dt) * self.rate
        self.spectra[k].append(dict(kind="band", w=(g.w0 + self.W)[order], s=np.clip(s[order], 0, None), flux=flux))

    def _base_state(self):
        if not hasattr(self, "_base"):
            self._base = self._build_state(self.fock_groups, self.gauss_blocks, len(self.coherent))
        return self._base

    def _build_state(self, fock=None, gauss=None, coherent=None):
        fock = self.all_fock if fock is None else fock
        gauss = self.all_gauss if gauss is None else gauss
        coherent = len(self.coherent) if coherent is None else coherent
        nf, branches = product(fock) if fock else (0, [(1.0, [(1.0, ())])])
        ng = sum(size for _, _, size in gauss) + coherent
        N, K, mu = np.zeros((ng, ng), complex), np.zeros((ng, ng), complex), np.zeros(ng, complex)
        at = 0
        for n_, k_, size in gauss:
            N[at:at + size, at:at + size], K[at:at + size, at:at + size] = n_, k_
            at += size
        mu[at:] = 1
        return State(nf, branches, N, K, mu)

    def _copies(self):
        """Light of neighbouring pulses that reaches into this period: coherent fields add, others are new modes."""
        self.all_fock, self.all_gauss = list(self.fock_groups), list(self.gauss_blocks)
        labels = [m.label for m in self.modes]
        if not self.overlap:
            self.labels = labels
            return
        count = len(self.modes)
        nc = len(self.coherent)
        keys = [(k, g) for k in self.Y for g in self.Y[k]]

        def moved(v, k):
            s = int(round(k * self.T / self.dt))
            return shift(v, s) if abs(s) < self.n else np.zeros_like(v)
        for key in keys:  # coherent light: the same field from every pulse
            v = self.Y[key[0]][key[1]]
            base = v[:, :, count - nc:].copy()
            for k in range(1, self.overlap + 1):
                v[:, :, count - nc:] += moved(base, k) + moved(base, -k)
        extra_f, extra_g = {key: [] for key in keys}, {key: [] for key in keys}
        extra_fock, extra_gauss, fock_labels, gauss_labels = [], [], [], []
        for k in [s * i for i in range(1, self.overlap + 1) for s in (1, -1)]:
            at = 0
            for blocks, is_fock in ((self.fock_groups, True), (self.gauss_blocks, False)):
                for block in blocks:
                    size = block[0] if is_fock else block[2]
                    shifted = {key: moved(self.Y[key[0]][key[1]][:, :, at:at + size], k) for key in keys}
                    if max((float((np.abs(s) ** 2).sum()) * self.dt for s in shifted.values()), default=0) > 1e-9:
                        for key in keys:
                            (extra_f if is_fock else extra_g)[key].append(shifted[key])
                        (extra_fock if is_fock else extra_gauss).append(block)
                        (fock_labels if is_fock else gauss_labels).extend(labels[at:at + size])
                    at += size
        nf, ng = self.nf, count - self.nf - nc
        for key in keys:
            v = self.Y[key[0]][key[1]]
            self.Y[key[0]][key[1]] = np.concatenate([v[:, :, :nf], *extra_f[key], v[:, :, nf:nf + ng], *extra_g[key], v[:, :, nf + ng:]], axis=2)
        self.all_fock += extra_fock
        self.all_gauss += extra_gauss
        self.labels = labels[:nf] + fock_labels + labels[nf:nf + ng] + gauss_labels + labels[nf + ng:]

    # ---- overlap matrices
    def times(self, k):
        return self.tref.get(k, 0.0) - self.pre + np.arange(self.n) * self.dt

    def M(self, k, weight, eta):
        """eta * integral w(t) y_m*(t) y_n(t) dt over detector k."""
        return self.overlaps(self.Y[k], weight, eta)

    def overlaps(self, fields, weight, eta):
        """eta * integral w y*_m y_n dt for wavefunctions {mode set: (times, components, source modes)}."""
        size = len(self.labels)
        out = np.zeros((size, size), complex)
        at = np.nonzero(weight > 1e-12)[0]
        if len(at):
            for v in fields.values():
                A = v[at[0]:at[-1] + 1] * np.sqrt(weight[at[0]:at[-1] + 1] * self.dt)[:, None, None]
                A = A.reshape(-1, size)
                out += A.conj().T @ A
        for i, a in enumerate(self.labels):
            for j, b in enumerate(self.labels):
                if a != b:
                    out[i, j] = 0
        return eta * out

    def period(self, k):
        t = self.times(k)
        lo = self.tref.get(k, 0.0) - min(self.pre, self.T / 2)
        return ((t >= lo) & (t < lo + self.T)).astype(float)

    def gate(self, k, offset=0.0):
        """Probability that light arriving at t is recorded inside the coincidence window."""
        t = self.times(k)
        lead = min(self.window / 2, 1.5 * self.tail + self.disp)
        lo = self.tref.get(k, 0.0) - lead + offset
        hi = lo + self.window
        s = self.bench.by_id[k].p.get("jitter_ps", 0) * 1e-12 / FWHM * math.sqrt(2)
        if s < self.dt:
            return ((t >= lo) & (t < hi)).astype(float)
        return 0.5 * (erf((t - lo) / s) - erf((t - hi) / s))

    def dark(self, k, duration):
        """Chance of a click per window that no source light causes: dark counts and continuous background."""
        p = self.bench.by_id[k].p
        if p["gate_ns"] > 0:  # a gated detector only listens for its gate
            duration = min(duration, p["gate_ns"] * 1e-9)
        return 1 - math.exp(-(p["dark"] + self.background.get(k, 0.0) * p["eff"]) * duration)

    def _totals(self):
        self.full = {}
        nothing = not len(self.labels)
        for k in self.chans:
            self.full[k] = self.M(k, self.period(k), 1.0)
            mean = 0.0 if nothing else float(np.sum(self.full[k] * self.state.mean_matrix()).real)
            self.flux[k] = mean * self.rate + self.background.get(k, 0.0)
            g = next((g for g in self.graphs if id(g) in self.chans[k].maps), None)
            self.watts[k] = self.flux[k] * HBAR * g.w0 if g else 0.0
        self.spads = [c.id for c in self.bench.comps if c.type == "spad"]

    def click_probability(self, ids, masks):
        """Probability that all these detectors fire. masks: {id: (weight over times, duration)}."""
        return self.probability([(k, *masks[k]) for k in ids])

    def probability(self, items):
        """Chance that every listed detector fires: items are (id, weight over times, duration)."""
        dark = [self.dark(k, span) for k, _, span in items]
        if not len(self.labels):
            return math.prod(dark)
        Ms = []
        for k, weight, _ in items:
            key = k, weight.tobytes()
            if key not in self._seen:
                self._seen[key] = self.M(k, weight, self.bench.by_id[k].p["eff"])
            Ms.append(self._seen[key])
        return all_click(self.state, Ms, dark)

    # ---- instruments
    def detectors(self):
        out = {}
        for c in self.bench.comps:
            if c.type not in O.DETECTORS:
                continue
            if c.type == "bhd":
                out[c.id] = dict(photon_flux=[0.0, 0.0], power_w=[0.0, 0.0], noise_db=None)
                continue
            d = out[c.id] = dict(photon_flux=self.flux[c.id], power_w=self.watts[c.id])
            if c.type == "spad":
                p = self.click_probability([c.id], {c.id: (self.period(c.id), self.T)})
                load = p * self.rate * c.p["dead_ns"] * 1e-9
                d.update(rate=p * self.rate / (1 + load), saturated=load > 0.3, per_pulse=p, mean_photons=self.flux[c.id] / self.rate)
            elif c.type == "polarimeter":
                d.update(self.polarimeter(c))
            elif not self.fast and c.type == "camera":
                d["camera"] = self.camera(c)
            elif not self.fast and c.type == "spectrometer":
                d["spectrum"] = self.spectrometer(c)
        return out

    def _groups(self):
        ok = set(self.spads)
        out = []
        for g in self.settings.get("coincidences", []):
            g = tuple(dict.fromkeys(str(i) for i in g))
            if 2 <= len(g) <= 8 and set(g) <= ok and g not in out:
                out.append(g)
        return out

    def _window_masks(self, ids):
        ref = self.bench.by_id[ids[0]].p["delay_ns"]
        return {k: (self.gate(k, (ref - self.bench.by_id[k].p["delay_ns"]) * 1e-9), self.window) for k in ids}

    def coincidences(self):
        out = []
        for g in self._groups():
            masks = self._window_masks(g)
            single = {k: self.click_probability([k], masks) for k in g}
            full = {k: self.click_probability([k], {k: (self.period(k), self.T)}) for k in g}
            live = math.prod(1 / (1 + full[k] * self.rate * self.bench.by_id[k].p["dead_ns"] * 1e-9) for k in g)
            rate = self.click_probability(list(g), masks) * self.rate * live
            acc = math.prod(single.values()) * self.rate * live
            o = dict(ids=list(g), rate=rate, accidental=acc, g2=rate / acc if acc > 0 else None)
            if len(g) == 3:  # first detector heralds: g2 = R123 R1 / (R12 R13)
                two = [self.click_probability([g[0], x], masks) for x in g[1:]]
                all3 = rate / self.rate / live
                if two[0] > 0 and two[1] > 0:
                    o["heralded_g2"] = all3 * single[g[0]] / (two[0] * two[1])
            out.append(o)
        return out

    def histogram(self):
        h = self.settings.get("histogram")
        if not h or len(h) != 2 or h[0] == h[1] or not {str(i) for i in h} <= set(self.spads):
            return None
        a, b = (str(i) for i in h)
        pa, pb = self.bench.by_id[a].p, self.bench.by_id[b].p
        rng = min(max(float(self.settings.get("range_ns", 20)), 0.01), 1e5) * 1e-9
        nb = 240
        edges = np.linspace(-rng, rng, nb + 1)
        ta, tb = self.tref.get(a, 0.0), self.tref.get(b, 0.0)
        centre = 0.0 if self.settings.get("raw_delay") else tb - ta  # as if the cables cancelled the path difference
        jitter = math.hypot(pa["jitter_ps"], pb["jitter_ps"],
                            *(c.p["jitter_ps"] * math.sqrt(2) for c in self.pulsed_lasers[:1])) * 1e-12 / FWHM

        def slices(k):
            """Time slices where light arrives at detector k within one period."""
            weight = self.period(k)
            seen = sum(((np.abs(v) ** 2).sum(axis=(1, 2)) for v in self.Y[k].values()), np.zeros(self.n)) * weight
            on = np.nonzero(seen > 1e-6 * max(seen.max(), 1e-300))[0]
            if not len(on):
                return [(self.tref.get(k, 0.0), self.dt, weight * 0)]
            lo, hi = on[0], on[-1] + 1
            count = min(24, hi - lo)
            cuts = np.linspace(lo, hi, count + 1).astype(int)
            out = []
            for i, j in zip(cuts, cuts[1:]):
                mask = np.zeros(self.n)
                mask[i:j] = weight[i:j]
                part = seen[i:j]
                if part.sum() > 1e-5 * seen.sum():
                    t = float((self.times(k)[i:j] * part).sum() / part.sum())
                    out.append((t, (j - i) * self.dt, mask))
            return out or [(self.tref.get(k, 0.0), self.dt, weight * 0)]

        Sa, Sb = slices(a), slices(b)
        A = [self.probability([(a, m, w)]) for _, w, m in Sa]
        B = [self.probability([(b, m, w)]) for _, w, m in Sb]
        joint = np.array([[self.probability([(a, m, w), (b, n, v)]) for _, v, n in Sb] for _, w, m in Sa])
        delay = (pb["delay_ns"] - pa["delay_ns"]) * 1e-9
        counts = np.zeros(nb)
        kmax = int((rng + abs(centre) + abs(delay)) / self.T) + 1
        t1 = np.array([t for t, _, _ in Sa])
        t2 = np.array([t for t, _, _ in Sb])
        w1 = np.array([w for _, w, _ in Sa])
        w2 = np.array([w for _, w, _ in Sb])
        sigma = np.sqrt(jitter**2 + (w1[:, None] ** 2 + w2[None, :] ** 2) / 12)
        for k in range(-min(kmax, 400), min(kmax, 400) + 1):
            tau = t2[None, :] - t1[:, None] + delay - centre + k * self.T
            weight = joint if k == 0 else np.outer(A, B)  # other pulses are independent
            near = np.abs(tau) < rng + 5 * sigma
            for u, s, v in zip(tau[near], sigma[near], weight[near]):
                counts += v * 0.5 * np.diff(erf((edges - u) / max(s * math.sqrt(2), 1e-15)))
        full = [self.click_probability([k], {k: (self.period(k), self.T)}) for k in (a, b)]
        live = math.prod(1 / (1 + p * self.rate * q["dead_ns"] * 1e-9) for p, q in zip(full, (pa, pb)))
        rate = np.clip(counts, 0, None) * self.rate * live
        width = 2 * rng / nb
        return dict(ids=[a, b], t_ns=((edges[1:] + edges[:-1]) / 2 * 1e9).tolist(), rate=rate.tolist(),
                    flat=full[0] * full[1] * self.rate * width / self.T * live, centre_ns=centre * 1e9)

    def counting(self):
        """Photon numbers per pulse, for number-resolving detectors."""
        ids = [str(i) for i in self.settings.get("counting", []) if str(i) in self.spads][:3]
        if not ids or not len(self.labels):
            return None
        nmax = {1: 40, 2: 20, 3: 12}[len(ids)]
        Ms = [self.M(k, self.period(k), self.bench.by_id[k].p["eff"]) for k in ids]
        p = photon_numbers(self.state, Ms, nmax)
        for axis, k in enumerate(ids):  # dark counts add a Poisson number to each
            mean = -math.log(1 - self.dark(k, self.T))
            if mean > 0:
                d = np.array([math.exp(-mean) * mean**i / math.factorial(i) for i in range(nmax)])
                p = np.apply_along_axis(lambda v: np.convolve(v, d)[:nmax], axis, p)
        keep = max(int(np.max(np.nonzero(p > 1e-9)[a], initial=0)) for a in range(len(ids))) + 1
        keep = max(keep, 4)
        cut = p[tuple(slice(0, keep) for _ in ids)]
        return dict(ids=ids, size=keep, probability=cut.ravel().tolist(), captured=float(p.sum()),
                    mean=[float(np.sum(M * self.state.mean_matrix()).real) for M in Ms])

    def homodyne(self, c):
        return dict(photon_flux=[0.0, 0.0], power_w=[0.0, 0.0], noise_db=None)

    def beams(self):
        out, fib = [], {}
        kinds = [("laser", g) for l in self.lasers for g in l.graphs.values()]
        for f in self.gauss:
            kinds += [("pairs", g) for g in ({id(f.top): f.top, id(f.bot): f.bot}).values()]
        kinds += [("photon", g) for _, g, _ in self.outputs]
        from .util import FREE_END
        for kind, g in kinds:
            for node in g.nodes:
                if node.flux < 0.1:
                    continue
                if node.kind == "free":
                    L = FREE_END if node.end is None else node.end
                    e = node.pos + L * node.k
                    out.append(dict(kind=kind, nm=g.lam * 1e9, flux=node.flux, a=(node.pos * 1e3).tolist(), b=(e * 1e3).tolist(),
                                    w=[node.shape.w * 1e3, node.shape.travel(L).w * 1e3], open=node.end is None))
                elif node.kind == "fiber":
                    f = fib.setdefault(self.bench.cables[node.key[0]][0], dict(flux=0.0, nm=0.0))
                    if node.flux > f["flux"]:
                        f["nm"] = g.lam * 1e9
                    f["flux"] += node.flux
        return out, fib

    def summary(self):
        out = dict(rep_mhz=self.rate / 1e6, crystals=[f.info for f in self.gauss if hasattr(f, "info")])
        counting = self.counting()
        if counting:
            out["counting"] = counting
        return out
