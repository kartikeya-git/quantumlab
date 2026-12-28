"""Click statistics of any mixture of Gaussian and photon-number light.

Source modes are a_F (photon-number states) and a_G (Gaussian states). A detector sees
M[m, n] = eta * integral y_m*(t) y_n(t) dt, with y_m the wavefunction source mode m produces there.
Everything follows from

    G(M) = < : exp(-a+ M a) : >  =  probability of no photon counted through M.

Gaussian part (mean mu, augmented covariance gamma = <: z z+ :>, z = (a, a*)):
    exp(-1/2 mu+ Mt (1 + gamma Mt)^-1 mu) / sqrt(det(1 + gamma Mt)),    Mt = diag(M, M^T)
Photon-number part: <n| :exp(-a+ M a): |m> is a permanent of 1 - M. When both kinds interfere,
it becomes a loop hafnian (Gaussian integral of the generating function).

M need not be Hermitian: complex multiples give photon-number counting.
"""
import itertools
import math

import numpy as np
from numba import njit

MAX_HAFNIAN = 22  # rows of a loop hafnian: 2^22 terms
MAX_PERMANENT = 20


@njit(cache=True)
def _permanent(A):
    n = A.shape[0]
    if n == 0:
        return 1.0 + 0j
    # Glynn's formula with Gray-code order
    row = np.zeros(n, np.complex128)
    for j in range(n):
        for i in range(n):
            row[i] += A[i, j]
    delta = np.ones(n)
    total = 0j
    sign = 1.0
    for k in range(1 << (n - 1)):
        p = 1.0 + 0j
        for i in range(n):
            p *= row[i]
        total += sign * p
        if k + 1 < (1 << (n - 1)):
            j = 1
            while not ((k + 1) >> (j - 1)) & 1:
                j += 1
            for i in range(n):
                row[i] -= 2 * delta[j] * A[i, j]
            delta[j] = -delta[j]
            sign = -sign
    return total / (1 << (n - 1))


@njit(cache=True)
def _loop_hafnian(A, loops):
    """Sum over all ways to split the rows into pairs A[i, j] and singles loops[i]."""
    n = A.shape[0]
    f = np.zeros(1 << n, np.complex128)
    f[0] = 1
    for mask in range(1, 1 << n):
        i = 0
        while not (mask >> i) & 1:
            i += 1
        rest = mask ^ (1 << i)
        v = loops[i] * f[rest]
        left = rest
        j = 0
        while left:
            if left & 1:
                v += A[i, j] * f[rest ^ (1 << j)]
            left >>= 1
            j += 1
        f[mask] = v
    return f[-1]


def permanent(A):
    A = np.asarray(A, complex)
    if len(A) > MAX_PERMANENT:
        raise ValueError(f"Too many photons for an exact calculation (limit {MAX_PERMANENT})")
    return complex(_permanent(np.ascontiguousarray(A)))


def loop_hafnian(A, loops=None):
    A = np.asarray(A, complex)
    if len(A) > MAX_HAFNIAN:
        raise ValueError("Too many photons interfering with squeezed or laser light for an exact calculation")
    loops = np.zeros(len(A), complex) if loops is None else np.asarray(loops, complex)
    return complex(_loop_hafnian(np.ascontiguousarray(A), np.ascontiguousarray(loops)))


class State:
    """Source light: a mixture of photon-number superpositions, times one Gaussian state.

    branches: [(probability, [(amplitude, photons per Fock mode), ...]), ...]
    N[i, j] = <a_j+ a_i>, K[i, j] = <a_i a_j> (both normally ordered, mean removed), mu = <a_i>.
    """

    def __init__(self, fock=0, branches=None, N=None, K=None, mu=None):
        self.nf = fock
        self.branches = branches if branches is not None else [(1.0, [(1.0, (0,) * fock)])]
        ng = len(mu) if mu is not None else (0 if N is None else len(N))
        self.ng = ng
        self.mu = np.zeros(ng, complex) if mu is None else np.asarray(mu, complex)
        self.N = np.zeros((ng, ng), complex) if N is None else np.asarray(N, complex)
        self.K = np.zeros((ng, ng), complex) if K is None else np.asarray(K, complex)
        self.gamma = np.block([[self.N, self.K], [self.K.conj(), self.N.conj()]])
        self.z = np.concatenate([self.mu, self.mu.conj()])

    def mean_matrix(self):
        """<a_i+ a_j> over all modes, Fock first: tr(M.T * this) is the mean count through M."""
        n = self.nf + self.ng
        out = np.zeros((n, n), complex)
        for p, terms in self.branches:
            for cj, nj in terms:
                for ck, nk in terms:
                    for a in range(self.nf):
                        for b in range(self.nf):
                            if not nk[b]:
                                continue
                            got = list(nk)
                            got[b] -= 1
                            got[a] += 1
                            if tuple(got) == tuple(nj):
                                out[a, b] += p * np.conj(cj) * ck * math.sqrt(nk[b] * (got[a]))
        out[self.nf:, self.nf:] = self.N.T + np.outer(self.mu.conj(), self.mu)
        return out

    # ---- generating function
    def log_gaussian(self, M):
        """ln of the Gaussian factor, and what the photon-number part needs from it."""
        if not self.ng:
            return 0j, None, None
        G = M[self.nf:, self.nf:]
        Mt = np.zeros((2 * self.ng,) * 2, complex)
        Mt[:self.ng, :self.ng], Mt[self.ng:, self.ng:] = G, G.T
        X = self.gamma @ Mt
        out = -0.5 * _logdet1p(X, G)
        if np.any(self.z):
            out -= 0.5 * (self.z.conj() @ Mt @ np.linalg.solve(np.eye(len(X)) + X, self.z))
        return out, X, Mt

    def no_click(self, M):
        """G(M)."""
        log, X, _ = self.log_gaussian(M)
        base = np.exp(log)
        if not self.nf:
            return complex(base * sum(p for p, _ in self.branches))
        F = self.nf
        T = np.eye(F) - M[:F, :F]
        coupled = self.ng and (np.abs(M[:F, F:]).max() > 1e-14 or np.abs(M[F:, :F]).max() > 1e-14)
        if coupled:
            g = self.ng
            P = np.block([[np.zeros((g, g)), np.eye(g)], [np.eye(g), np.zeros((g, g))]])
            sigma = self.gamma @ P
            R = np.linalg.inv(np.eye(2 * g) + X)
            L = np.zeros((2 * g, 2 * F), complex)
            L[:g, :F], L[g:, F:] = M[:F, F:].T, M[F:, :F]
            # P @ z = z*, so that z^T is the row the linear terms multiply
            RS = R @ sigma
            A = L.T @ RS @ L
            A[:F, F:] += T
            A[F:, :F] += T.T
            loops = -L.T @ R @ self.z
        total = 0j
        for p, terms in self.branches:
            for cj, nj in terms:
                for ck, nk in terms:
                    if not coupled and sum(nj) != sum(nk):
                        continue
                    rows, cols = _repeat(nj), _repeat(nk)
                    norm = math.sqrt(math.prod(map(math.factorial, nj)) * math.prod(map(math.factorial, nk)))
                    if coupled:
                        at = np.array(rows + [F + c for c in cols], int)
                        value = loop_hafnian(A[np.ix_(at, at)], loops[at])
                    else:
                        value = permanent(T[np.ix_(rows, cols)])
                    total += p * np.conj(cj) * ck * value / norm
        return complex(base * total)


def _logdet1p(X, G):
    """ln det(1 + X) on the branch that is 0 at X = 0, accurate also when X is tiny (rare events)."""
    size = np.linalg.norm(X)
    if size < 0.3:  # the series keeps full relative precision
        total, power = np.trace(X), X
        for k in range(2, 40):
            power = power @ X
            term = np.trace(power) / k
            total += -term if k % 2 == 0 else term
            if size**k / k < 1e-17 * abs(total) + 1e-300:
                break
        return total
    if np.abs(G - G.conj().T).max() <= 1e-12 * np.abs(G).max():
        sign, logabs = np.linalg.slogdet(np.eye(len(X)) + X)
        return logabs + np.log(sign)
    return np.log1p(np.linalg.eigvals(X)).sum()


def _repeat(n):
    return [i for i, k in enumerate(n) for _ in range(k)]


def product(groups):
    """Join independent photon-number sources: each is (modes, [(probability, terms)])."""
    nf = sum(m for m, _ in groups)
    branches = []
    for combo in itertools.product(*(b for _, b in groups)):
        p = math.prod(q for q, _ in combo)
        terms = [(1.0, ())]
        for _, part in combo:
            terms = [(a * c, n + tuple(m)) for a, n in terms for c, m in part]
        branches.append((p, terms))
    return nf, branches


# ---------------------------------------------------------------- what detectors report
def all_click(state, Ms, dark=None):
    """Probability that every one of these detectors clicks. dark: chance of a false click each."""
    dark = dark or [0.0] * len(Ms)
    total = 0.0
    for r in range(len(Ms) + 1):
        for off in itertools.combinations(range(len(Ms)), r):
            keep = math.prod(1 - dark[i] for i in off)
            g = state.no_click(sum((Ms[i] for i in off), np.zeros_like(Ms[0]))).real if off else 1.0
            # 1 - G is formed directly so that rare events survive the alternating sum
            total += (-1) ** (r + 1) * (1 - keep * g) if off else 0.0
    return min(max(total, 0.0), 1.0)


def photon_numbers(state, Ms, nmax=32, radius=1.0):
    """Joint probability of counting n1, n2, ... photons at number-resolving detectors (each < nmax)."""
    z = radius * np.exp(2j * np.pi * np.arange(nmax) / nmax)
    values = np.zeros((nmax,) * len(Ms), complex)
    for at in itertools.product(range(nmax), repeat=len(Ms)):
        values[at] = state.no_click(sum((1 - z[i]) * M for i, M in zip(at, Ms)))
    p = np.fft.fftn(values).real / values.size
    scale = radius ** -np.arange(nmax)
    for axis in range(len(Ms)):
        p = p * scale.reshape([-1 if a == axis else 1 for a in range(len(Ms))])
    return np.clip(p, 0, None)
