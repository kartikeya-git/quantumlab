"""Numba provider: the same jobs as NumPy, with compiled loops spread over the processor's cores."""
import threading

import numba as nb
import numpy as np

from .numpy_ import add, array, copy, initial, math, matrix, scale  # noqa: F401  (shared interface)

_lock = threading.Lock()  # numba's default thread pool is not safe to enter from two requests at once


@nb.njit(cache=True)
def _eliminate(a, x):
    """Gaussian elimination with row pivoting, in place. False if the matrix is singular."""
    m, c = x.shape
    for k in range(m):
        p = k
        for i in range(k + 1, m):
            if abs(a[i, k]) > abs(a[p, k]):
                p = i
        if a[p, k] == 0:
            return False
        if p != k:
            for j in range(m):
                a[k, j], a[p, j] = a[p, j], a[k, j]
            for j in range(c):
                x[k, j], x[p, j] = x[p, j], x[k, j]
        for i in range(k + 1, m):
            f = a[i, k] / a[k, k]
            if f != 0:
                for j in range(k + 1, m):
                    a[i, j] -= f * a[k, j]
                for j in range(c):
                    x[i, j] -= f * x[k, j]
    for k in range(m - 1, -1, -1):
        for j in range(c):
            s = x[k, j]
            for i in range(k + 1, m):
                s -= a[k, i] * x[i, j]
            x[k, j] = s / a[k, k]
    return True


@nb.njit(cache=True)
def _solve_serial(A, X):
    ok = True
    for w in range(A.shape[0]):
        ok &= _eliminate(A[w], X[w])
    return ok


@nb.njit(cache=True, parallel=True)
def _solve_parallel(A, X):
    bad = 0
    for w in nb.prange(A.shape[0]):
        if not _eliminate(A[w], X[w]):
            bad += 1
    return bad == 0


def solve(A, B):
    a = np.array(A, complex, order="C")  # copies: elimination works in place
    x = np.array(np.broadcast_to(B, a.shape[:1] + B.shape[1:]), complex, order="C")
    if a.shape[0] * a.shape[1] ** 3 < 200_000:  # too small to be worth starting threads
        ok = _solve_serial(a, x)
    else:
        with _lock:
            ok = _solve_parallel(a, x)
    if not ok:
        raise np.linalg.LinAlgError("Singular matrix")
    return x


@nb.njit(cache=True, parallel=True)
def _apply(s, M, masks, ordered, cmask):
    k = masks.size
    dim = 1 << k
    offsets = np.zeros(dim, np.int64)
    for i in range(dim):
        for j in range(k):
            if (i >> (k - 1 - j)) & 1:
                offsets[i] |= masks[j]
    groups = s.size >> k
    chunks = min(groups, 256)
    for c in nb.prange(chunks):
        v = np.empty(dim, np.complex128)
        for g in range(c * groups // chunks, (c + 1) * groups // chunks):
            base = g
            for m in ordered:  # open a zero bit at each target position
                base = ((base & ~(m - 1)) << 1) | (base & (m - 1))
            if base & cmask != cmask:
                continue
            if dim == 2:
                i, j = base, base | offsets[1]
                a, b = s[i], s[j]
                s[i] = M[0, 0] * a + M[0, 1] * b
                s[j] = M[1, 0] * a + M[1, 1] * b
                continue
            for i in range(dim):
                v[i] = s[base | offsets[i]]
            for i in range(dim):
                total = 0j
                for j in range(dim):
                    total += M[i, j] * v[j]
                s[base | offsets[i]] = total


def apply(s, M, targets, controls, nbits):
    masks = np.array([1 << (nbits - 1 - q) for q in targets], np.int64)
    cmask = sum(1 << (nbits - 1 - q) for q in controls)
    with _lock:
        _apply(s, np.ascontiguousarray(M, complex), masks, np.sort(masks), cmask)
    return s
