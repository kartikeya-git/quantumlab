"""The Julia bundle must give the standard bundle's answers. Skipped until setup_extras.py julia has run."""
import numpy as np
import pytest

import backends
import engine
from backends.worker import ready
from circuits.run import simulate
from presets import PRESETS

pytestmark = pytest.mark.skipif(not ready("julia"), reason="Julia is not set up: setup_extras.py julia")


def test_gates_of_every_shape_match_numpy():
    J, N = backends.load("julia"), backends.load("numpy")
    rng = np.random.default_rng(1)
    a, s = N.initial(4), J.initial(4)
    for _ in range(30):
        q = [int(v) for v in rng.permutation(4)]
        nt, nc = int(rng.integers(1, 3)), int(rng.integers(0, 3))
        M = rng.normal(size=(2**nt, 2**nt)) + 1j * rng.normal(size=(2**nt, 2**nt))  # not unitary on purpose
        M /= np.linalg.norm(M, 2)
        a, s = N.apply(a, M, q[:nt], q[nt:nt + nc], 4), J.apply(s, M, q[:nt], q[nt:nt + nc], 4)
    assert np.abs(J.array(s) - a).max() < 1e-12
    both = J.add(J.copy(s), J.scale(s, 0.5j))
    assert np.abs(J.array(both) - (1 + 0.5j) * a).max() < 1e-12


def test_noisy_circuit_with_a_measurement():
    ops = [dict(gate="h", qubits=[0]), dict(gate="cx", qubits=[0, 1]), dict(gate="swap", qubits=[1, 2]),
           dict(gate="measure", qubits=[2], bit=0), {"gate": "x", "qubits": [0], "if": dict(bits=[0], value=1)}]
    out = simulate(dict(circuit=dict(qubits=3, ops=ops), settings=dict(bundle="julia", verify=True, noise=dict(p1=0.01, t1_us=50, t2_us=30))))
    assert out["engine"] == "julia" and out["verify"]["max_difference"] < 1e-12


@pytest.mark.parametrize("name", ["cavity", "bell", "squeezing"])
def test_bench(name):
    p = next(p for p in PRESETS if p["id"] == name)
    a = engine.simulate(p["scene"], p["settings"])
    b = engine.simulate(p["scene"], dict(p["settings"], bundle="julia"))
    assert b["computed_by"]["solve"] == "julia" and engine._difference(a, b) < 1e-9


def test_state_second_opinion():
    from engine.states import state

    p = next(p for p in PRESETS if p["id"] == "bell")
    out = state(dict(scene=p["scene"], settings=dict(p["settings"], bundle="julia"), kind="polarisation",
                     detectors=["dA", "dB"], without_polarisers=True))
    other = out["second_opinion"]
    assert other["purity"] == pytest.approx(out["purity"], abs=1e-9)
    assert other["concurrence"] == pytest.approx(out["concurrence"], abs=1e-6)
