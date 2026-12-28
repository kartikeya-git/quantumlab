"""Circuits with known answers, and every provider against NumPy."""
import math
import random

import numpy as np
import pytest

import backends
from circuits import run, spec


def circuit(n, *ops, **extra):
    """circuit(2, "h 0", "cx 0 1", "rz(0.3) 1")"""
    out = []
    for op in ops:
        if isinstance(op, dict):
            out.append(op)
            continue
        head, *qubits = op.split()
        name, _, params = head.partition("(")
        out.append(dict(gate=name, qubits=[int(q) for q in qubits], params=[p for p in params.rstrip(")").split(",") if p]))
    return dict(qubits=n, ops=out, **extra)


def go(c, **settings):
    return run.simulate(dict(circuit=c, settings=settings))


def dist(r):
    return {d["bits"]: d["p"] for d in r["distribution"]}


def same(a, b, tol=1e-9):
    assert set(a) == set(b) and all(a[k] == pytest.approx(b[k], abs=tol) for k in a), (a, b)


BELL = circuit(2, "h 0", "cx 0 1")
GHZ3 = circuit(3, "h 0", "cx 0 1", "cx 1 2")
DENSE = ["numpy", "numba", "sympy", "qutip", "deepquantum"]


@pytest.mark.parametrize("engine", DENSE)
def test_bell(engine):
    r = go(BELL, engine=engine, observables=["ZZ", "XX", "YY", "ZI"], shots=1000, seed=3)
    same(dist(r), {"00": 0.5, "11": 0.5})
    assert r["expectations"] == pytest.approx([1, 1, -1, 0], abs=1e-9)
    assert sum(r["shots"].values()) == 1000 and set(r["shots"]) == {"00", "11"}
    assert [v["basis"] for v in r["statevector"]] == ["00", "11"]
    assert np.abs(np.array(r["bloch"])).max() < 1e-9  # each qubit alone is completely mixed


TELEPORT = circuit(3, "ry(1.1) 0", "rz(0.7) 0", "h 1", "cx 1 2", "cx 0 1", "h 0",
                   {"gate": "measure", "qubits": [0], "bit": 0}, {"gate": "measure", "qubits": [1], "bit": 1},
                   {"gate": "x", "qubits": [2], "if": {"bit": 1, "value": 1}}, {"gate": "z", "qubits": [2], "if": {"bit": 0, "value": 1}})


@pytest.mark.parametrize("engine", DENSE)
def test_teleportation(engine):
    r = go(TELEPORT, engine=engine)
    want = [math.sin(1.1) * math.cos(0.7), math.sin(1.1) * math.sin(0.7), math.cos(1.1)]
    assert r["bloch"][2] == pytest.approx(want, abs=1e-9)
    same(dist(r), {k: 0.25 for k in ("00", "01", "10", "11")})


def test_grover_finds_the_marked_item():
    mark = "ccz 0 1 2"
    diffuse = [f"h {q}" for q in range(3)] + [f"x {q}" for q in range(3)] + [mark] + [f"x {q}" for q in range(3)] + [f"h {q}" for q in range(3)]
    r = go(circuit(3, "h 0", "h 1", "h 2", mark, *diffuse, mark, *diffuse))
    assert dist(r)["111"] == pytest.approx(math.sin(5 * math.asin(1 / math.sqrt(8))) ** 2, abs=1e-9)


def test_exact_results_and_symbols():
    r = go(BELL, bundle="exact")
    assert r["engine"] == "sympy" and r["statevector"][0]["exact"] == "sqrt(2)/2"
    r = go(circuit(1, "ry(theta) 0"), engine="sympy")
    assert r["distribution"][0]["p"] is None and "theta" in r["distribution"][0]["exact"]
    assert r["bloch_exact"][0][2] == "cos(theta)"
    with pytest.raises(ValueError, match="theta has no value"):
        go(circuit(1, "ry(theta) 0"))
    assert dist(go(circuit(1, "ry(theta) 0", values={"theta": "pi/3"})))["1"] == pytest.approx(0.25)


def random_circuit(n, length, seed, noisy=False):
    rng = random.Random(seed)
    ops = []
    for _ in range(length):
        name = rng.choice([g for g, v in spec.GATES.items() if v[0] + v[1] <= n])
        nc, nt, np_, _ = spec.GATES[name]
        ops.append(dict(gate=name, qubits=rng.sample(range(n), nc + nt), params=[rng.uniform(-3, 3) for _ in range(np_)]))
        if noisy and rng.random() < 0.3:
            ops.append(dict(gate=rng.choice(list(spec.NOISE)), qubits=[rng.randrange(n)], params=[rng.uniform(0, 0.3)]))
    return dict(qubits=n, ops=ops)


def vector(r):
    v = np.zeros(1 << r["qubits"], complex)
    for a in r["statevector"]:
        v[int(a["basis"], 2)] = a["re"] + 1j * a["im"]
    return v


@pytest.mark.parametrize("engine", ["numba", "qutip", "deepquantum"])
def test_provider_matches_numpy_on_random_circuits(engine):
    for seed in range(3):
        c = random_circuit(5, 40, seed)
        assert np.abs(vector(go(c, engine=engine)) - vector(go(c, engine="numpy"))).max() < 1e-9
        c = random_circuit(3, 20, seed, noisy=True)
        a, b = (np.array(go(c, engine=e)["density_matrix"]["re"]) for e in (engine, "numpy"))
        assert np.abs(a - b).max() < 1e-9


def test_sympy_matches_numpy():
    c = circuit(3, "h 0", "t 0", "cx 0 1", "ry(0.4) 2", "cp(pi/3) 1 2", "sx 1", "ccx 0 1 2", "swap 0 2")
    assert np.abs(vector(go(c, engine="sympy")) - vector(go(c))).max() < 1e-12


def test_noise_and_real_ideal():
    noisy = circuit(1, "x 0", "bit_flip(0.1) 0", {"gate": "measure", "qubits": [0]})
    for engine in ("numpy", "sympy"):
        same(dist(go(noisy, engine=engine)), {"1": 0.9, "0": 0.1})
    same(dist(go(noisy, mode="ideal")), {"1": 1.0})
    same(dist(go(noisy, noise=dict(readout=0.2))), {"1": 0.9 * 0.8 + 0.1 * 0.2, "0": 0.1 * 0.8 + 0.9 * 0.2})
    # depolarising error p leaves <Z> scaled by 1 - 4p/3; T1 decay leaves exp(-t/T1) of the excited state
    z = go(circuit(1, "x 0"), noise=dict(p1=0.03), observables=["Z"])["expectations"][0]
    assert z == pytest.approx(-(1 - 4 * 0.03 / 3))
    r = go(circuit(1, "x 0"), noise=dict(t1_us=100, gate1_ns=50_000))
    assert dist(r)["1"] == pytest.approx(math.exp(-0.5))
    assert go(BELL, noise=dict(p2=0.05))["density"] and not go(BELL, noise=dict(p2=0.05), mode="ideal")["density"]


def test_mid_circuit_readout_error_and_reset():
    c = circuit(2, "x 0", {"gate": "measure", "qubits": [0], "bit": 0}, {"gate": "x", "qubits": [1], "if": {"bit": 0, "value": 1}},
                {"gate": "reset", "qubits": [0]}, {"gate": "measure", "qubits": [0], "bit": 1}, {"gate": "measure", "qubits": [1], "bit": 2})
    same(dist(go(c)), {"101": 1.0})
    r = dist(go(c, noise=dict(readout=0.1)))
    assert sum(r.values()) == pytest.approx(1)
    assert r["101"] == pytest.approx(0.9 * 0.9 * 0.9)  # first bit right, second right, third right


def test_stim_and_quimb_agree_with_numpy():
    clifford = circuit(4, "h 0", "s 0", "cx 0 1", "cz 1 2", "sx 2", "swap 2 3", "rz(pi/2) 3", "ry(pi/2) 1", "cy 3 0", "sdg 1")
    exact = dist(go(clifford))
    for engine in ("stim", "quimb"):
        r = go(clifford, engine=engine, shots=20000, seed=5)
        assert set(dist(r)) <= set(exact)
        assert all(abs(dist(r).get(k, 0) - p) < 0.02 for k, p in exact.items())
    same(dist(go(TELEPORT)), dist(go(TELEPORT)))
    feedback = circuit(2, "h 0", {"gate": "measure", "qubits": [0], "bit": 0}, {"gate": "x", "qubits": [1], "if": {"bit": 0, "value": 0}},
                       {"gate": "measure", "qubits": [1], "bit": 1})
    assert set(go(feedback, engine="stim", shots=500)["shots"]) == set(dist(go(feedback))) == {"01", "10"}
    with pytest.raises(ValueError, match="Clifford"):
        go(circuit(1, "t 0"), engine="stim")


def test_large_circuits_go_to_the_right_provider():
    ghz = circuit(100, "h 0", *[f"cx {q} {q + 1}" for q in range(99)])
    with pytest.raises(ValueError, match="Fast bundle"):
        go(ghz)
    r = go(ghz, bundle="fast", shots=400, verify=True)
    assert r["engine"] == "stim" and set(r["shots"]) == {"0" * 100, "1" * 100}
    assert r["verify"]["engine"] == "quimb" and r["verify"]["max_difference"] < 0.2
    chain = circuit(40, "ry(0.3) 0", *[f"cx {q} {q + 1}" for q in range(39)])
    r = go(chain, bundle="fast", shots=2000, observables=["Z" + "I" * 38 + "Z"])
    assert r["engine"] == "quimb" and set(r["shots"]) == {"0" * 40, "1" * 40}
    assert dist(r)["1" * 40] == pytest.approx(math.sin(0.15) ** 2, abs=0.02)
    assert r["expectations"][0] == pytest.approx(1, abs=1e-6)


def test_verify_switch():
    for engine, other in (("numpy", "qutip"), ("numba", "numpy"), ("sympy", "numpy")):
        v = go(GHZ3, engine=engine, verify=True)["verify"]
        assert v["engine"] == other and v["max_difference"] < 1e-12


def test_openqasm_round_trip():
    text = spec.to_qasm(spec.build(TELEPORT))
    again = spec.from_qasm(text)
    same(dist(go(again)), dist(go(TELEPORT)))
    r = run.simulate(dict(qasm='OPENQASM 2.0; include "qelib1.inc"; qreg q[2]; creg c[2]; h q; cz q[0],q[1]; u1(pi/2) q[1]; measure q -> c;'))
    same(dist(r), {k: 0.25 for k in ("00", "01", "10", "11")})


@pytest.mark.parametrize("bad", [
    dict(qubits=0, ops=[]), dict(qubits=2, ops=[dict(gate="nope", qubits=[0])]), dict(qubits=2, ops=[dict(gate="cx", qubits=[0, 0])]),
    dict(qubits=1, ops=[dict(gate="x", qubits=[3])]), dict(qubits=1, ops=[dict(gate="rz", qubits=[0])]),
    dict(qubits=1, ops=[dict(gate="unitary", qubits=[0], matrix=[[1, 1], [0, 1]])]),
    dict(qubits=1, ops=[dict(gate="bit_flip", qubits=[0], params=[2])]),
])
def test_broken_circuits_are_refused(bad):
    with pytest.raises(ValueError):
        go(bad)


@pytest.mark.parametrize("text", ["__import__('os').system('echo hi')", "open('x','w')", "(1).__class__", "9**9**9", "2**100000", "x if 1 else 2", "[1]*10**8", "1/0", "a" * 500, "exp(exp(100))", "1/exp(exp(100))", "sin(exp(1000))", "exp(exp(exp(100*theta)))"])
def test_expressions_cannot_run_code(text):
    for engine in ("numpy", "sympy"):
        with pytest.raises(ValueError):
            go(circuit(1, {"gate": "rz", "qubits": [0], "params": [text]}), engine=engine)


def test_many_shots_from_a_matrix_product_state():
    c = circuit(5, "ry(1.0) 0", "cx 0 4", "ry(0.6) 2", "cx 2 1", "h 3")
    exact = dist(go(c))
    r = go(c, engine="quimb", shots=100_000, seed=2)
    assert sum(r["shots"].values()) == 100_000
    assert all(abs(dist(r).get(k, 0) - p) < 0.01 for k, p in exact.items()) and set(dist(r)) <= set(exact)


def test_oversized_input_is_refused():
    with pytest.raises(ValueError, match="too long"):
        spec.from_qasm("qreg q[1]; " + "a" * 5000 + ")")
    with pytest.raises(ValueError, match="Too many shots"):
        go(circuit(2000, "h 0"), bundle="fast", shots=1_000_000)
