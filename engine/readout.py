"""Turns the accumulated detector data into what the instruments show."""
import itertools
import math

import numpy as np

import optics as O
from optics import C, HBAR

from .channels import _plane, stacked
from .sources import Pairs
from .util import FREE_END, TWOPI, erf, partitions

class Readout:
    # ---- read-out
    def _jitter(self, p):
        return math.hypot(*(self.bench.by_id[k].p["jitter_ps"] for k in p)) * 1e-12 / 2.3548200450309493

    def _windowed(self, parts, p):
        """Correlated events inside the window, and the delay it is centred on."""
        if not parts:
            return 0.0, 0.0
        best = max(parts, key=lambda q: np.abs(q[1]).sum())
        centre = self._centre(p, best)
        shift_ = (self.bench.by_id[p[0]].p["delay_ns"] - self.bench.by_id[p[1]].p["delay_ns"]) * 1e-9
        s = max(self._jitter(p), 1e-15) * math.sqrt(2)
        total = 0.0
        for tau, m in parts:
            u = tau + shift_ - centre
            total += float((m * 0.5 * (erf((self.window / 2 - u) / s) + erf((self.window / 2 + u) / s))).sum())
        return total, centre

    def _centre(self, p, part):
        """The counter is pre-aligned to the shortest optical path, as one does with cable lengths."""
        c = [self._t0_any(k) for k in p]
        return c[0] - c[1]

    def _t0_any(self, k):
        t = self.chans[k].tmin
        f = [g for q in self.gauss if isinstance(q, Pairs) for g in (q.top, q.bot)] + [i[1] for e in self.emitters for i in e.items] + self.graphs
        return next((t[id(g)] for g in f if id(g) in t), 0.0)

    def coincidences(self):
        out = []
        spad = {k: self.bench.by_id[k].p for g in self.groups for k in g}
        for g in self.groups:
            I = {k: self.flux[k] * spad[k]["eff"] + spad[k]["dark"] for k in g}
            live = math.prod(1 / (1 + I[k] * spad[k]["dead_ns"] * 1e-9) for k in g)
            total = acc = 0.0
            for part in partitions(g):
                v = self.window ** (len(part) - 1)
                for q in part:
                    q = tuple(k for k in g if k in q)
                    eta = math.prod(spad[k]["eff"] for k in q)
                    if len(q) == 1:
                        v *= I[q[0]]
                    elif len(q) == 2:
                        v *= eta * (self._windowed(self.mass[self._pair(q)], self._pair(q))[0] + self.flat[self._pair(q)] * self.window)
                    else:
                        v *= eta * self.high.get(q, 0.0)
                total += v
                if len(part) == len(g):
                    acc = v
            out.append(dict(ids=list(g), rate=max(total, 0.0) * live, accidental=acc * live))
        rate = {tuple(sorted(o["ids"])): o["rate"] for o in out}
        for o in out:
            g = o["ids"]
            o["g2"] = o["rate"] / o["accidental"] if o["accidental"] > 0 else None
            if len(g) == 3:  # first detector heralds: g2 = R123 R1 / (R12 R13)
                a, b = (rate.get(tuple(sorted((g[0], x)))) for x in g[1:])
                if a and b:
                    p = spad[g[0]]
                    r = self.flux[g[0]] * p["eff"] + p["dark"]
                    o["heralded_g2"] = o["rate"] * r / (1 + r * p["dead_ns"] * 1e-9) / (a * b)
        return out

    def _pair(self, q):
        return q if q in self.mass else q[::-1]

    def histogram(self):
        if not self.hist:
            return None
        p = tuple(self.hist)
        a, b = (self.bench.by_id[k].p for k in p)
        rng = min(max(float(self.settings.get("range_ns", 20)), 0.01), 1e5) * 1e-9
        nb = 240
        centre = 0.0 if self.settings.get("raw_delay") else self._centre(p, None)
        shift_ = (a["delay_ns"] - b["delay_ns"]) * 1e-9
        edges = np.linspace(-rng, rng, nb + 1)
        s = max(self._jitter(p), 1e-15) * math.sqrt(2)
        counts = np.zeros(nb)
        for tau, m in self.mass[self._pair(p)]:
            u = -(tau + shift_ - centre)  # stop minus start
            fine = np.linspace(-1.25 * rng, 1.25 * rng, 20 * nb + 1)
            h, _ = np.histogram(u, fine, weights=m)
            mid = (fine[1:] + fine[:-1]) / 2
            for lo in np.nonzero(h)[0]:
                counts += h[lo] * 0.5 * np.diff(erf((edges - mid[lo]) / s))
        I = [self.flux[k] * q["eff"] + q["dark"] for k, q in zip(p, (a, b))]
        live = math.prod(1 / (1 + i * q["dead_ns"] * 1e-9) for i, q in zip(I, (a, b)))
        width = 2 * rng / nb
        flat = (I[0] * I[1] + a["eff"] * b["eff"] * self.flat[self._pair(p)]) * width
        rate = np.maximum(counts * a["eff"] * b["eff"] + flat, 0) * live
        return dict(ids=list(p), t_ns=((edges[1:] + edges[:-1]) / 2 * 1e9).tolist(), rate=rate.tolist(), flat=I[0] * I[1] * width * live, centre_ns=-centre * 1e9)

    def _quadrature(self, c, W):
        """What a homodyne detector's difference current is made of, at the offsets W.

        Returns None without a local oscillator, else (laser, harmonic, LO photon flux, parts) with one
        (crystal, t, b, weights, locked) per pair source: the current's operator over that source's inputs.
        The local oscillator's phase (settings) is already applied.
        """
        chans = [self.chans[c.id, s] for s in "AB"]
        best = max(self.lines, key=lambda q: sum(float((np.abs(q[2][ch.comp.id, ch.name]) ** 2).sum()) for ch in chans if (ch.comp.id, ch.name) in q[2]), default=None)
        if best is None:
            return None
        l, h, mid = best
        mu = {s: mid.get((c.id, s)) for s in "AB"}
        I = sum(float((np.abs(m) ** 2).sum()) for m in mu.values() if m is not None)
        if I <= 0:
            return None
        wl = l.graphs[h].w0
        phase = self.settings.get("lo_phases", {}).get(c.id, self.settings.get("lo_phase", 0.0))
        turn = np.exp(1j * phase)  # turns the measured quadrature, for state read-out
        mu = {s: v if v is None else v * turn for s, v in mu.items()}
        parts = []
        for f in self.gauss:
            if not isinstance(f, Pairs) or not f.degenerate or abs(wl - f.ws) > f.half:
                continue
            nt = len(f.top.nodes)
            locked = l is f.laser and h == 1 and f.harmonic == 2
            rows = {s: ch.maps.get(id(f.top)) for s, ch in zip("AB", chans)}
            want = [o + i for r in rows.values() if r for i in r[0] for o in (0, nt)]
            if not want:
                continue
            x, D = f.transfer(f.pump0, (0 if locked else wl - f.ws) + W, want=want)
            t = b = 0
            for s, sign in (("A", 1), ("B", -1)):
                if rows[s] and mu[s] is not None and len(mu[s]) == len(rows[s][1]):
                    n, B = rows[s]
                    t = t + sign * mu[s].conj() @ (B @ stacked(x, n, len(W), D.shape[-1]))
                    b = b + sign * mu[s] @ (B.conj() @ stacked(x, n, len(W), D.shape[-1], nt))
            if np.ndim(t):
                parts.append((f, t, b, D, locked))
        return l, h, I, parts

    def homodyne(self, c):
        eta = c.p["eff"]
        out = dict(photon_flux=[self.flux[c.id, s] for s in "AB"], power_w=[self.watts[c.id, s] for s in "AB"], noise_db=None)
        fr = np.concatenate([[c.p["freq_mhz"]], [] if self.fast else np.geomspace(0.1, 300, 60)]) * 1e6
        got = self._quadrature(c, TWOPI * np.concatenate([fr, -fr]))
        if got is None:
            return out
        l, h, I, parts = got
        noise = np.ones(len(fr))
        for f, t, b, D, locked in parts:
            q = lambda u: np.einsum("wp,wpq,wq->w", u, D, np.conj(u)).real
            if locked:
                noise += eta / I * q(t + b)[: len(fr)]
            else:  # no phase reference: only the added photons show up
                nn = q(t)
                noise += eta / I * (nn[: len(fr)] + nn[len(fr):])
        db = 10 * np.log10(np.maximum(noise, 1e-12))
        out.update(noise_db=float(db[0]), lo_nm=l.graphs[h].lam * 1e9)
        if not self.fast:
            out["spectrum"] = dict(mhz=(fr[1:] / 1e6).tolist(), db=db[1:].tolist())
        return out

    def quadratures(self, ids):
        """Joint covariance of x and p (order x1..xn, p1..pn; vacuum = 1) of several homodyne detectors."""
        comps = [self.bench.by_id[i] for i in ids]
        f0 = comps[0].p["freq_mhz"] * 1e6
        W = TWOPI * np.array([f0, -f0])
        got = [self._quadrature(c, W) for c in comps]
        if any(g is None for g in got):
            raise ValueError("Every homodyne detector needs a local oscillator")
        n = len(ids)
        V = np.eye(2 * n)
        sources = {id(f): (f, D, locked) for g in got for f, _, _, D, locked in g[3]}
        for key, (f, D, locked) in sources.items():
            vec = np.zeros((2 * n, *D.shape[:2]), complex)  # (quadrature, offset, input)
            for j, (c, (_, _, I, parts)) in enumerate(zip(comps, got)):
                for g, t, b, _, _ in parts:
                    if id(g) == key:
                        a = math.sqrt(c.p["eff"] / I)
                        vec[j] = a * (t + (b if locked else 0))
                        vec[n + j] = a * (-1j * t + (1j * b if locked else 0))
            joint = np.einsum("awp,wpq,bwq->wab", vec, D, vec.conj(), optimize=True)
            V += joint[0].real if locked else (joint[0] + joint[1]).real
        return (V + V.T) / 2

    def camera(self, c, px=120):
        s = c.surfaces[0]
        a = np.linspace(-s.a, s.a, px)
        img = np.zeros((px, px))
        for g, sinks, G in self.gammas[c.id]:
            F = []
            for i in sinks:
                n = g.nodes[i]
                r, k = _plane(c, s, g, n)
                fx = n.shape.fx(a - r[0]) * np.exp(1j * k[0] * (a - r[0]))
                fy = n.shape.fy(a - r[1]) * np.exp(1j * k[1] * (a - r[1]))
                F += [np.multiply.outer(np.multiply.outer(fy, fx), n.E[q]) for q in (0, 1)]
            lam, V = np.linalg.eigh((G + G.conj().T) / 2)
            F = np.array(F)
            for v, col in zip(lam, V.T):
                if v > 1e-9 * max(lam[-1], 1e-30):
                    img += v * (np.abs(np.tensordot(col.conj(), F, 1)) ** 2).sum(axis=-1)
        px_area = (2 * s.a / px) ** 2
        return dict(size=px, width_mm=2e3 * s.a, rate=float(img.sum() * px_area), image=(img / max(img.max(), 1e-300)).round(4).ravel().tolist())

    def polarimeter(self, c):
        J = np.zeros((2, 2), complex)
        s = c.surfaces[0]
        for g, sinks, G in self.gammas[c.id]:
            info = [(g.nodes[i],) + _plane(c, s, g, g.nodes[i]) for i in sinks]
            for a, (n1, r1, k1) in enumerate(info):
                for b, (n2, r2, k2) in enumerate(info):
                    J += (1.0 if a == b else O.overlap(n1.shape, r1, k1, n2.shape, r2, k2)) * G[2 * a:2 * a + 2, 2 * b:2 * b + 2]
        S = np.array([J[0, 0] + J[1, 1], J[0, 0] - J[1, 1], 2 * J[0, 1].real, 2 * J[0, 1].imag]).real
        if S[0] <= 0:
            return dict(stokes=None)
        return dict(stokes=(S / S[0]).tolist(), dop=float(np.linalg.norm(S[1:]) / S[0]))

    def spectrometer(self, c):
        out = []
        for q in self.spectra[c.id]:
            if q["flux"] <= 0:
                continue
            if q["kind"] == "line":
                out.append(dict(kind="line", nm=q["nm"], flux=q["flux"]))
                continue
            w, s = q["w"], q["s"]
            nm = 2e9 * math.pi * C / w
            keep = np.nonzero(s > 1e-4 * s.max())[0]
            lo, hi = max(keep[0] - 2, 0), min(keep[-1] + 3, len(s))
            nm, s = nm[lo:hi], s[lo:hi]
            k = max(1, len(nm) // 300)
            m = len(nm) // k * k
            nm, s = nm[:m].reshape(-1, k).mean(1), s[:m].reshape(-1, k).mean(1)
            o = np.argsort(nm)
            out.append(dict(kind="band", nm=nm[o].tolist(), s=(s[o] / s.max()).tolist(), flux=q["flux"]))
        return out

    def detectors(self):
        out = {}
        for c in self.bench.comps:
            if c.type not in O.DETECTORS:
                continue
            if c.type == "bhd":
                out[c.id] = self.homodyne(c)
                continue
            d = out[c.id] = dict(photon_flux=self.flux[c.id], power_w=self.watts[c.id])
            if c.type == "spad":
                r = d["photon_flux"] * c.p["eff"] + c.p["dark"]
                load = r * c.p["dead_ns"] * 1e-9
                d.update(rate=r / (1 + load), saturated=load > 0.3)
            elif c.type == "polarimeter":
                d.update(self.polarimeter(c))
            elif not self.fast and c.type == "camera":
                d["camera"] = self.camera(c)
            elif not self.fast and c.type == "spectrometer":
                d["spectrum"] = self.spectrometer(c)
        return out

    def beams(self):
        out, fib = [], {}
        kinds = [("laser", g) for l in self.lasers for g in l.graphs.values()]
        for f in self.gauss:
            kinds += [("pairs" if isinstance(f, Pairs) else "thermal", g) for g in ({id(f.top): f.top, id(f.bot): f.bot}).values()]
        kinds += [("photon", i[1]) for e in self.emitters for i in e.items]
        for kind, g in kinds:
            for n in g.nodes:
                if n.flux < 0.1:
                    continue
                if n.kind == "free":
                    L = FREE_END if n.end is None else n.end
                    e = n.pos + L * n.k
                    out.append(dict(kind=kind, nm=g.lam * 1e9, flux=n.flux, a=(n.pos * 1e3).tolist(), b=(e * 1e3).tolist(),
                                    w=[n.shape.w * 1e3, n.shape.travel(L).w * 1e3], open=n.end is None))
                elif n.kind == "fiber":
                    f = fib.setdefault(self.bench.cables[n.key[0]][0], dict(flux=0.0, nm=0.0))
                    if n.flux > f["flux"]:
                        f["nm"] = g.lam * 1e9
                    f["flux"] += n.flux
        return out, fib
