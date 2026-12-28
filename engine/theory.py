"""The bench read as a textbook would: exact states, ideal parts, symbols, one step per part.

Only the connections come from the 3D layout. Every part is a matrix acting on creation
operators; absorbed light goes into an environment mode so that nothing disappears silently.
Photons are labelled with their arrival time, so that two paths of different length overlap
by a factor gamma instead of perfectly.

model() reuses the same stepping with the numeric engine's own matrices, which is what the
Equations panel shows in Real and Ideal modes.
"""
import cmath
import math
from itertools import permutations

import numpy as np
import sympy as sp

import optics as O
from optics import C, Shape, basis

from .bench import Bench, Graph, components

MAX_TERMS = 1500  # of the state, before the page becomes unreadable
MAX_PHOTONS = 7
MAX_STEPS = 80
I = sp.I
EXACT = {0.0: sp.S.Zero, 0.5: sp.Rational(1, 2), 1.0: sp.S.One, math.sqrt(0.5): sp.sqrt(2) / 2,
         math.sqrt(0.75): sp.sqrt(3) / 2, math.sqrt(1 / 3): sp.sqrt(3) / 3, math.sqrt(2 / 3): sp.sqrt(6) / 3}


def exact(x):
    for value, e in EXACT.items():
        if abs(abs(x) - value) < 1e-7:
            return e if x >= 0 else -e
    return sp.Float(float(x), 4)


def cexact(z):
    z = complex(z)
    return exact(z.real) + I * exact(z.imag)


def tex(expr):
    if sp.count_ops(expr) > 500:  # nobody can read it, and printing it takes minutes
        return r"\text{(too long to write out)}"
    return sp.latex(expr)


def short(expr):
    """Four digits, and no rounding dust: for the engine's numeric amplitudes."""
    expr = sp.expand(expr)
    dust = {f: (0 if abs(f) < 1e-4 else sp.Float(f, 4)) for f in expr.atoms(sp.Float)}
    return expr.xreplace(dust)


def tidy(expr, hard=False):
    """Cheap expansion while stepping; hard=True also looks for cosines and cancellations, for results."""
    if expr.is_Number or expr.is_Symbol:
        return expr
    expr = sp.expand(expr)
    whole = {f: sp.Integer(round(float(f))) for f in expr.atoms(sp.Float) if abs(float(f) - round(float(f))) < 1e-7}
    if whole:
        expr = expr.xreplace(whole)
    if hard and expr.has(sp.sin) and sp.count_ops(expr) < 220:  # brings out the textbook's squared amplitudes
        short = sp.trigsimp(sp.factor(expr))
        if sp.count_ops(short) < sp.count_ops(expr):
            expr = short
    if hard and sp.count_ops(expr) < 150:
        forms = [expr]
        if expr.has(sp.exp):  # interference reads best with cosines
            forms.append(sp.expand(expr.rewrite(sp.cos)))
        if sp.count_ops(expr) < 60:
            forms.append(sp.factor_terms(forms[-1]))
        expr = min(forms, key=sp.count_ops)
    return expr


class Symbols:
    def __init__(self):
        self.values, self.named = {}, {}

    def __call__(self, name, value, latex, positive=False):
        """One symbol per name; `name` identifies the quantity, `latex` is how it prints."""
        if name not in self.named:
            out, i = latex, 1
            while out in self.values:
                i += 1
                out = f"{latex}'" if i == 2 else f"{latex}^{{({i})}}"
            s = sp.Symbol(out, positive=True) if positive else sp.Symbol(out, real=True)
            self.named[name], self.values[out] = s, (s, float(value))
        return self.named[name]

    def numbers(self):
        return {s: v for s, v in self.values.values()}


def greek(base, n):
    return base if n == 0 else f"{base}_{{{n + 1}}}"


class Theory:
    def __init__(self, scene, settings, numeric=None):
        """numeric: None for the textbook, else 'real' or 'ideal' to use the engine's matrices."""
        mode = numeric or "ideal"
        self.numeric, self.notes, self.sym = bool(numeric), [], Symbols()
        if numeric is None:  # the textbook ignores every part's own real/ideal setting
            scene = dict(scene, components=[{k: v for k, v in c.items() if k != "mode"} for c in scene.get("components", [])],
                         fibers=[{k: v for k, v in c.items() if k != "mode"} for c in scene.get("fibers", [])])
        self.bench = Bench(scene, mode)
        self.scene = scene
        self.graphs = {}  # wavelength -> Graph
        self.photons = {(): sp.S.One}  # {sorted tuple of (mode, label): coefficient}
        self.waves = {}  # coherent and thermal amplitudes: {(mode, label, source): amplitude}
        self.thermal = set()
        self.sources, self.steps, self.width, self.counter = [], [], None, 0
        self.switched = settings.get("switched") or {}

    def note(self, text):
        if text not in self.notes:
            self.notes.append(text)

    # ------------------------------------------------------------ the graph
    def graph(self, lam):
        key = round(lam * 1e12)
        if key not in self.graphs:
            self.graphs[key] = Graph(self.bench, lam)
        return key, self.graphs[key]

    def seed(self, lam, c, name, pos, k, waist):
        key, g = self.graph(lam)
        n = g.node("free", (c.id, name, ""), pos, k, Shape.waist(lam, waist * 1e-3), 1e9)
        return (key, n)

    def part_at(self, key, n):
        """The component this beam runs into, or None if it leaves the table."""
        g = self.graphs[key]
        node = g.nodes[n]
        out = self.out.get((key, n))
        if not out:
            return None
        if node.kind == "fiber":
            cable, end = node.key
            return self.bench.by_id[self.bench.cables[cable][2][1 - end][0]]
        dst = g.nodes[out[0].dst]
        if dst.kind == "fiber":
            cable, end = dst.key
            return self.bench.by_id[self.bench.cables[cable][2][end][0]]
        return self.bench.by_id[dst.key[0]]

    def trace(self):
        self.out = {}
        for key, g in self.graphs.items():
            g.trace()
            for e in g.edges:
                if g.nodes[e.dst].kind != "probe":
                    self.out.setdefault((key, e.src), []).append(e)

    # ------------------------------------------------------------ one beam segment as a matrix
    def matrix(self, key, e, c):
        """(2x2 SymPy matrix, extra delay in ps, orbital angular momentum map) of one edge."""
        g = self.graphs[key]
        src, dst = g.nodes[e.src], g.nodes[e.dst]
        delay = e.L / C * 1e12
        if self.numeric:
            w = np.array([g.w0])
            M = e.matrix(w)[0]
            return sp.Matrix(2, 2, [sp.N(sp.Float(z.real, 4) + I * sp.Float(z.imag, 4)) if abs(z) > 1e-9 else 0 for z in M.ravel()]), 0.0, None
        J = np.array(e.J(np.array([g.w0]))[0] if callable(e.J) else e.J, complex)
        num = sp.Matrix(2, 2, [cexact(z) for z in J.ravel()])
        if src.kind == "fiber" and dst.kind in ("fiber", "sink"):
            cable = self.bench.cables[src.key[0]]
            if c.type in O.DETECTORS or dst.kind == "sink":
                delay = cable[1]["length_m"] * 1.468 / C * 1e12
                return sp.eye(2) * self.stretch(src.key[0]), delay, None
        if src.kind == "fiber":
            cable = self.bench.cables[src.key[0]]
            delay = cable[1]["length_m"] * 1.468 / C * 1e12
            s = self.stretch(src.key[0])
            self.note("A fibre is a delay and, if stretched, a phase. It has no birefringence or loss.")
            if c.type == "collimator":
                return sp.eye(2) * s, delay, None
            out = self.bench.cables[dst.key[0]][2][dst.key[1]][1]
            port = self.bench.cables[src.key[0]][2][1 - src.key[1]][1]
            (M,) = [M for p, M in O.fiber_ports(c, port) if p == out][:1]
            M = np.array(M(np.array([g.w0]))[0] if callable(M) else M, complex)
            if c.type == "fbs":
                crossed = abs(M[0, 0].imag) > 1e-12
                r, t = self.coefficients(c)
                return sp.eye(2) * (I * r if crossed else t) * s, delay, None
            return sp.Matrix(2, 2, [cexact(z) for z in M.ravel()]) * s, delay, None
        if dst.kind == "sink":  # free flight onto a detector
            return sp.eye(2), delay, None
        t = c.type
        turned = dst.k is not None and abs(float(dst.k @ src.k) - 1) > 1e-6
        if t in ("bs", "coupler"):
            if t == "coupler" and g.lam < c.p["clear_nm"] * 1e-9:
                return sp.eye(2), delay, None
            r, tt = self.coefficients(c)
            if turned:
                norm = np.linalg.norm(J, 2) or 1.0
                return sp.Matrix(2, 2, [cexact(z / norm) for z in J.ravel()]) * r, delay, _flip_ell
            return sp.eye(2) * tt, delay, None
        if t in ("mirror", "retro"):
            phase = sp.S.One
            if t == "mirror" and c.p["piezo_nm"]:
                cos = abs(float(src.k @ c.x))
                v = 4 * math.pi * c.p["piezo_nm"] * 1e-9 * cos / g.lam
                phase = sp.exp(I * self.phase(c.id, v))
            if t == "retro" and c.surfaces.index(min(c.surfaces, key=lambda s: np.linalg.norm(s.c - src.pos - src.k * ((s.c - src.pos) @ src.k)))) == 0:
                delay += -2 * c.p["shift_um"] * 1e-6 / C * 1e12
            unit = np.array([cexact(z / (np.linalg.norm(J, 2) or 1.0)) for z in J.ravel()])
            return sp.Matrix(2, 2, list(unit)) * phase, delay, _flip_ell
        if t in ("hwp", "qwp", "pockels", "birefringent"):
            E = basis(src.k)
            a = math.radians(c.p["angle_deg"])
            theta = self.sym(f"theta:{c.id}", a, greek(r"\theta", self.count("theta", c.id)))
            u = [sp.nsimplify(round(float(E[i] @ c.y), 6)) * sp.cos(theta) + sp.nsimplify(round(float(E[i] @ c.z), 6)) * sp.sin(theta) for i in (0, 1)]
            U = sp.Matrix(u)
            V = sp.Matrix([-u[1], u[0]])
            if t == "hwp":
                d = sp.pi
            elif t == "qwp":
                d = sp.pi / 2
            elif t == "pockels":
                d = self.sym(f"delta:{c.id}", math.pi * c.p["voltage_v"] / c.p["vpi_v"] if self.switched.get(c.id, True) else 0.0,
                             greek(r"\delta", self.count("delta", c.id)))
            else:
                n1, n2 = O.BIREFRINGENT[c.p["material"]]
                d = self.sym(f"delta:{c.id}", g.w0 / C * c.p["thickness_mm"] * 1e-3 * (n2(g.w0) - n1(g.w0)) % (2 * math.pi),
                             greek(r"\delta", self.count("delta", c.id)))
            return sp.exp(-I * d / 2) * U * U.T + sp.exp(I * d / 2) * V * V.T, delay, None
        if t == "polarizer":
            E = basis(src.k)
            a = math.radians(c.p["angle_deg"])
            theta = self.sym(f"theta:{c.id}", a, greek(r"\theta", self.count("theta", c.id)))
            u = [sp.nsimplify(round(float(E[i] @ c.y), 6)) * sp.cos(theta) + sp.nsimplify(round(float(E[i] @ c.z), 6)) * sp.sin(theta) for i in (0, 1)]
            U = sp.Matrix(u)
            self.reject[src] = sp.Matrix([-u[1], u[0]])  # the textbook's absorbed polarisation
            return U * U.T, delay, None
        if t == "phase":
            v = self.phase(c.id, math.radians(c.p["phase_deg"]) * c.p["design_nm"] * 1e-9 / g.lam)
            return sp.eye(2) * sp.exp(I * v), delay, None
        if t == "nd":
            tt = self.sym(f"t:{c.id}", 10 ** (-c.p["od"] / 2), greek("t", self.count("t", c.id)))
            return sp.eye(2) * tt, delay, None
        if t == "shg":
            return sp.eye(2), delay, None
        if t == "spiral":
            q = int(round(c.p["charge"]))
            return num, delay, lambda ell, pol_in, pol_out: ell + q
        if t == "slm":
            if c.p["pattern"] == "vortex":
                q = int(round(c.p["charge"]))
                return num, delay, lambda ell, pol_in, pol_out: ell + q
            self.note("Spatial light modulator: only its vortex pattern has a textbook model here; other patterns are the identity.")
        if t == "qplate":
            d = self.sym(f"delta:{c.id}", math.radians(c.p["retardance_deg"]), greek(r"\delta", self.count("delta", c.id)))
            q2 = int(round(2 * c.p["q"]))
            R = sp.Matrix([1, -I]) / sp.sqrt(2)  # circular states; the plate swaps them and moves 2q units of l
            Lc = R.conjugate()
            keep, swap = sp.cos(d / 2) * sp.eye(2), I * sp.sin(d / 2) * (Lc * R.H + R * Lc.H)
            self.shift[c.id] = (swap, R, Lc, q2)
            return keep, delay, None
        if t in ("cylens", "modeconv"):
            self.note(f"{O.CATALOG[t]['label']}: no textbook model here; treated as the identity.")
        if t == "modefilter":
            q = int(round(c.p["charge"]))
            self.filters[c.id] = q
            return num, delay, None
        if t in ("lens", "iris", "plate", "collimator"):
            self.note("Lenses, irises, plates and collimators are the identity: the textbook modes are plane waves.")
            return sp.eye(2), delay, None
        if t == "bandpass":
            return sp.eye(2) * (1 if abs(2e9 * math.pi * C / g.w0 - c.p["center_nm"]) <= c.p["fwhm_nm"] / 2 else 0), delay, None
        if t == "slit":
            tag = dst.key[2]
            marker = c.p["marker"] != "none"
            M = sp.diag(1, 0) if marker and tag == "A" else sp.diag(0, 1) if marker else sp.eye(2)
            return M * sp.sqrt(2) / 2, delay, None
        if t == "grating":
            zeroth = abs(float(np.linalg.norm(J, 2)) ** 2 - (1 - c.p["eff"])) < 1e-6
            eta = self.sym(f"eta:{c.id}", c.p["eff"], greek(r"\eta", self.count("eta", c.id)))
            unit = np.array([cexact(z / (np.linalg.norm(J, 2) or 1.0)) for z in J.ravel()])
            self.note(r"Grating: sin θ_m = sin θ_i + m λ / d. A fraction η goes into the chosen order.")
            return sp.Matrix(2, 2, list(unit)) * sp.sqrt(1 - eta if zeroth else eta), delay, None
        return num, delay, None

    def coefficients(self, c):
        R = c.p["R"]
        n = self.count("bs", c.id)
        r = self.sym(f"r:{c.id}", math.sqrt(R), greek("r", n), positive=True)
        t = self.sym(f"t:{c.id}", math.sqrt(1 - R), greek("t", n), positive=True)
        self.unit[t] = r
        return r, t

    def stretch(self, cable):
        _, p, _ = self.bench.cables[cable]
        if not p["stretch_um"]:
            return sp.S.One
        lam = self.graphs[next(iter(self.graphs))].lam
        return sp.exp(I * self.phase(f"cable{cable}", 2 * math.pi * 1.468 * p["stretch_um"] * 1e-6 / lam))

    def phase(self, owner, value):
        return self.sym(f"phi:{owner}", value, greek(r"\varphi", self.count("phi", owner)))

    def count(self, kind, owner):
        seen = self.counted.setdefault(kind, [])
        if owner not in seen:
            seen.append(owner)
        return seen.index(owner)

    # ------------------------------------------------------------ sources
    def amplitude(self, c, name=r"\alpha"):
        n = self.count("alpha", c.id)
        return self.sym(f"alpha:{c.id}", 1.0, greek(name, n), positive=True)

    def jones(self, c, mode):
        """[(mode with polarisation, coefficient)] for a source's linear polarisation."""
        a = math.radians(c.p.get("pol_deg", 0))
        if abs(math.sin(2 * a)) < 1e-9:
            h, v = cexact(math.cos(a)), cexact(math.sin(a))
        else:
            t = self.sym(f"pol:{c.id}", a, greek(r"\theta_s", self.count("pol", c.id)))
            h, v = sp.cos(t), sp.sin(t)
        return [(mode + (p,), x) for p, x in ((0, h), (1, v)) if x != 0]

    def label(self, photon, delay=0.0, ell=0):
        return (photon, round(delay, 4), ell)

    def create(self, terms):
        """Multiply the photon state by a sum of products of creation operators."""
        out = {}
        for a, x in self.photons.items():
            for ops, y in terms:
                key = tuple(sorted(a + ops))
                out[key] = out.get(key, 0) + x * y
        self.photons = self.checked(out)

    def checked(self, state):
        if len(state) > MAX_TERMS or any(len(k) > MAX_PHOTONS for k in state):
            raise ValueError("The exact state is too large to write out. Use fewer photons or a smaller setup.")
        return {k: v for k, v in state.items() if v != 0}

    def add_sources(self):
        lasers, pairs = [], []
        for c in self.bench.comps:
            p = c.p
            if c.type == "laser" and p["power_mw"] > 0:
                lam = p["wavelength_nm"] * 1e-9
                m = self.seed(lam, c, "out", c.pos, c.x, p["waist_mm"])
                lasers.append((c, m, lam))
            elif c.type == "sld" and p["power_mw"] > 0:
                m = self.seed(p["wavelength_nm"] * 1e-9, c, "out", c.pos, c.x, p["waist_mm"])
                sigma = 2 * math.pi * C * p["bandwidth_nm"] * 1e-9 / (p["wavelength_nm"] * 1e-9) ** 2 / 2.355
                self.width = min(self.width or 1e9, 1e12 / (2 * sigma))
                for pol in (0, 1):  # unpolarised: two independent thermal modes
                    a = self.sym(f"nbar:{c.id}", 1.0, greek(r"\sqrt{\bar n/2}", self.count("nbar", c.id)))
                    src = (c.id, pol)
                    self.thermal.add(src)
                    self.waves[m + (pol,), self.label(c.id), src] = a
                self.sources.append((c.id, r"\hat\rho=\sum_n \frac{\bar n^{\,n}}{(1+\bar n)^{n+1}}\,|n\rangle\langle n|",
                                     "Thermal light: a mixture of photon numbers, unpolarised, with a short coherence time."))
            elif c.type in ("emitter", "fock") and p["brightness"] > 0:
                lam = p["wavelength_nm"] * 1e-9
                m = self.seed(lam, c, "out", c.pos, c.x, p["waist_mm"])
                n = 1 if c.type == "emitter" else int(p["photons"])
                if c.type == "fock":
                    self.width = min(self.width or 1e9, p["pulse_ps"] / 2.355)
                else:
                    self.width = min(self.width or 1e9, p["lifetime_ns"] * 1000)
                one = [(((q, self.label(c.id)),), x) for q, x in self.jones(c, m)]
                for _ in range(n):
                    self.create(one)
                if n > 1:
                    self.photons = {k: v / sp.sqrt(sp.factorial(n)) for k, v in self.photons.items()}
                power = "" if n == 1 else f"^{{{n}}}"
                norm = "" if n < 2 else rf"\tfrac{{1}}{{\sqrt{{{n}!}}}}"
                self.sources.append((c.id, rf"|\psi\rangle={norm}(\hat a^\dagger){power}|0\rangle=|{n}\rangle", "A photon-number state."))
            elif c.type == "entangled" and p["brightness"] > 0:
                self.add_entangled(c)
            elif c.type == "spdc":
                pairs.append(c)
        self.lasers = lasers
        for c, m, lam in lasers:
            a = self.amplitude(c)
            for q, x in self.jones(c, m):
                self.waves[q, self.label(c.id), (c.id, 0)] = a * x
            self.sources.append((c.id, rf"|{tex(a)}\rangle=e^{{-|{tex(a)}|^2/2}}\sum_{{n}}\frac{{{tex(a)}^n}}{{\sqrt{{n!}}}}|n\rangle",
                                 "Laser light is a coherent state."))
        return pairs

    def add_entangled(self, c):
        p = c.p
        lam, kind = p["wavelength_nm"] * 1e-9, p["state"]
        self.width = min(self.width or 1e9, p["pulse_ps"] / 2.355)
        ports = [c.x, c.y] if kind in ("NOON", "Bell") else [c.x, c.y, -c.y]
        modes = [self.seed(lam, c, "out" + str(i), c.pos, k, p["waist_mm"]) for i, k in enumerate(ports)]
        phi = self.phase(c.id, math.radians(p["phase_deg"])) if p["phase_deg"] else sp.S.Zero
        w = sp.exp(I * phi)

        def ops(i, pol, n=1):
            return ((modes[i] + (pol,), self.label(c.id)),) * n
        if kind == "NOON":
            n = int(p["photons"])
            f = 1 / sp.sqrt(2 * sp.factorial(n))
            self.create([(ops(0, 0, n), f), (ops(1, 0, n), f * w)])
            eq = rf"|\psi\rangle=\tfrac{{1}}{{\sqrt2}}\left(|{n},0\rangle+e^{{i\varphi}}|0,{n}\rangle\right)"
        elif kind == "W":
            f = 1 / sp.sqrt(3)
            self.create([(sum((ops(i, "HHV HVH VHH".split()[k][i] == "V") for i in range(3)), ()), f * w**k) for k in range(3)])
            eq = r"|W\rangle=\tfrac{1}{\sqrt3}\left(|HHV\rangle+e^{i\varphi}|HVH\rangle+e^{2i\varphi}|VHH\rangle\right)"
        else:
            f, n = 1 / sp.sqrt(2), len(ports)
            self.create([(sum((ops(i, pol) for i in range(n)), ()), f * (w if pol else 1)) for pol in (0, 1)])
            eq = rf"|\psi\rangle=\tfrac{{1}}{{\sqrt2}}\left(|{'H' * n}\rangle+e^{{i\varphi}}|{'V' * n}\rangle\right)"
        self.sources.append((c.id, eq, f"{kind} state, one photon-set per pulse."))

    def pump_at(self, c):
        """Amplitude of the pump arriving at a crystal, per beam and polarisation."""
        pump = []
        for key, g in self.graphs.items():
            for e in g.edges:
                if g.nodes[e.dst].kind == "probe" and g.nodes[e.dst].key == c.id:
                    for pol in (0, 1):
                        a = sum((v for (m, _, _), v in self.at_probe.items() if m == (key, e.src, pol)), sp.S.Zero)
                        if a != 0:
                            pump.append((key, g.lam, g.nodes[e.dst], pol, a))
        return pump

    def add_pairs(self, crystals, pumps):
        """After the pump's own path is traced: the pair state each crystal pass makes."""
        squeezers = []
        for c in crystals:
            kind, pump = c.p["kind"], pumps[c.id]
            if not pump:
                self.note("A pair crystal gets no pump light, so it makes nothing.")
                continue
            if "type 0" in kind and any(q.type == "bhd" for q in self.bench.comps):
                squeezers.append(c)
                continue
            self.width = min(self.width or 1e9, 0.5)
            terms = []
            for key, lamp, node, pol, amp in pump:
                lam = c.p["signal_nm"] * 1e-9 or 2 * lamp
                lami = 1 / (1 / lamp - 1 / lam)
                k = node.k
                u, v = O._transverse(c.y, k), O._transverse(c.z, k)
                E = basis(k)

                def make(k1, p1, l1, k2, p2, l2, coeff):
                    m1 = self.seed(l1, c, "s", node.pos, k1, c.p["waist_mm"])
                    m2 = self.seed(l2, c, "s", node.pos, k2, c.p["waist_mm"])
                    for q1, x in enumerate(basis(k1) @ p1):
                        for q2, y in enumerate(basis(k2) @ p2):
                            z = cexact(x) * cexact(y) * coeff
                            if z != 0:
                                terms.append((tuple(sorted(((m1 + (q1,), self.label(c.id + "s")), (m2 + (q2,), self.label(c.id + "i"))))), z))
                if "non-collinear" not in kind:
                    drive = complex(E[pol] @ (v if "type 0" in kind else u))
                    if abs(drive) < 1e-9:
                        continue
                    make(k, v, lam, k, v, lami, amp * cexact(drive)) if "type 0" in kind else make(k, u, lam, k, v, lami, amp * cexact(drive))
                else:
                    a = math.radians(c.p["half_angle_deg"])
                    ka, kb = O._rotation(v, a) @ k, O._rotation(v, -a) @ k
                    pa, pb = O._transverse(c.y, ka), O._transverse(c.y, kb)
                    w = sp.exp(I * self.phase(c.id, math.radians(c.p["phase_deg"]))) if c.p["phase_deg"] else 1
                    dv, du = cexact(complex(E[pol] @ v).real), cexact(complex(E[pol] @ u).real)
                    if "type II" in kind:
                        if dv != 0:
                            make(ka, pa, lam, kb, v, lami, amp * dv)
                            make(ka, v, lam, kb, pb, lami, amp * dv * w)
                    else:
                        if dv != 0:
                            make(ka, pa, lam, kb, pb, lami, amp * dv)
                        if du != 0:
                            make(ka, v, lam, kb, v, lami, amp * du * w)
            if not terms:
                self.note("The pump's polarisation does not match this crystal, so it makes no pairs.")
                continue
            merged = {}
            common = {a: 1 for a in self.sym.numbers() if a.name.startswith(r"\alpha")}  # normalised anyway
            terms = [(ops, sp.sympify(z).xreplace(common)) for ops, z in terms]
            for ops, z in terms:
                merged[ops] = merged.get(ops, 0) + z
            square = sum(z * sp.conjugate(z) for z in merged.values())
            norm = sp.sqrt(sp.trigsimp(square) if sp.count_ops(square) < 100 else square)
            if norm.count_ops() > 6:
                norm = self.sym(f"norm:{c.id}", float(abs(complex(norm.subs(self.sym.numbers()).evalf()))), r"\mathcal{N}", positive=True)
            self.create([(ops, z / norm) for ops, z in merged.items()])
            self.sources.append((c.id, r"|\psi\rangle\approx|0\rangle+\varepsilon\,\sum_k c_k\,\hat a^\dagger_{s,k}\hat a^\dagger_{i,k}|0\rangle",
                                 "Down-conversion, weak pump. Written from here on: the one-pair part, normalised (given that a pair was made)."))
        return squeezers

    def add_squeezers(self, crystals):
        for c in crystals:
            r = self.sym(f"r_sq:{c.id}", 0.5, greek("s", self.count("sq", c.id)))
            self.squeezed.append((c, r))
            self.sources.append((c.id, rf"\hat S({tex(r)})|0\rangle=\exp\!\left[\tfrac{{{tex(r)}}}{{2}}(\hat a^2-\hat a^{{\dagger 2}})\right]|0\rangle",
                                 "Squeezed vacuum. The squeezing parameter s is free: the textbook state does not say how strong the pump makes it."))

    # ------------------------------------------------------------ propagation
    def live(self):
        out = {m for k in self.photons for m, _ in k}
        out |= {m for m, _, _ in self.waves}
        return {m[:2] for m in out if m[0] != "env"}

    def run(self):
        self.reject, self.harmonics = {}, {}
        self.counted, self.shift, self.filters, self.squeezed, self.at_probe, self.unit = {}, {}, {}, [], {}, {}
        crystals = self.add_sources()
        if crystals:
            self.run_pump(crystals)
        self.trace()
        self.seed_harmonics()
        self.initial = [] if self.squeezed else self.state_tex()
        self.first = (dict(self.photons), dict(self.waves))
        self.propagate()
        return self

    def seed_harmonics(self):
        """A doubler sends light of half the wavelength on along the same line."""
        found = [(g, e) for g in list(self.graphs.values()) for e in g.edges
                 if g.nodes[e.dst].kind == "probe" and self.bench.by_id[g.nodes[e.dst].key].type == "shg"]
        for g, e in found:
            node, c = g.nodes[e.dst], self.bench.by_id[g.nodes[e.dst].key]
            m = self.seed(g.lam / 2, c, "out", node.pos, node.k, 0.5)
            self.harmonics[c.id] = m
        if found:
            self.trace()

    def doubled(self, c, nodes):
        """|a> at w makes |k a^2> at 2w (weak conversion, pump not depleted)."""
        if c.id not in self.harmonics:
            return
        k = self.sym(f"kappa:{c.id}", math.sqrt(c.p["eff"]), greek(r"\kappa", self.count("kappa", c.id)), positive=True)
        for (mode, label, src), a in list(self.waves.items()):
            if mode[:2] in nodes:
                self.waves[self.harmonics[c.id] + (mode[2],), label, src] = k * a ** 2
        self.note("Frequency doubler: the second harmonic is κα², taken as a small part of the fundamental.")

    def run_pump(self, crystals):
        """Carry the pump to the crystals first; then put the pair states where the crystals are."""
        photons, waves = self.photons, dict(self.waves)
        self.photons = {(): sp.S.One}
        self.trace()
        self.seed_harmonics()
        probes = {(key, e.src) for key, g in self.graphs.items() for e in g.edges
                  if g.nodes[e.dst].kind == "probe" and self.bench.by_id[g.nodes[e.dst].key].type == "spdc"}
        self.propagate(stop=probes)
        self.at_probe = {k: v for k, v in self.waves.items() if k[0][:2] in probes}
        pumps = {c.id for c, _, _ in self.lasers}
        arriving = {c.id: self.pump_at(c) for c in crystals}
        self.photons, self.waves, self.steps = photons, waves, []
        for g in self.graphs.values():  # trace again, with the new seeds
            g.nodes, g.edges, g.groups, g.heap = [], [], {}, []
        self.graphs.clear()
        self._names = {}
        self.waves, self.sources = {}, [s for s in self.sources if s[0] not in pumps]
        for k, v in waves.items():
            if k[2][0] not in pumps:
                raise ValueError("Theory mode handles a pair crystal together with its pump, not with other light sources as well.")
        squeezers = self.add_pairs(crystals, arriving)
        if squeezers:
            self.add_squeezers(squeezers)
        self.note("The pump is treated as classical and is not followed past the crystal.")

    def propagate(self, stop=frozenset()):
        done = 0
        while done < MAX_STEPS:
            done += 1
            live = self.live()
            ahead = {n: self.part_at(*n) for n in live}
            moving = {n: c for n, c in ahead.items() if c is not None and n not in stop}
            if not moving:
                return
            reach = {}

            def downstream(n):
                if n not in reach:
                    seen, todo = set(), [n]
                    while todo:
                        a = todo.pop()
                        for e in self.out.get(a, []):
                            b = (a[0], e.dst)
                            if b not in seen:
                                seen.add(b)
                                todo.append(b)
                    reach[n] = seen
                return reach[n]
            groups = {}
            for n, c in moving.items():
                groups.setdefault(c.id, []).append(n)
            ready = [(cid, ns) for cid, ns in groups.items()
                     if not any(n in downstream(n) or any(n in downstream(m) for m in moving if moving[m].id != cid) for n in ns)]
            if ready:
                cid, ns = sorted(ready, key=lambda g: min(g[1]))[0]
                self.apply(self.bench.by_id[cid], ns)
            else:
                self.loop({n: c for n, c in moving.items() if n in downstream(n)} or moving)
        self.note("Stopped after very many steps: some light goes round a loop that cannot be written in closed form.")

    def apply(self, c, nodes):
        """One part acts on every beam now arriving at it."""
        table = {}  # (mode, pol) -> [((mode, pol), coefficient, extra delay, ell map)]
        for key, n in nodes:
            for pol in (0, 1):
                table[key, n, pol] = []
            for e in self.out[key, n]:
                M, delay, ell = self.matrix(key, e, c)
                for pol in (0, 1):
                    for q in (0, 1):
                        if M[q, pol] != 0:
                            table[key, n, pol].append(((key, e.dst, q), M[q, pol], delay, ell))
            if c.id in self.shift:
                swap, _, _, q2 = self.shift[c.id]
                for e in self.out[key, n]:
                    for pol in (0, 1):
                        for q in (0, 1):
                            if swap[q, pol] != 0:
                                sign = 1 if (swap[q, pol].coeff(I) != 0) else 1
                                table[key, n, pol].append(((key, e.dst, q), sp.simplify(swap[q, pol]), 0.0,
                                                           lambda ell, a, b, q2=q2, s=sign: ell + s * q2))
        used = {m for k in self.photons for m, _ in k} | {m for m, _, _ in self.waves}
        inputs = sorted(m for m in table if m in used)
        self.environment(c, inputs, table)
        if c.type == "shg":
            self.doubled(c, set(nodes))
        self.step(c, inputs, table)

    def environment(self, c, inputs, table):
        """Add the modes that take what the part does not pass on: G = 1 - M†M = K†K."""
        outputs = sorted({t[0] for m in inputs for t in table[m]})
        if not inputs:
            return
        if c.type == "polarizer":
            for m in inputs:
                v = self.reject[self.graphs[m[0]].nodes[m[1]]]
                if v[m[2]] != 0:
                    table[m].append((("env", c.id, 0), v[m[2]], 0.0, None))
            return
        M = sp.zeros(max(len(outputs), 1), len(inputs))
        for j, m in enumerate(inputs):
            for out, x, _, _ in table[m]:
                M[outputs.index(out), j] += x
        values = self.sym.numbers()
        lossless = {t ** 2: 1 - r ** 2 for t, r in self.unit.items()}  # r² + t² = 1
        G = (sp.eye(len(inputs)) - M.H * M).applyfunc(lambda x: sp.expand(x).subs(lossless))
        num = np.array(G.subs(values).evalf(), complex)
        k = 0
        while np.abs(num).max() > 1e-6 and k < len(inputs):
            j = int(np.argmax(np.real(np.diag(num))))
            d = sp.factor_terms(tidy(G[j, j]))
            row = (G[j, :] / sp.sqrt(d)).applyfunc(lambda x: sp.powsimp(x.subs({sp.sqrt(1 - r ** 2): t for t, r in self.unit.items()})))
            name = ("env", c.id, k)
            for i, m in enumerate(inputs):
                if abs(num[j, i]) > 1e-9:
                    table[m].append((name, row[i], 0.0, None))
            G = G - row.H * row
            num = np.array(G.subs(values).evalf(), complex)
            k += 1
        if c.id in self.filters:  # photons of the wrong orbital angular momentum are thrown away
            keep = self.filters[c.id]
            for m in inputs:
                table[m] = [(o, x, d, (lambda ell, a, b, keep=keep: ell if ell == keep else None)) if o[0] != "env" else (o, x, d, e)
                            for o, x, d, e in table[m]]

    def substitute(self, table, mode, label):
        out = []
        for to, x, delay, ell in table[mode]:
            photon, tau, l = label
            if ell is not None:
                l = ell(l, mode[-1], to[-1]) if ell is not _flip_ell else -l
                if l is None:
                    out.append((("env", "filtered", 0), (photon, tau + delay, label[2]), x))
                    continue
            out.append((to, (photon, tau + delay, l), x))
        return out

    def step(self, c, inputs, table):
        rules = []
        for m in inputs:
            rules.append((m, [(to, x, delay) for to, x, delay, _ in table[m]]))
        state = {}
        for ops, coeff in self.photons.items():
            terms = {(): coeff}
            for mode, label in ops:
                subs = self.substitute(table, mode, label) if mode in table else [(mode, label, 1)]
                nxt = {}
                for done, x in terms.items():
                    for to, lab, y in subs:
                        key = tuple(sorted(done + ((to, (lab[0], round(lab[1], 4), lab[2])),), key=repr))
                        nxt[key] = nxt.get(key, 0) + x * y
                terms = self.checked(nxt)
            for k, v in terms.items():
                state[k] = state.get(k, 0) + v
        clean = short if self.numeric else tidy
        self.photons = self.checked({k: clean(v) for k, v in state.items()})
        waves = {}
        for (mode, label, src), a in self.waves.items():
            for to, lab, x in (self.substitute(table, mode, label) if mode in table else [(mode, label, 1)]):
                key = to, (lab[0], round(lab[1], 4), lab[2]), src
                waves[key] = waves.get(key, 0) + a * x
        self.waves = {k: v for k, v in ((k, clean(v)) for k, v in waves.items()) if v != 0 or self.numeric}
        if rules and any(table[m] != [] for m in inputs):
            self.steps.append(dict(part=c.id, rules=self.rules_tex(rules), state=self.state_tex()))

    def loop(self, moving):
        """Beams that feed themselves: solve x = A x + b for every entrance at once, as the textbook's cavity formula does."""
        arcs, nodes = {}, set()
        todo = list(moving)
        while todo:
            a = todo.pop()
            if a in nodes:
                continue
            nodes.add(a)
            for e in self.out.get(a, []):
                arcs.setdefault(a, []).append((a[0], e.dst))
                todo.append((a[0], e.dst))
        order = sorted(nodes)
        at = {n: i for i, n in enumerate(order)}
        comps = components(len(order), [(at[a], at[b]) for a, bs in arcs.items() for b in bs])
        ring = next((c for c in comps if len(c) > 1 and any(order[i] in moving for i in c)), None) or next((c for c in comps if len(c) > 1), None)
        if ring is None:
            cid = next(iter(moving.values())).id
            return self.apply(self.bench.by_id[cid], [n for n, c in moving.items() if c.id == cid])
        inside = {order[i] for i in ring}
        if len(inside) > 8:
            raise ValueError("This loop has too many beam segments to solve as a formula.")
        matrices = {}
        for n in inside:
            c = self.part_at(*n)
            for e in self.out[n]:
                M, _, _ = self.matrix(n[0], e, c)
                matrices[n, (n[0], e.dst)] = M
        # one free phase per loop, on top of whatever its parts set
        first = min(inside)
        theta = self.phase("loop%s-%s" % first, 0.0)
        for (a, b), M in list(matrices.items()):
            if a == first:
                matrices[a, b] = M * sp.exp(I * theta)
        used = {m for k in self.photons for m, _ in k} | {m for m, _, _ in self.waves}
        entrances = sorted(m for m in used if len(m) == 3 and m[:2] in inside)
        unknown = [(n, p) for n in sorted(inside) for p in (0, 1)]
        xs = sp.symbols(f"x0:{len(unknown)}")
        table = {}
        for m in entrances:
            eqs = []
            for i, (n, p) in enumerate(unknown):
                total = xs[i] - (1 if (n, p) == (m[:2], m[2]) else 0)
                for j, (a, q) in enumerate(unknown):
                    if (a, n) in matrices:
                        total -= matrices[a, n][p, q] * xs[j]
                eqs.append(total)
            (answer,) = sp.linsolve(eqs, xs)
            table[m] = []
            out = {}
            for (a, b), M in matrices.items():
                if b not in inside:
                    for q in (0, 1):
                        v = sum(M[q, p] * answer[unknown.index((a, p))] for p in (0, 1))
                        out[b + (q,)] = out.get(b + (q,), 0) + v
            table[m] = [(o, sp.together(sp.simplify(v)), 0.0, None) for o, v in out.items() if sp.simplify(v) != 0]
        ids = sorted({self.part_at(*n).id for n in inside})
        self.note("A loop is solved as a whole, for one frequency: round-trip delays are not tracked inside it.")
        part = self.bench.by_id[ids[0]]
        self.step(part, entrances, table)
        self.steps[-1]["parts"] = ids

    # ------------------------------------------------------------ writing it down
    def names(self):
        if not hasattr(self, "_names"):
            self._names = {}
        return self._names

    def mode_name(self, mode):
        if mode[0] == "env":
            return "e_{%d}" % (list(sorted(self.envs)).index(mode) + 1 if mode in self.envs else self.env_index(mode))
        names = self.names()
        if mode[:2] not in names:
            i = len(names)
            names[mode[:2]] = "abcdfghjklmnopqsuvwxyz"[i % 22] + ("'" * (i // 22))
        return names[mode[:2]]

    def env_index(self, mode):
        self.envs.add(mode)
        return list(sorted(self.envs)).index(mode) + 1

    def op(self, mode, label=None, several_pols=True, several_times=False):
        name = self.mode_name(mode)
        sub = [] if len(mode) < 3 or mode[0] == "env" or not several_pols else ["HV"[int(mode[2])]]
        if label and several_times:
            sub.append(f"t={label[1]:.3g}")
        if label and label[2]:
            sub.append(rf"\ell={label[2]}")
        return name + ("_{%s}" % ",".join(sub) if sub else "")

    def flags(self):
        ops = [(m, lab) for k in self.photons for m, lab in k] + [(m, lab) for m, lab, _ in self.waves]
        pols = any(m[0] != "env" and m[-1] == 1 for m, _ in ops)
        times = {}
        for m, lab in ops:
            times.setdefault(m, set()).add(round(lab[1], 3))
        return pols, any(len(v) > 1 for v in times.values())

    def rules_tex(self, rules):
        pols = any(m[2] == 1 for m, _ in rules) or any(o[0] != "env" and o[2] == 1 for _, r in rules for o, _, _ in r)
        out = []
        for m, row in rules:
            total = [self.term(short(x) if self.numeric else x, rf"\hat {self.op(o, several_pols=pols)}^\dagger") for o, x, _ in row]
            out.append(rf"\hat {self.op(m, several_pols=pols)}^\dagger \to " + (self.join(total) if total else "0"))
        return out

    def term(self, coeff, what):
        coeff = sp.sympify(coeff)
        if coeff == 1:
            return what
        if coeff == -1:
            return "-" + what
        s = tex(coeff)
        if coeff.is_Add:
            s = rf"\left({s}\right)"
        return s + r"\," + what

    def join(self, terms):
        out = terms[0]
        for t in terms[1:]:
            out += t if t.startswith("-") else "+" + t
        return out

    def state_tex(self):
        """The photon state as kets (or operators, when arrival times differ) and the coherent amplitudes."""
        pols, times = self.flags()
        lines = []
        if self.photons != {(): sp.S.One}:
            modes = sorted({(m, lab[2]) for k in self.photons for m, lab in k}, key=repr)
            if times or len(modes) > 8:
                terms = [self.term(v, "".join(rf"\hat {self.op(m, lab, pols, times)}^\dagger" for m, lab in k) + r"|0\rangle")
                         for k, v in list(self.photons.items())[:40]]
            else:
                kets = {}
                for k, v in self.photons.items():
                    n = tuple(sum(1 for m, lab in k if (m, lab[2]) == mode) for mode in modes)
                    kets[n] = kets.get(n, 0) + v * sp.sqrt(sp.prod([sp.factorial(x) for x in n]))
                names = ",".join(self.op(m, (0, 0, ell), pols) for m, ell in modes)
                terms = [self.term(tidy(v), rf"|{','.join(map(str, n))}\rangle_{{{names}}}") for n, v in list(kets.items())[:40] if v != 0]
            more = r"+\dots" if len(self.photons) > 40 else ""
            lines.append(r"|\psi\rangle=" + (self.join(terms) if terms else "0") + more)
        amps = {}
        for (m, lab, src), a in self.waves.items():
            amps.setdefault((m, lab, src), a)
        if any(s[1] != "sq" for _, _, s in amps):
            parts = [rf"\alpha_{{{self.op(m, lab, pols, times)}}}={tex(a)}" for (m, lab, s), a in list(amps.items())[:16] if s[1] != "sq"]
            lines.append(r",\quad ".join(parts))
        return lines

    # ------------------------------------------------------------ results
    def gamma(self, a, b):
        """Overlap of two wavepackets."""
        if a[2] != b[2]:
            return sp.S.Zero
        dt = abs(a[1] - b[1])
        if dt < 1e-3 or self.width is None:  # monochromatic light stays coherent over any delay
            return sp.S.One
        value = math.exp(-(dt / self.width) ** 2 / 8)
        if value < 1e-9:
            return sp.S.Zero
        if value > 1 - 1e-9:
            return sp.S.One
        return self.sym(f"gamma:{round(dt, 3)}", value, greek(r"\gamma", self.count("gamma", round(dt, 3))))

    def patterns(self):
        """{((place, pol), count) multiset: probability} of the photon state, loss included."""
        groups = {}
        for k, v in self.photons.items():
            modes = tuple(sorted((m for m, _ in k), key=repr))
            labels = [lab for m, lab in sorted(k, key=lambda q: repr(q[0]))]
            groups.setdefault(modes, []).append((labels, v))
        out = {}
        for modes, terms in groups.items():
            if len(terms) ** 2 > 4000:
                raise ValueError("The state has too many terms to square by hand. Use fewer photons or a smaller setup.")
            slots = [p for p in permutations(range(len(modes))) if all(modes[i] == modes[j] for i, j in enumerate(p))]
            total = sp.S.Zero
            for la, x in terms:
                for lb, y in terms:
                    s = sum(sp.prod([self.gamma(la[i], lb[j]) for i, j in enumerate(p)]) for p in slots)
                    if s != 0:
                        total += x * sp.conjugate(y) * s
            out[modes] = total
        return out

    def place(self, mode):
        if mode[0] == "env":
            return None
        node = self.graphs[mode[0]].nodes[mode[1]]
        return node.key[0] if node.kind == "sink" else None

    def detectors(self):
        return [c for c in self.bench.comps if c.type in O.DETECTORS and c.type != "bhd"]

    def intensity(self, det):
        """Mean photon number of coherent and thermal light at a detector."""
        here = [(m, lab, s, a) for (m, lab, s), a in self.waves.items() if s[1] != "sq" and self.place(m) == det]
        total = sp.S.Zero
        for m1, l1, s1, a in here:
            for m2, l2, s2, b in here:
                if s1 == s2 and m1 == m2:
                    total += a * sp.conjugate(b) * self.gamma(l1, l2)
        return total

    def results(self):
        dets = self.detectors()
        name = {c.id: (c_name(self.scene, c)) for c in dets}
        out, values = [], {}

        def add(key, label, expr, raw=False):
            expr = sp.sympify(expr) if raw else tidy(sp.sympify(expr), hard=True)
            values[key] = expr
            out.append(dict(key=key, label=label, expr=expr))
        if self.photons != {(): sp.S.One}:
            pats = self.patterns()
            counts = {}  # (n per detector) -> probability
            for modes, p in pats.items():
                n = tuple(sum(1 for m in modes if self.place(m) == c.id) for c in dets)
                counts[n] = counts.get(n, 0) + p
            for i, c in enumerate(dets):
                add(f"n:{c.id}", f"Mean photon number at {name[c.id]}", sum(n[i] * p for n, p in counts.items()))
                add(f"p:{c.id}", f"P(click) at {name[c.id]}", sum((p for n, p in counts.items() if n[i]), sp.S.Zero))
            for i in range(len(dets)):
                for j in range(i + 1, len(dets)):
                    a, b = dets[i], dets[j]
                    add(f"c:{a.id}+{b.id}", f"Coincidence {name[a.id]} and {name[b.id]}", sum((p for n, p in counts.items() if n[i] and n[j]), sp.S.Zero))
                    na, nb = values[f"n:{a.id}"], values[f"n:{b.id}"]
                    if na != 0 and nb != 0:
                        add(f"g:{a.id}+{b.id}", f"g² between {name[a.id]} and {name[b.id]}", sum(n[i] * n[j] * p for n, p in counts.items()) / (na * nb))
            if len(counts) <= 30:
                for n, p in sorted(counts.items()):
                    if dets and any(n):
                        add("P:" + ",".join(map(str, n)), "P(" + ", ".join(f"{k} at {name[c.id]}" for k, c in zip(n, dets)) + ")", p)
        else:
            for c in dets:
                n = self.intensity(c.id)
                add(f"n:{c.id}", f"Mean photon number at {name[c.id]}", n)
                if n != 0:
                    thermal = any(s in self.thermal for (m, _, s) in self.waves if self.place(m) == c.id)
                    n = values[f"n:{c.id}"]
                    add(f"p:{c.id}", f"P(click) at {name[c.id]}", n / (1 + n) if thermal else 1 - sp.exp(-n, evaluate=False), raw=True)
            lit = [c for c in dets if values[f"n:{c.id}"] != 0]
            for i, a in enumerate(lit):
                for b in lit[i + 1:]:
                    thermal = self.thermal
                    add(f"g:{a.id}+{b.id}", f"g² between {name[a.id]} and {name[b.id]}",
                        1 + self.cross(a.id, b.id) / (values[f"n:{a.id}"] * values[f"n:{b.id}"]) if thermal else 1)
        for c in dets:
            if c.type in ("camera",):
                self.camera(c, add, name[c.id])
            if c.type == "polarimeter":
                self.stokes(c, add, name[c.id])
        return out

    def cross(self, a, b):
        """|<E_a* E_b>|^2 of thermal light: the Hanbury Brown and Twiss term."""
        total = sp.S.Zero
        for (m1, l1, s1), x in self.waves.items():
            for (m2, l2, s2), y in self.waves.items():
                if s1 == s2 and self.place(m1) == a and self.place(m2) == b and m1[2] == m2[2]:
                    total += sp.conjugate(x) * y * self.gamma(l1, l2)
        return tidy(total * sp.conjugate(total), hard=True)

    def camera(self, cam, add, name):
        slit = next((c for c in self.bench.comps if c.type == "slit"), None)
        if slit is None:
            return
        x = sp.Symbol("x", real=True)
        lam = next(iter(self.graphs.values())).lam
        L = float(np.linalg.norm(cam.pos - slit.pos))
        d = self.sym(f"sep:{slit.id}", slit.p["sep_um"] * 1e-6, "d")
        w = self.sym(f"wid:{slit.id}", slit.p["width_um"] * 1e-6, "w")
        lm = self.sym("lambda", lam, r"\lambda")
        Ls = self.sym("screen", L, "L")
        self.sym.named["x"], self.sym.values["x"] = x, (x, 0.0)
        vis = 0 if slit.p["marker"] != "none" else 1
        u = sp.pi * w * x / (lm * Ls)
        add(f"screen:{cam.id}", f"Intensity across {name} (x in metres)", sp.sinc(u) ** 2 * (1 + vis * sp.cos(2 * sp.pi * d * x / (lm * Ls))) / 2)

    def stokes(self, c, add, name):
        here = [(m, a) for (m, _, s), a in self.waves.items() if self.place(m) == c.id]
        E = [sum((a for m, a in here if m[2] == p), sp.S.Zero) for p in (0, 1)]
        h, v = E[0] * sp.conjugate(E[0]), E[1] * sp.conjugate(E[1])
        x = E[0] * sp.conjugate(E[1])
        for key, label, e in (("S0", "S₀", h + v), ("S1", "S₁", h - v), ("S2", "S₂", x + sp.conjugate(x)), ("S3", "S₃", I * (x - sp.conjugate(x)))):
            add(f"{key}:{c.id}", f"{label} at {name}", e)

    def bell(self):
        """For two photons leaving a source in two beams: the polarisation density matrix, E and CHSH."""
        photons = self.first[0]
        modes = sorted({m[:2] for k in photons for m, _ in k})
        if len(modes) != 2 or not all(len(k) == 2 and k[0][0][:2] != k[1][0][:2] for k in photons):
            return None
        psi = sp.zeros(4, 1)
        for k, v in photons.items():
            a, b = sorted((m for m, _ in k), key=lambda m: modes.index(m[:2]))
            psi[2 * a[2] + b[2]] += v
        values = self.sym.numbers()
        num = np.array(psi.subs(values).evalf(), complex).ravel()
        num = num / np.linalg.norm(num)
        paulis = [np.array([[0, 1], [1, 0]]), np.array([[0, -1j], [1j, 0]]), np.diag([1, -1])]
        T = np.array([[np.real(num.conj() @ np.kron(a, b) @ num) for b in paulis] for a in paulis])
        top = np.sort(np.linalg.eigvalsh(T.T @ T))[::-1]
        S = 2 * math.sqrt(top[0] + top[1])
        rho = (psi * psi.H).applyfunc(tidy)
        return [r"\hat\rho=|\psi\rangle\langle\psi|=" + tex(rho) + r"\quad (HH,HV,VH,VV)",
                r"T_{ij}=\mathrm{Tr}\,[\hat\rho\,\sigma_i\otimes\sigma_j]=" + tex(sp.Matrix(3, 3, [exact(round(x, 9)) for x in T.ravel()])),
                r"E(\mathbf a,\mathbf b)=\mathbf a^{\mathsf T}T\,\mathbf b,\qquad S=E(a,b)-E(a,b')+E(a',b)+E(a',b')",
                rf"S_{{\max}}=2\sqrt{{\lambda_1+\lambda_2}}={S:.4f}\quad (\lambda_i:\ \text{{eigenvalues of }}T^{{\mathsf T}}T;\ \text{{classical limit }}2)"]

    def homodyne(self):
        """Quadrature noise at each balanced detector for squeezed or coherent light."""
        out = []
        for c in self.bench.comps:
            if c.type != "bhd":
                continue
            if not self.squeezed:
                out.append(r"V(\theta)=1\quad\text{(shot noise: coherent light or vacuum)}")
                continue
            _, r = self.squeezed[0]
            theta = self.sym("lo", math.radians(next((q.p["phase_deg"] for q in self.bench.comps if q.type == "phase"), 0.0)), r"\theta_{LO}")
            out += [r"\hat X_\theta=\hat a e^{-i\theta}+\hat a^\dagger e^{i\theta}",
                    rf"V(\theta)=\langle\Delta\hat X_\theta^2\rangle=e^{{-2{tex(r)}}}\cos^2{tex(theta)}+e^{{2{tex(r)}}}\sin^2{tex(theta)}"]
            self.variance = sp.exp(-2 * r) * sp.cos(theta) ** 2 + sp.exp(2 * r) * sp.sin(theta) ** 2
            self.note("The squeezed light reaches the homodyne detector without loss, and cavity mirrors around the crystal are not part of the textbook state.")
        return out


def _flip_ell(ell, pol_in, pol_out):
    return -ell  # a reflection reverses the sense of a vortex


def c_name(scene, c):
    for item in scene.get("components", []):
        if str(item.get("id")) == c.id and item.get("name"):
            return str(item["name"])[:60]
    return O.CATALOG[c.type]["label"]


def _series(sym, expr_list, name, lo, hi):
    values = sym.numbers()
    symbol = sym.values[name][0]
    xs = np.linspace(lo, hi, 121)
    out = []
    for expr in expr_list:
        e = expr.subs({k: v for k, v in values.items() if k != symbol})
        f = sp.lambdify(symbol, e, modules=[{"sinc": lambda u: np.sinc(np.asarray(u) / np.pi)}, "numpy"])
        with np.errstate(all="ignore"):
            y = np.real(np.broadcast_to(np.asarray(f(xs), complex), xs.shape))
        out.append([float(v) if math.isfinite(v) else None for v in y])
    return dict(x=xs.tolist(), y=out)


def theory(scene, settings=None):
    """The whole derivation of a bench, as LaTeX. settings: plot {symbol, lo, hi, keys}."""
    settings = settings or {}
    if any(c.get("type") == "pockels" and c.get("params", {}).get("trigger") for c in scene.get("components", [])):
        first = _derive(scene, dict(settings, switched={c["id"]: False for c in scene["components"] if c.get("type") == "pockels"}))
        second = _derive(scene, settings)
        second["notes"].append("A detector switches a Pockels cell here: 'switched off' results are what happens when it does not fire.")
        second["off"] = [dict(label=r["label"], latex=r["latex"], number=r["number"]) for r in first["results"]]
        return second
    return _derive(scene, settings)


def _derive(scene, settings):
    with np.errstate(all="ignore"):
        t = Theory(scene, settings)
        t.envs = set()
        t.run()
        results = t.results()
        bell = t.bell()
        homodyne = t.homodyne()
        if homodyne and t.squeezed:
            results.append(dict(key="V", label="Quadrature variance (shot noise = 1)", expr=t.variance))
    numbers = t.sym.numbers()
    for r in results:
        r["latex"] = tex(r["expr"])
        v = r["expr"].subs({k: n for k, n in numbers.items() if str(k) != "x"})
        r["number"] = None
        if not v.free_symbols:
            z = complex(v.evalf())
            r["number"] = z.real if math.isfinite(z.real) else None
    plot = None
    ask = settings.get("plot")
    if ask and ask.get("symbol") in t.sym.values:
        chosen = [r for r in results if r["key"] in set(ask.get("keys") or [])][:6]
        if chosen:
            plot = _series(t.sym, [r["expr"] for r in chosen], ask["symbol"], float(ask["lo"]), float(ask["hi"]))
            plot["labels"] = [r["label"] for r in chosen]
    for r in results:
        del r["expr"]
    return dict(sources=[dict(part=a, latex=b, text=c) for a, b, c in t.sources], initial=t.initial, steps=t.steps, results=results,
                bell=bell, homodyne=homodyne, notes=t.notes, plot=plot, modes=_labels(t),
                symbols=[dict(name=k, value=v) for k, (_, v) in t.sym.values.items()],
                conventions=[r"\text{Splitter: }\hat a^\dagger\to t\,\hat c^\dagger+i\,r\,\hat d^\dagger",
                             r"H\text{: horizontal across the beam, }V\text{: up}",
                             r"\hat e\text{: light a part absorbs or blocks}"])


def _labels(t):
    """Where each named mode runs, for the 3D view."""
    out = []
    for (key, n), name in t.names().items():
        g = t.graphs[key]
        node = g.nodes[n]
        if node.kind != "free":
            continue
        length = min(node.end or 0.12, 0.6)
        out.append(dict(name=name, pos=((node.pos + node.k * length / 2) * 1000).round(1).tolist()))
    return out


def model(scene, settings):
    """Real and Ideal modes: the matrices the engine uses, part by part, and the amplitudes on the beams."""
    mode = settings.get("mode") or scene.get("mode") or "real"
    with np.errstate(all="ignore"):
        stepping = not any(c.get("type") in ("spdc", "shg", "entangled", "sld") for c in scene.get("components", []))
        if not stepping:
            return dict(sources=[], initial=[], steps=[], results=[], modes=[], symbols=[], notes=[
                "Pairs, thermal light and doubled light are computed as statistics over frequencies, so there is no step-by-step state. Theory mode shows the textbook derivation of this bench."])
        t = Theory(scene, settings, numeric=mode)
        t.envs, t.environment = set(), lambda *a: None
        t.run()
    t.note("Matrices include each path's phase at the source's wavelength. Beam shape, linewidth and detector flaws are applied by the engine on top of these.")
    return dict(sources=[dict(part=a, latex=b, text=c) for a, b, c in t.sources], initial=t.initial, steps=t.steps, results=[],
                notes=t.notes, modes=_labels(t), symbols=[])


# ------------------------------------------------------------------ circuits
class _Math:
    """SymPy as circuits.spec.evaluate and the gate table want it."""
    I, pi, bounded = sp.I, sp.pi, False
    sqrt, exp, cos, sin = (staticmethod(f) for f in (sp.sqrt, sp.exp, sp.cos, sp.sin))

    @staticmethod
    def symbol(name):
        return sp.Symbol(name, real=True)

    @staticmethod
    def number(v):
        if isinstance(v, int):
            return sp.Integer(v)
        turns = sp.nsimplify(v / math.pi, tolerance=1e-12, rational=True)  # 1.5707963... is pi/2
        if turns and turns.q <= 64:
            return turns * sp.pi
        return sp.nsimplify(v) if len(repr(v)) < 8 else sp.Float(v, 6)


def circuit(circ):
    """Each gate's matrix and the state after it, exactly. circ: a parsed circuits.spec circuit."""
    from circuits.spec import GATES, evaluate
    n = circ.n
    if n > 6 or len(circ.ops) > 60:
        raise ValueError("The written-out derivation covers circuits up to 6 qubits and 60 operations.")
    state = {0: sp.S.One}

    def ket():
        terms = [(tex(v) if not v.is_Add else rf"\left({tex(v)}\right)") + rf"|{k:0{n}b}\rangle" for k, v in sorted(state.items())]
        return r"|\psi\rangle=" + "+".join(terms).replace("+-", "-").replace(r"1|", "|") if terms else r"|\psi\rangle=0"

    steps, notes, initial = [], [], ket()
    for op in circ.ops:
        if op.kind != "gate" or op.cond is not None:
            notes.append(f"The derivation stops at '{op.name}': measurements, noise and conditions do not leave one pure state.")
            break
        if op.matrix is None and op.name not in GATES:
            continue
        rows = op.matrix or GATES[op.name][3](_Math, *[evaluate(a, _Math, circ.values) for a in op.params])
        U = sp.Matrix([[evaluate(v, _Math, circ.values) if isinstance(v, str) else v for v in row] for row in rows])
        controls = len(op.controls)
        cs, ts = op.controls, op.targets
        out = {}
        for index, amp in state.items():
            bit = lambda q: (index >> (n - 1 - q)) & 1
            if not all(bit(q) for q in cs):
                out[index] = out.get(index, 0) + amp
                continue
            col = 0
            for q in ts:
                col = 2 * col + bit(q)
            for row in range(2 ** len(ts)):
                if U[row, col] == 0:
                    continue
                new = index
                for j, q in enumerate(ts):
                    b = (row >> (len(ts) - 1 - j)) & 1
                    new = (new & ~(1 << (n - 1 - q))) | (b << (n - 1 - q))
                out[new] = out.get(new, 0) + U[row, col] * amp
        state = {k: v for k, v in ((k, tidy(v)) for k, v in out.items()) if v != 0}
        on = ",".join(f"q_{q}" for q in op.qubits)
        steps.append(dict(rules=[rf"\mathrm{{{op.name}}}({on}):\;U={tex(U)}" + (rf"\ \text{{ if control{'s' if controls > 1 else ''} 1}}" if controls else "")], state=[ket()]))
    return dict(sources=[], initial=[initial], steps=steps, results=[], notes=notes, symbols=[])
