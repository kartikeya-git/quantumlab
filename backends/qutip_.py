"""QuTiP provider: the state is a Qobj ket and every gate a Qobj operator. Mainly a second opinion."""
import qutip as qt

from .numpy_ import math, matrix  # noqa: F401  (gate matrices are built the same way)


def initial(nbits):
    return qt.tensor([qt.basis(2, 0)] * nbits)


def apply(s, M, targets, controls, nbits):
    k, dim = len(controls), 1 << (len(controls) + len(targets))
    full = [[1 if i == j else 0 for j in range(dim)] for i in range(dim)]
    start = dim - len(M)  # the block where every control is 1
    for i in range(len(M)):
        for j in range(len(M)):
            full[start + i][start + j] = M[i][j]
    where = list(controls) + list(targets)
    op = qt.Qobj(full, dims=[[2] * (k + len(targets))] * 2)
    rest = [q for q in range(nbits) if q not in where]
    if rest:
        op = qt.tensor(op, *[qt.qeye(2)] * len(rest))
    order = where + rest  # tensor factor i of op belongs to qubit order[i]
    op = op.permute([order.index(q) for q in range(nbits)])
    return op * s


def copy(s):
    return s.copy()


def scale(s, f):
    return s * f


def add(a, b):
    return a + b


def array(s):
    return s.full().ravel()
