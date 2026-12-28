"""States read off the bench, checked against states that are known."""
import numpy as np
import pytest

from engine.states import gaussian_fock, state
from presets import PRESETS, c

PRESET = {p["id"]: p for p in PRESETS}


def matrix(out):
    return np.array(out["density_matrix"]["re"]) + 1j * np.array(out["density_matrix"]["im"])


def test_laser_polarisation_is_pure_and_as_set():
    scene = dict(components=[c("l", "laser", -300, 0), c("h", "hwp", 0, 0, angle_deg=15), c("d", "spad", 300, 0)])
    out = state(dict(scene=scene, kind="polarisation", detectors=["d"]))
    want = np.array([np.cos(np.pi / 6), np.sin(np.pi / 6)])  # a half-wave plate at 15 degrees turns H by 30
    assert out["purity"] > 0.999999  # the detector is saturated here, which must not blur the state
    assert np.abs(matrix(out) - np.outer(want, want)).max() < 1e-6


@pytest.mark.parametrize("mode", ["ideal", "real"])
def test_bell_source_gives_phi_plus(mode):
    p = PRESET["bell"]
    out = state(dict(scene=p["scene"], settings=dict(p["settings"], mode=mode), kind="polarisation",
                     detectors=["dA", "dB"], without_polarisers=True))
    assert out["bell"]["name"] == "Φ+" and out["bell"]["fidelity"] > 0.999
    assert out["concurrence"] > 0.999


def test_polarisers_fix_the_state():
    p = PRESET["bell"]
    out = state(dict(scene=p["scene"], settings=p["settings"], kind="polarisation", detectors=["dA", "dB"]))
    assert out["concurrence"] < 1e-3 and matrix(out)[0, 0].real > 0.999


def test_fock_matrix_against_qutip():
    qt = pytest.importorskip("qutip")
    size, nth, r, turn = 60, 0.2, 0.6, 0.7
    S = qt.squeeze(size, r * np.exp(1j * turn))
    exact = S * qt.thermal_dm(size, nth) * S.dag()
    x, p = qt.destroy(size) + qt.create(size), -1j * (qt.destroy(size) - qt.create(size))
    vxx, vpp = qt.expect(x * x, exact).real, qt.expect(p * p, exact).real
    vxp = qt.expect((x * p + p * x) / 2, exact).real
    ours = gaussian_fock(vxx, vpp, vxp, 12)
    assert np.abs(ours - exact.full()[:12, :12]).max() < 1e-7


def test_squeezed_light_at_the_homodyne_detector():
    p = PRESET["squeezing"]
    out = state(dict(scene=p["scene"], settings=p["settings"], kind="homodyne", detector="bhd", cutoff=40))
    assert out["squeezing_db"] < -3 < 3 < out["antisqueezing_db"]
    assert out["captured"] > 0.999 and 0 < out["purity"] <= 1
    assert out["photons"][2] > 5 * out["photons"][1]  # squeezed light comes in pairs


@pytest.mark.parametrize("request_", [dict(kind="polarisation", detectors=[]), dict(kind="polarisation", detectors=["bs1"]),
                                      dict(kind="homodyne", detector="d1")])
def test_wrong_choices_are_explained(request_):
    with pytest.raises(ValueError, match="Choose"):
        state(dict(scene=PRESET["mz"]["scene"], **request_))
