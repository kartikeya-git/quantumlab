"""SymPy provider: exact amplitudes and symbols. A state is {basis index: non-zero expression}.

Exact arithmetic is far slower than NumPy, so this is for small systems.
"""
import types

import sympy as sp

math = types.SimpleNamespace(cos=sp.cos, sin=sp.sin, exp=sp.exp, sqrt=sp.sqrt, pi=sp.pi, I=sp.I,
                             number=lambda x: sp.Integer(x) if isinstance(x, int) else sp.Rational(repr(float(x))),
                             symbol=lambda name: sp.Symbol(name, real=True))


def _exact(v):
    v = sp.sympify(v)  # only ever numbers and expressions built by our own gate table, never user text
    # constants in the form a + i b, so that equal and opposite phases cancel on their own
    return v if v.free_symbols else sp.expand_complex(v)


def matrix(M):
    return [[_exact(v) for v in row] for row in M]


def conjugate(M):
    return [[sp.conjugate(v) for v in row] for row in M]


def initial(nbits):
    return {0: sp.S.One}


def apply(s, M, targets, controls, nbits):
    cmask = sum(1 << (nbits - 1 - q) for q in controls)
    masks = [1 << (nbits - 1 - q) for q in targets]
    k = len(masks)
    offsets = [sum(m for j, m in enumerate(masks) if i >> (k - 1 - j) & 1) for i in range(1 << k)]
    keep = ~sum(masks)
    out = {}
    for i, a in s.items():
        if i & cmask != cmask:
            out[i] = out.get(i, 0) + a
            continue
        col = sum(1 << (k - 1 - j) for j, m in enumerate(masks) if i & m)
        for row, off in enumerate(offsets):
            v = M[row][col]
            if v != 0:
                j = i & keep | off
                out[j] = out.get(j, 0) + v * a
    return _tidy(out)


def _tidy(s):
    out = {}
    for i, a in s.items():
        a = sp.expand(a)
        if a != 0:
            out[i] = a
    return out


def copy(s):
    return dict(s)


def scale(s, f):
    return _tidy({i: a * f for i, a in s.items()})


def add(a, b):
    out = dict(a)
    for i, v in b.items():
        out[i] = out.get(i, 0) + v
    return _tidy(out)


# ------------------------------------------------------------------ reading a state
def probabilities(s, n, density):
    """{basis index: probability} of the qubits in the computational basis."""
    if density:
        d = 1 << n
        return {i // d: a for i, a in s.items() if i // d == i % d}
    return {i: sp.expand(a * sp.conjugate(a)) for i, a in s.items()}


def density_entries(s, n, density):
    """{(row, column): value} of the density matrix."""
    if density:
        d = 1 << n
        return {(i // d, i % d): a for i, a in s.items()}
    return {(i, j): sp.expand(a * sp.conjugate(b)) for i, a in s.items() for j, b in s.items()}


def reduced(s, q, n, density):
    bit = 1 << (n - 1 - q)
    out = [[sp.S.Zero, sp.S.Zero], [sp.S.Zero, sp.S.Zero]]
    if density:
        for (i, j), a in density_entries(s, n, True).items():
            if i & ~bit == j & ~bit:
                out[bool(i & bit)][bool(j & bit)] += a
    else:
        for i, a in s.items():
            for j in (i, i ^ bit):
                if j in s:
                    out[bool(i & bit)][bool(j & bit)] += a * sp.conjugate(s[j])
    return [[sp.expand(v) for v in row] for row in out]


def expectation(s, paulis, n, density):
    """<P> for [(qubit, 2x2 exact matrix)]."""
    bits = 2 * n if density else n
    t = dict(s)
    for q, M in paulis:
        t = apply(t, M, [q], [], bits)
    if density:
        return sp.expand(sum(probabilities(t, n, True).values(), sp.S.Zero))
    return sp.expand(sum((sp.conjugate(s[i]) * a for i, a in t.items() if i in s), sp.S.Zero))


def show(v):
    """Readable form and number, if it has one, of an exact value."""
    if sp.count_ops(v) < 120:
        v = sp.simplify(v)
    number = None
    if not v.free_symbols:
        number = complex(sp.N(v))
    return str(v), number
