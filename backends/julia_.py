"""Julia provider: states live in a Julia process, this side holds numbered handles to them.

shortcut: full states cross the pipe as text, so circuits stop at 22 qubits; use shared memory if more is needed.
"""
import itertools

import numpy as np

from .numpy_ import math, matrix  # noqa: F401  (gate matrices are built the same way)
from .worker import julia, pack, unpack

_ids, _dead = itertools.count(1), []


class State:
    def __init__(self):
        self.id = next(_ids)

    def __del__(self):
        _dead.append(self.id)  # freed with the next request


def _call(op, **request):
    free = _dead[:]
    del _dead[:len(free)]
    return julia.call(op=op, free=free, **request)


def _new(op, **request):
    s = State()
    _call(op, out=s.id, **request)
    return s


def initial(nbits):
    return _new("initial", n=nbits)


def apply(s, M, targets, controls, nbits):
    # Yao numbers qubits from 1 at the least significant bit, ours from 0 at the most significant.
    _call("apply", s=s.id, M=pack(M), targets=[nbits - q for q in reversed(targets)], controls=[nbits - q for q in controls], n=nbits)
    return s


def copy(s):
    return _new("copy", s=s.id)


def scale(s, f):
    f = complex(f)
    return _new("scale", s=s.id, re=f.real, im=f.imag)


def add(a, b):
    return _new("add", s=a.id, t=b.id)


def array(s):
    return unpack(_call("array", s=s.id))


def solve(A, B):
    try:
        return unpack(_call("solve", A=pack(A), B=pack(np.broadcast_to(B, A.shape[:1] + B.shape[1:]))))
    except ValueError as e:
        if "Singular" in str(e):
            raise np.linalg.LinAlgError("Singular matrix") from None
        raise


def state_metrics(rho):
    """Purity, entropy in bits and, for two qubits, concurrence, from QuantumToolbox.jl."""
    return _call("metrics", rho=pack(rho), n=int(np.log2(len(rho))))
