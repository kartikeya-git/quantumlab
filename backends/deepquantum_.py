"""DeepQuantum provider (PyTorch). The first use takes a while because the library is large."""
import torch
from deepquantum.qmath import evolve_state

from .numpy_ import math, matrix  # noqa: F401  (gate matrices are built the same way)


def initial(nbits):
    s = torch.zeros((1,) + (2,) * nbits, dtype=torch.complex128)
    s.view(-1)[0] = 1
    return s


def apply(s, M, targets, controls, nbits):
    U = torch.tensor(M, dtype=torch.complex128)
    if controls:  # the full controlled matrix, identity unless every control is 1
        dim = len(U) << len(controls)
        full = torch.eye(dim, dtype=torch.complex128)
        full[dim - len(U):, dim - len(U):] = U
        U = full
    return evolve_state(s, U, nbits, list(controls) + list(targets)).contiguous()


def copy(s):
    return s.clone()


def scale(s, f):
    return s * f


def add(a, b):
    return a + b


def array(s):
    return s.reshape(-1).numpy()
