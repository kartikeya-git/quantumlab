"""Runs every source through the bench and collects rates, correlations and spectra."""
import itertools
import math

import numpy as np

import optics as O
from optics import HBAR

from .bench import Bench, solve
from .channels import make_channel, stacked
from .modes import cavities
from .readout import Readout
from .sources import Emitters, Laser, Pairs, Thermal
from .util import MAX_GRID, TWOPI, partitions, shift

# ------------------------------------------------------------------ detection
class Measurement(Readout):
    def __init__(self, scene, settings):
        self.bench = b = Bench(scene, settings.get("mode") or scene.get("mode") or "real")
        self.settings = settings
        self.fast = bool(settings.get("fast"))
        self.lasers = [Laser(b, c) for c in b.comps if c.type == "laser" and c.p["power_mw"] > 0]
        self.gauss = []
        for l in self.lasers:
            for h, g in l.graphs.items():
                by = {}
                for i, c in g.probes("spdc"):
                    if abs(g.lam * 1e9 - c.p["pump_nm"]) < 1:
                        s = c.p["signal_nm"] * 1e-9
                        if s and s <= g.lam * 1.02:
                            b.warn("A pair crystal's signal wavelength must be longer than its pump wavelength.")
                            continue
                        by.setdefault(s, []).append((i, c))
                self.gauss += [Pairs(b, l, h, p) for p in by.values()]
        self.gauss = [f for f in self.gauss if f.procs]
        self.gauss += [Thermal(b, c) for c in b.comps if c.type == "sld" and c.p["power_mw"] > 0]
        clocks = {}
        for c in b.comps:
            if c.type == "emitter" and c.p["brightness"] > 0:
                clocks.setdefault(c.p["rep_mhz"], []).append(c)
        self.emitters = [Emitters(b, cs) for cs in clocks.values()]
        graphs = [g for l in self.lasers for g in l.graphs.values()]
        for f in self.gauss:
            graphs += [f.top] if f.top is f.bot else [f.top, f.bot]
        graphs += [i[1] for e in self.emitters for i in e.items]
        self.graphs = graphs
        for g in graphs:
            for _, _, mode in cavities(b, g):
                if mode["input_overlap"] < 0.99:
                    b.warn(f"Passes round a cavity keep the incoming beam's shape, but the cavity's own mode overlaps it only "
                           f"{100 * mode['input_overlap']:.0f} %. Turn on beam modes to include the mismatch.")
        self.chans = {}
        for c in b.comps:
            if c.type == "bhd":
                for s in "AB":
                    self.chans[c.id, s] = make_channel(c, s, {(c.id, s)}, graphs)
            elif c.type in O.DETECTORS:
                self.chans[c.id] = make_channel(c, "", {(c.id, "face"), (c.id, "port")}, graphs, settings.get("analysers", {}).get(c.id))
        self.flux = {k: 0.0 for k in self.chans}
        self.watts = {k: 0.0 for k in self.chans}
        self.gammas = {k: [] for k in self.chans}   # graph, sinks, coherency matrix
        self.spectra = {k: [] for k in self.chans}
        self.groups = self._groups(settings.get("coincidences", []))
        self.window = float(settings.get("window_ns", 2)) * 1e-9
        if not (0 < self.window < 1):
            raise ValueError("The coincidence window must be positive")
        self.pairs = sorted({p for g in self.groups for p in itertools.combinations(g, 2)} |
                            ({tuple(self.hist)} if self.hist else set()))
        self.mass = {p: [] for p in self.pairs}      # correlated events against delay t1 - t2
        self.flat = {p: 0.0 for p in self.pairs}
        self.high = {}                                # cumulants of order three and up
        self._lasers()
        for f in self.gauss:
            self._gaussian(f)
        for e in self.emitters:
            self._emitters(e)

    def _groups(self, raw):
        ok = {c.id for c in self.bench.comps if c.type == "spad"}
        h = self.settings.get("histogram")
        self.hist = [str(i) for i in h] if h and len(h) == 2 and h[0] != h[1] and {str(i) for i in h} <= ok else None
        out = []
        for g in raw:
            g = tuple(dict.fromkeys(str(i) for i in g))
            if 2 <= len(g) <= 4 and set(g) <= ok and g not in out:
                out.append(g)
        return out

    # ---- lasers
    def _lasers(self):
        self.lines = []  # (laser, harmonic, {channel: modes at line centre})
        for l in self.lasers:
            for h, g in l.graphs.items():
                hit = {k: c.maps[id(g)] for k, c in self.chans.items() if id(g) in c.maps}
                sp = max([g.tmax[i] - self.chans[k].tmin[id(g)] for k, (s, _) in hit.items() for i in s], default=0.0)
                d, wt = l.line(h * sp, 2001, self.bench)
                want = [i for s, _ in hit.values() for i in s] if self.fast else None
                x = l.fields(d, h, want)
                if not self.fast:
                    for i, v in x.items():
                        g.nodes[i].flux = float(wt @ (np.abs(v) ** 2).sum(axis=(1, 2)))
                mid = {}
                for k, (s, B) in hit.items():
                    X = stacked(x, s, len(d), 1)[:, :, 0]
                    y = X @ B.T
                    f = float(wt @ (np.abs(y) ** 2).sum(axis=1))
                    self.flux[k] += f
                    self.watts[k] += f * HBAR * g.w0
                    self.gammas[k].append((g, s, np.einsum("j,ja,jb->ab", wt, X.conj(), X)))
                    self.spectra[k].append(dict(kind="line", nm=g.lam * 1e9, flux=f))
                    mid[k] = y[len(d) // 2]
                self.lines.append((l, h, mid))
        for a, (l1, h1, m1) in enumerate(self.lines):
            for l2, h2, m2 in self.lines[a + 1:]:
                if l1 is l2:
                    continue
                dw = l1.graphs[h1].w0 - l2.graphs[h2].w0
                x = abs(dw) * self.window / 2
                for p in self.pairs:
                    if all(q in m1 and q in m2 and len(m1[q]) == len(m2[q]) for q in p):
                        beat = np.vdot(m1[p[0]], m2[p[0]]) * np.vdot(m2[p[1]], m1[p[1]])
                        self.flat[p] += 2 * float(beat.real) * float(np.sinc(x / math.pi))

    # ---- pair and thermal light
    def _gaussian(self, f):
        ids = [k for k in self.chans if any(id(g) in self.chans[k].maps for g in (f.top, f.bot))]
        nt = len(f.top.nodes)
        nb = 0 if isinstance(f, Thermal) else 1
        two = nb and not f.degenerate
        rows = {}
        for k in ids:
            m = self.chans[k].maps
            rows[k] = (m.get(id(f.top)), m.get(id(f.bot)) if nb else None)
        want = [i for t, _ in rows.values() if t for i in t[0]] + [nt + i for _, b in rows.values() if b for i in b[0]]
        if f.laser:
            pump0 = {i: v[0, :, 0] for i, v in f.laser.fields(np.zeros(1), f.harmonic, f.pump_probes).items()}
        else:
            pump0 = None
        f.pump0 = pump0
        if not self.fast:  # photon flux along every beam, for display
            W = np.linspace(-f.half, f.half, 256)
            x, D = f.transfer(pump0, W, want=None)
            for i, R in x.items():
                g, j = (f.top, i) if i < nt else (f.bot, i - nt)
                if i < nt or two:
                    R = np.broadcast_to(R, (len(W),) + R.shape[1:])
                    g.nodes[j].flux = float(np.einsum("wap,wpq,waq->", R, D, R.conj()).real * (W[1] - W[0]) / TWOPI)
            del x
        if not want:
            return
        spread = f.spread([k for k in ids if isinstance(k, str)])
        W = np.linspace(-f.half, f.half, 2049)
        x, D = f.transfer(pump0, W, want=want)
        env = np.zeros(len(W))
        for i in want:
            if i in x:
                R = np.broadcast_to(x[i], (len(W),) + x[i].shape[1:])
                env = np.maximum(env, np.einsum("wap,wpq,waq->w", R, D, R.conj()).real)
        if env.max() <= 0:
            return
        for k in [k for k in ids if not isinstance(k, str)]:
            for g, off, q in ((f.top, 0, rows[k][0]), (f.bot, nt, rows[k][1] if two else None)):
                if q:
                    y = (q[1].conj() if off else q[1]) @ stacked(x, q[0], len(W), D.shape[-1], off)
                    fl = float(np.einsum("wap,wpq,waq->", y, D, y.conj()).real * (W[1] - W[0]) / TWOPI)
                    self.flux[k] += fl
                    self.watts[k] += fl * HBAR * g.w0
        ids = [k for k in ids if isinstance(k, str)]
        want = [i for k in ids for q, off in zip(rows[k], (0, nt)) if q for i in [off + j for j in q[0]]]
        if not want:
            return
        half = min(1.15 * np.abs(W[env > 1e-6 * env.max()]).max() + (W[1] - W[0]), f.half)
        need = 2 * half * (4 * spread + 24 * math.pi / half) / TWOPI
        n = 1 << math.ceil(math.log2(max(need, 1024)))
        if n > MAX_GRID:
            n = MAX_GRID
            self.bench.warn("Path differences are very long compared with the photons' coherence time, so fine spectral fringes are under-resolved. A band-pass filter in front of the detectors helps.")
        dw = 2 * half / n
        W = (np.arange(n) - n // 2) * dw
        if f.laser:
            deltas, wts = f.laser.line(f.harmonic * spread, 41, self.bench)
        else:
            deltas, wts = np.zeros(1), np.ones(1)
        pumps = f.laser.fields(deltas, f.harmonic, f.pump_probes) if f.laser else {}
        order3 = [g for g in {s for q in self.groups for r in range(3, len(q) + 1) for s in itertools.combinations(q, r)} if set(g) <= set(ids)]
        pairs = [p for p in self.pairs if set(p) <= set(ids)]
        lines = self._family_lines(f, ids, deltas)
        for j, wt in enumerate(wts):
            x, D = f.transfer({i: v[j, :, 0] for i, v in pumps.items()}, W, f.harmonic * deltas[j] if f.laser else 0.0, want)
            cols = D.shape[-1]
            R = {}
            for k in ids:
                parts = []
                for g, off, r, conj in ((f.top, 0, rows[k][0], False), (f.bot, nt, rows[k][1], True)):
                    if r:
                        X = stacked(x, r[0], n, cols, off)
                        parts.append((r[1].conj() if conj else r[1]) @ X)
                        if not conj or two:
                            Gm = np.einsum("wap,wpq,wbq->ab", X, D, X.conj()) * dw / TWOPI * wt
                            self.gammas[k].append((g, r[0], Gm if conj else Gm.conj()))
                            y = parts[-1]
                            s = np.einsum("wap,wpq,waq->w", y, D, y.conj()).real
                            fl = float(s.sum() * dw / TWOPI) * wt
                            self.flux[k] += fl
                            self.watts[k] += fl * HBAR * g.w0
                            if j == len(wts) // 2:
                                ww = g.w0 - W if conj else g.w0 + W
                                self.spectra[k].append(dict(kind="band", w=ww, s=s, flux=fl))
                R[k] = parts
                if nb:  # keep the doubled structure even when one band misses this detector
                    m = [p.shape[1] for p in parts]
                    if len(parts) == 1:
                        z = np.zeros((n, 0, cols), complex)
                        parts = [parts[0], z] if rows[k][0] else [z, parts[0]]
                R[k] = (np.concatenate(parts, axis=1), parts[0].shape[1])
            cache = {}

            def cov(a, b):
                if (a, b) not in cache:
                    cache[a, b] = np.conj(np.swapaxes(cache[b, a], 1, 2)) if (b, a) in cache else (R[a][0] @ D) @ np.conj(np.swapaxes(R[b][0], 1, 2))
                return cache[a, b]

            here = lines(j, W, dw, R)
            for p in pairs:
                a, b = p
                C12 = cov(a, b)
                t0 = self._t0(f, a) - self._t0(f, b)
                spec = C12 * np.exp(-1j * W * t0)[:, None, None]
                dt = TWOPI / (n * dw)
                nt2 = min(n << max(0, math.ceil(math.log2(16 * dt / self.window))), max(n, 1 << 18))  # finer than the window
                pad = np.zeros((nt2,) + spec.shape[1:], complex)
                pad[nt2 // 2 - n // 2:nt2 // 2 + n // 2] = spec
                ct = np.fft.fftshift(np.fft.fft(np.fft.ifftshift(pad, axes=0), axis=0), axes=0) * dw / TWOPI
                dt = TWOPI / (nt2 * dw)
                tau = (np.arange(nt2) - nt2 // 2) * dt
                lin = sum((np.multiply.outer(np.exp(-1j * (W[i] * tau + W[i] * t0)), np.outer(v[a], v[b].conj())) for i, v in here if a in v and b in v), np.zeros(1))
                K = f.sym * ((np.abs(ct + lin) ** 2) - np.abs(lin) ** 2).sum(axis=(1, 2)) if here else f.sym * (np.abs(ct) ** 2).sum(axis=(1, 2))
                self.mass[p].append((tau + t0, K * dt * wt))
            for g in order3:
                self.high[g] = self.high.get(g, 0.0) + wt * self._loops(g, cov, f.sym, dw, here)

    def _t0(self, f, k):
        t = self.chans[k].tmin
        return min(t[id(g)] for g in (f.top, f.bot) if id(g) in t)

    def _family_lines(self, f, ids, deltas):
        """Laser light in the same band, as (grid index, {channel: doubled mode vector}) per pump sample."""
        use = []
        if not isinstance(f, Thermal):
            for l, h, mid in self.lines:
                wl = l.graphs[h].w0
                for g, conj in ((f.top, False), (f.bot, True)):
                    if abs(wl - g.w0) < f.half:
                        locked = l is f.laser and f.degenerate and h == 1 and f.harmonic == 2
                        if locked and conj:
                            continue
                        use.append((l, h, wl, g, conj, locked, mid))

        def at(j, W, dw, R):
            out = []
            for l, h, wl, g, conj, locked, mid in use:
                off = (wl - g.w0) * (-1 if conj else 1)
                i = int(round(off / dw)) + len(W) // 2
                if not 0 <= i < len(W):
                    continue
                if locked:
                    x = l.fields(deltas[j:j + 1], 1, [s for k in ids if id(l.graphs[1]) in self.chans[k].maps for s in self.chans[k].maps[id(l.graphs[1])][0]])
                v = {}
                for k in ids:
                    if k not in mid:
                        continue
                    y = mid[k]
                    if locked:
                        s, B = self.chans[k].maps[id(l.graphs[1])]
                        y = B @ stacked(x, s, 1, 1)[0, :, 0]
                    full, m = R[k]
                    d = np.zeros(full.shape[1], complex)
                    if not conj and m == len(y):
                        d[:m] = y
                    if (conj or locked) and full.shape[1] - m == len(y):
                        d[m:] = y.conj()
                    v[k] = d
                out.append((i, v))
            return out
        return at

    def _loops(self, g, cov, sym, dw, lines):
        """Joint cumulant of three or more detectors, integrated over all time differences.
        shortcut: assumes the window is longer than the photons' coherence time, revisit for narrow cavity-filtered pairs."""
        total = 0.0
        for perm in itertools.permutations(g[1:]):
            ring = (g[0],) + perm
            Cs = [cov(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
            M = Cs[0]
            for c in Cs[1:]:
                M = M @ c
            total += float(np.trace(M, axis1=1, axis2=2).sum().real) * dw / TWOPI
            for i, v in lines:
                for cut in range(len(ring)):
                    a, b = ring[cut], ring[(cut + 1) % len(ring)]
                    if a in v and b in v:
                        u = v[b].conj()
                        for s in range(1, len(ring)):
                            u = u @ Cs[(cut + s) % len(ring)][i]
                        total += float((u @ v[a]).real)
        return sym * total

    # ---- emitters
    def _emitters(self, em):
        ids = [k for k, c in self.chans.items() if any(id(i[1]) in c.maps for i in em.items)]
        if not self.fast:
            for c, g, seed, gam, j in em.items:
                x = solve(len(g.nodes), [(e.dst, e.src, lambda e=e, g=g: e.matrix(np.array([g.w0]))) for e in g.edges], {seed: j[None, :, None]}, 1)
                for i, v in x.items():
                    g.nodes[i].flux = float((np.abs(v) ** 2).sum()) * c.p["brightness"] / em.T
        if not ids:
            return
        em.prepare([k if isinstance(k, str) else k[0] for k in ids])
        psi, tref = {}, {}
        for k in ids:
            tref[k] = min(t for i in em.items for t in [self.chans[k].tmin.get(id(i[1]), math.inf)])
            for e, (c, g, *_ ) in enumerate(em.items):
                if id(g) not in self.chans[k].maps:
                    continue
                s, B = self.chans[k].maps[id(g)]
                X = stacked(em.fields[e], s, em.n, 1)[:, :, 0]
                w = em.wave(e, X @ B.T, tref[k])
                psi[k, e] = w
                p = c.p["brightness"] / em.T
                spec = np.abs(math.sqrt(em.items[e][3]) / (em.items[e][3] / 2 - 1j * em.W)) ** 2 / (em.n * em.dt)
                fl = float((np.abs(w) ** 2).sum()) * em.dt * p
                self.flux[k] += fl
                self.watts[k] += fl * HBAR * g.w0
                self.gammas[k].append((g, s, np.einsum("w,wa,wb->ab", spec * p, X.conj(), X)))
                order = np.argsort(em.W)
                self.spectra[k].append(dict(kind="band", w=(g.w0 + em.W)[order], s=((np.abs(X @ B.T) ** 2).sum(axis=1) * spec)[order], flux=fl))
        span = max(self.window, 2e-9 * float(self.settings.get("range_ns", 20))) if self.hist else self.window
        kmax = min(math.ceil(span / em.T) + em.overlap, 4000)
        for p in self.pairs:
            if set(p) <= set(ids):
                self._emitter_pair(em, p, psi, tref, kmax)
        want = {s for q in self.groups for r in range(3, len(q) + 1) for s in itertools.combinations(q, r) if set(s) <= set(ids)}
        for g in sorted(want, key=len):
            self.high[g] = self.high.get(g, 0.0) + self._emitter_many(em, g, psi, tref)

    def _emitter_pair(self, em, p, psi, tref, kmax):
        a, b = p
        n2 = 2 * em.n
        F = lambda v: np.fft.fft(v, n2)
        corr = lambda A, B: np.fft.ifft(F(A) * F(B.conj()).conj()) * em.dt  # integral of A(t) B(t - tau)
        lag = np.fft.fftfreq(n2, 1 / n2).astype(int)
        size = kmax * em.m + em.n
        out = np.zeros(2 * size + 1)
        es = range(len(em.items))
        for e, e2 in itertools.product(es, es):
            pr = em.items[e][0].p["brightness"] * em.items[e2][0].p["brightness"] / em.T
            if (a, e) in psi and (b, e2) in psi:
                c = corr((np.abs(psi[a, e]) ** 2).sum(axis=1), (np.abs(psi[b, e2]) ** 2).sum(axis=1)).real * pr * em.dt
                for k in range(-kmax, kmax + 1):
                    if e == e2 and k == 0:
                        continue
                    i = lag - k * em.m + size  # photon 2 was emitted k periods later
                    ok = (i >= 0) & (i <= 2 * size)
                    np.add.at(out, i[ok], c[ok])
            if all((d, q) in psi for d in p for q in (e, e2)):
                V = math.sqrt(em.items[e][0].p["indist"] * em.items[e2][0].p["indist"])
                w0 = em.items[e][1].w0 - em.items[e2][1].w0
                if len(psi[a, e][0]) != len(psi[a, e2][0]) or len(psi[b, e][0]) != len(psi[b, e2][0]) or abs(w0) > 1e13:
                    continue
                t = (np.arange(em.n) - em.n // 8) * em.dt
                for k in range(-em.overlap, em.overlap + 1):
                    if e == e2 and k == 0:
                        continue
                    s = k * em.m
                    if abs(s) >= em.n:
                        continue
                    A = (psi[a, e].conj() * shift(psi[a, e2], s)).sum(axis=1) * np.exp(1j * w0 * (t + tref[a]))
                    B = (psi[b, e] * shift(psi[b, e2], s).conj()).sum(axis=1) * np.exp(-1j * w0 * (t + tref[b]))
                    i = lag + size
                    np.add.at(out, i, corr(A, B).real * pr * V * em.dt)
        tau = (np.arange(2 * size + 1) - size) * em.dt + tref[a] - tref[b]
        fa, fb = (sum(float((np.abs(psi[d, e]) ** 2).sum()) * em.dt * em.items[e][0].p["brightness"] / em.T for e in es if (d, e) in psi) for d in p)
        keep = np.abs(tau - tref[a] + tref[b]) <= (kmax - em.overlap) * em.T + em.T / 2
        self.mass[p].append((tau[keep], out[keep]))
        self.flat[p] -= fa * fb

    def _emitter_many(self, em, g, psi, tref):
        """Cumulant for three or more detectors firing in one clock cycle, by summing over photon permutations.
        shortcut: counts a whole clock period as coincident, revisit if the window is shorter than the photon."""
        labels = [(e, k) for e in range(len(em.items)) for k in range(-em.overlap, em.overlap + 1)]
        gate = np.zeros(em.n, bool)
        i0 = em.n // 8 - em.m // 4
        gate[max(i0, 0):min(i0 + em.m, em.n)] = True
        ov = {}
        for d in g:
            w = [np.where(gate[:, None], shift(psi[d, e], k * em.m), 0) if (d, e) in psi and abs(k * em.m) < em.n else None for e, k in labels]
            M = np.zeros((len(labels),) * 2, complex)
            for i, a in enumerate(w):
                for j, b in enumerate(w):
                    if a is not None and b is not None and a.shape == b.shape:
                        s = 1.0 if i == j else (em.items[labels[i][0]][0].p["indist"] * em.items[labels[j][0]][0].p["indist"]) ** 0.25
                        M[i, j] = np.vdot(a, b) * em.dt * s
            ov[d] = M
        live = [i for i in range(len(labels)) if any(ov[d][i, i].real > 1e-12 for d in g)]
        total = 0.0
        for tup in itertools.permutations(live, len(g)):
            pr = math.prod(em.items[labels[i][0]][0].p["brightness"] for i in tup)
            for perm in itertools.permutations(range(len(g))):
                total += pr * np.prod([ov[d][tup[i], tup[perm[i]]] for i, d in enumerate(g)]).real
        total /= em.T
        flux = {d: sum(float((np.abs(psi[d, e]) ** 2).sum()) * em.dt * em.items[e][0].p["brightness"] / em.T for e in range(len(em.items)) if (d, e) in psi) for d in g}
        for part in partitions(g):
            if len(part) == 1:
                continue
            v = self.window ** (len(part) - 1)
            for q in part:
                q = tuple(d for d in g if d in q)
                v *= flux[q[0]] if len(q) == 1 else (self._windowed([self.mass[q][-1]], q)[0] - flux[q[0]] * flux[q[1]] * self.window if len(q) == 2 else self.high.get(q, 0.0))
            total -= v
        return total
