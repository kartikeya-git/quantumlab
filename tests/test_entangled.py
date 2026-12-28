"""Entangled states on real benches: ideal sources, states made with optics, feed-forward."""
import copy
import itertools
import math

import numpy as np
import pytest

import engine
from engine.states import ANALYSERS, _projectors, entanglement, mle, polarisation, qubits
from presets import PRESETS, c


def spad(i, x, y, yaw=0):
    return c(i, "spad", x, y, yaw, dead_ns=0)


def teleport(theta, analyser, delay_mm=1500, elliptical=False):
    """Bell-state measurement on the input photon and half of a pair; two Pockels cells fix the other half."""
    plus, minus = "cH+cV, dH+dV", "cH+dV, cV+dH"
    comps = [c("pair", "entangled", 0, 0, state="Bell"), c("in", "fock", -300, 300, pol_deg=theta), c("bs", "bs", 0, 300),
             c("pc", "pbs", 300, 300), spad("cH", 450, 300), spad("cV", 300, 450, 90),
             c("pd", "pbs", 0, 600), spad("dH", 0, 750, 90), spad("dV", 150, 600),
             c("x", "pockels", delay_mm, 0, voltage_v=3000, angle_deg=45, trigger=f"{plus}, {minus}"),
             c("z", "pockels", delay_mm + 100, 0, voltage_v=3000, angle_deg=0, trigger=plus),
             c("pol", "polarizer", delay_mm + 400, 0, angle_deg=analyser), spad("out", delay_mm + 600, 0)]
    if elliptical:  # prepare with a quarter-wave plate, undo it before analysing
        comps += [c("q1", "qwp", -150, 300, angle_deg=0), c("q2", "qwp", delay_mm + 250, 0, angle_deg=90)]
    groups = [["cH", "cV", "out"], ["dH", "dV", "out"], ["cH", "dV", "out"], ["cV", "dH", "out"]]
    return dict(components=comps), dict(coincidences=groups, mode="ideal")


@pytest.mark.parametrize("theta,elliptical", [(30, False), (20, True)])
def test_teleportation_is_perfect_on_the_outcomes_linear_optics_identifies(theta, elliptical):
    right = engine.simulate(*teleport(theta, theta, elliptical=elliptical))
    wrong = engine.simulate(*teleport(theta, theta + 90, elliptical=elliptical))
    total = 0
    for good, bad in zip(right["coincidences"], wrong["coincidences"]):
        assert good["rate"] / (good["rate"] + bad["rate"]) == pytest.approx(1, abs=1e-6)
        total += good["rate"] + bad["rate"]
    assert total / 80e6 == pytest.approx(0.5, rel=1e-6)


def test_feed_forward_warns_when_the_light_is_too_fast():
    r = engine.simulate(*teleport(30, 30, delay_mm=500))
    assert any("before the cell can switch" in w for w in r["warnings"])
    assert not any("before the cell can switch" in w for w in engine.simulate(*teleport(30, 30))["warnings"])


def test_noon_made_from_two_single_photons():
    """Hong-Ou-Mandel interference bunches both photons into one arm: the fringes are twice as fine."""
    def fringe(phase):
        scene = dict(components=[
            c("a", "fock", -600, 0), c("b", "fock", -300, -300, 90), c("bs1", "bs", -300, 0),
            c("m1", "mirror", 0, 0, -45), c("m2", "mirror", -300, 300, 135), c("p", "phase", -150, 300, phase_deg=phase),
            c("bs", "bs", 0, 300), spad("d1", 300, 300), spad("d2", 0, 600, 90)])
        return engine.simulate(scene, dict(coincidences=[["d1", "d2"]], mode="ideal"))["coincidences"][0]["rate"] / 80e6
    v = [fringe(p) for p in (0, 90, 180)]
    assert v[0] == pytest.approx(v[2], abs=1e-6) and abs(v[0] - v[1]) > 0.9


@pytest.mark.parametrize("n", [3, 4])
def test_noon_fringes_are_n_times_finer(n):
    """The n-fold rate with i photons at one output and n-i at the other repeats after 360/n degrees."""
    def rate(phase):
        scene = dict(components=[
            c("s", "entangled", -300, 0, state="NOON", photons=n), c("m1", "mirror", 0, 0, -45), c("m2", "mirror", -300, 300, 135),
            c("p", "phase", -150, 300, phase_deg=phase), c("bs", "bs", 0, 300), c("s1", "bs", 200, 300), c("s2", "bs", 0, 500, 90),
            spad("d1", 400, 300), spad("d2", 200, 500, 90), spad("d3", 0, 700, 90), spad("d4", 200, 700)])
        scene["components"] = [x for x in scene["components"] if x["id"] != "d4"]
        ids = ["d1", "d2", "d3"]
        return engine.simulate(scene, dict(coincidences=[ids], mode="ideal"))["coincidences"][0]["rate"]
    period = 360 / n
    a, b, later = rate(17), rate(17 + period / 2), rate(17 + period)
    assert a == pytest.approx(later, rel=1e-4) and abs(a - b) > 0.1 * max(a, b)


def two_homodynes():
    """The squeezing experiment with its light split between two homodyne detectors."""
    scene = copy.deepcopy(next(p for p in PRESETS if p["id"] == "squeezing")["scene"])
    scene["components"] += [c("half", "bs", 150, 0, 90), c("tap2", "bs", 50, 150, 90), c("l3", "mirror", 50, -200, -135),
                            c("bs2", "bs", 150, -200, 90), c("m3", "mirror", 150, -250, -135), c("bhd2", "bhd", 350, -225)]
    return scene


def test_joint_covariance_of_split_squeezed_light():
    scene = two_homodynes()
    single = copy.deepcopy(scene)
    best = dict(mode="ideal")
    ask = dict(detectors=["bhd", "bhd2"], edges=[[0, 1]])
    turns = np.linspace(0, math.pi, 13)
    V = [engine.simulate(single, dict(best, cluster=ask, lo_phases={"bhd": t, "bhd2": u}))["cluster"]["covariance"]
         for t in turns[:4] for u in turns[:4]]
    for cov in map(np.array, V):
        for j, k in ((0, 0), (1, 1)):
            assert cov[j, k] > 0
        omega = np.block([[np.zeros((2, 2)), np.eye(2)], [-np.eye(2), np.zeros((2, 2))]])
        assert np.linalg.eigvalsh(cov + 1j * omega).min() > -1e-6  # a possible quantum state
        # half the light each: what the two share equals what each adds to the vacuum
        added = cov - np.eye(4)
        block = lambda j, k: added[np.ix_([j, j + 2], [k, k + 2])]
        assert np.linalg.norm(block(0, 1)) == pytest.approx(math.sqrt(np.linalg.norm(block(0, 0)) * np.linalg.norm(block(1, 1))), rel=1e-4)
    one = engine.simulate(scene, dict(best, lo_phase=0.3))["detectors"]["bhd"]["noise_db"]
    cov = np.array(engine.simulate(scene, dict(best, cluster=ask, lo_phase=0.3))["cluster"]["covariance"])
    assert 10 * math.log10(cov[0, 0]) == pytest.approx(one, abs=1e-4)


@pytest.mark.parametrize("n,edges", [(2, [[0, 1]]), (4, [[0, 1], [1, 2], [2, 3]])])
def test_cluster_nullifiers_are_as_quiet_as_the_squeezing(n, edges):
    r = 0.8
    A = np.zeros((n, n))
    for a, b in edges:
        A[a, b] = A[b, a] = 1
    squeezed = np.diag([math.exp(2 * r)] * n + [math.exp(-2 * r)] * n)  # p-squeezed modes
    S = np.block([[np.eye(n), np.zeros((n, n))], [A, np.eye(n)]])  # controlled-Z along the edges
    V = S @ squeezed @ S.T

    class Bench:
        chans = {(str(i), "A") for i in range(n)}
        quadratures = staticmethod(lambda ids: V)

    out = engine.cluster(Bench, dict(detectors=list(range(n)), edges=edges))
    assert [x["variance"] for x in out["nullifiers"]] == pytest.approx([math.exp(-2 * r)] * n)


def ghz(prefix=""):
    return dict(components=[c("s", "entangled", 0, 0, state="GHZ"), spad("A", 300, 0), spad("B", 0, 300, 90), spad("C", 0, -300, -90)])


def test_ideal_ghz_reaches_mermin_four():
    out = polarisation(ghz(), dict(mode="ideal"), ["A", "B", "C"])
    assert out["ghz"]["fidelity"] == pytest.approx(1, abs=1e-6) and out["ghz"]["witness"] < -0.49
    assert out["mermin"]["best_phase"] == pytest.approx(4, abs=1e-5)
    assert out["purity"] == pytest.approx(1, abs=1e-6) and min(out["negativity"]) == pytest.approx(0.5, abs=1e-6)


def test_w_state_is_recognised():
    out = polarisation(dict(components=[c("s", "entangled", 0, 0, state="W"), spad("A", 300, 0), spad("B", 0, 300, 90), spad("C", 0, -300, -90)]),
                       dict(mode="ideal"), ["A", "B", "C"])
    assert out["w"]["fidelity"] == pytest.approx(1, abs=1e-6) and out["ghz"]["witness"] > 0


def test_two_pairs_fused_on_a_polarising_splitter_make_a_four_photon_ghz_state():
    scene = dict(components=[
        c("p1", "entangled", 0, 0, state="Bell"), c("p2", "entangled", -300, 300, state="Bell"), c("pbs", "pbs", 0, 300),
        spad("A", 300, 0), spad("B", 300, 300), spad("C", 0, 600, 90), spad("D", -300, 600, 90)])
    out = polarisation(scene, dict(mode="ideal"), ["A", "B", "C", "D"])
    assert out["ghz"]["fidelity"] == pytest.approx(1, abs=1e-6)


def test_single_photon_in_two_paths_is_a_pure_path_qubit():
    scene = dict(components=[c("in", "fock", -300, 0), c("bs", "bs", 0, 0), spad("a", 300, 0), spad("b", 0, 300, 90)])
    out = qubits(scene, dict(mode="ideal"), [dict(kind="path", detectors=["a", "b"])])
    assert out["purity"] == pytest.approx(1, abs=1e-6)
    assert abs(complex(out["density_matrix"]["re"][0][1], out["density_matrix"]["im"][0][1])) == pytest.approx(0.5, abs=1e-6)


def test_unbalanced_paths_make_a_time_bin_qubit():
    scene = dict(components=[
        c("in", "fock", -300, 0), c("bs1", "bs", 0, 0), c("short", "mirror", 0, 300, 135), c("far1", "mirror", 1500, 0, -45),
        c("far2", "mirror", 1500, 150, 45), c("far3", "mirror", 300, 150, -135), c("bs2", "bs", 300, 300), spad("d", 600, 300)])
    out = qubits(scene, dict(mode="ideal"), [dict(kind="time", detectors=["d"])])
    assert out["purity"] == pytest.approx(1, abs=1e-5)
    assert abs(complex(out["density_matrix"]["re"][0][1], out["density_matrix"]["im"][0][1])) == pytest.approx(0.5, abs=1e-5)


@pytest.mark.parametrize("state,expected", [([1, 0, 0, 1], 1.0), ([1, 1, 0, 0], 0.5)])
def test_maximum_likelihood_recovers_a_known_state(state, expected):
    psi = np.array(state, complex) / np.linalg.norm(state)
    projectors = [_projectors(ch) for ch in itertools.product(ANALYSERS, repeat=2)]
    counts = [float(np.real(psi.conj() @ P @ psi)) * 1e6 for P in projectors]
    rho = mle(counts, projectors)
    assert np.real(psi.conj() @ rho @ psi) == pytest.approx(1, abs=1e-3)
    assert entanglement(rho, 2)["concurrence"] == pytest.approx(expected if expected == 1 else 0, abs=5e-2)
