"""The pulse solver on real benches, against results that are known."""
import copy
import math

import numpy as np
import pytest

import engine
from engine.fock import State, all_click
from engine.pulsed import PulsedMeasurement
from engine.spectrum import high_gain, joint_amplitude, schmidt_number, takagi
from optics import C, HBAR
from presets import PRESETS, c

PRESET = {p["id"]: p for p in PRESETS}


def pulsed(name, drop=(), **pump):
    p = PRESET[name]
    scene = copy.deepcopy(p["scene"])
    scene["components"] = [x for x in scene["components"] if x["id"] not in drop]
    for x in scene["components"]:
        if x["id"] == "pump":
            x["params"].update(dict(pulses="pulsed", rep_mhz=80, pulse_ps=2), **pump)
    return scene, p["settings"]


def test_pulsed_laser_counts_are_poissonian():
    laser = c("l", "laser", -300, 0, power_mw=2e-8, pulses="pulsed", rep_mhz=80, pulse_ps=1)
    scene = dict(components=[laser, c("d", "spad", 300, 0, eff=0.5, dark=0, dead_ns=0)])
    r = engine.simulate(scene, dict(counting=["d"], mode="real"))
    photons = 2e-11 / (HBAR * 2 * math.pi * C / 810e-9) / 80e6
    d = r["detectors"]["d"]
    assert d["power_w"] == pytest.approx(2e-11, rel=1e-3)
    assert d["rate"] == pytest.approx(80e6 * (1 - math.exp(-0.5 * photons)), rel=1e-3)
    p = r["pulsed"]["counting"]
    mean = 0.5 * photons
    assert p["probability"][:4] == pytest.approx([math.exp(-mean) * mean**n / math.factorial(n) for n in range(4)], rel=1e-3)


def test_pulsed_pairs_carry_the_brightness():
    """Without a filter a pulsed pump gives as many photons as a continuous one of the same power."""
    scene, settings = pulsed("heralded", drop=("filter",))
    steady = copy.deepcopy(scene)
    for x in steady["components"]:
        x["params"].pop("pulses", None)
    a, b = engine.simulate(scene, settings), engine.simulate(steady, settings)
    assert a["detectors"]["h"]["photon_flux"] == pytest.approx(b["detectors"]["h"]["photon_flux"], rel=0.01)
    crystal = a["pulsed"]["crystals"][0]
    assert crystal["pairs_per_pulse"] == pytest.approx(2e5 * 5 / 80e6, rel=0.01)


def test_heralded_photon_is_antibunched():
    r = engine.simulate(*pulsed("heralded"))
    triple = next(x for x in r["coincidences"] if len(x["ids"]) == 3)
    assert 0 < triple["heralded_g2"] < 0.1


def two_photons(delay_mm=0.0):
    return dict(components=[
        c("a", "fock", -300, 0), c("b", "fock", 0, -300 - delay_mm, 90), c("bs", "bs", 0, 0),
        c("d1", "spad", 300, 0, dead_ns=0, dark=0), c("d2", "spad", 0, 300, 90, dead_ns=0, dark=0)])


def coincidences(scene, **settings):
    r = engine.simulate(scene, dict(coincidences=[["d1", "d2"]], mode="ideal", **settings))
    return r["coincidences"][0]["rate"] / 80e6, r


def test_hong_ou_mandel_on_the_bench():
    together, r = coincidences(two_photons())
    apart, _ = coincidences(two_photons(delay_mm=3))  # 10 ps, longer than the 2 ps pulse
    assert together < 1e-9 and apart == pytest.approx(0.5, abs=0.02)
    assert r["detectors"]["d1"]["mean_photons"] == pytest.approx(1, rel=1e-6)


def noon(phase, n=2):
    return dict(components=[
        c("s", "entangled", -300, 0, state="NOON", photons=n), c("m1", "mirror", 0, 0, -45), c("m2", "mirror", -300, 300, 135),
        c("p", "phase", -150, 300, phase_deg=phase), c("bs", "bs", 0, 300),
        c("d1", "spad", 300, 300, dead_ns=0), c("d2", "spad", 0, 600, 90, dead_ns=0)])


def test_noon_fringes_are_twice_as_fine():
    values = [coincidences(noon(phase))[0] for phase in (0, 45, 90, 180)]
    assert values[0] == pytest.approx(values[3], abs=1e-6)  # period 180 degrees, not 360
    assert abs(values[0] - values[2]) > 0.4
    assert values[1] == pytest.approx((values[0] + values[2]) / 2, abs=1e-6)


def test_takagi_factorises_with_equal_values():
    rng = np.random.default_rng(3)
    A = rng.normal(size=(5, 5)) + 1j * rng.normal(size=(5, 5))
    U = np.linalg.qr(A)[0]
    F = U @ np.diag([2, 2, 1, 1, 0]) @ U.T
    s, V = takagi(F)
    assert np.abs(V @ np.diag(s) @ V.T - F).max() < 1e-10
    assert np.abs(V[:, :4].conj().T @ V[:, :4] - np.eye(4)).max() < 1e-10


def test_high_gain_matches_weak_pumping_and_grows_faster():
    scene, settings = pulsed("heralded")
    m = PulsedMeasurement(scene, dict(settings, coincidences=[]))
    f = m.gauss[0]
    q = f.procs[0]
    half = f.detected_half
    W = np.linspace(-half, half, 120)

    def pump(energy_mws, width=1.5e12):  # a Gaussian pump spectrum of the given energy
        return lambda x: math.sqrt(energy_mws / (width / math.sqrt(math.pi) / 2)) * np.exp(-((x / width) ** 2) * 2) * (1 + 0j)

    step = (W[1] - W[0]) / (2 * math.pi)
    for energy, weak in ((1e-10, True), (3e-5, False)):
        low = joint_amplitude(q, f, pump(energy), W, W) * step
        pairs = float((np.abs(low) ** 2).sum())
        Ns, Ni, M = high_gain(q, f, pump(energy), W)
        got = float(np.trace(Ns).real)
        assert np.trace(Ni).real == pytest.approx(got, rel=1e-6)
        if weak:
            assert got == pytest.approx(pairs, rel=1e-3)
            assert np.abs(np.abs(M) - np.abs(low)).max() < 0.05 * np.abs(low).max()
        else:
            assert got > 1.1 * pairs  # stimulated emission: sinh^2 grows faster than the pump power


def test_pulses_in_time_are_a_period_apart():
    scene, settings = pulsed("heralded")
    r = engine.simulate(scene, dict(settings, range_ns=30))
    h = r["histogram"]
    t, rate = np.array(h["t_ns"]), np.array(h["rate"])
    main, next_ = rate[np.abs(t) < 1].sum(), rate[np.abs(t - 12.5) < 1].sum()
    assert main > 20 * next_ > 0
    assert rate[np.abs(t - 6.25) < 2].sum() < next_ / 10


def crystal(**params):
    from optics import Component
    return Component(dict(id="x", type="spdc", pos=[0, 0, 100], params=dict(matching="computed from crystal", **params)), "real")


def test_phase_matching_from_the_crystal():
    from engine import matching
    wp, ws = 2 * math.pi * C / 405e-9, 2 * math.pi * C / 810e-9
    kind = "BBO type I pair, non-collinear"
    angle = lambda cut: matching.solve(crystal(kind=kind, cut_deg=cut), wp, ws, ws)[1]
    assert angle(28.5) == 0 and angle(29.5) > 0  # collinear type I BBO at 405 nm sits near 28.8 degrees
    assert math.degrees(angle(29.2)) == pytest.approx(3, abs=0.3) and angle(0) == angle(29.2)  # the usual 3 degree cone
    period = matching.poling_period(crystal(), wp, ws, ws)
    assert period * 1e6 == pytest.approx(10.0, abs=0.3)  # ppKTP type II 405 to 810 nm
    assert abs(matching.solve(crystal(), wp, ws, ws)[0]) < 1
    assert abs(matching.solve(crystal(temp_c=60), wp, ws, ws)[0]) > 100  # heating detunes it


def test_brightness_from_the_nonlinear_coefficient():
    scene, settings = pulsed("heralded", drop=("filter",))
    for x in scene["components"]:
        if x["id"] == "crystal":
            x["params"].update(brightness_from="from nonlinear coefficient", waist_mm=0.04)
    r = engine.simulate(scene, settings)
    rate = r["pulsed"]["crystals"][0]["pairs_per_pulse"] * 80e6 / 5  # per second per mW
    assert 5e4 < rate < 1e6  # the measured order of magnitude for a focused 10 mm ppKTP source


def test_pulse_broadens_in_fibre_by_the_textbook_formula():
    from optics import silica
    length, tau = 10.0, 100e-15
    scene = dict(components=[c("l", "laser", -300, 0, pulses="pulsed", pulse_ps=0.1, rep_mhz=80, power_mw=1e-6), c("col", "collimator", 0, 0, 180),
                             c("d", "spad", 0, 300, 90)],
                 fibers=[dict(id="f", a=["col", 0], b=["d", 0], params=dict(length_m=length, loss_db_km=0))])
    m = PulsedMeasurement(scene, dict(mode="real"))
    seen = sum((np.abs(v) ** 2).sum(axis=(1, 2)) for v in m.Y["d"].values())
    t = np.arange(m.n) * m.dt
    mean = (t * seen).sum() / seen.sum()
    width = math.sqrt(((t - mean) ** 2 * seen).sum() / seen.sum()) * 2.3548
    w0, h = 2 * math.pi * C / 810e-9, 2 * math.pi * C / 810e-9 * 1e-3
    k = lambda w: float(silica(w)) * w / C
    beta2 = (k(w0 + h) - 2 * k(w0) + k(w0 - h)) / h**2
    assert width == pytest.approx(tau * math.sqrt(1 + (4 * math.log(2) * beta2 * length / tau**2) ** 2), rel=0.03)


def test_schmidt_number_of_a_gaussian_joint_spectrum():
    x = np.linspace(-8, 8, 201)
    s, i = np.meshgrid(x, x, indexing="ij")
    wide, narrow = 2.0, 0.5
    f = np.exp(-((s + i) ** 2) / (4 * wide**2) - (s - i) ** 2 / (4 * narrow**2))
    assert schmidt_number(f) == pytest.approx((wide**2 + narrow**2) / (2 * wide * narrow), rel=1e-6)


def test_interference_of_two_heralded_photons_equals_their_purity():
    """Two identical multimode pair sources, each heralded; the signals meet on a splitter."""
    lam = np.array([0.6, 0.3, 0.1])
    r, K = 0.01 * np.sqrt(lam), len(lam)
    # modes: signal A, idler A, signal B, idler B (K of each)
    N, M = np.zeros((4 * K, 4 * K), complex), np.zeros((4 * K, 4 * K), complex)
    for s, i in ((0, 1), (2, 3)):
        for n in range(K):
            a, b = s * K + n, i * K + n
            N[a, a] = N[b, b] = math.sinh(r[n]) ** 2
            M[a, b] = M[b, a] = math.sinh(r[n]) * math.cosh(r[n])
    state = State(0, [(1.0, [(1.0, ())])], N, M, np.zeros(4 * K, complex))

    def four_fold(overlap):
        def port(sign, part):  # amplitudes of one detection mode in terms of the source modes
            v = np.zeros((K, 4 * K))
            if part == "a":
                v[:, :K] = np.eye(K) / math.sqrt(2)
            if part == "b":
                v[:, 2 * K:3 * K] = sign * np.eye(K) / math.sqrt(2)
            return v
        Ms = []
        for sign in (1, -1):
            sets = [port(sign, "a") + port(sign, "b")] if overlap else [port(sign, "a"), port(sign, "b")]
            Ms.append(sum(v.T @ v for v in sets))
        for i in (1, 3):
            D = np.zeros((4 * K, 4 * K))
            D[i * K:(i + 1) * K, i * K:(i + 1) * K] = np.eye(K)
            Ms.append(D)
        return all_click(state, Ms, [0, 0, 0, 0])

    apart, together = four_fold(False), four_fold(True)
    assert (apart - together) / apart == pytest.approx(float((lam**2).sum()), rel=1e-3)


def test_unheralded_arm_of_a_pair_source_is_bunched_by_its_schmidt_number():
    scene, settings = pulsed("heralded")
    next(x for x in scene["components"] if x["id"] == "filter")["params"]["fwhm_nm"] = 100  # blocks the pump only
    r = engine.simulate(scene, dict(settings, coincidences=[["a", "b"]], mode="ideal"))
    K = r["pulsed"]["crystals"][0]["schmidt_number"]
    assert r["coincidences"][0]["g2"] - 1 == pytest.approx(1 / K, rel=0.1)


def test_five_fold_coincidences_and_number_states():
    scene = dict(components=[c("s", "fock", -300, 0, photons=5)] + [c(f"b{i}", "bs", 150 * i, 0, R=1 / (5 - i)) for i in range(4)]
                 + [c(f"d{i}", "spad", 150 * i, 200, 90) for i in range(4)] + [c("d4", "spad", 750, 0)])
    ids = [f"d{i}" for i in range(5)]
    r = engine.simulate(scene, dict(coincidences=[ids], mode="ideal"))
    assert r["coincidences"][0]["rate"] / 80e6 == pytest.approx(math.factorial(5) / 5**5, rel=1e-4)


def test_tomography_works_on_a_pulsed_pair_source():
    from engine.states import polarisation
    scene, settings = pulsed("bell", drop=("polA", "polB"))
    out = polarisation(scene, dict(settings, mode="ideal"), ["dA", "dB"])
    assert out["bell"]["fidelity"] > 0.8


def test_phase_matching_agrees_with_spdcalc():
    pytest.importorskip("spdcalc")
    from engine import matching
    from engine.checks import BBO, PPKTP, _spdc
    wp, ws = 2 * math.pi * C / 405e-9, 2 * math.pi * C / 810e-9
    p = dict(pump_nm=405, signal_nm=810, length_mm=10)
    theirs = _spdc(p, "KTP", PPKTP["ppKTP type II, collinear"], 90.0).with_optimum_periodic_poling().poling_period_um
    assert matching.poling_period(crystal(), wp, ws, ws) * 1e6 == pytest.approx(abs(theirs), rel=0.03)
    kind = "BBO type I pair, non-collinear"
    cut = _spdc(p, "BBO_1", BBO[kind], 35.0).with_optimum_crystal_theta().crystal_theta_deg
    opens = lambda d: matching.solve(crystal(kind=kind, cut_deg=d), wp, ws, ws)[1] > 0
    assert not opens(cut - 0.4) and opens(cut + 0.4)  # the cone opens where SPDCalc finds collinear matching
