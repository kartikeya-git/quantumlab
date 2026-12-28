"""The photon-statistics core against textbook results and The Walrus."""
import math

import numpy as np
import pytest

from engine.fock import State, all_click, loop_hafnian, permanent, photon_numbers, product

rng = np.random.default_rng(1)


def crandom(*shape):
    return rng.normal(size=shape) + 1j * rng.normal(size=shape)


def unitary(n):
    return np.linalg.qr(crandom(n, n))[0]


def see(U, out, eta=1.0):
    """Detector at output `out` of a lossless interferometer U."""
    row = U[out]
    return eta * np.outer(row.conj(), row)


def squeezed(rs):
    return dict(N=np.diag(np.sinh(rs) ** 2), K=np.diag(np.sinh(rs) * np.cosh(rs)))


def test_permanent_and_hafnian_against_the_walrus():
    tw = pytest.importorskip("thewalrus")
    A = crandom(6, 6)
    assert permanent(A) == pytest.approx(tw.perm(A), rel=1e-10)
    S = A + A.T
    assert loop_hafnian(S) == pytest.approx(tw.hafnian(S), rel=1e-10)
    loops = crandom(6)
    B = S.copy()
    np.fill_diagonal(B, loops)
    assert loop_hafnian(S, loops) == pytest.approx(tw.hafnian(B, loop=True), rel=1e-10)


def test_thermal_and_coherent_light():
    n, eta = 0.7, 0.4
    M = np.array([[eta]], complex)
    assert State(N=[[n]]).no_click(M).real == pytest.approx(1 / (1 + eta * n))
    alpha = 0.3 + 0.5j
    assert State(mu=[alpha]).no_click(M).real == pytest.approx(math.exp(-eta * abs(alpha) ** 2))
    p = photon_numbers(State(mu=[alpha]), [np.eye(1)], nmax=24)
    mean = abs(alpha) ** 2
    assert p[:5] == pytest.approx([math.exp(-mean) * mean**k / math.factorial(k) for k in range(5)], abs=1e-12)


def test_two_mode_squeezed_vacuum_counts_pairs():
    r = 0.8
    N = np.eye(2) * math.sinh(r) ** 2
    K = np.array([[0, 1], [1, 0]]) * math.sinh(r) * math.cosh(r)
    one = np.diag([1.0, 0]).astype(complex)
    two = np.diag([0, 1.0]).astype(complex)
    p = photon_numbers(State(N=N, K=K), [one, two], nmax=40, radius=0.9)
    want = [math.tanh(r) ** (2 * n) / math.cosh(r) ** 2 for n in range(5)]
    assert np.diag(p)[:5] == pytest.approx(want, rel=1e-8)
    assert p.sum() - np.trace(p) < 1e-8  # never a lone photon


def test_marginal_g2_of_k_schmidt_modes_is_one_plus_one_over_k():
    for k in (1, 2, 5):
        r = 1e-2
        state = State(N=np.eye(k) * math.sinh(r) ** 2)  # one arm of k equal two-mode squeezers: thermal
        half = np.eye(k) * 0.5
        both = all_click(state, [half, half])
        single = all_click(state, [half])
        assert both / single**2 == pytest.approx(1 + 1 / k, rel=1e-3)


def test_squeezed_vacuum_with_loss():
    r, eta = 1.1, 0.3
    got = State(**squeezed(np.array([r]))).no_click(np.array([[eta]], complex)).real
    assert got == pytest.approx(1 / math.sqrt(math.cosh(r) ** 2 - (1 - eta) ** 2 * math.sinh(r) ** 2))


def test_random_gaussian_interferometer_against_the_walrus():
    tw = pytest.importorskip("thewalrus")
    from thewalrus.quantum import density_matrix_element
    from thewalrus.symplectic import interferometer, squeezing, expand
    r = np.array([0.4, 0.7, 0.2])
    U = unitary(3)
    S = np.eye(6)
    for i, x in enumerate(r):
        S = expand(squeezing(x, 0), i, 3) @ S
    S = interferometer(U) @ S
    cov = S @ S.T  # hbar = 2
    state = State(**squeezed(r))
    for pattern in [(0, 0, 0), (1, 1, 0), (2, 0, 0), (1, 1, 2)]:
        want = density_matrix_element(np.zeros(6), cov, list(pattern), list(pattern)).real
        p = photon_numbers(state, [see(U, i) for i in range(3)], nmax=14, radius=0.7)
        assert p[pattern] == pytest.approx(want, rel=2e-4)


def test_photon_number_states_are_permanents():
    U = unitary(4)
    state = State(*product([(1, [(1.0, [(1.0, (1,))])]) for _ in range(3)] + [(1, [(1.0, [(1.0, (0,))])])]))
    p = photon_numbers(state, [see(U, i) for i in range(4)], nmax=4)
    want = abs(permanent(U[np.ix_([0, 1, 3], [0, 1, 2])])) ** 2
    assert p[1, 1, 0, 1] == pytest.approx(want, rel=1e-9)
    assert p.sum() == pytest.approx(1)


def test_hong_ou_mandel():
    bs = np.array([[1, 1], [1, -1]]) / math.sqrt(2)
    both = State(2, [(1.0, [(1.0, (1, 1))])])
    assert all_click(both, [see(bs, 0), see(bs, 1)]) < 1e-12


def test_photons_interfering_with_laser_and_squeezed_light():
    """Against a brute-force calculation in a truncated Fock basis."""
    qt = pytest.importorskip("qutip")
    size = 22
    alpha, r, theta = 0.5 * np.exp(0.4j), 0.35, 0.6
    U = np.array([[math.cos(theta), 1j * math.sin(theta)], [1j * math.sin(theta), math.cos(theta)]])
    a, b = qt.tensor(qt.destroy(size), qt.qeye(size)), qt.tensor(qt.qeye(size), qt.destroy(size))
    for gauss, kets in ((State(1, [(1.0, [(1.0, (2,))])], mu=[alpha]), (qt.basis(size, 2), qt.coherent(size, alpha))),
                        (State(1, [(1.0, [(1.0, (1,))])], **squeezed(np.array([r]))), (qt.basis(size, 1), qt.squeeze(size, -r) * qt.basis(size, 0)))):
        psi = qt.tensor(*kets)
        for eta in (1.0, 0.6):
            M = see(U, 0, eta)
            c = U[0, 0] * a + U[0, 1] * b
            n = c.dag() * c
            # :exp(-eta n): = (1 - eta)^n
            values, vectors = n.eigenstates()
            want = sum((1 - eta) ** max(v, 0) * abs(vec.overlap(psi)) ** 2 for v, vec in zip(np.round(values).astype(int), vectors))
            assert gauss.no_click(M).real == pytest.approx(want, rel=1e-6)


def test_mean_counts():
    U = unitary(2)
    state = State(1, [(1.0, [(1.0, (3,))])], mu=[0.7j])
    M = see(U, 0)
    want = 3 * abs(U[0, 0]) ** 2 + 0.49 * abs(U[0, 1]) ** 2
    p = photon_numbers(state, [M], nmax=24)
    assert (p * np.arange(24)).sum() == pytest.approx(want)
    assert np.sum(M * state.mean_matrix()).real == pytest.approx(want)
