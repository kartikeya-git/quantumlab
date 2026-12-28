"""Higher beam modes, orbital angular momentum and multimode fibre, against analytic overlaps."""
import math

import numpy as np
import pytest

import engine
from engine.modes import Modes
from optics import Shape
from presets import c

LASER = dict(wavelength_nm=633, power_mw=1, waist_mm=0.5)


def bench(*parts, tem="TEM00", detector=("powermeter", {}), laser=LASER, **settings):
    scene = dict(components=[c("l", "laser", -200, 0, tem=tem, **laser), *parts, c("d", detector[0], 200, 0, **detector[1])])
    return engine.simulate(scene, settings)


def content(result, key="oam"):
    return {k: v for k, v in result["modes"]["detectors"]["d"][key].items()}


def test_modes_are_orthonormal_and_the_angular_momentum_is_whole():
    modes = Modes(4)
    shape = Shape(633e-9, complex(0.3, -1.2))
    assert np.abs(modes.mask(shape, lambda x, y: 1.0) - np.eye(modes.size)).max() < 1e-9
    assert sorted(modes.charge) == sorted(q for n in range(5) for q in range(-n, n + 1, 2))


def test_spiral_plate_puts_quarter_pi_into_the_first_ring():
    r = bench(c("s", "spiral", 0, 0, charge=1), mode_order=9)
    got = r["modes"]["detectors"]["d"]["hg"]
    assert got["HG10"] + got["HG01"] == pytest.approx(math.pi / 4 / (1 - r["modes"]["truncated"]), rel=1e-3)
    assert got["HG10"] == pytest.approx(got["HG01"], rel=1e-6)
    assert content(r)["1"] > 0.999 and r["modes"]["truncated"] < 0.08


def test_ring_beam_has_a_dark_centre_and_its_charge():
    r = bench(tem="LG2", detector=("camera", dict(sensor_mm=4)))
    img = np.array(r["detectors"]["d"]["camera"]["image"]).reshape(120, 120)
    assert img[59:61, 59:61].max() < 0.01 and img.max() == 1
    assert content(r) == {"2": pytest.approx(1)}


def test_converter_turns_a_diagonal_two_lobe_beam_into_a_ring():
    r = bench(c("m", "modeconv", 0, 0, angle_deg=45), tem="HG10")
    charges = content(r)
    assert max(charges.values()) == pytest.approx(1, abs=1e-6) and set(charges) <= {"1", "-1"}


def test_sorter_and_mirrors():
    r = bench(c("f", "modefilter", 0, 0, charge=-1), tem="LG1")
    assert r["detectors"]["d"]["photon_flux"] < 1
    # one mirror reverses the handedness
    scene = dict(components=[c("l", "laser", -200, 0, tem="LG1", **LASER), c("m", "mirror", 0, 0, -45), c("d", "powermeter", 0, 200, 90)])
    assert engine.simulate(scene, {})["modes"]["detectors"]["d"]["oam"] == {"-1": pytest.approx(1)}


def test_q_plate_turns_circular_polarisation_into_a_vortex():
    scene = dict(components=[c("l", "laser", -300, 0, pol_deg=0, tem="TEM00", **LASER), c("w", "qwp", -150, 0, angle_deg=45),
                             c("q", "qplate", 0, 0, q=0.5), c("d", "powermeter", 200, 0)])
    r = engine.simulate(scene, dict(mode="ideal", mode_order=9))
    charges = r["modes"]["detectors"]["d"]["oam"]
    assert len(charges) == 1 and abs(int(next(iter(charges)))) == 1


def test_iris_loses_the_gaussian_formula_and_reports_what_the_modes_miss():
    w = 0.5e-3
    for diameter in (0.6, 1.0):
        lost = []
        for order in (4, 12):
            r = bench(c("i", "iris", -190, 0, diameter_mm=diameter), c("s", "spiral", -180, 0, charge=0), mode_order=order)
            wz = w * math.sqrt(1 + (0.01 / (math.pi * w * w / 633e-9)) ** 2)
            expected = 1 - math.exp(-2 * (diameter * 0.5e-3 / wz) ** 2)
            lost.append(r["modes"]["truncated"])
            assert r["detectors"]["d"]["power_w"] / 1e-3 == pytest.approx(expected * (1 - lost[-1]), abs=2e-3)
        assert lost[1] < lost[0]
        assert any("left out" in m for m in r["warnings"])


def test_single_and_multimode_fibre():
    def through(kind, tem):
        scene = dict(components=[c("l", "laser", -200, 0, tem=tem, **LASER), c("s", "spiral", -100, 0, charge=0),
                                 c("in", "collimator", 0, 0, 180, waist_mm=0.5, T=1.0), c("out", "collimator", 0, 200, waist_mm=0.5, T=1.0),
                                 c("d", "powermeter", 200, 200)],
                     fibers=[dict(id="f", a=["in", 0], b=["out", 0], params=dict(kind=kind, loss_db_km=0))])
        return engine.simulate(scene, dict(mode="ideal"))
    assert through("Single-mode", "TEM00")["detectors"]["d"]["power_w"] == pytest.approx(1e-3, rel=1e-3)
    assert through("Single-mode", "HG10")["detectors"]["d"]["power_w"] < 1e-8
    mm = through("Multimode", "HG10")
    assert mm["detectors"]["d"]["power_w"] == pytest.approx(1e-3, rel=0.02)
    assert len(mm["modes"]["detectors"]["d"]["hg"]) > 5  # speckle: many modes share the light


def cavity_scene(tem="TEM00", piezo=0.0, waist=None, roc=200.0, length=100.0):
    g = 1 - length / roc
    zr = length * 1e-3 / 2 * math.sqrt((1 + g) / (1 - g))  # symmetric cavity, waist in the middle
    w0 = math.sqrt(633e-9 * zr / math.pi)
    half = length / 2
    z = (-200 + half) * 1e-3 + 0.0
    laser = dict(LASER, waist_mm=(waist or w0) * 1e3, linewidth_mhz=0.0)
    mirror = dict(R=0.97, loss=0, roc_mm=roc)
    return dict(components=[c("l", "laser", -half - 0.0001, 0, tem=tem, **laser), c("a", "coupler", -half, 0, 180, **mirror),
                            c("b", "coupler", half, 0, 0, piezo_nm=piezo, **mirror), c("d", "powermeter", 200, 0)]), w0


def test_cavity_finds_its_own_mode():
    scene, w0 = cavity_scene()
    r = engine.simulate(scene, dict(beam_modes=True, mode_order=2))
    mode = r["modes"]["cavities"][0]
    assert mode["waist_mm"] * 1e-3 == pytest.approx(w0, rel=1e-6)
    assert mode["gouy_deg"] == pytest.approx(2 * math.degrees(math.acos(0.5)), rel=1e-6)
    assert mode["fsr_mhz"] == pytest.approx(299792458 / 0.2 / 1e6, rel=1e-6)
    mismatched, _ = cavity_scene(waist=1e-3)
    assert any("own mode" in m for m in engine.simulate(mismatched, {})["warnings"])


def test_higher_mode_resonance_is_shifted_by_the_gouy_phase():
    def peak(tem):
        piezo = np.linspace(0, 316.5, 634)
        power = [engine.simulate(cavity_scene(tem=tem, piezo=p)[0], dict(beam_modes=True, mode_order=1, fast=True))["detectors"]["d"]["power_w"] for p in piezo]
        return piezo[int(np.argmax(power))], max(power)
    ground, one = peak("TEM00"), peak("HG10")
    shift = (one[0] - ground[0]) % 316.5
    assert min(shift, 316.5 - shift) == pytest.approx(316.5 * 120 / 360, abs=2)


@pytest.mark.parametrize("tem, total", [("TEM00", 0), ("LG1", 1), ("LG-2", -2)])
def test_pairs_keep_the_pumps_angular_momentum(tem, total):
    scene = dict(components=[c("l", "laser", -200, 0, tem=tem, wavelength_nm=405, power_mw=10, waist_mm=0.3),
                             c("x", "spdc", 0, 0), c("d", "powermeter", 200, 0)])
    table = engine.simulate(scene, dict(beam_modes=True, mode_order=6))["modes"]["pairs"][0]["table"]
    assert all(row["signal"] + row["idler"] == total for row in table)
    assert sum(row["p"] for row in table) == pytest.approx(1, abs=1e-2) and len(table) > 3


def test_cavity_mode_agrees_with_finesse():
    from backends.worker import finesse, ready
    if not ready("finesse"):
        pytest.skip("Finesse is not set up")
    mode = engine.simulate(cavity_scene()[0], dict(beam_modes=True, mode_order=1))["modes"]["cavities"][0]
    mirror = dict(R=0.97, loss=0, roc=0.2)
    them = finesse.call(op="cavity", first=mirror, second=mirror, length=0.1, wavelength=633e-9, index=1.0)
    assert mode["waist_mm"] * 1e-3 == pytest.approx(them["waist"], rel=1e-6)
    assert mode["gouy_deg"] == pytest.approx(them["gouy_deg"] % 360, rel=1e-6)


@pytest.mark.parametrize("offset", [0.2, 0.4])
def test_offset_fibre_coupling_matches_the_gaussian_formula(offset):
    def power(**settings):
        scene = dict(components=[c("l", "laser", -100, offset, **LASER), c("in", "collimator", 0, 0, 180, waist_mm=0.5, T=1.0),
                                 c("out", "collimator", 0, 200, waist_mm=0.5, T=1.0), c("d", "powermeter", 200, 200)],
                     fibers=[dict(id="f", a=["in", 0], b=["out", 0], params=dict(kind="Single-mode", loss_db_km=0))])
        return engine.simulate(scene, settings)["detectors"]["d"]["power_w"]
    assert power(beam_modes=True, mode_order=10) == pytest.approx(power(), rel=5e-3)
    assert power() == pytest.approx(1e-3 * math.exp(-(offset / 0.5) ** 2), rel=1e-2)
