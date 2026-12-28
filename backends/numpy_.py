"""Standard provider: NumPy. A state is a flat array of 2**bits amplitudes; bit 0 is the most significant."""
import types

import numpy as np

math = types.SimpleNamespace(cos=np.cos, sin=np.sin, exp=np.exp, sqrt=np.sqrt, pi=np.pi, I=1j, number=float, symbol=None)
solve = np.linalg.solve


def matrix(M):
    return np.array(M, complex)


def initial(nbits):
    s = np.zeros(1 << nbits, complex)
    s[0] = 1
    return s


def apply(s, M, targets, controls, nbits):
    """Apply M to the target bits wherever every control bit is 1. Changes s in place and returns it."""
    view = s.reshape((2,) * nbits)[tuple(1 if q in controls else slice(None) for q in range(nbits))]
    axes = [q - sum(c < q for c in controls) for q in targets]
    v = np.moveaxis(view, axes, range(len(targets)))
    v[...] = (M @ v.reshape(len(M), -1)).reshape(v.shape)
    return s


def copy(s):
    return s.copy()


def scale(s, f):
    return s * f


def add(a, b):
    return a + b


def array(s):
    return s
