"""Higher transverse modes: every beam carries Hermite-Gauss coefficients, every part acts on them as a matrix.

Used only when a bench needs it (a mode part, a laser in a higher mode or a multimode fibre).
The beam paths are those of the ordinary trace; each of its segments becomes a (2 x modes) block.
Coherent light and single photons only: the powers are then exactly the detection probabilities.
The treatment is paraxial, and light in modes above the chosen order is lost and reported.
"""
import math
import zlib

import numpy as np
from numpy.polynomial.hermite import hermval
from scipy.sparse import identity, lil_matrix
from scipy.sparse.linalg import splu

import optics as O
from optics import C, HBAR, Shape, basis

from .bench import Bench, Graph, components
from .readout import Readout
from .util import FREE_END, TWOPI

MODE_PARTS = ("spiral", "slm", "qplate", "cylens", "modeconv", "modefilter")
MASK_PARTS = MODE_PARTS + ("iris",)


def needed(scene, settings=()):
    return (bool(dict(settings).get("beam_modes")) or any(c.get("type") in MODE_PARTS or (c.get("type") == "laser" and c.get("params", {}).get("tem", "TEM00") != "TEM00")
                for c in scene.get("components", []))
            or any(f.get("params", {}).get("kind") == "Multimode" for f in scene.get("fibers", [])))


class Modes:
    """HG_nm with n + m <= order, lowest order first."""

    def __init__(self, order):
        self.order = order
        self.index = [(n, s - n) for s in range(order + 1) for n in range(s, -1, -1)]
        self.at = {nm: i for i, nm in enumerate(self.index)}
        self.size = len(self.index)
        self.n = np.array([n for n, _ in self.index])
        self.m = np.array([m for _, m in self.index])
        L = np.zeros((self.size, self.size), complex)  # orbital angular momentum, i(a_x a_y+ - a_x+ a_y)
        for i, (n, m) in enumerate(self.index):
            if n:
                L[self.at[n - 1, m + 1], i] += 1j * math.sqrt(n * (m + 1))
            if m:
                L[self.at[n + 1, m - 1], i] -= 1j * math.sqrt(m * (n + 1))
        # the Laguerre-Gauss modes: angular momentum keeps the order, so diagonalise order by order
        self.charge, self.lg, self.lg_order = np.zeros(self.size, int), np.zeros((self.size,) * 2, complex), self.n + self.m
        for s in range(order + 1):
            ix = np.flatnonzero(self.n + self.m == s)
            value, vector = np.linalg.eigh(L[np.ix_(ix, ix)])
            self.charge[ix], self.lg[np.ix_(ix, ix)] = np.rint(value), vector

    def axis(self, x, shape):
        """h_n(x) for n = 0..order with the beam's q, as rows."""
        a, w = shape.alpha, shape.w
        base = (2 * a.real / math.pi) ** 0.25 * np.exp(-a * x**2)
        out, norm = [], 1.0
        for n in range(self.order + 1):
            if n:
                norm *= 2 * n
            c = np.zeros(n + 1)
            c[n] = 1
            out.append(base * hermval(math.sqrt(2) * x / w, c) / math.sqrt(norm))
        return np.array(out)

    def at_points(self, x, y, shape):
        hx, hy = self.axis(x, shape), self.axis(y, shape)
        return hx[self.n] * hy[self.m]

    def grid(self, shape, points=192):
        half = shape.w * (math.sqrt(self.order + 1) + 2.5)
        x = (np.arange(points) + 0.5) / points * 2 * half - half
        return x, x[1] - x[0]

    def mask(self, shape, t):
        """<a| t(x, y) |b> for a mask t evaluated on the beam's grid."""
        x, dx = self.grid(shape)
        H = self.axis(x, shape)
        T = t(x[:, None], x[None, :]) * np.ones((len(x), len(x)))
        A = np.einsum("nx,kx,xy->nky", H.conj(), H, T, optimize=True)
        K = np.einsum("nky,my,ly->nmkl", A, H.conj(), H, optimize=True) * dx * dx
        return K[self.n[:, None], self.m[:, None], self.n[None, :], self.m[None, :]]

    def turn(self, R, shape):
        """Coefficients after the transverse coordinates are rotated or mirrored by the 2x2 matrix R."""
        if np.abs(R - np.diag(np.diag(R))).max() < 1e-9:
            sx, sy = np.sign(np.diag(R))
            return np.diag((sx**self.n * sy**self.m).astype(complex))
        plain = Shape.waist(shape.lam, shape.w)  # a rotation does not depend on the wavefront's curvature
        x, dx = self.grid(plain, 96)
        X, Y = np.meshgrid(x, x, indexing="ij")
        U = self.at_points(X.ravel(), Y.ravel(), plain)
        back = R.T @ np.stack([X.ravel(), Y.ravel()])
        return U.conj() @ self.at_points(back[0], back[1], plain).T * dx * dx


def _step(bench, src, dst):
    """(distance, focal length or None) of the free flight from one node to the next, ending on a part."""
    L = float((dst.pos - src.pos) @ src.k)
    f = None
    comp = bench.by_id.get(dst.key[0]) if dst.kind == "free" else None
    if comp is not None:
        if comp.p.get("roc_mm") and np.abs(dst.k - src.k).max() > 1e-3:
            f = comp.p["roc_mm"] * 1e-3 / 2 * (1 if src.k @ comp.surfaces[0].n < 0 else -1)
        elif comp.type == "lens":
            f = comp.p["f_mm"] * 1e-3
    return L, f


def _arrive(shape, L, f):
    s = shape.travel(L)
    return s.lens(f) if f else s


def cavities(bench, g):
    """Every simple closed light path with a mode of its own: [(node indices in order, q at each, description)]."""
    edges = [e for e in g.edges if g.nodes[e.src].kind == "free" and g.nodes[e.dst].kind == "free"]
    found = []
    for ring in components(len(g.nodes), [(e.src, e.dst) for e in edges]):
        inside = set(ring)
        nexts = {i: [e.dst for e in edges if e.src == i and e.dst in inside] for i in ring}
        if len(ring) < 2 or any(len(n) != 1 for n in nexts.values()):
            continue
        order = [ring[0]]
        while nexts[order[-1]][0] != order[0]:
            order.append(nexts[order[-1]][0])
        steps = [_step(bench, g.nodes[a], g.nodes[b]) for a, b in zip(order, order[1:] + order[:1])]
        M = np.eye(2)
        for L, f in steps:
            M = np.array([[1, 0], [-1 / f if f else 0, 1.0]]) @ np.array([[1, L], [0, 1.0]]) @ M
        (A, B), (C_, D) = M
        under = (A - D) ** 2 + 4 * B * C_
        if abs(C_) < 1e-9 or under >= 0:  # flat or unstable: no mode of its own
            continue
        q = [complex((A - D) / (2 * C_), -math.sqrt(-under) / (2 * abs(C_)))]
        lam, gouy = g.lam, 0.0
        waists = []
        for L, f in steps:
            shape = Shape(lam, q[-1])
            gouy += float(np.angle(q[-1] / (q[-1] + L)))
            waists.append(math.sqrt(lam * -q[-1].imag / math.pi))
            q.append(_arrive(shape, L, f).q)
        first = g.nodes[order[0]].shape
        a1, a2 = first.alpha.conjugate(), Shape(lam, q[0]).alpha
        match = abs(2 / (first.w * Shape(lam, q[0]).w) / (a1 + a2)) ** 2
        length = sum(L for L, _ in steps)
        found.append((order, q[:-1], dict(waist_mm=waists[0] * 1e3, gouy_deg=-math.degrees(gouy) % 360,
                                          length_m=length, fsr_mhz=C / length / 1e6, input_overlap=float(match))))
    return found


def _source_coefficients(modes, tem):
    c = np.zeros(modes.size, complex)
    if tem.startswith("HG"):
        c[modes.at[int(tem[2]), int(tem[3])]] = 1
    elif tem.startswith("LG"):
        l = int(tem[2:])
        v = modes.lg[:, np.flatnonzero((modes.charge == l) & (modes.lg_order == abs(l)))[0]]
        lead = v[np.argmax(np.abs(v))]
        c = v * abs(lead) / lead
    else:
        c[0] = 1
    return c


class _Source:
    def __init__(self, c, graph, seed, flux, jones, coeff):
        self.c, self.seed, self.flux, self.jones, self.coeff = c, seed, flux, jones, coeff
        self.graphs = {1: graph}


class ModeMeasurement(Readout):
    def __init__(self, scene, settings):
        self.scene, self.settings = scene, settings
        self.bench = b = Bench(scene, settings.get("mode") or scene.get("mode") or "real")
        self.fast = bool(settings.get("fast"))
        order = int(settings.get("mode_order", 8))
        if not 1 <= order <= 14:
            raise ValueError("The mode order must be between 1 and 14")
        self.modes = Modes(order)
        self.gauss, self.emitters, self.lasers = [], [], []
        for c in b.comps:
            if c.type == "laser" and c.p["power_mw"] > 0:
                flux = c.p["power_mw"] * 1e-3 / (HBAR * TWOPI * C / (c.p["wavelength_nm"] * 1e-9))
                self._add(c, flux, c.p["tem"])
            elif c.type == "emitter" and c.p["brightness"] > 0:
                self._add(c, c.p["brightness"] * c.p["rep_mhz"] * 1e6, "TEM00")
            elif c.type == "fock" and c.p["brightness"] > 0:
                self._add(c, c.p["brightness"] * c.p["photons"] * c.p["rep_mhz"] * 1e6, "TEM00")
            elif c.type == "spdc":
                b.warn("On beam-mode benches a pair crystal reports the angular momentum its pairs are born with; "
                       "the pairs are not carried through the bench.")
            elif c.type in ("entangled", "sld", "shg"):
                b.warn("Beam-mode benches compute lasers and single-photon sources only. Other sources are left out.")
        if not self.lasers:
            raise ValueError("A beam-mode bench needs a laser or a single-photon source")
        self.lost = 0.0
        self.cavities = []
        for l in self.lasers:
            self._reshape(l.graphs[1])
        self._solve()
        self.flux = {}
        self.watts = {}
        self._detect()
        if settings.get("coincidences"):
            b.warn("Coincidences are not computed on beam-mode benches.")

    def _add(self, c, flux, tem):
        lam = c.p["wavelength_nm"] * 1e-9
        g = Graph(self.bench, lam)
        seed = g.node("free", (c.id, "out", "1"), c.pos, c.x, Shape.waist(lam, c.p["waist_mm"] * 1e-3), flux)
        g.trace()
        a = math.radians(c.p["pol_deg"])
        coeff = _source_coefficients(self.modes, tem)
        self.lasers.append(_Source(c, g, seed, flux, np.array([math.cos(a), math.sin(a)], complex), coeff))

    def _reshape(self, g):
        """Give closed paths their own mode, carry that shape downstream and redo the Gouy phases."""
        changed = set()
        for order, qs, info in cavities(self.bench, g):
            for i, q in zip(order, qs):
                g.nodes[i].shape = Shape(g.lam, q)
                changed.add(i)
            self.cavities.append(info)
        fixed = set(changed)
        free = [e for e in g.edges if g.nodes[e.src].kind == "free" and g.nodes[e.dst].kind in ("free", "sink")]
        for group in components(len(g.nodes), [(e.src, e.dst) for e in g.edges]):
            for e in free:
                if e.dst in group and e.src in changed and e.dst not in fixed and e.dst not in changed:
                    g.nodes[e.dst].shape = _arrive(g.nodes[e.src].shape, *_step(self.bench, g.nodes[e.src], g.nodes[e.dst]))
                    changed.add(e.dst)
        for e in g.edges:
            if e.src in changed and g.nodes[e.src].kind == "free":
                q = g.nodes[e.src].shape.q
                e.phase = float(np.angle(q / (q + _step(self.bench, g.nodes[e.src], g.nodes[e.dst])[0]))) if g.nodes[e.dst].kind != "fiber" else e.phase

    def _rematch(self, g, src, dst):
        """Re-expands light of one beam shape in the modes of another, or None when they already agree."""
        arriving = _arrive(src.shape, *_step(self.bench, src, dst))
        if arriving.slit is not None or dst.shape.slit is not None or abs(arriving.q - dst.shape.q) <= 1e-6 * abs(dst.shape.q):
            return None
        modes = self.modes
        half = max(arriving.w, dst.shape.w) * (math.sqrt(modes.order + 1) + 2.5)
        x = (np.arange(600) + 0.5) / 600 * 2 * half - half
        O1 = modes.axis(x, dst.shape).conj() @ modes.axis(x, arriving).T * (x[1] - x[0])
        return O1[modes.n[:, None], modes.n[None, :]] * O1[modes.m[:, None], modes.m[None, :]]

    # ---- one traced segment as a (2 modes x 2 modes) block
    def _block(self, g, e):
        """(matrix, mask part or None, matrix up to the part) for one segment of the beam network."""
        modes, src, dst = self.modes, g.nodes[e.src], g.nodes[e.dst]
        w = np.array([g.w0])
        phase = np.exp(1j * e.path(w))[0]
        J = np.asarray(e.J(w) if callable(e.J) else e.J, complex).reshape(-1, 2, 2)[0]
        K = np.eye(modes.size, dtype=complex)
        if src.kind == "free":
            K = np.diag(np.exp(1j * (modes.n + modes.m) * e.phase))  # higher modes turn faster along the path
        if dst.kind == "fiber" and src.kind == "free":
            return self._couple(g, e, src, dst, K, phase), None, None
        if dst.kind == "fiber" or src.kind == "fiber":
            if src.kind == "fiber" and self._multimode(src.key[0]):
                K = self._scramble(src.key[0]) @ K
            return phase * np.kron(K, J), None, None
        if src.kind == "free" and dst.kind in ("free", "sink"):
            again = self._rematch(g, src, dst)
            if again is not None:
                K = again @ K
        comp = self.bench.by_id.get(dst.key if dst.kind == "probe" else dst.key[0])
        if src.k is not None and dst.k is not None:
            normal = dst.k - src.k
            size = math.sqrt(normal @ normal)
            mirror = np.eye(3) - 2 * np.outer(normal, normal) / size**2 if size > 1e-6 else np.eye(3)
            K = modes.turn(basis(dst.k) @ mirror @ basis(src.k).T, dst.shape) @ K
        if comp is None or comp.type not in MASK_PARTS or dst.kind != "free":
            return phase * np.kron(K, J), None, None
        s = comp.surfaces[0]
        r = basis(src.k) @ (dst.pos - s.c)  # where the beam's axis meets the part
        matrix = sum(np.kron(M @ K, P) for M, P in self._mask(comp, dst.shape, r))
        return phase * matrix, comp, phase * np.kron(K, np.eye(2))  # the mask replaces the trace's own clipping

    def _mask(self, comp, shape, r):
        """[(mode matrix, polarisation matrix)] whose sum is the part's action."""
        modes, p, I2 = self.modes, comp.p, np.eye(2)
        angle = lambda x, y: np.arctan2(y + r[1], x + r[0])
        k = TWOPI / shape.lam
        t = comp.type
        if t == "spiral":
            return [(modes.mask(shape, lambda x, y: np.exp(1j * p["charge"] * angle(x, y))), I2)]
        if t == "slm":
            kind = p["pattern"]
            if kind == "vortex":
                f = lambda x, y: np.exp(1j * p["charge"] * angle(x, y))
            elif kind == "grating":
                f = lambda x, y: np.exp(1j * TWOPI * (x + r[0]) / (p["period_um"] * 1e-6))
            elif kind == "lens":
                f = lambda x, y: np.exp(-1j * k * ((x + r[0]) ** 2 + (y + r[1]) ** 2) / (2 * p["focal_mm"] * 1e-3))
            else:
                return [(np.eye(modes.size), I2)]
            return [(modes.mask(shape, f), I2)]
        if t == "cylens":
            a = math.radians(p["axis_deg"])
            across = lambda x, y: (x + r[0]) * math.cos(a) + (y + r[1]) * math.sin(a)
            return [(modes.mask(shape, lambda x, y: np.exp(-1j * k * across(x, y) ** 2 / (2 * p["focal_mm"] * 1e-3))), I2)]
        if t == "modeconv":  # an ideal astigmatic pair: i^m for the mode index across its axis
            a = math.radians(p["angle_deg"])
            R = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
            turn = modes.turn(R, shape)
            return [(turn.conj().T @ np.diag(1j ** modes.m) @ turn, I2)]
        if t == "modefilter":
            keep = modes.lg[:, modes.charge == int(p["charge"])]
            return [(keep @ keep.conj().T, I2)]
        if t == "qplate":
            d, q = math.radians(p["retardance_deg"]) / 2, p["q"]
            cos = modes.mask(shape, lambda x, y: np.cos(2 * q * angle(x, y)))
            sin = modes.mask(shape, lambda x, y: np.sin(2 * q * angle(x, y)))
            return [(math.cos(d) * np.eye(modes.size), I2), (-1j * math.sin(d) * cos, np.diag([1.0, -1.0])),
                    (-1j * math.sin(d) * sin, np.array([[0, 1.0], [1.0, 0]]))]
        a = p["diameter_mm"] / 2e3  # iris

        def disc(x, y):  # fraction of each pixel inside the opening, so a hard edge is not stair-stepped
            off = ((np.arange(8) + 0.5) / 8 - 0.5) * (x[1, 0] - x[0, 0])
            return sum((x + r[0] + i) ** 2 + (y + r[1] + j) ** 2 <= a * a for i in off for j in off) / 64
        return [(modes.mask(shape, disc), I2)]

    def _multimode(self, cable):
        return self.bench.cables[cable][1]["kind"] == "Multimode"

    def _scramble(self, cable):
        """A fibre's fixed, random mixing of its modes: the same every time for the same cable."""
        # shortcut: a multimode fibre guides exactly the modes of the chosen order, with random mixing;
        # solve the fibre's own modes (pyMMF) if its core and index profile matter
        rng = np.random.default_rng(zlib.crc32(str(cable).encode()))
        A = rng.normal(size=(self.modes.size,) * 2) + 1j * rng.normal(size=(self.modes.size,) * 2)
        Q, R = np.linalg.qr(A)
        return Q * (np.diag(R) / np.abs(np.diag(R)))

    def _couple(self, g, e, src, dst, K, phase):
        """Free space into a fibre: overlaps with the collimator's own modes (only the lowest for single-mode fibre)."""
        cable = dst.key[0]
        _, _, ends = self.bench.cables[cable]
        comp = None
        for cid, port in ends:
            c = self.bench.by_id[cid]
            if c.type == "collimator" and (self.bench.ports[cid, port] == dst.key):
                comp = c
        if comp is None:
            return phase * np.kron(K, np.asarray(e.J, complex))
        modes = self.modes
        L, surface = comp.hit(src.pos, src.k)
        P = src.pos + L * src.k
        shape = src.shape.travel(L)
        B = basis(-comp.x)
        r, kt = B @ (P - surface.c), TWOPI / g.lam * (B @ src.k)
        mine = Shape.waist(g.lam, comp.p["waist_mm"] * 1e-3)
        if comp.ideal and np.abs(r).max() < 1e-3 and np.abs(B @ src.k).max() < 1e-3:
            r, kt, mine = r * 0, kt * 0, shape  # ideal: centred, and the fibre's modes matched to the beam
        x, dx = modes.grid(mine, 160)
        X, Y = np.meshgrid(x, x, indexing="ij")
        theirs = modes.at_points(X.ravel() - r[0], Y.ravel() - r[1], shape) * np.exp(1j * (kt[0] * (X.ravel() - r[0]) + kt[1] * (Y.ravel() - r[1])))
        overlap = modes.at_points(X.ravel(), Y.ravel(), mine).conj() @ theirs.T * dx * dx
        if not self._multimode(cable):
            overlap[1:] = 0
        flip = basis(src.k) @ basis(-comp.x).T  # the collimator's frame faces the light
        overlap = overlap @ modes.turn(flip, shape)
        pol = basis(comp.x) @ basis(src.k).T * math.sqrt(comp.p["T"])
        return phase * np.kron(overlap @ K, pol)

    def _solve(self):
        size = 2 * self.modes.size
        for l in self.lasers:
            g = l.graphs[1]
            n = len(g.nodes)
            A = lil_matrix((n * size, n * size), dtype=complex)
            blocks = []
            for e in g.edges:
                M, part, arriving = self._block(g, e)
                M = np.where(np.abs(M) > 1e-12, M, 0)
                A[e.dst * size:(e.dst + 1) * size, e.src * size:(e.src + 1) * size] += M
                blocks.append((e, M, part, arriving))
            rhs = np.zeros(n * size, complex)
            rhs[l.seed * size:(l.seed + 1) * size] = math.sqrt(l.flux) * np.kron(l.coeff, l.jones)
            x = splu((identity(n * size, format="csc") - A.tocsc()).tocsc()).solve(rhs).reshape(n, size)
            l.x = x
            for i, node in enumerate(g.nodes):
                node.flux = float((np.abs(x[i]) ** 2).sum())
            for e, M, part, arriving in blocks:
                if part is not None and part.type != "modefilter":
                    out = M @ x[e.src]
                    # a phase mask removes nothing; an aperture's true transmission is <t>, since t = |t|^2
                    true = float(np.vdot(arriving @ x[e.src], out).real if part.type == "iris" else (np.abs(x[e.src]) ** 2).sum())
                    if true > 0:  # what is missing went to modes above the chosen order
                        self.lost = max(self.lost, 1 - float((np.abs(out) ** 2).sum()) / true)
        if self.lost > 0.01:
            self.bench.warn(f"Up to {100 * self.lost:.0f} % of the light leaving a part is in modes above order {self.modes.order} and is left out. "
                            "A higher mode order keeps more of it.")

    # ---- what the detectors see
    def _sinks(self, comp_id, names):
        for l in self.lasers:
            g = l.graphs[1]
            found = [(n, l.x[i].reshape(self.modes.size, 2)) for i, n in enumerate(g.nodes)
                     if n.kind == "sink" and n.key[0] == comp_id and n.key[1] in names]
            if found:
                yield l, g, found

    def _field(self, c, g, found, X, Y):
        """(points, 2) field on the detector's face from all beams of one source."""
        s = c.surfaces[0]
        total = 0
        for node, coeff in found:
            r3 = node.pos - s.c
            r = np.array([r3 @ c.y, r3 @ c.z])
            E = basis(node.k)
            back = np.array([[E[0] @ c.y, E[0] @ c.z], [E[1] @ c.y, E[1] @ c.z]])  # detector plane to beam axes
            pts = back @ np.stack([X - r[0], Y - r[1]])
            kt = TWOPI / g.lam * np.array([node.k @ c.y, node.k @ c.z])
            tilt = np.exp(1j * (kt[0] * (X - r[0]) + kt[1] * (Y - r[1])))
            u = self.modes.at_points(pts[0], pts[1], node.shape)
            total = total + (u.T @ coeff) * tilt[:, None]
        return total

    def _face(self, c, found, points):
        s = c.surfaces[0]
        reach = max(math.hypot(*[(n.pos - s.c) @ c.y, (n.pos - s.c) @ c.z]) + n.shape.w * (math.sqrt(self.modes.order + 1) + 2) for n, _ in found)
        half = min(s.a, reach)
        x = (np.arange(points) + 0.5) / points * 2 * half - half
        X, Y = np.meshgrid(x, x, indexing="ij")
        return X.ravel(), Y.ravel(), (x[1] - x[0]) ** 2, s.a

    def _detect(self):
        self.content = {}
        self.stokes = {}
        for c in self.bench.comps:
            if c.type not in O.DETECTORS or c.type == "bhd":
                continue
            flux, watts, J, coeffs = 0.0, 0.0, np.zeros((2, 2), complex), []
            for l, g, found in self._sinks(c.id, ("face",)):
                X, Y, area, a = self._face(c, found, 200)
                E = self._field(c, g, found, X, Y) * (X**2 + Y**2 <= a * a)[:, None]
                got = E.T @ E.conj() * area
                J += got
                flux += float(np.trace(got).real)
                watts += float(np.trace(got).real) * HBAR * g.w0
                coeffs += [v for _, v in found]
            for l, g, found in self._sinks(c.id, ("port",)):
                for _, v in found:
                    J += v.T @ v.conj()
                    f = float((np.abs(v) ** 2).sum())
                    flux += f
                    watts += f * HBAR * g.w0
                    coeffs.append(v)
            self.flux[c.id], self.watts[c.id], self.stokes[c.id], self.content[c.id] = flux, watts, J, coeffs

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
                r = d["photon_flux"] * c.p["eff"] + c.p["dark"]
                load = r * c.p["dead_ns"] * 1e-9
                d.update(rate=r / (1 + load), saturated=load > 0.3)
            elif c.type == "polarimeter":
                J = self.stokes[c.id]
                S = np.array([J[0, 0] + J[1, 1], J[0, 0] - J[1, 1], 2 * J[0, 1].real, -2 * J[0, 1].imag]).real
                d.update(dict(stokes=(S / S[0]).tolist(), dop=float(np.linalg.norm(S[1:]) / S[0])) if S[0] > 0 else dict(stokes=None))
            elif c.type == "camera" and not self.fast:
                d["camera"] = self.camera(c)
            elif c.type == "spectrometer" and not self.fast:
                d["spectrum"] = [dict(kind="line", nm=l.c.p["wavelength_nm"], flux=self.flux[c.id]) for l in self.lasers[:1] if self.flux[c.id] > 0]
        return out

    def camera(self, c, px=120):
        s = c.surfaces[0]
        a = np.linspace(-s.a, s.a, px)
        X, Y = np.meshgrid(a, a, indexing="xy")  # rows are heights
        img = np.zeros(px * px)
        for l, g, found in self._sinks(c.id, ("face",)):
            img += (np.abs(self._field(c, g, found, X.ravel(), Y.ravel())) ** 2).sum(axis=1)
        area = (2 * s.a / px) ** 2
        return dict(size=px, width_mm=2e3 * s.a, rate=float(img.sum() * area), image=(img / max(img.max(), 1e-300)).round(4).tolist())

    def summary(self):
        """Mode content at each detector, by Hermite-Gauss index and by orbital angular momentum."""
        out = {}
        for k, coeffs in self.content.items():
            if not coeffs:
                continue
            power = sum((np.abs(v) ** 2).sum(axis=1) for v in coeffs)
            oam = sum((np.abs(self.modes.lg.conj().T @ v) ** 2).sum(axis=1) for v in coeffs)
            total = float(power.sum())
            if total <= 0:
                continue
            hg = {f"HG{n}{m}": float(power[i] / total) for i, (n, m) in enumerate(self.modes.index) if power[i] / total > 1e-4}
            charges = {}
            for q, v in zip(self.modes.charge, oam / total):
                charges[int(q)] = charges.get(int(q), 0) + float(v)
            out[k] = dict(hg=hg, oam={str(q): v for q, v in sorted(charges.items()) if v > 1e-4})
        return dict(order=self.modes.order, detectors=out, truncated=self.lost, cavities=self.cavities, pairs=self.pairs())

    def pairs(self):
        """Joint angular momentum of photon pairs born in each pumped crystal (thin crystal, collinear)."""
        modes, out = self.modes, []
        for l in self.lasers:
            g = l.graphs[1]
            for i, node in enumerate(g.nodes):
                if node.kind != "probe" or self.bench.by_id[node.key].type != "spdc":
                    continue
                pump = l.x[i].reshape(modes.size, 2) @ l.jones.conj()
                waist = node.shape.w
                pump_shape = Shape.waist(g.lam, waist)  # shortcut: wavefront curvature at the crystal is ignored
                down = Shape.waist(2 * g.lam, math.sqrt(2) * waist)  # degenerate pairs, collected at their natural size
                x, dx = modes.grid(down, 240)
                X, Y = np.meshgrid(x, x, indexing="ij")
                field = modes.at_points(X.ravel(), Y.ravel(), pump_shape).T @ pump
                h = modes.at_points(X.ravel(), Y.ravel(), down)
                T = (h.conj() * field) @ h.conj().T * dx * dx
                P = np.abs(modes.lg.conj().T @ T @ modes.lg.conj()) ** 2
                if P.sum() <= 0:
                    continue
                table = {}
                for a in range(modes.size):
                    for b in range(modes.size):
                        key = (int(modes.charge[a]), int(modes.charge[b]))
                        table[key] = table.get(key, 0.0) + float(P[a, b] / P.sum())
                out.append(dict(id=node.key, table=[dict(signal=s, idler=t, p=p) for (s, t), p in sorted(table.items()) if p > 1e-4]))
        return out

    def coincidences(self):
        return []

    def histogram(self):
        return None

    def beams(self):
        out, fib = [], {}
        for l in self.lasers:
            g = l.graphs[1]
            for node in g.nodes:
                if node.flux < 0.1:
                    continue
                if node.kind == "free":
                    L = FREE_END if node.end is None else node.end
                    e = node.pos + L * node.k
                    out.append(dict(kind="laser", nm=g.lam * 1e9, flux=node.flux, a=(node.pos * 1e3).tolist(), b=(e * 1e3).tolist(),
                                    w=[node.shape.w * 1e3, node.shape.travel(L).w * 1e3], open=node.end is None))
                elif node.kind == "fiber":
                    f = fib.setdefault(self.bench.cables[node.key[0]][0], dict(flux=0.0, nm=g.lam * 1e9))
                    f["flux"] += node.flux
        return out, fib
