"""The bench as a network: trace beams in 3D, then solve x = A x + sources at each frequency."""
import heapq
import math

import numpy as np

import backends
import optics as O
from optics import C, HBAR, N_AIR, Shape, basis

from .util import MAX_NODES, TWOPI

# ------------------------------------------------------------------ bench
class Bench:
    def __init__(self, scene, mode="real"):
        if scene.get("version", 1) not in (1, 2):
            raise ValueError("This setup was saved by a newer version of QuantumLab")
        self.comps = [O.Component(i, mode) for i in scene.get("components", [])]
        self.by_id = {c.id: c for c in self.comps}
        if len(self.by_id) != len(self.comps):
            raise ValueError("Two components share the same id")
        self.cables, self.ports, self.warnings = [], {}, []
        self.hazards = []  # what would go wrong in a real lab, apart from the limits of the computation
        for f in scene.get("fibers", []):
            ends = [(str(f[e][0]), int(f[e][1])) for e in ("a", "b")]
            for cid, port in ends:
                n = len(O.CATALOG[self.by_id[cid].type].get("ports", [])) if cid in self.by_id else 0
                if not 0 <= port < n:
                    raise ValueError("A fibre is connected to a port that does not exist")
                if (cid, port) in self.ports:
                    raise ValueError("Two fibres are connected to the same port")
                self.ports[cid, port] = (len(self.cables), ends.index((cid, port)))
            self.cables.append((str(f["id"]), O.params_of(O.FIBER, f.get("params", {}), O.is_ideal(f, mode)), ends))

    def warn(self, text):
        if text not in self.warnings:
            self.warnings.append(text)

    def hazard(self, text):
        if text not in self.hazards:
            self.hazards.append(text)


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
        """Find or create. Beams leaving the same surface along the same line are one mode.
        At an ideal part, beams within 1 mm and 1 mrad count as perfectly overlapped."""
        close, parallel = 2e-5, 1e-5
        if kind in ("free", "sink") and k is not None and self.bench.by_id[key[0]].ideal:
            close, parallel = 1e-3, 1e-3
        for i in self.groups.setdefault((kind, key), []):
            n = self.nodes[i]
            if k is None or (np.abs(n.pos - pos).max() < close and np.abs(n.k - k).max() < parallel and n.shape.slit is shape.slit):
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

    def _watch(self, n, c, s, P, sh):
        """Real-lab hazards where a beam meets a part."""
        label, watts = O.CATALOG[c.type]["label"], n.flux * HBAR * TWOPI * C / self.lam
        if watts < 1e-9:
            return
        if c.type not in ("iris", "slit", "collimator", "laser"):
            kept = O.through(sh, basis(n.k) @ (P - s.c), s.a)
            if kept < 0.98:
                self.bench.hazard(f"{label}: {100 * (1 - kept):.0f} % of a beam misses its opening.")
        if 2 * watts / (math.pi * sh.w**2) > 1e7:  # the trace's power is an upper bound
            self.bench.hazard(f"{label}: it may get more than 1 kW/cm², above what typical coatings stand.")

    def _returned(self, n, c):
        watts = n.flux * HBAR * TWOPI * C / self.lam
        if c.type == "laser" and not c.ideal and n.k @ c.x < -0.99 and watts > 1e-6:
            off = (c.pos - n.pos) - ((c.pos - n.pos) @ n.k) * n.k
            if math.sqrt(off @ off) < 3e-3:
                # no figure: the trace does not know how much interference leaves of it
                self.bench.hazard("Light comes back into a laser. Real lasers turn unstable without an isolator.")

    def _free(self, i):
        n = self.nodes[i]
        best = None
        for c in self.bench.comps:
            h = c.hit(n.pos, n.k)
            if h and (best is None or h[0] < best[0]):
                best = (h[0], c, h[1])
        n.end = best[0] if best else None
        if not best or best[2] is None:
            if best:
                self._returned(n, best[1])
            return
        L, c, s = best
        P = n.pos + L * n.k
        sh = n.shape.travel(L)
        gouy = float(np.angle(n.shape.q / sh.q))
        if not c.ideal:
            self._watch(n, c, s, P, sh)
        if c.type in O.DETECTORS:
            self.link(i, "sink", (c.id, s.name), P, n.k, sh, np.eye(2), 0.0, L, gouy)
        elif c.type == "collimator":
            if (c.id, 0) in self.bench.ports:
                B = basis(-c.x)
                mode = Shape.waist(self.lam, c.p["waist_mm"] * 1e-3)
                eta = O.overlap(mode, np.zeros(2), np.zeros(2), sh, B @ (P - s.c), TWOPI / self.lam * (B @ n.k))
                if c.ideal and np.abs(B @ (P - s.c)).max() < 1e-3 and np.abs(B @ n.k).max() < 1e-3 and eta:
                    eta /= abs(eta)  # perfectly coupled, keeping only the phase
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
        J, opl = O.fiber_cable(p, end == 0, self.w0)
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
        X = backends.solve(np.eye(m) - A, B)
        for v, j in inside.items():
            x[v] = X[:, 2 * j:2 * j + 2]
    return x
