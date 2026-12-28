"""Coatings, ghost reflections, hazard warnings, part presets and the lab clock."""
import math

import numpy as np
import pytest

import coatings
import engine
import optics as O
from engine.lab import lab
from presets import c

LASER = dict(wavelength_nm=810, power_mw=1, waist_mm=0.5, linewidth_mhz=0.0)


def test_quarter_wave_stack_matches_its_formula():
    design, pairs = 810e-9, 6
    rs, rp = coatings.mirror("dielectric stack", design, 0.0, design, pairs)
    y = coatings.HIGH**2 / coatings.GLASS * (coatings.HIGH / coatings.LOW) ** (2 * pairs)
    assert abs(rs[0]) ** 2 == pytest.approx(((1 - y) / (1 + y)) ** 2, rel=1e-9)
    assert rs[0] == pytest.approx(-rp[0])
    assert abs(coatings.mirror("dielectric stack", 1200e-9, 0.0, design, pairs)[0][0]) ** 2 < 0.5  # outside its band


def test_stack_without_films_is_fresnel_and_conserves_energy():
    angle, n = 0.7, 1.5
    rs, rp, Ts, Tp = coatings.stack(633e-9, angle, [], n)
    ct = math.sqrt(1 - (math.sin(angle) / n) ** 2)
    assert rs[0] == pytest.approx((math.cos(angle) - n * ct) / (math.cos(angle) + n * ct))
    assert rp[0] == pytest.approx((n * math.cos(angle) - ct) / (n * math.cos(angle) + ct))
    assert abs(rs[0]) ** 2 + Ts[0] == pytest.approx(1) and abs(rp[0]) ** 2 + Tp[0] == pytest.approx(1)


def test_metal_mirror_turns_diagonal_light_elliptical():
    def stokes(**params):
        scene = dict(components=[c("l", "laser", -200, 0, pol_deg=45, **LASER), c("m", "mirror", 0, 0, -45, **params),
                                 c("d", "polarimeter", 0, 200, 90)])
        return engine.simulate(scene, {})["detectors"]["d"]["stokes"]
    assert abs(stokes()[3]) < 1e-6
    assert abs(stokes(coating="aluminium", design_nm=810)[3]) > 0.1


def test_uncoated_plate_reflects_like_a_cavity():
    def run(thickness):
        scene = dict(components=[c("l", "laser", -200, 0, **LASER), c("p", "plate", 0, 0, thickness_mm=thickness, faces="uncoated"),
                                 c("d", "powermeter", 200, 0)])
        return engine.simulate(scene, {})
    n = float(O.GLASS["BK7"](2 * math.pi * 299792458 / 810e-9))
    powers = [run(1 + k * 810e-6 / (128 * n))["detectors"]["d"]["power_w"] / 1e-3 for k in range(65)]  # one fringe
    r2 = ((n - 1) / (n + 1)) ** 2
    assert max(powers) == pytest.approx(1, abs=2e-3) and min(powers) == pytest.approx(((1 - r2) / (1 + r2)) ** 2, abs=2e-3)
    assert any("back into a laser" in w for w in run(1 + 810e-6 / (8 * n))["hazards"])


def test_splitter_coating_depends_on_colour():
    def split(nm):
        scene = dict(components=[c("l", "laser", -200, 0, **dict(LASER, wavelength_nm=nm)), c("b", "bs", 0, 0, design_nm=810, slope=0.1),
                                 c("d", "powermeter", 200, 0)])
        return engine.simulate(scene, {})["detectors"]["d"]["power_w"] / 1e-3
    assert split(810) == pytest.approx(0.5, abs=1e-6) and split(910) == pytest.approx(0.4, abs=1e-6)


def test_hazards_are_warned_in_real_mode_only():
    scene = dict(components=[c("l", "laser", -200, 0, **dict(LASER, power_mw=20, waist_mm=8)), c("d", "spad", 200, 0)])
    hazards = " ".join(engine.simulate(scene, {})["hazards"])
    assert "damage" in hazards and "misses its opening" in hazards
    assert engine.simulate(scene, dict(mode="ideal"))["hazards"] == []


def test_part_presets_are_within_the_catalogue():
    for kind, presets in O.PRESETS_TYPICAL.items():
        for name, values in presets.items():
            assert set(values) <= set(O.CATALOG[kind]["params"]), name
            assert O.params_of(O.CATALOG[kind], values) == dict(O.params_of(O.CATALOG[kind], {}), **values), name


def interferometer():
    return dict(components=[c("l", "laser", -300, 0, **LASER), c("b1", "bs", -200, 0), c("m1", "mirror", -200, 200, 135, R=1),
                            c("m2", "mirror", 0, 0, -45, R=1), c("b2", "bs", 0, 200), c("d", "powermeter", 100, 200)])


def test_the_lab_clock_wanders_and_a_lock_holds_it():
    request = dict(scene=interferometer(), duration_s=5, points=60, drift_nm_s=40, vibration_nm=0.5,
                   lock=dict(detector="d", mirror="m1", gain=0.8))
    out = lab(request)
    signal = np.array(out["signals"]["d"])
    assert signal.std() > 0.1 * signal.mean()
    assert out["lock"]["rms_locked"] < 0.2 * out["lock"]["rms_unlocked"]
    quiet = lab(dict(request, lock=None, settings=dict(mode="ideal")))
    assert np.ptp(quiet["signals"]["d"]) < 1e-9
