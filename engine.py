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
import heapq
import itertools
import math

import numpy as np

import optics as O
from optics import C, HBAR, N_AIR, Shape, basis

TWOPI = 2 * math.pi
MAX_NODES = 500
MAX_GRID = 1 << 16
FREE_END = 1.2  # how far an unobstructed beam is drawn, m


def erf(x):  # Abramowitz & Stegun 7.1.26, |error| < 1.5e-7
    t = 1 / (1 + 0.3275911 * np.abs(x))
    y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * np.exp(-np.minimum(x * x, 700))
    return np.sign(x) * y


# ------------------------------------------------------------------ bench
class Bench:
    def __init__(self, scene):
        self.comps = [O.Component(i) for i in scene.get("components", [])]
        self.by_id = {c.id: c for c in self.comps}
        if len(self.by_id) != len(self.comps):
            raise ValueError("Two components share the same id")
        self.cables, self.ports, self.warnings = [], {}, []
        for f in scene.get("fibers", []):
            ends = [(str(f[e][0]), int(f[e][1])) for e in ("a", "b")]
            for cid, port in ends:
                n = len(O.CATALOG[self.by_id[cid].type].get("ports", [])) if cid in self.by_id else 0
                if not 0 <= port < n:
                    raise ValueError("A fibre is connected to a port that does not exist")
                if (cid, port) in self.ports:
                    raise ValueError("Two fibres are connected to the same port")
                self.ports[cid, port] = (len(self.cables), ends.index((cid, port)))
            self.cables.append((str(f["id"]), O.params_of(O.FIBER, f.get("params", {})), ends))

    def warn(self, text):
        if text not in self.warnings:
            self.warnings.append(text)


class Node:
    def __init__(self, kind, key, pos, k, shape, flux):
        self.kind, self.key, self.pos, self.k, self.shape, self.flux = kind, key, pos, k, shape, flux
        self.E = basis(k) if k is not None else None
        self.end = None


class Edge:
    __slots__ = ("src", "dst", "J", "opl", "L", "phase")

    def __init__(self, src, dst, J, opl, L, phase):
        self.src, self.dst, self.J, self.opl, self.L, self.phase = src, dst, J, opl, L, phase

    def path(self, w, glass=True):
        o = (self.opl(w) if callable(self.opl) else self.opl) if glass else 0.0
        return w / C * (N_AIR * self.L + o) + self.phase

    def matrix(self, w):
        J = self.J(w) if callable(self.J) else self.J
        return np.exp(1j * self.path(w))[:, None, None] * J

    def delay(self, w0):
        h = 1e-4 * w0
        return float(self.path(w0 + h) - self.path(w0 - h)) / (2 * h)


class Graph:
    """All beams of one wavelength band."""

    def __init__(self, bench, lam, half_band=0.0):
        self.bench, self.lam, self.w0 = bench, lam, TWOPI * C / lam
        self.probe_w = self.w0 + np.linspace(-1, 1, 9) * half_band if half_band else np.array([self.w0])
        self.nodes, self.edges, self.groups, self.heap = [], [], {}, []

    def node(self, kind, key, pos, k, shape, flux):
        """Find or create. Beams leaving the same surface along the same line are one mode."""
        for i in self.groups.setdefault((kind, key), []):
            n = self.nodes[i]
            if k is None or (np.abs(n.pos - pos).max() < 2e-5 and np.abs(n.k - k).max() < 1e-5 and n.shape.slit is shape.slit):
                return i
        if len(self.nodes) >= MAX_NODES:
            self.bench.warn("Some beams never leave the setup and were cut off. Check for slightly misaligned mirrors facing each other.")
            return None
        self.nodes.append(Node(kind, key, pos, k, shape, flux))
        i = len(self.nodes) - 1
        self.groups[kind, key].append(i)
        if kind in ("free", "fiber"):
            heapq.heappush(self.heap, (-flux, i))
        return i

    def link(self, src, kind, key, pos, k, shape, J, opl, L, phase=0.0):
        s = self.nodes[src]
        M = J(self.probe_w) if callable(J) else J
        flux = s.flux * float((np.abs(M) ** 2).sum(axis=(-2, -1)).max())
        if flux < 0.1:  # less than one photon in ten seconds
            return
        i = self.node(kind, key, pos, k, shape, flux)
        if i is None:
            return
        if k is not None:
            L = L + float(k @ (self.nodes[i].pos - pos))  # carry the phase to the shared reference point
        self.edges.append(Edge(src, i, J, opl, L, phase))

    def trace(self):
        while self.heap:
            _, i = heapq.heappop(self.heap)
            (self._free if self.nodes[i].kind == "free" else self._fiber)(i)
        self._analyse()
        return self

    def _free(self, i):
        n = self.nodes[i]
        best = None
        for c in self.bench.comps:
            h = c.hit(n.pos, n.k)
            if h and (best is None or h[0] < best[0]):
                best = (h[0], c, h[1])
        n.end = best[0] if best else None
        if not best or best[2] is None:
            return
        L, c, s = best
        P = n.pos + L * n.k
        sh = n.shape.travel(L)
        gouy = float(np.angle(n.shape.q / sh.q))
        if c.type in O.DETECTORS:
            self.link(i, "sink", (c.id, s.name), P, n.k, sh, np.eye(2), 0.0, L, gouy)
        elif c.type == "collimator":
            if (c.id, 0) in self.bench.ports:
                B = basis(-c.x)
                mode = Shape.waist(self.lam, c.p["waist_mm"] * 1e-3)
                eta = O.overlap(mode, np.zeros(2), np.zeros(2), sh, B @ (P - s.c), TWOPI / self.lam * (B @ n.k))
                self.link(i, "fiber", self.bench.ports[c.id, 0], None, None, None,
                          eta * math.sqrt(c.p["T"]) * basis(c.x) @ n.E.T, 0.0, L, gouy)
        else:
            if c.type in ("spdc", "shg"):
                self.link(i, "probe", c.id, P, n.k, sh, np.eye(2), 0.0, L, gouy)
            for o in O.respond(c, s, P, n.k, sh):
                self.link(i, "free", (c.id, s.name, o.tag), o.pos, o.k, o.shape, o.J, o.opl, L, gouy)

    def _fiber(self, i):
        cable, end = self.nodes[i].key
        _, p, ends = self.bench.cables[cable]
        cid, port = ends[1 - end]
        c = self.bench.by_id[cid]
        J, opl = O.fiber_cable(p, end == 0)
        if c.type == "collimator":
            T = math.sqrt(c.p["T"])
            self.link(i, "free", (c.id, "face", ""), c.surfaces[0].c, c.x, Shape.waist(self.lam, c.p["waist_mm"] * 1e-3),
                      (lambda w: J(w) * T) if callable(J) else J * T, opl, 0.0)
        elif c.type in O.DETECTORS:
            self.link(i, "sink", (c.id, "port"), None, None, None, J, opl, 0.0)
        else:
            for out, M in O.fiber_ports(c, port):
                if (cid, out) in self.bench.ports:
                    both = (lambda w, M=M: (M(w) if callable(M) else M) @ (J(w) if callable(J) else J))
                    self.link(i, "fiber", self.bench.ports[cid, out], None, None, None,
                              both if callable(M) or callable(J) else M @ J, opl, 0.0)

    def _analyse(self):
        """Earliest and latest arrival time at every node, including the ring-down of loops."""
        n = len(self.nodes)
        d = [e.delay(self.w0) for e in self.edges]
        self.tmin, self.tmax = [math.inf] * n, [0.0] * n
        into = [[] for _ in range(n)]
        for e, t in zip(self.edges, d):
            into[e.dst].append((e, t))
        for comp in components(n, [(e.src, e.dst) for e in self.edges]):
            inside = set(comp)
            ring = [(e, t) for i in comp for e, t in into[i] if e.src in inside]
            extra = 0.0
            if ring:
                A = np.zeros((2 * len(comp),) * 2)
                at = {v: j for j, v in enumerate(comp)}
                for e, _ in ring:
                    a, b = 2 * at[e.dst], 2 * at[e.src]
                    A[a:a + 2, b:b + 2] += np.abs(e.matrix(np.array([self.w0]))[0])
                g = min(np.abs(np.linalg.eigvals(A)).max(), 0.9999) ** len(comp)
                extra = sum(t for _, t in ring) * min(4 / (1 - g), 1e4)
            for i in comp:
                outer = [(e, t) for e, t in into[i] if e.src not in inside]
                self.tmin[i] = min([self.tmin[e.src] + t for e, t in outer], default=0.0 if not into[i] or not outer and not ring else math.inf)
                self.tmax[i] = max([self.tmax[e.src] + t for e, t in outer], default=0.0)
            if ring:
                for _ in comp:
                    for e, t in ring:
                        self.tmin[e.dst] = min(self.tmin[e.dst], self.tmin[e.src] + t)
                if math.isinf(min(self.tmin[i] for i in comp)):
                    for i in comp:
                        self.tmin[i] = 0.0
                top = max(self.tmax[i] for i in comp) + extra
                for i in comp:
                    self.tmax[i] = top

    def sinks(self, comp_id):
        return [i for i, n in enumerate(self.nodes) if n.kind == "sink" and n.key[0] == comp_id]

    def probes(self, kind):
        return [(i, self.bench.by_id[n.key]) for i, n in enumerate(self.nodes) if n.kind == "probe" and self.bench.by_id[n.key].type == kind]


def components(n, arcs):
    """Strongly connected components, sources first (Tarjan, iterative)."""
    adj = [[] for _ in range(n)]
    for a, b in arcs:
        adj[a].append(b)
    index, low, on, stack, out, count = [-1] * n, [0] * n, [False] * n, [], [], 0
    for root in range(n):
        if index[root] >= 0:
            continue
        work = [(root, iter(adj[root]))]
        index[root] = low[root] = count
        count += 1
        stack.append(root)
        on[root] = True
        while work:
            v, it = work[-1]
            for u in it:
                if index[u] < 0:
                    index[u] = low[u] = count
                    count += 1
                    stack.append(u)
                    on[u] = True
                    work.append((u, iter(adj[u])))
                    break
                if on[u]:
                    low[v] = min(low[v], index[u])
            else:
                work.pop()
                if work:
                    low[work[-1][0]] = min(low[work[-1][0]], low[v])
                if low[v] == index[v]:
                    group = []
                    while True:
                        u = stack.pop()
                        on[u] = False
                        group.append(u)
                        if u == v:
                            break
                    out.append(group)
    return out[::-1]


def solve(n, blocks, seeds, nw, want=None, gain_check=None):
    """x = A x + b with 2-vector unknowns. blocks: [(dst, src, f)], f() -> (nw,2,2); seeds: {node: (nw,2,cols)}."""
    if want is not None:  # only what can reach the requested nodes
        need, todo, rev = set(want), list(want), {}
        for d, s, _ in blocks:
            rev.setdefault(d, []).append(s)
        while todo:
            for s in rev.get(todo.pop(), ()):
                if s not in need:
                    need.add(s)
                    todo.append(s)
        blocks = [b for b in blocks if b[0] in need]
    into = {}
    for d, s, f in blocks:
        into.setdefault(d, []).append((s, f))
    cols = next(iter(seeds.values())).shape[-1]
    x = {}
    for comp in components(n, [(s, d) for d, s, _ in blocks]):
        inside = {v: j for j, v in enumerate(comp)}
        loop, rhs = [], {}
        for d in comp:
            b = seeds.get(d)
            for s, f in into.get(d, ()):
                if s in inside:
                    loop.append((inside[d], inside[s], f))
                elif s in x:
                    y = f() @ x[s]
                    b = y if b is None else b + y
            if b is not None:
                rhs[inside[d]] = np.broadcast_to(b, (nw, 2, cols))
        if not rhs:
            continue
        if not loop:
            x[comp[0]] = rhs[0]
            continue
        m = 2 * len(comp)
        A, B = np.zeros((nw, m, m), complex), np.zeros((nw, m, cols), complex)
        for d, s, f in loop:
            A[:, 2 * d:2 * d + 2, 2 * s:2 * s + 2] += f()
        for d, b in rhs.items():
            B[:, 2 * d:2 * d + 2] = b
        if gain_check is not None:
            gain_check(np.abs(np.linalg.eigvals(A[:: max(1, nw // 32)])).max())
        X = np.linalg.solve(np.eye(m) - A, B)
        for v, j in inside.items():
            x[v] = X[:, 2 * j:2 * j + 2]
    return x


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
        n1, n2 = O.SPDC_KINDS[c.p["kind"]]
        L = c.p["length_mm"] * 1e-3
        k = lambda n, w: n(w) * w / C
        k0 = k(n1, self.ws) + k(n2, self.wi)
        f = lambda W: -(k(n1, self.ws + W) + k(n2, self.wi - W) - k0) * L / 2
        W = np.concatenate([[0], np.geomspace(1e-7, 0.3, 4000)]) * min(self.ws, self.wi)
        bad = (np.abs(f(W)) > 8 * math.pi) | (np.abs(f(-W)) > 8 * math.pi)
        half = W[np.argmax(bad)] if bad.any() else W[-1]
        g = np.linspace(-half, half, 8001)
        return f, half, float((np.sinc(f(g) / math.pi) ** 2).sum() * (g[1] - g[0]) / TWOPI)

    def _add_crystal(self, probe, c, n, mw):
        kind = c.p["kind"]
        n1, n2 = O.SPDC_KINDS[kind]
        _, _, S = self._match(c)
        u, v = O._transverse(c.y, n.k), O._transverse(c.z, n.k)
        q = Shape.waist(self.top.lam, c.p["waist_mm"] * 1e-3)
        flux = max(c.p["brightness"] * mw, 1.0)
        base = dict(probe=probe, c=c, L=c.p["length_mm"] * 1e-3, S=S, comp=c.p["compensated"] == "yes")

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
            a, phi = math.radians(c.p["half_angle_deg"]), math.radians(c.p["phase_deg"])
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
            dl = -(ks + ki - ks0 - ki0) * L / 2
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


# ------------------------------------------------------------------ detection
class Channel:
    """Everything one detector surface pair sees, projected on orthonormal detection modes."""

    def __init__(self, comp, name, places):
        self.comp, self.name, self.places = comp, name, places
        self.maps = {}   # graph id -> (sink nodes, B) with detected modes y = B x
        self.tmin = {}


def make_channel(comp, name, places, graphs):
    ch = Channel(comp, name, places)
    groups = []
    for g in graphs:
        for q in groups:
            if abs(g.lam / q[0].lam - 1) < 0.02:
                q.append(g)
                break
        else:
            groups.append([g])
    for q in groups:
        rows = [(g, i) for g in q for i, n in enumerate(g.nodes) if n.kind == "sink" and n.key in places]
        if not rows:
            continue
        G = gram(comp, rows)
        lam, V = np.linalg.eigh(G)
        keep = lam > 1e-9 * max(lam[-1], 1e-30)
        B = np.sqrt(lam[keep])[:, None] * V[:, keep].conj().T
        for g in q:
            at = [r for r, (h, _) in enumerate(rows) if h is g]
            if at:
                ch.maps[id(g)] = ([rows[r][1] for r in at], B[:, [2 * r + s for r in at for s in (0, 1)]])
                ch.tmin[id(g)] = min(g.tmin[rows[r][1]] for r in at)
    return ch


def _plane(comp, surf, g, n):
    r = n.pos - surf.c
    return np.array([r @ comp.y, r @ comp.z]), TWOPI / g.lam * np.array([n.k @ comp.y, n.k @ comp.z])


def gram(comp, rows):
    """Overlap matrix of the arriving beams on the detector, polarisation included."""
    surf = {s.name: s for s in comp.surfaces}
    info = []
    for g, i in rows:
        n = g.nodes[i]
        if n.k is None:
            info.append(None)
        else:
            s = surf[n.key[1]]
            r, k = _plane(comp, s, g, n)
            info.append((r, k, math.sqrt(O.through(n.shape, r, s.a)), n))
    G = np.zeros((2 * len(rows),) * 2, complex)
    for a in range(len(rows)):
        for b in range(a, len(rows)):
            A, B = info[a], info[b]
            if A is None or B is None:
                M = np.eye(2) if a == b else np.zeros((2, 2))
            elif a == b:
                M = np.eye(2) * A[2] ** 2
            elif A[3].key != B[3].key:
                continue
            else:
                M = O.overlap(A[3].shape, A[0], A[1], B[3].shape, B[0], B[1]) * (A[3].E @ B[3].E.T) * A[2] * B[2]
            G[2 * a:2 * a + 2, 2 * b:2 * b + 2] = M
            G[2 * b:2 * b + 2, 2 * a:2 * a + 2] = np.conj(M).T
    return G


def stacked(x, nodes, nw, cols, off=0):
    return np.concatenate([np.broadcast_to(x.get(off + i, np.zeros((1, 2, cols))), (nw, 2, cols)) for i in nodes], axis=1)


def partitions(s):
    if len(s) == 1:
        yield [s]
        return
    first, rest = s[0], s[1:]
    for p in partitions(rest):
        yield [(first,)] + p
        for i in range(len(p)):
            yield p[:i] + [(first,) + p[i]] + p[i + 1:]


class Measurement:
    def __init__(self, scene, settings):
        self.bench = b = Bench(scene)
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
        self.chans = {}
        for c in b.comps:
            if c.type == "bhd":
                for s in "AB":
                    self.chans[c.id, s] = make_channel(c, s, {(c.id, s)}, graphs)
            elif c.type in O.DETECTORS:
                self.chans[c.id] = make_channel(c, "", {(c.id, "face"), (c.id, "port")}, graphs)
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

    def homodyne(self, c):
        chans = [self.chans[c.id, s] for s in "AB"]
        eta = c.p["eff"]
        best = max(self.lines, key=lambda q: sum(float((np.abs(q[2][ch.comp.id, ch.name]) ** 2).sum()) for ch in chans if (ch.comp.id, ch.name) in q[2]), default=None)
        out = dict(photon_flux=[self.flux[c.id, s] for s in "AB"], power_w=[self.watts[c.id, s] for s in "AB"], noise_db=None)
        if best is None:
            return out
        l, h, mid = best
        mu = {s: mid.get((c.id, s)) for s in "AB"}
        I = sum(float((np.abs(m) ** 2).sum()) for m in mu.values() if m is not None)
        if I <= 0:
            return out
        fr = np.concatenate([[c.p["freq_mhz"]], [] if self.fast else np.geomspace(0.1, 300, 60)]) * 1e6
        W = TWOPI * np.concatenate([fr, -fr])
        noise = np.ones(len(fr))
        wl = l.graphs[h].w0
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
            if np.ndim(t) == 0:
                continue
            q = lambda u, v: np.einsum("wp,wpq,wq->w", u, D, np.conj(v)).real
            if locked:
                noise += eta / I * q(t + b, t + b)[: len(fr)]
            else:  # no phase reference: only the added photons show up
                nn = q(t, t)
                noise += eta / I * (nn[: len(fr)] + nn[len(fr):])
        db = 10 * np.log10(np.maximum(noise, 1e-12))
        out.update(noise_db=float(db[0]), lo_nm=l.graphs[h].lam * 1e9)
        if not self.fast:
            out["spectrum"] = dict(mhz=(fr[1:] / 1e6).tolist(), db=db[1:].tolist())
        return out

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


def simulate(scene, settings=None):
    with np.errstate(all="ignore"):
        m = Measurement(scene, settings or {})
        out = dict(detectors=m.detectors(), coincidences=m.coincidences(), warnings=m.bench.warnings)
        if not m.fast:
            out["beams"], out["fibers"] = m.beams()
            out["histogram"] = m.histogram()
    return out


def shift(v, s):
    """Delay a (time, modes) array by s samples, filling with zeros."""
    out = np.zeros_like(v)
    if s >= 0:
        out[s:] = v[: len(v) - s]
    else:
        out[:s] = v[-s:]
    return out
