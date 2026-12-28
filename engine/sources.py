"""Light sources: lasers, pair crystals, thermal light and single-photon emitters."""
import math

import numpy as np

import optics as O
from optics import C, HBAR, Shape, basis

from . import matching
from .bench import Graph, solve
from .util import TWOPI

# ------------------------------------------------------------------ coherent light
class Laser:
    """One laser and, if it meets a doubler, its phase-locked second harmonic."""

    def __init__(self, bench, c):
        self.c = c
        p = c.p
        lam = p["wavelength_nm"] * 1e-9
        w = TWOPI * C / lam + TWOPI * p["detuning_mhz"] * 1e6
        self.flux = p["power_mw"] * 1e-3 / (HBAR * w)
        self.sigma = TWOPI * p["linewidth_mhz"] * 1e6 / 2.3548200450309493
        self.graphs = {}
        a = math.radians(p["pol_deg"])
        self.jones = np.array([math.cos(a), math.sin(a)]) * math.sqrt(self.flux)
        lam = TWOPI * C / w
        g = self.graphs[1] = Graph(bench, lam)
        self.seed = g.node("free", (c.id, "out", ""), c.pos, c.x, Shape.waist(lam, p["waist_mm"] * 1e-3), self.flux)
        g.trace()
        self.shg = g.probes("shg")
        if self.shg:
            x = self.solve1(np.zeros(1))
            for i, d in self.shg:
                P = float((np.abs(x[i]) ** 2).sum()) * HBAR * w if i in x else 0.0
                d.depletion = 1 / math.cosh(min(math.sqrt(d.p["eff"] * P), 300))
            g2 = Graph(bench, lam / 2)
            self.seeds2 = []
            for i, d in self.shg:
                n = g.nodes[i]
                f = sum(abs(v) ** 2 for v in self._double(x[i][0, :, 0], d)) if i in x else 0
                if f > 0:
                    self.seeds2.append((g2.node("free", (d.id, "face", ""), n.pos, n.k, Shape(lam / 2, n.shape.q), float(f)), i, d))
            if self.seeds2:
                self.graphs[2] = g2.trace()

    def _double(self, a, d):
        """Second-harmonic amplitude for plane-wave, phase-matched doubling."""
        f = float((np.abs(a) ** 2).sum())
        if f == 0:
            return a * 0
        w = self.graphs[1].w0
        ph = a[np.argmax(np.abs(a))]
        ph = ph / abs(ph)
        return a * ph / math.sqrt(f) * math.sqrt(f / 2) * math.tanh(math.sqrt(d.p["eff"] * f * HBAR * w))

    def solve1(self, delta, want=None):
        g = self.graphs[1]
        w = g.w0 + delta
        return solve(len(g.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g.edges],
                     {self.seed: self.jones[None, :, None]}, len(delta), want)

    def fields(self, delta, harmonic=1, want=None):
        """{node: (len(delta), 2, 1)} for the laser detuned by each delta."""
        if harmonic == 1:
            return self.solve1(delta, want)
        x = self.solve1(delta, [i for _, i, _ in self.seeds2])
        g = self.graphs[2]
        w = g.w0 + 2 * delta
        seeds = {}
        for node, i, d in self.seeds2:
            s = np.array([self._double(a[:, 0], d) for a in x[i]])[:, :, None]
            seeds[node] = seeds.get(node, 0) + s
        return solve(len(g.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g.edges], seeds, len(delta), want)

    def line(self, spread, cap, bench):
        """Detunings and weights that sample the Gaussian line finely enough for the delays present."""
        if self.sigma * spread < 0.02:
            return np.zeros(1), np.ones(1)
        n = int(8 * self.sigma * 4 * spread / TWOPI) + 2
        if n > cap:
            if self.sigma * spread > 0.5 * cap:
                bench.warn("Delays are much longer than the laser's coherence length. Fringes there are washed out, and remaining ones are numerical.")
            n = cap
        d = np.linspace(-4, 4, max(n, 9) | 1) * self.sigma
        wt = np.exp(-0.5 * (d / self.sigma) ** 2) if self.sigma else np.ones(1)
        return d, wt / wt.sum()


# ------------------------------------------------------------------ Gaussian (pair and thermal) light
class Pairs:
    """Squeezed light from every crystal that one pump field drives at the same signal wavelength."""

    def __init__(self, bench, laser, harmonic, passes):
        self.bench, self.laser, self.harmonic = bench, laser, harmonic
        gp = laser.graphs[harmonic]
        self.wp = gp.w0
        lamp, c0 = gp.lam, passes[0][1]
        lams = c0.p["signal_nm"] * 1e-9 or 2 * lamp
        self.degenerate = abs(lams / (2 * lamp) - 1) < 1e-6
        self.ws = self.wp / 2 if self.degenerate else TWOPI * C / lams
        self.wi = self.wp - self.ws
        self.sym = 0.5 if self.degenerate else 1.0
        x = laser.fields(np.zeros(1), harmonic, [i for i, _ in passes])
        self.half = min(max(self._match(c)[1] for _, c in passes), 0.3 * min(self.ws, self.wi))
        self.top = Graph(bench, TWOPI * C / self.ws, self.half)
        self.bot = self.top if self.degenerate else Graph(bench, TWOPI * C / self.wi, self.half)
        self.procs, self.passes = [], []
        for i, c in passes:
            if i in x:
                self._add_crystal(i, c, gp.nodes[i], float((np.abs(x[i]) ** 2).sum()) * HBAR * self.wp * 1e3)
        for g in {id(self.top): self.top, id(self.bot): self.bot}.values():
            g.trace()
        self.pump_probes = [i for i, _ in passes]

    def _match(self, c):
        """Phase mismatch dk*L/2 against offset W, its half range, and the emission bandwidth integral."""
        _, n1, n2 = matching.indices(c)
        L = c.p["length_mm"] * 1e-3
        k = lambda n, w: n(w) * w / C
        k0 = k(n1, self.ws) + k(n2, self.wi)
        off = matching.solve(c, self.wp, self.ws, self.wi)[0] * L / 2
        f = lambda W: off - (k(n1, self.ws + W) + k(n2, self.wi - W) - k0) * L / 2
        W = np.concatenate([[0], np.geomspace(1e-7, 0.3, 4000)]) * min(self.ws, self.wi)
        bad = (np.abs(f(W)) > 8 * math.pi) | (np.abs(f(-W)) > 8 * math.pi)
        half = W[np.argmax(bad)] if bad.any() else W[-1]
        g = np.linspace(-half, half, 8001)
        # the brightness belongs to the phase-matched crystal, so its band integral leaves the offset out
        return f, half, float((np.sinc((f(g) - off) / math.pi) ** 2).sum() * (g[1] - g[0]) / TWOPI)

    def _add_crystal(self, probe, c, n, mw):
        kind = c.p["kind"]
        np_, n1, n2 = matching.indices(c)
        _, _, S = self._match(c)
        dk0, angle, problem = matching.solve(c, self.wp, self.ws, self.wi)
        if problem:
            self.bench.warn(problem)
            return
        if c.p["brightness_from"] != "as entered":
            c.p["brightness"] = matching.brightness(c, self.wp, self.ws, self.wi, S)
        u, v = O._transverse(c.y, n.k), O._transverse(c.z, n.k)
        q = Shape.waist(self.top.lam, c.p["waist_mm"] * 1e-3)
        flux = max(c.p["brightness"] * mw, 1.0)
        base = dict(probe=probe, c=c, L=c.p["length_mm"] * 1e-3, S=S, comp=c.p["compensated"] == "yes", np=np_, dk0=dk0)

        def out(g, k):
            return g.node("free", (c.id, "face", ""), n.pos, k, Shape.waist(g.lam, c.p["waist_mm"] * 1e-3), flux)

        def add(k1, p1, i1, k2, p2, i2, pump, share, phase=0.0):
            """Photon 1 (direction, polarisation, index) in the signal band, photon 2 in the idler band."""
            t, b = out(self.top, k1), out(self.bot, k2)
            self.procs.append(dict(base, top=t, a=basis(k1) @ p1, bot=b, b=basis(k2) @ p2, ns=i1, ni=i2,
                                   pump=n.E @ pump, share=share, phase=phase, gain=k1 is k2))

        def both(k1, p1, i1, k2, p2, i2, *rest):
            add(k1, p1, i1, k2, p2, i2, *rest)
            if self.degenerate and not (k1 is k2 and p1 is p2):  # the same pair seen from the other photon
                add(k2, p2, i2, k1, p1, i1, *rest)

        if "non-collinear" not in kind:
            if "type 0" in kind:
                both(n.k, v, n2, n.k, v, n2, v, 2.0 if self.degenerate else 1.0)
            else:
                both(n.k, u, n1, n.k, v, n2, u, 1.0)
        else:
            a, phi = math.radians(c.p["half_angle_deg"]) if angle is None else angle, math.radians(c.p["phase_deg"])
            ka, kb = O._rotation(v, a) @ n.k, O._rotation(v, -a) @ n.k
            pa, pb = O._transverse(c.y, ka), O._transverse(c.y, kb)
            if "type II" in kind:
                both(ka, pa, n1, kb, v, n2, v, 0.5)
                both(ka, v, n2, kb, pb, n1, v, 0.5, phi)
            else:
                both(ka, pa, n1, kb, pb, n1, v, 1.0)
                both(ka, v, n1, kb, v, n1, u, 1.0, phi)

    def transfer(self, pump, W, dp=0.0, want=(), check=True):
        """Network response at offsets W for one pump sample. Returns ({block: (nw,2,cols)}, D)."""
        nt = len(self.top.nodes)
        w, wq = self.ws + dp / 2 + W, self.wi + dp / 2 - W
        nw, cols = len(W), 2 * len(self.procs)
        seeds, D = {}, np.zeros((nw, cols, cols), complex)
        blocks = []
        gains = {}
        for j, q in enumerate(self.procs):
            amp = complex(q["pump"] @ pump[q["probe"]]) if q["probe"] in pump else 0j
            mw = abs(amp) ** 2 * HBAR * self.wp * 1e3
            kl = math.sqrt(q["share"] * q["c"].p["brightness"] * mw / q["S"])
            kap = kl * np.exp(1j * (np.angle(amp) + q["phase"]))
            L = q["L"]
            ks, ki = q["ns"](w) * w / C, q["ni"](wq) * wq / C
            ks0, ki0 = q["ns"](self.ws) * self.ws / C, q["ni"](self.wi) * self.wi / C
            dl = (q["dk0"] - (ks + ki - ks0 - ki0)) * L / 2
            g = np.sqrt((kl**2 - dl**2).astype(complex))
            ch, sh = np.cosh(g), np.where(np.abs(g) < 1e-9, 1.0, np.sinh(g) / np.where(np.abs(g) < 1e-9, 1, g))
            if q["comp"]:
                hs = hi = np.ones(nw, complex)
            else:
                hs, hi = np.exp(0.5j * ks * L), np.exp(0.5j * ki * L)
            e = np.exp(1j * dl)
            Tss, Tsi = hs**2 * e * (ch - 1j * dl * sh), kap * sh * hs * hi.conj()
            Tii, Tis = (hi**2 * e).conj() * (ch + 1j * dl * sh), np.conj(kap) * sh * hi.conj() * hs
            D[:, 2 * j, 2 * j], D[:, 2 * j + 1, 2 * j + 1] = np.abs(Tsi) ** 2, np.abs(Tis) ** 2
            D[:, 2 * j, 2 * j + 1] = 0.5 * (Tss * Tis.conj() + Tsi * Tii.conj())
            D[:, 2 * j + 1, 2 * j] = D[:, 2 * j, 2 * j + 1].conj()
            for node, vec, col in ((q["top"], q["a"], 2 * j), (nt + q["bot"], q["b"], 2 * j + 1)):
                s = seeds.setdefault(node, np.zeros((1, 2, cols), complex))
                s[0, :, col] = vec
            if q["gain"]:
                gains.setdefault(q["top"], []).append(("t", q, Tss, Tsi))
                gains.setdefault(nt + q["bot"], []).append(("b", q, Tii, Tis))

        incoming = {}
        for g, off, ww, conj in ((self.top, 0, w, False), (self.bot, nt, wq, True)):
            for e in g.edges:
                d, s = off + e.dst, off + e.src
                if d in gains:
                    incoming.setdefault(d, []).append((e, s, ww, conj))
                else:
                    blocks.append((d, s, (lambda e=e, ww=ww: e.matrix(ww).conj()) if conj else (lambda e=e, ww=ww: e.matrix(ww))))
        for d, inc in incoming.items():  # light re-entering a pumped crystal is amplified, not just transmitted
            for e, s, ww, conj in inc:
                def same(e=e, ww=ww, conj=conj, d=d):
                    M = e.matrix(ww)
                    M = M.conj() if conj else M
                    ph = np.exp((-1j if conj else 1j) * e.path(ww, glass=False))
                    for side, q, Tself, _ in gains[d]:
                        v = q["a"] if side == "t" else q["b"]
                        Pv = np.outer(v, v)
                        M = M - Pv @ M + np.multiply.outer(ph * Tself, Pv)
                    return M
                blocks.append((d, s, same))
            for side, q, _, Tx in gains[d]:
                other = nt + q["bot"] if side == "t" else q["top"]
                vd, vs = (q["a"], q["b"]) if side == "t" else (q["b"], q["a"])
                for e, s, ww, conj in incoming.get(other, ()):
                    blocks.append((d, s, lambda e=e, ww=ww, conj=conj, Tx=Tx, vd=vd, vs=vs:
                                   np.multiply.outer(np.exp((-1j if conj else 1j) * e.path(ww, glass=False)) * Tx, np.outer(vd, vs))))

        def threshold(r):
            if r >= 1:
                self.bench.warn("A pumped crystal in a cavity is above its oscillation threshold. Lower the pump power: the results below are not valid.")
        x = solve(nt + len(self.bot.nodes), blocks, seeds, nw, want, threshold if check else None)
        return x, D

    def spread(self, ids):
        out = 0.0
        for g in (self.top, self.bot):
            for cid in ids:
                s = g.sinks(cid)
                if s:
                    out = max(out, max(g.tmax[i] for i in s) - min(g.tmin[i] for i in s))
        return out


class Thermal:
    """Broadband thermal light in one spatial mode, unpolarised."""
    sym, degenerate, laser = 1.0, False, None

    def __init__(self, bench, c):
        self.bench = bench
        lam = c.p["wavelength_nm"] * 1e-9
        self.ws = TWOPI * C / lam
        self.s = self.ws * c.p["bandwidth_nm"] * 1e-9 / lam / 2.3548200450309493
        self.half = min(5 * self.s, 0.3 * self.ws)
        self.flux = c.p["power_mw"] * 1e-3 / (HBAR * self.ws)
        self.top = self.bot = Graph(bench, lam, self.half)
        self.seed = self.top.node("free", (c.id, "out", ""), c.pos, c.x, Shape.waist(lam, c.p["waist_mm"] * 1e-3), self.flux)
        self.top.trace()

    def transfer(self, pump, W, dp=0.0, want=(), check=True):
        g, w = self.top, self.ws + W
        x = solve(len(g.nodes), [(e.dst, e.src, lambda e=e: e.matrix(w)) for e in g.edges], {self.seed: np.eye(2, dtype=complex)[None]}, len(W), want)
        n = self.flux / 2 * math.sqrt(TWOPI) / self.s * np.exp(-0.5 * (W / self.s) ** 2)
        return x, np.multiply.outer(n, np.eye(2)).astype(complex)

    spread = Pairs.spread


# ------------------------------------------------------------------ single-photon emitters
class Emitters:
    """Triggered single-photon sources sharing one clock."""

    def __init__(self, bench, cs):
        self.cs, self.T = cs, 1 / (cs[0].p["rep_mhz"] * 1e6)
        self.items = []
        for c in cs:
            lam, gam = c.p["wavelength_nm"] * 1e-9, 1e9 / c.p["lifetime_ns"]
            g = Graph(bench, lam)
            a = math.radians(c.p["pol_deg"])
            seed = g.node("free", (c.id, "out", ""), c.pos, c.x, Shape.waist(lam, c.p["waist_mm"] * 1e-3), c.p["brightness"] / self.T)
            g.trace()
            self.items.append((c, g, seed, gam, np.array([math.cos(a), math.sin(a)], complex)))
        self.bench = bench

    def prepare(self, ids):
        spread = 0.0
        for _, g, *_ in self.items:
            for cid in ids:
                s = g.sinks(cid)
                if s:
                    spread = max(spread, max(g.tmax[i] for i in s) - min(g.tmin[i] for i in s))
        gmax, gmin = max(i[3] for i in self.items), min(i[3] for i in self.items)
        self.m = math.ceil(self.T * 300 * gmax / TWOPI)
        self.dt = self.T / self.m
        need = (spread * 1.5 + 16 / gmin) / self.dt
        self.n = 1 << math.ceil(math.log2(max(need, 256)))
        if self.n > 1 << 18:
            self.bench.warn("A single photon stays in the setup too long to be resolved in time. Shorten the delays or raise the emitter lifetime.")
            self.n = 1 << 18
        self.W = TWOPI * np.fft.fftfreq(self.n, self.dt)
        self.overlap = min(math.ceil(spread / self.T) + 1, 12)
        self.fields = []
        for _, g, seed, gam, j in self.items:
            w = g.w0 + self.W
            want = [i for cid in ids for i in g.sinks(cid)]
            self.fields.append(solve(len(g.nodes), [(e.dst, e.src, lambda e=e, w=w: e.matrix(w)) for e in g.edges],
                                     {seed: j[None, :, None]}, self.n, want) if want else {})

    def wave(self, e, y, tref):
        """Photon wavefunction at a detector, (time, modes); y is its (n, modes) response."""
        _, g, _, gam, _ = self.items[e]
        spec = math.sqrt(gam) / (gam / 2 - 1j * self.W)
        ph = np.exp(-1j * (g.w0 + self.W) * tref + 1j * self.W * self.n * self.dt / 8)
        return np.fft.fft(y * (spec * ph)[:, None], axis=0) / (self.n * self.dt)
