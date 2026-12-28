"""The light path from one source to one detector as a formula, solved with SymPy.

Coefficients of parts become symbols (r_..., t_...), and so does the optical phase of each beam
segment (phi_from_to). The result is the fraction of the source's power that reaches the detector,
which is also the probability that one of its photons does.
"""
import cmath
import math

import numpy as np
import sympy as sp

import optics as O
from optics import C, Shape

from .bench import Bench, Graph, components
from .channels import gram

MAX_LOOP = 8  # beam segments inside one loop; larger systems take SymPy too long
EXACT = [(0.0, sp.S.Zero), (0.5, sp.Rational(1, 2)), (math.sqrt(0.5), sp.sqrt(2) / 2), (math.sqrt(0.75), sp.sqrt(3) / 2), (1.0, sp.S.One)]


def _real(x):
    for value, exact in EXACT:
        if abs(abs(x) - value) < 1e-9:
            return exact if x >= 0 else -exact
    return sp.Float(float(x), 6)


def _complex(z):
    return _real(z.real) + sp.I * _real(z.imag)


class _Symbols:
    def __init__(self):
        self.values = {}

    def get(self, name, value):
        """The same name is one symbol while its value agrees; otherwise it is numbered."""
        out, i = name, 1
        while out in self.values and abs(self.values[out][1] - value) > 1e-9:
            i += 1
            out = f"{name}_{i}"
        if out not in self.values:
            self.values[out] = (sp.Symbol(out, real=True), value)
        return self.values[out][0]


def _source(bench, c):
    if c.type == "laser":
        lam = c.p["wavelength_nm"] * 1e-9
        lam = C / (C / lam + c.p["detuning_mhz"] * 1e6)
    elif c.type == "emitter":
        lam = c.p["wavelength_nm"] * 1e-9
    else:
        raise ValueError("A formula needs a laser or a single-photon source as its source")
    g = Graph(bench, lam)
    a = math.radians(c.p["pol_deg"])
    seed = g.node("free", (c.id, "out", ""), c.pos, c.x, Shape.waist(lam, c.p["waist_mm"] * 1e-3), 1e6)  # drops paths below 1e-7
    g.trace()
    return g, seed, [math.cos(a), math.sin(a)]


def _relevant(edges, seed, sinks):
    """Edges on some path from the source to the detector."""
    def reach(start, pairs):
        seen, todo = set(start), list(start)
        while todo:
            a = todo.pop()
            for x, y in pairs:
                if x == a and y not in seen:
                    seen.add(y)
                    todo.append(y)
        return seen
    ahead = reach([seed], [(e.src, e.dst) for e in edges])
    behind = reach(sinks, [(e.dst, e.src) for e in edges])
    return [e for e in edges if e.src in ahead and e.dst in behind]


def _label(node):
    return node.key[0] if isinstance(node.key, tuple) else node.key


def _matrices(g, edges):
    """Each edge as a SymPy 2x2 matrix times its phase factor, plus the symbols used."""
    w = np.array([g.w0])
    elements, phases, factors = _Symbols(), _Symbols(), {}
    out, segment = [], {}
    for e in edges:
        src, dst = g.nodes[e.src], g.nodes[e.dst]
        J = np.array((e.J(w)[0] if callable(e.J) else e.J), complex)
        phase = float(e.path(w)[0]) % (2 * math.pi)
        ends = _label(dst) if dst.kind == "sink" or dst.key == src.key else None
        if e.src not in segment:
            if abs(e.L) > 1e-9 or callable(e.opl) or e.opl:
                part = dst.key[1] if dst.kind == "fiber" else _label(dst)
                sym = phases.get(f"phi_{_label(src) if src.kind != 'fiber' else 'fibre'}_{ends or part}", phase)
                factors[sym] = sp.Symbol(f"z_{sym.name}")  # exp(i phi), so the solve is plain algebra
                segment[e.src] = (factors[sym], phase)
            else:
                segment[e.src] = (sp.S.One, 0.0)
        z, reference = segment[e.src]
        offset = cmath.exp(1j * (phase - reference))
        if abs(offset - 1) > 1e-6:
            z = z * _complex(offset)
        # pull a common magnitude out as a named coefficient
        squared = J.conj().T @ J
        lam = np.linalg.eigvalsh(squared)
        top = lam[-1]
        scale = sp.S.One
        if top > 0 and all(v < 1e-9 * top or abs(v - top) < 1e-9 * top for v in lam) and abs(top - 1) > 1e-9:
            a = math.sqrt(top)
            turned = dst.k is not None and src.k is not None and abs(dst.k @ src.k - 1) > 1e-6
            scale = elements.get(f"{'r' if turned else 't'}_{_label(dst)}", a)
            J = J / a
        out.append((e.src, e.dst, scale * z * sp.Matrix(2, 2, [_complex(v) for v in J.ravel()])))
    return out, elements, phases, factors


def _solve(n, maps, seed, jones):
    x = {seed: sp.Matrix([_real(v) for v in jones])}
    for comp in components(n, [(s, d) for s, d, _ in maps]):
        inside = set(comp)
        loop = [m for m in maps if m[0] in inside and m[1] in inside]
        rhs = {v: x.get(v, sp.zeros(2, 1)) for v in comp}
        for s, d, M in maps:
            if d in inside and s not in inside and s in x:
                rhs[d] = rhs[d] + M * x[s]
        if not loop:
            x[comp[0]] = rhs[comp[0]]
            continue
        if len(comp) > MAX_LOOP:
            raise ValueError("This loop has too many beam segments to solve as a formula")
        unknown = {v: sp.symbols(f"x{v}_0 x{v}_1") for v in comp}
        eqs = []
        for v in comp:
            total = sp.Matrix(unknown[v]) - rhs[v]
            for s, d, M in loop:
                if d == v:
                    total -= M * sp.Matrix(unknown[s])
            eqs += list(total)
        flat = [u for v in comp for u in unknown[v]]
        (answer,) = sp.linsolve(eqs, flat)
        for i, v in enumerate(comp):
            x[v] = sp.Matrix(answer[2 * i:2 * i + 2])
    return x


def _wave(expr, zs):
    """A real Laurent polynomial in z = exp(i phi) written with cosines and sines."""
    if not zs:
        return sp.nsimplify(expr) if expr.is_Integer else sp.expand(expr)
    num, den = sp.fraction(sp.together(sp.expand(expr)))
    top, bottom = sp.Poly(sp.expand(num), *zs), sp.Poly(sp.expand(den), *zs)
    (shift, c), = bottom.terms()  # the denominator of a Laurent polynomial is a single power
    total = sp.S.Zero
    for powers, coeff in top.terms():
        angle = sum((p - q) * phi for p, q, phi in zip(powers, shift, [sp.Symbol(z.name[2:], real=True) for z in zs]))
        value = coeff / c
        re, im = value.as_real_imag()
        total += re * sp.cos(angle) - im * sp.sin(angle)  # imaginary parts cancel between +m and -m
    return sp.simplify(total) if sp.count_ops(total) < 150 else total


def formula(scene, settings, source_id, detector_id):
    bench = Bench(scene, settings.get("mode") or scene.get("mode") or "real")
    source, det = bench.by_id.get(source_id), bench.by_id.get(detector_id)
    if source is None or det is None or det.type not in O.DETECTORS or det.type == "bhd":
        raise ValueError("Choose a source and a detector (not the homodyne detector)")
    g, seed, jones = _source(bench, source)
    sinks = g.sinks(det.id)
    if not sinks:
        raise ValueError("No light from this source reaches this detector")
    maps, elements, phases, factors = _matrices(g, _relevant(g.edges, seed, sinks))
    x = _solve(len(g.nodes), maps, seed, jones)
    G = gram(det, [(g, i) for i in sinks])
    zs = list(factors.values())
    conj = lambda v: sp.conjugate(v).subs({sp.conjugate(z): 1 / z for z in zs}, simultaneous=True)
    v = [a for i in sinks for a in x.get(i, sp.zeros(2, 1))]
    # one common denominator, so that loops give numerator(phases) / denominator(phases)
    parts = [sp.fraction(sp.together(a)) for a in v]
    den = sp.lcm_list([d for _, d in parts]) if parts else sp.S.One
    nums = [sp.cancel(n * den / d) for n, d in parts]
    top = sum((_complex(G[a, b]) * conj(nums[a]) * nums[b] for a in range(len(v)) for b in range(len(v)) if abs(G[a, b]) > 1e-9), sp.S.Zero)
    bottom = den * conj(den)
    out = _wave(top, zs) / _wave(bottom, zs) if den != 1 else _wave(top, zs)
    table = {**elements.values, **phases.values}
    used = {s.name for s in out.free_symbols}
    value = float(sp.N(out.subs({sym: val for sym, val in table.values()})))
    return dict(source=source.id, detector=det.id, intensity=str(out), value=value,
                symbols={name: val for name, (_, val) in table.items() if name in used})
