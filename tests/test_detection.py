"""Detector imperfections, event tags, the processing chain and the analyses."""
import copy
import math

import numpy as np
import pytest

import engine
from engine.analysis import analyse, visibility
from engine.events import events, process
from presets import PRESETS, c

PRESET = {p["id"]: p for p in PRESETS}


def one_laser(**detector):
    return dict(components=[c("l", "laser", -300, 0, power_mw=2e-10), c("d", "spad", 300, 0, eff=0.5, dark=100, dead_ns=0, **detector)])


def rate(scene, **settings):
    return engine.simulate(scene, dict(settings))["detectors"]["d"]["rate"]


def test_gating_and_afterpulsing_change_rates_as_expected():
    plain = rate(one_laser())
    assert rate(one_laser(gate_ns=100, gate_mhz=1)) == pytest.approx(0.1 * plain)
    assert rate(one_laser(afterpulse=0.02)) == pytest.approx(1.02 * plain)


def test_homodyne_electronic_noise_and_spectrometer_resolution():
    scene = copy.deepcopy(PRESET["squeezing"]["scene"])
    ideal = engine.simulate(scene, dict(PRESET["squeezing"]["settings"]))["detectors"]["bhd"]["noise_db"]
    next(x for x in scene["components"] if x["id"] == "bhd")["params"]["clearance_db"] = 10
    real = engine.simulate(scene, dict(PRESET["squeezing"]["settings"]))["detectors"]["bhd"]["noise_db"]
    assert real == pytest.approx(10 * math.log10((10 ** (ideal / 10) + 0.1) / 1.1))
    bench = dict(components=[c("l", "laser", -300, 0, power_mw=1), c("s", "spectrometer", 300, 0, resolution_nm=0.5)])
    q = engine.simulate(bench, {})["detectors"]["s"]["spectrum"][0]
    nm, s = np.array(q["nm"]), np.array(q["s"])
    assert np.ptp(nm[s > 0.5]) == pytest.approx(0.5, abs=0.03)


def test_camera_exposure_has_shot_and_read_noise():
    bench = dict(components=[c("l", "laser", -300, 0, power_mw=1e-12), c("cam", "camera", 300, 0, exposure_ms=1000, qe=1, dark_e=0, read_e=3)])
    cam = engine.simulate(bench, {})["detectors"]["cam"]["camera"]
    assert cam["peak_snr"] == pytest.approx(cam["peak_electrons"] / math.sqrt(cam["peak_electrons"] + 9))
    again = engine.simulate(bench, {})["detectors"]["cam"]["camera"]
    assert cam["image"] == again["image"]


@pytest.mark.parametrize("name,pair", [("heralded", ["h", "a"]), ("hom", ["d1", "d2"])])
def test_counted_events_agree_with_the_computed_rates(name, pair):
    p = PRESET[name]
    settings = dict(p["settings"], coincidences=[pair])
    exact = engine.simulate(p["scene"], settings)
    want = exact["coincidences"][0]["rate"]
    seconds = 0.2
    chain = [dict(id="a", op="detector", detector=pair[0]), dict(id="b", op="detector", detector=pair[1]),
             dict(id="ab", op="coincidence", inputs=["a", "b"], window_ns=2), dict(id="n", op="count", input="ab"),
             dict(id="singles", op="count", input="a")]
    out = events(dict(scene=p["scene"], settings=settings, seconds=seconds, chain=chain, seed=3, tags=False))
    t = out["duration_s"]
    single = exact["detectors"][pair[0]]["rate"]
    assert out["chain"]["singles"]["counts"] == pytest.approx(single * t, abs=5 * math.sqrt(single * t) + 0.002 * single * t)
    assert out["chain"]["n"]["counts"] == pytest.approx(want * t, abs=5 * math.sqrt(want * t) + 0.02 * want * t)


def test_pulsed_events_reproduce_hong_ou_mandel():
    scene = dict(components=[c("a", "fock", -300, 0), c("b", "fock", 0, -300, 90), c("bs", "bs", 0, 0),
                             c("d1", "spad", 300, 0, dead_ns=0, dark=0), c("d2", "spad", 0, 300, 90, dead_ns=0, dark=0)])
    out = events(dict(scene=scene, settings=dict(mode="ideal"), seconds=1e-4, chain=[
        dict(id="a", op="detector", detector="d1"), dict(id="b", op="detector", detector="d2"),
        dict(id="ab", op="coincidence", inputs=["a", "b"], window_ns=2)]))
    assert out["chain"]["ab"]["counts"] == 0 and out["chain"]["a"]["counts"] == pytest.approx(4000, abs=400)


def test_chain_blocks():
    streams = dict(a=np.array([0.0, 10e-9, 20e-9, 30e-9]), b=np.array([0.4e-9, 30.2e-9]))
    out = process(streams, 1.0, [
        dict(id="a", op="detector", detector="a"), dict(id="b", op="detector", detector="b"),
        dict(id="c", op="coincidence", inputs=["a", "b"], window_ns=2), dict(id="v", op="veto", input="a", by="b", window_ns=2),
        dict(id="d", op="delay", input="b", ns=10), dict(id="g", op="gate", input="a", start_ns=-1, width_ns=2, period_ns=20),
        dict(id="h", op="histogram", start="a", stop="b", range_ns=1, bins=2)])
    assert [out[k]["counts"] for k in ("c", "v", "g")] == [2, 2, 2] and out["h"]["counts"] == [0, 2]
    with pytest.raises(ValueError, match="not an earlier stream"):
        process(streams, 1.0, [dict(id="x", op="count", input="nothing")])


def test_visibility_fit():
    x = np.linspace(0, 720, 49)
    out = visibility(x, 100 * (1 + 0.8 * np.cos(np.radians(x) + 0.3)))
    assert out["visibility"] == pytest.approx(0.8, abs=1e-3) and out["period"] == pytest.approx(360, rel=1e-3)


def bell_bench(**kw):
    p = PRESET["bell"]
    scene = dict(p["scene"], components=[x for x in p["scene"]["components"] if x["type"] != "polarizer"])
    return dict(scene=scene, settings=dict(p["settings"], mode="ideal"), detectors=["dA", "dB"], **kw)


def test_chsh_violation_from_counts():
    exact = analyse(bell_bench(kind="chsh"))
    noisy = analyse(bell_bench(kind="chsh", seconds=10))
    assert abs(exact["S"]) == pytest.approx(2 * math.sqrt(2), abs=0.02) and exact["error"] == 0
    assert noisy["violates"] and abs(noisy["S"] - exact["S"]) < 5 * noisy["error"]


def test_tomography_from_counts_and_e91():
    out = analyse(bell_bench(kind="tomography", seconds=10))
    assert out["bell"]["fidelity"] > 0.98
    key = analyse(bell_bench(kind="e91"))
    assert key["secure"] and key["qber"] < 0.01


def link(intercept):
    scene = dict(components=[c("alice", "fock", -300, 0), c("bob", "spad", 300, 0, dead_ns=0)])
    return analyse(dict(kind="bb84", scene=scene, settings=dict(mode="ideal"), source="alice", detectors=["bob"], intercept=intercept))


def test_intercept_and_resend_on_bb84_gives_a_quarter_errors():
    assert link(0)["qber"] == pytest.approx(0, abs=1e-9) and link(0)["secure"]
    assert link(1)["qber"] == pytest.approx(0.25, abs=1e-9) and link(1)["key_rate"] == 0
    assert link(0.5)["qber"] == pytest.approx(0.125, abs=1e-9)


def test_ghz_mermin_from_counts():
    scene = dict(components=[c("s", "entangled", 0, 0, state="GHZ"), c("A", "spad", 300, 0, dead_ns=0),
                             c("B", "spad", 0, 300, 90, dead_ns=0), c("C", "spad", 0, -300, -90, dead_ns=0)])
    out = analyse(dict(kind="mermin", scene=scene, settings=dict(mode="ideal"), detectors=["A", "B", "C"]))
    assert abs(out["M"]) == pytest.approx(4, abs=1e-4) and out["violates"]


def test_network_link_agrees_with_the_bench():
    from backends.worker import ready
    from engine.network import network
    if not ready("sequence"):
        pytest.skip("SeQUeNCe is not set up")
    scene = dict(components=[c("l", "laser", -300, 0, pulses="pulsed", rep_mhz=80, pulse_ps=20, power_mw=1e-8),
                             c("col", "collimator", 0, 0, 180, T=1.0), c("d", "spad", 0, 300, 90, eff=0.6, dark=0, dead_ns=0)],
                 fibers=[dict(id="f", a=["col", 0], b=["d", 0], params=dict(length_m=1000, loss_db_km=3.0, kind="Single-mode"))])
    r = engine.simulate(scene, dict(mode="real"))["detectors"]["d"]
    launched = r["mean_photons"] * 10 ** (0.3)  # photons per pulse entering the 3 dB fibre
    out = network(dict(kind="link", rate_mhz=80, mean_photons=launched, distance_km=1, attenuation_db_km=3, efficiency=0.6, dark=0))
    p = r["per_pulse"]
    assert out["per_pulse"] == pytest.approx(p, abs=5 * math.sqrt(p / out["pulses"]))
    assert out["delay_ns"] == pytest.approx(4900, rel=0.01)
    key = network(dict(kind="bb84", distance_km=1, attenuation_db_km=0.2, efficiency=0.8, dark=10, polarization_fidelity=0.97, keys=3))
    assert key["keys"] == 3 and 0 < key["qber"] < 0.08 and key["bits_per_s"] > 0
