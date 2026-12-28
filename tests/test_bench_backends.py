"""The bench engine: swappable solvers, formulas and real / ideal mode."""
import copy
import math

import numpy as np
import pytest

import backends
import engine
import optics as O
from presets import PRESETS, c, cable

P = {p["id"]: p for p in PRESETS}


def laser(x=-300, y=0, yaw=0, **p):
    return c("laser", "laser", x, y, yaw, **{**dict(wavelength_nm=810, power_mw=1e-9, linewidth_mhz=0), **p})


def run(comps, fibers=(), **settings):
    return engine.simulate(dict(components=comps, fibers=list(fibers)), settings)


@pytest.mark.parametrize("n,m", [(1, 4), (40, 6), (3000, 8)])  # serial and parallel paths
def test_numba_solve_equals_numpy(n, m):
    rng = np.random.default_rng(1)
    A = np.eye(m) - 0.4 / m * (rng.normal(size=(n, m, m)) + 1j * rng.normal(size=(n, m, m)))
    B = rng.normal(size=(n, m, 3)) + 0j
    assert np.abs(backends.load("numba").solve(A, B) - np.linalg.solve(A, B)).max() < 1e-10
    with pytest.raises(np.linalg.LinAlgError):
        backends.load("numba").solve(np.zeros((1, m, m)), B[:1])


@pytest.mark.parametrize("preset", ["cavity", "hom", "sagnac", "antibunching"])
def test_fast_bundle_agrees_with_standard(preset):
    p = P[preset]
    r = engine.simulate(p["scene"], dict(p["settings"], bundle="fast", verify=True, fast=True))
    assert r["computed_by"]["solve"] == "numba" and r["verify"]["solve"] == "numpy"
    assert r["verify"]["max_relative_difference"] < 1e-9


@pytest.mark.parametrize("preset,detector,mode", [("cavity", "pm", "ideal"), ("cavity", "pm", "real"), ("mz", "d1", "real"), ("eraser", "d2", "ideal")])
def test_formula_equals_engine(preset, detector, mode):
    scene = copy.deepcopy(P[preset]["scene"])
    phase = next((x for x in scene["components"] if x["id"] == "phase"), None)
    if phase:
        phase["params"]["phase_deg"] = 73
    r = engine.simulate(scene, dict(mode=mode, fast=True, formula=dict(source="laser", detector=detector)))
    p = next(x for x in scene["components"] if x["id"] == "laser")["params"]
    sent = p["power_mw"] * 1e-3 / (O.HBAR * O._w0(p["wavelength_nm"]))
    assert r["formula"]["value"] == pytest.approx(r["detectors"][detector]["photon_flux"] / sent, rel=1e-4)


def test_cavity_formula_is_airy():
    r = run(P["cavity"]["scene"]["components"], mode="ideal", formula=dict(source="laser", detector="pm"), fast=True)["formula"]
    s = r["symbols"]
    t2, r2, phi = (s["t_c1"] * s["t_c2"]) ** 2, s["r_c1"] * s["r_c2"], sum(v for k, v in s.items() if k.startswith("phi"))
    # the two mirror reflections carry i x i = -1, hence the plus sign
    assert r["value"] == pytest.approx(t2 / (1 + r2**2 + 2 * r2 * math.cos(phi)), rel=1e-12)
    assert s["r_c1"] == pytest.approx(math.sqrt(0.95))


def test_ideal_mode_removes_imperfections():
    bench = [laser(), c("m", "mirror", 0, 0, -45, R=0.9), c("d", "spad", 0, 200, 90, eff=0.5, dark=1000, dead_ns=100)]
    sent = 1e-12 / (O.HBAR * O._w0(810))
    real, ideal = run(bench)["detectors"]["d"], run(bench, mode="ideal")["detectors"]["d"]
    assert ideal["rate"] == pytest.approx(sent, rel=1e-9)
    assert real["photon_flux"] == pytest.approx(0.9 * sent, rel=1e-6)
    assert real["rate"] < 0.6 * sent
    # one part can stay real on an ideal bench, and the other way round
    bench[2]["mode"] = "real"
    assert run(bench, mode="ideal")["detectors"]["d"]["rate"] < 0.6 * sent
    bench[2]["mode"], bench[1]["mode"] = None, "ideal"
    assert run(bench)["detectors"]["d"]["photon_flux"] == pytest.approx(sent, rel=1e-9)


def test_ideal_mode_forgives_small_misalignment():
    def visibility(mode):
        steps = range(0, 420, 35)
        out = []
        for p in steps:
            r = run([laser(-200, waist_mm=1), c("b", "bs", 0, 0), c("m1", "mirror", 100, 0, 0.02, R=1, piezo_nm=p),
                     c("m2", "mirror", 0, 100, 90, R=1), c("d", "spad", 0, -60, -90, diameter_mm=25)], mode=mode)
            out.append(r["detectors"]["d"]["rate"])
        phi = 4 * math.pi * np.array(steps) / 810  # fit a + b cos + c sin, exact however coarse the steps
        a, b, c_ = np.linalg.lstsq(np.stack([np.ones_like(phi), np.cos(phi), np.sin(phi)], 1), out, rcond=None)[0]
        return math.hypot(b, c_) / a
    assert visibility("real") < 0.9  # 0.7 mrad between the two beams
    assert visibility("ideal") > 0.999


def test_ideal_fibre_keeps_delay_and_loses_nothing():
    bench = [laser(-100), c("k", "collimator", 0, 0.2, 180), c("d", "powermeter", 200, 100)]
    fibre = [cable("f", ("k", 0), ("d", 0), length_m=1000, loss_db_km=10)]
    with pytest.raises(ValueError):  # a power meter has no fibre port
        run(bench, fibre)
    bench[2] = c("d", "spad", 200, 100)
    ideal, real = (run(bench, fibre, mode=m)["detectors"]["d"]["photon_flux"] for m in ("ideal", "real"))
    assert ideal == pytest.approx(1e-12 / (O.HBAR * O._w0(810)), rel=1e-9)
    assert real < 0.1 * ideal


def test_bad_mode_and_bundle_are_refused():
    for settings in (dict(mode="perfect"), dict(bundle="turbo"), dict(solve="sympy")):
        with pytest.raises(ValueError):
            run([laser()], **settings)


@pytest.mark.parametrize("preset", [p["id"] for p in PRESETS])
def test_every_experiment_runs_in_ideal_mode(preset):
    p = P[preset]
    r = engine.simulate(p["scene"], dict(p["settings"], mode="ideal"))
    for d in r["detectors"].values():
        for k in ("rate", "photon_flux", "power_w"):
            assert k not in d or np.all(np.isfinite(d[k]))
    assert all(np.isfinite(q["rate"]) for q in r["coincidences"])
